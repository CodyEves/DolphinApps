// Slack side of the shop queue:
//   - the "Shop Queue" Slack List: a read-only mirror, one row per open job
//     showing its current step (group the List by Machine for per-machine queues)
//   - the "Shop queue" section of the Dolphin Apps Home tab (Claim / Done)
//   - cards in #manufacturing for Manufacturing Request form submissions
//   - the "Add to shop queue" workflow step that feeds the form into the queue

import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { action, internalAction } from "./_generated/server";
import { completeStep, inputText, slackDisplayName, type FunctionExecutedEvent } from "./orderSlack";
import type { JobCardData, QueueStep } from "./shop";
import { escapeMrkdwn, friendlyAttendanceError, jsonResponse, slackApi } from "./lib/slack";
import { stepChain } from "./lib/shopDomain";

export const ACTION_SHOP_CLAIM = "shop_claim";
export const ACTION_SHOP_DONE = "shop_done";
export const ACTION_SHOP_UNCLAIM = "shop_unclaim";
export const ACTION_SHOP_STEPS = "shop_steps";
export const ACTION_SHOP_LINK = "shop_link";
export const SHOP_STEPS_MODAL = "shop_steps_modal";
export const SHOP_JOB_STEP = "add_shop_job";

const STEPS_BLOCK = "shop_steps_block";
const STEPS_INPUT = "shop_steps_input";

type Block = Record<string, unknown>;

function appUrl(path: string) {
  const base = process.env.SITE_URL;
  return base ? `${base.replace(/\/$/, "")}${path}` : null;
}

function shortText(value: string, max: number) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function richText(text: string) {
  return [{ type: "rich_text", elements: [{ type: "rich_text_section", elements: [{ type: "text", text }] }] }];
}

function slugify(label: string) {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "other";
}

// ---------------------------------------------------------------------------
// Shop Queue Slack List
// ---------------------------------------------------------------------------

const COLORS = ["blue", "green", "orange", "purple", "cyan", "pink", "indigo", "brown", "red", "yellow"];

/**
 * Creates the Shop Queue List (admins, from Parts > Admin). Gives
 * SLACK_MANUFACTURING_CHANNEL_ID read access and SLACK_SHOP_QUEUE_EDITOR_IDS
 * (comma-separated user ids) write access so they can add views.
 */
