// Shop queue: what needs to be made, one process step at a time.
//
// A job is one thing to make: a released Onshape part revision, or a
// Manufacturing Request form submission. Its steps (Router -> Tap -> Powder
// coat) are claimed and finished one at a time; the next step becomes Ready
// when the previous one is done, and the part counts as made when the last
// step is done. Assemblies are never jobs (they're headings on the card).
//
// Claiming happens with buttons (Slack Home tab, form request cards in
// #manufacturing, the Dolphin Apps shop page). The Shop Queue Slack List is a
// read-only mirror kept in sync by convex/shopQueueSlack.ts.

import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { requireActiveProfile, requireProfile, requireRole } from "./lib/authz";
import { teamForWorkflow } from "./lib/orderDomain";
import { scheduleReleaseCardRefresh } from "./lib/onshapeRefresh";
import { canAccessPartsTeam, requirePartsTeamAccess, teamNumberForSeason, type TeamNumber } from "./lib/programs";
import {
  MAX_STEPS,
  STEP_STATUS_LABELS,
  initialStepStatuses,
  matchProcess,
  parseProcessList,
  stepChain,
  type StepStatus,
} from "./lib/shopDomain";
import { slackLinkForSlackUser } from "./lib/slackIdentity";

type Ctx = QueryCtx | MutationCtx;

// ---------------------------------------------------------------------------
// Helpers shared with onshape.ts
// ---------------------------------------------------------------------------

async function processOptions(ctx: Ctx) {
  return (
    await ctx.db
      .query("catalogOptions")
      .withIndex("by_kind_sort_order", (q) => q.eq("kind", "tool"))
      .take(100)
  ).filter((option) => option.isEnabled);
}

/** Step names from the typed process, else the material's default steps. */
export async function stepNamesFor(ctx: Ctx, processText: string, materialOptionId: Id<"catalogOptions"> | null) {
  const typed = parseProcessList(processText);

  if (typed.length || !materialOptionId) {
    return typed;
  }

  const defaults = await ctx.db
    .query("processDefaults")
    .withIndex("by_materialOptionId", (q) => q.eq("materialOptionId", materialOptionId))
    .first();
  return (defaults?.steps ?? []).slice(0, MAX_STEPS);
}

async function insertSteps(ctx: MutationCtx, jobId: Id<"shopJobs">, names: string[], startOrder = 1, firstReady = true) {
  const options = await processOptions(ctx);
  const statuses = initialStepStatuses(names.length);
  const now = Date.now();

  for (const [index, name] of names.entries()) {
    const match = matchProcess(name, options);
    await ctx.db.insert("shopSteps", {
      jobId,
      order: startOrder + index,
      process: match?.label ?? name,
      processOptionId: match?._id ?? null,
      status: firstReady ? statuses[index] : "waiting",
      claimedByProfileId: null,
      doneByProfileId: null,
      startedAt: null,
      doneAt: null,
      updatedAt: now,
    });
  }
}

async function stepsOf(ctx: Ctx, jobId: Id<"shopJobs">) {
  return await ctx.db
    .query("shopSteps")
    .withIndex("by_jobId_and_order", (q) => q.eq("jobId", jobId))
    .take(MAX_STEPS + 4);
}

async function scheduleSync(ctx: MutationCtx, job: Doc<"shopJobs">) {
  await ctx.scheduler.runAfter(0, internal.shopQueueSlack.syncJob, { jobId: job._id });

  if (job.partId) {
    await scheduleReleaseCardRefresh(ctx, job.partId);
  }
}

/** Cancels a part's open job (new revision released, or moved by hand). */
export async function cancelOpenJobsForPart(ctx: MutationCtx, partId: Id<"parts">) {
  const open = await ctx.db
    .query("shopJobs")
    .withIndex("by_partId_and_status", (q) => q.eq("partId", partId).eq("status", "open"))
    .take(10);

  for (const job of open) {
    await ctx.db.patch(job._id, { status: "canceled", updatedAt: Date.now() });
    await ctx.scheduler.runAfter(0, internal.shopQueueSlack.syncJob, { jobId: job._id });
  }

  return open.length;
}

