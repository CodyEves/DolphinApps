// Slack side of Orders.
//
//   New request  → posted to SLACK_ORDERS_CHANNEL_ID with Approve / Deny buttons
//   Approve      → message updates, requester gets a DM
//   Deny         → asks why in a small form, message updates, requester gets a DM with the reason
//   Mark Placed  → each requester gets a DM ("ordered from WCP")
//   Received     → requester gets a DM ("it's here")
//
// Nothing is posted unless SLACK_ORDERS_CHANNEL_ID and SLACK_BOT_TOKEN are set.
// Only mentors with a trusted Slack link can decide (same rule as time sheet fixes).

import { v } from "convex/values";

import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { formatMoney, orderPriorityLabels } from "./lib/orderDomain";
import { escapeMrkdwn, friendlyAttendanceError, jsonResponse, siteUrl, slackApi } from "./lib/slack";
import type { OrderSlackDetails } from "./orderRequests";

export const ACTION_ORDER_APPROVE = "order_approve";
export const ACTION_ORDER_DENY = "order_deny";
export const ORDER_DENY_MODAL = "order_deny_modal";
const DENY_REASON_BLOCK = "order_deny_reason";
const DENY_REASON_INPUT = "order_deny_reason_input";

function ordersUrl(tab?: string) {
  try {
    return `${siteUrl()}/parts/orders${tab ? `?tab=${tab}` : ""}`;
  } catch {
    return undefined;
  }
}