async function createList(ctx: ActionCtx) {
  const { processes } = await ctx.runQuery(internal.shop.listState, {});
  const choices: Record<string, string> = {};
  const used = new Set<string>();

  for (const label of processes) {
    let value = slugify(label);
    while (used.has(value)) value = `${value}-x`;
    used.add(value);
    choices[label] = value;
  }

  const machineChoices = [
    ...Object.entries(choices).map(([label, value], index) => ({ value, label, color: COLORS[index % COLORS.length] })),
    { value: "other", label: "Other", color: "gray" },
    { value: "needs-process", label: "Needs a process", color: "yellow" },
  ];

  const result = await slackApi("slackLists.create", {
    name: "Shop Queue",
    description_blocks: richText(
      "What's ready to make, one row per part showing its current step. Group by Machine for per-machine queues. Claim and finish steps in the Dolphin Apps Home tab; this list updates itself.",
    ),
    schema: [
      { key: "part", name: "Part", type: "text", is_primary_column: true },
      { key: "machine", name: "Machine", type: "select", options: { format: "single_select", choices: machineChoices } },
      {
        key: "status",
        name: "Status",
        type: "select",
        options: {
          format: "single_select",
          choices: [
            { value: "ready", label: "Ready", color: "green" },
            { value: "in_progress", label: "In progress", color: "blue" },
            { value: "needs_process", label: "Needs a process", color: "yellow" },
          ],
        },
      },
      { key: "maker", name: "Maker", type: "user", options: { format: "single_entity" } },
      { key: "qty", name: "Qty", type: "number", options: { precision: 0 } },
      { key: "steps", name: "Steps", type: "text" },
      {
        key: "team",
        name: "Team",
        type: "select",
        options: {
          format: "single_select",
          choices: [
            { value: "5199", label: "5199", color: "blue" },
            { value: "9271", label: "9271", color: "purple" },
          ],
        },
      },
      { key: "subsystem", name: "Subsystem", type: "text" },
      { key: "material", name: "Material", type: "text" },
      { key: "due", name: "Due", type: "date" },
      { key: "onshape", name: "Onshape", type: "link" },
    ],
  });

  if (!result.ok) {
    throw new Error(`Couldn't create the Slack List: ${result.error}. Does the Slack app have lists:write?`);
  }

  const schema = ((result.list_metadata as { schema?: { key: string; id: string }[] } | undefined)?.schema ?? []);
  const columns = Object.fromEntries(schema.map((column) => [column.key, column.id]));
  const listId = String(result.list_id ?? "");
  const channel = process.env.SLACK_MANUFACTURING_CHANNEL_ID;

  if (channel) {
    const access = await slackApi("slackLists.access.set", { list_id: listId, access_level: "read", channel_ids: [channel] });
    if (!access.ok) console.error("slackLists.access.set (channel) failed", access.error);
  }

  const editors = (process.env.SLACK_SHOP_QUEUE_EDITOR_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean);

  if (editors.length) {
    const access = await slackApi("slackLists.access.set", { list_id: listId, access_level: "write", user_ids: editors });
    if (!access.ok) console.error("slackLists.access.set (editors) failed", access.error);
  }

  await ctx.runMutation(internal.shop.saveListState, { listId, columns, choices });
  await ctx.runMutation(internal.shop.clearListRows, {});

  for (const jobId of await ctx.runQuery(internal.shop.openJobIds, {})) {
    await ctx.scheduler.runAfter(0, internal.shopQueueSlack.syncJob, { jobId });
  }

  return { listId };
}

/** Parts > Admin button: create (or re-create) the Shop Queue List. */
export const createShopQueueList = action({
  args: {},
  handler: async (ctx): Promise<{ listId: string }> => {
    await ctx.runQuery(internal.shop.adminCheck, {});
    if (!process.env.SLACK_BOT_TOKEN) throw new Error("SLACK_BOT_TOKEN is not set.");
    return await createList(ctx);
  },
});

function rowFields(
  job: JobCardData,
  columns: Record<string, string>,
  choices: Record<string, string>,
) {
  const current = job.steps.find((step) => step.status !== "done") ?? null;
  const fields: Record<string, unknown>[] = [];
  const add = (key: string, value: Record<string, unknown>) => {
    if (columns[key]) fields.push({ column_id: columns[key], ...value });
  };

  add("part", { rich_text: richText(`${job.title}${job.quantity > 1 ? ` ×${job.quantity}` : ""}`) });
  add("machine", { select: [current ? (choices[current.process] ?? "other") : "needs-process"] });
  add("status", { select: [!current ? "needs_process" : current.status === "inProgress" ? "in_progress" : "ready"] });
  add("maker", { user: current?.claimedBySlackUserId ? [current.claimedBySlackUserId] : [] });
  add("qty", { number: [job.quantity] });
  add("steps", { rich_text: richText(job.steps.length ? stepChain(job.steps) : "No process yet") });
  add("team", { select: [job.team === "9271" ? "9271" : "5199"] });
  add("subsystem", { rich_text: richText(job.subsystem || "—") });
  add("material", { rich_text: richText(job.material || "—") });
  if (job.dueDate) add("due", { date: [job.dueDate] });
  if (job.onshapeUrl) add("onshape", { link: [{ original_url: job.onshapeUrl, display_as_url: false, display_name: "Open in Onshape" }] });

  return fields;
}

