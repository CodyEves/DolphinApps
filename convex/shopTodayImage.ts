"use node";

// Draws the #shop-today picture (who's coming, by subsystem, with arrival
// times) and posts it to Slack. Runs ~30 minutes before scheduled opening
// (convex/shopComms.ts runCommsAutomation) or when a mentor taps Post now.
//
// SVG → PNG with resvg (WebAssembly). The .wasm file and the fonts are served
// from the website's /slack folder so they don't have to be bundled here; the
// npm package and public/slack/resvg.wasm must stay the same version (2.6.2).

import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { ActionCtx } from "./_generated/server";
import { action, internalAction } from "./_generated/server";
import { siteUrl, slackApi } from "./lib/slack";
import { formatMinutes } from "./lib/shopPlanTimes";
import { headcount, shopTodayAltText, shopTodaySignature, shopTodaySvg, type ShopTodayData } from "./lib/shopTodaySvg";

/** Same action id as ACTION_PLAN_OPEN in convex/shopCommsSlack.ts (not imported, to keep this Node bundle small). */
const ACTION_PLAN_OPEN = "shop_plan_open";
const SHOP_TIME_ZONE = "America/Los_Angeles";

function shopLocalDayKey(now: number) {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: SHOP_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

const FONT_FILES = ["Figtree-Regular.ttf", "Figtree-SemiBold.ttf", "Poppins-Bold.ttf"];

let wasmReady: Promise<void> | null = null;
let fontBuffers: Promise<Uint8Array[]> | null = null;

function assetUrl(path: string) {
  return `${siteUrl().replace(/\/$/, "")}/slack/${path}`;
}

async function fetchBytes(path: string) {
  const response = await fetch(assetUrl(path));

  if (!response.ok) {
    throw new Error(`Couldn't load ${path} from the website (HTTP ${response.status}).`);
  }

  return new Uint8Array(await response.arrayBuffer());
}

async function loadRenderer() {
  wasmReady ??= fetchBytes("resvg.wasm")
    .then((bytes) => initWasm(bytes))
    .catch((error: unknown) => {
      // Another call in this process may have finished first.
      if (String(error).includes("Already initialized")) return;
      wasmReady = null;
      throw error;
    });
  fontBuffers ??= Promise.all(FONT_FILES.map((file) => fetchBytes(`fonts/${file}`))).catch((error: unknown) => {
    fontBuffers = null;
    throw error;
  });

  await wasmReady;
  return await fontBuffers;
}

async function renderPng(data: ShopTodayData) {
  const fonts = await loadRenderer();
  const resvg = new Resvg(shopTodaySvg(data), {
    font: { fontBuffers: fonts, defaultFontFamily: "Figtree", loadSystemFonts: false },
  });
  const png = resvg.render().asPng();
  resvg.free();
  return png;
}

function planButtons() {
  return {
    type: "actions",
    elements: [
      { type: "button", action_id: ACTION_PLAN_OPEN, text: { type: "plain_text", text: "Plan my days" } },
      {
        type: "button",
        action_id: "shop_today_season_link",
        url: `${siteUrl().replace(/\/$/, "")}/shop/my-plan`,
        text: { type: "plain_text", text: "Plan the season" },
      },
    ],
  };
}

function messageBlocks(imageUrl: string, data: ShopTodayData) {
  const total = headcount(data);
  const here = data.groups.reduce((sum, group) => sum + group.people.filter((person) => person.status === "here").length, 0);
  const title = data.live
    ? `Shop today · ${data.dayLabel} · ${here} here`
    : `Shop today · ${data.dayLabel} · ${total} coming`;

  return {
    text: data.live
      ? `Shop today, ${data.dayLabel}: ${here} here now`
      : `Shop today, ${data.dayLabel}: ${total} coming, opens ${formatMinutes(data.startMinutes)}`,
    blocks: [
      { type: "image", image_url: imageUrl, alt_text: shopTodayAltText(data), title: { type: "plain_text", text: title } },
      planButtons(),
    ],
  };
}

async function storePng(ctx: ActionCtx, data: ShopTodayData) {
  const png = await renderPng(data);
  const storageId = await ctx.storage.store(
    new Blob([png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer], { type: "image/png" }),
  );
  const imageUrl = await ctx.storage.getUrl(storageId);

  if (!imageUrl) {
    await ctx.storage.delete(storageId);
    throw new Error("Couldn't get a link for the picture.");
  }

  return { storageId, imageUrl };
}

/**
 * Posts today's picture. `whenEmpty`: "skip" (scheduled post: nobody planned, post nothing)
 * or "say so" (Post now: tell the channel nobody has planned yet).
 */
async function postFor(ctx: ActionCtx, dayKey: string, whenEmpty: "skip" | "say so") {
  const channel = await ctx.runQuery(internal.shopPlans.shopTodayChannel, {});

  if (!channel) {
    throw new Error("Add the #shop-today channel ID on the Shop page, Settings first.");
  }

  const data = await ctx.runQuery(internal.shopPlans.shopTodayData, { dayKey, now: Date.now() });
  const total = headcount(data);

  if (total === 0 && whenEmpty === "skip") return { headcount: 0 };

  if (total === 0) {
    const result = await slackApi("chat.postMessage", {
      channel,
      text: `Shop ${data.dayLabel}: nobody has planned to come yet.`,
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `:calendar: *Shop today, ${data.dayLabel}* (opens ${formatMinutes(data.startMinutes)})\nNobody has said they're coming yet. Coming tonight? Tap *Plan my days* so your subsystem knows.`,
          },
        },
        planButtons(),
      ],
    });

    if (!result.ok) throw new Error(`Slack said ${result.error ?? "no"} when posting to #shop-today.`);
    return { headcount: 0 };
  }

  const { storageId, imageUrl } = await storePng(ctx, data);
  const result = await slackApi("chat.postMessage", { channel, unfurl_links: false, ...messageBlocks(imageUrl, data) });

  if (!result.ok) {
    await ctx.storage.delete(storageId);
    throw new Error(`Slack said ${result.error ?? "no"} when posting to #shop-today. Is the bot in that channel?`);
  }

  await ctx.runMutation(internal.shopPlans.recordShopTodayPost, {
    dayKey,
    storageId,
    channelId: channel,
    slackTs: typeof result.ts === "string" ? result.ts : undefined,
    headcount: total,
    signature: shopTodaySignature(data),
  });

  return { headcount: total };
}

