// Orders: students request parts, mentors approve them, group approved parts
// into one cart per vendor, mark the cart placed with what it really cost,
// and whoever opens the box marks it received.
//
// Slack side (approval buttons in #purchase-approvals, the status card in #purchase-requests) is in
// convex/orderSlack.ts. Pure rules (cost split, vendor detection) are in
// convex/lib/orderDomain.ts so the web app uses the same ones.

import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { canApproveOrders, requireActiveProfile, requireProfile, requireSeasonAccess } from "./lib/authz";
import {
  canonicalVendorName,
  linkFromForm,
  lineEstimate,
  mcmasterPartNumberFromUrl,
  priceFromForm,
  quantityFromForm,
  roundCents,
  shippingLooksMissing,
  splitTotal,
  teamForWorkflow,
  vendorFromUrl,
  vendorKey,
} from "./lib/orderDomain";
import { STAFF_ROLES, slackLinkForSlackUser } from "./lib/slackIdentity";
import { orderPriorityValidator, orderStatusValidator } from "./lib/validators";
import { displayNameFor } from "./shopAttendance";

type Ctx = QueryCtx | MutationCtx;
type OrderEventKind = Doc<"orderEvents">["kind"];

const MAX_TEXT = 500;
const OPEN_FOR_APPROVAL: Doc<"orderRequests">["status"][] = ["requested"];
const PLACEABLE: Doc<"orderRequests">["status"][] = ["approved"];
const IN_TRANSIT: Doc<"orderRequests">["status"][] = ["ordered", "backordered"];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function clean(value: string, max = MAX_TEXT) {
  return value.trim().slice(0, max);
}

function requireOrderer(profile: Doc<"profiles">) {
  if (profile.role === "kiosk" || profile.role === "guest") {
    throw new Error("Sign in with your own team account to request parts.");
  }
}

function requireApprover(profile: Doc<"profiles">) {
  if (!canApproveOrders(profile)) {
    throw new Error("Only mentors and admins can do that.");
  }
}

function validMoney(value: number | null | undefined, label: string) {
  if (value === null || value === undefined) {
    return undefined;
  }

  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} can't be negative.`);
  }

  return roundCents(value);
}

async function logEvent(
  ctx: MutationCtx,
  orderRequestId: Id<"orderRequests">,
  kind: OrderEventKind,
  profileId: Id<"profiles"> | null,
  note = "",
) {
  await ctx.db.insert("orderEvents", {
    orderRequestId,
    kind,
    profileId,
    note: clean(note),
    occurredAt: Date.now(),
  });
}

async function loadOrder(ctx: Ctx, profile: Doc<"profiles">, orderRequestId: Id<"orderRequests">) {
  const order = await ctx.db.get(orderRequestId);

  if (!order) {
    throw new Error("That order request no longer exists.");
  }

  await requireSeasonAccess(ctx, profile, order.seasonId);
  return order;
}

async function checkCategory(
  ctx: Ctx,
  seasonId: Id<"seasons">,
  budgetCategoryId: Id<"orderBudgetCategories"> | null | undefined,
) {
  if (!budgetCategoryId) {
    return undefined;
  }

  const category = await ctx.db.get(budgetCategoryId);

  if (!category || category.seasonId !== seasonId) {
    throw new Error("Choose a budget category from this season.");
  }

  return budgetCategoryId;
}

async function slackUserIdsForProfile(ctx: Ctx, profileId: Id<"profiles">) {
  const profile = await ctx.db.get(profileId);

  if (!profile) {
    return [];
  }

  return (
    await ctx.db
      .query("slackAccountLinks")
      .withIndex("by_user", (q) => q.eq("userId", profile.userId))
      .take(5)
  ).map((link) => link.slackUserId);
}

/** The requester's Slack accounts (linked ones plus the workflow's), used to @mention them in the card. */
async function requesterSlackUserIds(ctx: Ctx, order: Doc<"orderRequests">) {
  const ids = new Set<string>(order.requestedByProfileId ? await slackUserIdsForProfile(ctx, order.requestedByProfileId) : []);

  if (order.requesterSlackUserId) {
    ids.add(order.requesterSlackUserId);
  }

  return [...ids];
}

async function requesterNameFor(ctx: Ctx, order: Doc<"orderRequests">) {
  return (await nameForProfile(ctx, order.requestedByProfileId)) ?? order.requesterName ?? "Team member";
}

async function nameForProfile(ctx: Ctx, profileId: Id<"profiles"> | null | undefined) {
  if (!profileId) {
    return null;
  }

  const profile = await ctx.db.get(profileId);
  return profile ? displayNameFor(profile, await ctx.db.get(profile.userId)) : "Team member";
}

