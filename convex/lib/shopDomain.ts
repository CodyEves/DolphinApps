// Pure rules for the shop queue (process steps per part). No Convex code so
// everything here can be unit tested.

export const MAX_STEPS = 8;

/**
 * Splits a "Process" value typed in Onshape (or the Manufacturing Request
 * form) into ordered step names: "Router -> Tap, Powder coat" becomes
 * ["Router", "Tap", "Powder coat"].
 */
export function parseProcessList(value: string | undefined | null) {
  if (!value) return [];

  return value
    .split(/\s*(?:->|→|=>|>|,|;|\||\n|\bthen\b)\s*/i)
    .map((step) => step.replace(/^\d+[.)]\s*/, "").trim())
    .filter((step) => step.length > 0)
    .map((step) => step.slice(0, 40))
    .slice(0, MAX_STEPS);
}

// Common shop words, most specific first. A typed name in a group matches the
// catalog process whose label equals one of the group's words (checked in
// order), so "laser" finds "Laser Cutter" even when "Metal Fiber Laser" exists.
const ALIASES: string[][] = [
  ["cnc router", "router", "omio", "cnc"],
  ["metal fiber laser", "fiber laser", "metal laser", "metalfab", "xtool", "fiber"],
  ["laser cutter", "laser", "co2 laser"],
  ["lathe", "haas lathe", "tl-1", "tl1"],
  ["mill", "manual mill", "haas mill"],
  ["3d printer", "3d print", "printer", "print", "bambu", "fdm"],
  ["bandsaw", "band saw", "saw", "chop saw", "cut to length"],
  ["drill press", "drill"],
  ["tap", "tapping", "thread"],
  ["deburr", "debur", "sand", "file"],
  ["bend", "brake", "press brake"],
  ["powder coat", "powdercoat", "paint", "anodize"],
];

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * Finds the catalog process for a typed step name: exact label first, then
 * the alias groups above, then a prefix match. Returns null when nothing fits
 * (the step keeps the typed name so nothing is lost).
 */
export function matchProcess<T extends { label: string }>(name: string, options: T[]): T | null {
  const wanted = normalize(name);
  if (!wanted) return null;

  const exact = options.find((option) => normalize(option.label) === wanted);
  if (exact) return exact;

  for (const words of ALIASES) {
    if (!words.some((word) => normalize(word) === wanted)) continue;

    for (const word of words) {
      const hit = options.find((option) => normalize(option.label) === normalize(word));
      if (hit) return hit;
    }
  }

  return options.find((option) => normalize(option.label).startsWith(wanted) || wanted.startsWith(normalize(option.label))) ?? null;
}

export type StepStatus = "waiting" | "ready" | "inProgress" | "done";

export const STEP_STATUS_LABELS: Record<StepStatus, string> = {
  waiting: "Waiting",
  ready: "Ready",
  inProgress: "In progress",
  done: "Done",
};

/** Status for each step when a job is (re)built: first unfinished step is ready. */
export function initialStepStatuses(count: number): StepStatus[] {
  return Array.from({ length: count }, (_, index) => (index === 0 ? "ready" : "waiting"));
}

/** One-line progress like "Router ✅ → Tap 🔵 → Powder coat ⬜". */
export function stepChain(steps: { process: string; status: StepStatus }[]) {
  const icon: Record<StepStatus, string> = { waiting: "⬜", ready: "🟢", inProgress: "🔵", done: "✅" };
  return steps.map((step) => `${step.process} ${icon[step.status]}`).join(" → ");
}

// ---------------------------------------------------------------------------
// Onshape bill of materials (quantities for a released assembly)
// ---------------------------------------------------------------------------

export type BomRow = {
  elementId: string;
  partId: string;
  partNumber: string;
  name: string;
  quantity: number;
};

function asText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["value", "displayName", "name"]) {
      if (typeof record[key] === "string" || typeof record[key] === "number") return String(record[key]).trim();
    }
  }
  return "";
}

/**
 * Reads GET /api/assemblies/.../bom?indented=false (flattened) in either the
 * current { headers, rows } shape or the older { bomTable: { headers, items } }.
 */
export function parseBom(json: unknown): BomRow[] {
  const record = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const rows: BomRow[] = [];

  if (Array.isArray(record.rows) && Array.isArray(record.headers)) {
    const headerFor = (wanted: string[]) =>
      (record.headers as Record<string, unknown>[]).find((header) =>
        wanted.includes(String(header.propertyName ?? header.name ?? "").toLowerCase().replace(/\s+/g, "")),
      )?.id as string | undefined;
    const quantityId = headerFor(["quantity", "qty"]);
    const partNumberId = headerFor(["partnumber"]);
    const nameId = headerFor(["name"]);

    for (const raw of record.rows as Record<string, unknown>[]) {
      const values = (raw.headerIdToValue ?? {}) as Record<string, unknown>;
      const source = (raw.itemSource ?? {}) as Record<string, unknown>;
      const quantity = Number(asText(quantityId ? values[quantityId] : undefined));
      rows.push({
        elementId: typeof source.elementId === "string" ? source.elementId : "",
        partId: typeof source.partId === "string" ? source.partId : "",
        partNumber: asText(partNumberId ? values[partNumberId] : undefined),
        name: asText(nameId ? values[nameId] : undefined),
        quantity: Number.isFinite(quantity) && quantity > 0 ? Math.round(quantity) : 0,
      });
    }

    return rows;
  }

  const table = (record.bomTable && typeof record.bomTable === "object" ? record.bomTable : {}) as Record<string, unknown>;

  for (const raw of Array.isArray(table.items) ? (table.items as Record<string, unknown>[]) : []) {
    const source = (raw.itemSource ?? {}) as Record<string, unknown>;
    const quantity = Number(asText(raw.quantity));
    rows.push({
      elementId: typeof source.elementId === "string" ? source.elementId : String(raw.elementId ?? ""),
      partId: typeof source.partId === "string" ? source.partId : String(raw.partId ?? ""),
      partNumber: asText(raw.partNumber),
      name: asText(raw.name),
      quantity: Number.isFinite(quantity) && quantity > 0 ? Math.round(quantity) : 0,
    });
  }

  return rows;
}
