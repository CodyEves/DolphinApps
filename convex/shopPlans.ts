// Shop > My plan (the whole season, on the website) and the data behind the
// #shop-today picture. Slack's plan modal and the shared plan helpers live in
// convex/shopComms.ts; the picture is drawn and posted in convex/shopTodayImage.ts.

import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";

import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { STAFF_ROLES } from "./lib/slackIdentity";
import type { ShopTodayData } from "./lib/shopTodaySvg";
import { activeSeasonFor } from "./seasons";
import { shopLocalDayKey, shopLocalMinutes } from "./shopAttendance";
import {
  addDays,
  attendanceOn,
  checkInsForUser,
  choiceFor,
  comingOn,
  commsSettings,
  currentShopDayKey,
  dayLabel,
  membershipFor,
  nameForUser,
  profileName,
  setMembership,
  shopWeekSchedule,
  subsystemsFor,
  teamForProfile,
  TEAMS,
  wrapupsOn,
  writeDayChoice,
  type DayChoice,
} from "./shopComms";

type Ctx = QueryCtx | MutationCtx;

/** Without a season end date, the website lets people plan this far ahead. */
const DEFAULT_PLAN_WEEKS = 8;
const MAX_PLAN_DAYS = 200;
/** Old #shop-today pictures are deleted after this many days. */
const KEEP_PICTURE_DAYS = 45;

async function viewerProfile(ctx: Ctx) {
  const userId = await getAuthUserId(ctx);
  const profile = userId
    ? await ctx.db
        .query("profiles")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first()
    : null;

  if (!profile || profile.status !== "active" || profile.role === "kiosk") {
    throw new Error("Sign in with your own account to plan shop days.");
  }

  return profile;
}

/** Shop days someone can plan on the website: today through the season end. */
async function seasonPlanDays(ctx: Ctx, now = Date.now()) {
  const today = shopLocalDayKey(now);
  const settings = await commsSettings(ctx);
  const { isShopDay, startFor, seasonStart, seasonEnd } = await shopWeekSchedule(ctx);
  const from = seasonStart && seasonStart > today ? seasonStart : today;
  const configured = seasonEnd ?? settings?.planThroughDayKey;
  const through = configured && configured >= from ? configured : addDays(from, DEFAULT_PLAN_WEEKS * 7 - 1);
  const days: { dayKey: string; startMinutes: number }[] = [];

  for (let key = from, count = 0; key <= through && count < MAX_PLAN_DAYS; key = addDays(key, 1), count += 1) {
    if (isShopDay(key)) days.push({ dayKey: key, startMinutes: startFor(key) });
  }

  return {
    today,
    through,
    isSeasonEnd: Boolean(configured && configured >= from),
    seasonStartLabel: seasonStart && seasonStart > today ? dayLabel(seasonStart) : null,
    days,
  };
}

// ---------------------------------------------------------------------------
// Web: Shop > My plan
// ---------------------------------------------------------------------------

export const myPlan = query({
  args: {},
  handler: async (ctx) => {
    let profile: Doc<"profiles">;

    try {
      profile = await viewerProfile(ctx);
    } catch {
      return null; // Kiosk or signed out: the page explains.
    }

    const team = teamForProfile(profile);
    const season = await activeSeasonFor(ctx, team);
    const subsystems = season ? await subsystemsFor(ctx, season._id) : [];
    const membership = season ? await membershipFor(ctx, profile.userId, season._id) : null;
    const range = await seasonPlanDays(ctx);
    const rows = await checkInsForUser(
      ctx,
      profile.userId,
      range.days.map((day) => day.dayKey),
    );
    const byDay = new Map(rows.map((row) => [row.dayKey, row]));

    return {
      name: await profileName(ctx, profile),
      team,
      isStaff: STAFF_ROLES.has(profile.role),
      subsystems: subsystems.map((row) => ({ id: row._id, name: row.name })),
      mySubsystemId: membership?.subsystemId ?? null,
      hasSeason: Boolean(season),
      through: range.through,
      throughLabel: dayLabel(range.through),
      seasonStartLabel: range.seasonStartLabel,
      isSeasonEnd: range.isSeasonEnd,
      days: range.days.map((day) => {
        const row = byDay.get(day.dayKey);
        return {
          dayKey: day.dayKey,
          label: dayLabel(day.dayKey),
          startMinutes: day.startMinutes,
          choice: row ? choiceFor(row, day.startMinutes) : null,
        };
      }),
    };
  },
});

