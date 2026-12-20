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
import { headcount, shopTodayAltText, shopTodaySvg, type ShopTodayData } from "./lib/shopTodaySvg";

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

async function postFor(ctx: ActionCtx, dayKey: string) {
  const channel = await ctx.runQuery(internal.shopPlans.shopTodayChannel, {});

  if (!channel) {
    throw new Error("Add the #shop-today channel ID on the Shop page, Plans tab first.");
  }

  const data = await ctx.runQuery(internal.shopPlans.shopTodayData, { dayKey });
  const total = headcount(data);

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

  const png = await renderPng(data);
  const storageId = await ctx.storage.store(new Blob([png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer], { type: "image/png" }));
  const imageUrl = await ctx.storage.getUrl(storageId);

  if (!imageUrl) throw new Error("Couldn't get a link for the picture.");

  const alt = shopTodayAltText(data);
  const result = await slackApi("chat.postMessage", {
    channel,
    text: `Shop today, ${data.dayLabel}: ${total} coming, opens ${formatMinutes(data.startMinutes)}`,
    unfurl_links: false,
    blocks: [
      {
        type: "image",
        image_url: imageUrl,
        alt_text: alt,
        title: { type: "plain_text", text: `Shop today · ${data.dayLabel} · ${total} coming` },
      },
      planButtons(),
    ],
  });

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
  });

  return { headcount: total };
}

/** Scheduled post (runCommsAutomation). Errors are logged, not retried. */
export const postShopToday = internalAction({
  args: { dayKey: v.string() },
  handler: async (ctx, args) => {
    try {
      return await postFor(ctx, args.dayKey);
    } catch (error) {
      console.error("shop-today post failed", error);
      return { headcount: -1 };
    }
  },
});

/** Shop > Plans > Post now (staff). Posts today's picture right away. */
export const postShopTodayNow = action({
  args: {},
  handler: async (ctx): Promise<{ headcount: number }> => {
    await ctx.runQuery(internal.shopPlans.requireStaff, {});
    return await postFor(ctx, shopLocalDayKey(Date.now()));
  },
});

/** Shop > Plans > Preview (staff). Returns the picture as a data URL without posting. */
export const previewShopToday = action({
  args: { dayKey: v.optional(v.string()) },
  handler: async (ctx, args): Promise<{ headcount: number; dataUrl: string | null }> => {
    await ctx.runQuery(internal.shopPlans.requireStaff, {});
    const dayKey = args.dayKey ?? shopLocalDayKey(Date.now());
    const data = await ctx.runQuery(internal.shopPlans.shopTodayData, { dayKey });
    const total = headcount(data);

    if (total === 0) return { headcount: 0, dataUrl: null };

    const png = await renderPng(data);
    return { headcount: total, dataUrl: `data:image/png;base64,${Buffer.from(png).toString("base64")}` };
  },
});
