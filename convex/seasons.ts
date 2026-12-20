// Start a new robot season (admin only, one team at a time).
//
// What happens:
//   - The current season is archived (isActive: false). Its parts, orders,
//     transmissions and history stay in the database and can be downloaded
//     as CSV from Parts > Admin.
//   - A new active season is created with the same subsystem letters and
//     names (numbering starts over) and, optionally, the same budget categories.
//   - Unfinished orders can move to the new season so nothing in progress
//     disappears from Orders.
//   - Shared things stay as they are: catalog (machines, materials, storage),
//     vendor notes, people, training, attendance.
//   - Onshape tabs mapped to the old season are ignored from now on, so the
//     first release from any tab in the new season asks for a subsystem again.

import { v } from "convex/values";

import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { requireActiveProfile, requireRole, requireSeasonAccess } from "./lib/authz";
import { requirePartsTeamAccess, teamNumberForSeason, type TeamNumber } from "./lib/programs";
import { teamNumberValidator } from "./lib/validators";

const UNPLACED = ["requested", "approved"] as const;
const IN_TRANSIT = ["ordered", "backordered"] as const;

export async function activeSeasonFor(ctx: QueryCtx | MutationCtx, teamNumber: TeamNumber) {
  const season = await ctx.db
    .query("seasons")
    .withIndex("by_teamNumber_and_isActive", (q) => q.eq("teamNumber", teamNumber).eq("isActive", true))
    .first();

  if (season || teamNumber !== "5199") {
    return season;
  }

  // Older 5199 seasons were created before seasons had a team number.
  const active = await ctx.db
    .query("seasons")
    .withIndex("by_isActive", (q) => q.eq("isActive", true))
    .take(20);
  return active.find((item) => item.teamNumber === undefined) ?? null;
}

async function requireAdmin(ctx: QueryCtx | MutationCtx, teamNumber: TeamNumber) {
  const profile = await requireActiveProfile(ctx);
  requireRole(profile, ["admin"]);
  requirePartsTeamAccess(profile, teamNumber);
  return profile;
}

async function openOrders(ctx: QueryCtx | MutationCtx, seasonId: Id<"seasons">, statuses: readonly string[]) {
  const orders: Doc<"orderRequests">[] = [];

  for (const status of statuses) {
    orders.push(
      ...(await ctx.db
        .query("orderRequests")
        .withIndex("by_seasonId_and_status", (q) =>
          q.eq("seasonId", seasonId).eq("status", status as Doc<"orderRequests">["status"]),
        )
        .take(500)),
    );
  }

  return orders;
}

/** What the admin screen shows before and after a rollover. */
export const overview = query({
  args: { teamNumber: teamNumberValidator },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.teamNumber);
    const current = await activeSeasonFor(ctx, args.teamNumber);
    const allSeasons = await ctx.db.query("seasons").withIndex("by_year").order("desc").take(50);
    const archived = allSeasons.filter(
      (season) => !season.isActive && teamNumberForSeason(season) === args.teamNumber,
    );

    let currentSummary = null;

    if (current) {
      const parts = await ctx.db
        .query("parts")
        .withIndex("by_seasonId", (q) => q.eq("seasonId", current._id))
        .take(2000);
      const subsystems = await ctx.db
        .query("subsystems")
        .withIndex("by_seasonId", (q) => q.eq("seasonId", current._id))
        .take(100);
      const categories = await ctx.db
        .query("orderBudgetCategories")
        .withIndex("by_seasonId_and_sortOrder", (q) => q.eq("seasonId", current._id))
        .take(100);

      currentSummary = {
        _id: current._id,
        name: current.name,
        year: current.year,
        parts: parts.length,
        unfinishedParts: parts.filter((part) => !["onRobot", "stored", "deprecated", "manufactured"].includes(part.status))
          .length,
        subsystems: subsystems.length,
        budgetCategories: categories.length,
        unplacedOrders: (await openOrders(ctx, current._id, UNPLACED)).length,
        inTransitOrders: (await openOrders(ctx, current._id, IN_TRANSIT)).length,
      };
    }

    return {
      current: currentSummary,
      archived: archived.map((season) => ({ _id: season._id, name: season.name, year: season.year })),
    };
  },
});