/** Creates the job for a released part (replacing any open one). */
export async function createJobForPart(
  ctx: MutationCtx,
  args: {
    part: Doc<"parts">;
    releaseId: Id<"onshapeReleases"> | null;
    revision: string;
    processText: string;
    quantity: number;
    material: string;
  },
) {
  const { part } = args;
  await cancelOpenJobsForPart(ctx, part._id);
  const season = await ctx.db.get(part.seasonId);
  const subsystem = await ctx.db.get(part.subsystemId);
  const now = Date.now();
  const jobId = await ctx.db.insert("shopJobs", {
    team: season ? teamNumberForSeason(season) : "5199",
    seasonId: part.seasonId,
    source: "release",
    partId: part._id,
    ...(args.releaseId ? { releaseId: args.releaseId } : {}),
    title: `${part.partNumber ?? ""} ${part.name}`.trim(),
    partNumber: part.partNumber ?? "",
    revision: args.revision,
    quantity: Math.max(1, args.quantity || part.quantity),
    material: args.material,
    subsystem: subsystem ? `${subsystem.letter} – ${subsystem.name}` : "",
    onshapeUrl: part.onshapePartStudioUrl,
    notes: "",
    requestedByProfileId: null,
    status: "open",
    createdAt: now,
    updatedAt: now,
  });

  await insertSteps(ctx, jobId, await stepNamesFor(ctx, args.processText, part.materialOptionId));
  await ctx.scheduler.runAfter(0, internal.shopQueueSlack.syncJob, { jobId });
  return jobId;
}

/**
 * After any step change: the first unfinished step becomes Ready, the job is
 * done when every step is done, and the part's status follows along.
 */
async function settleJob(ctx: MutationCtx, jobId: Id<"shopJobs">, profileId: Id<"profiles"> | null) {
  const job = await ctx.db.get(jobId);
  if (!job || job.status !== "open") return job;

  const steps = await stepsOf(ctx, jobId);
  const firstOpen = steps.find((step) => step.status !== "done");

  if (firstOpen?.status === "waiting") {
    await ctx.db.patch(firstOpen._id, { status: "ready", updatedAt: Date.now() });
  }

  const part = job.partId ? await ctx.db.get(job.partId) : null;
  const now = Date.now();

  if (steps.length > 0 && !firstOpen) {
    await ctx.db.patch(job._id, { status: "done", doneAt: now, updatedAt: now });

    if (part && part.status !== "manufactured" && part.status !== "stored" && part.status !== "onRobot") {
      const lastDone = steps[steps.length - 1];
      await ctx.db.patch(part._id, {
        status: "manufactured",
        manufacturedAt: now,
        manufacturedByProfileId: lastDone.doneByProfileId ?? profileId,
        claimedByProfileId: null,
      });
      await ctx.db.insert("partEvents", {
        partId: part._id,
        eventType: "manufactured",
        profileId,
        occurredAt: now,
        fromStatus: part.status,
        toStatus: "manufactured",
        note: `All steps done: ${steps.map((step) => step.process).join(" → ")}.`,
      });
    }
  } else if (part && part.status === "readyForFab" && steps.some((step) => step.status !== "waiting" && step.status !== "ready")) {
    await ctx.db.patch(part._id, { status: "inManufacturing", claimedByProfileId: profileId });
    await ctx.db.insert("partEvents", {
      partId: part._id,
      eventType: "statusChanged",
      profileId,
      occurredAt: now,
      fromStatus: "readyForFab",
      toStatus: "inManufacturing",
      note: "First step started.",
    });
  } else {
    await ctx.db.patch(job._id, { updatedAt: now });
  }

  const updated = await ctx.db.get(job._id);
  if (updated) await scheduleSync(ctx, updated);
  return updated;
}

// ---------------------------------------------------------------------------
// Who may do what
// ---------------------------------------------------------------------------

function requireTeamMember(profile: Doc<"profiles">) {
  if (profile.status !== "active" || profile.role === "kiosk" || profile.role === "guest") {
    throw new Error("Only active team members can do that.");
  }
}

function asTeam(team: string): TeamNumber {
  return team === "9271" ? "9271" : "5199";
}