/** Approve one request. Shared by the website and the Slack button. */
async function applyApprove(ctx: MutationCtx, order: Doc<"orderRequests">, reviewer: Doc<"profiles">) {
  if (!OPEN_FOR_APPROVAL.includes(order.status)) {
    return false;
  }

  const now = Date.now();

  await ctx.db.patch(order._id, {
    status: "approved",
    approvedByProfileId: reviewer._id,
    approvedAt: now,
    updatedAt: now,
  });
  await logEvent(ctx, order._id, "approved", reviewer._id);
  await ctx.scheduler.runAfter(0, internal.orderSlack.afterDecision, {
    orderRequestId: order._id,
  });

  return true;
}

async function applyDeny(
  ctx: MutationCtx,
  order: Doc<"orderRequests">,
  reviewer: Doc<"profiles">,
  reason: string,
) {
  const why = clean(reason);

  if (why.length < 3) {
    throw new Error("Say why it's denied, so the requester knows what to do instead.");
  }

  if (!OPEN_FOR_APPROVAL.includes(order.status) && order.status !== "approved") {
    return false;
  }

  const now = Date.now();

  await ctx.db.patch(order._id, {
    status: "denied",
    denialReason: why,
    deniedByProfileId: reviewer._id,
    updatedAt: now,
  });
  await logEvent(ctx, order._id, "denied", reviewer._id, why);
  await ctx.scheduler.runAfter(0, internal.orderSlack.afterDecision, {
    orderRequestId: order._id,
  });

  return true;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export const list = query({
  args: {
    seasonId: v.id("seasons"),
    status: v.optional(orderStatusValidator),
  },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx);
    await requireSeasonAccess(ctx, profile, args.seasonId);

    if (args.status) {
      const status = args.status;
      return await ctx.db
        .query("orderRequests")
        .withIndex("by_seasonId_and_status", (q) =>
          q.eq("seasonId", args.seasonId).eq("status", status),
        )
        .order("desc")
        .take(200);
    }

    return await ctx.db
      .query("orderRequests")
      .withIndex("by_seasonId", (q) => q.eq("seasonId", args.seasonId))
      .order("desc")
      .take(200);
  },
});

/** Everything the Orders page needs for one season, in one live query. */
export const board = query({
  args: { seasonId: v.id("seasons") },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx);
    await requireSeasonAccess(ctx, profile, args.seasonId);

    const orders = await ctx.db
      .query("orderRequests")
      .withIndex("by_seasonId", (q) => q.eq("seasonId", args.seasonId))
      .order("desc")
      .take(400);
    const categories = await ctx.db
      .query("orderBudgetCategories")
      .withIndex("by_seasonId_and_sortOrder", (q) => q.eq("seasonId", args.seasonId))
      .take(50);
    const vendors = await ctx.db.query("orderVendors").take(200);
    const purchaseOrders = await ctx.db
      .query("purchaseOrders")
      .withIndex("by_seasonId_and_placedAt", (q) => q.eq("seasonId", args.seasonId))
      .order("desc")
      .take(150);

    const profileIds = new Set<Id<"profiles">>();

    for (const order of orders) {
      if (order.requestedByProfileId) profileIds.add(order.requestedByProfileId);
      if (order.approvedByProfileId) profileIds.add(order.approvedByProfileId);
      if (order.deniedByProfileId) profileIds.add(order.deniedByProfileId);
    }

    for (const purchaseOrder of purchaseOrders) {
      profileIds.add(purchaseOrder.placedByProfileId);
    }

    const names: Record<string, string> = {};

    await Promise.all(
      [...profileIds].map(async (profileId) => {
        names[profileId] = (await nameForProfile(ctx, profileId)) ?? "Team member";
      }),
    );

    return {
      viewerProfileId: profile._id,
      canApprove: canApproveOrders(profile) && profile.status === "active",
      orders,
      categories,
      vendors,
      purchaseOrders,
      names,
    };
  },
});

export const history = query({
  args: { orderRequestId: v.id("orderRequests") },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx);
    await loadOrder(ctx, profile, args.orderRequestId);

    const events = await ctx.db
      .query("orderEvents")
      .withIndex("by_orderRequestId_and_occurredAt", (q) => q.eq("orderRequestId", args.orderRequestId))
      .take(100);

    return await Promise.all(
      events.map(async (event) => ({
        ...event,
        who: (await nameForProfile(ctx, event.profileId)) ?? "Dolphin Apps",
      })),
    );
  },
});

// ---------------------------------------------------------------------------
// Requesting
// ---------------------------------------------------------------------------

