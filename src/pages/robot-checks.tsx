import { useAction, useMutation, useQuery } from "convex/react";
import { ArrowLeftIcon, CheckIcon, ExternalLinkIcon, MinusIcon, WrenchIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { CheckDetail } from "@convex/cadChecks";
import type { RobotBoard, RobotCheckSummary } from "@convex/robot";
import { CHECKLIST, CHECK_STATUS_LABELS, isOpenCheck, passProblem, submitProblem, type ItemResult } from "@convex/lib/robotDomain";
import { StatusLamp } from "@/components/hardware-ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { EmptyState, PageHeader, RequireSeason } from "@/pages/parts-app";
import { CHECK_LAMPS, NativeSelect, timeAgo, useRobotBoard, useRun } from "@/pages/robot-shared";

/** One check in a list. */
export function CheckRow({ check }: { check: RobotCheckSummary }) {
  const progress = check.status === "draft" || check.status === "approved" ? "" : ` · ${check.itemsChecked} of ${check.itemCount} checked`;

  return (
    <Link
      to={`/robot/checks/${check.id}`}
      className={cn("te-key block min-w-0 rounded-[14px] p-4 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", check.needsMe && "ring-1 ring-primary/50")}
    >
      <span className="flex items-center gap-2 font-semibold">
        <StatusLamp state={CHECK_LAMPS[check.status]} size="xs" />
        <span className="min-w-0 truncate">CAD check: {check.title}</span>
      </span>
      <span className="mt-0.5 block text-muted-foreground">
        {CHECK_STATUS_LABELS[check.status]}
        {progress}
      </span>
      <span className="block text-muted-foreground">
        {check.subsystem} · designed by {check.designer}
        {check.checker && ` · checker ${check.checker}`}
      </span>
    </Link>
  );
}

export function RobotChecksPage() {
  return <RequireSeason>{(_overview, active) => <Checks seasonId={active.season!._id} />}</RequireSeason>;
}

function NewCheck({ board, subsystemId, onClose }: { board: RobotBoard; subsystemId: string; onClose: () => void }) {
  const create = useMutation(api.cadChecks.create);
  const navigate = useNavigate();
  const { busy, run } = useRun();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "");
    void run(async () => {
      const id = await create({
        subsystemId: text("subsystemId") as Id<"subsystems">,
        title: text("title"),
        onshapeUrl: text("onshapeUrl"),
        notes: text("notes"),
      });
      await navigate(`/robot/checks/${id}`);
    });
  }

  return (
    <form className="chassis-panel mb-8 grid gap-4 rounded-[18px] p-4 sm:p-5" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Label className="grid gap-1.5">
          Subsystem
          <NativeSelect name="subsystemId" defaultValue={subsystemId} required>
            <option value="">Pick one</option>
            {board.subsystems.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </NativeSelect>
        </Label>
        <Label className="grid gap-1.5">
          What's being checked
          <Input name="title" placeholder="Intake pivot v2" required maxLength={100} />
        </Label>
      </div>
      <Label className="grid gap-1.5">
        Onshape link
        <Input name="onshapeUrl" type="url" placeholder="https://cad.onshape.com/documents/…" required />
      </Label>
      <Label className="grid gap-1.5">
        Anything the checker should know (optional)
        <Textarea name="notes" rows={2} maxLength={2000} />
      </Label>
      <div className="flex gap-2">
        <Button type="submit" pending={busy}>
          Start the self-check
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function Checks({ seasonId }: { seasonId: Id<"seasons"> }) {
  const board = useRobotBoard(seasonId);
  const [params, setParams] = useSearchParams();
  const creating = params.get("new");
  if (!board) return <EmptyState>Loading CAD checks…</EmptyState>;

  const mine = board.checks.filter((check) => check.needsMe);
  const groups = [
    { title: "Needs you", checks: mine },
    { title: "In progress", checks: board.checks.filter((check) => !check.needsMe && isOpenCheck(check.status)) },
    { title: "Approved", checks: board.checks.filter((check) => check.status === "approved") },
  ].filter((group) => group.checks.length);

  return (
    <>
      <PageHeader
        title="CAD checks"
        description="Every subsystem gets checked before its parts are released: the designer first, then a teammate, then a lead or mentor."
        action={
          creating === null && (
            <Button variant="cta" onClick={() => setParams({ new: "" })}>
              Start a CAD check
            </Button>
          )
        }
      />
      {creating !== null && <NewCheck board={board} subsystemId={creating} onClose={() => setParams({})} />}
      {!groups.length && creating === null && <EmptyState>No CAD checks yet this season.</EmptyState>}
      {groups.map((group) => (
        <section key={group.title} className="mb-8">
          <h2 className="mb-2 text-lg font-semibold">{group.title}</h2>
          <div className="grid gap-2 md:grid-cols-2">
            {group.checks.map((check) => (
              <CheckRow key={check.id} check={check} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// One check
// ---------------------------------------------------------------------------

export function RobotCheckPage() {
  const { checkId } = useParams();
  return <RequireSeason>{() => <CheckPage checkId={checkId ?? ""} />}</RequireSeason>;
}

function CheckPage({ checkId }: { checkId: string }) {
  const check = useQuery(api.cadChecks.get, { checkId });

  return (
    <>
      <Button asChild variant="link" size="sm" className="mb-3 px-0">
        <Link to="/robot/checks">
          <ArrowLeftIcon aria-hidden="true" />
          All CAD checks
        </Link>
      </Button>
      {check === undefined ? <EmptyState>Loading…</EmptyState> : check ? <CheckBody check={check} /> : <EmptyState>That CAD check no longer exists.</EmptyState>}
    </>
  );
}

const RESULT_BUTTONS: { result: Exclude<ItemResult, "pending">; label: string; icon: typeof CheckIcon; on: string }[] = [
  { result: "pass", label: "I checked it", icon: CheckIcon, on: "border-[#15914f] bg-[#15914f] text-white hover:bg-[#15914f] hover:text-white" },
  { result: "fail", label: "Needs fixing", icon: WrenchIcon, on: "border-[#c1222e] bg-[#c1222e] text-white hover:bg-[#c1222e] hover:text-white" },
  { result: "na", label: "N/A", icon: MinusIcon, on: "border-foreground/60 bg-foreground/70 text-background hover:bg-foreground/70 hover:text-background" },
];

const RESULT_WORDS: Record<ItemResult, string> = { pending: "", pass: "Checked by", fail: "Needs fixing, says", na: "Doesn't apply, says" };

function ItemRow({ check, item, text, how }: { check: CheckDetail; item: CheckDetail["items"][number]; text: string; how: string }) {
  const selfCheck = useMutation(api.cadChecks.selfCheck);
  const mark = useMutation(api.cadChecks.mark);
  const { busy, run } = useRun();
  const [failing, setFailing] = useState(false);
  const { access } = check;
  const mine = item.marks.some((row) => row.mine);
  const id = `self-${item.key}`;

  function press(result: Exclude<ItemResult, "pending">) {
    if (mine && item.result === result) void run(() => mark({ checkId: check.id, key: item.key, result: "pending" }));
    else if (result === "fail") setFailing(true);
    else {
      setFailing(false);
      void run(() => mark({ checkId: check.id, key: item.key, result }));
    }
  }

  return (
    <li className="px-4 py-3.5">
      <div className="flex items-start gap-3">
        {access.canSelfCheck ? (
          <Checkbox
            id={id}
            className="mt-0.5"
            checked={item.selfOk}
            disabled={busy}
            onCheckedChange={(value) => void run(() => selfCheck({ checkId: check.id, key: item.key, ok: value === true }))}
          />
        ) : (
          <StatusLamp state={item.result === "pass" ? "green" : item.result === "fail" ? "red" : "off"} className="mt-1.5" />
        )}
        <div className="min-w-0 flex-1 text-sm">
          <label htmlFor={access.canSelfCheck ? id : undefined} className="font-medium">
            {text}
          </label>
          <p className="text-muted-foreground">{how}</p>
          {item.marks.length > 0 && (
            <p className={cn("mt-1 font-medium", item.result === "pass" ? "text-[#0f7743] dark:text-[#6fe3ac]" : item.result === "fail" && "text-destructive")}>
              {RESULT_WORDS[item.result]} {item.marks.map((row) => `${row.name}, ${timeAgo(row.at)}`).join("; ")}
            </p>
          )}
          {access.canReview && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {RESULT_BUTTONS.map(({ result, label, icon: Icon, on }) => {
                const pressed = mine && item.result === result;
                return (
                  <Button
                    key={result}
                    size="sm"
                    variant="outline"
                    className={cn("h-9", pressed && on)}
                    aria-pressed={pressed}
                    aria-label={`${label}: ${text}`}
                    disabled={busy}
                    onClick={() => press(result)}
                  >
                    <Icon aria-hidden="true" />
                    {label}
                  </Button>
                );
              })}
            </div>
          )}
          {failing && (
            <form
              className="mt-2.5 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const note = String(new FormData(event.currentTarget).get("note") ?? "");
                void run(() => mark({ checkId: check.id, key: item.key, result: "fail", note })).then((saved) => saved && setFailing(false));
              }}
            >
              <Input name="note" placeholder="What needs fixing?" aria-label="What needs fixing?" required maxLength={500} autoFocus />
              <Button type="submit" pending={busy}>
                Save
              </Button>
            </form>
          )}
        </div>
      </div>
    </li>
  );
}

function Issues({ check }: { check: CheckDetail }) {
  const addIssue = useMutation(api.cadChecks.addIssue);
  const setFixed = useMutation(api.cadChecks.setIssueFixed);
  const { busy, run } = useRun();
  const canChange = check.access.canSelfCheck || check.access.canReview;
  if (!check.issues.length && !check.access.canReview) return null;

  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">To fix</h2>
      <div className="chassis-panel rounded-[18px] p-4 text-sm">
        {check.issues.length > 0 && (
          <ul className="mb-4 space-y-3 last:mb-0">
            {check.issues.map((issue) => (
              <li key={issue.id} className="flex items-start gap-2.5">
                <Checkbox
                  id={issue.id}
                  className="mt-0.5"
                  checked={issue.fixed}
                  disabled={!canChange || busy}
                  onCheckedChange={(value) => void run(() => setFixed({ issueId: issue.id, fixed: value === true }))}
                />
                <label htmlFor={issue.id} className="min-w-0">
                  <span className={cn("break-words", issue.fixed && "text-muted-foreground line-through")}>{issue.text}</span>
                  <span className="block text-xs text-muted-foreground">
                    {issue.mustFix ? "" : "Suggestion, "}
                    {issue.by}
                    {issue.fixed && issue.fixedBy && `. Fixed by ${issue.fixedBy}`}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {check.access.canReview && (
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = new FormData(form);
              void run(() => addIssue({ checkId: check.id, text: String(data.get("text") ?? ""), mustFix: data.get("suggestion") === null })).then(
                (saved) => saved && form.reset(),
              );
            }}
          >
            <Textarea name="text" rows={2} placeholder="Something else to fix" aria-label="Something else to fix" required maxLength={500} />
            <div className="flex items-center justify-between gap-2">
              <Label className="flex items-center gap-2 font-normal">
                <Checkbox name="suggestion" />
                Just a suggestion
              </Label>
              <Button type="submit" size="sm" variant="outline" pending={busy}>
                Add
              </Button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

function Scan({ check }: { check: CheckDetail }) {
  const scan = useAction(api.cadChecks.runScan);
  const { busy, run } = useRun();
  const canRun = check.access.canSelfCheck || check.access.canReview;
  if (!check.scan && (check.scansLeft === null || !canRun)) return null;

  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">Part scan</h2>
      <div className="chassis-panel rounded-[18px] p-4 text-sm">
        {check.scan ? (
          <>
            <p className="font-medium">
              {check.scan.findings.length ? `${check.scan.findings.length} to look at` : "Nothing wrong"} in {check.scan.partCount} part{check.scan.partCount === 1 ? "" : "s"}
            </p>
            <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
              {check.scan.findings.map((finding, index) => (
                <li key={index} className="break-words">
                  <span className="font-medium">{finding.part}</span> <span className="text-muted-foreground">{finding.problem}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">Scanned {timeAgo(check.scan.at)}</p>
          </>
        ) : (
          <p className="text-muted-foreground">Finds parts with no real name or material, repeated names, and acrylic.</p>
        )}
        {canRun && !!check.scansLeft && (
          <Button size="sm" variant="outline" className="mt-3" pending={busy} onClick={() => void run(() => scan({ checkId: check.id }))}>
            {check.scan ? "Scan again" : "Scan the parts"} ({check.scansLeft} left)
          </Button>
        )}
      </div>
    </section>
  );
}

/** What has to happen next, and the button for it if it's yours. */
function NextStep({ check }: { check: CheckDetail }) {
  const submit = useMutation(api.cadChecks.submit);
  const claim = useMutation(api.cadChecks.claim);
  const pass = useMutation(api.cadChecks.pass);
  const sendBack = useMutation(api.cadChecks.sendBack);
  const cancel = useMutation(api.cadChecks.cancel);
  const { busy, run } = useRun();
  const [confirming, setConfirming] = useState(false);
  const { access } = check;
  const args = { checkId: check.id };
  const mustFix = check.issues.filter((issue) => issue.mustFix && !issue.fixed).length;
  const problem = access.canSubmit ? submitProblem(check.items, mustFix) : access.canReview ? passProblem(check.items, mustFix) : null;
  const checked = check.items.filter((item) => item.result !== "pending").length;

  const waitingOn: Record<CheckDetail["status"], string> = {
    draft: access.isDesigner ? "Tick each item once you've checked it yourself, then submit it." : `${check.designer} is doing the self-check.`,
    waiting: access.isDesigner ? "Waiting for a teammate to pick it up." : "Needs a teammate to check it.",
    inReview: `${check.checker ?? "Someone"} is checking it.`,
    changes: access.isDesigner ? "Fix what's listed, tick those items again, then send it back." : `${check.designer} is fixing what's listed.`,
    signOff: `${check.checker ?? "A teammate"} finished checking. A lead or mentor signs it off.`,
    approved: `Approved by ${check.approvedBy ?? "someone"}. Its parts can be released.`,
    canceled: "This check was canceled.",
  };

  return (
    <div className="chassis-panel mb-8 rounded-[18px] p-4 sm:p-5">
      <p className="flex items-center gap-2 font-semibold">
        <StatusLamp state={CHECK_LAMPS[check.status]} />
        {CHECK_STATUS_LABELS[check.status]}
        {isOpenCheck(check.status) && check.status !== "draft" && (
          <span className="font-normal text-muted-foreground tabular-nums">
            {checked} of {check.items.length} checked
          </span>
        )}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{waitingOn[check.status]}</p>
      {access.canReview && access.canApprove && (
        <p className="mt-1 text-sm text-muted-foreground">Mark what you looked at below. You don't have to do every item; your name goes on the ones you check.</p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2 empty:hidden">
        {access.canSubmit && (
          <Button variant="cta" disabled={!!problem} pending={busy} onClick={() => void run(() => submit(args), "Sent")}>
            {check.status === "changes" ? "Send it back to be checked" : "Submit for checking"}
          </Button>
        )}
        {access.canClaim && (
          <Button variant={access.canApprove ? "outline" : "cta"} pending={busy} onClick={() => void run(() => claim(args), "It's yours")}>
            I'll check it
          </Button>
        )}
        {access.canReview && (
          <Button variant="cta" disabled={!!problem} pending={busy} onClick={() => void run(() => pass(args), access.canApprove ? "Signed off" : "Ready for sign-off")}>
            {access.canApprove ? "Sign it off" : "Done checking"}
          </Button>
        )}
        {access.canReview && mustFix > 0 && (
          <Button variant="outline" pending={busy} onClick={() => void run(() => sendBack(args), "Sent back")}>
            Send back to fix {mustFix}
          </Button>
        )}
        {access.canCancel && (
          <Button variant="ghost" disabled={busy} onClick={() => (confirming ? void run(() => cancel(args), "Canceled") : setConfirming(true))}>
            {confirming ? "Really cancel it?" : "Cancel check"}
          </Button>
        )}
      </div>
      {problem && <p className="mt-2 text-sm text-muted-foreground">{problem}</p>}
    </div>
  );
}

function CheckBody({ check }: { check: CheckDetail }) {
  return (
    <>
      <PageHeader
        title={check.title}
        description={`${check.subsystem}, designed by ${check.designer}${check.round > 1 ? `, round ${check.round}` : ""}`}
        action={
          <Button asChild variant="outline">
            <a href={check.onshapeUrl} target="_blank" rel="noreferrer">
              <ExternalLinkIcon aria-hidden="true" />
              Open in Onshape
            </a>
          </Button>
        }
      />
      <NextStep check={check} />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          {check.notes && <p className="text-sm break-words whitespace-pre-wrap">{check.notes}</p>}
          {CHECKLIST.map((group) => (
            <section key={group.group}>
              <h2 className="mb-2 text-lg font-semibold">{group.group}</h2>
              <ul className="chassis-panel divide-y rounded-[18px]">
                {group.items.map(({ key, text, how }) => {
                  const item = check.items.find((row) => row.key === key);
                  return item && <ItemRow key={key} check={check} item={item} text={text} how={how} />;
                })}
              </ul>
            </section>
          ))}
        </div>
        <div className="min-w-0 space-y-8">
          <Issues check={check} />
          <Scan check={check} />
          <section>
            <h2 className="mb-2 text-lg font-semibold">History</h2>
            <ul className="space-y-2 text-sm">
              {check.events.map((event) => (
                <li key={event.id}>
                  {event.text} <span className="text-muted-foreground">{event.name}, {timeAgo(event.at)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
