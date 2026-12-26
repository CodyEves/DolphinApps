// Slack side of the Robot tracker:
//   - one card per CAD check, kept up to date, with thread replies when it's
//     someone's turn
//   - "Mark what I checked": tick checklist items from Slack, onto the same
//     record the website shows
//   - the "Robot" view on the Dolphin Apps Home tab
//   - a morning summary of what's late, blocked and due
//
// Nothing posts until SLACK_CAD_CHECK_CHANNEL_ID / SLACK_ROBOT_CHANNEL_ID are set.

import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { ActionCtx } from "./_generated/server";
import { internalAction } from "./_generated/server";
import type { CheckCard, ReviewForm } from "./cadChecks";
import { escapeMrkdwn, friendlyAttendanceError, jsonResponse, slackApi } from "./lib/slack";
import { CHECKLIST, CHECK_STATUS_LABELS, GATE_LABELS, checklistText, shortDay } from "./lib/robotDomain";
import { checkChannelFor, robotChannelFor, type MorningSummary, type RobotHome, type RobotSubsystem } from "./robot";

export const ACTION_CHECK_CLAIM = "cad_check_claim";
export const ACTION_CHECK_REVIEW = "cad_check_review";
export const ACTION_ROBOT_LINK = "robot_link";
export const ACTION_TASK_DONE = "robot_task_done";
export const CHECK_REVIEW_MODAL = "cad_check_review_modal";

const TICKS_BLOCK = "ticks";
const ISSUE_BLOCK = "issue";
const ISSUE_ITEM_BLOCK = "issue_item";
const THEN_BLOCK = "then";
const INPUT = "value";
const NO_ITEM = "none";

type Block = Record<string, unknown>;

function appUrl(path: string) {
  const base = process.env.SITE_URL;
  return base ? `${base.replace(/\/$/, "")}${path}` : null;
}

function shortText(value: string, max: number) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

const mrkdwn = (text: string) => ({ type: "mrkdwn", text });
const plain = (text: string) => ({ type: "plain_text", text, emoji: true });
/** Names from the app need escaping; <@U123> mentions must be left alone. */
const who = (name: string) => (/^<@[A-Z0-9]+>$/.test(name) ? name : escapeMrkdwn(name));

function linkButton(text: string, url: string | null, index = 0): Block[] {
  return url ? [{ type: "button", action_id: `${ACTION_ROBOT_LINK}_${index}`, text: plain(text), url }] : [];
}

// ---------------------------------------------------------------------------
// CAD check card
// ---------------------------------------------------------------------------

function cardStatus(check: CheckCard) {
  switch (check.status) {
    case "waiting":
      return "🟡 Needs a teammate to check it";
    case "inReview":
      return `🔵 ${check.checker ? who(check.checker) : "Someone"} is checking it`;
    case "changes":
      return `🟠 Changes needed. Back to ${who(check.designer)}`;
    case "signOff":
      return "🟣 Checked. Needs a lead or mentor to sign it off";
    case "approved":
      return `✅ Approved${check.approvedBy ? ` by ${who(check.approvedBy)}` : ""}. Parts can be released`;
    case "canceled":
      return "⚪ Canceled";
    default:
      return CHECK_STATUS_LABELS[check.status];
  }
}

