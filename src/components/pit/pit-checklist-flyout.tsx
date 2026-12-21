import { useMutation, useQuery } from "convex/react";
import {
  ArrowDown,
  ArrowUp,
  BatteryCharging,
  Check,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { usePitStore } from "@/stores/pit-store";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { BatterySummary } from "@convex/batteries";
import {
  BATTERY_THRESHOLDS,
  STATE_LABELS,
  batteryUseLabel,
  formatPercent,
  parseOptionalNumber,
} from "@convex/lib/batteryDomain";
import { batteryFieldsForMatch, type PitMatch } from "@convex/lib/pitDomain";

type Program = "frc_5199" | "frc_9271";

// Same keys as the Batteries app, so a pit laptop only enters the PIN once.
const PIN_KEY = "dolphin.batteries.pin";
const NAME_KEY = "dolphin.batteries.name";

function readStored(key: string) {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeStored(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Not remembered in private browsing; that's fine.
  }
}

function friendlyError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const uncaught = message.match(/Uncaught Error:\s*([^\n]+)/);
  return (uncaught?.[1] ?? message).replace(/^\[.*?\]\s*/g, "").split("\n")[0].slice(0, 200);
}

const fieldClass =
  "h-11 rounded-xl border-white/15 bg-white/[0.07] text-base text-white placeholder:text-white/40 focus-visible:border-white/40 focus-visible:ring-white/20";

