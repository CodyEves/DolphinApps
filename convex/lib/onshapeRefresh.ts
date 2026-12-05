import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

/** After a part changes (Slack or app), refresh every #releases card that shows it. */
export async function scheduleReleaseCardRefresh(ctx: MutationCtx, partId: Id<"parts">) {
  const rows = await ctx.db
    .query("onshapeReleaseItems")
    .withIndex("by_partDbId", (q) => q.eq("partDbId", partId))
    .take(20);
  const releaseIds = new Set(rows.map((row) => row.releaseId));

  for (const releaseId of releaseIds) {
    const release = await ctx.db.get(releaseId);

    if (release?.slackMessageTs) {
      await ctx.scheduler.runAfter(0, internal.onshapeSlack.refreshReleaseCard, { releaseId });
    }
  }
}
