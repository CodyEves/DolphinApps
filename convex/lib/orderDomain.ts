// Pure helpers for the Orders workflow. No Convex imports, so the web app can
// use the same rules (src imports this through the @convex alias).
//
// Workflow (ideas borrowed from Gearbox's Orders app, rebuilt for Dolphin Apps):
//   requested → approved → ordered (a "purchase order" groups one vendor's cart)
//   → delivered. Side exits: denied (with a reason), canceled, backordered.

export const orderPriorities = ["blocking", "high", "normal", "niceToHave"] as const;
export type OrderPriority = (typeof orderPriorities)[number];

export const orderPriorityLabels: Record<OrderPriority, string> = {
  blocking: "Blocking",
  high: "High",
  normal: "Normal",
  niceToHave: "Nice to have",
};

const priorityRank: Record<OrderPriority, number> = {
  blocking: 0,
  high: 1,
  normal: 2,
  niceToHave: 3,
};

export function comparePriority(a: OrderPriority | undefined, b: OrderPriority | undefined) {
  return priorityRank[a ?? "normal"] - priorityRank[b ?? "normal"];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * "Place today": the build is blocked without it, or it's needed within two
 * days. In build season almost everything is a same-night order, so this is
 * what mentors sort carts by.
 */
export function mustPlaceToday(
  order: { priority?: OrderPriority; needBy?: number },
  now = Date.now(),
) {
  if (order.priority === "blocking") {
    return true;
  }

  return order.needBy !== undefined && order.needBy - now <= 2 * DAY_MS;
}

// ---------------------------------------------------------------------------
// Vendors
// ---------------------------------------------------------------------------

type KnownVendor = { name: string; hosts: string[]; aliases?: string[] };

/** Common FRC vendors, matched by the link's host name. */
export const knownVendors: KnownVendor[] = [
  { name: "REV Robotics", hosts: ["revrobotics.com"], aliases: ["REV"] },
  { name: "WCP", hosts: ["wcproducts.com"], aliases: ["West Coast Products", "West Coast"] },
  { name: "AndyMark", hosts: ["andymark.com"] },
  { name: "The Thrifty Bot", hosts: ["thethriftybot.com"], aliases: ["Thrifty Bot", "TTB"] },
  { name: "CTRE", hosts: ["ctr-electronics.com"], aliases: ["CTR Electronics", "Cross The Road Electronics"] },
  { name: "Swerve Drive Specialties", hosts: ["swervedrivespecialties.com"], aliases: ["SDS"] },
  { name: "McMaster-Carr", hosts: ["mcmaster.com"], aliases: ["McMaster", "McMaster Carr"] },
  { name: "Amazon", hosts: ["amazon.com", "a.co", "amzn.to"] },
  { name: "DigiKey", hosts: ["digikey.com"] },
  { name: "VEXpro", hosts: ["vexrobotics.com"], aliases: ["VEX", "VEX Robotics"] },
  { name: "goBILDA", hosts: ["gobilda.com"] },
  { name: "Redux Robotics", hosts: ["reduxrobotics.com"] },
  { name: "Limelight", hosts: ["limelightvision.io"] },
  { name: "Playing With Fusion", hosts: ["playingwithfusion.com"] },
  { name: "Home Depot", hosts: ["homedepot.com"] },
  { name: "Lowe's", hosts: ["lowes.com"] },
];

export function hostFor(url: string) {
  try {
    return new URL(url.trim()).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** "REV Robotics" for a revrobotics.com link, or "" when the store isn't known. */
export function vendorFromUrl(url: string) {
  const host = hostFor(url);

  if (!host) {
    return "";
  }

  const match = knownVendors.find((vendor) =>
    vendor.hosts.some((known) => host === known || host.endsWith(`.${known}`)),
  );

  return match?.name ?? "";
}

/** "West Coast Products" → "WCP", so the form's dropdown and a pasted link land in the same cart. */
export function canonicalVendorName(name: string) {
  const squash = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const key = squash(name);

  if (!key) {
    return "";
  }

  const match = knownVendors.find((vendor) => [vendor.name, ...(vendor.aliases ?? [])].some((alias) => squash(alias) === key));
  return match?.name ?? name.trim();
}

/** Cart key: vendors group case- and space-insensitively ("wcp " and "WCP" share a cart). */
export function vendorKey(vendor: string) {
  return vendor.trim().toLowerCase().replace(/\s+/g, " ") || "(no vendor)";
}

export function isMcMaster(vendor: string, url = "") {
  return vendorKey(vendor).startsWith("mcmaster") || hostFor(url).endsWith("mcmaster.com");
}

/** McMaster part numbers look like 91251A540 or 6655K14; they're the last path segment. */
export function mcmasterPartNumberFromUrl(url: string) {
  if (!hostFor(url).endsWith("mcmaster.com")) {
    return "";
  }

  try {
    const segments = new URL(url.trim()).pathname.split("/").filter(Boolean);
    const candidate = segments.find((segment) => /^\d{3,6}[A-Z]\d{1,4}$/i.test(segment));
    return candidate?.toUpperCase() ?? "";
  } catch {
    return "";
  }
}

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

export type OrderMoneyFields = {
  quantity: number;
  /** Estimated price for one (new requests). */
  unitPrice?: number;
  /** Older requests stored one estimated total here. */
  estimatedCost: number | null;
  /** This line's share of what the placed order really cost (incl. shipping and tax). */
  actualCost?: number;
};

export function roundCents(value: number) {
  return Math.round(value * 100) / 100;
}

/** What we expect this line to cost before it's ordered. */
export function lineEstimate(order: OrderMoneyFields) {
  if (order.unitPrice !== undefined) {
    return roundCents(order.unitPrice * order.quantity);
  }

  return order.estimatedCost ?? 0;
}

/** What this line counts against the budget: the real cost once placed, else the estimate. */
export function lineCost(order: OrderMoneyFields) {
  return order.actualCost ?? lineEstimate(order);
}

/**
 * Splits a real order total (items + shipping + tax) across its lines in
 * proportion to their estimates. Lines with no estimates share it evenly.
 * The cents always add back up to the total.
 */
export function splitTotal(estimates: number[], total: number) {
  if (estimates.length === 0) {
    return [];
  }

  const sum = estimates.reduce((acc, value) => acc + Math.max(0, value), 0);
  const weights = sum > 0 ? estimates.map((value) => Math.max(0, value) / sum) : estimates.map(() => 1 / estimates.length);
  const totalCents = Math.round(total * 100);
  const cents = weights.map((weight) => Math.floor(weight * totalCents));
  let remainder = totalCents - cents.reduce((acc, value) => acc + value, 0);

  // Hand leftover cents to the largest shares first.
  const order = weights.map((weight, index) => ({ weight, index })).sort((a, b) => b.weight - a.weight);

  for (let i = 0; remainder > 0; i = (i + 1) % order.length) {
    cents[order[i].index] += 1;
    remainder -= 1;
  }

  return cents.map((value) => value / 100);
}

/**
 * True when shipping was left at $0 but the cart is under the vendor's
 * free-shipping amount, so whoever is placing the order should double-check.
 */
export function shippingLooksMissing(args: {
  shipping: number;
  itemsTotal: number;
  freeShippingThreshold?: number;
}) {
  if (args.shipping > 0 || args.freeShippingThreshold === undefined) {
    return false;
  }

  return args.itemsTotal < args.freeShippingThreshold;
}

export function formatMoney(value: number) {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

// ---------------------------------------------------------------------------
// Copy-paste lists for vendor carts
// ---------------------------------------------------------------------------

type CopyLine = { itemName: string; quantity: number; url: string; sku?: string; unitPrice?: number };

/**
 * McMaster's order page has a "paste part numbers and quantities" box that
 * takes one `partnumber,quantity` per line. Lines without a part number are
 * returned separately so the page can name them.
 */
export function mcmasterPasteList(lines: CopyLine[]) {
  const pasted: string[] = [];
  const missing: string[] = [];

  for (const line of lines) {
    const sku = (line.sku || mcmasterPartNumberFromUrl(line.url)).trim();

    if (sku) {
      pasted.push(`${sku},${line.quantity}`);
    } else {
      missing.push(line.itemName);
    }
  }

  return { text: pasted.join("\n"), missing };
}

export function plainCartList(lines: CopyLine[]) {
  return lines
    .map((line) => {
      const price = line.unitPrice !== undefined ? ` @ ${formatMoney(line.unitPrice)}` : "";
      const sku = line.sku ? ` [${line.sku}]` : "";
      return `${line.quantity} x ${line.itemName}${sku}${price}${line.url ? ` - ${line.url}` : ""}`;
    })
    .join("\n");
}

// ---------------------------------------------------------------------------
// Product page parsing (used by the link lookup action)
// ---------------------------------------------------------------------------

export type ProductLookup = {
  found: boolean;
  itemName?: string;
  unitPrice?: number;
  sku?: string;
  vendor?: string;
  /** A one-line note to show under the link box. */
  message: string;
  /** The page sells several options and the link doesn't say which, so the price is a guess. */
  priceIsGuess?: boolean;
};

function parsePrice(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const cleaned = value.replace(/[^0-9.]/g, "");
    const parsed = Number.parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

function decodeEntities(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .trim();
}

type ShopifyProduct = {
  product?: {
    title?: string;
    variants?: { id?: number; title?: string; price?: string; sku?: string | null }[];
  };
};

/** Reads Shopify's public `/products/<handle>.json`. `variantId` picks one option. */
export function parseShopifyProduct(json: ShopifyProduct, variantId?: string): Omit<ProductLookup, "message" | "vendor"> {
  const product = json.product;

  if (!product?.title) {
    return { found: false };
  }

  const variants = product.variants ?? [];
  const variant =
    (variantId ? variants.find((item) => String(item.id) === variantId) : undefined) ?? variants[0];
  const optionTitle =
    variant?.title && variant.title !== "Default Title" && variants.length > 1 ? ` (${variant.title})` : "";

  const prices = new Set(variants.map((item) => item.price));

  return {
    found: true,
    itemName: `${product.title}${optionTitle}`.slice(0, 200),
    unitPrice: parsePrice(variant?.price),
    sku: variant?.sku?.trim() || undefined,
    priceIsGuess: !variantId && prices.size > 1 ? true : undefined,
  };
}

type JsonLdNode = Record<string, unknown>;

function jsonLdProducts(html: string): JsonLdNode[] {
  const found: JsonLdNode[] = [];
  const scripts = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);

  const visit = (node: unknown) => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }

    if (node && typeof node === "object") {
      const record = node as JsonLdNode;
      const type = record["@type"];
      const types = Array.isArray(type) ? type : [type];

      if (types.includes("Product")) {
        found.push(record);
      }

      if (record["@graph"]) {
        visit(record["@graph"]);
      }
    }
  };

  for (const match of scripts) {
    try {
      visit(JSON.parse(match[1]));
    } catch {
      // Some stores ship invalid JSON-LD; skip it.
    }
  }

  return found;
}

function metaContent(html: string, key: string) {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${key}["'][^>]+content=["']([^"']*)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name|itemprop)=["']${key}["']`, "i"),
  ];

  for (const pattern of patterns) {
    const match = html.match(pattern);

    if (match?.[1]) {
      return decodeEntities(match[1]);
    }
  }

  return undefined;
}