export function checkCard(check: CheckCard) {
  const lines = [
    `*📐 CAD check: ${escapeMrkdwn(check.title)}* · ${escapeMrkdwn(check.subsystem)} · ${check.team}`,
    `Designed by ${who(check.designer)}${check.round > 1 ? ` · round ${check.round}` : ""}`,
    check.notes ? escapeMrkdwn(shortText(check.notes, 400)) : "",
  ].filter(Boolean);
  const checkedBy = check.checkedBy.map((row) => `${escapeMrkdwn(row.name)} (${row.count})`).join(", ");
  const blocks: Block[] = [
    { type: "section", text: mrkdwn(lines.join("\n")) },
    {
      type: "context",
      elements: [
        mrkdwn(cardStatus(check)),
        mrkdwn(`${check.itemsChecked} of ${check.itemCount} items checked${checkedBy ? `: ${checkedBy}` : ""}`),
      ],
    },
  ];

  if (check.openIssues.length && check.status !== "canceled") {
    const shown = check.openIssues.slice(0, 5).map((text) => `• ${escapeMrkdwn(shortText(text, 200))}`);
    const extra = check.openIssues.length - shown.length;
    blocks.push({ type: "section", text: mrkdwn(`*To fix*\n${shown.join("\n")}${extra > 0 ? `\n_and ${extra} more_` : ""}`) });
  }

  const submitted = check.status === "waiting" || check.status === "inReview" || check.status === "signOff";
  const buttons: Block[] = [
    ...(check.status === "waiting" ? [{ type: "button", style: "primary", action_id: ACTION_CHECK_CLAIM, value: check.id, text: plain("I'll check it") }] : []),
    ...(submitted ? [{ type: "button", action_id: ACTION_CHECK_REVIEW, value: check.id, text: plain("Mark what I checked") }] : []),
    ...linkButton("Open check", appUrl(`/robot/checks/${check.id}`), 0),
    ...linkButton("Open in Onshape", check.onshapeUrl, 1),
  ];
  if (buttons.length) blocks.push({ type: "actions", elements: buttons });

  return { text: `CAD check: ${check.title}`, blocks };
}

const turnValidator = v.union(v.literal("submitted"), v.literal("changes"), v.literal("signOff"), v.literal("approved"));

function threadText(check: CheckCard, turn: "submitted" | "changes" | "signOff" | "approved") {
  if (turn === "changes") {
    return `${who(check.designer)}, there ${check.openIssues.length === 1 ? "is 1 thing" : `are ${check.openIssues.length} things`} to fix. Mark each one fixed in Dolphin Apps, then send it back.`;
  }
  if (turn === "signOff") return "Every item is checked. A lead or mentor can sign it off.";
  if (turn === "approved") return `${who(check.designer)}, it's approved. You can release the parts in Onshape.`;
  return check.round > 1 ? `Fixed and ready to check again${check.checker ? `, ${who(check.checker)}` : ""}.` : "";
}

/** Posts the card the first time a check is submitted, and keeps it up to date after that. */
export const syncCheck = internalAction({
  args: { checkId: v.id("cadChecks"), turn: v.optional(turnValidator) },
  handler: async (ctx, args) => {
    if (!process.env.SLACK_BOT_TOKEN) return null;
    const check: CheckCard | null = await ctx.runQuery(internal.cadChecks.cardData, { checkId: args.checkId });
    if (!check) return null;

    if (!check.slackChannelId || !check.slackMessageTs) {
      const channel = checkChannelFor(check.team);
      // Drafts stay private; the first card goes out when it's submitted.
      if (!channel || args.turn !== "submitted") return null;
      const posted = await slackApi("chat.postMessage", { channel, unfurl_links: false, ...checkCard(check) });
      if (posted.ok) {
        await ctx.runMutation(internal.cadChecks.saveCard, {
          checkId: args.checkId,
          channel: String(posted.channel ?? channel),
          ts: String(posted.ts ?? ""),
        });
      } else {
        console.error("chat.postMessage (CAD check) failed", posted.error);
      }
      return null;
    }

    const updated = await slackApi("chat.update", { channel: check.slackChannelId, ts: check.slackMessageTs, ...checkCard(check) });
    if (!updated.ok) console.error("chat.update (CAD check) failed", updated.error);

    const text = args.turn ? threadText(check, args.turn) : "";
    if (text) {
      const reply = await slackApi("chat.postMessage", { channel: check.slackChannelId, thread_ts: check.slackMessageTs, text });
      if (!reply.ok) console.error("chat.postMessage (CAD check thread) failed", reply.error);
    }
    return null;
  },
});

// ---------------------------------------------------------------------------
// "Mark what I checked"
// ---------------------------------------------------------------------------

