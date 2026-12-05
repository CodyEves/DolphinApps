// Onshape release management -> Dolphin Apps Parts -> Slack #releases.
//
// Flow:
//   1. Onshape calls POST /onshape/webhook?token=... on every release workflow
//      transition (onshape.workflow.transition). Webhooks cost no API calls.
//   2. We log it, skip duplicates and non-final steps, and for a release
//      fetch the package once (1 API call) with our API key.
//   3. applyRelease creates/updates Dolphin parts using Onshape's part
//      numbers. A part's season + subsystem comes from its Onshape tab; the
//      first release from a new tab asks for a subsystem (Slack or app).
//   4. onshapeSlack posts/refreshes the #releases card (Claim / Done / Set process).
//
// The webhook body is never trusted for part data: everything shown or saved
// comes from our authenticated GET of the release package.

import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { httpAction, internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { requireActiveProfile, requireProfile } from "./lib/authz";
import { canAccessPartsTeam, requirePartsTeamAccess, teamNumberForSeason } from "./lib/programs";
import {
  DEFAULT_ANNUAL_CALL_BUDGET,
  FAB_DONE_STATUSES,
  PRE_RELEASE_STATUSES,
  constantTimeEqual,
  isOnshapeId,
  onshapeAuthHeader,
  onshapeBaseUrl,
  onshapeTabUrl,
  parseReleasePackage,
  readTransition,
  transitionDecision,
  verifyOnshapeSignature,
  type ParsedReleaseItem,
  type ProcessModalContext,
  type ReleaseCardData,
  type ReleaseCardPart,
} from "./lib/onshapeDomain";
import { sha256Hex } from "./lib/slack";
import { slackLinkForSlackUser } from "./lib/slackIdentity";
import { scheduleReleaseCardRefresh } from "./lib/onshapeRefresh";

// ---------------------------------------------------------------------------
// Webhook endpoint
// ---------------------------------------------------------------------------

const ok = () => new Response(null, { status: 200 });

/** ONSHAPE_COMPANY_ID: one or more classroom ids, comma separated (5199 and 9271 are separate classrooms). */
export function allowedCompanyIds() {
  return (process.env.ONSHAPE_COMPANY_ID ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(isOnshapeId);
}

function companyAllowed(companyId: string) {
  const allowed = allowedCompanyIds();
  return !companyId || allowed.length === 0 || allowed.includes(companyId);
}

/**
 * The secret in the webhook URL. Uses ONSHAPE_WEBHOOK_TOKEN when set;
 * otherwise it's derived from ONSHAPE_SECRET_KEY (one-way), so setup only
 * needs the two API keys. Rotating the API key means re-registering the webhook.
 */
export async function webhookToken() {
  const explicit = process.env.ONSHAPE_WEBHOOK_TOKEN ?? "";

  if (explicit) {
    return explicit.length >= 16 ? explicit : "";
  }

  const secretKey = process.env.ONSHAPE_SECRET_KEY ?? "";
  return secretKey ? (await sha256Hex(`dolphin-apps-onshape-webhook:${secretKey}`)).slice(0, 40) : "";
}

/** POST /onshape/webhook?token=<ONSHAPE_WEBHOOK_TOKEN> */
export const onshapeWebhook = httpAction(async (ctx, request) => {
  const expectedToken = await webhookToken();
  const token = new URL(request.url).searchParams.get("token") ?? "";

  // Fail closed: without a token configured nobody can post releases.
  if (expectedToken.length < 16 || !constantTimeEqual(token, expectedToken)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const rawBody = await request.text();

  if (rawBody.length > 100_000) {
    return new Response("Too large", { status: 413 });
  }

  // Optional second check when a signing key is set in Onshape (Classroom
  // settings > Webhooks > Webhook signatures).
  const signingKey = process.env.ONSHAPE_WEBHOOK_SIGNING_KEY;

  if (signingKey) {
    const valid = await verifyOnshapeSignature(
      signingKey,
      request.headers.get("x-onshape-webhook-timestamp"),
      rawBody,
      [
        request.headers.get("x-onshape-webhook-signature-primary"),
        request.headers.get("x-onshape-webhook-signature-secondary"),
      ],
    );

    if (!valid) {
      return new Response("Bad signature", { status: 401 });
    }
  }

  let body: unknown;

  try {
    body = JSON.parse(rawBody);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  const transition = readTransition(body);

  // webhook.register must get a 200 or Onshape cancels the registration.
  if (transition.event !== "onshape.workflow.transition") {
    return ok();
  }

  const result = await ctx.runMutation(internal.onshape.recordTransition, transition);

  if (result.fetch) {
    await ctx.scheduler.runAfter(0, internal.onshape.fetchRelease, { rpid: transition.objectId });
  }

  return ok();
});

export const recordTransition = internalMutation({
  args: {
    event: v.string(),
    objectId: v.string(),
    objectType: v.string(),
    transitionName: v.string(),
    companyId: v.string(),
    messageId: v.string(),
  },
  handler: async (ctx, args) => {
    let decision: string = transitionDecision(args.transitionName, args.objectType);

    if (!isOnshapeId(args.objectId)) {
      decision = "skip:bad-id";
    } else if (!companyAllowed(args.companyId)) {
      decision = "skip:other-company";
    }

    const key = `${args.objectId}:${args.transitionName.toLowerCase()}`;
    const duplicate = await ctx.db
      .query("onshapeWebhookEvents")
      .withIndex("by_key", (q) => q.eq("key", key))
      .first();

    if (duplicate) {
      return { fetch: false };
    }

    // A package we already processed as released doesn't need another call.
    if (decision === "fetch") {
      const existing = await ctx.db
        .query("onshapeReleases")
        .withIndex("by_rpid", (q) => q.eq("rpid", args.objectId))
        .first();

      if (existing && (existing.state === "released" || existing.state === "obsoleted")) {
        decision = "skip:already-released";
      }
    }

    await ctx.db.insert("onshapeWebhookEvents", {
      key,
      event: args.event,
      objectId: args.objectId,
      objectType: args.objectType,
      transitionName: args.transitionName,
      decision,
      receivedAt: Date.now(),
    });

    return { fetch: decision === "fetch" };
  },
});

// ---------------------------------------------------------------------------
// Onshape API (budgeted)
// ---------------------------------------------------------------------------

export const reserveApiCall = internalMutation({
  args: {},
  handler: async (ctx) => {
    const year = new Date().getUTCFullYear();
    const budget = Number(process.env.ONSHAPE_ANNUAL_CALL_BUDGET) || DEFAULT_ANNUAL_CALL_BUDGET;
    const usage = await ctx.db
      .query("onshapeApiUsage")
      .withIndex("by_year", (q) => q.eq("year", year))
      .first();
    const calls = usage?.calls ?? 0;

    if (calls >= budget) {
      return { allowed: false, calls, budget };
    }

    if (usage) {
      await ctx.db.patch(usage._id, { calls: calls + 1, updatedAt: Date.now() });
    } else {
      await ctx.db.insert("onshapeApiUsage", { year, calls: 1, updatedAt: Date.now() });
    }

    return { allowed: true, calls: calls + 1, budget };
  },
});

type ApiCallCtx = {
  runMutation: (ref: typeof internal.onshape.reserveApiCall, args: Record<string, never>) => Promise<{
    allowed: boolean;
    calls: number;
    budget: number;
  }>;
};

async function onshapeRequest(ctx: ApiCallCtx, method: "GET" | "POST" | "DELETE", path: string, body?: unknown) {
  const accessKey = process.env.ONSHAPE_ACCESS_KEY;
  const secretKey = process.env.ONSHAPE_SECRET_KEY;

  if (!accessKey || !secretKey) {
    throw new Error("ONSHAPE_ACCESS_KEY / ONSHAPE_SECRET_KEY are not configured.");
  }

  const reservation = await ctx.runMutation(internal.onshape.reserveApiCall, {});

  if (!reservation.allowed) {
    throw new Error(
      `Onshape API budget reached (${reservation.calls}/${reservation.budget} calls this year). Raise ONSHAPE_ANNUAL_CALL_BUDGET only if Onshape's limit allows it.`,
    );
  }

  const response = await fetch(`${onshapeBaseUrl(process.env.ONSHAPE_BASE_URL)}${path}`, {
    method,
    headers: {
      Authorization: onshapeAuthHeader(accessKey, secretKey),
      Accept: "application/json;charset=UTF-8; qs=0.09",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();

  if (!response.ok) {
    throw new Error(`Onshape ${method} ${path.split("?")[0]} failed: HTTP ${response.status} ${text.slice(0, 300)}`);
  }

  return text ? (JSON.parse(text) as unknown) : null;
}

export const fetchRelease = internalAction({
  args: { rpid: v.string() },
  handler: async (ctx, args) => {
    if (!isOnshapeId(args.rpid)) {
      return null;
    }

    const json = await onshapeRequest(ctx, "GET", `/api/releasepackages/${args.rpid}?detailed=true`);
    const parsed = parseReleasePackage(json);

    if (parsed.rpid !== args.rpid) {
      console.error("Onshape release package id mismatch", args.rpid, parsed.rpid);
      return null;
    }

    if (!companyAllowed(parsed.companyId)) {
      console.error("Release package belongs to another Onshape company", parsed.companyId);
      return null;
    }

    if (parsed.state !== "released" && parsed.state !== "obsoleted") {
      console.log(`Release ${args.rpid} is ${parsed.stateLabel}; nothing to do.`);
      return null;
    }

    await ctx.runMutation(internal.onshape.applyRelease, {
      rpid: parsed.rpid,
      name: parsed.name,
      state: parsed.state,
      isObsoletion: parsed.isObsoletion,
      items: parsed.items,
    });

    return null;
  },
});

// ---------------------------------------------------------------------------
// Turning a release into Dolphin parts
// ---------------------------------------------------------------------------

const releaseItemValidator = v.object({
  kind: v.union(v.literal("part"), v.literal("assembly"), v.literal("drawing")),
  documentId: v.string(),
  elementId: v.string(),
  partId: v.string(),
  versionId: v.string(),
  workspaceId: v.string(),
  partNumber: v.string(),
  revision: v.string(),
  name: v.string(),
  material: v.string(),
});

async function findTab(ctx: QueryCtx | MutationCtx, documentId: string, elementId: string) {
  return await ctx.db
    .query("onshapeTabs")
    .withIndex("by_tab", (q) => q.eq("documentId", documentId).eq("elementId", elementId))
    .first();
}

async function activeSeasons(ctx: QueryCtx | MutationCtx) {
  return await ctx.db
    .query("seasons")
    .withIndex("by_isActive", (q) => q.eq("isActive", true))
    .take(10);
}

/**
 * Works out the season + subsystem for an item without asking anyone:
 *   1. the tab already has a subsystem,
 *   2. an existing part has the same Onshape identity,
 *   3. exactly one active season already has a part with this part number.
 * Learned answers (2, 3) are saved on the tab for next time.
 */
async function placeForItem(ctx: MutationCtx, item: ParsedReleaseItem) {
  const tab = await findTab(ctx, item.documentId, item.elementId);

  if (tab) {
    return { seasonId: tab.seasonId, subsystemId: tab.subsystemId };
  }

  let match: Doc<"parts"> | null = null;

  if (item.partId) {
    match = await ctx.db
      .query("parts")
      .withIndex("by_onshape_part", (q) =>
        q.eq("onshapeDocumentId", item.documentId).eq("onshapeElementId", item.elementId).eq("onshapePartId", item.partId),
      )
      .first();
  }

  if (!match && item.partNumber) {
    const matches: Doc<"parts">[] = [];

    for (const season of await activeSeasons(ctx)) {
      const found = await ctx.db
        .query("parts")
        .withIndex("by_seasonId_and_partNumber", (q) => q.eq("seasonId", season._id).eq("partNumber", item.partNumber))
        .first();
      if (found) matches.push(found);
    }

    match = matches.length === 1 ? matches[0] : null;
  }

  if (!match) {
    return null;
  }

  await ctx.db.insert("onshapeTabs", {
    documentId: item.documentId,
    elementId: item.elementId,
    seasonId: match.seasonId,
    subsystemId: match.subsystemId,
    setByProfileId: null,
    updatedAt: Date.now(),
  });

  return { seasonId: match.seasonId, subsystemId: match.subsystemId };
}

async function materialOptionFor(ctx: MutationCtx, material: string) {
  if (!material) return null;
  const options = await ctx.db
    .query("catalogOptions")
    .withIndex("by_kind", (q) => q.eq("kind", "material"))
    .take(200);
  const wanted = material.toLowerCase().trim();
  return options.find((option) => option.isEnabled && option.label.toLowerCase().trim() === wanted)?._id ?? null;
}

async function insertPartEvent(
  ctx: MutationCtx,
  partId: Id<"parts">,
  eventType: Doc<"partEvents">["eventType"],
  profileId: Id<"profiles"> | null,
  fromStatus: Doc<"parts">["status"] | null,
  toStatus: Doc<"parts">["status"] | null,
  note: string,
) {
  await ctx.db.insert("partEvents", {
    partId,
    eventType,
    profileId,
    occurredAt: Date.now(),
    fromStatus,
    toStatus,
    note,
  });
}

/** Creates or updates the Dolphin part for one released item. Returns its id. */
async function upsertReleasedPart(
  ctx: MutationCtx,
  item: ParsedReleaseItem,
  place: { seasonId: Id<"seasons">; subsystemId: Id<"subsystems"> },
  isObsoletion: boolean,
) {
  const base = onshapeBaseUrl(process.env.ONSHAPE_BASE_URL);
  const url = onshapeTabUrl(base, item);
  const now = Date.now();
  const identity = {
    onshapeDocumentId: item.documentId,
    onshapeElementId: item.elementId,
    onshapePartId: item.partId,
  };

  let existing: Doc<"parts"> | null = null;

  if (item.partNumber) {
    existing = await ctx.db
      .query("parts")
      .withIndex("by_seasonId_and_partNumber", (q) => q.eq("seasonId", place.seasonId).eq("partNumber", item.partNumber))
      .first();
  }

  if (!existing && item.partId) {
    const byIdentity = await ctx.db
      .query("parts")
      .withIndex("by_onshape_part", (q) =>
        q.eq("onshapeDocumentId", item.documentId).eq("onshapeElementId", item.elementId).eq("onshapePartId", item.partId),
      )
      .first();
    existing = byIdentity && byIdentity.seasonId === place.seasonId ? byIdentity : null;
  }

  const label = `${item.partNumber || item.name}${item.revision ? ` Rev ${item.revision}` : ""}`;

  if (isObsoletion) {
    if (existing && existing.status !== "deprecated") {
      await ctx.db.patch(existing._id, { status: "deprecated", deprecatedAt: now, claimedByProfileId: null });
      await insertPartEvent(ctx, existing._id, "deprecated", null, existing.status, "deprecated", `${label} obsoleted in Onshape.`);
    }
    return existing?._id ?? null;
  }

  if (!existing) {
    const partId = await ctx.db.insert("parts", {
      seasonId: place.seasonId,
      subsystemId: place.subsystemId,
      partNumber: item.partNumber || null,
      sequenceNumber: null,
      name: item.name,
      kind: item.kind === "assembly" ? "assembly" : "part",
      status: "readyForFab",
      quantity: 1,
      priority: "normal",
      materialOptionId: await materialOptionFor(ctx, item.material),
      toolOptionId: null,
      bitSizeOptionId: null,
      sizeProfile: "",
      storageLocationOptionId: null,
      onshapeDocumentUrl: `${base}/documents/${item.documentId}`,
      onshapePartStudioUrl: url,
      onshapeDrawingUrl: "",
      notes: "",
      designedByProfileId: null,
      manufacturedByProfileId: null,
      supersedesPartId: null,
      designedAt: now,
      manufacturedAt: null,
      installedAt: null,
      deprecatedAt: null,
      ...identity,
      onshapeRevision: item.revision,
      onshapeReleasedAt: now,
      claimedByProfileId: null,
    });
    await insertPartEvent(ctx, partId, "released", null, null, "readyForFab", `${label} released in Onshape.`);
    return partId;
  }

  const newRevision = item.revision !== (existing.onshapeRevision ?? "");
  const needsFab =
    PRE_RELEASE_STATUSES.has(existing.status) ||
    existing.status === "deprecated" ||
    (newRevision && FAB_DONE_STATUSES.has(existing.status)) ||
    (newRevision && existing.status === "inManufacturing");
  const nextStatus = needsFab ? "readyForFab" : existing.status;

  await ctx.db.patch(existing._id, {
    name: item.name || existing.name,
    partNumber: existing.partNumber ?? (item.partNumber || null),
    onshapeDocumentUrl: existing.onshapeDocumentUrl || `${base}/documents/${item.documentId}`,
    onshapePartStudioUrl: url,
    materialOptionId: existing.materialOptionId ?? (await materialOptionFor(ctx, item.material)),
    ...identity,
    onshapeRevision: item.revision,
    onshapeReleasedAt: now,
    status: nextStatus,
    ...(needsFab ? { claimedByProfileId: null, deprecatedAt: null } : {}),
  });

  if (newRevision || needsFab) {
    const remake = FAB_DONE_STATUSES.has(existing.status) || existing.status === "inManufacturing";
    await insertPartEvent(
      ctx,
      existing._id,
      "released",
      null,
      existing.status,
      nextStatus,
      remake ? `${label} released in Onshape. Needs a remake or rework.` : `${label} released in Onshape.`,
    );
  }

  return existing._id;
}

export const applyRelease = internalMutation({
  args: {
    rpid: v.string(),
    name: v.string(),
    state: v.union(v.literal("released"), v.literal("obsoleted")),
    isObsoletion: v.boolean(),
    items: v.array(releaseItemValidator),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("onshapeReleases")
      .withIndex("by_rpid", (q) => q.eq("rpid", args.rpid))
      .first();

    if (existing && (existing.state === "released" || existing.state === "obsoleted")) {
      return existing._id;
    }

    const releaseId =
      existing?._id ??
      (await ctx.db.insert("onshapeReleases", {
        rpid: args.rpid,
        name: args.name,
        state: args.state,
        isObsoletion: args.isObsoletion,
        releasedAt: Date.now(),
        itemCount: args.items.length,
      }));

    if (existing) {
      await ctx.db.patch(existing._id, { state: args.state, name: args.name, itemCount: args.items.length });
    }

    const linkedPartIds: Id<"parts">[] = [];

    for (const item of args.items.slice(0, 200)) {
      if (item.kind === "drawing") {
        await ctx.db.insert("onshapeReleaseItems", { releaseId, ...item, status: "skipped", partDbId: null, note: "Drawing" });
        continue;
      }

      if (!item.partNumber && !args.isObsoletion) {
        await ctx.db.insert("onshapeReleaseItems", {
          releaseId,
          ...item,
          status: "skipped",
          partDbId: null,
          note: "No part number in Onshape",
        });
        continue;
      }

      const place = await placeForItem(ctx, item);

      if (!place) {
        await ctx.db.insert("onshapeReleaseItems", { releaseId, ...item, status: "needsSubsystem", partDbId: null, note: "" });
        continue;
      }

      const partDbId = await upsertReleasedPart(ctx, item, place, args.isObsoletion);
      if (partDbId) linkedPartIds.push(partDbId);
      await ctx.db.insert("onshapeReleaseItems", {
        releaseId,
        ...item,
        status: partDbId ? "linked" : "skipped",
        partDbId,
        note: partDbId ? "" : "No matching part to obsolete",
      });
    }

    // A drawing released alongside exactly one part belongs to that part.
    const drawing = args.items.find((item) => item.kind === "drawing");
    if (drawing && linkedPartIds.length === 1) {
      await ctx.db.patch(linkedPartIds[0], {
        onshapeDrawingUrl: onshapeTabUrl(onshapeBaseUrl(process.env.ONSHAPE_BASE_URL), drawing),
      });
    }

    await ctx.scheduler.runAfter(0, internal.onshapeSlack.postReleaseCard, { releaseId });
    return releaseId;
  },
});

// ---------------------------------------------------------------------------
// Picking a subsystem for a new Onshape tab
// ---------------------------------------------------------------------------

/** Shared by the app and Slack. Links every waiting item from that tab. */
async function assignTabCore(
  ctx: MutationCtx,
  profile: Doc<"profiles">,
  documentId: string,
  elementId: string,
  subsystemId: Id<"subsystems">,
) {
  if (!isOnshapeId(documentId) || !isOnshapeId(elementId)) {
    throw new Error("That Onshape tab isn't valid.");
  }

  const subsystem = await ctx.db.get(subsystemId);
  const season = subsystem ? await ctx.db.get(subsystem.seasonId) : null;

  if (!subsystem || !season || !subsystem.isEnabled || !season.isActive) {
    throw new Error("Pick an enabled subsystem in an active season.");
  }

  requirePartsTeamAccess(profile, teamNumberForSeason(season));

  const tab = await findTab(ctx, documentId, elementId);

  if (tab) {
    await ctx.db.patch(tab._id, {
      seasonId: season._id,
      subsystemId,
      setByProfileId: profile._id,
      updatedAt: Date.now(),
    });
  } else {
    await ctx.db.insert("onshapeTabs", {
      documentId,
      elementId,
      seasonId: season._id,
      subsystemId,
      setByProfileId: profile._id,
      updatedAt: Date.now(),
    });
  }

  const waiting = await ctx.db
    .query("onshapeReleaseItems")
    .withIndex("by_tab_and_status", (q) =>
      q.eq("documentId", documentId).eq("elementId", elementId).eq("status", "needsSubsystem"),
    )
    .take(200);
  const releaseIds = new Set<Id<"onshapeReleases">>();

  for (const row of waiting) {
    const release = await ctx.db.get(row.releaseId);
    const partDbId = await upsertReleasedPart(
      ctx,
      row,
      { seasonId: season._id, subsystemId },
      release?.isObsoletion ?? false,
    );
    await ctx.db.patch(row._id, { status: partDbId ? "linked" : "skipped", partDbId });
    releaseIds.add(row.releaseId);
  }

  for (const releaseId of releaseIds) {
    await ctx.scheduler.runAfter(0, internal.onshapeSlack.refreshReleaseCard, { releaseId });
  }

  return { linked: waiting.length };
}

export const assignTab = mutation({
  args: { documentId: v.string(), elementId: v.string(), subsystemId: v.id("subsystems") },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireTeamMember(profile);
    return await assignTabCore(ctx, profile, args.documentId, args.elementId, args.subsystemId);
  },
});

/** Onshape tabs waiting for a subsystem, plus the subsystems this user can pick. */
export const pendingTabs = query({
  args: {},
  handler: async (ctx) => {
    const profile = await requireProfile(ctx);
    const waiting = await ctx.db
      .query("onshapeReleaseItems")
      .withIndex("by_status", (q) => q.eq("status", "needsSubsystem"))
      .take(300);
    const tabs = new Map<string, { documentId: string; elementId: string; names: string[]; count: number; url: string }>();
    const base = onshapeBaseUrl(process.env.ONSHAPE_BASE_URL);

    for (const row of waiting) {
      const key = `${row.documentId}:${row.elementId}`;
      const tab = tabs.get(key) ?? {
        documentId: row.documentId,
        elementId: row.elementId,
        names: [],
        count: 0,
        url: onshapeTabUrl(base, row),
      };
      tab.count += 1;
      if (tab.names.length < 4) tab.names.push(`${row.partNumber} ${row.name}`.trim());
      tabs.set(key, tab);
    }

    return { tabs: [...tabs.values()], subsystems: await subsystemChoices(ctx, profile) };
  },
});

export async function subsystemChoices(ctx: QueryCtx | MutationCtx, profile: Doc<"profiles"> | null) {
  const choices: { subsystemId: Id<"subsystems">; label: string }[] = [];

  for (const season of await activeSeasons(ctx)) {
    const team = teamNumberForSeason(season);
    if (profile && !canAccessPartsTeam(profile, team)) continue;

    const subsystems = await ctx.db
      .query("subsystems")
      .withIndex("by_seasonId_and_sortOrder", (q) => q.eq("seasonId", season._id))
      .take(60);

    for (const subsystem of subsystems) {
      if (subsystem.isEnabled) {
        choices.push({ subsystemId: subsystem._id, label: `${team} · ${subsystem.letter} – ${subsystem.name}` });
      }
    }
  }

  return choices.slice(0, 100);
}

// ---------------------------------------------------------------------------
// Slack: claim / done / set process / pick subsystem
// ---------------------------------------------------------------------------

function requireTeamMember(profile: Doc<"profiles">) {
  if (profile.status !== "active" || profile.role === "kiosk" || profile.role === "guest") {
    throw new Error("Only active team members can do that.");
  }
}

async function profileForSlack(ctx: MutationCtx | QueryCtx, slackUserId: string) {
  const link = await slackLinkForSlackUser(ctx, slackUserId);
  const profile = link ? await ctx.db.get(link.profileId) : null;

  if (!profile) {
    throw new Error("SLACK_LINK_REQUIRED");
  }

  requireTeamMember(profile);
  return profile;
}

async function partForProfile(ctx: MutationCtx, profile: Doc<"profiles">, rawPartId: string) {
  const partId = ctx.db.normalizeId("parts", rawPartId);
  const part = partId ? await ctx.db.get(partId) : null;

  if (!part) {
    throw new Error("That part no longer exists.");
  }

  const season = await ctx.db.get(part.seasonId);

  if (!season) {
    throw new Error("Season not found.");
  }

  requirePartsTeamAccess(profile, teamNumberForSeason(season));
  return part;
}

export const slackClaim = internalMutation({
  args: { slackUserId: v.string(), partId: v.string() },
  handler: async (ctx, args) => {
    const profile = await profileForSlack(ctx, args.slackUserId);
    const part = await partForProfile(ctx, profile, args.partId);

    if (part.status === "inManufacturing") {
      return { message: "Someone already started that part." };
    }

    if (part.status !== "readyForFab") {
      return { message: "That part isn't ready to make." };
    }

    await ctx.db.patch(part._id, { status: "inManufacturing", claimedByProfileId: profile._id });
    await insertPartEvent(ctx, part._id, "statusChanged", profile._id, part.status, "inManufacturing", "Claimed from Slack.");
    await scheduleReleaseCardRefresh(ctx, part._id);
    return { message: null };
  },
});

export const slackDone = internalMutation({
  args: { slackUserId: v.string(), partId: v.string() },
  handler: async (ctx, args) => {
    const profile = await profileForSlack(ctx, args.slackUserId);
    const part = await partForProfile(ctx, profile, args.partId);

    if (part.status === "manufactured") {
      return { message: "That part is already marked made." };
    }

    if (part.status !== "inManufacturing" && part.status !== "readyForFab") {
      return { message: "That part isn't in the shop queue." };
    }

    const now = Date.now();
    await ctx.db.patch(part._id, {
      status: "manufactured",
      manufacturedAt: now,
      manufacturedByProfileId: profile._id,
      claimedByProfileId: part.claimedByProfileId ?? profile._id,
    });
    await insertPartEvent(ctx, part._id, "manufactured", profile._id, part.status, "manufactured", "Marked made from Slack.");
    await scheduleReleaseCardRefresh(ctx, part._id);
    return { message: null };
  },
});

export const processModalContext = internalQuery({
  args: { partId: v.string() },
  handler: async (ctx, args): Promise<ProcessModalContext | null> => {
    const partId = ctx.db.normalizeId("parts", args.partId);
    const part = partId ? await ctx.db.get(partId) : null;

    if (!part) {
      return null;
    }

    const options = async (kind: "tool" | "material") =>
      (await ctx.db.query("catalogOptions").withIndex("by_kind_sort_order", (q) => q.eq("kind", kind)).take(100))
        .filter((option) => option.isEnabled)
        .map((option) => ({ id: option._id as string, label: option.label }));

    return {
      partId: part._id as string,
      title: `${part.partNumber ?? ""} ${part.name}`.trim(),
      quantity: part.quantity,
      toolOptionId: part.toolOptionId as string | null,
      materialOptionId: part.materialOptionId as string | null,
      tools: await options("tool"),
      materials: await options("material"),
    };
  },
});

export const slackSetProcess = internalMutation({
  args: {
    slackUserId: v.string(),
    partId: v.string(),
    toolOptionId: v.union(v.string(), v.null()),
    materialOptionId: v.union(v.string(), v.null()),
    quantity: v.number(),
  },
  handler: async (ctx, args) => {
    const profile = await profileForSlack(ctx, args.slackUserId);
    const part = await partForProfile(ctx, profile, args.partId);

    if (!Number.isInteger(args.quantity) || args.quantity < 1 || args.quantity > 500) {
      throw new Error("Quantity must be a whole number from 1 to 500.");
    }

    const option = async (raw: string | null, kind: "tool" | "material") => {
      if (!raw) return null;
      const id = ctx.db.normalizeId("catalogOptions", raw);
      const found = id ? await ctx.db.get(id) : null;
      if (!found || found.kind !== kind || !found.isEnabled) {
        throw new Error(`Pick an enabled ${kind}.`);
      }
      return found._id;
    };

    await ctx.db.patch(part._id, {
      toolOptionId: await option(args.toolOptionId, "tool"),
      materialOptionId: await option(args.materialOptionId, "material"),
      quantity: args.quantity,
    });
    await insertPartEvent(ctx, part._id, "note", profile._id, null, null, "Process set from Slack.");
    await scheduleReleaseCardRefresh(ctx, part._id);
    return null;
  },
});

export const slackAssignTab = internalMutation({
  args: { slackUserId: v.string(), documentId: v.string(), elementId: v.string(), subsystemId: v.string() },
  handler: async (ctx, args) => {
    const profile = await profileForSlack(ctx, args.slackUserId);
    const subsystemId = ctx.db.normalizeId("subsystems", args.subsystemId);

    if (!subsystemId) {
      throw new Error("Pick a subsystem.");
    }

    return await assignTabCore(ctx, profile, args.documentId, args.elementId, subsystemId);
  },
});

// ---------------------------------------------------------------------------
// Card data for onshapeSlack
// ---------------------------------------------------------------------------

export const releaseCardData = internalQuery({
  args: { releaseId: v.id("onshapeReleases") },
  handler: async (ctx, args): Promise<ReleaseCardData | null> => {
    const release = await ctx.db.get(args.releaseId);

    if (!release) {
      return null;
    }

    const rows = await ctx.db
      .query("onshapeReleaseItems")
      .withIndex("by_releaseId", (q) => q.eq("releaseId", args.releaseId))
      .take(200);
    const base = onshapeBaseUrl(process.env.ONSHAPE_BASE_URL);
    const label = async (id: Id<"catalogOptions"> | null) => (id ? ((await ctx.db.get(id))?.label ?? null) : null);
    const personName = async (id: Id<"profiles"> | null | undefined) => {
      const person = id ? await ctx.db.get(id) : null;
      if (!person) return null;
      return person.displayName || [person.firstName, person.lastName].filter(Boolean).join(" ") || "a teammate";
    };

    const parts: ReleaseCardPart[] = [];
    const tabs = new Map<string, { documentId: string; elementId: string; names: string[]; url: string }>();
    let skipped = 0;

    for (const row of rows) {
      if (row.status === "needsSubsystem") {
        const key = `${row.documentId}:${row.elementId}`;
        const tab = tabs.get(key) ?? { documentId: row.documentId, elementId: row.elementId, names: [], url: onshapeTabUrl(base, row) };
        tab.names.push(`${row.partNumber} ${row.name}`.trim());
        tabs.set(key, tab);
        continue;
      }

      if (row.status !== "linked" || !row.partDbId) {
        if (row.kind !== "drawing") skipped += 1;
        continue;
      }

      const part = await ctx.db.get(row.partDbId);
      if (!part) continue;
      const subsystem = await ctx.db.get(part.subsystemId);

      parts.push({
        partId: part._id as string,
        partNumber: part.partNumber ?? row.partNumber,
        revision: row.revision,
        name: part.name,
        kind: part.kind,
        status: part.status,
        quantity: part.quantity,
        subsystem: subsystem ? `${subsystem.letter} – ${subsystem.name}` : "",
        tool: await label(part.toolOptionId),
        material: await label(part.materialOptionId),
        claimedBy: await personName(part.claimedByProfileId),
        madeBy: await personName(part.manufacturedByProfileId),
        onshapeUrl: onshapeTabUrl(base, row),
      });
    }

    return {
      release: {
        _id: release._id,
        name: release.name,
        isObsoletion: release.isObsoletion,
        slackChannelId: release.slackChannelId,
        slackMessageTs: release.slackMessageTs,
      },
      parts,
      tabs: [...tabs.values()],
      skipped,
      subsystemChoices: tabs.size
        ? (await subsystemChoices(ctx, null)).map((choice) => ({ subsystemId: choice.subsystemId as string, label: choice.label }))
        : [],
    };
  },
});

export const saveCardMessage = internalMutation({
  args: { releaseId: v.id("onshapeReleases"), channel: v.string(), ts: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.releaseId, { slackChannelId: args.channel, slackMessageTs: args.ts });
  },
});

// ---------------------------------------------------------------------------
// Setup helpers (run from the CLI: bunx convex run --prod onshape:<name>)
// ---------------------------------------------------------------------------

/**
 * Registers the release webhook for each classroom in ONSHAPE_COMPANY_ID
 * (comma separated), or lists your Onshape companies when none is set.
 * Costs one API call per classroom (one to list).
 * bunx convex run --prod onshape:registerWebhook '{}'
 */
export const registerWebhook = internalAction({
  args: { companyId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const token = await webhookToken();
    const siteUrl = process.env.CONVEX_SITE_URL;

    if (token.length < 16 || !siteUrl) {
      throw new Error("Set ONSHAPE_ACCESS_KEY and ONSHAPE_SECRET_KEY first. CONVEX_SITE_URL must exist.");
    }

    const companyIds = args.companyId ? [args.companyId] : allowedCompanyIds();

    if (companyIds.length === 0) {
      const json = (await onshapeRequest(ctx, "GET", "/api/companies?activeOnly=true")) as
        | { items?: { id?: string; name?: string }[] }
        | { id?: string; name?: string }[];
      const companies = (Array.isArray(json) ? json : (json?.items ?? [])).map((company) => ({
        id: company.id ?? "",
        name: company.name ?? "",
      }));

      return {
        registered: false,
        message:
          "Set ONSHAPE_COMPANY_ID to the classroom id(s) that use release management (comma separated), then run this again.",
        companies,
      };
    }

    const results: { companyId: string; webhookId: string | null; error: string | null }[] = [];

    for (const companyId of companyIds) {
      if (!isOnshapeId(companyId)) {
        results.push({ companyId, webhookId: null, error: "Not a 24-character Onshape id." });
        continue;
      }

      try {
        const result = (await onshapeRequest(ctx, "POST", "/api/v6/webhooks", {
          companyId,
          events: ["onshape.workflow.transition"],
          options: { collapseEvents: false },
          isTransient: false,
          url: `${siteUrl.replace(/\/$/, "")}/onshape/webhook?token=${encodeURIComponent(token)}`,
        })) as { id?: string } | null;
        results.push({ companyId, webhookId: result?.id ?? null, error: null });
      } catch (error) {
        results.push({ companyId, webhookId: null, error: error instanceof Error ? error.message.slice(0, 300) : String(error) });
      }
    }

    return { registered: results.every((result) => !result.error), results };
  },
});

/** bunx convex run --prod onshape:unregisterWebhook '{"webhookId":"..."}' (1 API call) */
export const unregisterWebhook = internalAction({
  args: { webhookId: v.string() },
  handler: async (ctx, args) => {
    if (!isOnshapeId(args.webhookId)) throw new Error("webhookId must be a 24-character Onshape id.");
    await onshapeRequest(ctx, "DELETE", `/api/v6/webhooks/${args.webhookId}`);
    return { removed: true };
  },
});

/** bunx convex run --prod onshape:status '{}' — API usage + recent webhook steps (no API calls). */
export const status = internalQuery({
  args: {},
  handler: async (ctx) => {
    const year = new Date().getUTCFullYear();
    const usage = await ctx.db.query("onshapeApiUsage").withIndex("by_year", (q) => q.eq("year", year)).first();
    const events = await ctx.db.query("onshapeWebhookEvents").order("desc").take(15);
    const waiting = await ctx.db.query("onshapeReleaseItems").withIndex("by_status", (q) => q.eq("status", "needsSubsystem")).take(100);

    return {
      apiCallsThisYear: usage?.calls ?? 0,
      budget: Number(process.env.ONSHAPE_ANNUAL_CALL_BUDGET) || DEFAULT_ANNUAL_CALL_BUDGET,
      waitingForSubsystem: waiting.length,
      recentWebhooks: events.map((event) => ({
        transition: event.transitionName,
        objectType: event.objectType,
        decision: event.decision,
        at: new Date(event.receivedAt).toISOString(),
      })),
    };
  },
});
