// Pure helpers for the Onshape release integration. No Convex or network code
// here so everything can be unit tested.
//
// Budget note: the Onshape Educator plan gets 2,500 API calls per classroom per
// year. Webhooks are free; only our own GET calls count. We fetch a release
// package once, when it reaches Released, and skip every other transition.

export const DEFAULT_ONSHAPE_BASE_URL = "https://cad.onshape.com";
export const DEFAULT_ANNUAL_CALL_BUDGET = 2000;

export function onshapeBaseUrl(value?: string) {
  const base = (value ?? DEFAULT_ONSHAPE_BASE_URL).trim().replace(/\/+$/, "");
  return /^https:\/\/[a-z0-9.-]+\.onshape\.com$/i.test(base) ? base : DEFAULT_ONSHAPE_BASE_URL;
}

/** Onshape ids (documents, elements, release packages, companies) are 24 hex chars. */
export function isOnshapeId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{24}$/i.test(value);
}

/** Part ids look like "JHD" or "JFD:abc"; keep them short and printable. */
export function isOnshapePartId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 64 && /^[A-Za-z0-9:_\-.]+$/.test(value);
}

export type TransitionDecision = "fetch" | "skip";

/**
 * onshape.workflow.transition fires on every step (create, submit, approve,
 * release, reject, discard...). Only a release (or an obsoletion that
 * finishes) changes what the shop should make, so only those are fetched.
 * Unknown transition names are fetched too, so a renamed step can't silently
 * drop releases; duplicates are filtered by the caller.
 */
export function transitionDecision(transitionName: string | undefined, objectType: string | undefined): TransitionDecision {
  const type = (objectType ?? "").toLowerCase();

  // Per-revision events duplicate the package event; the package is enough.
  if (type && !type.includes("releas") && !type.includes("package") && !type.includes("obsolet")) {
    return "skip";
  }

  const name = (transitionName ?? "").toLowerCase();

  if (/releas|approv|obsolet/.test(name)) {
    return "fetch";
  }

  if (/submit|discard|setup|reassign|comment|update|edit|creat|reject|withdraw|cancel/.test(name)) {
    return "skip";
  }

  return "fetch";
}

export type OnshapeItemKind = "part" | "assembly" | "drawing";

export type ParsedReleaseItem = {
  kind: OnshapeItemKind;
  documentId: string;
  elementId: string;
  partId: string;
  versionId: string;
  workspaceId: string;
  partNumber: string;
  revision: string;
  name: string;
  material: string;
  /** "Process" custom property, e.g. "Router -> Tap" (empty when not set). */
  process: string;
  /** From the released assembly's BOM; 0 when unknown. */
  quantity: number;
  /** Name of the released assembly the part sits in (card heading). */
  assembly: string;
};

export type ParsedReleasePackage = {
  rpid: string;
  name: string;
  companyId: string;
  documentId: string;
  state: "released" | "obsoleted" | "pending" | "rejected" | "discarded" | "other";
  stateLabel: string;
  isObsoletion: boolean;
  items: ParsedReleaseItem[];
  skippedItems: number;
};

type RawProperty = { name?: unknown; value?: unknown };

function asString(value: unknown) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["displayName", "name", "value"]) {
      if (typeof record[key] === "string") return (record[key] as string).trim();
    }
  }
  return "";
}

export function propertyValue(properties: unknown, wanted: string[]) {
  if (!Array.isArray(properties)) return "";
  const lowered = wanted.map((name) => name.toLowerCase());

  for (const raw of properties as RawProperty[]) {
    const label = typeof raw?.name === "string" ? raw.name.toLowerCase().trim() : "";

    if (lowered.includes(label)) {
      const value = asString(raw.value);
      if (value) return value;
    }
  }

  return "";
}

function elementKind(elementType: unknown, partId: string): OnshapeItemKind | null {
  if (partId) return "part";
  const type = typeof elementType === "string" ? elementType.toUpperCase() : elementType;
  if (type === 1 || type === "ASSEMBLY") return "assembly";
  if (type === 2 || type === "DRAWING") return "drawing";
  return null;
}

function packageState(workflow: unknown, isObsoletion: boolean): Pick<ParsedReleasePackage, "state" | "stateLabel"> {
  const record = (workflow && typeof workflow === "object" ? workflow : {}) as Record<string, unknown>;
  const stateRecord = (record.state && typeof record.state === "object" ? record.state : {}) as Record<string, unknown>;
  const raw = asString(stateRecord.name) || asString(record.metadataState) || "";
  const label = asString(stateRecord.displayName) || raw;
  const upper = raw.toUpperCase();

  if (record.isDiscarded === true || upper === "DISCARDED") return { state: "discarded", stateLabel: label || "Discarded" };
  if (upper === "OBSOLETE" || upper === "OBSOLETED") return { state: "obsoleted", stateLabel: label };
  if (upper === "RELEASED") return { state: isObsoletion ? "obsoleted" : "released", stateLabel: label };
  if (upper === "REJECTED") return { state: "rejected", stateLabel: label };
  if (upper === "PENDING" || upper === "SETUP") return { state: "pending", stateLabel: label };
  return { state: "other", stateLabel: label || "Unknown" };
}

