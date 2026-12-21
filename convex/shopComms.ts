// Shop plans and nightly subsystem wrap-ups.
//
//   - Plans: people pick roughly when they'll arrive on each shop day (or "not
//     coming"). Slack covers this week and next; the website (Shop > My plan)
//     covers the rest of the season. Leads see who's coming; parents can plan meals.
//   - Subsystem membership: each person picks their subsystem for the season.
//   - Wrap-ups: one post per subsystem per shop night (Slack modal), posted to
//     the team's nightly updates channel.
//   - Reminders: at a set time on shop nights, people from a subsystem with no
//     wrap-up get a DM. "People from a subsystem" = members who signed in to
//     shop that day; if none did, members who planned to come.
//
// Slack Block Kit and the interaction handler live in convex/shopCommsSlack.ts.

import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { programForProfile, teamNumberForProgram, type TeamNumber } from "./lib/programs";
import { DEFAULT_SHOP_START, isValidArrival } from "./lib/shopPlanTimes";
import { siteUrl } from "./lib/slack";
import { slackLinkForSlackUser, STAFF_ROLES } from "./lib/slackIdentity";
import { activeSeasonFor } from "./seasons";
import {
  addLocalDays,
  displayNameFor,
  shopDayBounds,
  shopLocalDayKey,
  shopLocalMinutes,
  shopLocalWeekday,
  shopScheduleSettings,
  zonedDateTimeToUtcMs,
} from "./shopAttendance";

type Ctx = QueryCtx | MutationCtx;

const SETTINGS_KEY = "main";
const AUTOMATION_WINDOW_MINUTES = 10;
const MAX_TEXT = 1500;
/** Roles that plan shop days and get wrap-up reminders. */
export const PLANNER_ROLES = new Set<Doc<"profiles">["role"]>(["student", "lead"]);
export const TEAMS: TeamNumber[] = ["5199", "9271"];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Post the #shop-today picture this many minutes before shop opens. */
export const DEFAULT_SHOP_TODAY_LEAD = 30;

export const DEFAULT_COMMS_SETTINGS = {
  remindersEnabled: false,
  reminderMinutes: 21 * 60 + 15,
  checkInPromptEnabled: false,
  checkInPromptDay: 0,
  checkInPromptMinutes: 18 * 60,
};

// ---------------------------------------------------------------------------
// Day keys (shop-local YYYY-MM-DD)
// ---------------------------------------------------------------------------

