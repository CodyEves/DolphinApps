import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";

import { internalMutation, mutation, query } from "./_generated/server";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { requireTrustedStaff } from "./lib/slackIdentity";
import { attendanceStatusValidator } from "./lib/validators";
const shopScheduleEntryValidator = v.object({
  dayOfWeek: v.number(),
  isActive: v.boolean(),
  startMinutes: v.number(),
});

const SHOP_TIME_ZONE = "America/Los_Angeles";
const SHOP_SCHEDULE_KEY = "main";
const AUTO_CLOSE_HOUR = 5;
const SCHEDULE_CHECK_WINDOW_MINUTES = 10;

function defaultShopSchedule() {
  return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    isActive: false,
    startMinutes: 15 * 60,
  }));
}

async function sha256Hex(value: string) {
  const bytes = new TextEncoder().encode(value.trim().toUpperCase());
  const digest = await crypto.subtle.digest("SHA-256", bytes);

  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function normalizeCode(value: string) {
  return value.trim().replace(/\s+/g, "").toUpperCase();
}

export function displayNameFor(profile: Doc<"profiles"> | null, user: Doc<"users"> | null) {
  return profile?.displayName ?? user?.name ?? profile?.email ?? user?.email ?? "Team member";
}

export function zonedParts(timestamp: number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: SHOP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(timestamp));
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value ?? 0);

  return {
    year: part("year"),
    month: part("month"),
    day: part("day"),
    hour: part("hour"),
    minute: part("minute"),
    second: part("second"),
  };
}

function timeZoneOffsetMs(timestamp: number) {
  const parts = zonedParts(timestamp);
  const zonedAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );

  return zonedAsUtc - timestamp;
}

export function zonedDateTimeToUtcMs(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
) {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second);
  const firstPass = utcGuess - timeZoneOffsetMs(utcGuess);

  return utcGuess - timeZoneOffsetMs(firstPass);
}

export function addLocalDays(
  date: { year: number; month: number; day: number },
  days: number,
) {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days));

  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

export function shopDayBounds(timestamp = Date.now()) {
  const parts = zonedParts(timestamp);
  const start = zonedDateTimeToUtcMs(parts.year, parts.month, parts.day);
  const tomorrow = addLocalDays(parts, 1);

  return {
    start,
    end: zonedDateTimeToUtcMs(tomorrow.year, tomorrow.month, tomorrow.day),
  };
}

export function shopWeekBounds(timestamp = Date.now()) {
  const parts = zonedParts(timestamp);
  const weekdayText = new Intl.DateTimeFormat("en-US", {
    timeZone: SHOP_TIME_ZONE,
    weekday: "short",
  }).format(new Date(timestamp));
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekdayText);
  const weekStart = addLocalDays(parts, -(weekday < 0 ? 0 : weekday));
  const weekEnd = addLocalDays(weekStart, 7);

  return {
    start: zonedDateTimeToUtcMs(weekStart.year, weekStart.month, weekStart.day),
    end: zonedDateTimeToUtcMs(weekEnd.year, weekEnd.month, weekEnd.day),
  };
}

export function shopLocalDayKey(timestamp = Date.now()) {
  const parts = zonedParts(timestamp);

  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

export function shopLocalWeekday(timestamp = Date.now()) {
  const weekdayText = new Intl.DateTimeFormat("en-US", {
    timeZone: SHOP_TIME_ZONE,
    weekday: "short",
  }).format(new Date(timestamp));

  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekdayText);
}

export function shopLocalMinutes(timestamp = Date.now()) {
  const parts = zonedParts(timestamp);

  return parts.hour * 60 + parts.minute;
}

export function shopAutoCloseAt(openedAt: number) {
  const opened = zonedParts(openedAt);
  const nextDay = addLocalDays(opened, 1);

  return zonedDateTimeToUtcMs(nextDay.year, nextDay.month, nextDay.day, AUTO_CLOSE_HOUR);
}

/** Season = school year, starting Aug 1 (shop time zone). */
export function shopSeasonStart(timestamp = Date.now()) {
  const parts = zonedParts(timestamp);
  const year = parts.month >= 8 ? parts.year : parts.year - 1;

  return zonedDateTimeToUtcMs(year, 8, 1);
}

export function intervalMinutesWithin(
  item: Pick<Doc<"attendanceSessions">, "signInAt" | "signOutAt" | "status">,
  from: number,
  to: number,
  now: number,
) {
  const start = Math.max(item.signInAt, from);
  const end = Math.min(item.signOutAt ?? now, to);

  return end > start ? Math.round((end - start) / 60000) : 0;
}

async function currentProfile(ctx: QueryCtx | MutationCtx) {
  const userId = await getAuthUserId(ctx);

  if (!userId) {
    return null;
  }

  return await ctx.db
    .query("profiles")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
}

async function requireActiveProfile(ctx: QueryCtx | MutationCtx) {
  const userId = await getAuthUserId(ctx);

  if (!userId) {
    throw new Error("Sign in before using shop attendance.");
  }

  const profile = await ctx.db
    .query("profiles")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();

  if (!profile || profile.status !== "active") {
    throw new Error("Your Dolphin account is not active.");
  }

  return profile;
}

async function requireShopManager(ctx: QueryCtx | MutationCtx) {
  const profile = await requireActiveProfile(ctx);

  if (
    profile.role !== "admin" &&
    profile.role !== "mentor" &&
    profile.role !== "instructor"
  ) {
    throw new Error("Only mentors, instructors, and admins can manage shop attendance.");
  }

  return profile;
}

function canManageShop(profile: Doc<"profiles"> | null) {
  return (
    profile?.status === "active" &&
    (profile.role === "admin" ||
      profile.role === "mentor" ||
      profile.role === "instructor")
  );
}

function canManageEvents(profile: Doc<"profiles"> | null) {
  return canManageShop(profile) || (profile?.status === "active" && profile.role === "lead");
}

async function requireEventManager(ctx: QueryCtx | MutationCtx) {
  const profile = await requireActiveProfile(ctx);

  if (!canManageEvents(profile)) {
    throw new Error("Only mentors, instructors, admins, and leads can manage attendance events.");
  }

  return profile;
}

function canDisplayShopCode(profile: Doc<"profiles"> | null) {
  return canManageShop(profile) || (profile?.status === "active" && profile.role === "kiosk");
}

async function requireShopCodeDisplay(ctx: QueryCtx | MutationCtx) {
  const profile = await requireActiveProfile(ctx);

  if (!canDisplayShopCode(profile)) {
    throw new Error("Only shop display and mentor accounts can show attendance codes.");
  }

  return profile;
}

async function activeShopSession(ctx: QueryCtx | MutationCtx) {
  return await ctx.db
    .query("shopSessions")
    .withIndex("by_status", (q) => q.eq("status", "active"))
    .first();
}

