// The Robot tracker: one place to see where each subsystem is (design gates,
// CAD check, parts made, parts on the robot), who is doing what, and what's in
// the way. Rules live in convex/lib/robotDomain.ts, CAD checks in
// convex/cadChecks.ts, and the Slack side in convex/robotSlack.ts.
//
// Most of the board fills itself in from parts, orders, wrap-ups and CAD
// checks. People only enter target dates, the first three gates, and tasks.

import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { requireActiveProfile, requireProfile, requireSeasonAccess } from "./lib/authz";
import { canAccessPartsTeam, teamNumberForSeason, type TeamNumber } from "./lib/programs";
import {
  GATES,
  MANUAL_GATES,
  attentionFor,
  canSignOff,
  checkAccess,
  compareTasks,
  gateStates,
  isDayKey,
  isOpenCheck,
  type Attention,
  type CheckStatus,
  type GateState,
  type TaskArea,
  type TaskStatus,
} from "./lib/robotDomain";
import { gateValidator, taskAreaValidator, taskStatusValidator } from "./lib/robotValidators";
import { STAFF_ROLES, requireTrustedStaff, slackLinkForSlackUser } from "./lib/slackIdentity";
import { activeSeasonFor } from "./seasons";
import { shopLocalDayKey, shopLocalMinutes } from "./shopAttendance";
import { TEAMS, profileName, subsystemsFor, teamForProfile } from "./shopComms";

type Ctx = QueryCtx | MutationCtx;

const MAX_PARTS = 2000;
const MAX_TASKS = 500;
const MAX_CHECKS = 300;
const MAX_PEOPLE = 400;
const MAX_NEW_TASKS = 30;
const OPEN_ORDER_STATUSES = ["requested", "approved", "ordered", "backordered"] as const;

// ---------------------------------------------------------------------------
// Who
// ---------------------------------------------------------------------------

export function requireTeamMember(profile: Doc<"profiles">) {
  if (profile.status !== "active" || profile.role === "kiosk" || profile.role === "guest") {
    throw new Error("Only active team members can do that.");
  }
}

function requireSenior(profile: Doc<"profiles">) {
  if (!canSignOff(profile.role)) {
    throw new Error("Only student leads and mentors can change that.");
  }
}

/** The person behind a Slack click. Staff need an admin-trusted link, like every other staff action in Slack. */
export async function robotProfileForSlackUser(ctx: Ctx, slackUserId: string) {
  const link = await slackLinkForSlackUser(ctx, slackUserId);
  const profile = link ? await ctx.db.get(link.profileId) : null;

  if (!profile) throw new Error("SLACK_LINK_REQUIRED");
  if (STAFF_ROLES.has(profile.role)) return await requireTrustedStaff(ctx, slackUserId);

  requireTeamMember(profile);
  return profile;
}

export async function slackIdFor(ctx: Ctx, profileId: Id<"profiles">) {
  const profile = await ctx.db.get(profileId);
  if (!profile) return null;
  const link = await ctx.db
    .query("slackAccountLinks")
    .withIndex("by_user", (q) => q.eq("userId", profile.userId))
    .first();
  return link?.slackUserId ?? null;
}

/** Looks up display names once per person. */
export function nameLookup(ctx: Ctx) {
  const names = new Map<Id<"profiles">, Promise<string>>();
  return (profileId: Id<"profiles">) => {
    let name = names.get(profileId);
    if (!name) {
      name = ctx.db.get(profileId).then((profile) => (profile ? profileName(ctx, profile) : "Someone"));
      names.set(profileId, name);
    }
    return name;
  };
}

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

export type RobotTask = {
  id: Id<"robotTasks">;
  title: string;
  details: string;
  area: TaskArea;
  status: TaskStatus;
  urgent: boolean;
  blockedReason: string;
  dueDate: string | null;
  late: boolean;
  subsystemId: Id<"subsystems"> | null;
  subsystem: string;
  assignees: { id: Id<"profiles">; name: string }[];
  mine: boolean;
  createdAt: number;
  doneAt: number | null;
  canDelete: boolean;
};

export type RobotCheckSummary = {
  id: Id<"cadChecks">;
  title: string;
  subsystemId: Id<"subsystems">;
  subsystem: string;
  status: CheckStatus;
  designer: string;
  checker: string | null;
  itemsChecked: number;
  itemCount: number;
  round: number;
  updatedAt: number;
  approvedAt: number | null;
  /** It's waiting on the person looking. */
  needsMe: boolean;
};