export function reviewModal(form: ReviewForm) {
  const byKey = new Map(form.items.map((item) => [item.key, item]));
  const failed = form.items.filter((item) => item.result === "fail");
  const finish = form.canApprove ? "Sign it off. Every item has to be checked" : "I'm done. Ready for a lead or mentor";
  const thenOptions = [
    { text: plain("Just save what I checked"), value: "save" },
    { text: plain(finish), value: "pass" },
    { text: plain("Send it back to be fixed"), value: "sendBack" },
  ];
  const itemOptions = [
    { text: plain("Something else"), value: NO_ITEM },
    ...form.items.map((item) => ({ text: plain(shortText(checklistText(item.key), 75)), value: item.key })),
  ];

  return {
    type: "modal",
    callback_id: CHECK_REVIEW_MODAL,
    private_metadata: JSON.stringify({ checkId: form.checkId, had: form.items.filter((item) => item.mine && item.result === "pass").map((item) => item.key) }),
    title: plain("Mark what I checked"),
    submit: plain("Save"),
    close: plain("Cancel"),
    blocks: [
      { type: "section", text: mrkdwn(`*${escapeMrkdwn(form.title)}*\nTick only what you looked at yourself. Your name goes next to it.`) },
      ...CHECKLIST.flatMap((group, index): Block[] => {
        const options = group.items.flatMap((item) => {
          const row = byKey.get(item.key);
          if (!row || (row.result !== "pending" && row.result !== "pass")) return [];
          return [{
            text: plain(shortText(item.text, 75)),
            value: item.key,
            ...(row.others.length ? { description: plain(shortText(`Checked by ${row.others.join(", ")}`, 75)) } : {}),
          }];
        });
        if (!options.length) return [];
        const initial = options.filter((option) => byKey.get(option.value)?.mine);
        return [{
          type: "input",
          block_id: `${TICKS_BLOCK}_${index}`,
          optional: true,
          label: plain(group.group),
          element: { type: "checkboxes", action_id: INPUT, options, ...(initial.length ? { initial_options: initial } : {}) },
        }];
      }),
      ...(failed.length
        ? [{ type: "context", elements: [mrkdwn(`Needs fixing: ${failed.map((item) => escapeMrkdwn(checklistText(item.key))).join("; ")}`)] }]
        : []),
      {
        type: "input",
        block_id: ISSUE_BLOCK,
        optional: true,
        label: plain("Something to fix"),
        element: { type: "plain_text_input", action_id: INPUT, multiline: true, max_length: 500 },
      },
      {
        type: "input",
        block_id: ISSUE_ITEM_BLOCK,
        optional: true,
        label: plain("Which item is that about?"),
        element: { type: "static_select", action_id: INPUT, options: itemOptions, initial_option: itemOptions[0] },
      },
      {
        type: "input",
        block_id: THEN_BLOCK,
        label: plain("Then"),
        element: { type: "radio_buttons", action_id: INPUT, options: thenOptions, initial_option: thenOptions[0] },
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Home tab: Robot view
// ---------------------------------------------------------------------------

function subsystemLine(row: RobotSubsystem) {
  const current = row.gates.find((gate) => gate.current);
  const done = row.gates.filter((gate) => gate.done).length;
  const bar = row.gates.map((gate) => (gate.done ? "■" : gate.late ? "▲" : "□")).join("");
  const count = current?.count ? ` ${current.count.done} of ${current.count.total}` : "";
  const due = current?.dueDate ? ` · ${current.late ? "was due" : "due"} ${shortDay(current.dueDate)}` : "";
  const blocked = row.blockedTasks ? ` · ${row.blockedTasks} blocked` : "";
  return `${bar}  *${escapeMrkdwn(row.name)}* · ${done === row.gates.length ? "On the robot" : `${GATE_LABELS[current!.gate]}${count}${due}`}${blocked}`;
}

function subsystemBlocks(rows: RobotSubsystem[]): Block[] {
  // A section holds 3,000 characters, so long lists are split.
  const blocks: Block[] = [];
  for (let index = 0; index < rows.length; index += 10) {
    blocks.push({ type: "section", text: mrkdwn(rows.slice(index, index + 10).map(subsystemLine).join("\n")) });
  }
  return blocks;
}

export function robotHomeBlocks(robot: RobotHome): Block[] {
  if (!robot) return [];
  const { board, myTasks, myChecks } = robot;
  const blocks: Block[] = [{ type: "section", text: mrkdwn("*Your tasks*") }];

  if (!myTasks.length) blocks.push({ type: "context", elements: [mrkdwn("Nothing assigned to you. Ask your lead, or pick up an open task.")] });
  for (const task of myTasks.slice(0, 10)) {
    const due = task.dueDate ? ` · ${task.late ? ":warning: was due" : "due"} ${shortDay(task.dueDate)}` : "";
    blocks.push({
      type: "section",
      text: mrkdwn(
        `*${escapeMrkdwn(task.title)}*\n${escapeMrkdwn(task.subsystem)}${due}${task.status === "blocked" ? ` · blocked: ${escapeMrkdwn(task.blockedReason)}` : ""}`,
      ),
      accessory: { type: "button", action_id: ACTION_TASK_DONE, value: task.id, text: plain("Done") },
    });
  }

  if (myChecks.length) {
    blocks.push({ type: "divider" }, { type: "section", text: mrkdwn("*CAD checks that need you*") });
    for (const [index, check] of myChecks.slice(0, 8).entries()) {
      const url = appUrl(`/robot/checks/${check.id}`);
      blocks.push({
        type: "section",
        text: mrkdwn(`*${escapeMrkdwn(check.title)}*\n${CHECK_STATUS_LABELS[check.status]} · designed by ${escapeMrkdwn(check.designer)}`),
        ...(url ? { accessory: linkButton("Open check", url, index + 10)[0] } : {}),
      });
    }
  }

  blocks.push({ type: "divider" }, { type: "section", text: mrkdwn(`*Where ${board.team}'s robot is*`) }, ...subsystemBlocks(board.subsystems));
  const url = appUrl("/robot");
  if (url) blocks.push({ type: "context", elements: [mrkdwn(`<${url}|Open the robot tracker>`)] });
  return blocks;
}

// ---------------------------------------------------------------------------
// Morning summary
// ---------------------------------------------------------------------------

/** Null when there's nothing going on (off-season), so the channel stays quiet. */
export function morningMessage({ board, dueTasks }: MorningSummary) {
  const openChecks = board.checks.filter((check) => check.status !== "approved" && check.status !== "draft");
  if (!board.attention.length && !board.tasks.length && !openChecks.length) return null;

  const blocks: Block[] = [{ type: "header", text: plain(`${board.team} robot, ${shortDay(board.today)}`) }, ...subsystemBlocks(board.subsystems)];

  if (board.attention.length) {
    const shown = board.attention.slice(0, 8).map((item) => {
      const url = appUrl(item.path);
      const text = `${escapeMrkdwn(item.subsystem)}: ${escapeMrkdwn(shortText(item.text, 150))}`;
      return `${item.level === "red" ? "🔴" : "🟡"} ${text}${url ? ` · <${url}|open>` : ""}`;
    });
    const extra = board.attention.length - shown.length;
    blocks.push({ type: "divider" }, { type: "section", text: mrkdwn(`*Needs attention*\n${shown.join("\n")}${extra > 0 ? `\n_and ${extra} more_` : ""}`) });
  }

  if (dueTasks.length) {
    const lines = dueTasks.map(
      (task) =>
        `• ${escapeMrkdwn(shortText(task.title, 100))} (${escapeMrkdwn(task.subsystem)})${task.dueDate < board.today ? `, was due ${shortDay(task.dueDate)}` : ""}: ${task.people.map(who).join(", ") || "_nobody on it_"}`,
    );
    // Two sections, so 15 long lines can't pass Slack's 3,000 character limit.
    blocks.push({ type: "divider" }, { type: "section", text: mrkdwn(`*Due today*\n${lines.slice(0, 8).join("\n")}`) });
    if (lines.length > 8) blocks.push({ type: "section", text: mrkdwn(lines.slice(8).join("\n")) });
  }

  const late = board.attention.filter((item) => item.level === "red").length;
  const buttons = linkButton("Open the robot tracker", appUrl("/robot"));
  if (buttons.length) blocks.push({ type: "actions", elements: buttons });
  return { text: `${board.team} robot, ${shortDay(board.today)}${late ? `: ${late} late or blocked` : ""}`, blocks };
}

export const postMorningSummary = internalAction({
  args: { team: v.string() },
  handler: async (ctx, args) => {
    const channel = robotChannelFor(args.team);
    if (!process.env.SLACK_BOT_TOKEN || !channel) return null;
    const data: MorningSummary | null = await ctx.runQuery(internal.robot.morningSummaryData, { team: args.team });
    const message = data ? morningMessage(data) : null;
    if (!message) return null;
    const posted = await slackApi("chat.postMessage", { channel, unfurl_links: false, ...message });
    if (!posted.ok) console.error("chat.postMessage (morning robot summary) failed", posted.error);
    return null;
  },
});

// ---------------------------------------------------------------------------
// Buttons and the form
// ---------------------------------------------------------------------------

type InputState = { value?: string | null; selected_option?: { value?: string } | null; selected_options?: { value?: string }[] };

export type RobotInteractionPayload = {
  type?: string;
  trigger_id?: string;
  user?: { id?: string };
  response_url?: string;
  view?: { callback_id?: string; private_metadata?: string; state?: { values?: Record<string, Record<string, InputState>> } };
  actions?: { action_id?: string; value?: string }[];
};

async function tell(payload: RobotInteractionPayload, text: string) {
  if (payload.response_url?.startsWith("https://hooks.slack.com/")) {
    await fetch(payload.response_url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ response_type: "ephemeral", replace_original: false, text }),
    });
  } else if (payload.trigger_id) {
    await slackApi("views.open", {
      trigger_id: payload.trigger_id,
      view: { type: "modal", title: plain("Robot"), close: plain("OK"), blocks: [{ type: "section", text: mrkdwn(escapeMrkdwn(text)) }] },
    });
  }
}

export async function handleRobotInteraction(ctx: ActionCtx, payload: RobotInteractionPayload): Promise<Response | null> {
  const slackUserId = payload.user?.id;
  if (!slackUserId) return null;
  const ok = () => new Response(null, { status: 200 });

  if (payload.type === "block_actions") {
    const actionId = payload.actions?.[0]?.action_id ?? "";
    const value = payload.actions?.[0]?.value ?? "";
    if (actionId.startsWith(ACTION_ROBOT_LINK)) return ok();

    try {
      if (actionId === ACTION_CHECK_CLAIM) {
        await ctx.runMutation(internal.cadChecks.slackClaim, { slackUserId, checkId: value });
        return ok();
      }
      if (actionId === ACTION_CHECK_REVIEW && payload.trigger_id) {
        const form: ReviewForm = await ctx.runQuery(internal.cadChecks.slackReviewForm, { slackUserId, checkId: value });
        const opened = await slackApi("views.open", { trigger_id: payload.trigger_id, view: reviewModal(form) });
        if (!opened.ok) console.error("views.open (CAD check) failed", opened.error);
        return ok();
      }
      if (actionId === ACTION_TASK_DONE) {
        await ctx.runMutation(internal.robot.slackFinishTask, { slackUserId, taskId: value });
        await ctx.scheduler.runAfter(0, internal.slackHome.publishHome, { slackUserId });
        return ok();
      }
    } catch (error) {
      await tell(payload, friendlyAttendanceError(error));
      return ok();
    }
    return null;
  }

  if (payload.type === "view_submission" && payload.view?.callback_id === CHECK_REVIEW_MODAL) {
    const values = payload.view.state?.values ?? {};
    let checkId = "";
    let had: string[] = [];
    try {
      const metadata = JSON.parse(payload.view.private_metadata ?? "{}") as { checkId?: string; had?: string[] };
      checkId = metadata.checkId ?? "";
      had = metadata.had ?? [];
    } catch {
      // The mutation answers "no longer exists".
    }

    const ticked = Object.entries(values)
      .filter(([blockId]) => blockId.startsWith(`${TICKS_BLOCK}_`))
      .flatMap(([, block]) => (block[INPUT]?.selected_options ?? []).flatMap((option) => (option.value ? [option.value] : [])));
    const issueItem = values[ISSUE_ITEM_BLOCK]?.[INPUT]?.selected_option?.value ?? NO_ITEM;
    const next = values[THEN_BLOCK]?.[INPUT]?.selected_option?.value;

    try {
      await ctx.runMutation(internal.cadChecks.slackReview, {
        slackUserId,
        checkId,
        ticked,
        cleared: had.filter((key) => !ticked.includes(key)),
        issueText: values[ISSUE_BLOCK]?.[INPUT]?.value ?? "",
        issueItem: issueItem === NO_ITEM ? null : issueItem,
        then: next === "pass" || next === "sendBack" ? next : "save",
      });
      return jsonResponse({ response_action: "clear" });
    } catch (error) {
      return jsonResponse({ response_action: "errors", errors: { [THEN_BLOCK]: friendlyAttendanceError(error) } });
    }
  }

  return null;
}