async function stepForProfile(ctx: MutationCtx, profile: Doc<"profiles">, rawStepId: string) {
  requireTeamMember(profile);
  const stepId = ctx.db.normalizeId("shopSteps", rawStepId);
  const step = stepId ? await ctx.db.get(stepId) : null;
  const job = step ? await ctx.db.get(step.jobId) : null;

  if (!step || !job) {
    throw new Error("That step no longer exists.");
  }

  requirePartsTeamAccess(profile, asTeam(job.team));

  if (job.status !== "open") {
    throw new Error(job.status === "done" ? "That part is already finished." : "That job was replaced or canceled.");
  }

  return { step, job };
}

export async function profileForSlackUser(ctx: Ctx, slackUserId: string) {
  const link = await slackLinkForSlackUser(ctx, slackUserId);
  const profile = link ? await ctx.db.get(link.profileId) : null;

  if (!profile) {
    throw new Error("SLACK_LINK_REQUIRED");
  }

  requireTeamMember(profile);
  return profile;
}

// ---------------------------------------------------------------------------
// Claim / finish / unclaim / set steps (shared by web and Slack)
// ---------------------------------------------------------------------------

async function claimCore(ctx: MutationCtx, profile: Doc<"profiles">, rawStepId: string) {
  const { step, job } = await stepForProfile(ctx, profile, rawStepId);

  if (step.status === "inProgress") {
    return { message: step.claimedByProfileId === profile._id ? "You already have that one." : "Someone already claimed that step." };
  }

  if (step.status !== "ready") {
    return { message: step.status === "done" ? "That step is already done." : "An earlier step isn't finished yet." };
  }

  await ctx.db.patch(step._id, {
    status: "inProgress",
    claimedByProfileId: profile._id,
    startedAt: Date.now(),
    updatedAt: Date.now(),
  });
  await settleJob(ctx, job._id, profile._id);
  return { message: null };
}

async function finishCore(ctx: MutationCtx, profile: Doc<"profiles">, rawStepId: string) {
  const { step, job } = await stepForProfile(ctx, profile, rawStepId);

  if (step.status === "done") {
    return { message: "That step is already done." };
  }

  if (step.status === "waiting") {
    return { message: "An earlier step isn't finished yet." };
  }

  const now = Date.now();
  await ctx.db.patch(step._id, {
    status: "done",
    claimedByProfileId: step.claimedByProfileId ?? profile._id,
    doneByProfileId: profile._id,
    startedAt: step.startedAt ?? now,
    doneAt: now,
    updatedAt: now,
  });
  await settleJob(ctx, job._id, profile._id);
  return { message: null };
}

async function unclaimCore(ctx: MutationCtx, profile: Doc<"profiles">, rawStepId: string) {
  const { step, job } = await stepForProfile(ctx, profile, rawStepId);
  const isStaff = ["admin", "mentor", "instructor"].includes(profile.role);

  if (step.status !== "inProgress") {
    return { message: "That step isn't claimed." };
  }

  if (step.claimedByProfileId !== profile._id && !isStaff) {
    return { message: "Only the person who claimed it (or a mentor) can hand it back." };
  }

  await ctx.db.patch(step._id, { status: "ready", claimedByProfileId: null, startedAt: null, updatedAt: Date.now() });
  await settleJob(ctx, job._id, profile._id);
  return { message: null };
}

/** Replaces the steps that aren't done yet. Anyone on the team may do this. */
async function setStepsCore(ctx: MutationCtx, profile: Doc<"profiles">, rawJobId: string, processText: string) {
  requireTeamMember(profile);
  const jobId = ctx.db.normalizeId("shopJobs", rawJobId);
  const job = jobId ? await ctx.db.get(jobId) : null;

  if (!job) throw new Error("That job no longer exists.");
  requirePartsTeamAccess(profile, asTeam(job.team));
  if (job.status !== "open") throw new Error("That job is already finished.");

  const names = parseProcessList(processText);
  if (!names.length) throw new Error('List at least one step, like "Router -> Tap".');

  const steps = await stepsOf(ctx, job._id);
  const done = steps.filter((step) => step.status === "done");

  for (const step of steps) {
    if (step.status !== "done") await ctx.db.delete(step._id);
  }

  await insertSteps(ctx, job._id, names.slice(0, MAX_STEPS - done.length), done.length + 1, false);
  await settleJob(ctx, job._id, profile._id);
  return null;
}

