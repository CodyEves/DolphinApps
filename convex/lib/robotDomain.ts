// Pure rules for the Robot tracker: design gates, the CAD check checklist, and
// what needs attention. No Convex code, so everything here can be unit tested.
//
// The gates follow SOP DES-003 (requirements, layout, detailed CAD, review,
// release) plus the two the shop adds: made, and on the robot.

import { isOnshapeId, FAB_DONE_STATUSES, PRE_RELEASE_STATUSES } from "./onshapeDomain";

// ---------------------------------------------------------------------------
// Gates
// ---------------------------------------------------------------------------

export const GATES = ["requirements", "layout", "detail", "check", "release", "made", "installed"] as const;
export type Gate = (typeof GATES)[number];

/** Marked done by a lead or mentor. The rest are worked out from checks and parts. */
export const MANUAL_GATES: readonly Gate[] = ["requirements", "layout", "detail"];

export const GATE_LABELS: Record<Gate, string> = {
  requirements: "Requirements",
  layout: "Layout",
  detail: "Detailed CAD",
  check: "CAD check",
  release: "Released",
  made: "Made",
  installed: "On robot",
};

export type GateState = {
  gate: Gate;
  done: boolean;
  /** The first gate that isn't done. */
  current: boolean;
  late: boolean;
  dueDate: string | null;
  /** For gates counted from parts: how many of how many. */
  count: { done: number; total: number } | null;
};

export type GateInput = {
  rows: { gate: string; dueDate?: string; doneAt?: number }[];
  checks: { status: CheckStatus }[];
  parts: { status: string }[];
  /** Shop-local YYYY-MM-DD. */
  today: string;
};

export function gateStates({ rows, checks, parts, today }: GateInput): GateState[] {
  const rowFor = new Map(rows.map((row) => [row.gate, row]));
  const live = parts.filter((part) => part.status !== "deprecated");
  const released = live.filter((part) => !PRE_RELEASE_STATUSES.has(part.status)).length;
  const made = live.filter((part) => FAB_DONE_STATUSES.has(part.status)).length;
  const installed = live.filter((part) => part.status === "onRobot").length;
  const allOf = (count: number) => live.length > 0 && count === live.length;

  // Parts gates wait for
  // the check, so releasing one bracket never makes a subsystem look finished.
  const checkDone = checks.some((check) => check.status === "approved") && !checks.some((check) => isOpenCheck(check.status));
  // Submitting a check says the detailed CAD is finished.
  const submitted = checkDone || checks.some((check) => isOpenCheck(check.status) && check.status !== "draft");
  const releaseDone = checkDone && allOf(released);
  const madeDone = releaseDone && allOf(made);
  const done: Record<Gate, boolean> = {
    requirements: submitted || !!rowFor.get("requirements")?.doneAt,
    layout: submitted || !!rowFor.get("layout")?.doneAt,
    detail: submitted || !!rowFor.get("detail")?.doneAt,
    check: checkDone,
    release: releaseDone,
    made: madeDone,
    installed: madeDone && allOf(installed),
  };
  const counts: Partial<Record<Gate, number>> = { release: released, made, installed };
  const current = GATES.find((gate) => !done[gate]);

  return GATES.map((gate) => {
    const dueDate = rowFor.get(gate)?.dueDate ?? null;
    const count = counts[gate];
    return {
      gate,
      done: done[gate],
      current: gate === current,
      late: !done[gate] && !!dueDate && dueDate < today,
      dueDate,
      count: count === undefined || live.length === 0 ? null : { done: count, total: live.length },
    };
  });
}

// ---------------------------------------------------------------------------
// CAD checks
// ---------------------------------------------------------------------------

export const CHECK_STATUSES = ["draft", "waiting", "inReview", "changes", "signOff", "approved", "canceled"] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];

export const CHECK_STATUS_LABELS: Record<CheckStatus, string> = {
  draft: "Self-check",
  waiting: "Needs a checker",
  inReview: "Being checked",
  changes: "Changes needed",
  signOff: "Needs sign-off",
  approved: "Approved",
  canceled: "Canceled",
};

export function isOpenCheck(status: CheckStatus) {
  return status !== "approved" && status !== "canceled";
}

export type ItemResult = "pending" | "pass" | "fail" | "na";
/** Someone who looked at an item and agrees with its current result. */
export type CheckMark = { by: string; at: number };
export type CheckItem<Mark extends CheckMark = CheckMark> = { key: string; selfOk: boolean; result: ItemResult; marks: Mark[] };

