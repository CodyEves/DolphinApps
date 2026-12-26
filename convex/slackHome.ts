import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import {
  escapeMrkdwn,
  randomToken,
  sha256Hex,
  siteUrl,
  slackApi,
  slackApiGet,
  slackLinkUrl,
} from "./lib/slack";
import { STAFF_ROLES, slackLinkForSlackUser } from "./lib/slackIdentity";
import { formatShort } from "./lib/shopPlanTimes";
import { CORRECTION_WINDOW_DAYS } from "./attendanceCorrections";
import type { RobotHome } from "./robot";
import { robotHomeBlocks } from "./robotSlack";
import type { PlanData } from "./shopComms";
import { dayLabel } from "./shopComms";
import { ACTION_PLAN_OPEN, ACTION_WRAPUP_OPEN } from "./shopCommsSlack";
import { shopHomeBlocks, type HomeQueue } from "./shopQueueSlack";
import {
  displayNameFor,
  intervalMinutesWithin,
  shopAutoCloseAt,
  shopSeasonStart,
  shopWeekBounds,
} from "./shopAttendance";

// ---------------------------------------------------------------------------
// Constants shared with the interactivity handler (convex/slackEvents.ts)
// ---------------------------------------------------------------------------

export const ACTION_SHOP_SIGN_IN = "shop_sign_in";
export const ACTION_SHOP_SIGN_OUT = "shop_sign_out";
export const ACTION_HOME_REFRESH = "home_refresh";
export const ACTION_HOME_NAV = "home_nav";
export const ACTION_HOME_MORE = "home_more";
export const ACTION_OPEN_APPS = "open_apps";
export const ACTION_CONNECT_ACCOUNT = "connect_account";
export const SHOP_CODE_MODAL = "shop_code_modal";
export const SHOP_CODE_BLOCK = "code_block";
export const SHOP_CODE_INPUT = "code_input";
export const ACTION_SHOP_OPEN = "shop_open";
export const ACTION_SHOP_CLOSE = "shop_close";
export const ACTION_FIX_TIME = "fix_time";
export const ACTION_MISSED_SESSION = "missed_session";
export const FIX_TIME_MODAL = "fix_time_modal";
export const MISSED_SESSION_MODAL = "missed_session_modal";
export const SIGN_IN_BLOCK = "sign_in_block";
export const SIGN_OUT_BLOCK = "sign_out_block";
export const REASON_BLOCK = "reason_block";
export const PICKER_INPUT = "picker";
export const REASON_INPUT = "reason";

const LEADERBOARD_SIZE = 5;
const LEADERBOARD_ROLES = new Set<Doc<"profiles">["role"]>(["student", "lead"]);
const MAX_LISTED_QUALS = 15;
const DAY_MS = 24 * 60 * 60 * 1000;
const CORRECTION_WINDOW_MS = CORRECTION_WINDOW_DAYS * DAY_MS;
const MAX_LISTED_FIXES = 5;

const PROGRAM_LABELS: Record<NonNullable<Doc<"profiles">["primaryProgram"]>, string> = {
  frc_5199: "5199 Robot Dolphins",
  frc_9271: "9271 Electromechanical Porpoises",
};

const ROLE_LABELS: Record<Doc<"profiles">["role"], string> = {
  student: "Student",
  lead: "Student lead",
  mentor: "Mentor",
  instructor: "Instructor",
  admin: "Admin",
  guest: "Guest",
  kiosk: "Kiosk",
};

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

export type HomeData =
  | { linked: false }
  | {
      linked: true;
      name: string;
      roleLabel: string;
      programLabel?: string;
      shop: { isOpen: boolean; openedAt?: number; autoClosesAt?: number; signedInCount?: number };
      /** "trusted" staff get Open/Close shop buttons; "untrusted" staff get a hint. */
      staff: "trusted" | "untrusted" | null;
      me: {
        signedInAt?: number;
        weekMinutes: number;
        seasonVerifiedMinutes: number;
        seasonNeedsReviewMinutes: number;
        needsReviewCount: number;
        seasonShopDays: number;
        seasonEvents: number;
      };
      leaderboard: { name: string; minutes: number; isMe: boolean }[];
      myRank?: number;
      rankedCount: number;
      quals: { tools: string[]; badges: string[]; lessonsCompleted: number };
      /** Auto-closed sessions the student can still ask to fix. */
      fixable: { attendanceSessionId: string; signInAt: number; autoClosedAt?: number }[];
      pendingRequests: { kind: "fix_sign_out" | "missed_session"; signInAt: number; signOutAt: number }[];
      generatedAt: number;
    };

async function profileForUser(ctx: QueryCtx, userId: Id<"users">) {
  return await ctx.db
    .query("profiles")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
}