function parseDayKey(dayKey: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);

  if (!match) {
    throw new Error("That date isn't valid.");
  }

  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function formatDayKey(date: { year: number; month: number; day: number }) {
  return `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

export function addDays(dayKey: string, days: number) {
  return formatDayKey(addLocalDays(parseDayKey(dayKey), days));
}

export function weekdayOf(dayKey: string) {
  const { year, month, day } = parseDayKey(dayKey);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** "Mon 12/21" */
export function dayLabel(dayKey: string) {
  const { month, day } = parseDayKey(dayKey);
  return `${DAY_NAMES[weekdayOf(dayKey)]} ${month}/${day}`;
}

function dayKeyBounds(dayKey: string) {
  const date = parseDayKey(dayKey);
  const next = addLocalDays(date, 1);

  return {
    start: zonedDateTimeToUtcMs(date.year, date.month, date.day),
    end: zonedDateTimeToUtcMs(next.year, next.month, next.day),
  };
}

function range(fromKey: string, toKey: string) {
  const keys: string[] = [];
  let key = fromKey;

  while (key <= toKey && keys.length < 15) {
    keys.push(key);
    key = addDays(key, 1);
  }

  return keys;
}

/**
 * The shop schedule (Shop > Schedule): which weekdays shop runs, when it opens,
 * and closed days. Its "start automatically" switch only controls auto-start;
 * the days and times always count. No days set = every day, default start.
 */
export async function shopWeekSchedule(ctx: Ctx) {
  const schedule = await shopScheduleSettings(ctx);
  const starts = new Map<number, number>();
  const closed = new Map((schedule?.closedDays ?? []).map((day) => [day.dayKey, day.label ?? ""]));
  const seasonStart = schedule?.seasonStartDayKey;
  const seasonEnd = schedule?.seasonEndDayKey;
  const inSeason = (dayKey: string) => (!seasonStart || dayKey >= seasonStart) && (!seasonEnd || dayKey <= seasonEnd);

  for (const entry of schedule?.schedule ?? []) {
    if (entry.isActive) starts.set(entry.dayOfWeek, entry.startMinutes);
  }

  return {
    hasSchedule: starts.size > 0,
    seasonStart,
    seasonEnd,
    inSeason,
    isClosed: (dayKey: string) => closed.has(dayKey),
    closedLabel: (dayKey: string) => closed.get(dayKey),
    /** A scheduled, in-season, not-closed day. */
    isShopDay: (dayKey: string) =>
      inSeason(dayKey) && !closed.has(dayKey) && (starts.size === 0 || starts.has(weekdayOf(dayKey))),
    startFor: (dayKey: string) => starts.get(weekdayOf(dayKey)) ?? DEFAULT_SHOP_START,
  };
}

/**
 * Days people can plan: the rest of this Mon–Sun week (from today) and all of
 * next week, limited to scheduled shop days when a schedule is set.
 */
export async function planningWeeks(ctx: Ctx, now = Date.now()) {
  const today = shopLocalDayKey(now);
  const weekday = shopLocalWeekday(now);
  const daysToSunday = weekday === 0 ? 0 : 7 - weekday;
  const thisWeekEnd = addDays(today, daysToSunday);
  const nextWeekStart = addDays(thisWeekEnd, 1);
  const nextWeekEnd = addDays(nextWeekStart, 6);
  const { isShopDay } = await shopWeekSchedule(ctx);

  return {
    today,
    thisWeek: {
      label: `This week (${dayLabel(addDays(thisWeekEnd, -6))} – ${dayLabel(thisWeekEnd)})`,
      days: range(today, thisWeekEnd).filter(isShopDay),
    },
    nextWeek: {
      label: `Next week (${dayLabel(nextWeekStart)} – ${dayLabel(nextWeekEnd)})`,
      days: range(nextWeekStart, nextWeekEnd).filter(isShopDay),
    },
  };
}

// ---------------------------------------------------------------------------
// Shared lookups
// ---------------------------------------------------------------------------

export async function commsSettings(ctx: Ctx) {
  return await ctx.db
    .query("shopCommsSettings")
    .withIndex("by_key", (q) => q.eq("key", SETTINGS_KEY))
    .first();
}

export function teamForProfile(profile: Doc<"profiles">): TeamNumber {
  return teamNumberForProgram(programForProfile(profile));
}

export async function subsystemsFor(ctx: Ctx, seasonId: Id<"seasons">) {
  const rows = await ctx.db
    .query("subsystems")
    .withIndex("by_seasonId_and_sortOrder", (q) => q.eq("seasonId", seasonId))
    .take(50);

  return rows.filter((row) => row.isEnabled);
}

export async function membershipFor(ctx: Ctx, userId: Id<"users">, seasonId: Id<"seasons">) {
  return await ctx.db
    .query("subsystemMembers")
    .withIndex("by_userId_and_seasonId", (q) => q.eq("userId", userId).eq("seasonId", seasonId))
    .first();
}

export async function profileName(ctx: Ctx, profile: Doc<"profiles">) {
  return displayNameFor(profile, await ctx.db.get(profile.userId));
}

export async function nameForUser(ctx: Ctx, userId: Id<"users">) {
  const profile = await ctx.db
    .query("profiles")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();

  return displayNameFor(profile, await ctx.db.get(userId));
}

export async function checkInsForUser(ctx: Ctx, userId: Id<"users">, dayKeys: string[]) {
  const rows: Doc<"shopCheckIns">[] = [];

  for (const dayKey of dayKeys) {
    const row = await ctx.db
      .query("shopCheckIns")
      .withIndex("by_userId_and_dayKey", (q) => q.eq("userId", userId).eq("dayKey", dayKey))
      .first();

    if (row) rows.push(row);
  }

  return rows;
}

/** The shop day a wrap-up belongs to: the day the open session started, else today. */
export async function currentShopDayKey(ctx: Ctx, now = Date.now()) {
  const active = await ctx.db
    .query("shopSessions")
    .withIndex("by_status", (q) => q.eq("status", "active"))
    .first();

  return shopLocalDayKey(active?.openedAt ?? now);
}

async function shopSessionsOn(ctx: Ctx, dayKey: string) {
  const bounds = dayKeyBounds(dayKey);

  return await ctx.db
    .query("shopSessions")
    .withIndex("by_opened_at", (q) => q.gte("openedAt", bounds.start).lt("openedAt", bounds.end))
    .take(10);
}

/** Attendance rows (not voided) from shop sessions that started on this day. */
export async function attendanceOn(ctx: Ctx, dayKey: string) {
  const sessions = await shopSessionsOn(ctx, dayKey);
  const rows: Doc<"attendanceSessions">[] = [];

  for (const session of sessions) {
    const sessionRows = await ctx.db
      .query("attendanceSessions")
      .withIndex("by_session", (q) => q.eq("shopSessionId", session._id))
      .take(300);
    rows.push(...sessionRows.filter((row) => row.status !== "void"));
  }

  return { rows, sessions };
}

/** userIds who signed in to any shop session that started on this day. */
async function signedInOn(ctx: Ctx, dayKey: string) {
  const sessions = await shopSessionsOn(ctx, dayKey);
  const userIds = new Set<Id<"users">>();

  for (const session of sessions) {
    const rows = await ctx.db
      .query("attendanceSessions")
      .withIndex("by_session", (q) => q.eq("shopSessionId", session._id))
      .take(300);

    for (const row of rows) {
      if (row.status !== "void") userIds.add(row.userId);
    }
  }

  return { userIds, hadSession: sessions.length > 0 };
}

/** Plans for a day from people who said they're coming (not "not coming"). */
export async function comingOn(ctx: Ctx, dayKey: string) {
  const rows = await ctx.db
    .query("shopCheckIns")
    .withIndex("by_dayKey", (q) => q.eq("dayKey", dayKey))
    .take(500);

  return rows.filter((row) => !row.notComing);
}

async function plannedOn(ctx: Ctx, dayKey: string) {
  return new Set((await comingOn(ctx, dayKey)).map((row) => row.userId));
}

/** What someone picked for a day: minutes they'll arrive, "no" (not coming), or nothing yet. */
export type DayChoice = number | "no";

export function choiceFor(row: Doc<"shopCheckIns">, startMinutes: number): DayChoice {
  return row.notComing ? "no" : (row.arrivalMinutes ?? startMinutes);
}

/** Sets (or clears, with null) one person's plan for one day. The caller checks the day is plannable. */
export async function writeDayChoice(
  ctx: MutationCtx,
  profile: Doc<"profiles">,
  dayKey: string,
  startMinutes: number,
  choice: DayChoice | null,
) {
  if (typeof choice === "number" && !isValidArrival(startMinutes, choice)) {
    throw new Error("Pick an arrival time from the list.");
  }

  const existing = await ctx.db
    .query("shopCheckIns")
    .withIndex("by_userId_and_dayKey", (q) => q.eq("userId", profile.userId).eq("dayKey", dayKey))
    .first();
  const now = Date.now();

  if (choice === null) {
    if (existing) await ctx.db.delete(existing._id);
    return;
  }

  const values = {
    notComing: choice === "no" ? true : undefined,
    arrivalMinutes: choice === "no" ? undefined : choice,
    updatedAt: now,
  };

  if (existing) {
    await ctx.db.patch(existing._id, values);
  } else {
    await ctx.db.insert("shopCheckIns", { userId: profile.userId, profileId: profile._id, dayKey, createdAt: now, ...values });
  }
}

export async function wrapupsOn(ctx: Ctx, dayKey: string) {
  return await ctx.db
    .query("subsystemWrapups")
    .withIndex("by_dayKey", (q) => q.eq("dayKey", dayKey))
    .take(100);
}

async function slackUserIdFor(ctx: Ctx, userId: Id<"users">) {
  const link = await ctx.db
    .query("slackAccountLinks")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();

  return link?.slackUserId;
}

export function planPageUrl() {
  let base = "https://apps.robotdolphins.org";

  try {
    base = siteUrl();
  } catch {
    // SITE_URL missing: fall back to the production site.
  }

  return `${base.replace(/\/$/, "")}/shop/my-plan`;
}

async function linkedProfile(ctx: Ctx, slackUserId: string) {
  const link = await slackLinkForSlackUser(ctx, slackUserId);
  const profile = link ? await ctx.db.get(link.profileId) : null;

  if (!link || !profile || profile.status !== "active") {
    throw new Error("SLACK_LINK_REQUIRED");
  }

  return profile;
}

function cleanText(value: string, label: string, required: boolean) {
  const text = value.trim().slice(0, MAX_TEXT);

  if (required && !text) {
    throw new Error(`Fill in "${label}".`);
  }

  return text;
}

// ---------------------------------------------------------------------------
// Slack: weekly check-in
// ---------------------------------------------------------------------------

export type PlanData = {
  name: string;
  isPlanner: boolean;
  team: TeamNumber;
  subsystems: { id: string; name: string }[];
  mySubsystemId?: string;
  mySubsystemName?: string;
  thisWeek: { label: string; days: string[] };
  nextWeek: { label: string; days: string[] };
  /** Days (this week and next) they said they're coming. */
  checkedIn: string[];
  /** What they picked per day, this week and next. Missing = not answered yet. */
  choices: Record<string, DayChoice>;
  /** When shop opens on each of those days (minutes after midnight). */
  starts: Record<string, number>;
  planUrl: string;
  tonight: {
    dayKey: string;
    isShopDay: boolean;
    myWrapup?: { postedBy: string; createdAt: number; permalink?: string };
  };
};

async function planDataFor(ctx: Ctx, profile: Doc<"profiles">): Promise<PlanData> {
  const team = teamForProfile(profile);
  const season = await activeSeasonFor(ctx, team);
  const subsystems = season ? await subsystemsFor(ctx, season._id) : [];
  const membership = season ? await membershipFor(ctx, profile.userId, season._id) : null;
  const mine = membership ? subsystems.find((row) => row._id === membership.subsystemId) : undefined;
  const weeks = await planningWeeks(ctx);
  const { startFor } = await shopWeekSchedule(ctx);
  const planDays = [...weeks.thisWeek.days, ...weeks.nextWeek.days];
  const rows = await checkInsForUser(ctx, profile.userId, planDays);
  const starts = Object.fromEntries(planDays.map((day) => [day, startFor(day)]));
  const choices = Object.fromEntries(rows.map((row) => [row.dayKey, choiceFor(row, starts[row.dayKey] ?? DEFAULT_SHOP_START)]));
  const tonightKey = await currentShopDayKey(ctx);
  const { hadSession } = await signedInOn(ctx, tonightKey);
  let myWrapup: PlanData["tonight"]["myWrapup"];

  if (mine) {
    const wrapup = await ctx.db
      .query("subsystemWrapups")
      .withIndex("by_subsystemId_and_dayKey", (q) => q.eq("subsystemId", mine._id).eq("dayKey", tonightKey))
      .first();

    if (wrapup) {
      myWrapup = {
        postedBy: await nameForUser(ctx, wrapup.postedByUserId),
        createdAt: wrapup.createdAt,
        permalink: wrapup.slackPermalink,
      };
    }
  }

  return {
    name: await profileName(ctx, profile),
    isPlanner: PLANNER_ROLES.has(profile.role),
    team,
    subsystems: subsystems.map((row) => ({ id: row._id, name: row.name })),
    mySubsystemId: mine?._id,
    mySubsystemName: mine?.name,
    thisWeek: weeks.thisWeek,
    nextWeek: weeks.nextWeek,
    checkedIn: rows.filter((row) => !row.notComing).map((row) => row.dayKey),
    choices,
    starts,
    planUrl: planPageUrl(),
    tonight: { dayKey: tonightKey, isShopDay: hadSession, myWrapup },
  };
}

/** Home tab section + the check-in modal. Null when the Slack user isn't linked. */
export const slackPlanData = internalQuery({
  args: { slackUserId: v.string() },
  handler: async (ctx, args): Promise<PlanData | null> => {
    const link = await slackLinkForSlackUser(ctx, args.slackUserId);
    const profile = link ? await ctx.db.get(link.profileId) : null;

    if (!profile || profile.status !== "active" || profile.role === "guest" || profile.role === "kiosk") {
      return null;
    }

    return await planDataFor(ctx, profile);
  },
});

export async function setMembership(
  ctx: MutationCtx,
  profile: Doc<"profiles">,
  seasonId: Id<"seasons">,
  subsystemId: Id<"subsystems"> | null,
) {
  const existing = await membershipFor(ctx, profile.userId, seasonId);

  if (!subsystemId) {
    if (existing) await ctx.db.delete(existing._id);
    return;
  }

  const subsystem = await ctx.db.get(subsystemId);

  if (!subsystem || subsystem.seasonId !== seasonId || !subsystem.isEnabled) {
    throw new Error("Pick a subsystem from the list.");
  }

  if (existing) {
    await ctx.db.patch(existing._id, { subsystemId, updatedAt: Date.now() });
  } else {
    await ctx.db.insert("subsystemMembers", {
      seasonId,
      subsystemId,
      userId: profile.userId,
      profileId: profile._id,
      updatedAt: Date.now(),
    });
  }
}

const dayChoiceValidator = v.union(v.number(), v.literal("no"), v.null());

/**
 * Saves the plan modal. `entries` covers every day the modal showed; null means
 * the day was left blank. Days that have rolled out of the planning window are skipped.
 */
export const slackSavePlan = internalMutation({
  args: {
    slackUserId: v.string(),
    entries: v.array(v.object({ dayKey: v.string(), choice: dayChoiceValidator })),
    subsystemId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const profile = await linkedProfile(ctx, args.slackUserId);
    const weeks = await planningWeeks(ctx);
    const { startFor } = await shopWeekSchedule(ctx);
    const allowed = new Set([...weeks.thisWeek.days, ...weeks.nextWeek.days]);
    let coming = 0;

    for (const entry of args.entries.slice(0, 20)) {
      if (!allowed.has(entry.dayKey)) continue;
      await writeDayChoice(ctx, profile, entry.dayKey, startFor(entry.dayKey), entry.choice);
      if (typeof entry.choice === "number") coming += 1;
    }

    if (args.subsystemId !== undefined) {
      const season = await activeSeasonFor(ctx, teamForProfile(profile));

      if (season) {
        const subsystemId = args.subsystemId ? ctx.db.normalizeId("subsystems", args.subsystemId) : null;

        if (args.subsystemId && !subsystemId) {
          throw new Error("Pick a subsystem from the list.");
        }

        await setMembership(ctx, profile, season._id, subsystemId);
      }
    }

    return { count: coming };
  },
});

// ---------------------------------------------------------------------------
// Slack: wrap-ups
// ---------------------------------------------------------------------------

export type WrapupContext = {
  dayKey: string;
  team: TeamNumber;
  channelSet: boolean;
  subsystems: { id: string; name: string; posted: boolean }[];
  defaultSubsystemId?: string;
  /** Slack ids of people from the default subsystem who signed in tonight (and the poster). */
  suggestedPeople: string[];
};

export const slackWrapupContext = internalQuery({
  args: { slackUserId: v.string(), subsystemId: v.optional(v.string()) },
  handler: async (ctx, args): Promise<WrapupContext> => {
    const profile = await linkedProfile(ctx, args.slackUserId);
    const team = teamForProfile(profile);
    const season = await activeSeasonFor(ctx, team);

    if (!season) {
      throw new Error(`There's no active ${team} season with subsystems yet.`);
    }

    const subsystems = await subsystemsFor(ctx, season._id);

    if (subsystems.length === 0) {
      throw new Error(`The ${team} season has no subsystems yet. A mentor can add them in Parts > Admin.`);
    }

    const dayKey = await currentShopDayKey(ctx);
    const posted = new Set((await wrapupsOn(ctx, dayKey)).map((row) => row.subsystemId as string));
    const membership = await membershipFor(ctx, profile.userId, season._id);
    const requested = subsystems.find((row) => row._id === args.subsystemId);
    const defaultSubsystem = requested ?? subsystems.find((row) => row._id === membership?.subsystemId);
    const suggested = new Set<string>([args.slackUserId]);

    if (defaultSubsystem) {
      const { userIds } = await signedInOn(ctx, dayKey);
      const members = await ctx.db
        .query("subsystemMembers")
        .withIndex("by_subsystemId", (q) => q.eq("subsystemId", defaultSubsystem._id))
        .take(100);

      for (const member of members) {
        if (!userIds.has(member.userId)) continue;
        const slackUserId = await slackUserIdFor(ctx, member.userId);
        if (slackUserId) suggested.add(slackUserId);
      }
    }

    const settings = await commsSettings(ctx);

    return {
      dayKey,
      team,
      channelSet: Boolean(team === "9271" ? settings?.channel9271 : settings?.channel5199),
      subsystems: subsystems.map((row) => ({ id: row._id, name: row.name, posted: posted.has(row._id) })),
      defaultSubsystemId: defaultSubsystem?._id,
      suggestedPeople: [...suggested].slice(0, 30),
    };
  },
});

