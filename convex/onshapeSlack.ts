// #releases cards for Onshape releases: one summary card per release package.
// Assemblies are headings with their parts under them; each part shows its
// process steps (Router ✅ → Tap 🔵 → Powder coat ⬜). Claiming happens in the
// shop queue (Home tab, Dolphin Apps), not on this card. The card also asks
// which subsystem a new Onshape tab belongs to.

import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import type { ReleaseCardData, ReleaseCardPart } from "./lib/onshapeDomain";
import { internalAction } from "./_generated/server";
import { escapeMrkdwn, friendlyAttendanceError, slackApi } from "./lib/slack";

export const ACTION_RELEASE_TAB = "release_tab";
export const ACTION_RELEASE_LINK = "release_link";

const MAX_TABS_ON_CARD = 5;
const MAX_SECTION_CHARS = 2900;

type CardData = ReleaseCardData;

async function loadCard(ctx: ActionCtx, releaseId: Id<"onshapeReleases">): Promise<CardData | null> {
  return await ctx.runQuery(internal.onshape.releaseCardData, { releaseId });
}

function shortText(value: string, max: number) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function dolphinUrl(path: string) {
  const base = process.env.SITE_URL;
  return base ? `${base.replace(/\/$/, "")}${path}` : null;
}

function partLine(part: ReleaseCardPart) {
  const name = `*${escapeMrkdwn(part.partNumber || "No number")}*${part.revision ? ` Rev ${escapeMrkdwn(part.revision)}` : ""} ${escapeMrkdwn(shortText(part.name, 60))}${part.quantity > 1 ? ` ×${part.quantity}` : ""}`;
  const steps = part.done ? "✅ made" : part.chain ? escapeMrkdwn(part.chain) : "⚠️ needs a process";
  return `• <${part.onshapeUrl}|${name}> — ${steps}`;
}

/** Splits lines into section blocks under Slack's 3000-character limit. */
function sections(heading: string, lines: string[]) {
  const blocks: Record<string, unknown>[] = [];
  let text = heading;

  for (const line of lines) {
    if (text.length + line.length + 1 > MAX_SECTION_CHARS) {
      blocks.push({ type: "section", text: { type: "mrkdwn", text } });
      text = "";
    }
    text = text ? `${text}\n${line}` : line;
  }

  if (text) blocks.push({ type: "section", text: { type: "mrkdwn", text } });
  return blocks;
}

export function buildReleaseCard(data: CardData) {
  const { release } = data;
  const teamLabel = release.team ? `${release.team} · ` : "";
  const verb = release.isObsoletion ? `🗑 ${teamLabel}Obsoleted in Onshape` : `📦 ${teamLabel}Released in Onshape`;
  const made = data.parts.filter((part) => part.done).length;
  const active = data.parts.filter((part) => !part.done && part.chain.includes("🔵")).length;
  const needsProcess = data.parts.filter((part) => !part.done && !part.chain).length;
  const summary = release.isObsoletion
    ? `${data.parts.length} part${data.parts.length === 1 ? "" : "s"} marked obsolete`
    : [
        `${data.parts.length} part${data.parts.length === 1 ? "" : "s"}`,
        `${made} made`,
        active ? `${active} in progress` : "",
        needsProcess ? `${needsProcess} need a process` : "",
        data.skipped ? `${data.skipped} skipped (no part number)` : "",
      ]
        .filter(Boolean)
        .join(" · ");

  const blocks: Record<string, unknown>[] = [
    { type: "header", text: { type: "plain_text", text: shortText(`${verb}: ${release.name}`, 150) } },
    { type: "context", elements: [{ type: "mrkdwn", text: summary }] },
  ];

  for (const warning of data.warnings.slice(0, 3)) {
    blocks.push({ type: "section", text: { type: "mrkdwn", text: `⚠️ ${escapeMrkdwn(warning)}` } });
  }

  for (const tab of data.tabs.slice(0, MAX_TABS_ON_CARD)) {
    const names = tab.names.slice(0, 3).map(escapeMrkdwn).join(", ");
    const more = tab.names.length > 3 ? ` +${tab.names.length - 3} more` : "";
    const text = `*Which subsystem?* New Onshape tab with ${names}${more}. <${tab.url}|Open tab>`;

    blocks.push(
      data.subsystemChoices.length
        ? {
            type: "section",
            block_id: `tab:${tab.documentId}:${tab.elementId}`,
            text: { type: "mrkdwn", text },
            accessory: {
              type: "static_select",
              action_id: ACTION_RELEASE_TAB,
              placeholder: { type: "plain_text", text: "Pick subsystem" },
              options: data.subsystemChoices.map((choice) => ({
                text: { type: "plain_text", text: shortText(choice.label, 75) },
                value: choice.subsystemId,
              })),
            },
          }
        : { type: "section", text: { type: "mrkdwn", text: `${text}\n_No active season with subsystems in Dolphin Apps yet._` } },
    );
  }

  // Parts grouped under the assembly they were released with.
  const headings = new Map<string, string>();
  for (const assembly of data.assemblies) {
    const label = `${assembly.partNumber ? `${assembly.partNumber} ` : ""}${assembly.name}`;
    headings.set(label, `*🧩 <${assembly.url}|${escapeMrkdwn(label)}>*`);
  }

  const groups = new Map<string, ReleaseCardPart[]>();
  for (const part of data.parts) {
    const key = part.assembly || "";
    groups.set(key, [...(groups.get(key) ?? []), part]);
  }

  for (const [label, heading] of headings) {
    if (!groups.has(label)) blocks.push({ type: "section", text: { type: "mrkdwn", text: `${heading}\n_No parts in this release._` } });
  }

  for (const [label, parts] of groups) {
    const heading = label ? (headings.get(label) ?? `*🧩 ${escapeMrkdwn(label)}*`) : data.assemblies.length ? "*Other parts*" : "";
    blocks.push(...sections(heading, parts.map(partLine)));
  }

  const queueUrl = dolphinUrl("/parts/shop");
  const boardUrl = dolphinUrl("/parts/manufacturing");
  const buttons = [
    queueUrl && { type: "button", action_id: ACTION_RELEASE_LINK, text: { type: "plain_text", text: "Open shop queue" }, url: queueUrl },
    boardUrl && { type: "button", action_id: `${ACTION_RELEASE_LINK}_board`, text: { type: "plain_text", text: "Open shop board" }, url: boardUrl },
  ].filter(Boolean);

  if (buttons.length) blocks.push({ type: "actions", elements: buttons });

  return {
    text: `${verb}: ${release.name} (${summary})`,
    blocks: blocks.slice(0, 50),
  };
}