async function closeShopSession(
  ctx: MutationCtx,
  args: {
    session: Doc<"shopSessions">;
    closedAt: number;
    closedBy?: Id<"users">;
    note?: string;
    reviewNote: string;
  },
) {
  const openAttendance = await ctx.db
    .query("attendanceSessions")
    .withIndex("by_session_status", (q) =>
      q.eq("shopSessionId", args.session._id).eq("status", "open"),
    )
    .collect();

  const flaggedStudentNames = await Promise.all(
    openAttendance.map(async (item) => {
      const user = await ctx.db.get(item.userId);
      const profile = item.profileId
        ? await ctx.db.get(item.profileId)
        : await ctx.db
            .query("profiles")
            .withIndex("by_user", (q) => q.eq("userId", item.userId))
            .first();

      return displayNameFor(profile, user);
    }),
  );

  for (const item of openAttendance) {
    await ctx.db.patch(item._id, {
      status: "needs_review",
      signOutAt: args.closedAt,
      ...(args.closedBy ? { reviewedBy: args.closedBy } : {}),
      reviewedAt: args.closedAt,
      reviewNote: args.reviewNote,
      updatedAt: args.closedAt,
    });
    await scheduleSlackHomeRefresh(ctx, item.userId);
  }

  await ctx.db.patch(args.session._id, {
    status: "closed",
    ...(args.closedBy ? { closedBy: args.closedBy } : {}),
    closedAt: args.closedAt,
    closingNote: args.note,
    updatedAt: args.closedAt,
  });

  const completed = await ctx.db
    .query("attendanceSessions")
    .withIndex("by_session_status", (q) =>
      q.eq("shopSessionId", args.session._id).eq("status", "complete"),
    )
    .collect();

  return {
    shopSessionId: args.session._id,
    closedAt: args.closedAt,
    completedCount: completed.length,
    flaggedCount: openAttendance.length,
    flaggedStudentNames,
  };
}

export async function shopScheduleSettings(ctx: QueryCtx | MutationCtx) {
  return await ctx.db
    .query("shopScheduleSettings")
    .withIndex("by_key", (q) => q.eq("key", SHOP_SCHEDULE_KEY))
    .first();
}

async function attendanceDetails(ctx: QueryCtx | MutationCtx, item: Doc<"attendanceSessions">) {
  const user = await ctx.db.get(item.userId);
  const shopSession = await ctx.db.get(item.shopSessionId);
  const profile =
    item.profileId
      ? await ctx.db.get(item.profileId)
      : await ctx.db
          .query("profiles")
          .withIndex("by_user", (q) => q.eq("userId", item.userId))
          .first();
  const reviewedByProfile = item.reviewedBy
    ? await ctx.db
        .query("profiles")
        .withIndex("by_user", (q) => q.eq("userId", item.reviewedBy!))
        .first()
    : null;

  return {
    ...item,
    studentName: displayNameFor(profile, user),
    studentRole: profile?.role ?? "guest",
    studentGroup: profile?.studentGroup,
    primaryProgram: profile?.primaryProgram,
    graduationYear: profile?.graduationYear,
    shopTitle: shopSession?.title,
    shopOpenedAt: shopSession?.openedAt,
    shopClosedAt: shopSession?.closedAt,
    reviewedByName: reviewedByProfile?.displayName,
  };
}

async function eventAttendanceDetails(
  ctx: QueryCtx | MutationCtx,
  item: Doc<"eventAttendanceRecords">,
) {
  const user = await ctx.db.get(item.userId);
  const event = await ctx.db.get(item.eventId);
  const profile =
    item.profileId
      ? await ctx.db.get(item.profileId)
      : await ctx.db
          .query("profiles")
          .withIndex("by_user", (q) => q.eq("userId", item.userId))
          .first();

  return {
    ...item,
    eventTitle: event?.title ?? "Attendance event",
    eventLocation: event?.location,
    eventStartsAt: event?.startsAt,
    eventStatus: event?.status ?? "closed",
    studentName: displayNameFor(profile, user),
    studentRole: profile?.role ?? "guest",
    studentGroup: profile?.studentGroup,
    primaryProgram: profile?.primaryProgram,
    graduationYear: profile?.graduationYear,
  };
}

async function eventSummary(ctx: QueryCtx | MutationCtx, event: Doc<"attendanceEvents">) {
  const records = await ctx.db
    .query("eventAttendanceRecords")
    .withIndex("by_event", (q) => q.eq("eventId", event._id))
    .collect();

  return {
    ...event,
    attendanceCount: records.length,
    hasCode: !!event.codeHash,
  };
}

async function activeAttendanceEventForCodeHash(ctx: QueryCtx | MutationCtx, codeHash: string) {
  const events = await ctx.db
    .query("attendanceEvents")
    .withIndex("by_code_hash", (q) => q.eq("codeHash", codeHash))
    .collect();

  return events.find((event) => event.status === "active") ?? null;
}

async function validCodeForActiveSession(
  ctx: QueryCtx | MutationCtx,
  code: string,
) {
  const normalizedCode = normalizeCode(code);

  if (!normalizedCode) {
    throw new Error("Enter the current shop code.");
  }

  const codeHash = await sha256Hex(normalizedCode);
  const shopCode = await ctx.db
    .query("shopCodes")
    .withIndex("by_code_hash", (q) => q.eq("codeHash", codeHash))
    .first();
  const now = Date.now();

  if (!shopCode || shopCode.expiresAt <= now) {
    throw new Error("That shop code is expired or invalid.");
  }

  const session = await ctx.db.get(shopCode.shopSessionId);

  if (!session || session.status !== "active") {
    throw new Error("There is no active shop session.");
  }

  return { session, codeHash };
}

async function validCodeGeneratedAfter(
  ctx: QueryCtx | MutationCtx,
  codeHash: string,
  timestamp: number,
) {
  const code = await ctx.db
    .query("shopCodes")
    .withIndex("by_code_hash", (q) => q.eq("codeHash", codeHash))
    .first();

  return !!code && code.createdAt > timestamp;
}

async function activeProfileForUser(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
) {
  const profile = await ctx.db
    .query("profiles")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();

  if (!profile || profile.status !== "active") {
    throw new Error("This Dolphin account is not active.");
  }

  return profile;
}

/** Keeps a linked student's Slack Home tab in sync after attendance changes. */
async function scheduleSlackHomeRefresh(ctx: MutationCtx, userId: Id<"users">) {
  const links = await ctx.db
    .query("slackAccountLinks")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();

  for (const link of links) {
    await ctx.scheduler.runAfter(0, internal.slackHome.publishHome, {
      slackUserId: link.slackUserId,
    });
  }
}

async function signInUser(
  ctx: MutationCtx,
  args: {
    userId: Id<"users">;
    source: "slack" | "web" | "manual";
    code: string;
    slackUserId?: string;
  },
) {
  const profile = await activeProfileForUser(ctx, args.userId);
  const { session, codeHash } = await validCodeForActiveSession(ctx, args.code);
  const existing = await ctx.db
    .query("attendanceSessions")
    .withIndex("by_user_status", (q) => q.eq("userId", args.userId).eq("status", "open"))
    .first();

  if (existing) {
    throw new Error("You are already signed in to the shop.");
  }

  const now = Date.now();
  const attendanceSessionId = await ctx.db.insert("attendanceSessions", {
    shopSessionId: session._id,
    userId: args.userId,
    profileId: profile._id,
    source: args.source,
    status: "open",
    signInAt: now,
    signInCodeHash: codeHash,
    ...(args.slackUserId ? { slackUserId: args.slackUserId } : {}),
    createdAt: now,
    updatedAt: now,
  });

  await scheduleSlackHomeRefresh(ctx, args.userId);

  return { attendanceSessionId, sessionId: session._id, signedInAt: now };
}