export const submit = mutation({
  args: {
    seasonId: v.id("seasons"),
    subsystemId: v.union(v.id("subsystems"), v.null()),
    partId: v.union(v.id("parts"), v.null()),
    itemName: v.string(),
    vendor: v.string(),
    url: v.string(),
    quantity: v.number(),
    estimatedCost: v.union(v.number(), v.null()),
    reason: v.string(),
    notes: v.string(),
    priority: v.optional(orderPriorityValidator),
    needBy: v.optional(v.union(v.number(), v.null())),
    sku: v.optional(v.string()),
    unitPrice: v.optional(v.union(v.number(), v.null())),
    budgetCategoryId: v.optional(v.union(v.id("orderBudgetCategories"), v.null())),
  },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireOrderer(profile);
    await requireSeasonAccess(ctx, profile, args.seasonId);

    if (args.subsystemId) {
      const subsystem = await ctx.db.get(args.subsystemId);

      if (!subsystem || subsystem.seasonId !== args.seasonId) {
        throw new Error("Choose a subsystem in the active season.");
      }
    }

    if (args.partId) {
      const part = await ctx.db.get(args.partId);

      if (!part || part.seasonId !== args.seasonId) {
        throw new Error("Choose a part from the same robot program season.");
      }
    }

    const itemName = clean(args.itemName, 200);
    const url = clean(args.url, 1000);
    const vendor = clean(args.vendor, 100) || vendorFromUrl(url);
    const sku = clean(args.sku ?? "", 60) || mcmasterPartNumberFromUrl(url);

    if (!itemName) {
      throw new Error("Item name is required.");
    }

    if (!Number.isInteger(args.quantity) || args.quantity < 1 || args.quantity > 10000) {
      throw new Error("Quantity must be a whole number of at least 1.");
    }

    const unitPrice = validMoney(args.unitPrice, "Price");
    const estimatedCost = validMoney(args.estimatedCost, "Estimated cost") ?? null;
    const budgetCategoryId = await checkCategory(ctx, args.seasonId, args.budgetCategoryId);
    const now = Date.now();

    const orderRequestId = await ctx.db.insert("orderRequests", {
      seasonId: args.seasonId,
      subsystemId: args.subsystemId,
      partId: args.partId,
      itemName,
      vendor,
      url,
      quantity: args.quantity,
      estimatedCost,
      reason: clean(args.reason),
      notes: clean(args.notes),
      status: "requested",
      requestedByProfileId: profile._id,
      approvedByProfileId: null,
      orderedByProfileId: null,
      requestedAt: now,
      approvedAt: null,
      orderedAt: null,
      deliveredAt: null,
      priority: args.priority ?? "normal",
      needBy: args.needBy ?? undefined,
      sku: sku || undefined,
      unitPrice,
      budgetCategoryId,
      updatedAt: now,
    });

    await logEvent(ctx, orderRequestId, "requested", profile._id);
    await ctx.scheduler.runAfter(0, internal.orderSlack.postForApproval, { orderRequestId });
    // Website requests show up in #purchase-requests too (SLACK_PURCHASE_REQUESTS_CHANNEL_ID).
    await ctx.scheduler.runAfter(0, internal.orderSlack.postPublicCard, { orderRequestId, channel: "" });

    return orderRequestId;
  },
});

/** The requester edits a pending request; mentors can edit anything not yet ordered. */
export const edit = mutation({
  args: {
    orderRequestId: v.id("orderRequests"),
    itemName: v.string(),
    vendor: v.string(),
    url: v.string(),
    sku: v.string(),
    quantity: v.number(),
    unitPrice: v.union(v.number(), v.null()),
    priority: orderPriorityValidator,
    needBy: v.union(v.number(), v.null()),
    budgetCategoryId: v.union(v.id("orderBudgetCategories"), v.null()),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    const order = await loadOrder(ctx, profile, args.orderRequestId);
    const isApprover = canApproveOrders(profile);
    const isOwner = order.requestedByProfileId === profile._id;

    if (!(isApprover && (order.status === "requested" || order.status === "approved")) && !(isOwner && order.status === "requested")) {
      throw new Error(
        isOwner
          ? "This request was already approved. Ask a mentor to change it."
          : "Only the requester or a mentor can change this request.",
      );
    }

    const itemName = clean(args.itemName, 200);

    if (!itemName) {
      throw new Error("Item name is required.");
    }

    if (!Number.isInteger(args.quantity) || args.quantity < 1 || args.quantity > 10000) {
      throw new Error("Quantity must be a whole number of at least 1.");
    }

    const url = clean(args.url, 1000);

    await ctx.db.patch(order._id, {
      itemName,
      vendor: clean(args.vendor, 100) || vendorFromUrl(url),
      url,
      sku: clean(args.sku, 60) || mcmasterPartNumberFromUrl(url) || undefined,
      quantity: args.quantity,
      unitPrice: validMoney(args.unitPrice, "Price"),
      // A new price replaces any old-style total estimate.
      estimatedCost: args.unitPrice === null ? order.estimatedCost : null,
      priority: args.priority,
      needBy: args.needBy ?? undefined,
      budgetCategoryId: await checkCategory(ctx, order.seasonId, args.budgetCategoryId),
      reason: clean(args.reason),
      updatedAt: Date.now(),
    });
    await logEvent(ctx, order._id, "edited", profile._id);

    return null;
  },
});