export const setMyDay = mutation({
  args: { dayKey: v.string(), choice: v.union(v.number(), v.literal("no"), v.null()) },
  handler: async (ctx, args) => {
    const profile = await viewerProfile(ctx);
    const range = await seasonPlanDays(ctx);
    const day = range.days.find((item) => item.dayKey === args.dayKey);

    if (!day) {
      throw new Error("That day isn't open for planning. Refresh the page and try again.");
    }

    await writeDayChoice(ctx, profile, day.dayKey, day.startMinutes, args.choice as DayChoice | null);
    return null;
  },
});

export const setMySubsystem = mutation({
  args: { subsystemId: v.union(v.id("subsystems"), v.null()) },
  handler: async (ctx, args) => {
    const profile = await viewerProfile(ctx);
    const season = await activeSeasonFor(ctx, teamForProfile(profile));

    if (!season) {
      throw new Error("Your team doesn't have an active season yet.");
    }

    await setMembership(ctx, profile, season._id, args.subsystemId);
    return null;
  },
});

// ---------------------------------------------------------------------------
// #shop-today picture
// ---------------------------------------------------------------------------

/** Planned but not signed in this many minutes after their arrival time = late. */
export const LATE_AFTER_MINUTES = 20;

type TonightPerson = {
  userId: Id<"users">;
  name: string;
  /** When they said they'd arrive; for walk-ins, when they signed in. Shop-local minutes. */
  arrivalMinutes: number;
  planned: boolean;
  /** Signed in right now. */
  here: boolean;
  /** Signed in earlier today and has signed out. */
  left: boolean;
  signInAt?: number;
};

type TonightGroup = {
  key: string;
  team: string | null;
  title: string;
  kind: "subsystem" | "none" | "mentors";
  subsystemId?: Id<"subsystems">;
  wrapup?: { postedBy: string; createdAt: number; permalink?: string } | null;
  people: TonightPerson[];
};

/**
 * Everyone expected or in shop on a day, grouped by team and subsystem:
 * plans (arrival times) joined with sign-ins. Walk-ins (signed in without a
 * plan) are included with planned: false. Shared by the Tonight board and the
 * #shop-today picture.
 */
