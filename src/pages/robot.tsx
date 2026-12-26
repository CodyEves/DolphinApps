import { useMutation } from "convex/react";
import { ArrowLeftIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { RobotBoard, RobotSubsystem } from "@convex/robot";
import { GATES, GATE_LABELS, MANUAL_GATES, isOpenCheck, shortDay, type Attention, type GateState } from "@convex/lib/robotDomain";
import { OledDisplay, StatusLamp } from "@/components/hardware-ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { EmptyState, PageHeader, RequireSeason } from "@/pages/parts-app";
import { CheckRow } from "@/pages/robot-checks";
import { GateTrack, gateSummary, useRobotBoard, useRun } from "@/pages/robot-shared";
import { AddTasks, TaskCard } from "@/pages/robot-tasks";

export function RobotOverviewPage() {
  return <RequireSeason>{(_overview, active) => <Overview seasonId={active.season!._id} />}</RequireSeason>;
}

function Headline({ label, value, note, lamp }: { label: string; value: string | number; note?: string; lamp: "off" | "green" | "red" | "amber" | "blue" }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-xs font-medium text-white/70">
        <StatusLamp state={lamp} size="xs" />
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold text-white tabular-nums">{value}</p>
      {note && <p className="text-xs text-white/70">{note}</p>}
    </div>
  );
}

function AttentionRow({ item }: { item: Attention }) {
  return (
    <li>
      <Link
        to={item.path}
        className="flex items-start gap-2.5 px-4 py-2.5 text-sm outline-none hover:bg-accent focus-visible:bg-accent"
      >
        <StatusLamp state={item.level} size="xs" className="mt-1.5" />
        <span className="min-w-0 flex-1">
          <span className="font-semibold">{item.subsystem}</span> <span className="break-words">{item.text}</span>
        </span>
        <ChevronRightIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  );
}

const FIRST_SHOWN = 6;

function AttentionList({ items }: { items: Attention[] }) {
  const [all, setAll] = useState(false);
  if (!items.length) return null;

  return (
    <section className="mb-8">
      <h2 className="mb-2 text-lg font-semibold">Needs attention</h2>
      <ul className="chassis-panel divide-y overflow-hidden rounded-[18px]">
        {(all ? items : items.slice(0, FIRST_SHOWN)).map((item, index) => (
          <AttentionRow key={`${item.subsystem}-${item.text}-${index}`} item={item} />
        ))}
      </ul>
      {items.length > FIRST_SHOWN && (
        <Button variant="link" className="mt-2" onClick={() => setAll((value) => !value)}>
          {all ? "Show fewer" : `Show all ${items.length}`}
        </Button>
      )}
    </section>
  );
}

function SubsystemRow({ row }: { row: RobotSubsystem }) {
  const facts = [
    row.openTasks ? `${row.openTasks} open task${row.openTasks === 1 ? "" : "s"}` : "No open tasks",
    row.blockedTasks ? `${row.blockedTasks} blocked` : "",
    row.openChecks ? `${row.openChecks} in CAD check` : "",
  ].filter(Boolean);

  return (
    <li>
      <Link
        to={`/robot/systems/${row.id}`}
        className="grid gap-x-6 gap-y-3 px-4 py-4 outline-none hover:bg-accent/60 focus-visible:bg-accent md:grid-cols-[13rem_minmax(0,1fr)] md:items-start"
      >
        <span className="min-w-0">
          <span className="block font-semibold">{row.name}</span>
          <span className="block text-sm md:hidden">{gateSummary(row.gates)}</span>
          <span className={cn("block text-xs text-muted-foreground", row.blockedTasks > 0 && "text-destructive")}>{facts.join(" · ")}</span>
        </span>
        <span className="md:pt-1.5">
          <GateTrack gates={row.gates} notes />
        </span>
      </Link>
    </li>
  );
}