async function signOutUser(
  ctx: MutationCtx,
  args: {
    userId: Id<"users">;
    code: string;
  },
) {
  const { session, codeHash } = await validCodeForActiveSession(ctx, args.code);
  await activeProfileForUser(ctx, args.userId);

  const existing = await ctx.db
    .query("attendanceSessions")
    .withIndex("by_user_status", (q) => q.eq("userId", args.userId).eq("status", "open"))
    .first();

  if (!existing || existing.shopSessionId !== session._id) {
    throw new Error("You do not have an open shop sign-in.");
  }

  if (!(await validCodeGeneratedAfter(ctx, codeHash, existing.signInAt))) {
    throw new Error("Use a fresh shop code to sign out.");
  }

  const now = Date.now();

  await ctx.db.patch(existing._id, {
    status: "complete",
    signOutAt: now,
    signOutCodeHash: codeHash,
    updatedAt: now,
  });

  await scheduleSlackHomeRefresh(ctx, args.userId);

  return {
    attendanceSessionId: existing._id,
    sessionId: session._id,
    signedInAt: existing.signInAt,
    signedOutAt: now,
    minutes: Math.max(0, Math.round((now - existing.signInAt) / 60000)),
  };
}

export const currentShopSession = query({
  args: {},
  handler: async (ctx) => {
    const profile = await currentProfile(ctx);
    const session = await activeShopSession(ctx);

    if (!session) {
      return {
        session: null,
        openCount: 0,
        needsReviewCount: 0,
        canManage: canManageShop(profile),
        canDisplay: canDisplayShopCode(profile),
      };
    }

    const open = await ctx.db
      .query("attendanceSessions")
      .withIndex("by_session_status", (q) =>
        q.eq("shopSessionId", session._id).eq("status", "open"),
      )
      .collect();
    const needsReview = await ctx.db
      .query("attendanceSessions")
      .withIndex("by_session_status", (q) =>
        q.eq("shopSessionId", session._id).eq("status", "needs_review"),
      )
      .collect();

    return {
      session,
      autoClosesAt: shopAutoCloseAt(session.openedAt),
      openCount: open.length,
      needsReviewCount: needsReview.length,
      canManage: canManageShop(profile),
      canDisplay: canDisplayShopCode(profile),
    };
  },
});

export const startShopSession = mutation({
  args: {
    title: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const manager = await requireShopManager(ctx);
    const existing = await activeShopSession(ctx);

    if (existing) {
      throw new Error("A shop session is already active.");
    }

    const now = Date.now();
    const title = args.title?.trim();

    return await ctx.db.insert("shopSessions", {
      ...(title ? { title } : {}),
      status: "active",
      openedBy: manager.userId,
      openedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  },
});

// Used by the Display page's "Start session" button. Only mentors,
// instructors, and admins can open the shop; kiosk accounts just show codes
// (sessions also auto-start from the shop schedule).
export const startShopSessionFromDisplay = mutation({
  args: {},
  handler: async (ctx) => {
    const displayAccount = await requireShopManager(ctx);
    const existing = await activeShopSession(ctx);

    if (existing) {
      throw new Error("A shop session is already active.");
    }

    const now = Date.now();

    return await ctx.db.insert("shopSessions", {
      title: "Shop session",
      status: "active",
      openedBy: displayAccount.userId,
      openedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const endShopSession = mutation({
  args: {
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const manager = await requireShopManager(ctx);
    const session = await activeShopSession(ctx);

    if (!session) {
      throw new Error("There is no active shop session.");
    }

    return await closeShopSession(ctx, {
      session,
      closedAt: Date.now(),
      closedBy: manager.userId,
      note: args.note?.trim() || undefined,
      reviewNote: "Closed when the shop session ended.",
    });
  },
});

export const generateOrReadCurrentCode = mutation({
  args: {
    codeHash: v.string(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    const displayAccount = await requireShopCodeDisplay(ctx);
    const session = await activeShopSession(ctx);
    const now = Date.now();

    if (!session) {
      throw new Error("Start a shop session before generating a code.");
    }

    if (args.expiresAt <= now || args.expiresAt > now + 2 * 60 * 1000) {
      throw new Error("Shop codes must expire within the next two minutes.");
    }

    const existing = await ctx.db
      .query("shopCodes")
      .withIndex("by_code_hash", (q) => q.eq("codeHash", args.codeHash))
      .first();

    if (!existing) {
      await ctx.db.insert("shopCodes", {
        shopSessionId: session._id,
        codeHash: args.codeHash,
        expiresAt: args.expiresAt,
        createdBy: displayAccount.userId,
        createdAt: now,
      });
    }

    return {
      shopSessionId: session._id,
      expiresAt: args.expiresAt,
    };
  },
});

export const signInWithCode = mutation({
  args: {
    code: v.string(),
  },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);

    return await signInUser(ctx, {
      userId: profile.userId,
      source: "web",
      code: args.code,
    });
  },
});

export const signOutWithCode = mutation({
  args: {
    code: v.string(),
  },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);

    return await signOutUser(ctx, {
      userId: profile.userId,
      code: args.code,
    });
  },
});

export const myCurrentAttendance = query({
  args: {},
  handler: async (ctx) => {
    const profile = await requireActiveProfile(ctx);
    const open = await ctx.db
      .query("attendanceSessions")
      .withIndex("by_user_status", (q) =>
        q.eq("userId", profile.userId).eq("status", "open"),
      )
      .first();

    if (!open) {
      return null;
    }

    return await attendanceDetails(ctx, open);
  },
});

export const listCurrentAttendance = query({
  args: {},
  handler: async (ctx) => {
    await requireShopManager(ctx);
    const session = await activeShopSession(ctx);

    if (!session) {
      return [];
    }

    const items = await ctx.db
      .query("attendanceSessions")
      .withIndex("by_session", (q) => q.eq("shopSessionId", session._id))
      .collect();
    const activeItems = items
      .filter((item) => item.status === "open" || item.status === "needs_review")
      .sort((a, b) => a.signInAt - b.signInAt);

    return await Promise.all(activeItems.map((item) => attendanceDetails(ctx, item)));
  },
});

export const listReviewQueue = query({
  args: {},
  handler: async (ctx) => {
    await requireShopManager(ctx);
    const items = await ctx.db
      .query("attendanceSessions")
      .withIndex("by_status", (q) => q.eq("status", "needs_review"))
      .collect();

    return await Promise.all(
      items
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((item) => attendanceDetails(ctx, item)),
    );
  },
});

export const listHoursReport = query({
  args: {
    userId: v.optional(v.id("users")),
    from: v.optional(v.number()),
    to: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireShopManager(ctx);
    const from = args.from ?? 0;
    const to = args.to ?? Number.MAX_SAFE_INTEGER;
    const items = (await ctx.db.query("attendanceSessions").collect())
      .filter((item) => !args.userId || item.userId === args.userId)
      .filter((item) => item.signInAt >= from && item.signInAt <= to)
      .filter((item) => item.status !== "open" && item.status !== "void")
      .sort((a, b) => b.signInAt - a.signInAt);
    const rows = await Promise.all(items.map((item) => attendanceDetails(ctx, item)));
    const totalsByUser = new Map<
      string,
      {
        userId: Id<"users">;
        studentName: string;
        minutes: number;
        completeMinutes: number;
        needsReviewMinutes: number;
        sessionCount: number;
      }
    >();

    for (const row of rows) {
      const minutes = row.signOutAt
        ? Math.max(0, Math.round((row.signOutAt - row.signInAt) / 60000))
        : 0;
      const existing =
        totalsByUser.get(row.userId) ??
        {
          userId: row.userId,
          studentName: row.studentName,
          minutes: 0,
          completeMinutes: 0,
          needsReviewMinutes: 0,
          sessionCount: 0,
        };

      existing.minutes += minutes;
      existing.sessionCount += 1;

      if (row.status === "needs_review") {
        existing.needsReviewMinutes += minutes;
      } else {
        existing.completeMinutes += minutes;
      }

      totalsByUser.set(row.userId, existing);
    }

    return {
      rows,
      totals: [...totalsByUser.values()].sort((a, b) =>
        a.studentName.localeCompare(b.studentName),
      ),
    };
  },
});

export const getShopScheduleSettings = query({
  args: {},
  handler: async (ctx) => {
    await requireShopManager(ctx);
    const settings = await shopScheduleSettings(ctx);

    return {
      isEnabled: settings?.isEnabled ?? false,
      schedule: settings?.schedule ?? defaultShopSchedule(),
      closedDays: [...(settings?.closedDays ?? [])].sort((a, b) => a.dayKey.localeCompare(b.dayKey)),
      seasonStartDayKey: settings?.seasonStartDayKey ?? "",
      seasonEndDayKey: settings?.seasonEndDayKey ?? "",
      updatedAt: settings?.updatedAt,
    };
  },
});

export const updateShopScheduleSettings = mutation({
  args: {
    /** Start the shop session automatically at the scheduled time. */
    isEnabled: v.boolean(),
    schedule: v.array(shopScheduleEntryValidator),
    closedDays: v.optional(v.array(v.object({ dayKey: v.string(), label: v.optional(v.string()) }))),
    /** "" clears. Omit to leave unchanged. */
    seasonStartDayKey: v.optional(v.string()),
    seasonEndDayKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const manager = await requireShopManager(ctx);
    const dateOrClear = (value: string | undefined) => {
      if (value === undefined) return undefined;
      const trimmed = value.trim();
      if (trimmed && !/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) throw new Error("Pick a date for the season.");
      return trimmed;
    };
    const seasonStart = dateOrClear(args.seasonStartDayKey);
    const seasonEnd = dateOrClear(args.seasonEndDayKey);

    if (seasonStart && seasonEnd && seasonEnd < seasonStart) {
      throw new Error("The season has to end after it starts.");
    }

    const seasonPatch = {
      ...(seasonStart !== undefined ? { seasonStartDayKey: seasonStart || undefined } : {}),
      ...(seasonEnd !== undefined ? { seasonEndDayKey: seasonEnd || undefined } : {}),
    };
    const today = shopLocalDayKey(Date.now());
    const closedDays = args.closedDays
      ?.filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.dayKey) && day.dayKey >= today)
      .map((day) => ({ dayKey: day.dayKey, label: day.label?.trim().slice(0, 60) || undefined }))
      .filter((day, index, all) => all.findIndex((other) => other.dayKey === day.dayKey) === index)
      .slice(0, 120);
    const normalized = defaultShopSchedule().map((fallback) => {
      const entry = args.schedule.find((item) => item.dayOfWeek === fallback.dayOfWeek);
      const startMinutes = Math.max(
        0,
        Math.min(23 * 60 + 59, Math.round(entry?.startMinutes ?? fallback.startMinutes)),
      );

      return {
        dayOfWeek: fallback.dayOfWeek,
        isActive: entry?.isActive ?? fallback.isActive,
        startMinutes,
      };
    });
    const existing = await shopScheduleSettings(ctx);
    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, {
        isEnabled: args.isEnabled,
        schedule: normalized,
        ...(closedDays ? { closedDays } : {}),
        ...seasonPatch,
        updatedBy: manager.userId,
        updatedAt: now,
      });

      return existing._id;
    }

    return await ctx.db.insert("shopScheduleSettings", {
      key: SHOP_SCHEDULE_KEY,
      isEnabled: args.isEnabled,
      schedule: normalized,
      closedDays: closedDays ?? [],
      ...seasonPatch,
      updatedBy: manager.userId,
      updatedAt: now,
      createdAt: now,
    });
  },
});