/** Reads a product page's JSON-LD or Open Graph tags for a name and price. */
export function parseProductHtml(html: string): Omit<ProductLookup, "message" | "vendor"> {
  const product = jsonLdProducts(html)[0];

  if (product) {
    const offersValue = product.offers;
    const offerList = (Array.isArray(offersValue) ? offersValue : offersValue ? [offersValue] : []) as JsonLdNode[];
    const offers = offerList[0];
    const price = parsePrice(offers?.price ?? offers?.lowPrice);
    const name = typeof product.name === "string" ? decodeEntities(product.name) : undefined;
    const sku = typeof product.sku === "string" ? product.sku.trim() : undefined;
    // Several prices (sizes, lengths) or a price range: the first one is only a guess.
    const prices = new Set(offerList.map((offer) => String(offer.price ?? offer.lowPrice)));
    const priceIsGuess = prices.size > 1 || (offers?.lowPrice !== undefined && offers?.highPrice !== offers?.lowPrice) ? true : undefined;

    if (name) {
      return { found: true, itemName: name.slice(0, 200), unitPrice: price, sku: sku || undefined, priceIsGuess };
    }
  }

  const title = metaContent(html, "og:title") ?? html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
  const price = parsePrice(metaContent(html, "product:price:amount") ?? metaContent(html, "og:price:amount"));

  if (title) {
    return { found: true, itemName: decodeEntities(title).slice(0, 200), unitPrice: price };
  }

  return { found: false };
}

