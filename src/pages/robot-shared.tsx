import { useQuery } from "convex/react";
import type { ComponentProps } from "react";
import { useState } from "react";
import { toast } from "sonner";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { RobotBoard } from "@convex/robot";
import { GATE_LABELS, shortDay, type CheckStatus, type GateState } from "@convex/lib/robotDomain";
import { cn } from "@/lib/utils";

/** The board for one season. Undefined while it loads. */
export function useRobotBoard(seasonId: Id<"seasons">): RobotBoard | undefined {
  return useQuery(api.robot.board, { seasonId });
}

export function errorText(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return message.match(/Uncaught Error:\s*([^\n]+)/)?.[1] ?? message;
}

/** Runs a mutation, shows what went wrong, and blocks double clicks. */
export function useRun() {
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, success?: string) {
    setBusy(true);
    try {
      await action();
      if (success) toast.success(success);
      return true;
    } catch (error) {
      toast.error(errorText(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, run };
}

export function NativeSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-10 rounded-[12px] border-[1.5px] border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:opacity-50 dark:bg-well",
        className,
      )}
      {...props}
    />
  );
}

export const CHECK_LAMPS: Record<CheckStatus, "off" | "green" | "red" | "amber" | "blue"> = {
  draft: "off",
  waiting: "amber",
  inReview: "blue",
  changes: "red",
  signOff: "amber",
  approved: "green",
  canceled: "off",
};

/** The short line under a step: how many parts, or when it's due. */
export function gateNote(gate: GateState) {
  if (gate.count && !gate.done) return `${gate.count.done} of ${gate.count.total}`;
  if (gate.dueDate && !gate.done) return shortDay(gate.dueDate);
  return "";
}

export function gateSummary(gates: GateState[]) {
  const current = gates.find((gate) => gate.current);
  if (!current) return "On the robot";
  const count = current.count ? `, ${current.count.done} of ${current.count.total} parts` : "";
  const due = current.dueDate ? `, ${current.late ? "was due" : "due"} ${shortDay(current.dueDate)}` : "";
  return `${GATE_LABELS[current.gate]}${count}${due}`;
}

/** Seven steps from requirements to on the robot. Filled is done, outlined is now, red is late. */
export function GateTrack({ gates, notes = false }: { gates: GateState[]; notes?: boolean }) {
  return (
    <ol className="grid grid-cols-7 gap-1.5" aria-label={`Now: ${gateSummary(gates)}`}>
      {gates.map((gate) => {
        const note = gateNote(gate);
        const state = gate.done ? "done" : gate.late ? "late" : gate.current ? "now" : "not started";
        const partway = !gate.done && gate.count && gate.count.total ? (gate.count.done / gate.count.total) * 100 : 0;

        return (
          <li key={gate.gate} title={`${GATE_LABELS[gate.gate]}: ${state}${note ? `, ${note}` : ""}`} className="min-w-0">
            <span
              className={cn(
                "relative block h-3 overflow-hidden rounded-full",
                gate.done ? "bg-[#2f6fd0] dark:bg-[#5c9bf2]" : "bg-foreground/10",
                gate.current && "ring-2 ring-[#2f6fd0] ring-offset-2 ring-offset-card dark:ring-[#5c9bf2]",
                gate.late && "ring-2 ring-[#e23945] ring-offset-2 ring-offset-card dark:ring-[#e23945]",
              )}
            >
              {partway > 0 && <span className="absolute inset-y-0 left-0 bg-[#2f6fd0]/55" style={{ width: `${partway}%` }} />}
            </span>
            <span className="sr-only">{`${GATE_LABELS[gate.gate]}: ${state}`}</span>
            {notes && (
              <span
                className={cn(
                  "mt-1.5 hidden h-4 truncate text-center text-xs tabular-nums md:block",
                  gate.late ? "font-semibold text-destructive" : "text-muted-foreground",
                )}
              >
                {note}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function timeAgo(at: number, now = Date.now()) {
  const minutes = Math.round((now - at) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