export const slackRecordWrapup = internalMutation({
  args: {
    slackUserId: v.string(),
    dayKey: v.string(),
    subsystemId: v.string(),
    presentSlackUserIds: v.array(v.string()),
    progress: v.string(),
    nextSteps: v.string(),
    needs: v.string(),
  },
  handler: async (ctx, args) => {
    const profile = await linkedProfile(ctx, args.slackUserId);
    parseDayKey(args.dayKey);
    const subsystemId = ctx.db.normalizeId("subsystems", args.subsystemId);
    const subsystem = subsystemId ? await ctx.db.get(subsystemId) : null;
    const team = teamForProfile(profile);
    const season = await activeSeasonFor(ctx, team);

    if (!subsystem || !season || subsystem.seasonId !== season._id) {
      throw new Error("Pick a subsystem from the list.");
    }

    const settings = await commsSettings(ctx);
    const channel = team === "9271" ? settings?.channel9271 : settings?.channel5199;

    if (!channel) {
      throw new Error(
        `No nightly updates channel is set for ${team} yet. A mentor can set it on the Shop page, Plans tab.`,
      );
    }

    const present = [...new Set([args.slackUserId, ...args.presentSlackUserIds])].slice(0, 40);
    const wrapupId = await ctx.db.insert("subsystemWrapups", {
      seasonId: season._id,
      subsystemId: subsystem._id,
      dayKey: args.dayKey,
      postedByUserId: profile.userId,
      postedBySlackUserId: args.slackUserId,
      presentSlackUserIds: present,
      progress: cleanText(args.progress, "What got done", true),
      nextSteps: cleanText(args.nextSteps, "What's next", true),
      needs: cleanText(args.needs, "Blocked on", false) || undefined,
      slackChannelId: channel,
      createdAt: Date.now(),
    });

    // Membership follows what people post for, if they haven't picked one yet.
    if (!(await membershipFor(ctx, profile.userId, season._id))) {
      await setMembership(ctx, profile, season._id, subsystem._id);
    }

    await ctx.scheduler.runAfter(0, internal.shopCommsSlack.postWrapup, { wrapupId });
    return { wrapupId };
  },
});

