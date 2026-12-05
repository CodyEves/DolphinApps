// Slack side of Orders.
//
//   New request  → posted to SLACK_ORDERS_CHANNEL_ID (#purchase-approvals, mentors only)
//                  with Approve / Deny buttons, and a read-only card in #purchase-requests
//   Approve      → both messages update
//   Deny         → asks why in a small form; both update, and the reason goes in the card's thread
//   Mark Placed  → the card shows "Ordered from WCP"
//   Received     → the card shows "Arrived", with a thread reply tagging the requester
//
// Students never get DMs about purchases: everything they see is in #purchase-requests.
//
// Nothing is posted unless SLACK_BOT_TOKEN and the channel IDs are set
// (SLACK_ORDERS_CHANNEL_ID = #purchase-approvals, SLACK_PURCHASE_REQUESTS_CHANNEL_ID = #purchase-requests).
// Only mentors with a trusted Slack link can decide (same rule as time sheet fixes).
//
// The #purchase-requests workflow: its "Send to Dolphin Apps" step (a Slack
// custom workflow step, see slack/manifest.json) saves the form as an order
// request and posts a READ-ONLY card in #purchase-requests: no approve
// buttons, just the request, its status, and a link. The card updates as the
// request is approved, ordered and delivered. Approving only happens in the
// private mentor channel or on the website.

import { v } from "convex/values";

import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { formatMoney, orderPriorityLabels } from "./lib/orderDomain";
import { escapeMrkdwn, friendlyAttendanceError, jsonResponse, siteUrl, slackApi } from "./lib/slack";
import type { Id } from "./_generated/dataModel";
import type { OrderSlackDetails } from "./orderRequests";

export const ACTION_ORDER_APPROVE = "order_approve";
export const ACTION_ORDER_DENY = "order_deny";
export const ORDER_DENY_MODAL = "order_deny_modal";
const DENY_REASON_BLOCK = "order_deny_reason";
const DENY_REASON_INPUT = "order_deny_reason_input";

