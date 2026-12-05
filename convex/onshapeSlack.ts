// #releases cards for Onshape releases: one card per release package with
// Claim / Done / Set process buttons for each part, and a subsystem picker for
// Onshape tabs Dolphin Apps hasn't seen before. Any linked team member can use
// the buttons (Cody's call: shop work can be claimed from anywhere).

import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import type { ProcessModalContext, ReleaseCardData, ReleaseCardPart } from "./lib/onshapeDomain";
import { internalAction } from "./_generated/server";
import { escapeMrkdwn, friendlyAttendanceError, jsonResponse, slackApi } from "./lib/slack";

export const ACTION_RELEASE_CLAIM = "release_claim";
export const ACTION_RELEASE_DONE = "release_done";
export const ACTION_RELEASE_PROCESS = "release_process";
export const ACTION_RELEASE_TAB = "release_tab";
export const ACTION_RELEASE_LINK = "release_link";
export const RELEASE_PROCESS_MODAL = "release_process_modal";

const TOOL_BLOCK = "release_tool";
const TOOL_INPUT = "release_tool_input";
const MATERIAL_BLOCK = "release_material";
const MATERIAL_INPUT = "release_material_input";
const QUANTITY_BLOCK = "release_quantity";
const QUANTITY_INPUT = "release_quantity_input";

const MAX_PARTS_ON_CARD = 18;
const MAX_TABS_ON_CARD = 5;

type CardData = ReleaseCardData;
type CardPart = ReleaseCardPart;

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

function statusLine(part: CardPart) {
  switch (part.status) {
    case "readyForFab":
      return "🟢 Ready to make";
    case "inManufacturing":
      return `🔵 In progress${part.claimedBy ? ` · ${escapeMrkdwn(part.claimedBy)}` : ""}`;
    case "manufactured":
      return `✅ Made${part.madeBy ? ` by ${escapeMrkdwn(part.madeBy)}` : ""}`;
    case "stored":
      return "📦 Made and stored";
    case "onRobot":
      return "🤖 On the robot";
    case "deprecated":
      return "⚪ Obsolete";
    default:
      return "✏️ Back in design";
  }
}