export const cancel = mutation({
  args: { orderRequestId: v.id("orderRequests") },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    const order = await loadOrder(ctx, profile, args.orderRequestId);

    if (order.requestedByProfileId !== profile._id && !canApproveOrders(profile)) {
      throw new Error("Only the requester or a mentor can cancel this.");
    }

    if (order.status !== "requested" && order.status !== "approved") {
      throw new Error("Only requests that haven't been ordered can be canceled.");
    }

    await ctx.db.patch(order._id, { status: "canceled", updatedAt: Date.now() });
    await logEvent(ctx, order._id, "canceled", profile._id);
    await ctx.scheduler.runAfter(0, internal.orderSlack.afterDecision, { orderRequestId: order._id });

    return null;
  },
});

// ---------------------------------------------------------------------------
// Mentor decisions
// ---------------------------------------------------------------------------

export const approve = mutation({
  args: { orderRequestIds: v.array(v.id("orderRequests")) },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireApprover(profile);

    let approved = 0;

    for (const orderRequestId of args.orderRequestIds.slice(0, 100)) {
      const order = await loadOrder(ctx, profile, orderRequestId);

      if (await applyApprove(ctx, order, profile)) {
        approved += 1;
      }
    }

    return { approved };
  },
});

export const deny = mutation({
  args: { orderRequestId: v.id("orderRequests"), reason: v.string() },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireApprover(profile);
    const order = await loadOrder(ctx, profile, args.orderRequestId);

    if (!(await applyDeny(ctx, order, profile, args.reason))) {
      throw new Error("Only requests that haven't been ordered can be denied.");
    }

    return null;
  },
});

/**
 * "Mark Placed": the mentor has placed the order on the vendor's site. Records
 * what it really cost and splits that across the lines so budgets are right.
 * If shipping is $0 but the cart is under the vendor's free shipping, the call
 * fails with SHIPPING_CHECK unless `confirmShipping` is true.
 */
export const markPlaced = mutation({
  args: {
    orderRequestIds: v.array(v.id("orderRequests")),
    itemsTotal: v.union(v.number(), v.null()),
    shipping: v.number(),
    tax: v.number(),
    trackingNumber: v.string(),
    notes: v.string(),
    confirmShipping: v.boolean(),
  },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireApprover(profile);

    if (args.orderRequestIds.length === 0 || args.orderRequestIds.length > 100) {
      throw new Error("Pick the parts that were in this order.");
    }

    const orders: Doc<"orderRequests">[] = [];

    for (const orderRequestId of args.orderRequestIds) {
      const order = await loadOrder(ctx, profile, orderRequestId);

      if (!PLACEABLE.includes(order.status)) {
        throw new Error(`"${order.itemName}" isn't approved and waiting to be ordered.`);
      }

      orders.push(order);
    }

    const keys = new Set(orders.map((order) => vendorKey(order.vendor)));

    if (keys.size > 1) {
      throw new Error("One placed order is one vendor. Mark each vendor's cart separately.");
    }

    const seasonId = orders[0].seasonId;

    if (orders.some((order) => order.seasonId !== seasonId)) {
      throw new Error("These parts belong to different seasons.");
    }

    const estimates = orders.map((order) => lineEstimate(order));
    const itemsTotal = validMoney(args.itemsTotal, "Items total") ?? roundCents(estimates.reduce((a, b) => a + b, 0));
    const shipping = validMoney(args.shipping, "Shipping") ?? 0;
    const tax = validMoney(args.tax, "Tax") ?? 0;
    const vendorName = orders[0].vendor;
    const vendor = await ctx.db
      .query("orderVendors")
      .withIndex("by_key", (q) => q.eq("key", vendorKey(vendorName)))
      .first();

    if (
      !args.confirmShipping &&
      shippingLooksMissing({ shipping, itemsTotal, freeShippingThreshold: vendor?.freeShippingThreshold })
    ) {
      throw new Error(
        `SHIPPING_CHECK: Shipping is $0, but this cart is under ${vendorName}'s free shipping. Check the shipping cost, or confirm it really was free.`,
      );
    }

    const total = roundCents(itemsTotal + shipping + tax);
    const now = Date.now();
    const purchaseOrderId = await ctx.db.insert("purchaseOrders", {
      seasonId,
      vendor: vendorName,
      itemsTotal,
      shipping,
      tax,
      total,
      trackingNumber: clean(args.trackingNumber, 200),
      notes: clean(args.notes),
      placedByProfileId: profile._id,
      placedAt: now,
    });
    const shares = splitTotal(estimates, total);

    for (const [index, order] of orders.entries()) {
      await ctx.db.patch(order._id, {
        status: "ordered",
        orderedByProfileId: profile._id,
        orderedAt: now,
        purchaseOrderId,
        actualCost: shares[index],
        updatedAt: now,
      });
      await logEvent(ctx, order._id, "placed", profile._id);
    }

    await ctx.scheduler.runAfter(0, internal.orderSlack.notifyPlaced, { purchaseOrderId });

    return purchaseOrderId;
  },
});