function slackReady() {
  return !!process.env.SLACK_BOT_TOKEN;
}

export const postReleaseCard = internalAction({
  args: { releaseId: v.id("onshapeReleases") },
  handler: async (ctx, args) => {
    const data = await loadCard(ctx, args.releaseId);

    if (!data) return null;

    // Optional per-team channel (SLACK_RELEASES_CHANNEL_ID_9271), else the shared #releases.
    const channel =
      (data.release.team ? process.env[`SLACK_RELEASES_CHANNEL_ID_${data.release.team}`] : undefined) ??
      process.env.SLACK_RELEASES_CHANNEL_ID;

    if (!slackReady() || !channel) {
      console.log("Skipping #releases card: SLACK_BOT_TOKEN or SLACK_RELEASES_CHANNEL_ID not set.");
      return null;
    }

    if (data.release.slackMessageTs && data.release.slackChannelId) {
      await ctx.runAction(internal.onshapeSlack.refreshReleaseCard, args);
      return null;
    }

    const result = await slackApi("chat.postMessage", { channel, unfurl_links: false, ...buildReleaseCard(data) });

    if (!result.ok) {
      console.error("chat.postMessage (#releases) failed", result.error);
      return null;
    }

    await ctx.runMutation(internal.onshape.saveCardMessage, {
      releaseId: args.releaseId,
      channel: String(result.channel ?? channel),
      ts: String(result.ts ?? ""),
    });
    return null;
  },
});

export const refreshReleaseCard = internalAction({
  args: { releaseId: v.id("onshapeReleases") },
  handler: async (ctx, args) => {
    if (!slackReady()) return null;

    const data = await loadCard(ctx, args.releaseId);

    if (!data?.release.slackChannelId || !data.release.slackMessageTs) {
      return null;
    }

    const result = await slackApi("chat.update", {
      channel: data.release.slackChannelId,
      ts: data.release.slackMessageTs,
      ...buildReleaseCard(data),
    });

    if (!result.ok) {
      console.error("chat.update (#releases) failed", result.error);
    }

    return null;
  },
});

// ---------------------------------------------------------------------------
// Interactions (subsystem picker and link buttons)
// ---------------------------------------------------------------------------

export type ReleaseInteractionPayload = {
  type?: string;
  user?: { id?: string };
  response_url?: string;
  actions?: { action_id?: string; value?: string; block_id?: string; selected_option?: { value?: string } | null }[];
};

async function ephemeral(responseUrl: string | undefined, text: string) {
  if (!responseUrl || !responseUrl.startsWith("https://hooks.slack.com/")) return;

  await fetch(responseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ response_type: "ephemeral", replace_original: false, text }),
  });
}

/** Returns a Response when the payload belongs to a #releases card, else null. */
export async function handleReleaseInteraction(
  ctx: ActionCtx,
  payload: ReleaseInteractionPayload,
): Promise<Response | null> {
  const slackUserId = payload.user?.id;

  if (!slackUserId || payload.type !== "block_actions") return null;

  const action = payload.actions?.[0];
  const actionId = action?.action_id ?? "";

  if (actionId.startsWith(ACTION_RELEASE_LINK)) {
    return new Response(null, { status: 200 });
  }

  if (actionId === ACTION_RELEASE_TAB) {
    const [, documentId = "", elementId = ""] = (action?.block_id ?? "").split(":");

    try {
      await ctx.runMutation(internal.onshape.slackAssignTab, {
        slackUserId,
        documentId,
        elementId,
        subsystemId: action?.selected_option?.value ?? "",
      });
    } catch (error) {
      await ephemeral(payload.response_url, friendlyAttendanceError(error));
    }
    return new Response(null, { status: 200 });
  }

  return null;
}