export type RobotSubsystem = {
  id: Id<"subsystems">;
  letter: string;
  name: string;
  gates: GateState[];
  openTasks: number;
  blockedTasks: number;
  openChecks: number;
  people: string[];
  wrapup: { dayKey: string; progress: string; nextSteps: string; needs: string } | null;
};

export type RobotBoard = {
  seasonName: string;
  team: TeamNumber;
  today: string;
  subsystems: RobotSubsystem[];
  /** Everything not finished, soonest first. */
  tasks: RobotTask[];
  checks: RobotCheckSummary[];
  attention: Attention[];
  canManage: boolean;
};

function needsPerson(check: Doc<"cadChecks">, viewer: Doc<"profiles"> | null) {
  if (!viewer || !isOpenCheck(check.status)) return false;
  const access = checkAccess(
    { status: check.status, designer: check.designerProfileId, checker: check.checkerProfileId },
    { id: viewer._id, role: viewer.role },
  );
  if (check.status === "signOff") return access.canApprove;
  return access.canSubmit || access.canClaim || (check.status === "inReview" && check.checkerProfileId === viewer._id);
}

async function tasksWith(ctx: Ctx, seasonId: Id<"seasons">, status: TaskStatus, limit = MAX_TASKS) {
  return await ctx.db
    .query("robotTasks")
    .withIndex("by_seasonId_and_status", (q) => q.eq("seasonId", seasonId).eq("status", status))
    .order("desc")
    .take(limit);
}

type Names = ReturnType<typeof nameLookup>;

async function taskView(
  task: Doc<"robotTasks">,
  names: Names,
  subsystemNames: Map<Id<"subsystems">, string>,
  viewer: Doc<"profiles"> | null,
  today: string,
): Promise<RobotTask> {
  return {
    id: task._id,
    title: task.title,
    details: task.details,
    area: task.area,
    status: task.status,
    urgent: task.urgent,
    blockedReason: task.blockedReason,
    dueDate: task.dueDate ?? null,
    late: task.status !== "done" && !!task.dueDate && task.dueDate < today,
    subsystemId: task.subsystemId,
    subsystem: task.subsystemId ? (subsystemNames.get(task.subsystemId) ?? "Old subsystem") : "Whole robot",
    assignees: await Promise.all(task.assigneeProfileIds.map(async (id) => ({ id, name: await names(id) }))),
    mine: !!viewer && task.assigneeProfileIds.includes(viewer._id),
    createdAt: task.createdAt,
    doneAt: task.doneAt ?? null,
    canDelete: !!viewer && (canSignOff(viewer.role) || task.createdByProfileId === viewer._id),
  };
}