/** Reads the GET /api/releasepackages/{rpid}?detailed=true response defensively. */
export function parseReleasePackage(json: unknown): ParsedReleasePackage {
  const record = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const isObsoletion = record.isObsoletion === true;
  const items: ParsedReleaseItem[] = [];
  let skippedItems = 0;

  for (const rawItem of Array.isArray(record.items) ? record.items : []) {
    const item = (rawItem && typeof rawItem === "object" ? rawItem : {}) as Record<string, unknown>;
    const partId = isOnshapePartId(item.partId) ? item.partId : "";
    const kind = elementKind(item.elementType, partId);

    if (!kind || item.isRevisionManaged === false || !isOnshapeId(item.documentId) || !isOnshapeId(item.elementId)) {
      skippedItems += 1;
      continue;
    }

    const properties = item.properties;
    items.push({
      kind,
      documentId: item.documentId as string,
      elementId: item.elementId as string,
      partId,
      versionId: isOnshapeId(item.versionId) ? (item.versionId as string) : "",
      workspaceId: isOnshapeId(item.workspaceId) ? (item.workspaceId as string) : "",
      partNumber: propertyValue(properties, ["Part number", "Part Number"]).slice(0, 64),
      revision: propertyValue(properties, ["Revision"]).slice(0, 16),
      name: (propertyValue(properties, ["Name"]) || asString(item.name) || "Unnamed part").slice(0, 120),
      material: propertyValue(properties, ["Material"]).slice(0, 80),
      process: propertyValue(properties, ["Process", "Processes", "Manufacturing process", "Mfg process"]).slice(0, 300),
      quantity: 0,
      assembly: "",
    });
  }

  return {
    rpid: isOnshapeId(record.id) ? (record.id as string) : "",
    name: (asString(record.name) || "Release").slice(0, 120),
    companyId: isOnshapeId(record.companyId) ? (record.companyId as string) : "",
    documentId: isOnshapeId(record.documentId) ? (record.documentId as string) : "",
    isObsoletion,
    items,
    skippedItems,
    ...packageState(record.workflow, isObsoletion),
  };
}

/** Link to the released version of a tab (falls back to the workspace). */
export function onshapeTabUrl(
  base: string,
  item: Pick<ParsedReleaseItem, "documentId" | "elementId" | "versionId" | "workspaceId">,
) {
  if (item.versionId) return `${base}/documents/${item.documentId}/v/${item.versionId}/e/${item.elementId}`;
  if (item.workspaceId) return `${base}/documents/${item.documentId}/w/${item.workspaceId}/e/${item.elementId}`;
  return `${base}/documents/${item.documentId}`;
}

/** Stable key for "which subsystem does this Onshape tab belong to". */
export function tabKey(documentId: string, elementId: string) {
  return `${documentId}:${elementId}`;
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function onshapeSignature(key: string, timestamp: string, rawBody: string) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(`${timestamp}.${rawBody}`));
  return bytesToBase64(new Uint8Array(signature));
}

export function constantTimeEqual(first: string, second: string) {
  if (first.length !== second.length) return false;
  let result = 0;
  for (let index = 0; index < first.length; index += 1) {
    result |= first.charCodeAt(index) ^ second.charCodeAt(index);
  }
  return result === 0;
}

/** Onshape signs `${timestamp}.${rawBody}` with HMAC-SHA256 (base64). */
export async function verifyOnshapeSignature(
  key: string,
  timestamp: string | null,
  rawBody: string,
  signatures: (string | null)[],
) {
  if (!timestamp) return false;
  const expected = await onshapeSignature(key, timestamp, rawBody);
  return signatures.some((signature) => !!signature && constantTimeEqual(expected, signature.trim()));
}

/** Basic auth header for an Onshape API key pair. */
export function onshapeAuthHeader(accessKey: string, secretKey: string) {
  return `Basic ${btoa(`${accessKey}:${secretKey}`)}`;
}

/** Fields we pull from a webhook body (shape differs slightly by event). */
export function readTransition(body: unknown) {
  const record = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const data = (record.data && typeof record.data === "object" ? record.data : {}) as Record<string, unknown>;
  const pick = (key: string) => {
    const value = record[key] ?? data[key];
    return typeof value === "string" ? value.slice(0, 200) : "";
  };

  return {
    event: pick("event"),
    objectId: pick("objectId"),
    objectType: pick("objectType"),
    transitionName: pick("transitionName"),
    companyId: pick("companyId"),
    messageId: pick("messageId"),
  };
}

/** Status order used to decide whether a new release should move a part. */
export const FAB_DONE_STATUSES = new Set(["manufactured", "stored", "onRobot"]);
export const PRE_RELEASE_STATUSES = new Set(["draft", "inDesign", "submittedForReview"]);

// Shapes passed from onshape.ts queries to the Slack card builder. Declared
// here (not inferred) so Convex's generated API types don't become circular.
export type ReleaseCardPart = {
  partId: string;
  partNumber: string;
  revision: string;
  name: string;
  status: string;
  quantity: number;
  subsystem: string;
  material: string | null;
  /** "Router ✅ → Tap 🔵" or "" when the part has no steps yet. */
  chain: string;
  done: boolean;
  assembly: string;
  onshapeUrl: string;
};

export type ReleaseCardData = {
  release: {
    _id: string;
    team: string;
    name: string;
    isObsoletion: boolean;
    slackChannelId?: string;
    slackMessageTs?: string;
  };
  parts: ReleaseCardPart[];
  assemblies: { name: string; partNumber: string; url: string }[];
  warnings: string[];
  tabs: { documentId: string; elementId: string; names: string[]; url: string }[];
  skipped: number;
  subsystemChoices: { subsystemId: string; label: string }[];
};