// Web (signed-in) versions
export const claimStep = mutation({
  args: { stepId: v.string() },
  handler: async (ctx, args) => claimCore(ctx, await requireActiveProfile(ctx), args.stepId),
});

export const finishStep = mutation({
  args: { stepId: v.string() },
  handler: async (ctx, args) => finishCore(ctx, await requireActiveProfile(ctx), args.stepId),
});

export const unclaimStep = mutation({
  args: { stepId: v.string() },
  handler: async (ctx, args) => unclaimCore(ctx, await requireActiveProfile(ctx), args.stepId),
});

export const setSteps = mutation({
  args: { jobId: v.string(), process: v.string() },
  handler: async (ctx, args) => setStepsCore(ctx, await requireActiveProfile(ctx), args.jobId, args.process),
});

/** Start a job for a part that doesn't have one (e.g. made by hand, not released). */
export const startJobForPart = mutation({
  args: { partId: v.id("parts"), process: v.string() },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireTeamMember(profile);
    const part = await ctx.db.get(args.partId);
    if (!part) throw new Error("Part not found.");
    const season = await ctx.db.get(part.seasonId);
    if (!season) throw new Error("Season not found.");
    requirePartsTeamAccess(profile, teamNumberForSeason(season));

    if (!parseProcessList(args.process).length) {
      throw new Error('List at least one step, like "Router -> Tap".');
    }

    const material = part.materialOptionId ? ((await ctx.db.get(part.materialOptionId))?.label ?? "") : "";
    return await createJobForPart(ctx, {
      part,
      releaseId: null,
      revision: part.onshapeRevision ?? "",
      processText: args.process,
      quantity: part.quantity,
      material,
    });
  },
});

// Slack versions (button clicks)
const slackStepArgs = { slackUserId: v.string(), stepId: v.string() };

export const slackClaimStep = internalMutation({
  args: slackStepArgs,
  handler: async (ctx, args) => claimCore(ctx, await profileForSlackUser(ctx, args.slackUserId), args.stepId),
});

export const slackFinishStep = internalMutation({
  args: slackStepArgs,
  handler: async (ctx, args) => finishCore(ctx, await profileForSlackUser(ctx, args.slackUserId), args.stepId),
});

export const slackUnclaimStep = internalMutation({
  args: slackStepArgs,
  handler: async (ctx, args) => unclaimCore(ctx, await profileForSlackUser(ctx, args.slackUserId), args.stepId),
});

export const slackSetSteps = internalMutation({
  args: { slackUserId: v.string(), jobId: v.string(), process: v.string() },
  handler: async (ctx, args) =>
    setStepsCore(ctx, await profileForSlackUser(ctx, args.slackUserId), args.jobId, args.process),
});

// ---------------------------------------------------------------------------
// Reading the queue
// ---------------------------------------------------------------------------

export type QueueStep = {
  stepId: string;
  jobId: string;
  title: string;
  quantity: number;
  team: string;
  process: string;
  order: number;
  stepCount: number;
  status: StepStatus;
  claimedBy: string | null;
  claimedByMe: boolean;
  chain: string;
  material: string;
  subsystem: string;
  dueDate: string | null;
  onshapeUrl: string;
  partId: string | null;
  createdAt: number;
};

function personName(profile: Doc<"profiles"> | null) {
  if (!profile) return null;
  return profile.displayName || [profile.firstName, profile.lastName].filter(Boolean).join(" ") || "a teammate";
}