export const startNewSeason = mutation({
  args: {
    teamNumber: teamNumberValidator,
    name: v.string(),
    year: v.number(),
    moveOrders: v.union(v.literal("allOpen"), v.literal("unplaced"), v.literal("none")),
    copyBudgetCategories: v.boolean(),
    confirmTeamNumber: v.string(),
  },
  handler: async (ctx, args) => {
    const profile = await requireAdmin(ctx, args.teamNumber);

    if (args.confirmTeamNumber.trim() !== args.teamNumber) {
      throw new Error(`Type ${args.teamNumber} to confirm.`);
    }

    const name = args.name.trim();

    if (!name || name.length > 60) {
      throw new Error("Give the new season a name (up to 60 characters).");
    }

    const current = await activeSeasonFor(ctx, args.teamNumber);

    if (!current) {
      throw new Error("There's no active season to archive. Use Seed defaults to start one.");
    }

    if (!Number.isInteger(args.year) || args.year < current.year || args.year > current.year + 5) {
      throw new Error(`The new season's year must be between ${current.year} and ${current.year + 5}.`);
    }

    // 1. Archive the old season (and stamp its team if it predates team numbers).
    await ctx.db.patch(current._id, { isActive: false, teamNumber: args.teamNumber });

    // 2. New season.
    const seasonId = await ctx.db.insert("seasons", {
      name,
      year: args.year,
      teamNumber: args.teamNumber,
      isActive: true,
      createdByProfileId: profile._id,
    });

    // 3. Same subsystem letters and names, numbering starts over.
    const subsystemMap = new Map<Id<"subsystems">, Id<"subsystems">>();
    const subsystems = await ctx.db
      .query("subsystems")
      .withIndex("by_seasonId", (q) => q.eq("seasonId", current._id))
      .take(100);

    for (const subsystem of subsystems) {
      subsystemMap.set(
        subsystem._id,
        await ctx.db.insert("subsystems", {
          seasonId,
          letter: subsystem.letter,
          name: subsystem.name,
          nextPartNumber: 1,
          isEnabled: subsystem.isEnabled,
          sortOrder: subsystem.sortOrder,
        }),
      );
    }

    // 4. Budget categories (same names and amounts; spending starts at $0).
    const categoryMap = new Map<Id<"orderBudgetCategories">, Id<"orderBudgetCategories">>();

    if (args.copyBudgetCategories) {
      const categories = await ctx.db
        .query("orderBudgetCategories")
        .withIndex("by_seasonId_and_sortOrder", (q) => q.eq("seasonId", current._id))
        .take(100);

      for (const category of categories) {
        categoryMap.set(
          category._id,
          await ctx.db.insert("orderBudgetCategories", {
            seasonId,
            name: category.name,
            budget: category.budget,
            sortOrder: category.sortOrder,
            isActive: category.isActive,
          }),
        );
      }
    }

    // 5. Unfinished orders follow the team into the new season.
    const statuses =
      args.moveOrders === "allOpen" ? [...UNPLACED, ...IN_TRANSIT] : args.moveOrders === "unplaced" ? [...UNPLACED] : [];
    const moving = await openOrders(ctx, current._id, statuses);
    const now = Date.now();

    for (const order of moving) {
      await ctx.db.patch(order._id, {
        seasonId,
        subsystemId: order.subsystemId ? (subsystemMap.get(order.subsystemId) ?? null) : null,
        // Parts stay with last year's robot, so the link would point across seasons.
        partId: null,
        budgetCategoryId: order.budgetCategoryId ? categoryMap.get(order.budgetCategoryId) : undefined,
        updatedAt: now,
      });
      await ctx.db.insert("orderEvents", {
        orderRequestId: order._id,
        kind: "edited",
        profileId: profile._id,
        note: `Moved from ${current.name} to ${name} when the new season started.`,
        occurredAt: now,
      });
    }

    return {
      seasonId,
      archived: current.name,
      subsystems: subsystemMap.size,
      budgetCategories: categoryMap.size,
      movedOrders: moving.length,
    };
  },
});

/** Rows for a season's CSV download (any season, including archived ones). */
export const exportSeason = query({
  args: { seasonId: v.id("seasons") },
  handler: async (ctx, args) => {
    const profile = await requireActiveProfile(ctx);
    requireRole(profile, ["admin", "mentor", "instructor"]);
    const season = await requireSeasonAccess(ctx, profile, args.seasonId);
    const subsystems = await ctx.db
      .query("subsystems")
      .withIndex("by_seasonId", (q) => q.eq("seasonId", args.seasonId))
      .take(100);
    const subsystemName = new Map(subsystems.map((subsystem) => [subsystem._id, `${subsystem.letter} – ${subsystem.name}`]));
    const parts = await ctx.db
      .query("parts")
      .withIndex("by_seasonId", (q) => q.eq("seasonId", args.seasonId))
      .take(3000);
    const orders = await ctx.db
      .query("orderRequests")
      .withIndex("by_seasonId", (q) => q.eq("seasonId", args.seasonId))
      .take(3000);
    const date = (value: number | null | undefined) => (value ? new Date(value).toISOString().slice(0, 10) : "");

    return {
      season: { name: season.name, year: season.year, team: teamNumberForSeason(season) },
      parts: parts.map((part) => ({
        partNumber: part.partNumber ?? "",
        name: part.name,
        subsystem: subsystemName.get(part.subsystemId) ?? "",
        kind: part.kind,
        status: part.status,
        quantity: part.quantity,
        onshapeRevision: part.onshapeRevision ?? "",
        onshapeUrl: part.onshapePartStudioUrl,
        manufactured: date(part.manufacturedAt),
        installed: date(part.installedAt),
      })),
      orders: orders.map((order) => ({
        item: order.itemName,
        vendor: order.vendor,
        sku: order.sku ?? "",
        quantity: order.quantity,
        status: order.status,
        unitPrice: order.unitPrice ?? "",
        actualCost: order.actualCost ?? "",
        requested: date(order._creationTime),
        url: order.url,
      })),
    };
  },
});