/** Brings one job's List row (and its #manufacturing card) up to date. */
export const syncJob = internalAction({
  args: { jobId: v.id("shopJobs"), attempt: v.optional(v.number()) },
  handler: async (ctx, args) => {
    if (!process.env.SLACK_BOT_TOKEN) return null;

    const job = await ctx.runQuery(internal.shop.jobCardData, { jobId: args.jobId });
    if (!job) return null;

    if (job.slackChannelId && job.slackMessageTs) {
      const update = await slackApi("chat.update", { channel: job.slackChannelId, ts: job.slackMessageTs, ...jobCard(job) });
      if (!update.ok) console.error("chat.update (shop job card) failed", update.error);
    }

    const { state } = await ctx.runQuery(internal.shop.listState, {});
    if (!state) return null;

    const retryLater = async () => {
      if ((args.attempt ?? 0) < 5) {
        await ctx.scheduler.runAfter(20_000 * ((args.attempt ?? 0) + 1), internal.shopQueueSlack.syncJob, {
          jobId: args.jobId,
          attempt: (args.attempt ?? 0) + 1,
        });
      }
    };

    if (job.status !== "open") {
      if (job.listRowId) {
        const removed = await slackApi("slackLists.items.delete", { list_id: state.listId, id: job.listRowId });
        if (removed.ok || removed.error === "item_not_found" || removed.error === "invalid_row_id") {
          await ctx.runMutation(internal.shop.saveListRow, { jobId: args.jobId, rowId: null });
        } else if (removed.error === "ratelimited") {
          await retryLater();
        } else {
          console.error("slackLists.items.delete failed", removed.error);
        }
      }
      return null;
    }

    const fields = rowFields(job, state.columns, state.choices);

    if (job.listRowId) {
      const updated = await slackApi("slackLists.items.update", {
        list_id: state.listId,
        cells: fields.map((field) => ({ ...field, row_id: job.listRowId })),
      });

      if (updated.ok) return null;
      if (updated.error === "ratelimited") return await retryLater();
      if (updated.error !== "invalid_row_id" && updated.error !== "item_not_found") {
        console.error("slackLists.items.update failed", updated.error);
        return null;
      }
    }

    const created = await slackApi("slackLists.items.create", { list_id: state.listId, initial_fields: fields });

    if (created.ok) {
      const item = created.item as { id?: string } | undefined;
      if (item?.id) await ctx.runMutation(internal.shop.saveListRow, { jobId: args.jobId, rowId: item.id });
    } else if (created.error === "ratelimited") {
      await retryLater();
    } else {
      console.error("slackLists.items.create failed", created.error);
    }

    return null;
  },
});

// ---------------------------------------------------------------------------
// Home tab section
// ---------------------------------------------------------------------------

export type HomeQueue = {
  mine: QueueStep[];
  ready: QueueStep[];
  inProgressCount: number;
  needsProcess: number;
} | null;

const MAX_MINE = 3;
const MAX_READY = 6;

function stepLine(step: QueueStep) {
  const due = step.dueDate ? ` · due ${step.dueDate.slice(5)}` : "";
  return `*${escapeMrkdwn(shortText(step.title, 60))}*${step.quantity > 1 ? ` ×${step.quantity}` : ""} · ${escapeMrkdwn(step.process)}${step.stepCount > 1 ? ` (${step.order} of ${step.stepCount})` : ""}${due}`;
}