function Overview({ seasonId }: { seasonId: Id<"seasons"> }) {
  const board = useRobotBoard(seasonId);
  if (!board) return <EmptyState>Loading the robot…</EmptyState>;

  const mine = board.tasks.filter((task) => task.mine);
  const myChecks = board.checks.filter((check) => check.needsMe);
  const openChecks = board.checks.filter((check) => isOpenCheck(check.status));
  const late = board.tasks.filter((task) => task.late).length;
  const urgent = board.attention.filter((item) => item.level === "red").length;
  const installed = board.subsystems.filter((row) => row.gates.every((gate) => gate.done)).length;

  return (
    <>
      <PageHeader title={`${board.team} robot`} description={`Where every subsystem is for ${board.seasonName}, from requirements to on the robot.`} />

      <OledDisplay className="mb-8 p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
          <Headline label="On the robot" value={`${installed} of ${board.subsystems.length}`} note="subsystems" lamp={installed ? "green" : "off"} />
          <Headline label="Open tasks" value={board.tasks.length} note={late ? `${late} late` : "none late"} lamp={late ? "red" : board.tasks.length ? "blue" : "off"} />
          <Headline
            label="CAD checks open"
            value={openChecks.length}
            note={`${openChecks.filter((check) => check.status === "waiting" || check.status === "signOff").length} waiting on someone`}
            lamp={openChecks.length ? "amber" : "off"}
          />
          <Headline label="Late or blocked" value={urgent} lamp={urgent ? "red" : "green"} />
        </div>
      </OledDisplay>

      {(myChecks.length > 0 || mine.length > 0) && (
        <section className="mb-8">
          <h2 className="mb-2 text-lg font-semibold">Your turn</h2>
          <div className="grid gap-2 md:grid-cols-2">
            {myChecks.map((check) => (
              <CheckRow key={check.id} check={check} />
            ))}
            {mine.map((task) => (
              <TaskCard key={task.id} task={task} board={board} seasonId={seasonId} />
            ))}
          </div>
        </section>
      )}

      <AttentionList items={board.attention} />

      <section>
        <h2 className="mb-2 text-lg font-semibold">Subsystems</h2>
        {board.subsystems.length === 0 ? (
          <EmptyState>No subsystems yet. An admin adds them in Parts Admin.</EmptyState>
        ) : (
          <div className="chassis-panel overflow-hidden rounded-[18px]">
            <div className="hidden gap-x-6 border-b px-4 py-2.5 md:grid md:grid-cols-[13rem_minmax(0,1fr)]" aria-hidden="true">
              <span />
              <span className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-muted-foreground">
                {GATES.map((gate) => (
                  <span key={gate}>{GATE_LABELS[gate]}</span>
                ))}
              </span>
            </div>
            <ul className="divide-y">
              {board.subsystems.map((row) => (
                <SubsystemRow key={row.id} row={row} />
              ))}
            </ul>
          </div>
        )}
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------
// One subsystem
// ---------------------------------------------------------------------------

export function RobotSystemPage() {
  const { subsystemId } = useParams();
  return <RequireSeason>{(_overview, active) => <SystemDetail seasonId={active.season!._id} subsystemId={subsystemId ?? ""} />}</RequireSeason>;
}

const AUTO_GATE_HINTS: Partial<Record<GateState["gate"], string>> = {
  check: "Done when a CAD check is approved and none are open",
  release: "Done when every part is released in Onshape",
  made: "Done when every part is made",
  installed: "Done when every part is marked on the robot",
};

function GateRow({ gate, subsystemId, canManage }: { gate: GateState; subsystemId: Id<"subsystems">; canManage: boolean }) {
  const setGate = useMutation(api.robot.setGate);
  const { busy, run } = useRun();
  const manual = MANUAL_GATES.includes(gate.gate);
  const label = GATE_LABELS[gate.gate];
  const id = `gate-${gate.gate}`;

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
      <span className="flex min-w-0 flex-1 basis-32 items-start gap-2.5">
        {manual && canManage ? (
          <Checkbox
            id={id}
            className="mt-0.5"
            checked={gate.done}
            disabled={busy}
            onCheckedChange={(value) => void run(() => setGate({ subsystemId, gate: gate.gate, done: value === true }))}
          />
        ) : (
          <StatusLamp state={gate.done ? "green" : gate.late ? "red" : gate.current ? "blue" : "off"} className="mt-1" />
        )}
        <span>
          <label htmlFor={manual && canManage ? id : undefined} className="font-medium">
            {label}
            {gate.count && ` (${gate.count.done} of ${gate.count.total})`}
          </label>
          {!gate.done && AUTO_GATE_HINTS[gate.gate] && <span className="block text-xs text-muted-foreground">{AUTO_GATE_HINTS[gate.gate]}</span>}
        </span>
      </span>
      {canManage ? (
        <Input
          key={gate.dueDate ?? "none"}
          type="date"
          aria-label={`${label} target date`}
          defaultValue={gate.dueDate ?? ""}
          className={cn("w-38 px-2.5", gate.late && "border-destructive")}
          onBlur={(event) => {
            const dueDate = event.currentTarget.value || null;
            if (dueDate !== gate.dueDate) void run(() => setGate({ subsystemId, gate: gate.gate, dueDate }));
          }}
        />
      ) : (
        gate.dueDate && <span className={cn("text-muted-foreground", gate.late && "font-semibold text-destructive")}>Due {shortDay(gate.dueDate)}</span>
      )}
    </li>
  );
}

function SystemDetail({ seasonId, subsystemId }: { seasonId: Id<"seasons">; subsystemId: string }) {
  const board = useRobotBoard(seasonId);
  if (!board) return <EmptyState>Loading…</EmptyState>;
  const row = board.subsystems.find((item) => item.id === subsystemId);

  return (
    <>
      <Button asChild variant="link" size="sm" className="mb-3 px-0">
        <Link to="/robot">
          <ArrowLeftIcon aria-hidden="true" />
          All subsystems
        </Link>
      </Button>
      {row ? <SystemBody board={board} row={row} seasonId={seasonId} /> : <EmptyState>That subsystem isn't part of this season's robot.</EmptyState>}
    </>
  );
}

function SystemBody({ board, row, seasonId }: { board: RobotBoard; row: RobotSubsystem; seasonId: Id<"seasons"> }) {
  const tasks = board.tasks.filter((task) => task.subsystemId === row.id);
  const checks = board.checks.filter((check) => check.subsystemId === row.id);

  return (
    <>
      <PageHeader
        title={row.name}
        description={`Now: ${gateSummary(row.gates)}.${row.people.length ? ` On it: ${row.people.join(", ")}.` : ""}`}
        action={
          <Button asChild variant="outline">
            <Link to={`/robot/checks?new=${row.id}`}>Start a CAD check</Link>
          </Button>
        }
      />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-8">
          <section>
            <h2 className="mb-2 text-lg font-semibold">Tasks</h2>
            <div className="grid gap-2">
              {tasks.map((task) => (
                <TaskCard key={task.id} task={task} board={board} seasonId={seasonId} showSubsystem={false} />
              ))}
              {!tasks.length && <EmptyState>No open tasks for {row.name}.</EmptyState>}
              <AddTasks board={board} seasonId={seasonId} subsystemId={row.id} />
            </div>
          </section>
          <section>
            <h2 className="mb-2 text-lg font-semibold">CAD checks</h2>
            <div className="grid gap-2">
              {checks.map((check) => (
                <CheckRow key={check.id} check={check} />
              ))}
              {!checks.length && <EmptyState>None yet. Start one before you release parts.</EmptyState>}
            </div>
          </section>
        </div>
        <div className="space-y-8">
          <section>
            <h2 className="mb-2 text-lg font-semibold">Steps</h2>
            <ul className="chassis-panel divide-y rounded-[18px]">
              {row.gates.map((gate) => (
                <GateRow key={gate.gate} gate={gate} subsystemId={row.id} canManage={board.canManage} />
              ))}
            </ul>
            {!board.canManage && <p className="mt-2 text-xs text-muted-foreground">Leads and mentors set the dates.</p>}
          </section>
          {row.wrapup && (
            <section>
              <h2 className="mb-2 text-lg font-semibold">Last wrap-up, {shortDay(row.wrapup.dayKey)}</h2>
              <dl className="chassis-panel space-y-3 rounded-[18px] p-4 text-sm">
                {[
                  ["Done", row.wrapup.progress],
                  ["Next", row.wrapup.nextSteps],
                  ["Needs", row.wrapup.needs],
                ]
                  .filter(([, text]) => text)
                  .map(([label, text]) => (
                    <div key={label}>
                      <dt className="font-semibold">{label}</dt>
                      <dd className="break-words whitespace-pre-wrap text-muted-foreground">{text}</dd>
                    </div>
                  ))}
              </dl>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
