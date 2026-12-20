// Slack side of shop plans and nightly wrap-ups (data lives in convex/shopComms.ts):
//   - the plan modal (about when you'll get there each shop day, this week and
//     next, + your subsystem; links to Shop > My plan for the rest of the season)
//   - the pinnable "Plan my days" message for #shop-today
//   - the wrap-up modal, and the wrap-up post in the nightly updates channel
//   - the evening wrap-up reminder DM and the weekly check-in DM

import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { action, internalAction } from "./_generated/server";
import { escapeMrkdwn, friendlyAttendanceError, jsonResponse, slackApi } from "./lib/slack";
import { arrivalOptions, DEFAULT_SHOP_START } from "./lib/shopPlanTimes";
import { dayLabel, planPageUrl, type DayChoice, type PlanData, type WrapupContext } from "./shopComms";

export const ACTION_PLAN_OPEN = "shop_plan_open";
export const ACTION_WRAPUP_OPEN = "shop_wrapup_open";
export const PLAN_MODAL = "shop_plan_modal";
export const WRAPUP_MODAL = "shop_wrapup_modal";

const PLAN_SUBSYSTEM_BLOCK = "plan_subsystem_block";
const PLAN_SUBSYSTEM_INPUT = "plan_subsystem";
/** One select per day: block id is this prefix + the day key. */
const PLAN_DAY_BLOCK_PREFIX = "plan_day_";
const PLAN_DAY_INPUT = "plan_day";
const NOT_COMING = "no";
const NO_SUBSYSTEM = "none";

const WRAPUP_SUBSYSTEM_BLOCK = "wrapup_subsystem_block";
const WRAPUP_SUBSYSTEM_INPUT = "wrapup_subsystem";
const WRAPUP_PEOPLE_BLOCK = "wrapup_people_block";
const WRAPUP_PEOPLE_INPUT = "wrapup_people";
const WRAPUP_DONE_BLOCK = "wrapup_done_block";
const WRAPUP_NEXT_BLOCK = "wrapup_next_block";
const WRAPUP_NEEDS_BLOCK = "wrapup_needs_block";
const WRAPUP_TEXT_INPUT = "wrapup_text";

type Block = Record<string, unknown>;

const plain = (text: string) => ({ type: "plain_text", text: text.slice(0, 150) });
const mrkdwn = (text: string) => ({ type: "mrkdwn", text });

function option(text: string, value: string) {
  return { text: plain(text.slice(0, 75)), value };
}

// ---------------------------------------------------------------------------
// Modals
// ---------------------------------------------------------------------------

function daySelect(day: string, startMinutes: number, choice: DayChoice | undefined): Block {
  const options = [
    ...arrivalOptions(startMinutes).map((item) => option(item.label, String(item.minutes))),
    option("Not coming", NOT_COMING),
  ];
  const initial = choice === undefined ? undefined : options.find((item) => item.value === String(choice));

  return {
    type: "input",
    block_id: `${PLAN_DAY_BLOCK_PREFIX}${day}`,
    optional: true,
    label: plain(dayLabel(day)),
    element: {
      type: "static_select",
      action_id: PLAN_DAY_INPUT,
      placeholder: plain("When will you get there?"),
      options,
      ...(initial ? { initial_option: initial } : {}),
    },
  };
}

function weekBlocks(data: PlanData, week: { label: string; days: string[] }): Block[] {
  if (week.days.length === 0) return [];

  return [
    { type: "header", text: plain(week.label) },
    ...week.days.map((day) => daySelect(day, data.starts[day] ?? DEFAULT_SHOP_START, data.choices[day])),
  ];
}