export const shopDisplayStats = query({
  args: {},
  handler: async (ctx) => {
    await requireShopCodeDisplay(ctx);
    const now = Date.now();
    const day = shopDayBounds(now);
    const week = shopWeekBounds(now);
    const items = (await ctx.db.query("attendanceSessions").collect()).filter(
      (item) => item.status !== "void",
    );
    const currentCount = items.filter((item) => item.status === "open").length;
    const todayEvents = items
      .filter((item) => item.signInAt < day.end && (item.signOutAt ?? now) > day.start)
      .flatMap((item) => {
        const start = Math.max(item.signInAt, day.start);
        const end = Math.min(item.signOutAt ?? now, day.end);

        return end > start
          ? [
              { at: start, delta: 1 },
              { at: end, delta: -1 },
            ]
          : [];
      })
      .sort((a, b) => a.at - b.at || b.delta - a.delta);
    let active = 0;
    let peakToday = 0;

    for (const event of todayEvents) {
      active += event.delta;
      peakToday = Math.max(peakToday, active);
    }

    const totalsByUser = new Map<Id<"users">, number>();

    for (const item of items) {
      const minutes = intervalMinutesWithin(item, week.start, week.end, now);

      if (minutes > 0) {
        totalsByUser.set(item.userId, (totalsByUser.get(item.userId) ?? 0) + minutes);
      }
    }

    const leaderboard = await Promise.all(
      [...totalsByUser.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(async ([userId, minutes]) => {
          const user = await ctx.db.get(userId);
          const profile = await ctx.db
            .query("profiles")
            .withIndex("by_user", (q) => q.eq("userId", userId))
            .first();

          return {
            userId,
            studentName: displayNameFor(profile, user),
            minutes,
          };
        }),
    );

    return {
      currentCount,
      peakToday,
      leaderboard,
      dayStartsAt: day.start,
      weekStartsAt: week.start,
      weekEndsAt: week.end,
    };
  },
});

export const runShopAutomation = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    let active = await activeShopSession(ctx);
    let autoClosed = false;
    let autoStarted = false;

    if (active && now >= shopAutoCloseAt(active.openedAt)) {
      const result = await closeShopSession(ctx, {
        session: active,
        closedAt: now,
        note: "Auto-closed at the 5:00 AM shop cutoff.",
        reviewNote: "Auto-closed at the 5:00 AM shop cutoff.",
      });

      await ctx.scheduler.runAfter(0, api.shopSlack.notifyShopSessionClosed, {
        completedCount: result.completedCount,
        flaggedCount: result.flaggedCount,
        closedAt: result.closedAt,
        flaggedStudentNames: result.flaggedStudentNames,
      });
      autoClosed = true;
      active = null;
    }

    const settings = await shopScheduleSettings(ctx);

    if (settings?.isEnabled && !active) {
      const dayOfWeek = shopLocalWeekday(now);
      const localMinutes = shopLocalMinutes(now);
      const entry = settings.schedule.find((item) => item.dayOfWeek === dayOfWeek);
      const isClosedToday = (settings.closedDays ?? []).some((day) => day.dayKey === shopLocalDayKey(now));

      if (
        entry?.isActive &&
        !isClosedToday &&
        localMinutes >= entry.startMinutes &&
        localMinutes < entry.startMinutes + SCHEDULE_CHECK_WINDOW_MINUTES
      ) {
        const startKey = `${shopLocalDayKey(now)}-${entry.dayOfWeek}-${entry.startMinutes}`;

        if (settings.lastAutoStartKey !== startKey) {
          await ctx.db.insert("shopSessions", {
            title: "Scheduled shop session",
            status: "active",
            openedAt: now,
            createdAt: now,
            updatedAt: now,
          });
          await ctx.db.patch(settings._id, {
            lastAutoStartKey: startKey,
            updatedAt: now,
          });
          autoStarted = true;
        }
      }
    }

    return { autoClosed, autoStarted };
  },
});