function slackDate(timestamp: number) {
  const fallback = new Date(timestamp).toLocaleDateString("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  return `<!date^${Math.floor(timestamp / 1000)}^{date_short_pretty}|${fallback}>`;
}

function summary(details: OrderSlackDetails) {
  const item = details.url
    ? `<${details.url}|${escapeMrkdwn(details.itemName)}>`
    : `*${escapeMrkdwn(details.itemName)}*`;
  const lines = [
    `*${escapeMrkdwn(details.requesterName)}* (${details.teamNumber}) asks for ${details.quantity} × ${item}`,
    [
      details.vendor ? `*Vendor:* ${escapeMrkdwn(details.vendor)}` : null,
      details.estimate > 0 ? `*Est.:* ${formatMoney(details.estimate)}` : null,
      details.categoryName ? `*Budget:* ${escapeMrkdwn(details.categoryName)}` : null,
    ]
      .filter(Boolean)
      .join("   "),
    [
      details.priority && details.priority !== "normal"
        ? `*Priority:* ${orderPriorityLabels[details.priority]}${details.priority === "blocking" ? " :rotating_light:" : ""}`
        : null,
      details.needBy ? `*Need by:* ${slackDate(details.needBy)}` : null,
    ]
      .filter(Boolean)
      .join("   "),
    details.reason ? `*Why:* ${escapeMrkdwn(details.reason)}` : null,
  ];

  return lines.filter((line) => line && line.length > 0).join("\n");
}

function approvalBlocks(details: OrderSlackDetails) {
  const blocks: Record<string, unknown>[] = [
    { type: "section", text: { type: "mrkdwn", text: summary(details) } },
  ];

  if (details.status === "requested") {
    const url = ordersUrl("approvals");
    blocks.push({
      type: "actions",
      elements: [
        {
          type: "button",
          action_id: ACTION_ORDER_APPROVE,
          style: "primary",
          text: { type: "plain_text", text: "Approve" },
          value: details.orderRequestId,
        },
        {
          type: "button",
          action_id: ACTION_ORDER_DENY,
          style: "danger",
          text: { type: "plain_text", text: "Deny" },
          value: details.orderRequestId,
        },
        ...(url
          ? [{ type: "button", action_id: "order_open", text: { type: "plain_text", text: "Open Orders" }, url }]
          : []),
      ],
    });
  } else {
    const who = escapeMrkdwn(details.deciderName ?? "a mentor");
    const outcome =
      details.status === "denied"
        ? `:x: Denied by ${who}${details.denialReason ? `: _${escapeMrkdwn(details.denialReason)}_` : ""}`
        : details.status === "canceled"
          ? ":heavy_minus_sign: Canceled"
          : `:white_check_mark: Approved by ${who}`;
    blocks.push({ type: "context", elements: [{ type: "mrkdwn", text: outcome }] });
  }

  return blocks;
}

async function dm(slackUserIds: string[], text: string) {
  for (const channel of slackUserIds) {
    const result = await slackApi("chat.postMessage", { channel, text, unfurl_links: false });

    if (!result.ok) {
      console.error("DM (orders) failed", result.error);
    }
  }
}

async function details(ctx: ActionCtx, orderRequestId: OrderSlackDetails["orderRequestId"]) {
  return (await ctx.runQuery(internal.orderRequests.slackDetails, { orderRequestId })) as OrderSlackDetails | null;
}

export const postForApproval = internalAction({
  args: { orderRequestId: v.id("orderRequests") },
  handler: async (ctx, args) => {
    const channel = process.env.SLACK_ORDERS_CHANNEL_ID;

    if (!channel || !process.env.SLACK_BOT_TOKEN) {
      return;
    }

    const order = await details(ctx, args.orderRequestId);

    if (!order || order.status !== "requested") {
      return;
    }

    const result = await slackApi("chat.postMessage", {
      channel,
      text: `Order request from ${order.requesterName}: ${order.quantity} × ${order.itemName}`,
      blocks: approvalBlocks(order),
      unfurl_links: false,
    });

    if (!result.ok) {
      console.error("chat.postMessage (order) failed", result.error);
      return;
    }

    await ctx.runMutation(internal.orderRequests.saveSlackMessage, {
      orderRequestId: args.orderRequestId,
      channel: String(result.channel),
      ts: String(result.ts),
    });
  },
});

/** After approve / deny / cancel: update the channel message and DM the requester. */
export const afterDecision = internalAction({
  args: { orderRequestId: v.id("orderRequests") },
  handler: async (ctx, args) => {
    if (!process.env.SLACK_BOT_TOKEN) {
      return;
    }

    const order = await details(ctx, args.orderRequestId);

    if (!order) {
      return;
    }

    if (order.slackChannelId && order.slackMessageTs) {
      const updated = await slackApi("chat.update", {
        channel: order.slackChannelId,
        ts: order.slackMessageTs,
        text: `Order request from ${order.requesterName}: ${order.status}`,
        blocks: approvalBlocks(order),
      });

      if (!updated.ok) {
        console.error("chat.update (order) failed", updated.error);
      }
    }

    const item = `${order.quantity} × ${order.itemName}`;

    if (order.status === "approved") {
      await dm(
        order.requesterSlackUserIds,
        `:white_check_mark: ${order.deciderName ?? "A mentor"} approved your order request: *${escapeMrkdwn(item)}*. It goes in the next ${escapeMrkdwn(order.vendor || "vendor")} order.`,
      );
    } else if (order.status === "denied") {
      await dm(
        order.requesterSlackUserIds,
        `:x: ${order.deciderName ?? "A mentor"} denied your order request: *${escapeMrkdwn(item)}*.${
          order.denialReason ? `\n> ${escapeMrkdwn(order.denialReason)}` : ""
        }`,
      );
    }
  },
});

export const notifyPlaced = internalAction({
  args: { purchaseOrderId: v.id("purchaseOrders") },
  handler: async (ctx, args) => {
    if (!process.env.SLACK_BOT_TOKEN) {
      return;
    }

    const placed = await ctx.runQuery(internal.orderRequests.purchaseOrderDetails, {
      purchaseOrderId: args.purchaseOrderId,
    });

    if (!placed) {
      return;
    }

    for (const requester of placed.requesters) {
      const items = requester.items.map((item) => `• ${escapeMrkdwn(item)}`).join("\n");
      await dm(
        requester.slackUserIds,
        `:package: ${escapeMrkdwn(placed.placedBy)} ordered your parts from ${escapeMrkdwn(placed.vendor)}:\n${items}`,
      );
    }
  },
});

export const notifyReceived = internalAction({
  args: { orderRequestId: v.id("orderRequests") },
  handler: async (ctx, args) => {
    if (!process.env.SLACK_BOT_TOKEN) {
      return;
    }

    const order = await details(ctx, args.orderRequestId);

    if (!order) {
      return;
    }

    await dm(
      order.requesterSlackUserIds,
      `:tada: Your order arrived: *${escapeMrkdwn(`${order.quantity} × ${order.itemName}`)}*. Check the shop's receiving shelf.`,
    );
  },
});

// ---------------------------------------------------------------------------
// Interactivity (called from slackEvents.ts)
// ---------------------------------------------------------------------------

export type OrderInteractionPayload = {
  type?: string;
  trigger_id?: string;
  user?: { id?: string };
  response_url?: string;
  actions?: { action_id?: string; value?: string }[];
  view?: {
    callback_id?: string;
    private_metadata?: string;
    state?: { values?: Record<string, Record<string, { value?: string | null }>> };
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

function denyModal(orderRequestId: string, responseUrl: string | undefined) {
  return {
    type: "modal",
    callback_id: ORDER_DENY_MODAL,
    private_metadata: JSON.stringify({ orderRequestId, responseUrl }),
    title: { type: "plain_text", text: "Deny order" },
    submit: { type: "plain_text", text: "Deny" },
    close: { type: "plain_text", text: "Cancel" },
    blocks: [
      {
        type: "input",
        block_id: DENY_REASON_BLOCK,
        label: { type: "plain_text", text: "Why? The requester sees this." },
        element: {
          type: "plain_text_input",
          action_id: DENY_REASON_INPUT,
          multiline: true,
          max_length: 500,
          placeholder: { type: "plain_text", text: "We have 6 in the bin under the bandsaw." },
        },
      },
    ],
  };
}

/**
 * Handles Orders buttons and the deny form. Returns a Response when the payload
 * was an Orders interaction, or null so the caller keeps looking.
 */
export async function handleOrderInteraction(
  ctx: ActionCtx,
  payload: OrderInteractionPayload,
): Promise<Response | null> {
  const slackUserId = payload.user?.id;

  if (!slackUserId) {
    return null;
  }

  if (payload.type === "block_actions") {
    const action = payload.actions?.[0];

    if (action?.action_id === "order_open") {
      return new Response(null, { status: 200 });
    }

    if (action?.action_id === ACTION_ORDER_DENY) {
      if (payload.trigger_id) {
        const result = await slackApi("views.open", {
          trigger_id: payload.trigger_id,
          view: denyModal(action.value ?? "", payload.response_url),
        });

        if (!result.ok) {
          console.error("views.open (order deny) failed", result.error);
        }
      }

      return new Response(null, { status: 200 });
    }

    if (action?.action_id === ACTION_ORDER_APPROVE) {
      try {
        const result = await ctx.runMutation(internal.orderRequests.slackDecide, {
          orderRequestId: action.value ?? "",
          reviewerSlackUserId: slackUserId,
          approve: true,
        });

        if (result.alreadyDecided) {
          await ephemeral(payload.response_url, `That request is already ${result.status}.`);
        }
      } catch (error) {
        await ephemeral(payload.response_url, friendlyAttendanceError(error));
      }

      return new Response(null, { status: 200 });
    }

    return null;
  }

  if (payload.type === "view_submission" && payload.view?.callback_id === ORDER_DENY_MODAL) {
    let metadata: { orderRequestId?: string; responseUrl?: string } = {};

    try {
      metadata = JSON.parse(payload.view.private_metadata ?? "{}");
    } catch {
      // handled below
    }

    const reason = payload.view.state?.values?.[DENY_REASON_BLOCK]?.[DENY_REASON_INPUT]?.value?.trim() ?? "";

    try {
      const result = await ctx.runMutation(internal.orderRequests.slackDecide, {
        orderRequestId: metadata.orderRequestId ?? "",
        reviewerSlackUserId: slackUserId,
        approve: false,
        reason,
      });

      if (result.alreadyDecided) {
        await ephemeral(metadata.responseUrl, `That request is already ${result.status}.`);
      }

      return jsonResponse({ response_action: "clear" });
    } catch (error) {
      return jsonResponse({
        response_action: "errors",
        errors: { [DENY_REASON_BLOCK]: friendlyAttendanceError(error) },
      });
    }
  }

  return null;
}