/** Everything about one season's robot. `viewer` is null for the Slack summary. */
export async function buildBoard(ctx: Ctx, season: Doc<"seasons">, viewer: Doc<"profiles"> | null): Promise<RobotBoard> {
  const today = shopLocalDayKey();
  const names = nameLookup(ctx);
  const [subsystems, parts, gateRows, checkRows, openTaskRows, orderRows] = await Promise.all([
    subsystemsFor(ctx, season._id),
    ctx.db.query("parts").withIndex("by_seasonId", (q) => q.eq("seasonId", season._id)).take(MAX_PARTS),
    ctx.db.query("subsystemGates").withIndex("by_seasonId", (q) => q.eq("seasonId", season._id)).take(500),
    ctx.db.query("cadChecks").withIndex("by_seasonId", (q) => q.eq("seasonId", season._id)).order("desc").take(MAX_CHECKS),
    Promise.all((["todo", "doing", "blocked"] as const).map((status) => tasksWith(ctx, season._id, status))).then((lists) => lists.flat()),
    Promise.all(
      OPEN_ORDER_STATUSES.map((status) =>
        ctx.db
          .query("orderRequests")
          .withIndex("by_seasonId_and_status", (q) => q.eq("seasonId", season._id).eq("status", status))
          .take(300),
      ),
    ).then((lists) => lists.flat()),
  ]);
  const subsystemNames = new Map(subsystems.map((row) => [row._id, row.name]));
  const tasks = (await Promise.all(openTaskRows.map((task) => taskView(task, names, subsystemNames, viewer, today)))).sort(compareTasks);
  const blockingOrders = orderRows.filter((order) => order.priority === "blocking");
  const attention: Attention[] = [];

  const checks: RobotCheckSummary[] = await Promise.all(
    checkRows
      .filter((check) => check.status !== "canceled")
      .map(async (check) => ({
        id: check._id,
        title: check.title,
        subsystemId: check.subsystemId,
        subsystem: subsystemNames.get(check.subsystemId) ?? "Old subsystem",
        status: check.status,
        designer: await names(check.designerProfileId),
        checker: check.checkerProfileId ? await names(check.checkerProfileId) : null,
        itemsChecked: check.items.filter((item) => item.result !== "pending").length,
        itemCount: check.items.length,
        round: check.round,
        updatedAt: check.updatedAt,
        approvedAt: check.approvedAt ?? null,
        needsMe: needsPerson(check, viewer),
      })),
  );

  const views = await Promise.all(
    subsystems.map(async (subsystem): Promise<{ view: RobotSubsystem; attention: Attention[] }> => {
      const myParts = parts.filter((part) => part.subsystemId === subsystem._id);
      const myChecks = checks.filter((check) => check.subsystemId === subsystem._id);
      const myTasks = tasks.filter((task) => task.subsystemId === subsystem._id);
      const gates = gateStates({
        rows: gateRows.filter((row) => row.subsystemId === subsystem._id),
        checks: myChecks,
        parts: myParts,
        today,
      });
      const [wrapup, members] = await Promise.all([
        ctx.db
          .query("subsystemWrapups")
          .withIndex("by_subsystemId_and_dayKey", (q) => q.eq("subsystemId", subsystem._id))
          .order("desc")
          .first(),
        ctx.db.query("subsystemMembers").withIndex("by_subsystemId", (q) => q.eq("subsystemId", subsystem._id)).take(50),
      ]);
      const approved = myChecks.some((check) => check.status === "approved");

      return {
        view: {
          id: subsystem._id,
          letter: subsystem.letter,
          name: subsystem.name,
          gates,
          openTasks: myTasks.length,
          blockedTasks: myTasks.filter((task) => task.status === "blocked").length,
          openChecks: myChecks.filter((check) => isOpenCheck(check.status)).length,
          people: (await Promise.all(members.map((member) => names(member.profileId)))).sort((a, b) => a.localeCompare(b)),
          wrapup: wrapup
            ? { dayKey: wrapup.dayKey, progress: wrapup.progress, nextSteps: wrapup.nextSteps, needs: wrapup.needs ?? "" }
            : null,
        },
        attention: attentionFor({
          subsystem: { id: subsystem._id, name: subsystem.name },
          gates,
          tasks: myTasks.map((task) => ({ ...task, assigned: task.assignees.length > 0 })),
          checks: myChecks,
          uncheckedReleases: approved
            ? 0
            : myParts.filter((part) => part.onshapeReleasedAt && part.status !== "deprecated" && part.status !== "onRobot").length,
          blockingOrders: blockingOrders.filter((order) => order.subsystemId === subsystem._id).map((order) => order.itemName),
          today,
        }),
      };
    }),
  );
  attention.push(...views.flatMap((item) => item.attention));

  // Tasks and orders that aren't tied to one subsystem.
  attention.push(
    ...attentionFor({
      subsystem: { id: "", name: "Whole robot" },
      gates: [],
      tasks: tasks.filter((task) => !task.subsystemId).map((task) => ({ ...task, assigned: task.assignees.length > 0 })),
      checks: [],
      uncheckedReleases: 0,
      blockingOrders: blockingOrders.filter((order) => !order.subsystemId).map((order) => order.itemName),
      today,
    }).map((item) => (item.path.startsWith("/robot/systems/") ? { ...item, path: "/robot/tasks" } : item)),
  );
  attention.sort((a, b) => Number(b.level === "red") - Number(a.level === "red"));

  return {
    seasonName: season.name,
    team: teamNumberForSeason(season),
    today,
    subsystems: views.map((item) => item.view),
    tasks,
    checks,
    attention,
    canManage: !!viewer && viewer.status === "active" && canSignOff(viewer.role),
  };
}

export const board = query({
  args: { seasonId: v.id("seasons") },
  handler: async (ctx, args): Promise<RobotBoard> => {
    const profile = await requireProfile(ctx);
    const season = await requireSeasonAccess(ctx, profile, args.seasonId);
    return await buildBoard(ctx, season, profile);
  },
});