export const wrapupForPost = internalQuery({
  args: { wrapupId: v.id("subsystemWrapups") },
  handler: async (ctx, args) => {
    const wrapup = await ctx.db.get(args.wrapupId);

    if (!wrapup) return null;

    const subsystem = await ctx.db.get(wrapup.subsystemId);
    const earlier = (
      await ctx.db
        .query("subsystemWrapups")
        .withIndex("by_subsystemId_and_dayKey", (q) =>
          q.eq("subsystemId", wrapup.subsystemId).eq("dayKey", wrapup.dayKey),
        )
        .take(20)
    ).find((row) => row._id !== wrapup._id && row.slackTs && row.slackChannelId === wrapup.slackChannelId);

    return {
      ...wrapup,
      subsystemName: subsystem?.name ?? "Subsystem",
      dayLabel: dayLabel(wrapup.dayKey),
      threadTs: earlier?.slackTs,
    };
  },
});

export const setWrapupMessage = internalMutation({
  args: { wrapupId: v.id("subsystemWrapups"), ts: v.string(), permalink: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.wrapupId, { slackTs: args.ts, slackPermalink: args.permalink });
  },
});

// ---------------------------------------------------------------------------
// Reminders (cron)
// ---------------------------------------------------------------------------

export type WrapupReminder = {
  slackUserId: string;
  subsystemId: string;
  subsystemName: string;
  teammates: string[];
  viaPlan: boolean;
};