/** Scheduled post (runCommsAutomation). Errors are logged, not retried. */
export const postShopToday = internalAction({
  args: { dayKey: v.string() },
  handler: async (ctx, args) => {
    try {
      return await postFor(ctx, args.dayKey, "skip");
    } catch (error) {
      console.error("shop-today post failed", error);
      return { headcount: -1 };
    }
  },
});

/**
 * Live update (every 5 minutes while shop runs, from runCommsAutomation): redraws
 * today's post when who's coming / here / late has changed, and edits it in place.
 */
export const refreshShopToday = internalAction({
  args: { dayKey: v.string() },
  handler: async (ctx, args) => {
    const post = await ctx.runQuery(internal.shopPlans.shopTodayPostFor, { dayKey: args.dayKey });
    if (!post?.slackTs) return { updated: false };

    const data = await ctx.runQuery(internal.shopPlans.shopTodayData, { dayKey: args.dayKey, now: Date.now() });
    const signature = shopTodaySignature(data);
    if (signature === post.signature || headcount(data) === 0) return { updated: false };

    try {
      const { storageId, imageUrl } = await storePng(ctx, data);
      const result = await slackApi("chat.update", { channel: post.channelId, ts: post.slackTs, ...messageBlocks(imageUrl, data) });

      if (!result.ok) {
        await ctx.storage.delete(storageId);
        console.error("shop-today live update failed", result.error);
        return { updated: false };
      }

      await ctx.runMutation(internal.shopPlans.replaceShopTodayPicture, {
        postId: post._id,
        storageId,
        signature,
        headcount: headcount(data),
      });
      return { updated: true };
    } catch (error) {
      console.error("shop-today live update failed", error);
      return { updated: false };
    }
  },
});

/** Shop > Plans > Post now (staff). Posts today's picture right away. */
export const postShopTodayNow = action({
  args: {},
  handler: async (ctx): Promise<{ headcount: number }> => {
    await ctx.runQuery(internal.shopPlans.requireStaff, {});
    return await postFor(ctx, shopLocalDayKey(Date.now()), "say so");
  },
});

/** Shop > Plans > Preview (staff). Returns the picture as a data URL without posting. */
export const previewShopToday = action({
  args: { dayKey: v.optional(v.string()) },
  handler: async (ctx, args): Promise<{ headcount: number; dataUrl: string | null }> => {
    await ctx.runQuery(internal.shopPlans.requireStaff, {});
    const dayKey = args.dayKey ?? shopLocalDayKey(Date.now());
    const data = await ctx.runQuery(internal.shopPlans.shopTodayData, { dayKey, now: Date.now() });
    const total = headcount(data);

    if (total === 0) return { headcount: 0, dataUrl: null };

    const png = await renderPng(data);
    return { headcount: total, dataUrl: `data:image/png;base64,${Buffer.from(png).toString("base64")}` };
  },
});