function ordersUrl(tab?: string, orderRequestId?: string) {
  try {
    const params = new URLSearchParams();
    if (tab) params.set("tab", tab);
    if (orderRequestId) params.set("order", orderRequestId);
    const query = params.toString();
    return `${siteUrl()}/parts/orders${query ? `?${query}` : ""}`;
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

// ---------------------------------------------------------------------------
// Read-only card in #purchase-requests
// ---------------------------------------------------------------------------

function publicStatus(details: OrderSlackDetails) {
  const who = escapeMrkdwn(details.deciderName ?? "a mentor");

  switch (details.status) {
    case "requested":
      return ":hourglass_flowing_sand: Waiting for a mentor";
    case "approved":
      return `:white_check_mark: Approved by ${who}. It goes in the next ${escapeMrkdwn(details.vendor || "vendor")} order.`;
    case "denied":
      return `:x: Not approved by ${who}${details.denialReason ? `: ${escapeMrkdwn(details.denialReason)}` : ""}`;
    case "canceled":
      return ":heavy_minus_sign: Canceled";
    case "ordered":
      return `:package: Ordered${details.orderedVendor ? ` from ${escapeMrkdwn(details.orderedVendor)}` : ""}${details.orderedAt ? ` ${slackDate(details.orderedAt)}` : ""}`;
    case "backordered":
      return `:hourglass: Backordered${details.orderedVendor ? ` at ${escapeMrkdwn(details.orderedVendor)}` : ""}`;
    case "delivered":
      return `:tada: Arrived${details.deliveredAt ? ` ${slackDate(details.deliveredAt)}` : ""}`;
  }
}

function publicBlocks(details: OrderSlackDetails) {
  const requester = requesterTag(details);
  const team = escapeMrkdwn(details.requestedTeam || details.teamNumber);
  const item = details.url
    ? `<${details.url}|${escapeMrkdwn(details.itemName)}>`
    : `*${escapeMrkdwn(details.itemName)}*`;
  const facts = [
    `*Qty:* ${details.quantity}`,
    details.sku ? `*Part #:* ${escapeMrkdwn(details.sku)}` : null,
    details.vendor ? `*Vendor:* ${escapeMrkdwn(details.vendor)}` : null,
    details.estimate > 0 ? `*Est.:* ${formatMoney(details.estimate)}` : null,
  ]
    .filter(Boolean)
    .join("   ");
  const lines = [
    `${requester} from ${team} requested ${item}`,
    facts,
    details.notes ? `*Notes:* ${escapeMrkdwn(details.notes)}` : null,
    details.flags.length > 0 ? `:warning: ${details.flags.map(escapeMrkdwn).join(" · ")}` : null,
  ].filter(Boolean);
  const url = ordersUrl(undefined, details.orderRequestId);

  return [
    { type: "section", text: { type: "mrkdwn", text: lines.join("\n") } },
    {
      type: "context",
      elements: [{ type: "mrkdwn", text: `${publicStatus(details)}   ·   Questions? Reply in this thread.` }],
    },
    ...(url
      ? [
          {
            type: "actions",
            elements: [
              { type: "button", action_id: "order_open", text: { type: "plain_text", text: "Open in Dolphin Apps" }, url },
            ],
          },
        ]
      : []),
  ];
}

/** Rewrites the #purchase-requests card so it shows the current status. */
async function refreshPublicCard(details: OrderSlackDetails) {
  if (!details.publicChannelId || !details.publicMessageTs) {
    return;
  }

  const result = await slackApi("chat.update", {
    channel: details.publicChannelId,
    ts: details.publicMessageTs,
    text: `Purchase request: ${details.quantity} × ${details.itemName} (${details.status})`,
    blocks: publicBlocks(details),
  });

  if (!result.ok) {
    console.error("chat.update (purchase request card) failed", result.error);
  }
}

/**
 * Posts the read-only card in #purchase-requests. `channel` comes from the
 * workflow step; requests made on the website use SLACK_PURCHASE_REQUESTS_CHANNEL_ID.
 */
export const postPublicCard = internalAction({
  args: { orderRequestId: v.id("orderRequests"), channel: v.string() },
  handler: async (ctx, args) => {
    const channel = args.channel || process.env.SLACK_PURCHASE_REQUESTS_CHANNEL_ID || "";
    const order = await details(ctx, args.orderRequestId);

    if (!order || !channel || !process.env.SLACK_BOT_TOKEN) {
      return;
    }

    if (order.publicMessageTs) {
      return;
    }

    const result = await slackApi("chat.postMessage", {
      channel,
      text: `${order.requesterName} from ${order.requestedTeam || order.teamNumber} requested ${order.quantity} × ${order.itemName}`,
      blocks: publicBlocks(order),
      unfurl_links: false,
      unfurl_media: false,
    });

    if (!result.ok) {
      console.error("chat.postMessage (purchase request card) failed", result.error);
      return;
    }

    await ctx.runMutation(internal.orderRequests.savePublicMessage, {
      orderRequestId: args.orderRequestId,
      channel: String(result.channel),
      ts: String(result.ts),
    });
  },
});

/** Re-render both cards after the link lookup filled in vendor or price. */
export const refreshCard = internalAction({
  args: { orderRequestId: v.id("orderRequests") },
  handler: async (ctx, args) => {
    if (!process.env.SLACK_BOT_TOKEN) {
      return;
    }

    const order = await details(ctx, args.orderRequestId);

    if (!order) {
      return;
    }

    await refreshPublicCard(order);

    if (order.slackChannelId && order.slackMessageTs) {
      const updated = await slackApi("chat.update", {
        channel: order.slackChannelId,
        ts: order.slackMessageTs,
        text: `Order request from ${order.requesterName}: ${order.quantity} × ${order.itemName}`,
        blocks: approvalBlocks(order),
      });

      if (!updated.ok) {
        console.error("chat.update (order) failed", updated.error);
      }
    }
  },
});

/** Reply in the #purchase-requests card's thread (students follow requests there, not in DMs). */
async function threadReply(details: OrderSlackDetails, text: string) {
  if (!details.publicChannelId || !details.publicMessageTs) {
    return;
  }

  const result = await slackApi("chat.postMessage", {
    channel: details.publicChannelId,
    thread_ts: details.publicMessageTs,
    text,
    unfurl_links: false,
  });

  if (!result.ok) {
    console.error("thread reply (purchase request) failed", result.error);
  }
}

/** "<@U123>" when we know the requester's Slack account, else their name. */
function requesterTag(details: OrderSlackDetails) {
  const slackUserId = details.requesterSlackUserId ?? details.requesterSlackUserIds[0];
  return slackUserId ? `<@${slackUserId}>` : escapeMrkdwn(details.requesterName);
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

/** After approve / deny / cancel: update the mentor card and the #purchase-requests card. */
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

    await refreshPublicCard(order);

    if (order.status === "denied") {
      await threadReply(
        order,
        `${requesterTag(order)} :x: ${escapeMrkdwn(order.deciderName ?? "A mentor")} didn't approve this.${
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

    for (const orderRequestId of placed.orderRequestIds) {
      const line = await details(ctx, orderRequestId);
      if (line) await refreshPublicCard(line);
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

    await refreshPublicCard(order);
    await threadReply(order, `${requesterTag(order)} :tada: This arrived. Check the shop's receiving shelf.`);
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

// ---------------------------------------------------------------------------
// "Send to Dolphin Apps" custom workflow step (called from slackEvents.ts)
// ---------------------------------------------------------------------------

/** Must match the function's callback_id in slack/manifest.json. */
export const PURCHASE_REQUEST_STEP = "send_purchase_request";

export type FunctionExecutedEvent = {
  type: "function_executed";
  function?: { callback_id?: string };
  function_execution_id?: string;
  workflow_execution_id?: string;
  bot_access_token?: string;
  inputs?: Record<string, unknown>;
};

export function inputText(inputs: Record<string, unknown> | undefined, key: string) {
  const value = inputs?.[key];

  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

/** Completes the step with the workflow's own short-lived token (from the event). */
export async function completeStep(token: string, method: "functions.completeSuccess" | "functions.completeError", body: Record<string, unknown>) {
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });
  const result = (await response.json().catch(() => ({ ok: false, error: `http_${response.status}` }))) as {
    ok: boolean;
    error?: string;
  };

  if (!result.ok) {
    console.error(`${method} failed`, result.error);
  }
}

export async function slackDisplayName(slackUserId: string) {
  try {
    const result = await slackApi("users.info", { user: slackUserId });
    const user = result.user as
      | { real_name?: string; name?: string; profile?: { display_name?: string; real_name?: string } }
      | undefined;
    return user?.profile?.real_name || user?.real_name || user?.profile?.display_name || user?.name || "";
  } catch {
    return "";
  }
}

/**
 * A student submitted the #purchase-requests form. Saves the request (once,
 * even if Slack retries), finishes the workflow step, then posts the
 * read-only card and the mentor approval card (scheduled by createFromWorkflow).
 */
export async function handleWorkflowStep(ctx: ActionCtx, event: FunctionExecutedEvent) {
  const executionId = event.function_execution_id;
  const token = event.bot_access_token;

  if (!executionId || !token) {
    return;
  }

  const inputs = event.inputs;
  const requesterSlackUserId = inputText(inputs, "requester");
  const channel = inputText(inputs, "post_channel") || process.env.SLACK_PURCHASE_REQUESTS_CHANNEL_ID || "";

  try {
    if (!requesterSlackUserId) {
      throw new Error("The step needs the person who submitted the form.");
    }

    const result: { orderRequestId: Id<"orderRequests">; created: boolean } = await ctx.runMutation(
      internal.orderRequests.createFromWorkflow,
      {
        workflowExecutionId: event.workflow_execution_id || executionId,
        requesterSlackUserId,
        requesterName: await slackDisplayName(requesterSlackUserId),
        team: inputText(inputs, "team"),
        item: inputText(inputs, "item"),
        partNumber: inputText(inputs, "part_number"),
        quantity: inputText(inputs, "quantity"),
        link: inputText(inputs, "link"),
        notes: inputText(inputs, "notes"),
        vendor: inputText(inputs, "vendor"),
        costPerItem: inputText(inputs, "cost_per_item"),
        postChannel: channel,
      },
    );

    await completeStep(token, "functions.completeSuccess", {
      function_execution_id: executionId,
      outputs: { request_url: ordersUrl(undefined, result.orderRequestId) ?? "" },
    });

  } catch (error) {
    await completeStep(token, "functions.completeError", {
      function_execution_id: executionId,
      error: friendlyAttendanceError(error),
    });
  }
}
