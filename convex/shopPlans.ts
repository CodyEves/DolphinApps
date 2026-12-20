// Shop > My plan (the whole season, on the website) and the data behind the
// #shop-today picture. Slack's plan modal and the shared plan helpers live in
// convex/shopComms.ts; the picture is drawn and posted in convex/shopTodayImage.ts.

import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";

import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { STAFF_ROLES } from "./lib/slackIdentity";
import { DEFAULT_SHOP_START } from "./lib/shopPlanTimes";
import type { ShopTodayData, ShopTodayGroup } from "./lib/shopTodaySvg";
import { activeSeasonFor } from "./seasons";
import { shopLocalDayKey } from "./shopAttendance";
import {
  addDays,
  checkInsForUser,
  choiceFor,
  comingOn,
  commsSettings,
  dayLabel,
  membershipFor,
  profileName,
  setMembership,
  shopWeekSchedule,
  subsystemsFor,
  teamForProfile,
  TEAMS,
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
  const configured = settings?.planThroughDayKey;
  const through = configured && configured >= today ? configured : addDays(today, DEFAULT_PLAN_WEEKS * 7 - 1);
  const { isShopDay, startFor } = await shopWeekSchedule(ctx);
  const days: { dayKey: string; startMinutes: number }[] = [];

  for (let key = today, count = 0; key <= through && count < MAX_PLAN_DAYS; key = addDays(key, 1), count += 1) {
    if (isShopDay(key)) days.push({ dayKey: key, startMinutes: startFor(key) });
  }

  return { today, through, isSeasonEnd: Boolean(configured && configured >= today), days };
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

/** Who's coming on a day, grouped by team and subsystem, earliest arrivals first. */
export const shopTodayData = internalQuery({
  args: { dayKey: v.string() },
  handler: async (ctx, args): Promise<ShopTodayData> => {
    const { startFor } = await shopWeekSchedule(ctx);
    const startMinutes = startFor(args.dayKey);
    const rows = await comingOn(ctx, args.dayKey);
    const groups = new Map<string, ShopTodayGroup & { order: number }>();
    const seasons = new Map<string, { seasonId: Id<"seasons">; order: Map<string, number>; names: Map<string, string> }>();
    const teamsWithPeople = new Set<string>();

    for (const team of TEAMS) {
      const season = await activeSeasonFor(ctx, team);
      if (!season) continue;
      const subsystems = await subsystemsFor(ctx, season._id);
      seasons.set(team, {
        seasonId: season._id,
        order: new Map(subsystems.map((row, index) => [row._id as string, index])),
        names: new Map(subsystems.map((row) => [row._id as string, row.name])),
      });
    }

    const addPerson = (key: string, group: Omit<ShopTodayGroup, "people"> & { order: number }, name: string, arrival: number) => {
      const existing = groups.get(key) ?? { ...group, people: [] };
      existing.people.push({ name, arrivalMinutes: arrival });
      groups.set(key, existing);
    };

    for (const row of rows) {
      const profile: Doc<"profiles"> | null = await ctx.db.get(row.profileId);
      if (!profile || profile.status !== "active") continue;
      const name = await profileName(ctx, profile);
      const arrival = row.arrivalMinutes ?? startMinutes ?? DEFAULT_SHOP_START;

      if (STAFF_ROLES.has(profile.role)) {
        addPerson("mentors", { team: null, title: "Mentors", kind: "mentors", order: 10_000 }, name, arrival);
        continue;
      }

      const team = teamForProfile(profile);
      teamsWithPeople.add(team);
      const season = seasons.get(team);
      const membership = season ? await membershipFor(ctx, profile.userId, season.seasonId) : null;
      const subsystemName = membership ? season?.names.get(membership.subsystemId) : undefined;

      if (membership && subsystemName && season) {
        addPerson(
          `${team}:${membership.subsystemId}`,
          { team, title: subsystemName, kind: "subsystem", order: (team === "5199" ? 0 : 1_000) + (season.order.get(membership.subsystemId) ?? 0) },
          name,
          arrival,
        );
      } else {
        addPerson(
          `${team}:none`,
          { team, title: "No subsystem yet", kind: "none", order: (team === "5199" ? 0 : 1_000) + 900 },
          name,
          arrival,
        );
      }
    }

    const sorted = [...groups.values()]
      .sort((a, b) => a.order - b.order)
      .map((group) => ({
        team: group.team,
        title: group.title,
        kind: group.kind,
        people: group.people.sort((a, b) => a.arrivalMinutes - b.arrivalMinutes || a.name.localeCompare(b.name)),
      }));

    return {
      dayKey: args.dayKey,
      dayLabel: dayLabel(args.dayKey),
      weekday: new Date(`${args.dayKey}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }),
      startMinutes,
      showTeams: teamsWithPeople.size > 1,
      groups: sorted,
    };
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
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    await ctx.db.insert("shopTodayPosts", { ...args, createdAt: now });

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
