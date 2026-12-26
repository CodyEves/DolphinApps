// CAD checks: a subsystem (or a piece of one) gets looked over before its
// parts are released.
//
//   Self-check  -> the designer ticks the checklist and submits it
//   Check       -> a teammate claims it and checks each item
//   Sign-off    -> a lead or mentor approves it
//
// Leads and mentors can mark items at any point after it's submitted, and
// approve it straight away once every item is checked. Every item keeps who
// checked it and when. Nobody can check their own CAD. The rules are in
// convex/lib/robotDomain.ts (checkAccess, markItem).

import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { action, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { requireActiveProfile, requireProfile, requireSeasonAccess } from "./lib/authz";
import { teamNumberForSeason } from "./lib/programs";
import {
  CHECKLIST_KEYS,
  checkAccess,
  isOpenCheck,
  itemsAfterResubmit,
  itemsAfterSendBack,
  markItem,
  newCheckItems,
  parseOnshapeLink,
  passProblem,
  scanParts,
  submitProblem,
  type CheckAccess,
  type CheckStatus,
  type ItemResult,
  type ScanResult,
} from "./lib/robotDomain";
import { itemResultValidator, scanValidator } from "./lib/robotValidators";
import { onshapeRequest, teamConfig } from "./onshape";
import { nameLookup, requireTeamMember, robotProfileForSlackUser, slackIdFor } from "./robot";

type Ctx = QueryCtx | MutationCtx;
type Check = Doc<"cadChecks">;
type Profile = Doc<"profiles">;

const MAX_ISSUES = 100;
const MAX_ISSUE_TEXT = 500;
/** Each scan is one of the classroom's yearly Onshape API calls. */
export const MAX_SCANS = 3;

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

function accessFor(check: Check, profile: Profile): CheckAccess {
  return checkAccess(
    { status: check.status, designer: check.designerProfileId, checker: check.checkerProfileId },
    { id: profile._id, role: profile.role },
  );
}

async function loadCheck(ctx: MutationCtx, profile: Profile, checkId: Id<"cadChecks"> | null) {
  requireTeamMember(profile);
  const check = checkId ? await ctx.db.get(checkId) : null;
  if (!check) throw new Error("That CAD check no longer exists.");
  await requireSeasonAccess(ctx, profile, check.seasonId);
  return check;
}

async function checkForWeb(ctx: MutationCtx, checkId: Id<"cadChecks">) {
  const profile = await requireActiveProfile(ctx);
  return { profile, check: await loadCheck(ctx, profile, checkId) };
}

async function issuesFor(ctx: Ctx, checkId: Id<"cadChecks">) {
  return await ctx.db
    .query("cadCheckIssues")
    .withIndex("by_checkId", (q) => q.eq("checkId", checkId))
    .take(MAX_ISSUES);
}

async function openMustFix(ctx: Ctx, checkId: Id<"cadChecks">) {
  return (await issuesFor(ctx, checkId)).filter((issue) => issue.mustFix && !issue.fixed).length;
}

async function logEvent(ctx: MutationCtx, checkId: Id<"cadChecks">, profile: Profile, text: string) {
  await ctx.db.insert("cadCheckEvents", { checkId, profileId: profile._id, text, occurredAt: Date.now() });
}

/** Brings the Slack card up to date, and replies in its thread when someone's turn starts. */
async function tellSlack(ctx: MutationCtx, checkId: Id<"cadChecks">, turn?: "submitted" | "changes" | "signOff" | "approved") {
  await ctx.scheduler.runAfter(0, internal.robotSlack.syncCheck, { checkId, turn });
}

function requireReview(check: Check, profile: Profile) {
  const access = accessFor(check, profile);
  if (access.canReview) return access;
  if (access.isDesigner) throw new Error("Someone else has to check your CAD.");
  if (check.status === "waiting") throw new Error("Press I'll check it first.");
  if (check.status === "draft" || check.status === "changes") throw new Error("The designer is still working on this one.");
  if (!isOpenCheck(check.status)) throw new Error("This check is already finished.");
  throw new Error("Someone else is checking this one.");
}

function cleanIssue(text: string) {
  const value = text.trim();
  if (!value) throw new Error("Say what needs fixing.");
  if (value.length > MAX_ISSUE_TEXT) throw new Error(`Keep it under ${MAX_ISSUE_TEXT} characters.`);
  return value;
}

async function insertIssue(ctx: MutationCtx, check: Check, profile: Profile, text: string, mustFix: boolean, itemKey?: string) {
  if ((await issuesFor(ctx, check._id)).length >= MAX_ISSUES) throw new Error("That's a lot of issues. Talk to the designer in person.");
  await ctx.db.insert("cadCheckIssues", {
    checkId: check._id,
    ...(itemKey ? { itemKey } : {}),
    text: cleanIssue(text),
    mustFix,
    fixed: false,
    createdByProfileId: profile._id,
    createdAt: Date.now(),
  });
}

/** Marks one item and keeps its issue in step. Returns the changed check. */
async function markCore(ctx: MutationCtx, profile: Profile, check: Check, key: string, result: ItemResult, note = ""): Promise<Check> {
  if (!check.items.some((item) => item.key === key)) throw new Error("That item isn't on this checklist.");
  const now = Date.now();
  const before = check.items.find((item) => item.key === key)!;

  if (result === "fail") await insertIssue(ctx, check, profile, note, true, key);

  const items = check.items.map((item) => (item.key === key ? markItem(item, result, { by: profile._id, at: now }) : item));
  const after = items.find((item) => item.key === key)!;

  if (before.result === "fail" && after.result !== "fail") {
    for (const issue of await issuesFor(ctx, check._id)) {
      if (issue.itemKey === key && !issue.fixed) {
        await ctx.db.patch(issue._id, { fixed: true, fixedByProfileId: profile._id, fixedAt: now });
      }
    }
  }

  await ctx.db.patch(check._id, { items, updatedAt: now });
  return { ...check, items };
}

/** The check is good: a teammate hands it to a lead or mentor; a lead or mentor approves it. */
async function passCore(ctx: MutationCtx, profile: Profile, check: Check) {
  const access = requireReview(check, profile);
  const problem = passProblem(check.items, await openMustFix(ctx, check._id));
  if (problem) throw new Error(problem);
  const now = Date.now();

  if (access.canApprove) {
    await ctx.db.patch(check._id, { status: "approved", approvedByProfileId: profile._id, approvedAt: now, updatedAt: now });
    await logEvent(ctx, check._id, profile, "Signed it off");
    await tellSlack(ctx, check._id, "approved");
    return;
  }

  await ctx.db.patch(check._id, { status: "signOff", updatedAt: now });
  await logEvent(ctx, check._id, profile, "Finished checking. Ready for sign-off");
  await tellSlack(ctx, check._id, "signOff");
}

async function sendBackCore(ctx: MutationCtx, profile: Profile, check: Check) {
  requireReview(check, profile);
  if (!(await openMustFix(ctx, check._id))) throw new Error("Add at least one thing to fix, so the designer knows what to change.");
  await ctx.db.patch(check._id, { status: "changes", items: itemsAfterSendBack(check.items), updatedAt: Date.now() });
  await logEvent(ctx, check._id, profile, "Sent it back for changes");
  await tellSlack(ctx, check._id, "changes");
}

async function claimCore(ctx: MutationCtx, profile: Profile, check: Check) {
  const access = accessFor(check, profile);
  if (access.isDesigner) throw new Error("Someone else has to check your CAD.");
  if (check.status === "inReview" && check.checkerProfileId === profile._id) return;
  if (!access.canClaim) throw new Error(check.status === "inReview" ? "Someone already took this one." : "This one isn't waiting for a checker.");
  await ctx.db.patch(check._id, { status: "inReview", checkerProfileId: profile._id, updatedAt: Date.now() });
  await logEvent(ctx, check._id, profile, "Started checking");
  await tellSlack(ctx, check._id);
}

// ---------------------------------------------------------------------------
// Reading one check
// ---------------------------------------------------------------------------

export type CheckDetail = {
  id: Id<"cadChecks">;
  seasonId: Id<"seasons">;
  title: string;
  subsystemId: Id<"subsystems">;
  subsystem: string;
  status: CheckStatus;
  round: number;
  onshapeUrl: string;
  notes: string;
  designer: string;
  checker: string | null;
  approvedBy: string | null;
  submittedAt: number | null;
  approvedAt: number | null;
  items: { key: string; selfOk: boolean; result: ItemResult; marks: { name: string; at: number; mine: boolean }[] }[];
  issues: {
    id: Id<"cadCheckIssues">;
    itemKey: string | null;
    text: string;
    mustFix: boolean;
    fixed: boolean;
    by: string;
    createdAt: number;
    fixedBy: string | null;
  }[];
  events: { id: string; name: string; text: string; at: number }[];
  scan: (ScanResult & { at: number }) | null;
  /** Null when the scan can't run on this link or this team has no Onshape key. */
  scansLeft: number | null;
  access: CheckAccess;
};

export const get = query({
  args: { checkId: v.string() },
  handler: async (ctx, args): Promise<CheckDetail | null> => {
    const profile = await requireProfile(ctx);
    const checkId = ctx.db.normalizeId("cadChecks", args.checkId);
    const check = checkId ? await ctx.db.get(checkId) : null;
    if (!check) return null;
    const season = await requireSeasonAccess(ctx, profile, check.seasonId);
    const names = nameLookup(ctx);
    const [subsystem, issues, events] = await Promise.all([
      ctx.db.get(check.subsystemId),
      issuesFor(ctx, check._id),
      ctx.db.query("cadCheckEvents").withIndex("by_checkId", (q) => q.eq("checkId", check._id)).order("desc").take(50),
    ]);
    const active = profile.status === "active" && profile.role !== "guest" && profile.role !== "kiosk";
    const access = accessFor(check, profile);
    const scannable = !!parseOnshapeLink(check.onshapeUrl)?.elementId && !!teamConfig(teamNumberForSeason(season));

    return {
      id: check._id,
      seasonId: check.seasonId,
      title: check.title,
      subsystemId: check.subsystemId,
      subsystem: subsystem?.name ?? "Old subsystem",
      status: check.status,
      round: check.round,
      onshapeUrl: check.onshapeUrl,
      notes: check.notes,
      designer: await names(check.designerProfileId),
      checker: check.checkerProfileId ? await names(check.checkerProfileId) : null,
      approvedBy: check.approvedByProfileId ? await names(check.approvedByProfileId) : null,
      submittedAt: check.submittedAt ?? null,
      approvedAt: check.approvedAt ?? null,
      items: await Promise.all(
        check.items.map(async (item) => ({
          ...item,
          marks: await Promise.all(
            item.marks.map(async (mark) => ({ name: await names(mark.by), at: mark.at, mine: mark.by === profile._id })),
          ),
        })),
      ),
      issues: await Promise.all(
        issues.map(async (issue) => ({
          id: issue._id,
          itemKey: issue.itemKey ?? null,
          text: issue.text,
          mustFix: issue.mustFix,
          fixed: issue.fixed,
          by: await names(issue.createdByProfileId),
          createdAt: issue.createdAt,
          fixedBy: issue.fixedByProfileId ? await names(issue.fixedByProfileId) : null,
        })),
      ),
      events: await Promise.all(
        events.map(async (event) => ({ id: event._id, name: await names(event.profileId), text: event.text, at: event.occurredAt })),
      ),
      scan: check.scan ?? null,
      scansLeft: scannable ? Math.max(0, MAX_SCANS - (check.scanCount ?? 0)) : null,
      access: active
        ? access
        : { ...access, canSelfCheck: false, canSubmit: false, canClaim: false, canReview: false, canApprove: false, canCancel: false },
    };
  },
});

// ---------------------------------------------------------------------------
// The designer's side
// ---------------------------------------------------------------------------

export const create = mutation({
  args: { subsystemId: v.id("subsystems"), title: v.string(), onshapeUrl: v.string(), notes: v.string() },
  handler: async (ctx, args): Promise<Id<"cadChecks">> => {
    const profile = await requireActiveProfile(ctx);
    requireTeamMember(profile);
    const subsystem = await ctx.db.get(args.subsystemId);
    if (!subsystem) throw new Error("Pick a subsystem.");
    await requireSeasonAccess(ctx, profile, subsystem.seasonId);
    const title = args.title.trim();
    if (!title) throw new Error("Give it a name, like “Intake v2”.");
    if (title.length > 100) throw new Error("Keep the name under 100 characters.");
    if (!parseOnshapeLink(args.onshapeUrl)) throw new Error("Paste the link from Onshape's address bar.");
    if (args.notes.length > 2000) throw new Error("Keep the notes under 2,000 characters.");
    const now = Date.now();
    const checkId = await ctx.db.insert("cadChecks", {
      seasonId: subsystem.seasonId,
      subsystemId: subsystem._id,
      title,
      onshapeUrl: args.onshapeUrl.trim(),
      notes: args.notes.trim(),
      status: "draft",
      items: newCheckItems(),
      round: 1,
      designerProfileId: profile._id,
      checkerProfileId: null,
      approvedByProfileId: null,
      createdAt: now,
      updatedAt: now,
    });
    await logEvent(ctx, checkId, profile, "Started the self-check");
    return checkId;
  },
});

export const selfCheck = mutation({
  args: { checkId: v.id("cadChecks"), key: v.string(), ok: v.boolean() },
  handler: async (ctx, args) => {
    const { profile, check } = await checkForWeb(ctx, args.checkId);
    if (!accessFor(check, profile).canSelfCheck) throw new Error("Only the designer can tick the self-check.");
    await ctx.db.patch(check._id, {
      items: check.items.map((item) => (item.key === args.key ? { ...item, selfOk: args.ok } : item)),
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const submit = mutation({
  args: { checkId: v.id("cadChecks") },
  handler: async (ctx, args) => {
    const { profile, check } = await checkForWeb(ctx, args.checkId);
    if (!accessFor(check, profile).canSubmit) throw new Error("This one is already submitted.");
    const problem = submitProblem(check.items, await openMustFix(ctx, check._id));
    if (problem) throw new Error(problem);
    const again = check.status === "changes";
    const now = Date.now();
    await ctx.db.patch(check._id, {
      // The same checker picks it back up, without claiming it again.
      status: again && check.checkerProfileId ? "inReview" : "waiting",
      items: itemsAfterResubmit(check.items),
      round: again ? check.round + 1 : check.round,
      submittedAt: now,
      updatedAt: now,
    });
    await logEvent(ctx, check._id, profile, again ? "Fixed it and sent it back" : "Submitted it for checking");
    await tellSlack(ctx, check._id, "submitted");
    return null;
  },
});

export const cancel = mutation({
  args: { checkId: v.id("cadChecks") },
  handler: async (ctx, args) => {
    const { profile, check } = await checkForWeb(ctx, args.checkId);
    if (!accessFor(check, profile).canCancel) throw new Error("Only the designer, a lead or a mentor can cancel it.");
    await ctx.db.patch(check._id, { status: "canceled", updatedAt: Date.now() });
    await logEvent(ctx, check._id, profile, "Canceled it");
    await tellSlack(ctx, check._id);
    return null;
  },
});

// ---------------------------------------------------------------------------
// The checker's side
// ---------------------------------------------------------------------------

export const claim = mutation({
  args: { checkId: v.id("cadChecks") },
  handler: async (ctx, args) => {
    const { profile, check } = await checkForWeb(ctx, args.checkId);
    await claimCore(ctx, profile, check);
    return null;
  },
});

/** Marks one checklist item with your name. "pending" takes your name off. */
export const mark = mutation({
  args: { checkId: v.id("cadChecks"), key: v.string(), result: itemResultValidator, note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { profile, check } = await checkForWeb(ctx, args.checkId);
    requireReview(check, profile);
    await markCore(ctx, profile, check, args.key, args.result, args.note);
    await tellSlack(ctx, check._id);
    return null;
  },
});

export const addIssue = mutation({
  args: { checkId: v.id("cadChecks"), text: v.string(), mustFix: v.boolean() },
  handler: async (ctx, args) => {
    const { profile, check } = await checkForWeb(ctx, args.checkId);
    requireReview(check, profile);
    await insertIssue(ctx, check, profile, args.text, args.mustFix);
    await ctx.db.patch(check._id, { updatedAt: Date.now() });
    return null;
  },
});

export const setIssueFixed = mutation({
  args: { issueId: v.id("cadCheckIssues"), fixed: v.boolean() },
  handler: async (ctx, args) => {
    const issue = await ctx.db.get(args.issueId);
    if (!issue) throw new Error("That issue no longer exists.");
    const { profile, check } = await checkForWeb(ctx, issue.checkId);
    const access = accessFor(check, profile);
    if (!access.canSelfCheck && !access.canReview) throw new Error("Only the designer or the checker can change that right now.");
    await ctx.db.patch(issue._id, {
      fixed: args.fixed,
      fixedByProfileId: args.fixed ? profile._id : undefined,
      fixedAt: args.fixed ? Date.now() : undefined,
    });
    return null;
  },
});

export const pass = mutation({
  args: { checkId: v.id("cadChecks") },
  handler: async (ctx, args) => {
    const { profile, check } = await checkForWeb(ctx, args.checkId);
    await passCore(ctx, profile, check);
    return null;
  },
});

export const sendBack = mutation({
  args: { checkId: v.id("cadChecks") },
  handler: async (ctx, args) => {
    const { profile, check } = await checkForWeb(ctx, args.checkId);
    await sendBackCore(ctx, profile, check);
    return null;
  },
});

// ---------------------------------------------------------------------------
// Automatic part scan (names, materials, acrylic, duplicates)
// ---------------------------------------------------------------------------

/** Uses up one scan before the call, so two people pressing at once can't overspend. */
export const reserveScan = internalMutation({
  args: { checkId: v.id("cadChecks") },
  handler: async (ctx, args): Promise<{ team: string; url: string }> => {
    const { profile, check } = await checkForWeb(ctx, args.checkId);
    const access = accessFor(check, profile);
    if (!access.canSelfCheck && !access.canReview) throw new Error("Only the designer or the checker can run the scan.");
    if ((check.scanCount ?? 0) >= MAX_SCANS) throw new Error(`Each check gets ${MAX_SCANS} scans, to save our Onshape calls.`);
    const season = await ctx.db.get(check.seasonId);
    if (!season) throw new Error("Season not found.");
    await ctx.db.patch(check._id, { scanCount: (check.scanCount ?? 0) + 1 });
    return { team: teamNumberForSeason(season), url: check.onshapeUrl };
  },
});

export const saveScan = internalMutation({
  args: { checkId: v.id("cadChecks"), scan: scanValidator },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.checkId, { scan: args.scan });
    return null;
  },
});

export const runScan = action({
  args: { checkId: v.id("cadChecks") },
  handler: async (ctx, args): Promise<ScanResult> => {
    const { team, url }: { team: string; url: string } = await ctx.runMutation(internal.cadChecks.reserveScan, { checkId: args.checkId });
    const link = parseOnshapeLink(url);
    const config = teamConfig(team);
    if (!link?.elementId) throw new Error("Link to one Part Studio tab to scan it.");
    if (!config) throw new Error(`Onshape isn't connected for ${team}.`);

    let json: unknown;
    try {
      json = await onshapeRequest(ctx, config, "GET", `/api/parts/d/${link.documentId}/${link.wvm}/${link.wvmId}/e/${link.elementId}`);
    } catch (error) {
      console.error("CAD check scan failed", error);
      throw new Error("Onshape couldn't read that tab. Scans work on Part Studio tabs our classroom can open.", { cause: error });
    }
    const result = scanParts(json);
    await ctx.runMutation(internal.cadChecks.saveScan, { checkId: args.checkId, scan: { ...result, at: Date.now() } });
    return result;
  },
});

// ---------------------------------------------------------------------------
// Slack
// ---------------------------------------------------------------------------

export type CheckCard = {
  id: string;
  team: string;
  title: string;
  subsystem: string;
  status: CheckStatus;
  round: number;
  onshapeUrl: string;
  notes: string;
  /** Slack mention when their account is linked, else their name. */
  designer: string;
  checker: string | null;
  approvedBy: string | null;
  itemCount: number;
  itemsChecked: number;
  /** Who checked how many items. */
  checkedBy: { name: string; count: number }[];
  openIssues: string[];
  slackChannelId: string | null;
  slackMessageTs: string | null;
};

export const cardData = internalQuery({
  args: { checkId: v.id("cadChecks") },
  handler: async (ctx, args): Promise<CheckCard | null> => {
    const check = await ctx.db.get(args.checkId);
    const season = check ? await ctx.db.get(check.seasonId) : null;
    if (!check || !season) return null;
    const names = nameLookup(ctx);
    const mention = async (id: Id<"profiles"> | null) => {
      if (!id) return null;
      const slackId = await slackIdFor(ctx, id);
      return slackId ? `<@${slackId}>` : await names(id);
    };
    const counts = new Map<Id<"profiles">, number>();
    for (const item of check.items) for (const row of item.marks) counts.set(row.by, (counts.get(row.by) ?? 0) + 1);

    return {
      id: check._id,
      team: teamNumberForSeason(season),
      title: check.title,
      subsystem: (await ctx.db.get(check.subsystemId))?.name ?? "",
      status: check.status,
      round: check.round,
      onshapeUrl: check.onshapeUrl,
      notes: check.notes,
      designer: (await mention(check.designerProfileId)) ?? "Someone",
      checker: await mention(check.checkerProfileId),
      approvedBy: await mention(check.approvedByProfileId),
      itemCount: check.items.length,
      itemsChecked: check.items.filter((item) => item.result !== "pending").length,
      checkedBy: await Promise.all([...counts].map(async ([id, count]) => ({ name: await names(id), count }))),
      openIssues: (await issuesFor(ctx, check._id)).filter((issue) => !issue.fixed && issue.mustFix).map((issue) => issue.text),
      slackChannelId: check.slackChannelId ?? null,
      slackMessageTs: check.slackMessageTs ?? null,
    };
  },
});

export const saveCard = internalMutation({
  args: { checkId: v.id("cadChecks"), channel: v.string(), ts: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.checkId, { slackChannelId: args.channel, slackMessageTs: args.ts });
    return null;
  },
});

export const slackClaim = internalMutation({
  args: { slackUserId: v.string(), checkId: v.string() },
  handler: async (ctx, args) => {
    const profile = await robotProfileForSlackUser(ctx, args.slackUserId);
    await claimCore(ctx, profile, await loadCheck(ctx, profile, ctx.db.normalizeId("cadChecks", args.checkId)));
    return null;
  },
});

export type ReviewForm = {
  checkId: string;
  title: string;
  /** Lead or mentor: finishing it approves it. */
  canApprove: boolean;
  items: { key: string; result: ItemResult; mine: boolean; others: string[] }[];
};

/** What the "Mark what I checked" form shows this person. */
export const slackReviewForm = internalQuery({
  args: { slackUserId: v.string(), checkId: v.string() },
  handler: async (ctx, args): Promise<ReviewForm> => {
    const profile = await robotProfileForSlackUser(ctx, args.slackUserId);
    const checkId = ctx.db.normalizeId("cadChecks", args.checkId);
    const check = checkId ? await ctx.db.get(checkId) : null;
    if (!check) throw new Error("That CAD check no longer exists.");
    await requireSeasonAccess(ctx, profile, check.seasonId);
    const access = requireReview(check, profile);
    const names = nameLookup(ctx);

    return {
      checkId: check._id,
      title: check.title,
      canApprove: access.canApprove,
      items: await Promise.all(
        check.items.map(async (item) => ({
          key: item.key,
          result: item.result,
          mine: item.marks.some((row) => row.by === profile._id),
          others: await Promise.all(item.marks.filter((row) => row.by !== profile._id).map((row) => names(row.by))),
        })),
      ),
    };
  },
});

/** Saves the whole Slack form at once: ticks, something to fix, and what happens next. */
export const slackReview = internalMutation({
  args: {
    slackUserId: v.string(),
    checkId: v.string(),
    ticked: v.array(v.string()),
    /** Items this person had ticked before and has now cleared. */
    cleared: v.array(v.string()),
    issueText: v.string(),
    issueItem: v.union(v.string(), v.null()),
    then: v.union(v.literal("save"), v.literal("pass"), v.literal("sendBack")),
  },
  handler: async (ctx, args) => {
    const profile = await robotProfileForSlackUser(ctx, args.slackUserId);
    let check = await loadCheck(ctx, profile, ctx.db.normalizeId("cadChecks", args.checkId));
    requireReview(check, profile);

    for (const key of CHECKLIST_KEYS) {
      if (key === args.issueItem && args.issueText.trim()) continue;
      const item = check.items.find((candidate) => candidate.key === key);
      // Someone failed or skipped it while the form was open: leave that alone.
      if (!item || (item.result !== "pending" && item.result !== "pass")) continue;
      if (args.ticked.includes(key)) check = await markCore(ctx, profile, check, key, "pass");
      else if (args.cleared.includes(key)) check = await markCore(ctx, profile, check, key, "pending");
    }

    if (args.issueText.trim()) {
      if (args.issueItem) check = await markCore(ctx, profile, check, args.issueItem, "fail", args.issueText);
      else await insertIssue(ctx, check, profile, args.issueText, true);
    }

    if (args.then === "pass") await passCore(ctx, profile, check);
    else if (args.then === "sendBack") await sendBackCore(ctx, profile, check);
    else await tellSlack(ctx, check._id);
    return null;
  },
});