/** Shopify product URLs: /products/<handle> (optionally under /collections/...). */
export function shopifyHandle(url: string) {
  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/\/products\/([^/?#]+)/);
    return match
      ? { handle: decodeURIComponent(match[1]).replace(/\.json$/, ""), variantId: parsed.searchParams.get("variant") ?? undefined }
      : null;
  } catch {
    return null;
  }
}

/** Only public https links on normal host names get looked up (no IPs, no localhost). */
export function isLookupAllowed(url: string) {
  try {
    const parsed = new URL(url);

    if (parsed.protocol !== "https:") {
      return false;
    }

    const host = parsed.hostname.toLowerCase();

    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".")) {
      return false;
    }

    // IPv4 or IPv6 literals.
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith("[")) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// The #purchase-requests Slack form
// ---------------------------------------------------------------------------

/** "5199", "Team 9271", "9199 (B team)" → which Dolphin Apps team's season gets it. 9199 shares 5199's budget. */
export function teamForWorkflow(team: string): "5199" | "9271" {
  return /9271/.test(team) ? "9271" : "5199";
}

/** Parses the form's quantity ("2", " 3 ", "2 packs", "") into a whole number, or null. */
export function quantityFromForm(value: string) {
  const match = value.match(/\d+/);
  const parsed = match ? Number.parseInt(match[0], 10) : Number.NaN;
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 10000 ? parsed : null;
}

/** First http(s) link in the form's link field. Bare "mcmaster.com/8978K301/" gets https:// added. */
export function linkFromForm(value: string) {
  const text = value.trim();
  const full = text.match(/https?:\/\/[^\s<>|]+/i)?.[0];

  if (full) {
    return full;
  }

  const bare = text.match(/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+\/\S*$/i)?.[0];
  return bare ? `https://${bare}` : "";
}


/** "$12.50", "12.5", "" → 12.5 or undefined. */
export function priceFromForm(value: string) {
  const parsed = Number.parseFloat(value.replace(/[^0-9.]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 && parsed < 100000 ? roundCents(parsed) : undefined;
}