/** Open jobs a profile can see, flattened to their current step. */
async function queueFor(ctx: Ctx, profile: Doc<"profiles"> | null, team?: string) {
  const jobs = await ctx.db.query("shopJobs").withIndex("by_status", (q) => q.eq("status", "open")).take(500);
  const current: QueueStep[] = [];
  const needsProcess: { jobId: string; title: string; team: string; partId: string | null }[] = [];

  for (const job of jobs) {
    if (team && job.team !== team) continue;
    if (profile && !canAccessPartsTeam(profile, asTeam(job.team))) continue;

    const steps = await stepsOf(ctx, job._id);

    if (!steps.length) {
      needsProcess.push({ jobId: job._id, title: job.title, team: job.team, partId: job.partId });
      continue;
    }

    const step = steps.find((item) => item.status !== "done");
    if (!step) continue;
    const claimer = step.claimedByProfileId ? await ctx.db.get(step.claimedByProfileId) : null;

    current.push({
      stepId: step._id,
      jobId: job._id,
      title: job.title,
      quantity: job.quantity,
      team: job.team,
      process: step.process,
      order: step.order,
      stepCount: steps.length,
      status: step.status,
      claimedBy: personName(claimer),
      claimedByMe: !!profile && step.claimedByProfileId === profile._id,
      chain: stepChain(steps),
      material: job.material,
      subsystem: job.subsystem,
      dueDate: job.dueDate ?? null,
      onshapeUrl: job.onshapeUrl,
      partId: job.partId,
      createdAt: job.createdAt,
    });
  }

  current.sort(
    (a, b) =>
      (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.createdAt - b.createdAt || a.title.localeCompare(b.title),
  );

  return { steps: current, needsProcess };
}

export const queue = query({
  args: { team: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx);
    const result = await queueFor(ctx, profile, args.team);
    return { ...result, processes: (await processOptions(ctx)).map((option) => option.label) };
  },
});

/** For the Slack Home tab: your claimed steps + what's ready for your team(s). */
export const homeQueue = internalQuery({
  args: { slackUserId: v.string() },
  handler: async (ctx, args) => {
    const link = await slackLinkForSlackUser(ctx, args.slackUserId);
    const profile = link ? await ctx.db.get(link.profileId) : null;

    if (!profile || profile.status !== "active" || profile.role === "guest" || profile.role === "kiosk") {
      return null;
    }

    const { steps, needsProcess } = await queueFor(ctx, profile);
    return {
      mine: steps.filter((step) => step.claimedByMe),
      ready: steps.filter((step) => step.status === "ready"),
      inProgressCount: steps.filter((step) => step.status === "inProgress").length,
      needsProcess: needsProcess.length,
    };
  },
});

/** Steps for one part (part page). */
export const jobForPart = query({
  args: { partId: v.id("parts") },
  handler: async (ctx, args) => {
    await requireProfile(ctx);
    const jobs = await ctx.db
      .query("shopJobs")
      .withIndex("by_partId_and_status", (q) => q.eq("partId", args.partId))
      .take(20);
    const job = jobs.find((item) => item.status === "open") ?? jobs.sort((a, b) => b.createdAt - a.createdAt)[0];

    if (!job) return null;

    const steps = await stepsOf(ctx, job._id);
    return {
      jobId: job._id as string,
      status: job.status,
      quantity: job.quantity,
      steps: await Promise.all(
        steps.map(async (step) => ({
          stepId: step._id as string,
          process: step.process,
          status: step.status,
          statusLabel: STEP_STATUS_LABELS[step.status],
          claimedBy: personName(step.claimedByProfileId ? await ctx.db.get(step.claimedByProfileId) : null),
          doneBy: personName(step.doneByProfileId ? await ctx.db.get(step.doneByProfileId) : null),
        })),
      ),
    };
  },
});

// ---------------------------------------------------------------------------
// Process list and material defaults (admin)
// ---------------------------------------------------------------------------

export const processSettings = query({
  args: {},
  handler: async (ctx) => {
    await requireProfile(ctx);
    const materials = (
      await ctx.db.query("catalogOptions").withIndex("by_kind_sort_order", (q) => q.eq("kind", "material")).take(100)
    ).filter((option) => option.isEnabled);
    const defaults = await ctx.db.query("processDefaults").take(200);

    return {
      processes: (await processOptions(ctx)).map((option) => ({ id: option._id as string, label: option.label })),
      materials: materials.map((material) => ({
        id: material._id as string,
        label: material.label,
        steps: defaults.find((row) => row.materialOptionId === material._id)?.steps ?? [],
      })),
    };
  },
});