/** The checklist, from SOPs DES-001 and DES-003. Keys are stored, so never reuse one. */
export const CHECKLIST: { group: string; items: { key: string; text: string; how: string }[] }[] = [
  {
    group: "Model",
    items: [
      { key: "names", text: "Every part has a real name and a material", how: "No “Part 1”. Without materials the robot's weight is wrong." },
      { key: "defined", text: "Sketches are fully defined and nothing shows an error", how: "No blue lines, and no red features in the tree." },
      { key: "foundation", text: "It's built on the current layout and up-to-date parts", how: "Check that derived sketches and linked versions are the latest. Good parts on a stale layout still don't fit." },
      { key: "cots", text: "Bought parts are the real models", how: "MKCad or the vendor's Onshape model, not a look-alike or an imported STEP." },
    ],
  },
  {
    group: "Fit",
    items: [
      { key: "inRobot", text: "It's in the top-level robot assembly, on the robot origin", how: "Open the full robot, not just this subsystem." },
      { key: "interference", text: "Check Interference is clean with its neighbors", how: "Gear teeth and shaft fits may overlap. Anything else is a mistake." },
      { key: "motion", text: "It moves through its full travel without hitting anything", how: "Drag it stowed to deployed, with bumpers and game pieces in place. Show the hard stops." },
      { key: "limits", text: "It fits the size and weight limits", how: "Frame perimeter, height, extension, and this subsystem's share of the weight." },
    ],
  },
  {
    group: "Power",
    items: [
      { key: "drive", text: "Every motor, belt, chain and gear is in the CAD", how: "Follow the power from each motor to what it moves." },
      { key: "lengths", text: "Belts are stock lengths, chains are whole links, ratios are written down", how: "Put each ratio in Parts > Transmissions." },
    ],
  },
  {
    group: "Making it",
    items: [
      { key: "makeable", text: "Our machines can make every part", how: "Router slots wider than the cutter, inside corners filleted, no special tools." },
      { key: "stock", text: "Thickness and material match stock we have", how: "Measure the real sheet before you trust the number." },
      { key: "assembly", text: "You can put it together and reach every fastener", how: "Say the assembly order out loud. Can a wrench fit?" },
    ],
  },
  {
    group: "Working with the robot",
    items: [
      { key: "wiring", text: "Wires, sensors and motor controllers have a place", how: "Ask someone from electrical if you aren't sure." },
      { key: "software", text: "Programming can control it", how: "Limits, homing, and where each sensor reads." },
      { key: "repair", text: "It can be fixed in the pit between matches", how: "What breaks first, and how long is the swap?" },
    ],
  },
];

export const CHECKLIST_KEYS = CHECKLIST.flatMap((group) => group.items.map((item) => item.key));

export function checklistText(key: string) {
  for (const group of CHECKLIST) {
    const item = group.items.find((candidate) => candidate.key === key);
    if (item) return item.text;
  }
  return key;
}

export function newCheckItems() {
  return CHECKLIST_KEYS.map((key) => ({ key, selfOk: false, result: "pending" as const, marks: [] }));
}

/**
 * Records that someone checked an item. Agreeing with the current result adds
 * a name next to it; changing the result starts the list over with one name.
 * "pending" takes your own name back off.
 */
export function markItem<Mark extends CheckMark>(item: CheckItem<Mark>, result: ItemResult, mark: Mark): CheckItem<Mark> {
  const others = item.marks.filter((existing) => existing.by !== mark.by);

  if (result === "pending") return { ...item, marks: others, result: others.length ? item.result : "pending" };
  if (result !== item.result) return { ...item, result, marks: [mark] };
  // Keep the first time they checked it.
  return others.length < item.marks.length ? item : { ...item, marks: [...item.marks, mark] };
}

/** Why the designer can't send it yet, or null. */
export function submitProblem(items: Pick<CheckItem, "selfOk" | "result">[], openMustFix: number) {
  const left = items.filter((item) => !item.selfOk).length;
  if (left) return `${left} self-check item${left === 1 ? " isn't" : "s aren't"} ticked yet.`;
  if (openMustFix) return `${openMustFix} must-fix item${openMustFix === 1 ? " is" : "s are"} still open.`;
  return null;
}