export function shopHomeBlocks(queue: HomeQueue): Block[] {
  if (!queue) return [];

  const blocks: Block[] = [{ type: "section", text: { type: "mrkdwn", text: "*🛠 Shop queue*" } }];

  for (const step of queue.mine.slice(0, MAX_MINE)) {
    blocks.push(
      { type: "section", text: { type: "mrkdwn", text: `🔵 ${stepLine(step)}\n${escapeMrkdwn(step.chain)}` } },
      {
        type: "actions",
        elements: [
          { type: "button", style: "primary", action_id: ACTION_SHOP_DONE, value: step.stepId, text: { type: "plain_text", text: `Done: ${shortText(step.process, 30)}` } },
          { type: "button", action_id: ACTION_SHOP_UNCLAIM, value: step.stepId, text: { type: "plain_text", text: "Hand back" } },
        ],
      },
    );
  }

  if (!queue.ready.length && !queue.mine.length) {
    blocks.push({ type: "context", elements: [{ type: "mrkdwn", text: "Nothing is ready to make right now." }] });
  }

  for (const step of queue.ready.slice(0, MAX_READY)) {
    blocks.push({
      type: "section",
      text: { type: "mrkdwn", text: `🟢 ${stepLine(step)}` },
      accessory: { type: "button", action_id: ACTION_SHOP_CLAIM, value: step.stepId, text: { type: "plain_text", text: "Claim" } },
    });
  }

  const extras = [
    queue.ready.length > MAX_READY ? `${queue.ready.length - MAX_READY} more ready` : "",
    queue.inProgressCount ? `${queue.inProgressCount} in progress` : "",
    queue.needsProcess ? `${queue.needsProcess} need a process` : "",
  ].filter(Boolean);
  const shopUrl = appUrl("/parts/shop");

  if (extras.length || shopUrl) {
    blocks.push({
      type: "context",
      elements: [
        {
          type: "mrkdwn",
          text: `${extras.join(" · ")}${extras.length && shopUrl ? " · " : ""}${shopUrl ? `<${shopUrl}|Open the shop queue>` : ""}`,
        },
      ],
    });
  }

  return blocks;
}

// ---------------------------------------------------------------------------
// #manufacturing cards for form requests
// ---------------------------------------------------------------------------

export function jobCard(job: JobCardData) {
  const current = job.steps.find((step) => step.status !== "done") ?? null;
  const requester = job.requesterSlackUserId ? `<@${job.requesterSlackUserId}>` : escapeMrkdwn(job.requesterName || "someone");
  const lines = [
    `*🛠 ${escapeMrkdwn(job.title)}*${job.quantity > 1 ? ` ×${job.quantity}` : ""} · ${job.team}`,
    `Requested by ${requester}${job.dueDate ? ` · Due ${job.dueDate}` : ""}`,
    job.notes ? escapeMrkdwn(shortText(job.notes, 500)) : "",
  ].filter(Boolean);

  let statusLine: string;

  if (job.status === "done") {
    const last = job.steps[job.steps.length - 1];
    statusLine = `✅ Made${last?.claimedBySlackUserId ? ` by <@${last.claimedBySlackUserId}>` : ""}`;
  } else if (job.status === "canceled") {
    statusLine = "⚪ Canceled";
  } else if (current?.status === "inProgress") {
    statusLine = `🔵 ${escapeMrkdwn(current.process)}: ${current.claimedBySlackUserId ? `<@${current.claimedBySlackUserId}>` : "in progress"}`;
  } else {
    statusLine = current ? `🟢 Ready: ${escapeMrkdwn(current.process)}` : "Needs a process";
  }

  const buttons: Block[] = [];

  if (job.status === "open" && current) {
    if (current.status === "ready") {
      buttons.push(
        { type: "button", style: "primary", action_id: ACTION_SHOP_CLAIM, value: current.stepId, text: { type: "plain_text", text: "I'll make this" } },
      );
    } else if (current.status === "inProgress") {
      buttons.push(
        { type: "button", style: "primary", action_id: ACTION_SHOP_DONE, value: current.stepId, text: { type: "plain_text", text: `Done: ${shortText(current.process, 30)}` } },
        { type: "button", action_id: ACTION_SHOP_UNCLAIM, value: current.stepId, text: { type: "plain_text", text: "Hand back" } },
      );
    }
  }

  if (job.status === "open") {
    buttons.push({ type: "button", action_id: ACTION_SHOP_STEPS, value: job.jobId, text: { type: "plain_text", text: "Set steps" } });
  }

  if (job.onshapeUrl) {
    buttons.push({ type: "button", action_id: ACTION_SHOP_LINK, url: job.onshapeUrl, text: { type: "plain_text", text: "Open in Onshape" } });
  }

  const blocks: Block[] = [
    { type: "section", text: { type: "mrkdwn", text: lines.join("\n") } },
    {
      type: "context",
      elements: [{ type: "mrkdwn", text: `${statusLine}${job.steps.length > 1 ? ` · ${escapeMrkdwn(stepChain(job.steps))}` : ""}` }],
    },
  ];

  if (buttons.length) blocks.push({ type: "actions", elements: buttons });

  return { text: `Manufacturing request: ${job.title}`, blocks };
}