export const setProcessDefault = mutation({
  args: { materialOptionId: v.id("catalogOptions"), process: v.string() },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireRole(profile, ["admin", "mentor"]);
    const material = await ctx.db.get(args.materialOptionId);
    if (!material || material.kind !== "material") throw new Error("Pick a material.");

    const steps = parseProcessList(args.process);
    const existing = await ctx.db
      .query("processDefaults")
      .withIndex("by_materialOptionId", (q) => q.eq("materialOptionId", args.materialOptionId))
      .first();

    if (existing && !steps.length) {
      await ctx.db.delete(existing._id);
    } else if (existing) {
      await ctx.db.patch(existing._id, { steps, updatedAt: Date.now() });
    } else if (steps.length) {
      await ctx.db.insert("processDefaults", { materialOptionId: args.materialOptionId, steps, updatedAt: Date.now() });
    }

    return steps;
  },
});

// ---------------------------------------------------------------------------
// Manufacturing Request form (Slack workflow step "Add to shop queue")
// ---------------------------------------------------------------------------

export const createJobFromRequest = internalMutation({
  args: {
    workflowExecutionId: v.string(),
    requesterSlackUserId: v.string(),
    requesterName: v.string(),
    item: v.string(),
    team: v.string(),
    quantity: v.string(),
    dueDate: v.string(),
    process: v.string(),
    notes: v.string(),
    postChannel: v.string(),
  },
  handler: async (ctx, args) => {
    if (args.workflowExecutionId) {
      const existing = await ctx.db
        .query("shopJobs")
        .withIndex("by_workflowExecutionId", (q) => q.eq("workflowExecutionId", args.workflowExecutionId))
        .first();
      if (existing) return { jobId: existing._id, created: false };
    }

    const title = args.item.trim().slice(0, 120) || "Manufacturing request";
    const quantityMatch = args.quantity.match(/\d+/);
    const quantity = quantityMatch ? Math.min(500, Math.max(1, Number.parseInt(quantityMatch[0], 10))) : 1;
    const team = teamForWorkflow(args.team);
    const season = await ctx.db
      .query("seasons")
      .withIndex("by_teamNumber_and_isActive", (q) => q.eq("teamNumber", team).eq("isActive", true))
      .first();
    const link = await slackLinkForSlackUser(ctx, args.requesterSlackUserId);
    const due = /^\d{4}-\d{2}-\d{2}$/.test(args.dueDate.trim()) ? args.dueDate.trim() : undefined;
    const link_ = args.notes.match(/https?:\/\/\S+/)?.[0] ?? "";
    const now = Date.now();

    const jobId = await ctx.db.insert("shopJobs", {
      team,
      seasonId: season?._id ?? null,
      source: "request",
      partId: null,
      title,
      partNumber: "",
      revision: "",
      quantity,
      material: "",
      subsystem: "",
      onshapeUrl: /^https:\/\/[a-z0-9.-]*onshape\.com\//i.test(link_) ? link_ : "",
      notes: args.notes.trim().slice(0, 1000),
      ...(due ? { dueDate: due } : {}),
      requestedByProfileId: link?.profileId ?? null,
      requesterSlackUserId: args.requesterSlackUserId,
      requesterName: args.requesterName.slice(0, 80),
      workflowExecutionId: args.workflowExecutionId,
      status: "open",
      createdAt: now,
      updatedAt: now,
    });

    const names = parseProcessList(args.process);
    await insertSteps(ctx, jobId, names.length ? names : ["Make"]);
    await ctx.scheduler.runAfter(0, internal.shopQueueSlack.syncJob, { jobId });

    if (args.postChannel) {
      await ctx.scheduler.runAfter(0, internal.shopQueueSlack.postJobCard, { jobId, channel: args.postChannel });
    }

    return { jobId, created: true };
  },
});

// ---------------------------------------------------------------------------
// Data for Slack (job cards, List rows)
// ---------------------------------------------------------------------------

export type JobCardData = {
  jobId: string;
  title: string;
  team: string;
  quantity: number;
  status: Doc<"shopJobs">["status"];
  requesterSlackUserId: string | null;
  requesterName: string;
  dueDate: string | null;
  notes: string;
  onshapeUrl: string;
  material: string;
  subsystem: string;
  slackChannelId: string | null;
  slackMessageTs: string | null;
  listRowId: string | null;
  steps: {
    stepId: string;
    process: string;
    status: StepStatus;
    claimedBySlackUserId: string | null;
    claimedByName: string | null;
  }[];
};