async function missingWrapupReminders(ctx: Ctx, dayKey: string): Promise<WrapupReminder[]> {
  const { userIds: signedIn, hadSession } = await signedInOn(ctx, dayKey);

  if (!hadSession) return [];

  const planned = await plannedOn(ctx, dayKey);
  const posted = new Set((await wrapupsOn(ctx, dayKey)).map((row) => row.subsystemId as string));
  const reminders: WrapupReminder[] = [];

  for (const team of TEAMS) {
    const season = await activeSeasonFor(ctx, team);
    if (!season) continue;

    for (const subsystem of await subsystemsFor(ctx, season._id)) {
      if (posted.has(subsystem._id)) continue;

      const members = await ctx.db
        .query("subsystemMembers")
        .withIndex("by_subsystemId", (q) => q.eq("subsystemId", subsystem._id))
        .take(100);
      let here = members.filter((member) => signedIn.has(member.userId));
      const viaPlan = here.length === 0;

      if (viaPlan) here = members.filter((member) => planned.has(member.userId));
      if (here.length === 0) continue;

      const names = await Promise.all(here.map((member) => nameForUser(ctx, member.userId)));

      for (const member of here) {
        const slackUserId = await slackUserIdFor(ctx, member.userId);
        if (!slackUserId) continue;

        reminders.push({
          slackUserId,
          subsystemId: subsystem._id,
          subsystemName: subsystem.name,
          teammates: names,
          viaPlan,
        });
      }
    }
  }

  return reminders;
}