export const listAttendanceRecordPeople = query({
  args: {},
  handler: async (ctx) => {
    await requireShopManager(ctx);
    const profiles = (await ctx.db.query("profiles").collect()).filter(
      (profile) => profile.status === "active",
    );

    return await Promise.all(
      profiles
        .sort((a, b) =>
          (a.displayName ?? a.email ?? "").localeCompare(b.displayName ?? b.email ?? ""),
        )
        .map(async (profile) => {
          const user = await ctx.db.get(profile.userId);

          return {
            userId: profile.userId,
            profileId: profile._id,
            name: displayNameFor(profile, user),
            role: profile.role,
            status: profile.status,
            studentGroup: profile.studentGroup,
            primaryProgram: profile.primaryProgram,
            graduationYear: profile.graduationYear,
          };
        }),
    );
  },
});

export const listAttendanceRecords = query({
  args: {
    userId: v.optional(v.id("users")),
    from: v.optional(v.number()),
    to: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireShopManager(ctx);
    const from = args.from ?? 0;
    const to = args.to ?? Number.MAX_SAFE_INTEGER;
    const items = args.userId
      ? await ctx.db
          .query("attendanceSessions")
          .withIndex("by_user", (q) => q.eq("userId", args.userId!))
          .collect()
      : await ctx.db.query("attendanceSessions").collect();

    return await Promise.all(
      items
        .filter((item) => item.signInAt >= from && item.signInAt <= to)
        .sort((a, b) => b.signInAt - a.signInAt)
        .map((item) => attendanceDetails(ctx, item)),
    );
  },
});

export const listPeopleForManualAttendance = query({
  args: {},
  handler: async (ctx) => {
    await requireShopManager(ctx);
    const profiles = (await ctx.db.query("profiles").collect())
      .filter((profile) => profile.status === "active")
      .sort((a, b) =>
        (a.displayName ?? a.email ?? "").localeCompare(b.displayName ?? b.email ?? ""),
      );

    return await Promise.all(
      profiles.map(async (profile) => {
        const user = await ctx.db.get(profile.userId);

        return {
          userId: profile.userId,
          profileId: profile._id,
          name: displayNameFor(profile, user),
          role: profile.role,
          studentGroup: profile.studentGroup,
          graduationYear: profile.graduationYear,
        };
      }),
    );
  },
});