export function PitChecklistFlyout({
  open,
  onClose,
  matches,
  defaultMatch,
  eventKey,
  program,
  countdown,
}: {
  open: boolean;
  onClose: () => void;
  /** Our matches, in order. */
  matches: PitMatch[];
  defaultMatch: PitMatch | null;
  eventKey: string | null;
  program: Program;
  countdown: (match: PitMatch) => string;
}) {
  const [pickedKey, setPickedKey] = useState<string | null>(null);

  // Follow the next match again each time the flyout opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setPickedKey(null);
  }

  const match = matches.find((row) => row.key === pickedKey) ?? defaultMatch ?? matches.at(-1) ?? null;
  const index = match ? matches.findIndex((row) => row.key === match.key) : -1;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <aside
      aria-label="Pit checklist"
      aria-hidden={!open}
      inert={!open}
      className={cn(
        "fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-white/10 bg-[#0d2250]/[0.97] text-white shadow-[-30px_0_60px_-20px_rgb(0_0_0/0.6)] backdrop-blur-xl transition-transform duration-500 ease-[cubic-bezier(0.2,0.9,0.25,1.05)]",
        open ? "translate-x-0" : "translate-x-[105%]",
      )}
    >
      <header className="flex items-start gap-3 border-b border-white/10 px-5 pt-5 pb-4">
        <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#d42a36] shadow-[0_8px_18px_-8px_rgb(212_42_54/0.8)]">
          <ListChecks className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-semibold tracking-[-0.03em] text-white">Pit checklist</h2>
          {match ? (
            <div className="mt-1 flex items-center gap-1 text-sm text-white/70">
              <button
                type="button"
                className="grid size-7 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30"
                disabled={index <= 0}
                onClick={() => setPickedKey(matches[index - 1]?.key ?? null)}
                aria-label="Previous match"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="font-semibold text-white">{match.label}</span>
              {match.ourAlliance && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide",
                    match.ourAlliance === "red" ? "bg-[#e5394a] text-white" : "bg-[#2b8fd6] text-white",
                  )}
                >
                  {match.ourAlliance}
                </span>
              )}
              <span className="truncate">· {countdown(match)}</span>
              <button
                type="button"
                className="grid size-7 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30"
                disabled={index < 0 || index >= matches.length - 1}
                onClick={() => setPickedKey(matches[index + 1]?.key ?? null)}
                aria-label="Next match"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          ) : (
            <p className="mt-1 text-sm text-white/65">No match on the schedule yet. Checks save under "Practice".</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="grid size-10 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
          aria-label="Close checklist"
        >
          <X className="size-5" />
        </button>
      </header>

      <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
        <BatteryLogger match={match} eventKey={eventKey} program={program} />
        <Checklist matchKey={match?.key ?? "practice"} alliance={match?.ourAlliance ?? null} />
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Which battery went in for this match
// ---------------------------------------------------------------------------

function BatteryLogger({ match, eventKey, program }: { match: PitMatch | null; eventKey: string | null; program: Program }) {
  const batteries = useQuery(api.batteries.list, { program });
  const access = useQuery(api.batteries.writeAccess, {});
  const startUse = useMutation(api.batteries.startUseWeb);
  const endUse = useMutation(api.batteries.endUseWeb);
  const checkPin = useMutation(api.batteries.checkPin);

  const [pin, setPin] = useState(() => readStored(PIN_KEY));
  const [name, setName] = useState(() => readStored(NAME_KEY));
  const [pinDraft, setPinDraft] = useState("");
  const [nameDraft, setNameDraft] = useState(name);
  const [selected, setSelected] = useState<Id<"batteries"> | null>(null);
  const [charge, setCharge] = useState("");
  const [resistance, setResistance] = useState("");
  const [busy, setBusy] = useState(false);

  const signedInAs = access?.signedInAs ?? null;
  const ready = Boolean(signedInAs || (pin && name));
  const credentials = signedInAs ? {} : { pin: pin || undefined, loggerName: name || undefined };

  const fields = match ? batteryFieldsForMatch(match) : null;
  const useLabel = fields ? batteryUseLabel({ kind: "match", ...fields }) : "Practice";
  const active = useMemo(
    () => (batteries ?? []).filter((battery) => !battery.retired),
    [batteries],
  );
  const inRobot = active.find((battery) => battery.openUse);
  const loggedForThis = inRobot && inRobot.openUse?.label === useLabel ? inRobot : null;

  // Competition batteries first, charged ones before the rest.
  const choices = useMemo(() => {
    const rank = (battery: BatterySummary) =>
      (battery.pool === "competition" ? 0 : 10) +
      (battery.state === "ready" ? 0 : battery.state === "in_robot" ? 1 : battery.state === "unknown" ? 2 : 3);
    return [...active].sort((a, b) => rank(a) - rank(b) || a.sortOrder - b.sortOrder);
  }, [active]);

  async function savePin(event: FormEvent) {
    event.preventDefault();

    if (!nameDraft.trim()) {
      toast.error("Enter your name.");
      return;
    }

    const result = await checkPin({ pin: pinDraft });

    if (!result.ok) {
      toast.error("That PIN isn't right.");
      return;
    }

    writeStored(PIN_KEY, pinDraft.trim());
    writeStored(NAME_KEY, nameDraft.trim());
    setPin(pinDraft.trim());
    setName(nameDraft.trim());
  }

  async function logBattery() {
    if (!selected) return;

    if (parseOptionalNumber(charge) === undefined || parseOptionalNumber(resistance) === undefined) {
      toast.error("Put the Beak on it and enter the charge % and IR.");
      return;
    }

    setBusy(true);

    try {
      // Whatever is in the robot comes out first (that's one full cycle for it).
      if (inRobot && (inRobot._id !== selected || inRobot.openUse?.label !== useLabel)) {
        await endUse({ ...credentials, batteryId: inRobot._id });
      }

      if (!(inRobot && inRobot._id === selected && inRobot.openUse?.label === useLabel)) {
        await startUse({
          ...credentials,
          batteryId: selected,
          kind: fields ? "match" : "practice",
          matchLevel: fields?.matchLevel,
          matchNumber: fields?.matchNumber,
          eventCode: eventKey && eventKey !== "demo" ? eventKey : undefined,
          notes: match && match.compLevel === "f" ? match.longLabel : undefined,
          chargePercent: parseOptionalNumber(charge),
          resistanceOhms: parseOptionalNumber(resistance),
        });
      }

      const battery = active.find((row) => row._id === selected);
      toast.success(`${battery?.displayName ?? "Battery"} logged for ${useLabel}.`);
      usePitStore.getState().toggleCheck(match?.key ?? "practice", "battery", true);
      setSelected(null);
      setCharge("");
      setResistance("");
    } catch (error) {
      toast.error(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h3 className="flex items-center gap-2 text-sm font-semibold text-white/80">
        <BatteryCharging className="size-4 text-[#ffc83d]" />
        Battery for {useLabel}
      </h3>

      {loggedForThis ? (
        <p className="mt-2 rounded-2xl bg-[#1f9d55]/20 px-4 py-3 text-[15px] text-white">
          <Check className="mr-1.5 inline size-4 text-[#5ee39a]" />
          <strong>{loggedForThis.displayName}</strong> is in for {useLabel}. Pick another below to swap it.
        </p>
      ) : inRobot ? (
        <p className="mt-2 text-sm text-white/65">
          {inRobot.displayName} is still in the robot from {inRobot.openUse?.label}. Picking a new one logs it out.
        </p>
      ) : (
        <p className="mt-2 text-sm text-white/65">Tap the battery going in.</p>
      )}

      {batteries === undefined ? (
        <div className="mt-3 h-24 animate-pulse rounded-2xl bg-white/5" />
      ) : choices.length === 0 ? (
        <p className="mt-3 text-sm text-white/65">No batteries yet. Add them in the Batteries app.</p>
      ) : (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {choices.map((battery) => {
            const isSelected = selected === battery._id;
            const weak = battery.health === "bad";
            return (
              <button
                key={battery._id}
                type="button"
                onClick={() => setSelected(isSelected ? null : battery._id)}
                className={cn(
                  "rounded-2xl border px-2.5 py-2.5 text-left transition-[transform,background-color,border-color] duration-200 ease-[cubic-bezier(0.3,1.5,0.5,1)] active:scale-95",
                  isSelected
                    ? "border-[#ffc83d] bg-[#ffc83d]/15"
                    : "border-white/10 bg-white/[0.05] hover:border-white/30 hover:bg-white/10",
                )}
              >
                <span className="block truncate text-[15px] font-semibold">{battery.name}</span>
                <span
                  className={cn(
                    "mt-0.5 block truncate text-xs",
                    battery.state === "ready" ? "text-[#5ee39a]" : battery.state === "in_robot" ? "text-[#7cc4ff]" : "text-white/55",
                    weak && "text-[#ff8a94]",
                  )}
                >
                  {weak
                    ? "High IR"
                    : battery.state === "ready" || battery.state === "needs_charge"
                      ? formatPercent(battery.lastChargePercent)
                      : STATE_LABELS[battery.state]}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {selected &&
        (ready ? (
          <div className="mt-3 space-y-3 rounded-2xl bg-white/[0.05] p-3">
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-white/65">
                Beak charge %
                <Input value={charge} onChange={(e) => setCharge(e.target.value)} inputMode="decimal" placeholder="e.g. 100" className={cn(fieldClass, "mt-1")} />
              </label>
              <label className="text-xs text-white/65">
                Beak IR (Ω)
                <Input value={resistance} onChange={(e) => setResistance(e.target.value)} inputMode="decimal" placeholder="e.g. 0.012" className={cn(fieldClass, "mt-1")} />
              </label>
            </div>
            {parseOptionalNumber(charge) !== undefined && parseOptionalNumber(charge)! < BATTERY_THRESHOLDS.readyChargePercent && (
              <p className="text-xs text-[#ffc83d]">That's under {BATTERY_THRESHOLDS.readyChargePercent}%. Grab a fuller one if you can.</p>
            )}
            <Button
              type="button"
              variant="cta"
              size="lg"
              className="w-full"
              pending={busy}
              disabled={parseOptionalNumber(charge) === undefined || parseOptionalNumber(resistance) === undefined}
              onClick={logBattery}
            >
              Log it for {useLabel}
            </Button>
            <p className="text-center text-xs text-white/50">Logging as {signedInAs ?? name}</p>
          </div>
        ) : access && !access.pinConfigured ? (
          <p className="mt-3 rounded-2xl bg-white/[0.05] p-3 text-sm text-white/70">
            Sign in to Dolphin Apps on this laptop to log batteries. A mentor can also set a pit PIN (<code>BATTERY_PIN</code> in Convex).
          </p>
        ) : (
          <form onSubmit={savePin} className="mt-3 space-y-2 rounded-2xl bg-white/[0.05] p-3">
            <p className="flex items-center gap-1.5 text-sm text-white/75">
              <KeyRound className="size-4" /> Enter the pit PIN once on this laptop.
            </p>
            <Input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder="Your name" autoComplete="name" className={fieldClass} />
            <Input value={pinDraft} onChange={(e) => setPinDraft(e.target.value)} placeholder="PIN" type="password" inputMode="numeric" autoComplete="off" className={fieldClass} />
            <Button type="submit" className="w-full">Continue</Button>
          </form>
        ))}
    </section>
  );
}

// ---------------------------------------------------------------------------
// The checklist itself
// ---------------------------------------------------------------------------

function Checklist({ matchKey, alliance }: { matchKey: string; alliance: "red" | "blue" | null }) {
  const checklist = usePitStore((state) => state.checklist);
  const checked = usePitStore((state) => state.checks[matchKey]);
  const toggleCheck = usePitStore((state) => state.toggleCheck);
  const clearChecks = usePitStore((state) => state.clearChecks);
  const addItem = usePitStore((state) => state.addChecklistItem);
  const removeItem = usePitStore((state) => state.removeChecklistItem);
  const moveItem = usePitStore((state) => state.moveChecklistItem);
  const resetChecklist = usePitStore((state) => state.resetChecklist);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  const done = new Set(checked ?? []);
  const doneCount = checklist.filter((item) => done.has(item.id)).length;
  const allDone = checklist.length > 0 && doneCount === checklist.length;

  function label(item: { id: string; text: string }) {
    if (item.id === "bumpers" && alliance) {
      return `Bumpers on: ${alliance.toUpperCase()}`;
    }
    return item.text;
  }

  return (
    <section>
      <div className="flex items-center gap-2">
        <h3 className="flex-1 text-sm font-semibold text-white/80">
          {allDone ? "Ready to queue" : `${doneCount} of ${checklist.length} done`}
        </h3>
        {!editing && doneCount > 0 && (
          <button type="button" onClick={() => clearChecks(matchKey)} className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-white/60 hover:bg-white/10 hover:text-white">
            <RotateCcw className="size-3.5" /> Uncheck all
          </button>
        )}
        <button
          type="button"
          onClick={() => setEditing((value) => !value)}
          className={cn("flex items-center gap-1 rounded-full px-2.5 py-1 text-xs hover:bg-white/10", editing ? "bg-white/15 text-white" : "text-white/60 hover:text-white")}
        >
          <Pencil className="size-3.5" /> {editing ? "Done" : "Edit list"}
        </button>
      </div>

      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className={cn("h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(0.3,1.3,0.5,1)]", allDone ? "bg-[#5ee39a]" : "bg-[#ffc83d]")}
          style={{ width: `${checklist.length ? (doneCount / checklist.length) * 100 : 0}%` }}
        />
      </div>

      <ul className="mt-3 space-y-1.5">
        {checklist.map((item, itemIndex) => {
          const isDone = done.has(item.id);
          const bumperClass =
            item.id === "bumpers" && alliance ? (alliance === "red" ? "text-[#ff8a94]" : "text-[#7cc4ff]") : "";

          return (
            <li key={item.id}>
              {editing ? (
                <div className="flex items-center gap-1 rounded-2xl bg-white/[0.05] py-1.5 pr-1.5 pl-4">
                  <span className="flex-1 text-[15px]">{item.text}</span>
                  <button type="button" className="grid size-8 place-items-center rounded-full text-white/60 hover:bg-white/10 disabled:opacity-25" disabled={itemIndex === 0} onClick={() => moveItem(item.id, -1)} aria-label="Move up">
                    <ArrowUp className="size-4" />
                  </button>
                  <button type="button" className="grid size-8 place-items-center rounded-full text-white/60 hover:bg-white/10 disabled:opacity-25" disabled={itemIndex === checklist.length - 1} onClick={() => moveItem(item.id, 1)} aria-label="Move down">
                    <ArrowDown className="size-4" />
                  </button>
                  <button type="button" className="grid size-8 place-items-center rounded-full text-[#ff8a94] hover:bg-[#d42a36]/25" onClick={() => removeItem(item.id)} aria-label={`Remove ${item.text}`}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => toggleCheck(matchKey, item.id)}
                  aria-pressed={isDone}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors",
                    isDone ? "bg-white/[0.03] text-white/45" : "bg-white/[0.07] hover:bg-white/[0.12]",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-7 shrink-0 place-items-center rounded-full border-2 transition-[transform,background-color,border-color] duration-300 ease-[cubic-bezier(0.3,1.6,0.5,1)]",
                      isDone ? "scale-100 border-[#5ee39a] bg-[#5ee39a] text-[#0d2250]" : "border-white/35",
                    )}
                  >
                    {isDone && <Check className="size-4" strokeWidth={3} />}
                  </span>
                  <span className={cn("text-[15px] leading-snug", isDone && "line-through decoration-white/30", !isDone && bumperClass)}>
                    {label(item)}
                  </span>
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {editing && (
        <div className="mt-3 space-y-2">
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!draft.trim()) return;
              addItem(draft);
              setDraft("");
            }}
          >
            <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a step" className={fieldClass} />
            <Button type="submit" size="icon" className="size-11 shrink-0" aria-label="Add step">
              <Plus className="size-5" />
            </Button>
          </form>
          <button type="button" onClick={resetChecklist} className="text-xs text-white/55 underline-offset-4 hover:text-white hover:underline">
            Go back to the starter list
          </button>
        </div>
      )}
    </section>
  );
}