async function buildTonight(ctx: Ctx, dayKey: string) {
  const { startFor, isShopDay, closedLabel } = await shopWeekSchedule(ctx);
  const startMinutes = startFor(dayKey);
  const plans = await comingOn(ctx, dayKey);
  const { rows: attendance, sessions } = await attendanceOn(ctx, dayKey);
  const wrapups = await wrapupsOn(ctx, dayKey);
  const seasons = new Map<string, { seasonId: Id<"seasons">; subsystems: Doc<"subsystems">[] }>();

  for (const team of TEAMS) {
    const season = await activeSeasonFor(ctx, team);
    if (season) seasons.set(team, { seasonId: season._id, subsystems: await subsystemsFor(ctx, season._id) });
  }

  // userId -> attendance summary for the day.
  const presence = new Map<string, { here: boolean; firstSignIn: number }>();

  for (const row of attendance) {
    const existing = presence.get(row.userId);
    const here = row.status === "open" || (existing?.here ?? false);
    presence.set(row.userId, { here, firstSignIn: Math.min(existing?.firstSignIn ?? row.signInAt, row.signInAt) });
  }

  const people = new Map<string, { arrival: number; planned: boolean }>();

  for (const plan of plans) people.set(plan.userId, { arrival: plan.arrivalMinutes ?? startMinutes, planned: true });

  for (const [userId, seen] of presence) {
    if (!people.has(userId)) people.set(userId, { arrival: shopLocalMinutes(seen.firstSignIn), planned: false });
  }

  const groups = new Map<string, TonightGroup & { order: number }>();

  for (const [userId, info] of people) {
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_user", (q) => q.eq("userId", userId as Id<"users">))
      .first();
    if (!profile || profile.status !== "active" || profile.role === "kiosk") continue;

    const seen = presence.get(userId);
    const person: TonightPerson = {
      userId: userId as Id<"users">,
      name: await profileName(ctx, profile),
      arrivalMinutes: info.arrival,
      planned: info.planned,
      here: seen?.here ?? false,
      left: Boolean(seen && !seen.here),
      signInAt: seen?.firstSignIn,
    };
    let key: string;
    let group: Omit<TonightGroup, "people"> & { order: number };

    if (STAFF_ROLES.has(profile.role)) {
      key = "mentors";
      group = { key, team: null, title: "Mentors", kind: "mentors", order: 10_000 };
    } else {
      const team = teamForProfile(profile);
      const season = seasons.get(team);
      const membership = season ? await membershipFor(ctx, profile.userId, season.seasonId) : null;
      const index = season?.subsystems.findIndex((row) => row._id === membership?.subsystemId) ?? -1;
      const teamOrder = team === "5199" ? 0 : 1_000;

      if (season && membership && index >= 0) {
        const subsystem = season.subsystems[index];
        key = `${team}:${subsystem._id}`;
        group = { key, team, title: subsystem.name, kind: "subsystem", subsystemId: subsystem._id, order: teamOrder + index };
      } else {
        key = `${team}:none`;
        group = { key, team, title: "No subsystem", kind: "none", order: teamOrder + 900 };
      }
    }

    const existing = groups.get(key) ?? { ...group, people: [] };
    existing.people.push(person);
    groups.set(key, existing);
  }

  const sorted: TonightGroup[] = [];

  for (const group of [...groups.values()].sort((a, b) => a.order - b.order)) {
    const post = group.subsystemId ? wrapups.find((row) => row.subsystemId === group.subsystemId) : undefined;
    sorted.push({
      key: group.key,
      team: group.team,
      title: group.title,
      kind: group.kind,
      subsystemId: group.subsystemId,
      wrapup: group.kind !== "subsystem"
        ? undefined
        : post
          ? { postedBy: await nameForUser(ctx, post.postedByUserId), createdAt: post.createdAt, permalink: post.slackPermalink }
          : null,
      people: group.people.sort((a, b) => a.arrivalMinutes - b.arrivalMinutes || a.name.localeCompare(b.name)),
    });
  }

  const teamsWithPeople = new Set(sorted.map((group) => group.team).filter((team) => team !== null));

  return {
    dayKey,
    dayLabel: dayLabel(dayKey),
    weekday: new Date(`${dayKey}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }),
    startMinutes,
    isShopDay: isShopDay(dayKey),
    closedLabel: closedLabel(dayKey) ?? null,
    hadSession: sessions.length > 0,
    sessionOpen: sessions.some((session) => session.status === "active"),
    showTeams: teamsWithPeople.size > 1,
    groups: sorted,
  };
}

/** Shop > Tonight board (mentors, instructors, admins, leads). Live: re-runs on every plan, sign-in and wrap-up. */
export const tonightBoard = query({
  args: {},
  handler: async (ctx) => {
    const profile = await viewerProfile(ctx);

    if (!STAFF_ROLES.has(profile.role) && profile.role !== "lead") {
      throw new Error("Only mentors, instructors, admins, and leads can see tonight's board.");
    }

    return await buildTonight(ctx, await currentShopDayKey(ctx));
  },
});

/** The next scheduled shop day (today included until it's over). For the display and check-in screens. */
export const nextShopDay = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const { isShopDay, startFor, hasSchedule } = await shopWeekSchedule(ctx);

    if (!hasSchedule) return null;

    const today = shopLocalDayKey(now);

    for (let offset = 0; offset < 21; offset += 1) {
      const dayKey = addDays(today, offset);
      if (!isShopDay(dayKey)) continue;
      // Today counts until 3 hours after the start time.
      if (offset === 0 && shopLocalMinutes(now) > startFor(dayKey) + 180) continue;
      return { dayKey, label: dayLabel(dayKey), startMinutes: startFor(dayKey), isToday: offset === 0 };
    }

    return null;
  },
});

/** The #shop-today picture's data: who's coming (and, once shop opens, who's here and who's late). */
export const shopTodayData = internalQuery({
  args: { dayKey: v.string(), now: v.number() },
  handler: async (ctx, args): Promise<ShopTodayData> => {
    const tonight = await buildTonight(ctx, args.dayKey);
    const isToday = shopLocalDayKey(args.now) === args.dayKey;
    const nowMinutes = isToday ? shopLocalMinutes(args.now) : -1;

    return {
      dayKey: tonight.dayKey,
      dayLabel: tonight.dayLabel,
      weekday: tonight.weekday,
      startMinutes: tonight.startMinutes,
      showTeams: tonight.showTeams,
      live: tonight.hadSession,
      groups: tonight.groups.map((group) => ({
        team: group.team,
        title: group.title,
        kind: group.kind,
        people: group.people.map((person) => ({
          name: person.name,
          arrivalMinutes: person.arrivalMinutes,
          walkIn: !person.planned,
          status: person.here
            ? "here"
            : person.left
              ? "left"
              : nowMinutes >= person.arrivalMinutes + LATE_AFTER_MINUTES && tonight.hadSession
                ? "late"
                : "expected",
        })),
      })),
    };
  },
});

/** Today's posted picture, for live updates. */
export const shopTodayPostFor = internalQuery({
  args: { dayKey: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("shopTodayPosts")
      .withIndex("by_dayKey", (q) => q.eq("dayKey", args.dayKey))
      .order("desc")
      .first();
  },
});

/** After a live update: point the post at the new picture and drop the old one. */
export const replaceShopTodayPicture = internalMutation({
  args: { postId: v.id("shopTodayPosts"), storageId: v.id("_storage"), signature: v.string(), headcount: v.number() },
  handler: async (ctx, args) => {
    const post = await ctx.db.get(args.postId);
    if (!post) return null;
    if (post.storageId !== args.storageId) await ctx.storage.delete(post.storageId);
    await ctx.db.patch(args.postId, {
      storageId: args.storageId,
      signature: args.signature,
      headcount: args.headcount,
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const shopTodayChannel = internalQuery({
  args: {},
  handler: async (ctx) => (await commsSettings(ctx))?.shopTodayChannel ?? null,
});

/** Mentors, instructors and admins can post or preview the picture from the website. */
export const requireStaff = internalQuery({
  args: {},
  handler: async (ctx) => {
    const profile = await viewerProfile(ctx);

    if (!STAFF_ROLES.has(profile.role)) {
      throw new Error("Only mentors, instructors, and admins can do that.");
    }

    return null;
  },
});

export const recordShopTodayPost = internalMutation({
  args: {
    dayKey: v.string(),
    storageId: v.id("_storage"),
    channelId: v.string(),
    slackTs: v.optional(v.string()),
    headcount: v.number(),
    signature: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    await ctx.db.insert("shopTodayPosts", { ...args, createdAt: now, updatedAt: now });

    // Clean up pictures old enough that nobody is scrolling back to them.
    const old = await ctx.db
      .query("shopTodayPosts")
      .withIndex("by_createdAt", (q) => q.lt("createdAt", now - KEEP_PICTURE_DAYS * 24 * 60 * 60 * 1000))
      .take(20);

    for (const row of old) {
      await ctx.storage.delete(row.storageId);
      await ctx.db.delete(row._id);
    }

    return null;
  },
});