function partBlocks(part: CardPart) {
  const title = `*${escapeMrkdwn(part.partNumber || "No number")}*${part.revision ? ` Rev ${escapeMrkdwn(part.revision)}` : ""} · ${escapeMrkdwn(part.name)}${part.quantity > 1 ? ` ×${part.quantity}` : ""}`;
  const process = [
    part.subsystem ? escapeMrkdwn(part.subsystem) : null,
    part.kind === "assembly" ? "🧩 Assembly" : null,
    part.tool ? `🛠 ${escapeMrkdwn(part.tool)}` : "🛠 _process not set_",
    part.material ? `▦ ${escapeMrkdwn(part.material)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const buttons: Record<string, unknown>[] = [];

  if (part.status === "readyForFab") {
    buttons.push({
      type: "button",
      style: "primary",
      action_id: ACTION_RELEASE_CLAIM,
      value: part.partId,
      text: { type: "plain_text", text: "Claim" },
    });
  }

  if (part.status === "inManufacturing") {
    buttons.push({
      type: "button",
      style: "primary",
      action_id: ACTION_RELEASE_DONE,
      value: part.partId,
      text: { type: "plain_text", text: "Done" },
    });
  }

  if (part.status === "readyForFab" || part.status === "inManufacturing") {
    buttons.push({
      type: "button",
      action_id: ACTION_RELEASE_PROCESS,
      value: part.partId,
      text: { type: "plain_text", text: "Set process" },
    });
  }

  buttons.push({
    type: "button",
    action_id: ACTION_RELEASE_LINK,
    text: { type: "plain_text", text: "Open in Onshape" },
    url: part.onshapeUrl,
  });

  return [
    { type: "section", text: { type: "mrkdwn", text: `${title}\n${process}\n${statusLine(part)}` } },
    { type: "actions", block_id: `part:${part.partId}`, elements: buttons },
  ];
}

export function buildReleaseCard(data: CardData) {
  const { release } = data;
  const teamLabel = release.team ? `${release.team} · ` : "";
  const verb = release.isObsoletion ? `🗑 ${teamLabel}Obsoleted in Onshape` : `📦 ${teamLabel}Released in Onshape`;
  const counts = {
    ready: data.parts.filter((part) => part.status === "readyForFab").length,
    active: data.parts.filter((part) => part.status === "inManufacturing").length,
    made: data.parts.filter((part) => ["manufactured", "stored", "onRobot"].includes(part.status)).length,
  };
  const summary = release.isObsoletion
    ? `${data.parts.length} part${data.parts.length === 1 ? "" : "s"} marked obsolete`
    : `${counts.ready} to make · ${counts.active} in progress · ${counts.made} made`;

  const blocks: Record<string, unknown>[] = [
    { type: "header", text: { type: "plain_text", text: shortText(`${verb}: ${release.name}`, 150) } },
    {
      type: "context",
      elements: [{ type: "mrkdwn", text: `${summary}${data.skipped ? ` · ${data.skipped} skipped (no part number)` : ""}` }],
    },
  ];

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

  for (const part of data.parts.slice(0, MAX_PARTS_ON_CARD)) {
    blocks.push(...partBlocks(part));
  }

  const hidden = data.parts.length - MAX_PARTS_ON_CARD + Math.max(0, data.tabs.length - MAX_TABS_ON_CARD);
  const boardUrl = dolphinUrl("/parts/manufacturing");

  if (hidden > 0) {
    blocks.push({ type: "context", elements: [{ type: "mrkdwn", text: `+${hidden} more in Dolphin Apps.` }] });
  }

  if (boardUrl) {
    blocks.push({
      type: "actions",
      elements: [
        { type: "button", action_id: ACTION_RELEASE_LINK, text: { type: "plain_text", text: "Open shop board" }, url: boardUrl },
      ],
    });
  }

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
// Interactions
// ---------------------------------------------------------------------------

type SelectedOption = { value?: string } | null | undefined;

export type ReleaseInteractionPayload = {
  type?: string;
  trigger_id?: string;
  user?: { id?: string };
  response_url?: string;
  actions?: { action_id?: string; value?: string; block_id?: string; selected_option?: SelectedOption }[];
  view?: {
    callback_id?: string;
    private_metadata?: string;
    state?: {
      values?: Record<string, Record<string, { value?: string | null; selected_option?: SelectedOption }>>;
    };
  };
};

async function ephemeral(responseUrl: string | undefined, text: string) {
  if (!responseUrl || !responseUrl.startsWith("https://hooks.slack.com/")) return;

  await fetch(responseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ response_type: "ephemeral", replace_original: false, text }),
  });
}

function option(id: string, label: string) {
  return { text: { type: "plain_text", text: shortText(label, 75) }, value: id };
}

function selectInput(
  blockId: string,
  actionId: string,
  label: string,
  options: { id: string; label: string }[],
  current: string | null,
) {
  if (!options.length) {
    return {
      type: "context",
      elements: [{ type: "mrkdwn", text: `_No ${label.toLowerCase()} options yet. Add them in Dolphin Apps → Parts → Admin._` }],
    };
  }

  const selected = options.find((entry) => entry.id === current);

  return {
    type: "input",
    block_id: blockId,
    optional: true,
    label: { type: "plain_text", text: label },
    element: {
      type: "static_select",
      action_id: actionId,
      placeholder: { type: "plain_text", text: `Pick ${label.toLowerCase()}` },
      options: options.slice(0, 100).map((entry) => option(entry.id, entry.label)),
      ...(selected ? { initial_option: option(selected.id, selected.label) } : {}),
    },
  };
}

function processModal(context: ProcessModalContext, responseUrl?: string) {
  return {
    type: "modal",
    callback_id: RELEASE_PROCESS_MODAL,
    private_metadata: JSON.stringify({ partId: context.partId, responseUrl }),
    title: { type: "plain_text", text: "Set process" },
    submit: { type: "plain_text", text: "Save" },
    close: { type: "plain_text", text: "Cancel" },
    blocks: [
      { type: "section", text: { type: "mrkdwn", text: `*${escapeMrkdwn(shortText(context.title, 200))}*` } },
      selectInput(TOOL_BLOCK, TOOL_INPUT, "Machine / tool", context.tools, context.toolOptionId),
      selectInput(MATERIAL_BLOCK, MATERIAL_INPUT, "Material", context.materials, context.materialOptionId),
      {
        type: "input",
        block_id: QUANTITY_BLOCK,
        label: { type: "plain_text", text: "Quantity to make" },
        element: {
          type: "number_input",
          action_id: QUANTITY_INPUT,
          is_decimal_allowed: false,
          min_value: "1",
          max_value: "500",
          initial_value: String(context.quantity),
        },
      },
    ],
  };
}

async function loadProcessContext(ctx: ActionCtx, partId: string): Promise<ProcessModalContext | null> {
  return await ctx.runQuery(internal.onshape.processModalContext, { partId });
}

/** Returns a Response when the payload belongs to a #releases card, else null. */
export async function handleReleaseInteraction(
  ctx: ActionCtx,
  payload: ReleaseInteractionPayload,
): Promise<Response | null> {
  const slackUserId = payload.user?.id;

  if (!slackUserId) return null;

  if (payload.type === "block_actions") {
    const action = payload.actions?.[0];
    const actionId = action?.action_id;

    if (actionId === ACTION_RELEASE_LINK) {
      return new Response(null, { status: 200 });
    }

    if (actionId === ACTION_RELEASE_CLAIM || actionId === ACTION_RELEASE_DONE) {
      try {
        const result = await ctx.runMutation(
          actionId === ACTION_RELEASE_CLAIM ? internal.onshape.slackClaim : internal.onshape.slackDone,
          { slackUserId, partId: action?.value ?? "" },
        );
        if (result.message) await ephemeral(payload.response_url, result.message);
      } catch (error) {
        await ephemeral(payload.response_url, friendlyAttendanceError(error));
      }
      return new Response(null, { status: 200 });
    }

    if (actionId === ACTION_RELEASE_PROCESS) {
      const context = await loadProcessContext(ctx, action?.value ?? "");

      if (!context) {
        await ephemeral(payload.response_url, "That part no longer exists.");
      } else if (payload.trigger_id) {
        const result = await slackApi("views.open", {
          trigger_id: payload.trigger_id,
          view: processModal(context, payload.response_url),
        });
        if (!result.ok) console.error("views.open (set process) failed", result.error);
      }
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

  if (payload.type === "view_submission" && payload.view?.callback_id === RELEASE_PROCESS_MODAL) {
    let metadata: { partId?: string; responseUrl?: string } = {};

    try {
      metadata = JSON.parse(payload.view.private_metadata ?? "{}");
    } catch {
      // handled by the mutation
    }

    const values = payload.view.state?.values ?? {};
    const quantityText = values[QUANTITY_BLOCK]?.[QUANTITY_INPUT]?.value ?? "";
    const quantity = Number(quantityText);

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 500) {
      return jsonResponse({ response_action: "errors", errors: { [QUANTITY_BLOCK]: "Enter a whole number from 1 to 500." } });
    }

    try {
      await ctx.runMutation(internal.onshape.slackSetProcess, {
        slackUserId,
        partId: metadata.partId ?? "",
        toolOptionId: values[TOOL_BLOCK]?.[TOOL_INPUT]?.selected_option?.value ?? null,
        materialOptionId: values[MATERIAL_BLOCK]?.[MATERIAL_INPUT]?.selected_option?.value ?? null,
        quantity,
      });
      return jsonResponse({ response_action: "clear" });
    } catch (error) {
      return jsonResponse({
        response_action: "errors",
        errors: { [QUANTITY_BLOCK]: friendlyAttendanceError(error) },
      });
    }
  }

  return null;
}