export const createManualAttendanceSession = mutation({
  args: {
    userId: v.id("users"),
    signInAt: v.number(),
    signOutAt: v.number(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const manager = await requireShopManager(ctx);
    const profile = await activeProfileForUser(ctx, args.userId);

    if (args.signOutAt <= args.signInAt) {
      throw new Error("Sign-out time must be after sign-in time.");
    }

    const now = Date.now();
    const session = await ctx.db.insert("shopSessions", {
      title: "Manual correction",
      status: "closed",
      openedBy: manager.userId,
      openedAt: args.signInAt,
      closedBy: manager.userId,
      closedAt: args.signOutAt,
      closingNote: args.note?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    });

    return await ctx.db.insert("attendanceSessions", {
      shopSessionId: session,
      userId: args.userId,
      profileId: profile._id,
      source: "manual",
      status: "complete",
      signInAt: args.signInAt,
      signOutAt: args.signOutAt,
      reviewedBy: manager.userId,
      reviewedAt: now,
      reviewNote: args.note?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const adminSignInPerson = mutation({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const manager = await requireShopManager(ctx);
    const profile = await activeProfileForUser(ctx, args.userId);
    const session = await activeShopSession(ctx);

    if (!session) {
      throw new Error("There is no active shop session.");
    }

    const existing = await ctx.db
      .query("attendanceSessions")
      .withIndex("by_user_status", (q) => q.eq("userId", args.userId).eq("status", "open"))
      .first();

    if (existing) {
      throw new Error("This person is already signed in to the shop.");
    }

    const now = Date.now();
    const attendanceSessionId = await ctx.db.insert("attendanceSessions", {
      shopSessionId: session._id,
      userId: args.userId,
      profileId: profile._id,
      source: "manual",
      status: "open",
      signInAt: now,
      reviewedBy: manager.userId,
      reviewedAt: now,
      reviewNote: "Signed in manually by an admin.",
      createdAt: now,
      updatedAt: now,
    });

    return { attendanceSessionId, sessionId: session._id, signedInAt: now };
  },
});

export const adminSignOutPerson = mutation({
  args: {
    attendanceSessionId: v.id("attendanceSessions"),
  },
  handler: async (ctx, args) => {
    const manager = await requireShopManager(ctx);
    const item = await ctx.db.get(args.attendanceSessionId);

    if (!item || item.status !== "open") {
      throw new Error("This attendance record is not currently open.");
    }

    const now = Date.now();

    await ctx.db.patch(args.attendanceSessionId, {
      status: "complete",
      signOutAt: now,
      reviewedBy: manager.userId,
      reviewedAt: now,
      reviewNote: item.reviewNote ?? "Signed out manually by an admin.",
      updatedAt: now,
    });

    return {
      attendanceSessionId: args.attendanceSessionId,
      signedOutAt: now,
      minutes: Math.max(0, Math.round((now - item.signInAt) / 60000)),
    };
  },
});

export const reviewAttendanceSession = mutation({
  args: {
    attendanceSessionId: v.id("attendanceSessions"),
    status: attendanceStatusValidator,
    signInAt: v.optional(v.number()),
    signOutAt: v.optional(v.number()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const manager = await requireShopManager(ctx);
    const item = await ctx.db.get(args.attendanceSessionId);

    if (!item) {
      throw new Error("Attendance record not found.");
    }

    const signInAt = args.signInAt ?? item.signInAt;
    const signOutAt = args.signOutAt ?? item.signOutAt;

    if (
      (args.status === "complete" || args.status === "needs_review") &&
      (!signOutAt || signOutAt <= signInAt)
    ) {
      throw new Error("A reviewed attendance record needs a valid sign-out time.");
    }

    await ctx.db.patch(args.attendanceSessionId, {
      status: args.status,
      signInAt,
      signOutAt: args.status === "open" ? undefined : signOutAt,
      reviewedBy: manager.userId,
      reviewedAt: Date.now(),
      reviewNote: args.note?.trim() || undefined,
      updatedAt: Date.now(),
    });

    return args.attendanceSessionId;
  },
});

export const deleteAttendanceSession = mutation({
  args: {
    attendanceSessionId: v.id("attendanceSessions"),
  },
  handler: async (ctx, args) => {
    await requireShopManager(ctx);
    const item = await ctx.db.get(args.attendanceSessionId);

    if (!item) {
      throw new Error("Attendance record not found.");
    }

    const shopSession = await ctx.db.get(item.shopSessionId);
    const sessionItems = await ctx.db
      .query("attendanceSessions")
      .withIndex("by_session", (q) => q.eq("shopSessionId", item.shopSessionId))
      .collect();

    await ctx.db.delete(args.attendanceSessionId);

    if (
      shopSession?.title === "Manual correction" &&
      shopSession.status === "closed" &&
      sessionItems.length <= 1
    ) {
      await ctx.db.delete(shopSession._id);
    }

    return args.attendanceSessionId;
  },
});

export const listAttendanceEvents = query({
  args: {
    includeClosed: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireEventManager(ctx);
    const events = await ctx.db.query("attendanceEvents").collect();

    return await Promise.all(
      events
        .filter((event) => args.includeClosed || event.status === "active")
        .sort((a, b) => (b.startsAt ?? b.createdAt) - (a.startsAt ?? a.createdAt))
        .map((event) => eventSummary(ctx, event)),
    );
  },
});

export const createAttendanceEvent = mutation({
  args: {
    title: v.string(),
    location: v.optional(v.string()),
    description: v.optional(v.string()),
    startsAt: v.optional(v.number()),
    endsAt: v.optional(v.number()),
    code: v.optional(v.string()),
    codeHash: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const manager = await requireEventManager(ctx);
    const title = args.title.trim();
    const eventCode = args.code ? normalizeCode(args.code) : undefined;
    const codeHash = eventCode ? await sha256Hex(eventCode) : args.codeHash;

    if (!title) {
      throw new Error("Event name is required.");
    }

    if (args.startsAt && args.endsAt && args.endsAt <= args.startsAt) {
      throw new Error("Event end time must be after the start time.");
    }

    if (codeHash && (await activeAttendanceEventForCodeHash(ctx, codeHash))) {
      throw new Error("That event code is already used by an active event.");
    }

    const now = Date.now();

    return await ctx.db.insert("attendanceEvents", {
      title,
      location: args.location?.trim() || undefined,
      description: args.description?.trim() || undefined,
      startsAt: args.startsAt,
      endsAt: args.endsAt,
      status: "active",
      code: eventCode,
      codeHash,
      codeUpdatedAt: codeHash ? now : undefined,
      createdBy: manager.userId,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateAttendanceEvent = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    title: v.string(),
    location: v.optional(v.string()),
    description: v.optional(v.string()),
    startsAt: v.optional(v.number()),
    endsAt: v.optional(v.number()),
    status: v.union(v.literal("active"), v.literal("closed")),
  },
  handler: async (ctx, args) => {
    const manager = await requireEventManager(ctx);
    const event = await ctx.db.get(args.eventId);
    const title = args.title.trim();

    if (!event) {
      throw new Error("Attendance event not found.");
    }

    if (!title) {
      throw new Error("Event name is required.");
    }

    if (args.startsAt && args.endsAt && args.endsAt <= args.startsAt) {
      throw new Error("Event end time must be after the start time.");
    }

    await ctx.db.patch(args.eventId, {
      title,
      location: args.location?.trim() || undefined,
      description: args.description?.trim() || undefined,
      startsAt: args.startsAt,
      endsAt: args.endsAt,
      status: args.status,
      closedBy: args.status === "closed" ? manager.userId : undefined,
      closedAt: args.status === "closed" ? Date.now() : undefined,
      updatedAt: Date.now(),
    });

    return args.eventId;
  },
});

export const setAttendanceEventCode = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    code: v.optional(v.string()),
    codeHash: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireEventManager(ctx);
    const event = await ctx.db.get(args.eventId);
    const eventCode = args.code ? normalizeCode(args.code) : undefined;
    const codeHash = eventCode ? await sha256Hex(eventCode) : args.codeHash;

    if (!event) {
      throw new Error("Attendance event not found.");
    }

    if (!codeHash) {
      throw new Error("Event code is required.");
    }

    const existing = await activeAttendanceEventForCodeHash(ctx, codeHash);

    if (existing && existing._id !== args.eventId) {
      throw new Error("That event code is already used by an active event.");
    }

    await ctx.db.patch(args.eventId, {
      code: eventCode,
      codeHash,
      codeUpdatedAt: Date.now(),
      updatedAt: Date.now(),
    });

    return args.eventId;
  },
});

export const eventSignInWithCode = mutation({
  args: {
    code: v.string(),
  },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);

    if (profile.role === "kiosk") {
      throw new Error("Kiosk accounts cannot check in to events.");
    }

    const normalizedCode = normalizeCode(args.code);

    if (!normalizedCode) {
      throw new Error("Enter the event code.");
    }

    const codeHash = await sha256Hex(normalizedCode);
    const event = await activeAttendanceEventForCodeHash(ctx, codeHash);

    if (!event) {
      throw new Error("That event code is not active.");
    }

    const existing = await ctx.db
      .query("eventAttendanceRecords")
      .withIndex("by_event_user", (q) =>
        q.eq("eventId", event._id).eq("userId", profile.userId),
      )
      .first();

    if (existing) {
      throw new Error("You are already checked in for this event.");
    }

    const now = Date.now();
    const recordId = await ctx.db.insert("eventAttendanceRecords", {
      eventId: event._id,
      userId: profile.userId,
      profileId: profile._id,
      source: "web",
      codeHash,
      checkedInAt: now,
      createdAt: now,
      updatedAt: now,
    });

    return {
      recordId,
      eventId: event._id,
      eventTitle: event.title,
      checkedInAt: now,
    };
  },
});

export const useAttendanceCode = mutation({
  args: {
    code: v.string(),
  },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    const normalizedCode = normalizeCode(args.code);

    if (!normalizedCode) {
      throw new Error("Enter the attendance code.");
    }

    const codeHash = await sha256Hex(normalizedCode);
    const event = await activeAttendanceEventForCodeHash(ctx, codeHash);

    if (event) {
      if (profile.role === "kiosk") {
        throw new Error("Kiosk accounts cannot check in to events.");
      }

      const existing = await ctx.db
        .query("eventAttendanceRecords")
        .withIndex("by_event_user", (q) =>
          q.eq("eventId", event._id).eq("userId", profile.userId),
        )
        .first();

      if (existing) {
        throw new Error("You are already checked in for this event.");
      }

      const now = Date.now();
      const recordId = await ctx.db.insert("eventAttendanceRecords", {
        eventId: event._id,
        userId: profile.userId,
        profileId: profile._id,
        source: "web",
        codeHash,
        checkedInAt: now,
        createdAt: now,
        updatedAt: now,
      });

      return {
        kind: "event" as const,
        action: "checked_in" as const,
        recordId,
        eventId: event._id,
        eventTitle: event.title,
        checkedInAt: now,
      };
    }

    const openShopAttendance = await ctx.db
      .query("attendanceSessions")
      .withIndex("by_user_status", (q) =>
        q.eq("userId", profile.userId).eq("status", "open"),
      )
      .first();

    if (openShopAttendance) {
      throw new Error("You're already signed in to the shop. Use the Sign out button instead of a code.");
    }

    const result = await signInUser(ctx, {
      userId: profile.userId,
      source: "web",
      code: normalizedCode,
    });

    return {
      kind: "shop" as const,
      action: "signed_in" as const,
      ...result,
    };
  },
});

export const signOutOfShop = mutation({
  args: {},
  handler: async (ctx) => {
    const profile = await requireActiveProfile(ctx);
    const existing = await ctx.db
      .query("attendanceSessions")
      .withIndex("by_user_status", (q) =>
        q.eq("userId", profile.userId).eq("status", "open"),
      )
      .first();

    if (!existing) {
      throw new Error("You do not have an open shop sign-in.");
    }

    const now = Date.now();

    await ctx.db.patch(existing._id, {
      status: "complete",
      signOutAt: now,
      updatedAt: now,
    });

    return {
      attendanceSessionId: existing._id,
      sessionId: existing.shopSessionId,
      signedInAt: existing.signInAt,
      signedOutAt: now,
      minutes: Math.max(0, Math.round((now - existing.signInAt) / 60000)),
    };
  },
});

export const listEventAttendance = query({
  args: {
    eventId: v.id("attendanceEvents"),
  },
  handler: async (ctx, args) => {
    await requireEventManager(ctx);
    const records = await ctx.db
      .query("eventAttendanceRecords")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    return await Promise.all(
      records
        .sort((a, b) => a.checkedInAt - b.checkedInAt)
        .map((record) => eventAttendanceDetails(ctx, record)),
    );
  },
});

export const deleteEventAttendanceRecord = mutation({
  args: {
    recordId: v.id("eventAttendanceRecords"),
  },
  handler: async (ctx, args) => {
    await requireEventManager(ctx);
    const record = await ctx.db.get(args.recordId);

    if (!record) {
      throw new Error("Event attendance record not found.");
    }

    await ctx.db.delete(args.recordId);

    return args.recordId;
  },
});

export const listStudentEventAttendance = query({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await requireShopManager(ctx);
    const records = await ctx.db
      .query("eventAttendanceRecords")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();

    return await Promise.all(
      records
        .sort((a, b) => b.checkedInAt - a.checkedInAt)
        .map(async (record) => {
          const event = await ctx.db.get(record.eventId);

          return {
            recordId: record._id,
            eventId: record.eventId,
            eventTitle: event?.title ?? "Attendance event",
            eventLocation: event?.location,
            eventStartsAt: event?.startsAt,
            checkedInAt: record.checkedInAt,
          };
        }),
    );
  },
});

export const listPeopleForEventCheckIn = query({
  args: {},
  handler: async (ctx) => {
    await requireEventManager(ctx);
    const profiles = (await ctx.db.query("profiles").collect())
      .filter((profile) => profile.status === "active")
      .sort((a, b) =>
        (a.displayName ?? a.email ?? "").localeCompare(b.displayName ?? b.email ?? ""),
      );

    return await Promise.all(
      profiles.map(async (profile) => {
        const user = await ctx.db.get(profile.userId);

        return {
          userId: profile.userId,
          profileId: profile._id,
          name: displayNameFor(profile, user),
          role: profile.role,
          studentGroup: profile.studentGroup,
          graduationYear: profile.graduationYear,
        };
      }),
    );
  },
});

export const adminCheckInToEvent = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const manager = await requireEventManager(ctx);
    const profile = await activeProfileForUser(ctx, args.userId);
    const event = await ctx.db.get(args.eventId);

    if (!event || event.status !== "active") {
      throw new Error("This event is not active.");
    }

    const existing = await ctx.db
      .query("eventAttendanceRecords")
      .withIndex("by_event_user", (q) =>
        q.eq("eventId", args.eventId).eq("userId", args.userId),
      )
      .first();

    if (existing) {
      throw new Error("This person is already checked in for this event.");
    }

    const now = Date.now();
    const recordId = await ctx.db.insert("eventAttendanceRecords", {
      eventId: args.eventId,
      userId: args.userId,
      profileId: profile._id,
      source: "manual",
      checkedInAt: now,
      createdAt: now,
      updatedAt: now,
    });

    return {
      recordId,
      eventId: args.eventId,
      eventTitle: event.title,
      checkedInAt: now,
      checkedInBy: manager.userId,
    };
  },
});