export function buildPlanModal(data: PlanData) {
  const blocks: Block[] = [
    {
      type: "section",
      text: mrkdwn(
        "For each shop day, pick about when you'll get there, or *Not coming*. Your subsystem sees who to expect, and the plan for tonight posts in #shop-today before shop opens.",
      ),
    },
  ];

  if (data.subsystems.length > 0) {
    const options = [
      ...data.subsystems.map((row) => option(row.name, row.id)),
      option("Not on a subsystem", NO_SUBSYSTEM),
    ];
    const initial = options.find((item) => item.value === (data.mySubsystemId ?? NO_SUBSYSTEM));

    blocks.push({
      type: "input",
      block_id: PLAN_SUBSYSTEM_BLOCK,
      label: plain("My subsystem"),
      hint: plain("You're listed under it in #shop-today, and wrap-up reminders go to your subsystem."),
      element: {
        type: "static_select",
        action_id: PLAN_SUBSYSTEM_INPUT,
        options,
        ...(initial ? { initial_option: initial } : {}),
      },
    });
  }

  blocks.push(...weekBlocks(data, data.thisWeek), ...weekBlocks(data, data.nextWeek));

  if (data.thisWeek.days.length === 0 && data.nextWeek.days.length === 0) {
    blocks.push({ type: "section", text: mrkdwn("_No shop days are scheduled in the next two weeks._") });
  }

  blocks.push(
    { type: "divider" },
    {
      type: "section",
      text: mrkdwn(":spiral_calendar_pad: *Know the weeks after that?* Fill in the rest of the season on the website."),
      accessory: {
        type: "button",
        action_id: "shop_plan_season_link",
        url: data.planUrl,
        text: plain("Plan the season"),
      },
    },
  );

  return {
    type: "modal",
    callback_id: PLAN_MODAL,
    private_metadata: JSON.stringify({ days: [...data.thisWeek.days, ...data.nextWeek.days] }),
    title: plain("Plan my shop days"),
    submit: plain("Save"),
    close: plain("Cancel"),
    blocks,
  };
}

function textInput(blockId: string, label: string, placeholder: string, optional = false): Block {
  return {
    type: "input",
    block_id: blockId,
    optional,
    label: plain(label),
    element: {
      type: "plain_text_input",
      action_id: WRAPUP_TEXT_INPUT,
      multiline: true,
      max_length: 1500,
      placeholder: plain(placeholder),
    },
  };
}

export function buildWrapupModal(context: WrapupContext) {
  const options = context.subsystems.map((row) => option(row.posted ? `${row.name} (posted already)` : row.name, row.id));
  const initial = options.find((item) => item.value === context.defaultSubsystemId);

  return {
    type: "modal",
    callback_id: WRAPUP_MODAL,
    private_metadata: JSON.stringify({ dayKey: context.dayKey }),
    title: plain("Tonight's wrap-up"),
    submit: plain("Post"),
    close: plain("Cancel"),
    blocks: [
      {
        type: "context",
        elements: [
          mrkdwn(
            `${dayLabel(context.dayKey)} · posts to the ${context.team} nightly updates channel so anyone who missed tonight knows where things stand.`,
          ),
        ],
      },
      {
        type: "input",
        block_id: WRAPUP_SUBSYSTEM_BLOCK,
        label: plain("Subsystem"),
        element: {
          type: "static_select",
          action_id: WRAPUP_SUBSYSTEM_INPUT,
          options,
          ...(initial ? { initial_option: initial } : {}),
        },
      },
      {
        type: "input",
        block_id: WRAPUP_PEOPLE_BLOCK,
        label: plain("Who was here"),
        element: {
          type: "multi_users_select",
          action_id: WRAPUP_PEOPLE_INPUT,
          initial_users: context.suggestedPeople,
        },
      },
      textInput(WRAPUP_DONE_BLOCK, "What got done", "Finished the intake side plates, tested the roller with the new belt..."),
      textInput(WRAPUP_NEXT_BLOCK, "What's next, and who's doing it", "Ana: mount the motor. Raj: re-cut the polycarb guard..."),
      textInput(WRAPUP_NEEDS_BLOCK, "Blocked on, or parts you need?", "Waiting on 3/8 bearings (ordered Mon)...", true),
    ],
  };
}

function messageModal(title: string, text: string) {
  return {
    type: "modal",
    title: plain(title.slice(0, 24)),
    close: plain("OK"),
    blocks: [{ type: "section", text: mrkdwn(text) }],
  };
}

// ---------------------------------------------------------------------------
// Interactions (called from convex/slackEvents.ts)
// ---------------------------------------------------------------------------