async function slackUserIdForProfile(ctx: Ctx, profileId: Id<"profiles"> | null) {
  if (!profileId) return null;
  const profile = await ctx.db.get(profileId);
  if (!profile) return null;
  const link = await ctx.db
    .query("slackAccountLinks")
    .withIndex("by_user", (q) => q.eq("userId", profile.userId))
    .first();
  return link?.slackUserId ?? null;
}

export const jobCardData = internalQuery({
  args: { jobId: v.id("shopJobs") },
  handler: async (ctx, args): Promise<JobCardData | null> => {
    const job = await ctx.db.get(args.jobId);
    if (!job) return null;
    const steps = await stepsOf(ctx, job._id);

    return {
      jobId: job._id,
      title: job.title,
      team: job.team,
      quantity: job.quantity,
      status: job.status,
      requesterSlackUserId: job.requesterSlackUserId ?? null,
      requesterName: job.requesterName ?? "",
      dueDate: job.dueDate ?? null,
      notes: job.notes,
      onshapeUrl: job.onshapeUrl,
      material: job.material,
      subsystem: job.subsystem,
      slackChannelId: job.slackChannelId ?? null,
      slackMessageTs: job.slackMessageTs ?? null,
      listRowId: job.listRowId ?? null,
      steps: await Promise.all(
        steps.map(async (step) => ({
          stepId: step._id as string,
          process: step.process,
          status: step.status,
          claimedBySlackUserId: await slackUserIdForProfile(ctx, step.claimedByProfileId),
          claimedByName: personName(step.claimedByProfileId ? await ctx.db.get(step.claimedByProfileId) : null),
        })),
      ),
    };
  },
});

export const saveJobCard = internalMutation({
  args: { jobId: v.id("shopJobs"), channel: v.string(), ts: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.jobId, { slackChannelId: args.channel, slackMessageTs: args.ts });
  },
});

export const saveListRow = internalMutation({
  args: { jobId: v.id("shopJobs"), rowId: v.union(v.string(), v.null()) },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.jobId, args.rowId ? { listRowId: args.rowId } : { listRowId: undefined });
  },
});

/** Used by actions that only admins may run (auth carries over from the action). */
export const adminCheck = internalQuery({
  args: {},
  handler: async (ctx) => {
    const profile = await requireActiveProfile(ctx);
    requireRole(profile, ["admin"]);
    return null;
  },
});

/** Whether the Shop Queue Slack List exists (Parts > Admin). */
export const listStatus = query({
  args: {},
  handler: async (ctx) => {
    await requireProfile(ctx);
    const state = await ctx.db.query("slackListState").withIndex("by_name", (q) => q.eq("name", "shopQueue")).first();
    return state ? { listId: state.listId, createdAt: state.createdAt } : null;
  },
});

export const listState = internalQuery({
  args: {},
  handler: async (ctx) => {
    const state = await ctx.db.query("slackListState").withIndex("by_name", (q) => q.eq("name", "shopQueue")).first();
    return {
      state: state ? { listId: state.listId, columns: state.columns, choices: state.choices } : null,
      processes: (await processOptions(ctx)).map((option) => option.label),
    };
  },
});

export const saveListState = internalMutation({
  args: { listId: v.string(), columns: v.record(v.string(), v.string()), choices: v.record(v.string(), v.string()) },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("slackListState").withIndex("by_name", (q) => q.eq("name", "shopQueue")).first();
    if (existing) await ctx.db.delete(existing._id);
    await ctx.db.insert("slackListState", { name: "shopQueue", ...args, createdAt: Date.now() });
  },
});

/** Every open job, for (re)building the Slack List. */
export const openJobIds = internalQuery({
  args: {},
  handler: async (ctx) =>
    (await ctx.db.query("shopJobs").withIndex("by_status", (q) => q.eq("status", "open")).take(1000)).map((job) => job._id),
});

export const clearListRows = internalMutation({
  args: {},
  handler: async (ctx) => {
    const jobs = await ctx.db.query("shopJobs").withIndex("by_status", (q) => q.eq("status", "open")).take(1000);
    for (const job of jobs) {
      if (job.listRowId) await ctx.db.patch(job._id, { listRowId: undefined });
    }
  },
});