/** Undo "Mark Placed" for one line that wasn't really ordered: back to its vendor's cart. */
export const sendBackToCart = mutation({
  args: { orderRequestId: v.id("orderRequests") },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireApprover(profile);
    const order = await loadOrder(ctx, profile, args.orderRequestId);

    if (!IN_TRANSIT.includes(order.status)) {
      throw new Error("Only ordered parts can go back to the cart.");
    }

    await ctx.db.patch(order._id, {
      status: "approved",
      orderedAt: null,
      orderedByProfileId: null,
      purchaseOrderId: undefined,
      actualCost: undefined,
      updatedAt: Date.now(),
    });
    await logEvent(ctx, order._id, "sentBackToCart", profile._id);

    if (order.purchaseOrderId) {
      const remaining = await ctx.db
        .query("orderRequests")
        .withIndex("by_purchaseOrderId", (q) => q.eq("purchaseOrderId", order.purchaseOrderId))
        .first();

      // An order with nothing left on it goes away, with its shipping and tax.
      if (!remaining) {
        await ctx.db.delete(order.purchaseOrderId);
      }
    }

    return null;
  },
});

export const markBackordered = mutation({
  args: { orderRequestId: v.id("orderRequests"), note: v.string() },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireApprover(profile);
    const order = await loadOrder(ctx, profile, args.orderRequestId);

    if (order.status !== "ordered") {
      throw new Error("Only ordered parts can be marked backordered.");
    }

    await ctx.db.patch(order._id, { status: "backordered", updatedAt: Date.now() });
    await logEvent(ctx, order._id, "backordered", profile._id, args.note);

    return null;
  },
});

/** Anyone opening the box marks it received. A smaller quantity records a partial delivery. */
export const markReceived = mutation({
  args: {
    items: v.array(v.object({ orderRequestId: v.id("orderRequests"), quantity: v.number() })),
  },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireOrderer(profile);

    for (const item of args.items.slice(0, 100)) {
      const order = await loadOrder(ctx, profile, item.orderRequestId);

      if (!IN_TRANSIT.includes(order.status)) {
        continue;
      }

      if (!Number.isInteger(item.quantity) || item.quantity < 0) {
        throw new Error("Received quantity must be a whole number.");
      }

      const now = Date.now();
      const quantity = Math.min(item.quantity, order.quantity);
      const partial = quantity < order.quantity;

      await ctx.db.patch(order._id, {
        status: partial ? order.status : "delivered",
        deliveredAt: partial ? order.deliveredAt : now,
        receivedQuantity: quantity,
        receivedByProfileId: profile._id,
        updatedAt: now,
      });
      await logEvent(
        ctx,
        order._id,
        "received",
        profile._id,
        partial ? `${quantity} of ${order.quantity} arrived` : "",
      );

      if (!partial) {
        await ctx.scheduler.runAfter(0, internal.orderSlack.notifyReceived, { orderRequestId: order._id });
      }
    }

    return null;
  },
});

export const setTracking = mutation({
  args: { purchaseOrderId: v.id("purchaseOrders"), trackingNumber: v.string() },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireApprover(profile);
    const purchaseOrder = await ctx.db.get(args.purchaseOrderId);

    if (!purchaseOrder) {
      throw new Error("That order no longer exists.");
    }

    await requireSeasonAccess(ctx, profile, purchaseOrder.seasonId);
    await ctx.db.patch(args.purchaseOrderId, { trackingNumber: clean(args.trackingNumber, 200) });

    return null;
  },
});

/** Kept for older screens: mentors set any status directly. */
export const updateStatus = mutation({
  args: {
    orderRequestId: v.id("orderRequests"),
    status: orderStatusValidator,
    notes: v.string(),
  },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireApprover(profile);
    const order = await loadOrder(ctx, profile, args.orderRequestId);
    const now = Date.now();

    await ctx.db.patch(args.orderRequestId, {
      status: args.status,
      notes: clean(args.notes),
      approvedByProfileId: args.status === "approved" ? profile._id : order.approvedByProfileId,
      orderedByProfileId: args.status === "ordered" ? profile._id : order.orderedByProfileId,
      approvedAt: args.status === "approved" ? now : order.approvedAt,
      orderedAt: args.status === "ordered" ? now : order.orderedAt,
      deliveredAt: args.status === "delivered" ? now : order.deliveredAt,
      updatedAt: now,
    });
    await logEvent(ctx, order._id, "statusChanged", profile._id, `${order.status} → ${args.status}`);

    return null;
  },
});

