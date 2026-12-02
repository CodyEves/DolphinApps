// "Paste a link, get the name and price." Looks up a product page so students
// don't retype it. Shopify stores (WCP, AndyMark, The Thrifty Bot, SDS and
// many other FRC vendors) answer a public /products/<handle>.json; anything
// else falls back to the page's JSON-LD or Open Graph tags. Amazon, McMaster
// and DigiKey usually refuse server requests, so those come back "not found"
// and the student types the details in.

import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";

import { internal } from "./_generated/api";
import { action, internalAction } from "./_generated/server";
import {
  type ProductLookup,
  hostFor,
  isLookupAllowed,
  mcmasterPartNumberFromUrl,
  parseProductHtml,
  parseShopifyProduct,
  shopifyHandle,
  vendorFromUrl,
} from "./lib/orderDomain";

const TIMEOUT_MS = 6000;
const MAX_BYTES = 1_500_000;
const BLOCKED_HOSTS = ["amazon.com", "a.co", "amzn.to", "mcmaster.com", "digikey.com"];

async function fetchText(url: string, accept: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      headers: {
        Accept: accept,
        "User-Agent": "DolphinApps/1.0 (FRC team 5199 parts orders)",
      },
      redirect: "follow",
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const text = await response.text();
    return text.slice(0, MAX_BYTES);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Looks up one product link. Never throws; `found: false` with a message when it can't. */
async function lookupUrl(rawUrl: string): Promise<ProductLookup> {
  const url = rawUrl.trim();
  const vendor = vendorFromUrl(url) || undefined;
  const sku = mcmasterPartNumberFromUrl(url) || undefined;

  if (!isLookupAllowed(url)) {
    return { found: false, vendor, sku, message: "Paste a full https:// product link." };
  }

  const host = hostFor(url);

  if (BLOCKED_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) {
    return {
      found: false,
      vendor,
      sku,
      message: `${vendor ?? "This store"} doesn't allow lookups. Type the name and price in.`,
    };
  }

  const shopify = shopifyHandle(url);

  if (shopify) {
    const origin = new URL(url).origin;
    const json = await fetchText(`${origin}/products/${encodeURIComponent(shopify.handle)}.json`, "application/json");

    if (json) {
      try {
        const parsed = parseShopifyProduct(JSON.parse(json), shopify.variantId);

        if (parsed.found) {
          return {
            ...parsed,
            sku: parsed.sku ?? sku,
            vendor,
            message: parsed.priceIsGuess
              ? "This page has several options. Pick yours on the page and fix the name and price."
              : "Filled in from the store. Check the option and price.",
          };
        }
      } catch {
        // Not Shopify after all; fall through to the page itself.
      }
    }
  }

  const html = await fetchText(url, "text/html,application/xhtml+xml");

  if (!html) {
    return { found: false, vendor, sku, message: "Couldn't read that page. Type the name and price in." };
  }

  const parsed = parseProductHtml(html);

  if (!parsed.found) {
    return { found: false, vendor, sku, message: "No product details on that page. Type them in." };
  }

  return {
    ...parsed,
    sku: parsed.sku ?? sku,
    vendor,
    message:
      parsed.unitPrice === undefined
        ? "Found the name but not the price. Add the price."
        : "Filled in from the page. Check the option and price.",
  };
}

export const lookupProduct = action({
  args: { url: v.string() },
  handler: async (ctx, args): Promise<ProductLookup> => {
    if (!(await getAuthUserId(ctx))) {
      throw new Error("You must be signed in.");
    }

    return await lookupUrl(args.url);
  },
});

/** After a Slack-form request is saved: fill in price, SKU and vendor from its link. */
export const fillFromLink = internalAction({
  args: { orderRequestId: v.id("orderRequests") },
  handler: async (ctx, args) => {
    const order = await ctx.runQuery(internal.orderRequests.slackDetails, { orderRequestId: args.orderRequestId });

    if (!order?.url) {
      return;
    }

    const result = await lookupUrl(order.url);

    // A store page with several options (bearing sizes, lengths) and no option in
    // the link: the first option's price and SKU would be a guess, so skip them.
    await ctx.runMutation(internal.orderRequests.applyLookup, {
      orderRequestId: args.orderRequestId,
      unitPrice: result.priceIsGuess ? undefined : result.unitPrice,
      sku: result.priceIsGuess ? undefined : result.sku,
      vendor: result.vendor,
    });
  },
});