export const homeData = internalQuery({
  args: { slackUserId: v.string() },
  handler: async (ctx, args): Promise<HomeData> => {
    const link = await slackLinkForSlackUser(ctx, args.slackUserId);
    const profile = link ? await ctx.db.get(link.profileId) : null;

    if (!link || !profile || profile.status !== "active") {
      return { linked: false };
    }

    const now = Date.now();
    const userId = profile.userId;
    const user = await ctx.db.get(userId);
    const week = shopWeekBounds(now);
    const seasonStart = shopSeasonStart(now);

    // Shop status
    const activeShop = await ctx.db
      .query("shopSessions")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .first();

    // My attendance this season
    const mySessions = (
      await ctx.db
        .query("attendanceSessions")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect()
    ).filter((item) => item.status !== "void");
    const openSession = mySessions.find((item) => item.status === "open");
    let seasonVerifiedMinutes = 0;
    let seasonNeedsReviewMinutes = 0;
    let needsReviewCount = 0;
    const shopDays = new Set<Id<"shopSessions">>();

    for (const item of mySessions) {
      if (item.signInAt < seasonStart) {
        continue;
      }

      shopDays.add(item.shopSessionId);
      const minutes = item.signOutAt
        ? Math.max(0, Math.round((item.signOutAt - item.signInAt) / 60000))
        : 0;

      if (item.status === "complete") {
        seasonVerifiedMinutes += minutes;
      } else if (item.status === "needs_review") {
        seasonNeedsReviewMinutes += minutes;
        needsReviewCount += 1;
      }
    }

    const seasonEvents = (
      await ctx.db
        .query("eventAttendanceRecords")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect()
    ).filter((item) => item.checkedInAt >= seasonStart).length;

    // Weekly leaderboard (same math as the shop display, students + leads only).
    // Sessions never run past the 5 AM auto-close, so looking back one day
    // before the week starts catches every session that overlaps the week.
    const weekSessions = (
      await ctx.db
        .query("attendanceSessions")
        .withIndex("by_sign_in_at", (q) => q.gte("signInAt", week.start - DAY_MS))
        .collect()
    ).filter((item) => item.status !== "void");
    const weekTotals = new Map<Id<"users">, number>();

    for (const item of weekSessions) {
      const minutes = intervalMinutesWithin(item, week.start, week.end, now);

      if (minutes > 0) {
        weekTotals.set(item.userId, (weekTotals.get(item.userId) ?? 0) + minutes);
      }
    }

    const ranked: { userId: Id<"users">; minutes: number }[] = [];

    for (const [rankedUserId, minutes] of weekTotals) {
      const rankedProfile = await profileForUser(ctx, rankedUserId);

      if (rankedProfile && LEADERBOARD_ROLES.has(rankedProfile.role)) {
        ranked.push({ userId: rankedUserId, minutes });
      }
    }

    ranked.sort((a, b) => b.minutes - a.minutes);
    const myRankIndex = ranked.findIndex((item) => item.userId === userId);
    const leaderboard = await Promise.all(
      ranked.slice(0, LEADERBOARD_SIZE).map(async (item) => {
        const rankedUser = await ctx.db.get(item.userId);
        const rankedProfile = await profileForUser(ctx, item.userId);

        return {
          name: displayNameFor(rankedProfile, rankedUser),
          minutes: item.minutes,
          isMe: item.userId === userId,
        };
      }),
    );

    // Qualifications
    const signOffs = await ctx.db
      .query("equipmentSignOffs")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    const tools: string[] = [];

    for (const signOff of signOffs) {
      if (signOff.status !== "approved" || (signOff.expiresAt && signOff.expiresAt <= now)) {
        continue;
      }

      const equipment = await ctx.db.get(signOff.equipmentId);

      if (equipment?.isActive) {
        tools.push(equipment.name);
      }
    }

    const userBadges = await ctx.db
      .query("userBadges")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    const badges: string[] = [];

    for (const userBadge of userBadges) {
      const badge = await ctx.db.get(userBadge.badgeId);

      if (badge?.isActive) {
        badges.push(badge.title);
      }
    }

    // Time sheet fixes
    const corrections = await ctx.db
      .query("attendanceCorrections")
      .withIndex("by_user_status", (q) => q.eq("userId", userId).eq("status", "pending"))
      .collect();
    const pendingSessionIds = new Set(
      corrections.map((item) => item.attendanceSessionId).filter(Boolean),
    );
    const fixable = mySessions
      .filter(
        (item) =>
          item.status === "needs_review" &&
          item.signInAt >= now - CORRECTION_WINDOW_MS &&
          !pendingSessionIds.has(item._id),
      )
      .sort((a, b) => b.signInAt - a.signInAt)
      .slice(0, MAX_LISTED_FIXES)
      .map((item) => ({
        attendanceSessionId: item._id as string,
        signInAt: item.signInAt,
        autoClosedAt: item.signOutAt,
      }));
    const pendingRequests = corrections
      .sort((a, b) => b.requestedSignInAt - a.requestedSignInAt)
      .map((item) => ({
        kind: item.kind,
        signInAt: item.requestedSignInAt,
        signOutAt: item.requestedSignOutAt,
      }));

    const lessonsCompleted = (
      await ctx.db
        .query("lessonProgress")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect()
    ).filter((item) => item.status === "completed").length;

    return {
      linked: true,
      name: displayNameFor(profile, user),
      roleLabel: ROLE_LABELS[profile.role],
      programLabel: profile.primaryProgram ? PROGRAM_LABELS[profile.primaryProgram] : undefined,
      shop: activeShop
        ? {
            isOpen: true,
            openedAt: activeShop.openedAt,
            autoClosesAt: shopAutoCloseAt(activeShop.openedAt),
            signedInCount: (
              await ctx.db
                .query("attendanceSessions")
                .withIndex("by_session_status", (q) =>
                  q.eq("shopSessionId", activeShop._id).eq("status", "open"),
                )
                .collect()
            ).length,
          }
        : { isOpen: false },
      staff: STAFF_ROLES.has(profile.role)
        ? link.trustedForStaffSignIn
          ? "trusted"
          : "untrusted"
        : null,
      me: {
        signedInAt: openSession?.signInAt,
        weekMinutes: weekTotals.get(userId) ?? 0,
        seasonVerifiedMinutes,
        seasonNeedsReviewMinutes,
        needsReviewCount,
        seasonShopDays: shopDays.size,
        seasonEvents,
      },
      leaderboard,
      myRank: myRankIndex >= 0 ? myRankIndex + 1 : undefined,
      rankedCount: ranked.length,
      quals: {
        tools: tools.sort((a, b) => a.localeCompare(b)),
        badges: badges.sort((a, b) => a.localeCompare(b)),
        lessonsCompleted,
      },
      fixable,
      pendingRequests,
      generatedAt: now,
    };
  },
});