/** Why the checker can't pass it yet, or null. */
export function passProblem(items: Pick<CheckItem, "selfOk" | "result">[], openMustFix: number) {
  const pending = items.filter((item) => item.result === "pending").length;
  if (pending) return `${pending} item${pending === 1 ? "" : "s"} still to check.`;
  if (openMustFix || items.some((item) => item.result === "fail")) return "Something still needs fixing. Send it back instead.";
  return null;
}

/** After changes: failed items are checked again; the designer re-confirms them too. */
export function itemsAfterSendBack<Mark extends CheckMark>(items: CheckItem<Mark>[]) {
  return items.map((item) => (item.result === "fail" ? { ...item, selfOk: false } : item));
}

export function itemsAfterResubmit<Mark extends CheckMark>(items: CheckItem<Mark>[]) {
  return items.map((item) => (item.result === "fail" ? { ...item, result: "pending" as const, marks: [] } : item));
}

// ---------------------------------------------------------------------------
// Who can do what on a check
// ---------------------------------------------------------------------------

export type CheckAccess = {
  isDesigner: boolean;
  /** Tick self-check items, and mark fixes done. */
  canSelfCheck: boolean;
  canSubmit: boolean;
  /** Take it on as the teammate checker. */
  canClaim: boolean;
  /** Mark checklist items and list things to fix. */
  canReview: boolean;
  /** Passing it means it's approved, not just ready for sign-off. */
  canApprove: boolean;
  canCancel: boolean;
};

const SIGN_OFF_ROLES = new Set(["lead", "mentor", "instructor", "admin"]);

export function canSignOff(role: string) {
  return SIGN_OFF_ROLES.has(role);
}

/**
 * Nobody checks or signs off their own CAD, whatever their role. Any lead or
 * mentor can mark items at any point after it's submitted, without claiming it.
 */
export function checkAccess(
  check: { status: CheckStatus; designer: string; checker: string | null },
  person: { id: string; role: string },
): CheckAccess {
  const isDesigner = check.designer === person.id;
  const senior = canSignOff(person.role);
  const withDesigner = check.status === "draft" || check.status === "changes";
  const submitted = check.status === "waiting" || check.status === "inReview" || check.status === "signOff";

  return {
    isDesigner,
    canSelfCheck: isDesigner && withDesigner,
    canSubmit: isDesigner && withDesigner,
    canClaim: !isDesigner && check.status === "waiting",
    canReview: !isDesigner && submitted && (senior || (check.checker === person.id && check.status === "inReview")),
    canApprove: !isDesigner && submitted && senior,
    canCancel: isOpenCheck(check.status) && (isDesigner || senior),
  };
}

// ---------------------------------------------------------------------------
// Onshape links and the automatic part scan
// ---------------------------------------------------------------------------

export type OnshapeLink = { documentId: string; wvm: "w" | "v" | "m"; wvmId: string; elementId: string | null };

/** Reads an Onshape document link. Returns null for anything else. */
export function parseOnshapeLink(value: string): OnshapeLink | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !(url.hostname === "onshape.com" || url.hostname.endsWith(".onshape.com"))) return null;

  const match = /^\/documents\/([^/]+)\/([wvm])\/([^/]+)(?:\/e\/([^/]+))?\/?$/.exec(url.pathname);
  if (!match || !isOnshapeId(match[1]) || !isOnshapeId(match[3])) return null;
  if (match[4] && !isOnshapeId(match[4])) return null;
  return { documentId: match[1], wvm: match[2] as "w" | "v" | "m", wvmId: match[3], elementId: match[4] ?? null };
}

export type ScanFinding = { part: string; problem: string };
export type ScanResult = { partCount: number; findings: ScanFinding[] };

const MAX_FINDINGS = 60;