async function checkInPromptRecipients(ctx: Ctx, now: number) {
  // Sunday evening (or whenever the prompt runs): ask about the coming Mon–Sun.
  const weeks = await planningWeeks(ctx, now);
  const days = weeks.nextWeek.days;

  if (days.length === 0) return { recipients: [] as string[], weekLabel: weeks.nextWeek.label };

  const recipients: string[] = [];
  const profiles = await ctx.db
    .query("profiles")
    .withIndex("by_status", (q) => q.eq("status", "active"))
    .take(1000);

  for (const profile of profiles) {
    if (!PLANNER_ROLES.has(profile.role)) continue;
    if ((await checkInsForUser(ctx, profile.userId, days)).length > 0) continue;
    const slackUserId = await slackUserIdFor(ctx, profile.userId);
    if (slackUserId) recipients.push(slackUserId);
  }

  return { recipients, weekLabel: weeks.nextWeek.label };
}

function inWindow(localMinutes: number, target: number) {
  return localMinutes >= target && localMinutes < target + AUTOMATION_WINDOW_MINUTES;
}

/** Runs every 5 minutes (convex/crons.ts). Both features are off until a mentor turns them on. */
export const runCommsAutomation = internalMutation({
  args: {},
  handler: async (ctx) => {
    const settings = await commsSettings(ctx);

    if (!settings) return { reminders: 0, prompts: 0, shopToday: false };

    const now = Date.now();
    const today = shopLocalDayKey(now);
    const minutes = shopLocalMinutes(now);
    let reminders = 0;
    let prompts = 0;

    const schedule = await shopWeekSchedule(ctx);

    if (settings.remindersEnabled && inWindow(minutes, settings.reminderMinutes) && settings.lastReminderKey !== today) {
      await ctx.db.patch(settings._id, { lastReminderKey: today });
      const dayKey = await currentShopDayKey(ctx, now);
      // Off-season sessions don't get wrap-up reminders.
      const list = schedule.inSeason(dayKey) ? await missingWrapupReminders(ctx, dayKey) : [];
      reminders = list.length;

      if (list.length > 0) {
        await ctx.scheduler.runAfter(0, internal.shopCommsSlack.sendWrapupReminders, {
          dayLabel: dayLabel(dayKey),
          reminders: list,
        });
      }
    }

    if (
      settings.checkInPromptEnabled &&
      shopLocalWeekday(now) === settings.checkInPromptDay &&
      inWindow(minutes, settings.checkInPromptMinutes) &&
      settings.lastPromptKey !== today
    ) {
      await ctx.db.patch(settings._id, { lastPromptKey: today });
      const { recipients, weekLabel } = await checkInPromptRecipients(ctx, now);
      prompts = recipients.length;

      if (recipients.length > 0) {
        await ctx.scheduler.runAfter(0, internal.shopCommsSlack.sendCheckInPrompts, {
          slackUserIds: recipients,
          weekLabel,
        });
      }
    }

    let shopToday = false;
    const { isShopDay, startFor, hasSchedule } = schedule;
    const postAt = startFor(today) - (settings.shopTodayLeadMinutes ?? DEFAULT_SHOP_TODAY_LEAD);

    if (
      settings.shopTodayEnabled &&
      settings.shopTodayChannel &&
      hasSchedule &&
      isShopDay(today) &&
      inWindow(minutes, postAt) &&
      settings.lastShopTodayKey !== today
    ) {
      await ctx.db.patch(settings._id, { lastShopTodayKey: today });
      await ctx.scheduler.runAfter(0, internal.shopTodayImage.postShopToday, { dayKey: today });
      shopToday = true;
    } else if (
      settings.shopTodayEnabled &&
      settings.lastShopTodayKey === today &&
      minutes > postAt + AUTOMATION_WINDOW_MINUTES &&
      minutes < 23 * 60 + 30
    ) {
      // Live: redraw today's post if anything changed (the action checks; no change = no Slack call).
      await ctx.scheduler.runAfter(0, internal.shopTodayImage.refreshShopToday, { dayKey: today });
    }

    return { reminders, prompts, shopToday };
  },
});

/** Dry run for mentors: who would get tonight's reminder right now. `bunx convex run shopComms:previewReminders` */
export const previewReminders = internalQuery({
  args: { dayKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const dayKey = args.dayKey ?? (await currentShopDayKey(ctx));
    return { dayKey, reminders: await missingWrapupReminders(ctx, dayKey) };
  },
});

// ---------------------------------------------------------------------------
// Web: Shop > Plans tab (mentors, instructors, admins, leads)
// ---------------------------------------------------------------------------

export async function requireViewer(ctx: Ctx) {
  const userId = await getAuthUserId(ctx);
  const profile = userId
    ? await ctx.db
        .query("profiles")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first()
    : null;

  if (!profile || profile.status !== "active" || !(STAFF_ROLES.has(profile.role) || profile.role === "lead")) {
    throw new Error("Only mentors, instructors, admins, and leads can see shop plans.");
  }

  return profile;
}