export const postJobCard = internalAction({
  args: { jobId: v.id("shopJobs"), channel: v.string() },
  handler: async (ctx, args) => {
    if (!process.env.SLACK_BOT_TOKEN) return null;
    const job = await ctx.runQuery(internal.shop.jobCardData, { jobId: args.jobId });
    if (!job || job.slackMessageTs) return null;

    const result = await slackApi("chat.postMessage", { channel: args.channel, unfurl_links: false, ...jobCard(job) });

    if (result.ok) {
      await ctx.runMutation(internal.shop.saveJobCard, {
        jobId: args.jobId,
        channel: String(result.channel ?? args.channel),
        ts: String(result.ts ?? ""),
      });
    } else {
      console.error("chat.postMessage (shop job card) failed", result.error);
    }

    return null;
  },
});

// ---------------------------------------------------------------------------
// Buttons and the "Set steps" form
// ---------------------------------------------------------------------------

export type ShopInteractionPayload = {
  type?: string;
  trigger_id?: string;
  user?: { id?: string };
  response_url?: string;
  container?: { type?: string };
  view?: {
    type?: string;
    callback_id?: string;
    private_metadata?: string;
    state?: { values?: Record<string, Record<string, { value?: string | null }>> };
  };
  actions?: { action_id?: string; value?: string }[];
};

function messageModal(title: string, text: string) {
  return {
    type: "modal",
    title: { type: "plain_text", text: shortText(title, 24) },
    close: { type: "plain_text", text: "OK" },
    blocks: [{ type: "section", text: { type: "mrkdwn", text } }],
  };
}

async function tell(payload: ShopInteractionPayload, text: string) {
  if (payload.response_url?.startsWith("https://hooks.slack.com/")) {
    await fetch(payload.response_url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ response_type: "ephemeral", replace_original: false, text }),
    });
  } else if (payload.trigger_id) {
    await slackApi("views.open", { trigger_id: payload.trigger_id, view: messageModal("Shop queue", text) });
  }
}

function stepsModal(jobId: string, title: string, current: string) {
  return {
    type: "modal",
    callback_id: SHOP_STEPS_MODAL,
    private_metadata: JSON.stringify({ jobId }),
    title: { type: "plain_text", text: "Set steps" },
    submit: { type: "plain_text", text: "Save" },
    close: { type: "plain_text", text: "Cancel" },
    blocks: [
      { type: "section", text: { type: "mrkdwn", text: `*${escapeMrkdwn(shortText(title, 200))}*` } },
      {
        type: "input",
        block_id: STEPS_BLOCK,
        label: { type: "plain_text", text: "Steps, in order" },
        hint: { type: "plain_text", text: "Example: Router -> Deburr -> Tap. Finished steps are kept." },
        element: {
          type: "plain_text_input",
          action_id: STEPS_INPUT,
          max_length: 300,
          ...(current ? { initial_value: current } : {}),
        },
      },
    ],
  };
}