/** Reads GET /api/parts/d/.../e/... and lists what the SOP says is missing. */
export function scanParts(json: unknown): ScanResult {
  if (!Array.isArray(json)) throw new Error("Onshape sent back something unexpected. Check the parts by hand.");

  const parts = (json as Record<string, unknown>[]).filter(
    (part) => part && typeof part === "object" && (part.bodyType === undefined || part.bodyType === "solid" || part.bodyType === "sheet"),
  );
  const names = new Map<string, number>();
  const findings: ScanFinding[] = [];

  for (const part of parts) {
    const name = typeof part.name === "string" && part.name.trim() ? part.name.trim() : "Unnamed part";
    const material = part.material && typeof part.material === "object" ? (part.material as Record<string, unknown>) : null;
    const materialName = typeof material?.displayName === "string" ? material.displayName : "";

    names.set(name, (names.get(name) ?? 0) + 1);
    if (/^(part|surface|unnamed part)\s*\d*$/i.test(name)) findings.push({ part: name, problem: "Needs a real name" });
    if (!material) findings.push({ part: name, problem: "No material set" });
    if (/acrylic|pmma|plexiglas/i.test(materialName)) findings.push({ part: name, problem: "Acrylic isn't allowed on the robot; it shatters" });
  }

  for (const [name, count] of names) {
    if (count > 1) findings.push({ part: name, problem: `${count} parts share this name` });
  }

  return { partCount: parts.length, findings: findings.slice(0, MAX_FINDINGS) };
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export const TASK_STATUSES = ["todo", "doing", "blocked", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  doing: "In progress",
  blocked: "Blocked",
  done: "Done",
};

export const TASK_AREAS = ["design", "manufacturing", "build", "electrical", "programming", "other"] as const;
export type TaskArea = (typeof TASK_AREAS)[number];

export const TASK_AREA_LABELS: Record<TaskArea, string> = {
  design: "Design",
  manufacturing: "Manufacturing",
  build: "Build",
  electrical: "Electrical",
  programming: "Programming",
  other: "Other",
};

export function isDayKey(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toISOString().slice(0, 10) === value;
}

/** Late first, then by due date, then urgent, then oldest. Undated tasks go last. */
export function compareTasks(
  a: { dueDate?: string | null; urgent: boolean; createdAt: number },
  b: { dueDate?: string | null; urgent: boolean; createdAt: number },
) {
  return (
    (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || Number(b.urgent) - Number(a.urgent) || a.createdAt - b.createdAt
  );
}

// ---------------------------------------------------------------------------
// What needs attention
// ---------------------------------------------------------------------------

export type Attention = { level: "red" | "amber"; subsystem: string; text: string; path: string };

export type AttentionInput = {
  subsystem: { id: string; name: string };
  gates: GateState[];
  tasks: { title: string; status: TaskStatus; dueDate: string | null; assigned: boolean; blockedReason: string }[];
  checks: { id: string; title: string; status: CheckStatus }[];
  /** Parts released from Onshape while no CAD check was approved. */
  uncheckedReleases: number;
  blockingOrders: string[];
  today: string;
};

export function attentionFor(input: AttentionInput): Attention[] {
  const { subsystem, gates, tasks, checks, today } = input;
  const systemPath = `/robot/systems/${subsystem.id}`;
  const list: Attention[] = [];
  const add = (level: Attention["level"], text: string, path = systemPath) => list.push({ level, subsystem: subsystem.name, text, path });

  for (const task of tasks) {
    if (task.status === "blocked") add("red", `Blocked: ${task.title}${task.blockedReason ? ` (${task.blockedReason})` : ""}`);
  }
  for (const order of input.blockingOrders) add("red", `Waiting on a blocking order: ${order}`, "/parts/orders");

  const late = gates.find((gate) => gate.late);
  if (late) add("red", `${GATE_LABELS[late.gate]} was due ${shortDay(late.dueDate!)}`);

  const overdue = tasks.filter((task) => task.status !== "done" && task.status !== "blocked" && task.dueDate && task.dueDate < today);
  if (overdue.length === 1) add("red", `Overdue: ${overdue[0].title}`);
  if (overdue.length > 1) add("red", `${overdue.length} tasks are overdue`);

  if (input.uncheckedReleases) {
    add("amber", `${input.uncheckedReleases} part${input.uncheckedReleases === 1 ? " was" : "s were"} released without a CAD check`);
  }
  for (const check of checks) {
    if (check.status === "waiting") add("amber", `CAD check needs a checker: ${check.title}`, `/robot/checks/${check.id}`);
    if (check.status === "signOff") add("amber", `CAD check needs a lead or mentor: ${check.title}`, `/robot/checks/${check.id}`);
  }

  const unowned = tasks.filter((task) => task.status !== "done" && !task.assigned).length;
  if (unowned) add("amber", `${unowned} task${unowned === 1 ? " has" : "s have"} nobody on ${unowned === 1 ? "it" : "them"}`);

  return list;
}

/** "Jan 23" for a YYYY-MM-DD day. */
export function shortDay(dayKey: string) {
  return new Date(`${dayKey}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