export const attendanceOverviewReport = query({
  args: {
    from: v.optional(v.number()),
    to: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireShopManager(ctx);
    const now = Date.now();
    const from = args.from ?? 0;
    const to = args.to ?? Number.MAX_SAFE_INTEGER;
    const shopItems = (await ctx.db.query("attendanceSessions").collect())
      .filter((item) => item.status !== "open" && item.status !== "void")
      .filter((item) => item.signInAt >= from && item.signInAt <= to);
    const eventRecords = (await ctx.db.query("eventAttendanceRecords").collect())
      .filter((item) => item.checkedInAt >= from && item.checkedInAt <= to);
    const shopRows = await Promise.all(shopItems.map((item) => attendanceDetails(ctx, item)));
    const eventRows = await Promise.all(eventRecords.map((item) => eventAttendanceDetails(ctx, item)));
    const eventIds = new Set(eventRecords.map((record) => record.eventId));
    const events = await Promise.all(
      [...eventIds].map(async (eventId) => {
        const event = await ctx.db.get(eventId);

        return event ? eventSummary(ctx, event) : null;
      }),
    );
    const students = new Map<
      Id<"users">,
      {
        userId: Id<"users">;
        studentName: string;
        studentGroup?: string;
        primaryProgram?: "frc_5199" | "frc_9271";
        graduationYear?: number;
        shopMinutes: number;
        completeShopMinutes: number;
        needsReviewMinutes: number;
        shopRecordCount: number;
        eventCount: number;
        lastAttendanceAt: number;
      }
    >();

    function ensureStudent(row: {
      userId: Id<"users">;
      studentName: string;
      studentGroup?: string;
      primaryProgram?: "frc_5199" | "frc_9271";
      graduationYear?: number;
      at: number;
    }) {
      const existing =
        students.get(row.userId) ??
        {
          userId: row.userId,
          studentName: row.studentName,
          studentGroup: row.studentGroup,
          primaryProgram: row.primaryProgram,
          graduationYear: row.graduationYear,
          shopMinutes: 0,
          completeShopMinutes: 0,
          needsReviewMinutes: 0,
          shopRecordCount: 0,
          eventCount: 0,
          lastAttendanceAt: 0,
        };

      existing.lastAttendanceAt = Math.max(existing.lastAttendanceAt, row.at);
      students.set(row.userId, existing);

      return existing;
    }

    for (const row of shopRows) {
      const minutes = row.signOutAt
        ? Math.max(0, Math.round((row.signOutAt - row.signInAt) / 60000))
        : 0;
      const student = ensureStudent({ ...row, at: row.signInAt });

      student.shopMinutes += minutes;
      student.shopRecordCount += 1;

      if (row.status === "needs_review") {
        student.needsReviewMinutes += minutes;
      } else {
        student.completeShopMinutes += minutes;
      }
    }

    for (const row of eventRows) {
      const student = ensureStudent({ ...row, at: row.checkedInAt });

      student.eventCount += 1;
    }

    const studentRows = [...students.values()].sort((a, b) =>
      a.studentName.localeCompare(b.studentName),
    );
    const groupMap = new Map<
      string,
      { label: string; studentCount: number; shopMinutes: number; eventCount: number }
    >();

    for (const row of studentRows) {
      const label = row.studentGroup ?? row.primaryProgram ?? "Unassigned";
      const group =
        groupMap.get(label) ??
        { label, studentCount: 0, shopMinutes: 0, eventCount: 0 };

      group.studentCount += 1;
      group.shopMinutes += row.shopMinutes;
      group.eventCount += row.eventCount;
      groupMap.set(label, group);
    }

    return {
      range: { from, to, generatedAt: now },
      summary: {
        studentCount: studentRows.length,
        shopRecordCount: shopRows.length,
        shopMinutes: studentRows.reduce((total, row) => total + row.shopMinutes, 0),
        needsReviewMinutes: studentRows.reduce(
          (total, row) => total + row.needsReviewMinutes,
          0,
        ),
        eventCount: events.filter(Boolean).length,
        eventAttendanceCount: eventRows.length,
      },
      students: studentRows,
      events: events.filter((event): event is NonNullable<typeof event> => !!event),
      groups: [...groupMap.values()].sort((a, b) => b.shopMinutes - a.shopMinutes),
    };
  },
});