// ---------------------------------------------------------------------------
// Block Kit
// ---------------------------------------------------------------------------

type Block = Record<string, unknown>;

function mrkdwn(text: string) {
  return { type: "mrkdwn", text };
}

function plain(text: string) {
  return { type: "plain_text", text, emoji: true };
}

function hours(minutes: number) {
  return `${(minutes / 60).toFixed(1)} h`;
}

function duration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;

  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** e.g. "Tue, Oct 6" in the viewer's time zone. */
function slackDay(timestamp: number) {
  const fallback = new Date(timestamp).toLocaleDateString("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  return `<!date^${Math.floor(timestamp / 1000)}^{date_short_pretty}|${fallback}>`;
}

/** Slack renders this in the viewer's own time zone. */
function slackTime(timestamp: number) {
  const fallback = new Date(timestamp).toLocaleTimeString("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "numeric",
    minute: "2-digit",
  });

  return `<!date^${Math.floor(timestamp / 1000)}^{time}|${fallback}>`;
}

function listOrNone(items: string[], none: string) {
  if (items.length === 0) {
    return `_${none}_`;
  }

  const shown = items.slice(0, MAX_LISTED_QUALS).map(escapeMrkdwn).join(", ");
  const extra = items.length - MAX_LISTED_QUALS;

  return extra > 0 ? `${shown} _and ${extra} more_` : shown;
}

function appsUrl(path = "/") {
  try {
    return `${siteUrl()}${path}`;
  } catch {
    return undefined;
  }
}

/**
 * The branded banner at the top of the Home tab: team blue, the logo, and
 * "Robot Dolphins From Outer Space". Served from the web app's public folder,
 * so it only appears once the website is deployed. Bump ?v= after replacing it;
 * Slack caches images by URL.
 */
function brandBanner(): Block[] {
  const url = appsUrl("/slack/home-banner.png?v=1");

  return url
    ? [{ type: "image", image_url: url, alt_text: "Dolphin Apps, Robot Dolphins From Outer Space" }]
    : [{ type: "header", text: plain("Dolphin Apps") }];
}