/** Tasks finished lately, for the tasks page. */
export const doneTasks = query({
  args: { seasonId: v.id("seasons") },
  handler: async (ctx, args): Promise<RobotTask[]> => {
    const profile = await requireProfile(ctx);
    await requireSeasonAccess(ctx, profile, args.seasonId);
    const names = nameLookup(ctx);
    const subsystems = await subsystemsFor(ctx, args.seasonId);
    const subsystemNames = new Map(subsystems.map((row) => [row._id, row.name]));
    const rows = await tasksWith(ctx, args.seasonId, "done", 200);
    const views = await Promise.all(rows.map((task) => taskView(task, names, subsystemNames, profile, shopLocalDayKey())));
    return views.sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)).slice(0, 50);
  },
});

/** People who can be put on a task. */
export const people = query({
  args: { seasonId: v.id("seasons") },
  handler: async (ctx, args): Promise<{ id: Id<"profiles">; name: string }[]> => {
    const profile = await requireActiveProfile(ctx);
    requireTeamMember(profile);
    const season = await requireSeasonAccess(ctx, profile, args.seasonId);
    const team = teamNumberForSeason(season);
    const rows = await ctx.db
      .query("profiles")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .take(MAX_PEOPLE);
    const eligible = rows.filter((row) => row.role !== "guest" && row.role !== "kiosk" && canAccessPartsTeam(row, team));
    const list = await Promise.all(eligible.map(async (row) => ({ id: row._id, name: await profileName(ctx, row) })));
    return list.sort((a, b) => a.name.localeCompare(b.name));
  },
});

// ---------------------------------------------------------------------------
// Gates
// ---------------------------------------------------------------------------

export const setGate = mutation({
  args: {
    subsystemId: v.id("subsystems"),
    gate: gateValidator,
    /** YYYY-MM-DD, or null to clear it. Leave out to keep it. */
    dueDate: v.optional(v.union(v.string(), v.null())),
    done: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireSenior(profile);
    const subsystem = await ctx.db.get(args.subsystemId);
    if (!subsystem) throw new Error("Subsystem not found.");
    await requireSeasonAccess(ctx, profile, subsystem.seasonId);

    if (args.dueDate && !isDayKey(args.dueDate)) throw new Error("Pick a real date.");
    if (args.done !== undefined && !MANUAL_GATES.includes(args.gate)) {
      throw new Error("That step finishes by itself, from the CAD check and the parts.");
    }

    const row = await ctx.db
      .query("subsystemGates")
      .withIndex("by_subsystemId_and_gate", (q) => q.eq("subsystemId", args.subsystemId).eq("gate", args.gate))
      .first();
    const now = Date.now();
    const changes = {
      ...(args.dueDate !== undefined ? { dueDate: args.dueDate ?? undefined } : {}),
      ...(args.done !== undefined
        ? { doneAt: args.done ? now : undefined, doneByProfileId: args.done ? profile._id : undefined }
        : {}),
      updatedAt: now,
    };

    if (row) await ctx.db.patch(row._id, changes);
    else await ctx.db.insert("subsystemGates", { seasonId: subsystem.seasonId, subsystemId: subsystem._id, gate: args.gate, ...changes });

    // Finishing a step finishes the ones before it.
    if (args.done) {
      for (const gate of GATES.slice(0, GATES.indexOf(args.gate))) {
        const earlier = await ctx.db
          .query("subsystemGates")
          .withIndex("by_subsystemId_and_gate", (q) => q.eq("subsystemId", args.subsystemId).eq("gate", gate))
          .first();
        const done = { doneAt: now, doneByProfileId: profile._id, updatedAt: now };
        if (!earlier) await ctx.db.insert("subsystemGates", { seasonId: subsystem.seasonId, subsystemId: subsystem._id, gate, ...done });
        else if (!earlier.doneAt) await ctx.db.patch(earlier._id, done);
      }
    }
    return null;
  },
});

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

async function checkedTaskFields(
  ctx: MutationCtx,
  seasonId: Id<"seasons">,
  fields: { subsystemId: Id<"subsystems"> | null; dueDate: string | null; assigneeProfileIds: Id<"profiles">[] },
) {
  if (fields.dueDate && !isDayKey(fields.dueDate)) throw new Error("Pick a real due date.");
  if (fields.subsystemId) {
    const subsystem = await ctx.db.get(fields.subsystemId);
    if (!subsystem || subsystem.seasonId !== seasonId) throw new Error("Subsystem not found in this season.");
  }

  const assigneeProfileIds = [...new Set(fields.assigneeProfileIds)];
  if (assigneeProfileIds.length > 8) throw new Error("Put at most 8 people on a task. Split it up instead.");
  for (const id of assigneeProfileIds) {
    if (!(await ctx.db.get(id))) throw new Error("One of those people no longer exists.");
  }

  return { subsystemId: fields.subsystemId, dueDate: fields.dueDate ?? undefined, assigneeProfileIds };
}