type Person = { userId: Id<"users">; name: string; team: TeamNumber; subsystem?: string };

export const overview = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireViewer(ctx);
    const now = Date.now();
    const weeks = await planningWeeks(ctx, now);
    const profiles = (
      await ctx.db
        .query("profiles")
        .withIndex("by_status", (q) => q.eq("status", "active"))
        .take(1000)
    ).filter((profile) => PLANNER_ROLES.has(profile.role));

    // Seasons, subsystems and memberships per team.
    const subsystemNames = new Map<string, string>();
    const roster: {
      team: TeamNumber;
      seasonId: Id<"seasons">;
      subsystems: { id: Id<"subsystems">; name: string }[];
    }[] = [];

    for (const team of TEAMS) {
      const season = await activeSeasonFor(ctx, team);
      if (!season) continue;
      const subsystems = await subsystemsFor(ctx, season._id);
      subsystems.forEach((row) => subsystemNames.set(row._id, row.name));
      roster.push({ team, seasonId: season._id, subsystems: subsystems.map((row) => ({ id: row._id, name: row.name })) });
    }

    const people = new Map<Id<"users">, Person & { subsystemId?: Id<"subsystems">; seasonId?: Id<"seasons"> }>();

    for (const profile of profiles) {
      const team = teamForProfile(profile);
      const season = roster.find((row) => row.team === team);
      const membership = season ? await membershipFor(ctx, profile.userId, season.seasonId) : null;
      people.set(profile.userId, {
        userId: profile.userId,
        name: await profileName(ctx, profile),
        team,
        seasonId: season?.seasonId,
        subsystemId: membership?.subsystemId,
        subsystem: membership ? subsystemNames.get(membership.subsystemId) : undefined,
      });
    }

    const personRow = (userId: Id<"users">) => {
      const person = people.get(userId);
      return person
        ? { userId, name: person.name, team: person.team, subsystem: person.subsystem }
        : null;
    };
    const sortPeople = <T extends { name: string }>(rows: T[]) => rows.sort((a, b) => a.name.localeCompare(b.name));

    // Upcoming days: who planned to come, and roughly when.
    const { startFor } = await shopWeekSchedule(ctx);
    const upcoming = await Promise.all(
      [...weeks.thisWeek.days, ...weeks.nextWeek.days].map(async (dayKey) => {
        const startMinutes = startFor(dayKey);
        const planned = (await comingOn(ctx, dayKey))
          .map((row) => {
            const person = personRow(row.userId);
            return person ? { ...person, arrivalMinutes: row.arrivalMinutes ?? startMinutes } : null;
          })
          .filter((row) => row !== null)
          .sort((a, b) => a.arrivalMinutes - b.arrivalMinutes || a.name.localeCompare(b.name));
        return { dayKey, label: dayLabel(dayKey), startMinutes, people: planned };
      }),
    );

    // Tonight: wrap-up status per subsystem.
    const tonightKey = await currentShopDayKey(ctx, now);
    const { userIds: signedInTonight, hadSession: shopTonight } = await signedInOn(ctx, tonightKey);
    const plannedTonight = await plannedOn(ctx, tonightKey);
    const wrapups = await wrapupsOn(ctx, tonightKey);
    const tonight = await Promise.all(
      roster.flatMap((season) =>
        season.subsystems.map(async (subsystem) => {
          const posts = wrapups.filter((row) => row.subsystemId === subsystem.id);
          const members = [...people.values()].filter((person) => person.subsystemId === subsystem.id);
          return {
            team: season.team,
            subsystemId: subsystem.id,
            name: subsystem.name,
            wrapup: posts[0]
              ? {
                  postedBy: await nameForUser(ctx, posts[0].postedByUserId),
                  createdAt: posts[0].createdAt,
                  permalink: posts[0].slackPermalink,
                }
              : null,
            here: sortPeople(members.filter((person) => signedInTonight.has(person.userId)).map((p) => ({ name: p.name }))),
            planned: sortPeople(members.filter((person) => plannedTonight.has(person.userId)).map((p) => ({ name: p.name }))),
          };
        }),
      ),
    );

    // Last 14 days with a shop session: planned vs. signed in.
    const comparison: {
      dayKey: string;
      label: string;
      plannedCount: number;
      signedInCount: number;
      plannedNoSignIn: { name: string }[];
      signedInNotPlanned: { name: string }[];
    }[] = [];
    const todayStart = shopDayBounds(now).start;

    for (let back = 0; back <= 14; back += 1) {
      const dayKey = shopLocalDayKey(todayStart - back * 24 * 60 * 60 * 1000 + 12 * 60 * 60 * 1000);
      const { userIds, hadSession } = await signedInOn(ctx, dayKey);
      if (!hadSession) continue;
      const planned = await plannedOn(ctx, dayKey);
      const named = (ids: Id<"users">[]) =>
        sortPeople(ids.map((id) => people.get(id)).filter((p) => p !== undefined).map((p) => ({ name: p.name })));
      comparison.push({
        dayKey,
        label: dayLabel(dayKey),
        plannedCount: [...planned].filter((id) => people.has(id)).length,
        signedInCount: [...userIds].filter((id) => people.has(id)).length,
        plannedNoSignIn: named([...planned].filter((id) => !userIds.has(id))),
        signedInNotPlanned: named([...userIds].filter((id) => !planned.has(id))),
      });
    }

    const settings = await commsSettings(ctx);

    return {
      canEditSettings: STAFF_ROLES.has(viewer.role),
      settings: {
        ...DEFAULT_COMMS_SETTINGS,
        ...(settings
          ? {
              remindersEnabled: settings.remindersEnabled,
              reminderMinutes: settings.reminderMinutes,
              checkInPromptEnabled: settings.checkInPromptEnabled,
              checkInPromptDay: settings.checkInPromptDay,
              checkInPromptMinutes: settings.checkInPromptMinutes,
            }
          : {}),
        channel5199: settings?.channel5199 ?? "",
        channel9271: settings?.channel9271 ?? "",
        planThroughDayKey: settings?.planThroughDayKey ?? "",
        shopTodayChannel: settings?.shopTodayChannel ?? "",
        shopTodayEnabled: settings?.shopTodayEnabled ?? false,
        shopTodayLeadMinutes: settings?.shopTodayLeadMinutes ?? DEFAULT_SHOP_TODAY_LEAD,
      },
      upcoming,
      tonight: { dayKey: tonightKey, label: dayLabel(tonightKey), shopTonight, subsystems: tonight },
      comparison,
      roster: roster.map((season) => ({
        team: season.team,
        seasonId: season.seasonId,
        subsystems: season.subsystems,
        people: sortPeople(
          [...people.values()]
            .filter((person) => person.team === season.team)
            .map((person) => ({ userId: person.userId, name: person.name, subsystemId: person.subsystemId ?? null })),
        ),
      })),
    };
  },
});