export const getSlackLinkPreview = query({
  args: {
    tokenHash: v.string(),
  },
  handler: async (ctx, args) => {
    const token = await ctx.db
      .query("slackLinkTokens")
      .withIndex("by_token_hash", (q) => q.eq("tokenHash", args.tokenHash))
      .first();

    if (!token || token.consumedAt || token.expiresAt <= Date.now()) {
      return null;
    }

    return {
      slackUserName: token.slackUserName,
      slackUserId: token.slackUserId,
      expiresAt: token.expiresAt,
    };
  },
});

export const mySlackLink = query({
  args: {},
  handler: async (ctx) => {
    const profile = await currentProfile(ctx);

    if (!profile) {
      return null;
    }

    return await ctx.db
      .query("slackAccountLinks")
      .withIndex("by_user", (q) => q.eq("userId", profile.userId))
      .first();
  },
});

export const linkMySlackAccount = mutation({
  args: {
    tokenHash: v.string(),
  },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    const token = await ctx.db
      .query("slackLinkTokens")
      .withIndex("by_token_hash", (q) => q.eq("tokenHash", args.tokenHash))
      .first();

    if (!token || token.consumedAt || token.expiresAt <= Date.now()) {
      throw new Error("This Slack link is expired or invalid.");
    }

    const now = Date.now();
    const existingBySlack = await ctx.db
      .query("slackAccountLinks")
      .withIndex("by_slack_user", (q) => q.eq("slackUserId", token.slackUserId))
      .first();

    if (existingBySlack) {
      await ctx.db.patch(existingBySlack._id, {
        slackTeamId: token.slackTeamId ?? existingBySlack.slackTeamId,
        slackUserName: token.slackUserName ?? existingBySlack.slackUserName,
        userId: profile.userId,
        profileId: profile._id,
        ...(existingBySlack.userId !== profile.userId ? { trustedForStaffSignIn: false } : {}),
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("slackAccountLinks", {
        slackUserId: token.slackUserId,
        slackTeamId: token.slackTeamId,
        slackUserName: token.slackUserName,
        userId: profile.userId,
        profileId: profile._id,
        createdAt: now,
        updatedAt: now,
      });
    }

    await ctx.db.patch(token._id, {
      consumedAt: now,
    });

    // Their Slack Home tab still shows "Connect my account"; refresh it.
    await ctx.scheduler.runAfter(0, internal.slackHome.publishHome, {
      slackUserId: token.slackUserId,
    });

    return token.slackUserId;
  },
});

export const createSlackLinkToken = internalMutation({
  args: {
    tokenHash: v.string(),
    slackUserId: v.string(),
    slackTeamId: v.optional(v.string()),
    slackUserName: v.optional(v.string()),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    // Keep at most one live link token per Slack user.
    const previous = await ctx.db
      .query("slackLinkTokens")
      .withIndex("by_slack_user", (q) => q.eq("slackUserId", args.slackUserId))
      .collect();

    for (const token of previous) {
      if (!token.consumedAt) {
        await ctx.db.delete(token._id);
      }
    }

    return await ctx.db.insert("slackLinkTokens", {
      tokenHash: args.tokenHash,
      slackUserId: args.slackUserId,
      slackTeamId: args.slackTeamId,
      slackUserName: args.slackUserName,
      expiresAt: args.expiresAt,
      createdAt: Date.now(),
    });
  },
});

/** "Open shop" button on a mentor's Slack Home tab. */
export const slackStartShopSession = internalMutation({
  args: { slackUserId: v.string() },
  handler: async (ctx, args) => {
    const staff = await requireTrustedStaff(ctx, args.slackUserId);

    if (await activeShopSession(ctx)) {
      throw new Error("The shop is already open.");
    }

    const now = Date.now();

    return await ctx.db.insert("shopSessions", {
      title: "Shop session",
      status: "active",
      openedBy: staff.userId,
      openedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  },
});

/** "Close shop" button on a mentor's Slack Home tab. Same as ending it on the website. */
export const slackEndShopSession = internalMutation({
  args: { slackUserId: v.string() },
  handler: async (ctx, args) => {
    const staff = await requireTrustedStaff(ctx, args.slackUserId);
    const session = await activeShopSession(ctx);

    if (!session) {
      throw new Error("The shop is already closed.");
    }

    const result = await closeShopSession(ctx, {
      session,
      closedAt: Date.now(),
      closedBy: staff.userId,
      note: "Closed from Slack.",
      reviewNote: "Closed when the shop session ended.",
    });

    await ctx.scheduler.runAfter(0, api.shopSlack.notifyShopSessionClosed, {
      completedCount: result.completedCount,
      flaggedCount: result.flaggedCount,
      closedAt: result.closedAt,
      flaggedStudentNames: result.flaggedStudentNames,
    });

    return result;
  },
});

export const slackSignInWithCode = internalMutation({
  args: {
    slackUserId: v.string(),
    code: v.string(),
  },
  handler: async (ctx, args) => {
    const link = await ctx.db
      .query("slackAccountLinks")
      .withIndex("by_slack_user", (q) => q.eq("slackUserId", args.slackUserId))
      .first();

    if (!link) {
      throw new Error("SLACK_LINK_REQUIRED");
    }

    return await signInUser(ctx, {
      userId: link.userId,
      source: "slack",
      code: args.code,
      slackUserId: args.slackUserId,
    });
  },
});

export const slackSignOutWithCode = internalMutation({
  args: {
    slackUserId: v.string(),
    code: v.string(),
  },
  handler: async (ctx, args) => {
    const link = await ctx.db
      .query("slackAccountLinks")
      .withIndex("by_slack_user", (q) => q.eq("slackUserId", args.slackUserId))
      .first();

    if (!link) {
      throw new Error("SLACK_LINK_REQUIRED");
    }

    return await signOutUser(ctx, {
      userId: link.userId,
      code: args.code,
    });
  },
});