type StateValue = {
  value?: string | null;
  selected_option?: { value?: string } | null;
  selected_options?: { value?: string }[] | null;
  selected_users?: string[] | null;
};

export type ShopCommsInteractionPayload = {
  type?: string;
  trigger_id?: string;
  user?: { id?: string };
  container?: { type?: string };
  actions?: { action_id?: string; value?: string }[];
  view?: {
    type?: string;
    callback_id?: string;
    private_metadata?: string;
    state?: { values?: Record<string, Record<string, StateValue>> };
  };
};

function metadata<T>(payload: ShopCommsInteractionPayload): Partial<T> {
  try {
    return JSON.parse(payload.view?.private_metadata ?? "{}") as Partial<T>;
  } catch {
    return {};
  }
}

async function openModal(triggerId: string, view: unknown, label: string) {
  const result = await slackApi("views.open", { trigger_id: triggerId, view });
  if (!result.ok) console.error(`views.open (${label}) failed`, result.error, result);
}

export async function handleShopCommsInteraction(
  ctx: ActionCtx,
  payload: ShopCommsInteractionPayload,
): Promise<Response | null> {
  const slackUserId = payload.user?.id;
  if (!slackUserId) return null;

  if (payload.type === "block_actions") {
    const action = payload.actions?.[0];
    const actionId = action?.action_id;

    if ((actionId !== ACTION_PLAN_OPEN && actionId !== ACTION_WRAPUP_OPEN) || !payload.trigger_id) {
      return null;
    }

    try {
      if (actionId === ACTION_PLAN_OPEN) {
        const data = await ctx.runQuery(internal.shopComms.slackPlanData, { slackUserId });
        await openModal(
          payload.trigger_id,
          data ? buildPlanModal(data) : messageModal("Shop plans", friendlyAttendanceError(new Error("SLACK_LINK_REQUIRED"))),
          "shop plan",
        );
      } else {
        const context = await ctx.runQuery(internal.shopComms.slackWrapupContext, {
          slackUserId,
          subsystemId: action?.value || undefined,
        });
        await openModal(
          payload.trigger_id,
          context.channelSet
            ? buildWrapupModal(context)
            : messageModal(
                "Tonight's wrap-up",
                `No nightly updates channel is set for ${context.team} yet. A mentor can set it on the Shop page, Plans tab.`,
              ),
          "wrap-up",
        );
      }
    } catch (error) {
      await openModal(payload.trigger_id, messageModal("Shop plans", friendlyAttendanceError(error)), "shop plans error");
    }

    return new Response(null, { status: 200 });
  }

  if (payload.type !== "view_submission") return null;

  const values = payload.view?.state?.values ?? {};
  const refreshHome = () => ctx.scheduler.runAfter(0, internal.slackHome.publishHome, { slackUserId });

  if (payload.view?.callback_id === PLAN_MODAL) {
    const shown = metadata<{ days: string[] }>(payload).days ?? [];
    const entries = shown.map((dayKey) => {
      const value = values[`${PLAN_DAY_BLOCK_PREFIX}${dayKey}`]?.[PLAN_DAY_INPUT]?.selected_option?.value;
      const choice: DayChoice | null = !value ? null : value === NOT_COMING ? "no" : Number(value);
      return { dayKey, choice: typeof choice === "number" && !Number.isFinite(choice) ? null : choice };
    });
    const subsystemValue = values[PLAN_SUBSYSTEM_BLOCK]?.[PLAN_SUBSYSTEM_INPUT]?.selected_option?.value;

    try {
      await ctx.runMutation(internal.shopComms.slackSavePlan, {
        slackUserId,
        entries,
        subsystemId: subsystemValue === undefined ? undefined : subsystemValue === NO_SUBSYSTEM ? "" : subsystemValue,
      });
      await refreshHome();
      return jsonResponse({ response_action: "clear" });
    } catch (error) {
      const blockId = values[PLAN_SUBSYSTEM_BLOCK] ? PLAN_SUBSYSTEM_BLOCK : Object.keys(values)[0];
      return blockId
        ? jsonResponse({ response_action: "errors", errors: { [blockId]: friendlyAttendanceError(error) } })
        : jsonResponse({ response_action: "update", view: messageModal("Shop plans", friendlyAttendanceError(error)) });
    }
  }

  if (payload.view?.callback_id === WRAPUP_MODAL) {
    const text = (blockId: string) => values[blockId]?.[WRAPUP_TEXT_INPUT]?.value ?? "";

    try {
      await ctx.runMutation(internal.shopComms.slackRecordWrapup, {
        slackUserId,
        dayKey: metadata<{ dayKey: string }>(payload).dayKey ?? "",
        subsystemId: values[WRAPUP_SUBSYSTEM_BLOCK]?.[WRAPUP_SUBSYSTEM_INPUT]?.selected_option?.value ?? "",
        presentSlackUserIds: values[WRAPUP_PEOPLE_BLOCK]?.[WRAPUP_PEOPLE_INPUT]?.selected_users ?? [],
        progress: text(WRAPUP_DONE_BLOCK),
        nextSteps: text(WRAPUP_NEXT_BLOCK),
        needs: text(WRAPUP_NEEDS_BLOCK),
      });
      await refreshHome();
      return jsonResponse({
        response_action: "update",
        view: messageModal("Wrap-up posted", "Thanks! It's in the nightly updates channel. Add photos as a reply in its thread."),
      });
    } catch (error) {
      return jsonResponse({
        response_action: "errors",
        errors: { [WRAPUP_SUBSYSTEM_BLOCK]: friendlyAttendanceError(error) },
      });
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Posting and DMs
// ---------------------------------------------------------------------------

export const postWrapup = internalAction({
  args: { wrapupId: v.id("subsystemWrapups") },
  handler: async (ctx, args) => {
    const wrapup = await ctx.runQuery(internal.shopComms.wrapupForPost, { wrapupId: args.wrapupId });
    if (!wrapup?.slackChannelId) return { posted: false };

    const people = wrapup.presentSlackUserIds.map((id) => `<@${id}>`).join(", ");
    const heading = `${wrapup.threadTs ? "Update: " : ""}${wrapup.subsystemName} · ${wrapup.dayLabel}`;
    const blocks: Block[] = [
      { type: "header", text: plain(heading) },
      { type: "section", text: mrkdwn(`*Here:* ${people}`) },
      { type: "section", text: mrkdwn(`*What got done*\n${escapeMrkdwn(wrapup.progress)}`) },
      { type: "section", text: mrkdwn(`*Next steps*\n${escapeMrkdwn(wrapup.nextSteps)}`) },
    ];

    if (wrapup.needs) {
      blocks.push({ type: "section", text: mrkdwn(`*Blocked on / needs*\n${escapeMrkdwn(wrapup.needs)}`) });
    }

    blocks.push({
      type: "context",
      elements: [mrkdwn(`Posted by <@${wrapup.postedBySlackUserId}> from Dolphin Apps · add photos in the thread`)],
    });

    const result = await slackApi("chat.postMessage", {
      channel: wrapup.slackChannelId,
      text: `${heading}: ${wrapup.progress.slice(0, 200)}`,
      blocks,
      unfurl_links: false,
      ...(wrapup.threadTs ? { thread_ts: wrapup.threadTs, reply_broadcast: false } : {}),
    });

    if (!result.ok || typeof result.ts !== "string") {
      console.error("chat.postMessage (wrap-up) failed", result.error, result);
      await slackApi("chat.postMessage", {
        channel: wrapup.postedBySlackUserId,
        text: `Your ${wrapup.subsystemName} wrap-up was saved but couldn't be posted (${result.error ?? "unknown error"}). Let a mentor know.`,
      });
      return { posted: false };
    }

    const link = await slackApi("chat.getPermalink", { channel: wrapup.slackChannelId, message_ts: result.ts });
    await ctx.runMutation(internal.shopComms.setWrapupMessage, {
      wrapupId: args.wrapupId,
      ts: wrapup.threadTs ?? result.ts,
      permalink: link.ok && typeof link.permalink === "string" ? link.permalink : undefined,
    });
    return { posted: true };
  },
});

const reminderValidator = v.object({
  slackUserId: v.string(),
  subsystemId: v.string(),
  subsystemName: v.string(),
  teammates: v.array(v.string()),
  viaPlan: v.boolean(),
});

export const sendWrapupReminders = internalAction({
  args: { dayLabel: v.string(), reminders: v.array(reminderValidator) },
  handler: async (_ctx, args) => {
    let sent = 0;

    for (const reminder of args.reminders) {
      const name = escapeMrkdwn(reminder.subsystemName);
      const lines = [
        `:memo: *Tonight's ${name} wrap-up hasn't been posted yet* (${args.dayLabel}).`,
        `One person from ${name} posts it before you leave: what got done, what's next and who's doing it, and anything you're blocked on.`,
        `*${name} tonight:* ${reminder.teammates.map(escapeMrkdwn).join(", ")}`,
      ];

      if (reminder.viaPlan) {
        lines.push("_You're getting this because you planned to be in tonight and nobody from your subsystem signed in._");
      }

      const result = await slackApi("chat.postMessage", {
        channel: reminder.slackUserId,
        text: `Tonight's ${reminder.subsystemName} wrap-up hasn't been posted yet.`,
        blocks: [
          { type: "section", text: mrkdwn(lines.join("\n")) },
          {
            type: "actions",
            elements: [
              {
                type: "button",
                action_id: ACTION_WRAPUP_OPEN,
                style: "primary",
                text: plain("Post the wrap-up"),
                value: reminder.subsystemId as Id<"subsystems">,
              },
            ],
          },
        ],
      });

      if (result.ok) sent += 1;
      else console.error("wrap-up reminder DM failed", reminder.slackUserId, result.error);
    }

    return { sent };
  },
});

export const sendCheckInPrompts = internalAction({
  args: { slackUserIds: v.array(v.string()), weekLabel: v.string() },
  handler: async (_ctx, args) => {
    let sent = 0;

    for (const slackUserId of args.slackUserIds) {
      const result = await slackApi("chat.postMessage", {
        channel: slackUserId,
        text: "When are you coming to shop next week?",
        blocks: [
          {
            type: "section",
            text: mrkdwn(
              `:calendar: *When are you coming to shop?* ${escapeMrkdwn(args.weekLabel)}\nPick about when you'll get there each day (or Not coming) so your subsystem knows who to expect.`,
            ),
          },
          {
            type: "actions",
            elements: [{ type: "button", action_id: ACTION_PLAN_OPEN, style: "primary", text: plain("Plan my shop days") }],
          },
        ],
      });

      if (result.ok) sent += 1;
      else console.error("check-in DM failed", slackUserId, result.error);
    }

    return { sent };
  },
});

/**
 * Shop > Plans > "Post plan button" (staff): a message in #shop-today with the
 * Plan my days button. Pin it in Slack so the button is always one tap away
 * (the bot can't pin; it doesn't have the pins:write scope).
 */
export const postPlanButton = action({
  args: {},
  handler: async (ctx): Promise<null> => {
    await ctx.runQuery(internal.shopPlans.requireStaff, {});
    const channel = await ctx.runQuery(internal.shopPlans.shopTodayChannel, {});

    if (!channel) {
      throw new Error("Add the #shop-today channel ID first.");
    }

    const result = await slackApi("chat.postMessage", {
      channel,
      text: "Plan your shop days",
      blocks: [
        {
          type: "section",
          text: mrkdwn(
            ":calendar: *Coming to shop?* Tap any time to say about when you'll get there. Tonight's plan posts here before shop opens.",
          ),
        },
        {
          type: "actions",
          elements: [
            { type: "button", action_id: ACTION_PLAN_OPEN, style: "primary", text: plain("Plan my days") },
            { type: "button", action_id: "shop_plan_season_link", url: planPageUrl(), text: plain("Plan the season") },
          ],
        },
      ],
    });

    if (!result.ok) {
      throw new Error(`Slack said ${result.error ?? "no"}. Is the DolphinApps bot in that channel?`);
    }

    return null;
  },
});
