import { useMutation, useQuery } from "convex/react";
import { CheckCircle2Icon, ExternalLinkIcon, HandIcon, Undo2Icon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";

import { api } from "@convex/_generated/api";
import type { QueueStep } from "@convex/shop";
import { OledDisplay, StatusLamp } from "@/components/hardware-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { EmptyState, PageHeader, RequireSeason } from "@/pages/parts-app";

function errorText(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return message.match(/Uncaught Error:\s*([^\n]+)/)?.[1] ?? message;
}

function SetStepsForm({ jobId, initial, onDone }: { jobId: string; initial: string; onDone?: () => void }) {
  const setSteps = useMutation(api.shop.setSteps);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("process") ?? "");
    setSaving(true);
    try {
      await setSteps({ jobId, process: value });
      toast.success("Steps saved");
      onDone?.();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="mt-2 flex gap-2" onSubmit={submit}>
      <Input name="process" defaultValue={initial} placeholder="Router -> Deburr -> Tap" aria-label="Steps in order" required />
      <Button type="submit" size="sm" disabled={saving}>
        Save
      </Button>
    </form>
  );
}

function StepCard({ step, highlight }: { step: QueueStep; highlight: boolean }) {
  const claim = useMutation(api.shop.claimStep);
  const finish = useMutation(api.shop.finishStep);
  const unclaim = useMutation(api.shop.unclaimStep);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<{ message: string | null }>, success: string) {
    setBusy(true);
    try {
      const result = await fn();
      if (result.message) toast.info(result.message);
      else toast.success(success);
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={cn(
        "chassis-panel rounded-[14px] p-4 text-sm",
        step.claimedByMe && "ring-1 ring-primary/60",
        highlight && "ring-2 ring-brand-aqua/70",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-semibold leading-tight">
            <StatusLamp
              size="xs"
              state={
                step.claimedByMe
                  ? "blue"
                  : step.status === "inProgress"
                    ? "amber"
                    : "green"
              }
            />
            <span className="truncate">
              {step.title}
              {step.quantity > 1 && <span className="font-normal text-muted-foreground"> ×{step.quantity}</span>}
            </span>
          </p>
          <p className="mt-0.5 text-muted-foreground">
            <span className="font-medium text-foreground">{step.process}</span>
            {step.stepCount > 1 && ` (${step.order} of ${step.stepCount})`}
            {step.dueDate && ` · due ${step.dueDate}`}
            {step.team === "9271" && " · 9271"}
          </p>
        </div>
        {step.onshapeUrl && (
          <a className="shrink-0 text-muted-foreground hover:text-foreground" href={step.onshapeUrl} target="_blank" rel="noreferrer" aria-label="Open in Onshape">
            <ExternalLinkIcon className="size-4" aria-hidden="true" />
          </a>
        )}
      </div>
      {step.stepCount > 1 && <p className="mt-1 text-xs text-muted-foreground">{step.chain}</p>}
      {(step.material || step.subsystem) && (
        <p className="mt-1 text-xs text-muted-foreground">{[step.subsystem, step.material].filter(Boolean).join(" · ")}</p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {step.status === "ready" && (
          <Button size="sm" disabled={busy} onClick={() => run(() => claim({ stepId: step.stepId }), `Claimed: ${step.process}`)}>
            <HandIcon data-icon="inline-start" aria-hidden="true" />
            Claim
          </Button>
        )}
        {step.status === "inProgress" && step.claimedByMe && (
          <>
            <Button size="sm" disabled={busy} onClick={() => run(() => finish({ stepId: step.stepId }), `Done: ${step.process}`)}>
              <CheckCircle2Icon data-icon="inline-start" aria-hidden="true" />
              Done
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => unclaim({ stepId: step.stepId }), "Handed back")}>
              <Undo2Icon data-icon="inline-start" aria-hidden="true" />
              Hand back
            </Button>
          </>
        )}
        {step.status === "inProgress" && !step.claimedByMe && (
          <span className="text-xs text-blue-700 dark:text-blue-300">🔵 {step.claimedBy ?? "Someone"} is on it</span>
        )}
        <button type="button" className="ml-auto text-xs text-muted-foreground underline" onClick={() => setEditing((value) => !value)}>
          {editing ? "Cancel" : "Set steps"}
        </button>
      </div>
      {editing && (
        <SetStepsForm
          jobId={step.jobId}
          initial={step.chain
            .split(" → ")
            .filter((part) => !part.endsWith("✅"))
            .map((part) => part.replace(/\s\S+$/, ""))
            .join(" -> ")}
          onDone={() => setEditing(false)}
        />
      )}
    </div>
  );
}

export function ShopQueuePage() {
  return (
    <RequireSeason>
      {(_overview, active) => <ShopQueue team={active.season?.teamNumber ?? "5199"} />}
    </RequireSeason>
  );
}

function ShopQueue({ team }: { team: string }) {
  const data = useQuery(api.shop.queue, { team });
  const [searchParams] = useSearchParams();
  const [machine, setMachine] = useState<string>("All");
  const highlightJob = searchParams.get("job");

  if (!data) {
    return <EmptyState>Loading the shop queue…</EmptyState>;
  }

  const mine = data.steps.filter((step) => step.claimedByMe);
  const others = data.steps.filter((step) => !step.claimedByMe);
  const machines = ["All", ...new Set(others.map((step) => step.process))];
  const shown = machine === "All" ? others : others.filter((step) => step.process === machine);
  const groups = new Map<string, QueueStep[]>();

  for (const step of shown) {
    groups.set(step.process, [...(groups.get(step.process) ?? []), step]);
  }

  return (
    <>
      <PageHeader
        title="Shop queue"
        description={`What's ready to make for ${team}, one step at a time. The Shop Queue list in Slack and the Home tab show the same thing.`}
      />

      <OledDisplay className="mb-5 p-4">
        <div className="grid grid-cols-3 gap-4 divide-x divide-white/10">
          <div>
            <p className="flex items-center gap-1.5 font-mono text-[10.5px] text-white/45 uppercase">
              <StatusLamp state={mine.length > 0 ? "blue" : "off"} size="xs" />
              Your steps
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
              {String(mine.length).padStart(2, "0")}
            </p>
          </div>
          <div className="pl-4">
            <p className="flex items-center gap-1.5 font-mono text-[10.5px] text-white/45 uppercase">
              <StatusLamp state={others.length > 0 ? "green" : "off"} size="xs" />
              Open queue
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#34d399] tabular-nums">
              {String(others.length).padStart(2, "0")}
            </p>
          </div>
          <div className="pl-4">
            <p className="flex items-center gap-1.5 font-mono text-[10.5px] text-white/45 uppercase">
              <StatusLamp state={data.needsProcess.length > 0 ? "amber" : "off"} size="xs" />
              Needs process
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#fbbf24] tabular-nums">
              {String(data.needsProcess.length).padStart(2, "0")}
            </p>
          </div>
        </div>
      </OledDisplay>

      {mine.length > 0 && (
        <section className="mb-5">
          <h2 className="mb-2 font-semibold">Your steps</h2>
          <div className="grid gap-2 md:grid-cols-2">
            {mine.map((step) => (
              <StepCard key={step.stepId} step={step} highlight={step.jobId === highlightJob} />
            ))}
          </div>
        </section>
      )}

      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Machine">
        {machines.map((name) => (
          <Button
            key={name}
            size="sm"
            variant={machine === name ? "default" : "outline"}
            onClick={() => setMachine(name)}
            role="tab"
            aria-selected={machine === name}
          >
            {name}
            {name !== "All" && <span className="ml-1 text-xs opacity-70">{others.filter((step) => step.process === name).length}</span>}
          </Button>
        ))}
      </div>

      {shown.length === 0 && <EmptyState>Nothing waiting here. Released parts show up as soon as they're released in Onshape.</EmptyState>}

      {[...groups.entries()].map(([process, steps]) => (
        <section key={process} className="mb-5">
          <h2 className="mb-2 font-semibold">
            {process} <span className="text-sm font-normal text-muted-foreground">{steps.length}</span>
          </h2>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {steps.map((step) => (
              <StepCard key={step.stepId} step={step} highlight={step.jobId === highlightJob} />
            ))}
          </div>
        </section>
      ))}

      {data.needsProcess.length > 0 && (
        <section className="mb-5 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/40">
          <h2 className="font-semibold">Needs a process</h2>
          <p className="mb-2 text-sm text-muted-foreground">
            Released without a Process property and no default for its material. List the steps in order.
          </p>
          <div className="grid gap-2 md:grid-cols-2">
            {data.needsProcess.map((job) => (
              <div key={job.jobId} className="rounded-md border bg-card p-2 text-sm">
                <p className="font-medium">
                  {job.partId ? <Link className="hover:underline" to={`/parts/${job.partId}`}>{job.title}</Link> : job.title}
                </p>
                <SetStepsForm jobId={job.jobId} initial="" />
              </div>
            ))}
          </div>
          {data.processes.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">Machines and processes: {data.processes.join(", ")}</p>
          )}
        </section>
      )}
    </>
  );
}