export function buildUnlinkedHomeView(connectUrl: string | undefined) {
  const blocks: Block[] = [
    ...brandBanner(),
    {
      type: "section",
      text: mrkdwn(
        "*Connect your Dolphin Apps account to get started.*\n" +
          "Once connected you can sign in to the shop from here, see your hours, " +
          "the weekly leaderboard, and your tool sign-offs.",
      ),
    },
  ];

  if (connectUrl) {
    blocks.push({
      type: "actions",
      elements: [
        {
          type: "button",
          action_id: ACTION_CONNECT_ACCOUNT,
          style: "primary",
          text: plain("Connect my account"),
          url: connectUrl,
        },
      ],
    });
  }

  blocks.push({
    type: "context",
    elements: [
      mrkdwn(
        "You'll sign in to Dolphin Apps with your username and password once. " +
          "The link expires in 2 hours, so reopen this tab for a fresh one. " +
          "No account yet? Ask a mentor.",
      ),
    ],
  });

  return { type: "home", blocks };
}

// ---------------------------------------------------------------------------
// Home tab: a short "Home" view plus Robot / Hours / Shop queue / Qualifications /
// Leaderboard views picked with the buttons along the top.
// ---------------------------------------------------------------------------

export const HOME_TABS = ["home", "robot", "hours", "queue", "quals", "leaders"] as const;
export type HomeTab = (typeof HOME_TABS)[number];

const TAB_LABELS: Record<HomeTab, string> = {
  home: "Home",
  robot: "Robot",
  hours: "Hours",
  queue: "Shop queue",
  quals: "Qualifications",
  leaders: "Leaderboard",
};

export function isHomeTab(value: string | undefined): value is HomeTab {
  return HOME_TABS.includes(value as HomeTab);
}

function weekdays(dayKeys: string[]) {
  return dayKeys.map((day) => dayLabel(day).split(" ")[0]).join(", ");
}

function navBlock(tab: HomeTab, showQueue: boolean, showRobot: boolean): Block {
  const dashboardUrl = appsUrl("/dashboard");

  return {
    type: "actions",
    block_id: "home_nav",
    elements: [
      ...HOME_TABS.filter((item) => (item !== "queue" || showQueue) && (item !== "robot" || showRobot)).map((item) => ({
        type: "button",
        action_id: `${ACTION_HOME_NAV}_${item}`,
        value: item,
        text: plain(TAB_LABELS[item]),
        ...(item === tab ? { style: "primary" } : {}),
      })),
      {
        type: "overflow",
        action_id: ACTION_HOME_MORE,
        options: [
          { text: plain("Refresh"), value: "refresh" },
          { text: plain("I forgot to sign in"), value: "missed" },
          ...(dashboardUrl ? [{ text: plain("Open Dolphin Apps"), value: "apps", url: dashboardUrl }] : []),
        ],
      },
    ],
  };
}

function shopButton(actionId: string, text: string, primary = false, value?: string): Block {
  return {
    type: "button",
    action_id: actionId,
    text: plain(text),
    ...(primary ? { style: "primary" } : {}),
    ...(value !== undefined ? { value } : {}),
  };
}

function rightNowBlocks(data: Extract<HomeData, { linked: true }>, plan: PlanData | null): Block[] {
  const blocks: Block[] = [];
  const firstName = data.name.split(" ")[0] || data.name;
  const hello = `*Hi, ${escapeMrkdwn(firstName)}.*`;

  if (data.shop.isOpen && data.me.signedInAt) {
    const elapsed = Math.max(0, Math.round((data.generatedAt - data.me.signedInAt) / 60000));
    blocks.push({
      type: "section",
      text: mrkdwn(
        `${hello} :large_green_circle: Shop is open and you're signed in\nSince ${slackTime(data.me.signedInAt)} · ${duration(elapsed)} so far`,
      ),
      accessory: shopButton(ACTION_SHOP_SIGN_OUT, "Sign out", false, "out"),
    });
  } else if (data.shop.isOpen) {
    blocks.push({
      type: "section",
      text: mrkdwn(`${hello} :large_green_circle: Shop is open (since ${slackTime(data.shop.openedAt!)})\nYou're not signed in yet.`),
      accessory: shopButton(ACTION_SHOP_SIGN_IN, "Sign in", true, "in"),
    });
  } else {
    blocks.push({
      type: "section",
      text: mrkdwn(
        data.me.signedInAt
          ? `${hello} :white_circle: Shop is closed\nYou still have an open sign-in from ${slackTime(data.me.signedInAt)}. It will be flagged for review.`
          : `${hello} :white_circle: Shop is closed.`,
      ),
    });
  }

  // Tonight's wrap-up (shop nights only).
  if (plan?.tonight.isShopDay && plan.subsystems.length > 0) {
    const name = plan.mySubsystemName ? escapeMrkdwn(plan.mySubsystemName) : "";
    const wrapup = plan.tonight.myWrapup;

    blocks.push({
      type: "section",
      text: mrkdwn(
        !name
          ? ":memo: *Tonight's wrap-ups*\nPost one for your subsystem before you leave."
          : wrapup
            ? `:white_check_mark: *${name} wrap-up posted* by ${escapeMrkdwn(wrapup.postedBy)}${wrapup.permalink ? ` · <${wrapup.permalink}|view>` : ""}`
            : `:memo: *Tonight's ${name} wrap-up isn't posted yet*\nOne person from ${name} posts it before you leave.`,
      ),
      accessory: shopButton(
        ACTION_WRAPUP_OPEN,
        wrapup ? "Add an update" : "Post wrap-up",
        Boolean(name && !wrapup),
        plan.mySubsystemId ?? "",
      ),
    });
  }

  // Mentor controls.
  if (data.staff === "trusted") {
    blocks.push({
      type: "section",
      text: mrkdwn(
        data.shop.isOpen
          ? `*Mentor* · ${data.shop.signedInCount ?? 0} signed in · auto-closes ${slackTime(data.shop.autoClosesAt!)}`
          : "*Mentor* · open the shop so students can sign in.",
      ),
      accessory: data.shop.isOpen
        ? {
            type: "button",
            action_id: ACTION_SHOP_CLOSE,
            style: "danger",
            text: plain("Close shop"),
            confirm: {
              title: plain("Close the shop?"),
              text: mrkdwn(
                `${data.shop.signedInCount ?? 0} student(s) still signed in will be signed out and flagged for review.`,
              ),
              confirm: plain("Close shop"),
              deny: plain("Cancel"),
              style: "danger",
            },
          }
        : shopButton(ACTION_SHOP_OPEN, "Open shop", true),
    });
  } else if (data.staff === "untrusted") {
    blocks.push({
      type: "context",
      elements: [mrkdwn("*Mentor:* ask an admin to trust your Slack link to get Open/Close shop buttons here.")],
    });
  }

  return blocks;
}