function checkMinutes(value: number) {
  if (!Number.isInteger(value) || value < 0 || value >= 24 * 60) {
    throw new Error("Times must be between 12:00 AM and 11:59 PM.");
  }
}

function checkChannel(value: string) {
  const channel = value.trim();

  if (channel && !/^[CG][A-Z0-9]{6,}$/.test(channel)) {
    throw new Error("Channel IDs look like C0A4NGGLVU3. In Slack: open the channel, click its name, and copy the ID at the bottom.");
  }

  return channel || undefined;
}

export const updateSettings = mutation({
  args: {
    channel5199: v.string(),
    channel9271: v.string(),
    remindersEnabled: v.boolean(),
    reminderMinutes: v.number(),
    checkInPromptEnabled: v.boolean(),
    checkInPromptDay: v.number(),
    checkInPromptMinutes: v.number(),
    planThroughDayKey: v.string(),
    shopTodayChannel: v.string(),
    shopTodayEnabled: v.boolean(),
    shopTodayLeadMinutes: v.number(),
  },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);

    if (!STAFF_ROLES.has(viewer.role)) {
      throw new Error("Only mentors, instructors, and admins can change these settings.");
    }

    checkMinutes(args.reminderMinutes);
    checkMinutes(args.checkInPromptMinutes);

    if (!Number.isInteger(args.checkInPromptDay) || args.checkInPromptDay < 0 || args.checkInPromptDay > 6) {
      throw new Error("Pick a day for the weekly check-in message.");
    }

    const planThrough = args.planThroughDayKey.trim();

    if (planThrough && !/^\d{4}-\d{2}-\d{2}$/.test(planThrough)) {
      throw new Error("Pick a date for the end of the season.");
    }

    if (!Number.isInteger(args.shopTodayLeadMinutes) || args.shopTodayLeadMinutes < 0 || args.shopTodayLeadMinutes > 180) {
      throw new Error("Post the shop-today picture between 0 and 180 minutes before opening.");
    }

    const shopTodayChannel = checkChannel(args.shopTodayChannel);

    if (args.shopTodayEnabled && !shopTodayChannel) {
      throw new Error("Add the #shop-today channel ID before turning on the shop-today post.");
    }

    const values = {
      channel5199: checkChannel(args.channel5199),
      channel9271: checkChannel(args.channel9271),
      remindersEnabled: args.remindersEnabled,
      reminderMinutes: args.reminderMinutes,
      checkInPromptEnabled: args.checkInPromptEnabled,
      checkInPromptDay: args.checkInPromptDay,
      checkInPromptMinutes: args.checkInPromptMinutes,
      planThroughDayKey: planThrough || undefined,
      shopTodayChannel,
      shopTodayEnabled: args.shopTodayEnabled,
      shopTodayLeadMinutes: args.shopTodayLeadMinutes,
      updatedBy: viewer.userId,
      updatedAt: Date.now(),
    };
    const existing = await commsSettings(ctx);

    if (existing) {
      await ctx.db.patch(existing._id, values);
      return existing._id;
    }

    return await ctx.db.insert("shopCommsSettings", { key: SETTINGS_KEY, ...values });
  },
});

/** Mentors and leads can fix someone's subsystem from the web. */
export const setMemberSubsystem = mutation({
  args: { userId: v.id("users"), seasonId: v.id("seasons"), subsystemId: v.union(v.id("subsystems"), v.null()) },
  handler: async (ctx, args) => {
    await requireViewer(ctx);
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();

    if (!profile || profile.status !== "active") {
      throw new Error("That person isn't active.");
    }

    await setMembership(ctx, profile, args.seasonId, args.subsystemId);
    return null;
  },
});