// ---------------------------------------------------------------------------
// Budgets and vendors
// ---------------------------------------------------------------------------

export const saveBudgetCategory = mutation({
  args: {
    seasonId: v.id("seasons"),
    budgetCategoryId: v.union(v.id("orderBudgetCategories"), v.null()),
    name: v.string(),
    budget: v.number(),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireApprover(profile);
    await requireSeasonAccess(ctx, profile, args.seasonId);

    const name = clean(args.name, 60);
    const budget = validMoney(args.budget, "Budget") ?? 0;

    if (!name) {
      throw new Error("Give the category a name.");
    }

    if (args.budgetCategoryId) {
      const existing = await ctx.db.get(args.budgetCategoryId);

      if (!existing || existing.seasonId !== args.seasonId) {
        throw new Error("That category isn't in this season.");
      }

      await ctx.db.patch(existing._id, { name, budget, isActive: args.isActive });
      return existing._id;
    }

    const existing = await ctx.db
      .query("orderBudgetCategories")
      .withIndex("by_seasonId_and_sortOrder", (q) => q.eq("seasonId", args.seasonId))
      .take(50);

    if (existing.length >= 50) {
      throw new Error("A season can have at most 50 budget categories.");
    }

    return await ctx.db.insert("orderBudgetCategories", {
      seasonId: args.seasonId,
      name,
      budget,
      isActive: true,
      sortOrder: existing.length,
    });
  },
});

export const saveVendor = mutation({
  args: {
    name: v.string(),
    freeShippingThreshold: v.union(v.number(), v.null()),
    minimumOrder: v.union(v.number(), v.null()),
    notes: v.string(),
  },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireApprover(profile);

    const name = clean(args.name, 100);

    if (!name) {
      throw new Error("Vendor name is required.");
    }

    const key = vendorKey(name);
    const fields = {
      name,
      key,
      freeShippingThreshold: validMoney(args.freeShippingThreshold, "Free shipping amount"),
      minimumOrder: validMoney(args.minimumOrder, "Minimum order"),
      notes: clean(args.notes),
      updatedAt: Date.now(),
    };
    const existing = await ctx.db
      .query("orderVendors")
      .withIndex("by_key", (q) => q.eq("key", key))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, fields);
      return existing._id;
    }

    return await ctx.db.insert("orderVendors", fields);
  },
});

// ---------------------------------------------------------------------------
// Slack (called from convex/orderSlack.ts and convex/slackEvents.ts)
// ---------------------------------------------------------------------------

export type OrderSlackDetails = {
  orderRequestId: Id<"orderRequests">;
  status: Doc<"orderRequests">["status"];
  teamNumber: string;
  itemName: string;
  vendor: string;
  url: string;
  quantity: number;
  estimate: number;
  priority: Doc<"orderRequests">["priority"];
  needBy?: number;
  reason: string;
  categoryName: string | null;
  requesterName: string;
  deciderName: string | null;
  denialReason?: string;
  slackChannelId?: string;
  slackMessageTs?: string;
  requesterSlackUserIds: string[];
  // For the read-only card in #purchase-requests.
  sku?: string;
  notes: string;
  flags: string[];
  requestedTeam?: string;
  requesterSlackUserId?: string;
  /** True when the request belongs to a Dolphin Apps account (not just a Slack user). */
  requesterLinked: boolean;
  publicChannelId?: string;
  publicMessageTs?: string;
  orderedVendor?: string;
  orderedAt: number | null;
  deliveredAt: number | null;
  receivedQuantity?: number;
};

export const slackDetails = internalQuery({
  args: { orderRequestId: v.id("orderRequests") },
  handler: async (ctx, args): Promise<OrderSlackDetails | null> => {
    const order = await ctx.db.get(args.orderRequestId);

    if (!order) {
      return null;
    }

    const season = await ctx.db.get(order.seasonId);
    const category = order.budgetCategoryId ? await ctx.db.get(order.budgetCategoryId) : null;
    const deciderId = order.status === "denied" ? order.deniedByProfileId : order.approvedByProfileId;

    return {
      orderRequestId: order._id,
      status: order.status,
      teamNumber: season?.teamNumber ?? "5199",
      itemName: order.itemName,
      vendor: order.vendor,
      url: order.url,
      quantity: order.quantity,
      estimate: lineEstimate(order),
      priority: order.priority,
      needBy: order.needBy,
      reason: order.reason,
      categoryName: category?.name ?? null,
      requesterName: await requesterNameFor(ctx, order),
      deciderName: await nameForProfile(ctx, deciderId),
      denialReason: order.denialReason,
      slackChannelId: order.slackChannelId,
      slackMessageTs: order.slackMessageTs,
      requesterSlackUserIds: await requesterSlackUserIds(ctx, order),
      sku: order.sku,
      notes: order.notes,
      flags: order.flags ?? [],
      requestedTeam: order.requestedTeam,
      requesterSlackUserId: order.requesterSlackUserId,
      requesterLinked: order.requestedByProfileId !== null,
      publicChannelId: order.publicChannelId,
      publicMessageTs: order.publicMessageTs,
      orderedVendor: order.purchaseOrderId ? (await ctx.db.get(order.purchaseOrderId))?.vendor : undefined,
      orderedAt: order.orderedAt,
      deliveredAt: order.deliveredAt,
      receivedQuantity: order.receivedQuantity,
    };
  },
});