function cleanTitle(value: string) {
  const title = value.replace(/^\s*[-*•]\s+/, "").trim();
  if (title.length > 160) throw new Error(`Keep each task under 160 characters: "${title.slice(0, 40)}…"`);
  return title;
}

const taskFields = {
  subsystemId: v.union(v.id("subsystems"), v.null()),
  area: taskAreaValidator,
  urgent: v.boolean(),
  dueDate: v.union(v.string(), v.null()),
  assigneeProfileIds: v.array(v.id("profiles")),
};

/** Adds one task per line, so a meeting's list can be pasted in at once. */
export const addTasks = mutation({
  args: { seasonId: v.id("seasons"), titles: v.string(), ...taskFields },
  handler: async (ctx, args): Promise<{ added: number }> => {
    const profile = await requireActiveProfile(ctx);
    requireTeamMember(profile);
    await requireSeasonAccess(ctx, profile, args.seasonId);
    const titles = args.titles.split("\n").map(cleanTitle).filter(Boolean);
    if (!titles.length) throw new Error("Write what needs doing.");
    if (titles.length > MAX_NEW_TASKS) throw new Error(`Add up to ${MAX_NEW_TASKS} tasks at a time.`);
    const fields = await checkedTaskFields(ctx, args.seasonId, args);
    const now = Date.now();

    for (const [index, title] of titles.entries()) {
      await ctx.db.insert("robotTasks", {
        seasonId: args.seasonId,
        title,
        details: "",
        area: args.area,
        urgent: args.urgent,
        status: "todo",
        blockedReason: "",
        createdByProfileId: profile._id,
        // Keeps the pasted order.
        createdAt: now + index,
        updatedAt: now,
        ...fields,
      });
    }
    return { added: titles.length };
  },
});

async function taskFor(ctx: MutationCtx, profile: Doc<"profiles">, taskId: Id<"robotTasks"> | null) {
  requireTeamMember(profile);
  const task = taskId ? await ctx.db.get(taskId) : null;
  if (!task) throw new Error("That task was deleted.");
  await requireSeasonAccess(ctx, profile, task.seasonId);
  return task;
}

export const updateTask = mutation({
  args: { taskId: v.id("robotTasks"), title: v.string(), details: v.string(), ...taskFields },
  handler: async (ctx, args) => {
    const task = await taskFor(ctx, await requireActiveProfile(ctx), args.taskId);
    const title = cleanTitle(args.title);
    if (!title) throw new Error("Write what needs doing.");
    if (args.details.length > 2000) throw new Error("Keep the details under 2,000 characters.");
    const fields = await checkedTaskFields(ctx, task.seasonId, args);
    await ctx.db.patch(task._id, { title, details: args.details.trim(), area: args.area, urgent: args.urgent, ...fields, updatedAt: Date.now() });
    return null;
  },
});

async function setTaskStatusCore(ctx: MutationCtx, profile: Doc<"profiles">, task: Doc<"robotTasks">, status: TaskStatus, reason: string) {
  const blockedReason = reason.trim();
  if (status === "blocked" && !blockedReason) throw new Error("Say what it's waiting on.");
  if (blockedReason.length > 200) throw new Error("Keep the reason under 200 characters.");
  // Starting a task nobody has makes it yours.
  const takesIt = status === "doing" && task.assigneeProfileIds.length === 0;

  await ctx.db.patch(task._id, {
    status,
    blockedReason: status === "blocked" ? blockedReason : "",
    doneAt: status === "done" ? (task.doneAt ?? Date.now()) : undefined,
    ...(takesIt ? { assigneeProfileIds: [profile._id] } : {}),
    updatedAt: Date.now(),
  });
}

export const setTaskStatus = mutation({
  args: { taskId: v.id("robotTasks"), status: taskStatusValidator, blockedReason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    const task = await taskFor(ctx, profile, args.taskId);
    await setTaskStatusCore(ctx, profile, task, args.status, args.blockedReason ?? "");
    return null;
  },
});