function fixBlocks(data: Extract<HomeData, { linked: true }>): Block[] {
  return data.fixable.map((item) => ({
    type: "section",
    text: mrkdwn(
      `${slackDay(item.signInAt)} · signed in ${slackTime(item.signInAt)}` +
        (item.autoClosedAt ? `, auto-closed ${slackTime(item.autoClosedAt)}` : ""),
    ),
    accessory: shopButton(ACTION_FIX_TIME, "Fix time", false, item.attendanceSessionId),
  }));
}

function pendingBlock(data: Extract<HomeData, { linked: true }>): Block[] {
  if (data.pendingRequests.length === 0) return [];

  return [
    {
      type: "context",
      elements: [
        mrkdwn(
          ":hourglass_flowing_sand: Waiting for a mentor: " +
            data.pendingRequests
              .map(
                (item) =>
                  `${slackDay(item.signInAt)} ${slackTime(item.signInAt)}–${slackTime(item.signOutAt)}` +
                  (item.kind === "missed_session" ? " (missed sign-in)" : ""),
              )
              .join(", "),
        ),
      ],
    },
  ];
}

/** Only things the person should act on. Empty when there's nothing. */
function needsYouBlocks(
  data: Extract<HomeData, { linked: true }>,
  shopQueue: HomeQueue,
  plan: PlanData | null,
  robot: RobotHome,
): Block[] {
  const items: Block[] = [];

  if (data.me.needsReviewCount > 0) {
    items.push({
      type: "section",
      text: mrkdwn(
        `:warning: *${data.me.needsReviewCount} sign-out${data.me.needsReviewCount === 1 ? "" : "s"} to fix.* ` +
          `You didn't sign out, so ${hours(data.me.seasonNeedsReviewMinutes)} won't count until it's fixed.`,
      ),
    });
    items.push(...fixBlocks(data));
  }

  items.push(...pendingBlock(data));

  const claimed = shopQueue?.mine.length ?? 0;

  if (claimed > 0) {
    items.push({
      type: "section",
      text: mrkdwn(`:large_blue_circle: *You have ${claimed} shop job${claimed === 1 ? "" : "s"} claimed.*`),
      accessory: shopButton(`${ACTION_HOME_NAV}_queue`, "Open queue", false, "queue"),
    });
  }

  const checks = robot?.myChecks.length ?? 0;

  if (checks > 0) {
    items.push({
      type: "section",
      text: mrkdwn(`:mag: *${checks} CAD check${checks === 1 ? " needs" : "s need"} you.*`),
      accessory: shopButton(`${ACTION_HOME_NAV}_robot`, "Open Robot", false, "robot"),
    });
  }

  if (plan?.isPlanner) {
    const openDays = [...plan.thisWeek.days, ...plan.nextWeek.days].filter((day) => plan.choices[day] === undefined);
    const needsSubsystem = plan.subsystems.length > 0 && !plan.mySubsystemId;
    const needsDays = openDays.length > 0;
    const daysText = `${openDays.length} shop day${openDays.length === 1 ? "" : "s"}`;

    if (needsDays || needsSubsystem) {
      items.push({
        type: "section",
        text: mrkdwn(
          needsDays && needsSubsystem
            ? `:calendar: *Plan ${daysText} and pick your subsystem.*`
            : needsSubsystem
              ? ":jigsaw: *Pick your subsystem* so wrap-up reminders reach you."
              : `:calendar: *${daysText} not planned yet.* Say about when you'll get there, or Not coming.`,
        ),
        accessory: shopButton(ACTION_PLAN_OPEN, "Plan my days", true),
      });
    }
  }

  return items.length ? [{ type: "section", text: mrkdwn("*Needs you*") }, ...items] : [];
}