export const purchaseOrderDetails = internalQuery({
  args: { purchaseOrderId: v.id("purchaseOrders") },
  handler: async (ctx, args) => {
    const purchaseOrder = await ctx.db.get(args.purchaseOrderId);

    if (!purchaseOrder) {
      return null;
    }

    const lines = await ctx.db
      .query("orderRequests")
      .withIndex("by_purchaseOrderId", (q) => q.eq("purchaseOrderId", args.purchaseOrderId))
      .take(100);
    return {
      vendor: purchaseOrder.vendor,
      placedBy: (await nameForProfile(ctx, purchaseOrder.placedByProfileId)) ?? "A mentor",
      orderRequestIds: lines.map((line) => line._id),
    };
  },
});

export const saveSlackMessage = internalMutation({
  args: { orderRequestId: v.id("orderRequests"), channel: v.string(), ts: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.orderRequestId, { slackChannelId: args.channel, slackMessageTs: args.ts });
  },
});

/** A mentor clicked Approve or submitted the Deny form in Slack. */
export const slackDecide = internalMutation({
  args: {
    orderRequestId: v.string(),
    reviewerSlackUserId: v.string(),
    approve: v.boolean(),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const orderRequestId = ctx.db.normalizeId("orderRequests", args.orderRequestId);
    const order = orderRequestId ? await ctx.db.get(orderRequestId) : null;

    if (!order) {
      throw new Error("That order request no longer exists.");
    }

    const link = await slackLinkForSlackUser(ctx, args.reviewerSlackUserId);
    const reviewer = link ? await ctx.db.get(link.profileId) : null;

    if (
      !link ||
      !reviewer ||
      reviewer.status !== "active" ||
      !STAFF_ROLES.has(reviewer.role) ||
      !link.trustedForStaffSignIn
    ) {
      throw new Error(
        "Only mentors with a trusted Slack link can approve orders. (Admins: run slackAdmin:trustStaffLink.)",
      );
    }

    await requireSeasonAccess(ctx, reviewer, order.seasonId);

    if (order.status !== "requested") {
      return { alreadyDecided: true, status: order.status };
    }

    const changed = args.approve
      ? await applyApprove(ctx, order, reviewer)
      : await applyDeny(ctx, order, reviewer, args.reason ?? "");

    return { alreadyDecided: !changed, status: args.approve ? "approved" : "denied" };
  },
});

export const savePublicMessage = internalMutation({
  args: { orderRequestId: v.id("orderRequests"), channel: v.string(), ts: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.orderRequestId, { publicChannelId: args.channel, publicMessageTs: args.ts });
  },
});

// ---------------------------------------------------------------------------
// The #purchase-requests Slack workflow ("Send to Dolphin Apps" step)
// ---------------------------------------------------------------------------

async function activeSeasonForTeam(ctx: MutationCtx, teamNumber: "5199" | "9271") {
  const season = await ctx.db
    .query("seasons")
    .withIndex("by_teamNumber_and_isActive", (q) => q.eq("teamNumber", teamNumber).eq("isActive", true))
    .first();

  if (season || teamNumber === "9271") {
    return season;
  }

  // Older 5199 seasons were created before seasons had a team number.
  const active = await ctx.db
    .query("seasons")
    .withIndex("by_isActive", (q) => q.eq("isActive", true))
    .take(20);
  return active.find((item) => item.teamNumber === undefined) ?? null;
}

/**
 * Creates an order request from the Slack workflow's form answers. Safe to
 * call twice for the same workflow run (Slack retries events).
 */
