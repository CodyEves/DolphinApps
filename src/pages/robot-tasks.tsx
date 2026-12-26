import { useMutation, useQuery } from "convex/react";
import { PlusIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { RobotBoard, RobotTask } from "@convex/robot";
import { TASK_AREAS, TASK_AREA_LABELS, TASK_STATUSES, TASK_STATUS_LABELS, shortDay, type TaskArea, type TaskStatus } from "@convex/lib/robotDomain";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { EmptyState, PageHeader, RequireSeason } from "@/pages/parts-app";
import { NativeSelect, useRobotBoard, useRun } from "@/pages/robot-shared";

type FieldDefaults = Pick<RobotTask, "subsystemId" | "area" | "urgent" | "dueDate" | "assignees">;

/** Subsystem, area, due date, people. Shared by "add" and "edit". */
function TaskFields({ board, seasonId, defaults }: { board: RobotBoard; seasonId: Id<"seasons">; defaults: FieldDefaults }) {
  const people = useQuery(api.robot.people, { seasonId });
  const [chosen, setChosen] = useState(defaults.assignees);

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Label className="grid gap-1.5">
          Subsystem
          <NativeSelect name="subsystemId" defaultValue={defaults.subsystemId ?? ""}>
            <option value="">Whole robot</option>
            {board.subsystems.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </NativeSelect>
        </Label>
        <Label className="grid gap-1.5">
          Kind of work
          <NativeSelect name="area" defaultValue={defaults.area}>
            {TASK_AREAS.map((area) => (
              <option key={area} value={area}>
                {TASK_AREA_LABELS[area]}
              </option>
            ))}
          </NativeSelect>
        </Label>
        <Label className="grid gap-1.5">
          Due
          <Input type="date" name="dueDate" defaultValue={defaults.dueDate ?? ""} />
        </Label>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="task-people">Who's on it</Label>
        <div className="flex flex-wrap items-center gap-2">
          {chosen.map((person) => (
            <button
              key={person.id}
              type="button"
              className="rounded-full bg-secondary px-3 py-1.5 text-sm hover:line-through"
              aria-label={`Take ${person.name} off`}
              onClick={() => setChosen((list) => list.filter((item) => item.id !== person.id))}
            >
              {person.name} ×<input type="hidden" name="assignee" value={person.id} />
            </button>
          ))}
          <NativeSelect
            id="task-people"
            value=""
            onChange={(event) => {
              const person = people?.find((item) => item.id === event.target.value);
              if (person) setChosen((list) => [...list, person]);
            }}
          >
            <option value="">Add a person</option>
            {people
              ?.filter((person) => !chosen.some((item) => item.id === person.id))
              .map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
          </NativeSelect>
        </div>
      </div>
      <Label className="flex w-fit items-center gap-2 font-normal">
        <Checkbox name="urgent" defaultChecked={defaults.urgent} />
        Urgent
      </Label>
    </>
  );
}

function readFields(form: HTMLFormElement) {
  const data = new FormData(form);
  return {
    subsystemId: (String(data.get("subsystemId") ?? "") || null) as Id<"subsystems"> | null,
    area: String(data.get("area")) as TaskArea,
    urgent: data.get("urgent") !== null,
    dueDate: String(data.get("dueDate") ?? "") || null,
    assigneeProfileIds: data.getAll("assignee").map(String) as Id<"profiles">[],
  };
}

export function AddTasks({ board, seasonId, subsystemId = null }: { board: RobotBoard; seasonId: Id<"seasons">; subsystemId?: Id<"subsystems"> | null }) {
  const addTasks = useMutation(api.robot.addTasks);
  const { busy, run } = useRun();
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <Button variant="outline" className="w-fit" onClick={() => setOpen(true)}>
        <PlusIcon aria-hidden="true" />
        Add tasks
      </Button>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const titles = String(new FormData(form).get("titles") ?? "");
    if (await run(() => addTasks({ seasonId, titles, ...readFields(form) }), "Added")) setOpen(false);
  }

  return (
    <form className="chassis-panel grid gap-4 rounded-[18px] p-4" onSubmit={submit}>
      <Label className="grid gap-1.5">
        What needs doing? One task per line.
        <Textarea name="titles" rows={3} required autoFocus />
      </Label>
      <TaskFields board={board} seasonId={seasonId} defaults={{ subsystemId, area: "build", urgent: false, dueDate: null, assignees: [] }} />
      <div className="flex gap-2">
        <Button type="submit" pending={busy}>
          Add
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function EditTask({ task, board, seasonId, onDone }: { task: RobotTask; board: RobotBoard; seasonId: Id<"seasons">; onDone: () => void }) {
  const updateTask = useMutation(api.robot.updateTask);
  const deleteTask = useMutation(api.robot.deleteTask);
  const { busy, run } = useRun();
  const [confirming, setConfirming] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const saved = await run(
      () => updateTask({ taskId: task.id, title: String(data.get("title") ?? ""), details: String(data.get("details") ?? ""), ...readFields(form) }),
      "Saved",
    );
    if (saved) onDone();
  }

  return (
    <form className="mt-4 grid gap-4 border-t pt-4" onSubmit={submit}>
      <Label className="grid gap-1.5">
        Task
        <Input name="title" defaultValue={task.title} required maxLength={160} />
      </Label>
      <Label className="grid gap-1.5">
        Details
        <Textarea name="details" defaultValue={task.details} rows={3} maxLength={2000} />
      </Label>
      <TaskFields board={board} seasonId={seasonId} defaults={task} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" pending={busy}>
          Save
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        {task.canDelete && (
          <Button
            type="button"
            size="sm"
            variant="destructive"
            className="ml-auto"
            disabled={busy}
            onClick={() => (confirming ? void run(() => deleteTask({ taskId: task.id }), "Deleted") : setConfirming(true))}
          >
            {confirming ? "Really delete it?" : "Delete"}
          </Button>
        )}
      </div>
    </form>
  );
}

export function TaskCard({ task, board, seasonId, showSubsystem = true }: { task: RobotTask; board: RobotBoard; seasonId: Id<"seasons">; showSubsystem?: boolean }) {
  const setStatus = useMutation(api.robot.setTaskStatus);
  const { busy, run } = useRun();
  const [editing, setEditing] = useState(false);
  const [blocking, setBlocking] = useState(false);

  function change(status: TaskStatus) {
    if (status === "blocked") setBlocking(true);
    else {
      setBlocking(false);
      void run(() => setStatus({ taskId: task.id, status }));
    }
  }

  return (
    <article className={cn("chassis-panel min-w-0 rounded-[14px] p-4 text-sm", task.mine && "ring-1 ring-primary/50")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className={cn("font-semibold break-words", task.status === "done" && "text-muted-foreground line-through")}>
            {task.urgent && task.status !== "done" && <span className="text-destructive">Urgent: </span>}
            {task.title}
          </h3>
          <p className="mt-0.5 text-muted-foreground">
            {showSubsystem &&
              (task.subsystemId ? (
                <Link className="hover:underline" to={`/robot/systems/${task.subsystemId}`}>
                  {task.subsystem}
                </Link>
              ) : (
                task.subsystem
              ))}
            {showSubsystem && " · "}
            {TASK_AREA_LABELS[task.area]}
            {task.dueDate && (
              <span className={cn(task.late && "font-semibold text-destructive")}>
                {" · "}
                {task.late ? "was due" : "due"} {shortDay(task.dueDate)}
              </span>
            )}
          </p>
          <p className="mt-0.5 text-muted-foreground">{task.assignees.map((person) => person.name).join(", ") || "Nobody on it yet"}</p>
          {task.status === "blocked" && <p className="mt-1 font-medium text-destructive">Waiting on: {task.blockedReason}</p>}
          {task.details && !editing && <p className="mt-2 break-words whitespace-pre-wrap">{task.details}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <NativeSelect
          className="h-9"
          aria-label={`Status of ${task.title}`}
          value={blocking ? "blocked" : task.status}
          disabled={busy}
          onChange={(event) => change(event.target.value as TaskStatus)}
        >
          {TASK_STATUSES.map((status) => (
            <option key={status} value={status}>
              {TASK_STATUS_LABELS[status]}
            </option>
          ))}
        </NativeSelect>
        <Button size="sm" variant="ghost" onClick={() => setEditing((value) => !value)}>
          {editing ? "Close" : "Edit"}
        </Button>
      </div>
      {blocking && (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const blockedReason = String(new FormData(event.currentTarget).get("reason") ?? "");
            void run(() => setStatus({ taskId: task.id, status: "blocked", blockedReason })).then((saved) => saved && setBlocking(false));
          }}
        >
          <Input name="reason" placeholder="What's it waiting on?" aria-label="What's it waiting on?" defaultValue={task.blockedReason} required maxLength={200} autoFocus />
          <Button type="submit" pending={busy}>
            Save
          </Button>
        </form>
      )}
      {editing && <EditTask task={task} board={board} seasonId={seasonId} onDone={() => setEditing(false)} />}
    </article>
  );
}

export function RobotTasksPage() {
  return <RequireSeason>{(_overview, active) => <Tasks seasonId={active.season!._id} />}</RequireSeason>;
}

function Tasks({ seasonId }: { seasonId: Id<"seasons"> }) {
  const board = useRobotBoard(seasonId);
  const done = useQuery(api.robot.doneTasks, { seasonId });
  const [mine, setMine] = useState(false);
  const [system, setSystem] = useState("");
  const [area, setArea] = useState("");

  if (!board) return <EmptyState>Loading tasks…</EmptyState>;

  const matches = (task: RobotTask) =>
    (!mine || task.mine) && (!system || (task.subsystemId ?? "robot") === system) && (!area || task.area === area);
  const shown = [...board.tasks, ...(done ?? [])].filter(matches);

  return (
    <>
      <PageHeader title="Tasks" description={`What needs doing on the ${board.team} robot, and who has it. Soonest first.`} />
      <div className="mb-6">
        <AddTasks board={board} seasonId={seasonId} />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button size="sm" variant={mine ? "default" : "outline"} aria-pressed={mine} onClick={() => setMine((value) => !value)}>
          Mine only
        </Button>
        <NativeSelect className="h-9" aria-label="Subsystem" value={system} onChange={(event) => setSystem(event.target.value)}>
          <option value="">Every subsystem</option>
          <option value="robot">Whole robot</option>
          {board.subsystems.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect className="h-9" aria-label="Kind of work" value={area} onChange={(event) => setArea(event.target.value)}>
          <option value="">Every kind of work</option>
          {TASK_AREAS.map((item) => (
            <option key={item} value={item}>
              {TASK_AREA_LABELS[item]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid items-start gap-x-4 gap-y-8 md:grid-cols-2 xl:grid-cols-4">
        {TASK_STATUSES.map((status) => {
          const tasks = shown.filter((task) => task.status === status);
          return (
            <section key={status} className="min-w-0">
              <h2 className="mb-2 font-semibold">
                {TASK_STATUS_LABELS[status]} <span className="font-normal text-muted-foreground tabular-nums">{tasks.length}</span>
              </h2>
              <div className="grid gap-2">
                {tasks.map((task) => (
                  <TaskCard key={task.id} task={task} board={board} seasonId={seasonId} />
                ))}
                {!tasks.length && <p className="text-sm text-muted-foreground">Nothing here.</p>}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