function thisWeekBlocks(data: Extract<HomeData, { linked: true }>, plan: PlanData | null): Block[] {
  const fields = [];

  if (plan) {
    const withTimes = (days: string[]) =>
      days
        .filter((day) => typeof plan.choices[day] === "number")
        .map((day) => `${weekdays([day])} ${formatShort(plan.choices[day] as number)}`)
        .join(", ");
    const coming = withTimes(plan.thisWeek.days);
    const next = withTimes(plan.nextWeek.days);
    fields.push(mrkdwn(`*Coming*\n${coming || "_Not planned_"}${next ? `\n_Next week: ${next}_` : ""}`));
  }

  fields.push(
    mrkdwn(`*Hours*\n${hours(data.me.weekMinutes)}`),
    mrkdwn(`*Rank*\n${data.myRank ? `#${data.myRank} of ${data.rankedCount}` : "_No hours yet_"}`),
    mrkdwn(`*Season*\n${hours(data.me.seasonVerifiedMinutes)} verified`),
  );

  if (plan?.mySubsystemName) {
    fields.push(mrkdwn(`*Subsystem*\n${escapeMrkdwn(plan.mySubsystemName)}`));
  }

  return [
    {
      type: "section",
      text: mrkdwn("*This week*"),
      ...(plan ? { accessory: shopButton(ACTION_PLAN_OPEN, "Plan days") } : {}),
    },
    { type: "section", fields },
  ];
}

function hoursTabBlocks(data: Extract<HomeData, { linked: true }>): Block[] {
  return [
    {
      type: "section",
      text: mrkdwn("*Your hours*"),
      fields: [
        mrkdwn(`*This week*\n${hours(data.me.weekMinutes)}`),
        mrkdwn(`*This season (verified)*\n${hours(data.me.seasonVerifiedMinutes)}`),
        mrkdwn(`*Shop days this season*\n${data.me.seasonShopDays}`),
        mrkdwn(`*Events this season*\n${data.me.seasonEvents}`),
      ],
    },
    { type: "divider" },
    {
      type: "section",
      text: mrkdwn(
        data.me.needsReviewCount > 0
          ? `*Time sheet*\n:warning: ${data.me.needsReviewCount} session${data.me.needsReviewCount === 1 ? " was" : "s were"} auto-closed because you didn't sign out (${hours(data.me.seasonNeedsReviewMinutes)}). They don't count until fixed.`
          : "*Time sheet*\nForgot to sign in or out? Ask for a fix and a mentor will approve it.",
      ),
      accessory: shopButton(ACTION_MISSED_SESSION, "I forgot to sign in"),
    },
    ...fixBlocks(data),
    ...pendingBlock(data),
  ];
}

function qualsTabBlocks(data: Extract<HomeData, { linked: true }>): Block[] {
  const dashboardUrl = appsUrl("/dashboard");

  return [
    {
      type: "section",
      fields: [
        mrkdwn(`*Tools*\n${data.quals.tools.length}`),
        mrkdwn(`*Badges*\n${data.quals.badges.length}`),
        mrkdwn(`*Lessons completed*\n${data.quals.lessonsCompleted}`),
      ],
    },
    { type: "section", text: mrkdwn(`*Tools you're signed off on*\n${listOrNone(data.quals.tools, "No tool sign-offs yet")}`) },
    { type: "section", text: mrkdwn(`*Badges*\n${listOrNone(data.quals.badges, "No badges yet")}`) },
    ...(dashboardUrl
      ? [{ type: "context", elements: [mrkdwn(`<${dashboardUrl}|See your training and sign-offs in Dolphin Apps>`)] }]
      : []),
  ];
}

function leadersTabBlocks(data: Extract<HomeData, { linked: true }>): Block[] {
  const lines =
    data.leaderboard.length > 0
      ? data.leaderboard.map((row, index) => {
          const line = `${index + 1}. ${escapeMrkdwn(row.name)} · ${hours(row.minutes)}`;
          return row.isMe ? `*${line}  (you)*` : line;
        })
      : ["_No shop hours logged yet this week._"];

  return [
    { type: "section", text: mrkdwn(`*This week's leaderboard*\n${lines.join("\n")}`) },
    ...(data.myRank && data.myRank > LEADERBOARD_SIZE
      ? [{ type: "context", elements: [mrkdwn(`You're #${data.myRank} of ${data.rankedCount} this week.`)] }]
      : []),
  ];
}

export function buildHomeView(
  data: Extract<HomeData, { linked: true }>,
  shopQueue: HomeQueue = null,
  shopPlan: PlanData | null = null,
  tab: HomeTab = "home",
  robot: RobotHome = null,
) {
  const current: HomeTab = (tab === "queue" && !shopQueue) || (tab === "robot" && !robot) ? "home" : tab;
  const blocks: Block[] = [];

  if (current === "home") {
    blocks.push(...brandBanner());
  }

  blocks.push(navBlock(current, Boolean(shopQueue), Boolean(robot)), { type: "divider" });

  if (current === "home") {
    blocks.push(...rightNowBlocks(data, shopPlan));
    const needs = needsYouBlocks(data, shopQueue, shopPlan, robot);

    if (needs.length) {
      blocks.push({ type: "divider" }, ...needs);
    }

    blocks.push({ type: "divider" }, ...thisWeekBlocks(data, shopPlan));
  } else if (current === "robot") {
    blocks.push(...robotHomeBlocks(robot));
  } else if (current === "hours") {
    blocks.push(...hoursTabBlocks(data));
  } else if (current === "queue") {
    blocks.push(...shopHomeBlocks(shopQueue));
  } else if (current === "quals") {
    blocks.push(...qualsTabBlocks(data));
  } else {
    blocks.push(...leadersTabBlocks(data));
  }

  blocks.push({ type: "context", elements: [mrkdwn(`Updated ${slackTime(data.generatedAt)}`)] });

  return { type: "home", blocks };
}

export function buildShopCodeModal(action: "in" | "out") {
  return {
    type: "modal",
    callback_id: SHOP_CODE_MODAL,
    private_metadata: JSON.stringify({ action }),
    title: plain(action === "in" ? "Sign in to shop" : "Sign out of shop"),
    submit: plain(action === "in" ? "Sign in" : "Sign out"),
    close: plain("Cancel"),
    blocks: [
      {
        type: "input",
        block_id: SHOP_CODE_BLOCK,
        label: plain("Shop code"),
        hint: plain("It changes about every minute, so enter it right away."),
        element: {
          type: "plain_text_input",
          action_id: SHOP_CODE_INPUT,
          placeholder: plain("Code from the shop screen"),
          max_length: 32,
        },
      },
    ],
  };
}

function reasonInput(placeholder: string) {
  return {
    type: "input",
    block_id: REASON_BLOCK,
    label: plain("What happened?"),
    element: {
      type: "plain_text_input",
      action_id: REASON_INPUT,
      multiline: true,
      max_length: 500,
      placeholder: plain(placeholder),
    },
  };
}

function dateTimeInput(blockId: string, label: string, initial: number, hint?: string) {
  return {
    type: "input",
    block_id: blockId,
    label: plain(label),
    ...(hint ? { hint: plain(hint) } : {}),
    element: {
      type: "datetimepicker",
      action_id: PICKER_INPUT,
      initial_date_time: Math.floor(initial / 1000),
    },
  };
}

export function buildFixTimeModal(args: {
  attendanceSessionId: string;
  signInAt: number;
  autoClosedAt?: number;
}) {
  const latest = args.autoClosedAt ?? Date.now();
  const initial = Math.min(args.signInAt + 2 * 60 * 60 * 1000, latest);

  return {
    type: "modal",
    callback_id: FIX_TIME_MODAL,
    private_metadata: JSON.stringify({ attendanceSessionId: args.attendanceSessionId }),
    title: plain("Fix sign-out time"),
    submit: plain("Send to mentor"),
    close: plain("Cancel"),
    blocks: [
      {
        type: "section",
        text: mrkdwn(
          `You signed in ${slackDay(args.signInAt)} at ${slackTime(args.signInAt)}` +
            (args.autoClosedAt ? ` and the shop auto-closed you at ${slackTime(args.autoClosedAt)}.` : "."),
        ),
      },
      dateTimeInput(SIGN_OUT_BLOCK, "When did you actually leave?", initial),
      reasonInput("Forgot to sign out, left when cleanup was done."),
      {
        type: "context",
        elements: [mrkdwn("A mentor approves or denies this in Slack. You'll get a message either way.")],
      },
    ],
  };
}

export function buildMissedSessionModal() {
  const now = Date.now();

  return {
    type: "modal",
    callback_id: MISSED_SESSION_MODAL,
    title: plain("Forgot to sign in"),
    submit: plain("Send to mentor"),
    close: plain("Cancel"),
    blocks: [
      {
        type: "section",
        text: mrkdwn(
          `Add a shop session you forgot to sign in for (last ${CORRECTION_WINDOW_DAYS} days). ` +
            "If you signed in but forgot to sign out, use *Fix time* instead.",
        ),
      },
      dateTimeInput(SIGN_IN_BLOCK, "When did you arrive?", now - 3 * 60 * 60 * 1000),
      dateTimeInput(SIGN_OUT_BLOCK, "When did you leave?", now - 60 * 60 * 1000),
      reasonInput("Forgot to scan in, was working on the intake with Avery."),
    ],
  };
}

export function buildMessageModal(title: string, text: string) {
  return {
    type: "modal",
    title: plain(title),
    close: plain("Done"),
    blocks: [{ type: "section", text: mrkdwn(text) }],
  };
}

// ---------------------------------------------------------------------------
// Publishing
// ---------------------------------------------------------------------------

export const homeTabFor = internalQuery({
  args: { slackUserId: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("slackHomeTabs")
      .withIndex("by_slack_user", (q) => q.eq("slackUserId", args.slackUserId))
      .first();

    return row?.tab ?? "home";
  },
});

export const setHomeTab = internalMutation({
  args: { slackUserId: v.string(), tab: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("slackHomeTabs")
      .withIndex("by_slack_user", (q) => q.eq("slackUserId", args.slackUserId))
      .first();

    if (row) {
      if (row.tab !== args.tab) await ctx.db.patch(row._id, { tab: args.tab, updatedAt: Date.now() });
    } else {
      await ctx.db.insert("slackHomeTabs", { slackUserId: args.slackUserId, tab: args.tab, updatedAt: Date.now() });
    }
  },
});

/**
 * Rebuilds and publishes one person's Home tab. Safe to call often. Pass `tab`
 * to switch views (it's remembered); without it, the last view is kept.
 */
export const publishHome = internalAction({
  args: { slackUserId: v.string(), tab: v.optional(v.string()) },
  handler: async (ctx, args) => {
    if (!process.env.SLACK_BOT_TOKEN) {
      return { published: false, reason: "SLACK_BOT_TOKEN not set" };
    }

    const data: HomeData = await ctx.runQuery(internal.slackHome.homeData, {
      slackUserId: args.slackUserId,
    });
    let view;

    if (data.linked) {
      const shopQueue: HomeQueue = await ctx.runQuery(internal.shop.homeQueue, { slackUserId: args.slackUserId });
      const shopPlan: PlanData | null = await ctx.runQuery(internal.shopComms.slackPlanData, {
        slackUserId: args.slackUserId,
      });
      const robot: RobotHome = await ctx.runQuery(internal.robot.slackHomeData, { slackUserId: args.slackUserId });
      let tab: string = args.tab ?? (await ctx.runQuery(internal.slackHome.homeTabFor, { slackUserId: args.slackUserId }));

      if (!isHomeTab(tab)) tab = "home";
      if (args.tab !== undefined) {
        await ctx.runMutation(internal.slackHome.setHomeTab, { slackUserId: args.slackUserId, tab });
      }

      view = buildHomeView(data, shopQueue, shopPlan, isHomeTab(tab) ? tab : "home", robot);
    } else {
      let connectUrl: string | undefined;

      try {
        // Put the person's real Slack name on the token so the link page shows
        // whose Slack account is being connected.
        const info = await slackApiGet("users.info", { user: args.slackUserId });
        const slackUser = info.ok
          ? (info.user as { team_id?: string; real_name?: string; profile?: { real_name?: string } })
          : undefined;
        const token = randomToken();
        await ctx.runMutation(internal.shopAttendance.createSlackLinkToken, {
          tokenHash: await sha256Hex(token),
          slackUserId: args.slackUserId,
          slackTeamId: slackUser?.team_id,
          slackUserName: slackUser?.profile?.real_name || slackUser?.real_name || undefined,
          expiresAt: Date.now() + 2 * 60 * 60 * 1000,
        });
        connectUrl = slackLinkUrl(token);
      } catch (error) {
        console.error("Could not create Slack link token", error);
      }

      view = buildUnlinkedHomeView(connectUrl);
    }

    const result = await slackApi("views.publish", { user_id: args.slackUserId, view });

    if (!result.ok) {
      console.error("views.publish failed", args.slackUserId, result.error, result);
    }

    return { published: result.ok, reason: result.error };
  },
});