export const createFromWorkflow = internalMutation({
  args: {
    workflowExecutionId: v.string(),
    requesterSlackUserId: v.string(),
    requesterName: v.string(),
    team: v.string(),
    item: v.string(),
    partNumber: v.string(),
    quantity: v.string(),
    link: v.string(),
    notes: v.string(),
    /** Form's Vendor dropdown and Cost per Item (both optional; empty strings when missing). */
    vendor: v.optional(v.string()),
    costPerItem: v.optional(v.string()),
    /** Where to post the read-only card (#purchase-requests). Empty: don't post one. */
    postChannel: v.string(),
  },
  handler: async (ctx, args): Promise<{ orderRequestId: Id<"orderRequests">; created: boolean }> => {
    const existing = await ctx.db
      .query("orderRequests")
      .withIndex("by_workflowExecutionId", (q) => q.eq("workflowExecutionId", args.workflowExecutionId))
      .first();

    if (existing) {
      return { orderRequestId: existing._id, created: false };
    }

    const teamNumber = teamForWorkflow(args.team);
    const season = await activeSeasonForTeam(ctx, teamNumber);

    if (!season) {
      throw new Error(`There's no active ${teamNumber} season in Dolphin Apps. A mentor needs to start one.`);
    }

    const itemName = clean(args.item, 200);

    if (!itemName) {
      throw new Error("The request needs an item name.");
    }

    const flags: string[] = [];
    const quantity = quantityFromForm(args.quantity);
    const url = linkFromForm(args.link);
    const partNumber = clean(args.partNumber, 60);
    const mcmasterSku = mcmasterPartNumberFromUrl(url);

    if (quantity === null) {
      flags.push(args.quantity.trim() ? `Quantity "${clean(args.quantity, 40)}" isn't a number; assumed 1` : "No quantity given; assumed 1");
    }

    if (!url) {
      flags.push(args.link.trim() ? `"${clean(args.link, 80)}" isn't a link` : "No product link");
    }

    // Students sometimes put a description ("2 pack", "6061 Aluminum Tubing") in Part Number.
    // Keep it as a note when it doesn't look like a catalog number.
    const looksLikeSku = /^[A-Z0-9][A-Z0-9-./]{2,}$/i.test(partNumber) && /\d/.test(partNumber);
    const sku = mcmasterSku || (looksLikeSku ? partNumber : "");
    const notes = [clean(args.notes), partNumber && !looksLikeSku ? `Part number field: ${partNumber}` : ""]
      .filter(Boolean)
      .join("\n");

    // "Other" / "N/A" in the Vendor dropdown means the link decides.
    const formVendor = /^(other|n\/?a|none|-)?$/i.test((args.vendor ?? "").trim()) ? "" : canonicalVendorName(clean(args.vendor ?? "", 100));
    const link = await slackLinkForSlackUser(ctx, args.requesterSlackUserId);
    const requester = link ? await ctx.db.get(link.profileId) : null;
    const now = Date.now();

    const orderRequestId = await ctx.db.insert("orderRequests", {
      seasonId: season._id,
      subsystemId: null,
      partId: null,
      itemName,
      vendor: formVendor || vendorFromUrl(url),
      url,
      quantity: quantity ?? 1,
      unitPrice: priceFromForm(args.costPerItem ?? ""),
      estimatedCost: null,
      reason: "",
      notes: clean(notes),
      status: "requested",
      requestedByProfileId: requester?._id ?? null,
      approvedByProfileId: null,
      orderedByProfileId: null,
      requestedAt: now,
      approvedAt: null,
      orderedAt: null,
      deliveredAt: null,
      priority: "normal",
      sku: sku || undefined,
      updatedAt: now,
      source: "slackWorkflow",
      requesterSlackUserId: args.requesterSlackUserId,
      requesterName: clean(args.requesterName, 100) || undefined,
      requestedTeam: clean(args.team, 40) || undefined,
      flags: flags.length > 0 ? flags : undefined,
      workflowExecutionId: args.workflowExecutionId,
    });

    await logEvent(ctx, orderRequestId, "requested", requester?._id ?? null, "From the #purchase-requests Slack form");
    await ctx.scheduler.runAfter(0, internal.orderSlack.postForApproval, { orderRequestId });
    await ctx.scheduler.runAfter(0, internal.orderLookup.fillFromLink, { orderRequestId });

    if (args.postChannel) {
      await ctx.scheduler.runAfter(0, internal.orderSlack.postPublicCard, { orderRequestId, channel: args.postChannel });
    }

    return { orderRequestId, created: true };
  },
});

/** Called after a product-link lookup: fills in what the form didn't have. */
export const applyLookup = internalMutation({
  args: {
    orderRequestId: v.id("orderRequests"),
    unitPrice: v.optional(v.number()),
    sku: v.optional(v.string()),
    vendor: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderRequestId);

    if (!order || order.status !== "requested") {
      return;
    }

    await ctx.db.patch(order._id, {
      unitPrice: order.unitPrice ?? (args.unitPrice !== undefined ? roundCents(args.unitPrice) : undefined),
      sku: order.sku || args.sku || undefined,
      vendor: order.vendor || args.vendor || "",
    });
    await ctx.scheduler.runAfter(0, internal.orderSlack.refreshCard, { orderRequestId: order._id });
  },
});