export async function handleShopInteraction(ctx: ActionCtx, payload: ShopInteractionPayload): Promise<Response | null> {
  const slackUserId = payload.user?.id;
  if (!slackUserId) return null;

  const fromHome = payload.container?.type === "view" && payload.view?.type === "home";
  const refreshHome = async () => {
    if (fromHome) await ctx.scheduler.runAfter(0, internal.slackHome.publishHome, { slackUserId });
  };

  if (payload.type === "block_actions") {
    const action = payload.actions?.[0];
    const actionId = action?.action_id;

    if (actionId === ACTION_SHOP_LINK) return new Response(null, { status: 200 });

    const mutations = {
      [ACTION_SHOP_CLAIM]: internal.shop.slackClaimStep,
      [ACTION_SHOP_DONE]: internal.shop.slackFinishStep,
      [ACTION_SHOP_UNCLAIM]: internal.shop.slackUnclaimStep,
    } as const;

    if (actionId === ACTION_SHOP_CLAIM || actionId === ACTION_SHOP_DONE || actionId === ACTION_SHOP_UNCLAIM) {
      try {
        const result = await ctx.runMutation(mutations[actionId], { slackUserId, stepId: action?.value ?? "" });
        if (result.message) await tell(payload, result.message);
      } catch (error) {
        await tell(payload, friendlyAttendanceError(error));
      }
      await refreshHome();
      return new Response(null, { status: 200 });
    }

    if (actionId === ACTION_SHOP_STEPS && payload.trigger_id) {
      const job = await ctx.runQuery(internal.shop.jobCardData, { jobId: (action?.value ?? "") as Id<"shopJobs"> }).catch(() => null);

      if (!job) {
        await tell(payload, "That job no longer exists.");
      } else {
        const remaining = job.steps.filter((step) => step.status !== "done").map((step) => step.process).join(" -> ");
        const result = await slackApi("views.open", {
          trigger_id: payload.trigger_id,
          view: stepsModal(job.jobId, job.title, remaining === "Make" ? "" : remaining),
        });
        if (!result.ok) console.error("views.open (set steps) failed", result.error);
      }
      return new Response(null, { status: 200 });
    }

    return null;
  }

  if (payload.type === "view_submission" && payload.view?.callback_id === SHOP_STEPS_MODAL) {
    let jobId = "";
    try {
      jobId = JSON.parse(payload.view.private_metadata ?? "{}").jobId ?? "";
    } catch {
      // handled by the mutation
    }

    try {
      await ctx.runMutation(internal.shop.slackSetSteps, {
        slackUserId,
        jobId,
        process: payload.view.state?.values?.[STEPS_BLOCK]?.[STEPS_INPUT]?.value ?? "",
      });
      return jsonResponse({ response_action: "clear" });
    } catch (error) {
      return jsonResponse({ response_action: "errors", errors: { [STEPS_BLOCK]: friendlyAttendanceError(error) } });
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Workflow step: "Add to shop queue" (Manufacturing Request form)
// ---------------------------------------------------------------------------

export async function handleShopWorkflowStep(ctx: ActionCtx, event: FunctionExecutedEvent) {
  const executionId = event.function_execution_id;
  const token = event.bot_access_token;
  if (!executionId || !token) return;

  const inputs = event.inputs;
  const requesterSlackUserId = inputText(inputs, "requester");

  try {
    if (!requesterSlackUserId) throw new Error("The step needs the person who submitted the form.");

    const result: { jobId: Id<"shopJobs">; created: boolean } = await ctx.runMutation(internal.shop.createJobFromRequest, {
      workflowExecutionId: event.workflow_execution_id || executionId,
      requesterSlackUserId,
      requesterName: await slackDisplayName(requesterSlackUserId),
      item: inputText(inputs, "item"),
      team: inputText(inputs, "team"),
      quantity: inputText(inputs, "quantity"),
      dueDate: inputText(inputs, "due_date"),
      process: inputText(inputs, "process"),
      notes: inputText(inputs, "notes"),
      postChannel: inputText(inputs, "post_channel") || process.env.SLACK_MANUFACTURING_CHANNEL_ID || "",
    });

    await completeStep(token, "functions.completeSuccess", {
      function_execution_id: executionId,
      outputs: { job_url: appUrl(`/parts/shop?job=${result.jobId}`) ?? "" },
    });
  } catch (error) {
    await completeStep(token, "functions.completeError", {
      function_execution_id: executionId,
      error: friendlyAttendanceError(error),
    });
  }
}