export const deleteTask = mutation({
  args: { taskId: v.id("robotTasks") },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    const task = await taskFor(ctx, profile, args.taskId);
    if (task.createdByProfileId !== profile._id) requireSenior(profile);
    await ctx.db.delete(task._id);
    return null;
  },
});

export const slackFinishTask = internalMutation({
  args: { slackUserId: v.string(), taskId: v.string() },
  handler: async (ctx, args) => {
    const profile = await robotProfileForSlackUser(ctx, args.slackUserId);
    const task = await taskFor(ctx, profile, ctx.db.normalizeId("robotTasks", args.taskId));
    await setTaskStatusCore(ctx, profile, task, "done", "");
    return null;
  },
});

// ---------------------------------------------------------------------------
// Slack: Home tab and morning summary
// ---------------------------------------------------------------------------

export type RobotHome = { board: RobotBoard; myTasks: RobotTask[]; myChecks: RobotCheckSummary[] } | null;

/** Set once either Robot channel is configured, so nothing shows in Slack before then. */
export function robotSlackEnabled() {
  return TEAMS.some((team) => !!robotChannelFor(team) || !!checkChannelFor(team));
}

export const slackHomeData = internalQuery({
  args: { slackUserId: v.string() },
  handler: async (ctx, args): Promise<RobotHome> => {
    if (!robotSlackEnabled()) return null;
    const link = await slackLinkForSlackUser(ctx, args.slackUserId);
    const profile = link ? await ctx.db.get(link.profileId) : null;
    if (!profile || profile.status !== "active" || profile.role === "guest" || profile.role === "kiosk") return null;
    const season = await activeSeasonFor(ctx, teamForProfile(profile));
    if (!season) return null;
    const data = await buildBoard(ctx, season, profile);
    return { board: data, myTasks: data.tasks.filter((task) => task.mine), myChecks: data.checks.filter((check) => check.needsMe) };
  },
});

export type MorningSummary = { board: RobotBoard; dueTasks: { title: string; subsystem: string; dueDate: string; people: string[] }[] };

export const morningSummaryData = internalQuery({
  args: { team: v.string() },
  handler: async (ctx, args): Promise<MorningSummary | null> => {
    const team = TEAMS.find((item) => item === args.team);
    const season = team ? await activeSeasonFor(ctx, team) : null;
    if (!season) return null;
    const data = await buildBoard(ctx, season, null);
    const due = data.tasks.filter((task) => task.dueDate && task.dueDate <= data.today).slice(0, 15);
    return {
      board: data,
      dueTasks: await Promise.all(
        due.map(async (task) => ({
          title: task.title,
          subsystem: task.subsystem,
          dueDate: task.dueDate!,
          people: await Promise.all(
            task.assignees.map(async (person) => {
              const slackId = await slackIdFor(ctx, person.id);
              return slackId ? `<@${slackId}>` : person.name;
            }),
          ),
        })),
      ),
    };
  },
});

const SUMMARY_FROM = 9 * 60 + 30;
const SUMMARY_UNTIL = 12 * 60;

export function robotChannelFor(team: string) {
  return process.env[`SLACK_ROBOT_CHANNEL_ID_${team}`] || process.env.SLACK_ROBOT_CHANNEL_ID || "";
}

export function checkChannelFor(team: string) {
  return process.env[`SLACK_CAD_CHECK_CHANNEL_ID_${team}`] || process.env.SLACK_CAD_CHECK_CHANNEL_ID || "";
}

/** Every 5 minutes: sends each team's morning summary once a day, about 9:30 shop time. */
export const runMorningSummary = internalMutation({
  args: {},
  handler: async (ctx) => {
    const minutes = shopLocalMinutes();
    if (minutes < SUMMARY_FROM || minutes >= SUMMARY_UNTIL) return null;
    const today = shopLocalDayKey();

    for (const team of TEAMS) {
      if (!robotChannelFor(team)) continue;
      const state = await ctx.db
        .query("robotSummaryState")
        .withIndex("by_team", (q) => q.eq("team", team))
        .first();
      if (state?.lastDayKey === today) continue;
      if (state) await ctx.db.patch(state._id, { lastDayKey: today });
      else await ctx.db.insert("robotSummaryState", { team, lastDayKey: today });
      await ctx.scheduler.runAfter(0, internal.robotSlack.postMorningSummary, { team });
    }
    return null;
  },
});
