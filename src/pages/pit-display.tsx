import { useMutation, useQuery } from "convex/react";
import {
  ArrowLeft,
  BatteryCharging,
  Check,
  Clock3,
  Eye,
  EyeOff,
  ListChecks,
  ListOrdered,
  Maximize,
  MapPin,
  Megaphone,
  NotebookPen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  TimerReset,
  Trophy,
  Tv,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { Component, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { PitChecklistFlyout } from "@/components/pit/pit-checklist-flyout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { PIT_TOOL_LABELS, usePitStore, type PitStreamMode, type PitToolId } from "@/stores/pit-store";
import { api } from "@convex/_generated/api";
import { STATE_LABELS, formatPercent } from "@convex/lib/batteryDomain";
import {
  allianceStrength,
  demoSnapshot,
  isPlayed,
  matchFieldTime,
  parseStreamLink,
  pickWebcast,
  webcastEmbedUrl,
  scheduleDelayMinutes,
  type PitMatch,
  type PitSnapshot,
  type PitTeamInfo,
} from "@convex/lib/pitDomain";

/** How often the display asks the server to make sure its copy is fresh. */
const NUDGE_MS = 5_000;

// ---------------------------------------------------------------------------
// Time helpers
// ---------------------------------------------------------------------------

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function formatCountdown(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatClock(time: number | undefined) {
  return time ? new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "TBD";
}

const LIVE_STATUSES = ["Now queuing", "On deck", "On field"];

/** One line about where a match stands, for headers and the checklist. */
function matchTiming(match: PitMatch, now: number) {
  if (match.nexusStatus && LIVE_STATUSES.includes(match.nexusStatus)) {
    return match.nexusStatus;
  }
  if (match.queueTime && match.queueTime > now) {
    return `queue in ${formatCountdown(match.queueTime - now)}`;
  }
  const field = matchFieldTime(match);
  if (field && field > now) {
    return `on field ~${formatClock(field)}`;
  }
  return isPlayed(match) ? "played" : "time TBD";
}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

const LAST_SNAPSHOT_KEY = "dolphin.pit.last";

function readLastSnapshot(cacheKey: string): PitSnapshot | null {
  try {
    const stored = JSON.parse(window.localStorage.getItem(LAST_SNAPSHOT_KEY) ?? "null") as { cacheKey: string; snapshot: PitSnapshot } | null;
    return stored?.cacheKey === cacheKey ? stored.snapshot : null;
  } catch {
    return null;
  }
}

/**
 * Live event data. The server keeps one cached copy per team + event and
 * pushes it over the Convex socket the moment it changes, so there's no
 * polling lag here. We nudge the server every few seconds to keep it fresh,
 * and paint the last copy from this laptop instantly on reload.
 */
function usePitSnapshot(teamNumber: string, eventKey: string, demo: boolean) {
  const cacheKey = `${teamNumber}:${eventKey || "auto"}`;
  const [liveState, setLive] = useState<{ cacheKey: string; snapshot: PitSnapshot | null } | null>(null);
  const live = liveState?.cacheKey === cacheKey ? liveState.snapshot : null;
  const requestRefresh = useMutation(api.pit.requestRefresh);
  const [error, setError] = useState<string | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [stored] = useState(() => ({ cacheKey, snapshot: readLastSnapshot(cacheKey) }));

  const nudge = useCallback(() => {
    if (demo) return;
    requestRefresh({ teamNumber, eventKey: eventKey || undefined }).then(
      () => setError(null),
      (caught: unknown) => {
        const message = caught instanceof Error ? caught.message : String(caught);
        setError(
          /Could not find public function/i.test(message)
            ? "The pit data isn't on the server yet. Run bun run deploy:convex, or turn on the demo in Settings."
            : (message.match(/Uncaught Error:\s*([^\n]+)/)?.[1] ?? "Can't reach Dolphin Apps").slice(0, 160),
        );
      },
    );
  }, [demo, requestRefresh, teamNumber, eventKey]);

  useEffect(() => {
    const first = window.setTimeout(nudge, 0);
    const id = window.setInterval(nudge, NUDGE_MS);
    const onVisible = () => document.visibilityState === "visible" && nudge();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [nudge]);

  useEffect(() => {
    if (!live) return;
    try {
      window.localStorage.setItem(LAST_SNAPSHOT_KEY, JSON.stringify({ cacheKey, snapshot: live }));
    } catch {
      // Storage full; the live copy still works.
    }
  }, [live, cacheKey]);

  // The demo runs entirely in the browser and moves with the clock.
  const now = useNow(demo ? 2000 : 60_000);
  const demoData = useMemo(() => (demo ? demoSnapshot(teamNumber, now) : null), [demo, teamNumber, now]);

  const snapshot = demoData ?? live ?? (stored.cacheKey === cacheKey ? stored.snapshot : null);

  // The live query sits in its own component behind an error boundary, so a
  // backend problem shows a message instead of taking down the pit TV.
  const feed = demo ? null : (
    <FeedBoundary key={cacheKey} onError={setFeedError}>
      <SnapshotFeed teamNumber={teamNumber} eventKey={eventKey} onData={(next) => setLive({ cacheKey, snapshot: next })} />
    </FeedBoundary>
  );

  return { snapshot, error: feedError ?? error, reload: nudge, feed };
}

function SnapshotFeed({ teamNumber, eventKey, onData }: { teamNumber: string; eventKey: string; onData: (snapshot: PitSnapshot | null) => void }) {
  const live = useQuery(api.pit.cached, { teamNumber, eventKey: eventKey || undefined });
  useEffect(() => {
    if (live !== undefined) onData(live);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onData is a fresh closure each render
  }, [live]);
  return null;
}

class FeedBoundary extends Component<{ children: ReactNode; onError: (message: string) => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    this.props.onError(
      /Could not find public function/i.test(message)
        ? "The pit data isn't on the server yet. Run bun run deploy:convex, or turn on the demo in Settings."
        : "Lost the live event data. Reload to try again.",
    );
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export function PitDisplayPage() {
  const { teamNumber, eventKey, demo, tools, checks, checklist, streamMode } = usePitStore();
  const streamOn = streamMode !== "off";
  const toggleTool = usePitStore((state) => state.toggleTool);
  const { snapshot, error, reload, feed } = usePitSnapshot(teamNumber, eventKey, demo);
  const now = useNow();
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [openTeam, setOpenTeam] = useState<string | null>(null);
  const program = teamNumber === "9271" ? "frc_9271" : "frc_5199";

  useEffect(() => {
    document.title = `Pit · ${teamNumber}`;
  }, [teamNumber]);

  const matches = useMemo(() => snapshot?.matches ?? [], [snapshot]);
  const ours = useMemo(() => matches.filter((match) => match.ourAlliance), [matches]);
  const nextMatch = ours.find((match) => !isPlayed(match)) ?? null;
  const lastPlayed = [...ours].reverse().find(isPlayed) ?? null;
  const delay = snapshot ? scheduleDelayMinutes(matches, now) : null;
  const visibleTools = (Object.keys(PIT_TOOL_LABELS) as PitToolId[]).filter((tool) => tools[tool]);

  const checklistKey = nextMatch?.key ?? "practice";
  const checklistDone = checklist.filter((item) => (checks[checklistKey] ?? []).includes(item.id)).length;

  // Keyboard: C = checklist, T = tools, F = fullscreen.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "c") setChecklistOpen((open) => !open);
      if (event.key === "t") setToolsMenuOpen((open) => !open);
      if (event.key === "f") void toggleFullscreen();
      if (event.key === "Escape") setOpenTeam(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#0a1a3d] text-white [background-image:radial-gradient(70rem_40rem_at_15%_-10%,rgb(43_143_214/0.28),transparent_60%),radial-gradient(50rem_30rem_at_110%_110%,rgb(212_42_54/0.16),transparent_60%)]">
      {feed}
      {/* Top bar */}
      <header className="flex items-center gap-3 px-5 pt-4 pb-2 sm:px-8">
        <Link to="/" className="group flex items-center gap-3 rounded-full pr-2 outline-none focus-visible:ring-2 focus-visible:ring-white/50" aria-label="Back to Dolphin Apps">
          <img
            src="/robot-dolphins-error.png"
            alt=""
            width={44}
            height={44}
            className="size-11 rounded-full shadow-[0_0_0_2px_rgb(255_255_255/0.8)] transition-transform duration-300 ease-[cubic-bezier(0.3,1.5,0.5,1)] group-hover:-rotate-6"
          />
        </Link>
        <div className="min-w-0">
          <p className="font-display text-lg leading-tight font-semibold tracking-[-0.03em]">Team {teamNumber}</p>
          <p className="truncate text-sm text-white/60">
            {snapshot?.event?.name ?? (error ? "Can't reach the event data" : "Loading event…")}
            {snapshot?.demo && " · demo"}
          </p>
        </div>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <span className="mr-2 hidden font-display text-2xl font-medium tabular-nums tracking-[-0.03em] text-white/85 md:inline">
            {new Date(now).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
          </span>
          <BarButton icon={Wrench} label="Tools" active={toolsMenuOpen} onClick={() => setToolsMenuOpen((open) => !open)} />
          <BarButton icon={Settings2} label="Settings" onClick={() => setSettingsOpen(true)} iconOnly />
          <BarButton icon={Maximize} label="Full screen" onClick={() => void toggleFullscreen()} iconOnly />
          <Button variant="cta" size="lg" className="ml-1 h-12 gap-2 px-5" onClick={() => setChecklistOpen(true)}>
            <ListChecks className="size-5" />
            <span className="hidden sm:inline">Pit checklist</span>
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs tabular-nums">
              {checklistDone}/{checklist.length}
            </span>
          </Button>
        </div>
      </header>

      {toolsMenuOpen && <ToolsMenu onClose={() => setToolsMenuOpen(false)} />}

      {/* Body */}
      <main
        className={cn(
          "grid flex-1 gap-5 px-5 pt-3 pb-6 sm:px-8",
          streamOn
            ? "lg:grid-cols-[minmax(0,1fr)_minmax(380px,0.75fr)]"
            : visibleTools.length > 0 && "lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]",
        )}
      >
        <div className="flex min-w-0 flex-col gap-5">
          <StatusStrip snapshot={snapshot} delay={delay} error={error} />
          {snapshot ? (
            nextMatch ? (
              <NextMatchHero match={nextMatch} now={now} teamNumber={teamNumber} teams={snapshot.teams} onTeam={setOpenTeam} />
            ) : (
              <EmptyHero snapshot={snapshot} lastPlayed={lastPlayed} />
            )
          ) : error ? (
            <section className="rounded-[28px] bg-white/[0.06] p-8 ring-1 ring-white/10">
              <p className="font-display text-3xl font-semibold tracking-[-0.04em]">No event data yet</p>
              <p className="mt-3 max-w-[55ch] text-lg text-white/65">{error}</p>
              <Button variant="cta" className="mt-5" onClick={() => setSettingsOpen(true)}>
                <Settings2 className="size-4" /> Open settings
              </Button>
            </section>
          ) : (
            <div className="h-[22rem] animate-pulse rounded-[28px] bg-white/[0.05]" />
          )}
          {snapshot && <TeamLine snapshot={snapshot} />}
          {snapshot && <OurMatches matches={ours} now={now} teamNumber={teamNumber} nextKey={nextMatch?.key} onTeam={setOpenTeam} />}
        </div>

        {(visibleTools.length > 0 || streamOn) && (
          <div className="flex min-w-0 flex-col gap-4">
            {snapshot && <StreamPanel snapshot={snapshot} nextMatch={nextMatch} lastPlayed={lastPlayed} now={now} />}
            {visibleTools.map((tool) => (
              <ToolCard key={tool} tool={tool} onHide={() => toggleTool(tool, false)}>
                {tool === "batteries" && <BatteriesTool program={program} />}
                {tool === "timer" && <TimerTool />}
                {tool === "notes" && <NotesTool />}
                {tool === "messages" && <MessagesTool snapshot={snapshot} />}
                {tool === "rankings" && <RankingsTool snapshot={snapshot} teamNumber={teamNumber} onTeam={setOpenTeam} />}
                {tool === "schedule" && <ScheduleTool matches={matches} teamNumber={teamNumber} onTeam={setOpenTeam} />}
              </ToolCard>
            ))}
          </div>
        )}
      </main>

      <PitChecklistFlyout
        open={checklistOpen}
        onClose={() => setChecklistOpen(false)}
        matches={ours}
        defaultMatch={nextMatch}
        eventKey={snapshot?.event?.key ?? null}
        program={program}
        countdown={(match) => matchTiming(match, now)}
      />

      {openTeam && snapshot && (
        <TeamPanel team={openTeam} snapshot={snapshot} now={now} onTeam={setOpenTeam} onClose={() => setOpenTeam(null)} />
      )}

      {settingsOpen && <SettingsPanel snapshot={snapshot} onClose={() => setSettingsOpen(false)} onSaved={() => void reload()} />}
    </div>
  );
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    // Some browsers block it outside a click; nothing to do.
  }
}

function BarButton({
  icon: Icon,
  label,
  onClick,
  active,
  iconOnly,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  active?: boolean;
  iconOnly?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cn(
        "flex h-12 items-center gap-2 rounded-full border border-white/15 px-4 text-sm font-semibold text-white/85 transition-colors hover:bg-white/10 hover:text-white",
        iconOnly && "w-12 justify-center px-0",
        active && "border-white/40 bg-white/15 text-white",
      )}
    >
      <Icon className="size-5" />
      {!iconOnly && <span className="hidden sm:inline">{label}</span>}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Main display pieces
// ---------------------------------------------------------------------------

function StatusStrip({
  snapshot,
  delay,
  error,
}: {
  snapshot: PitSnapshot | null;
  delay: ReturnType<typeof scheduleDelayMinutes>;
  error: string | null;
}) {
  const delayText =
    delay === null
      ? null
      : Math.abs(delay.minutes) <= 2
        ? "Field is on time"
        : delay.minutes > 0
          ? `Field is running ${delay.minutes} min behind`
          : `Field is running ${-delay.minutes} min ahead`;
  const delayTone =
    delay === null || Math.abs(delay.minutes) <= 2 ? "text-[#5ee39a]" : delay.minutes > 0 ? "text-[#ffc83d]" : "text-[#7cc4ff]";

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[15px]">
      {snapshot?.nowQueuing && (
        <span className="flex items-center gap-2">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#ffc83d] opacity-70" />
            <span className="relative inline-flex size-2.5 rounded-full bg-[#ffc83d]" />
          </span>
          Now queuing <strong className="font-semibold">{snapshot.nowQueuing}</strong>
        </span>
      )}
      {delayText && (
        <span className={cn("flex items-center gap-2 font-semibold", delayTone)} title={delay ? `Based on ${delay.basedOn} (${delay.source === "nexus" ? "Nexus" : "TBA"} estimate vs. schedule)` : undefined}>
          <Clock3 className="size-4" />
          {delayText}
        </span>
      )}
      {error && snapshot && <span className="text-[#ffc83d]">Couldn't refresh: {error}</span>}
      {snapshot?.messages.map((message) => (
        <span key={message} className="text-white/55">
          {message}
        </span>
      ))}
    </div>
  );
}

function allianceStyles(alliance: "red" | "blue") {
  return alliance === "red"
    ? { solid: "bg-[#e5394a]", soft: "bg-[#e5394a]/15", ring: "ring-[#e5394a]", text: "text-[#ff8a94]", glow: "shadow-[0_30px_80px_-30px_rgb(229_57_74/0.7)]" }
    : { solid: "bg-[#2b8fd6]", soft: "bg-[#2b8fd6]/15", ring: "ring-[#2b8fd6]", text: "text-[#7cc4ff]", glow: "shadow-[0_30px_80px_-30px_rgb(43_143_214/0.75)]" };
}

type OnTeam = (team: string) => void;

function NextMatchHero({
  match,
  now,
  teamNumber,
  teams,
  onTeam,
}: {
  match: PitMatch;
  now: number;
  teamNumber: string;
  teams: Record<string, PitTeamInfo>;
  onTeam: OnTeam;
}) {
  const alliance = match.ourAlliance ?? "blue";
  const styles = allianceStyles(alliance);
  const live = match.nexusStatus && LIVE_STATUSES.includes(match.nexusStatus) ? match.nexusStatus : null;
  const field = matchFieldTime(match);

  let bigLabel: string;
  let bigValue: string;

  if (live) {
    bigLabel = live === "Now queuing" ? "Go to queue" : live === "On deck" ? "On deck" : "On the field";
    bigValue = live === "Now queuing" ? "NOW" : live === "On deck" ? "NEXT" : "LIVE";
  } else if (match.queueTime && match.queueTime > now) {
    bigLabel = "Queue in";
    bigValue = formatCountdown(match.queueTime - now);
  } else if (field && field > now) {
    bigLabel = "On field in about";
    bigValue = formatCountdown(field - now);
  } else {
    bigLabel = "Match time";
    bigValue = "TBD";
  }

  const soon = Boolean(live) || (match.queueTime !== undefined && match.queueTime - now < 5 * 60_000);

  return (
    <section className={cn("relative overflow-hidden rounded-[28px] bg-white/[0.06] p-6 ring-1 ring-white/10 sm:p-8", styles.glow)}>
      <div className={cn("absolute inset-y-0 left-0 w-2", styles.solid)} aria-hidden />
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <p className="text-base font-semibold text-white/60">Next match</p>
          <p className="font-display text-[clamp(4rem,10vw,8.5rem)] leading-[0.95] font-semibold tracking-[-0.05em]">{match.label}</p>
          <p className="mt-3 flex flex-wrap items-center gap-3 text-lg">
            <span className={cn("rounded-full px-4 py-1.5 text-base font-bold uppercase tracking-wide text-white", styles.solid)}>
              {alliance} bumpers
            </span>
            <span className="text-white/60">On field ~{formatClock(field)}</span>
          </p>
        </div>
        <div className={cn("rounded-[24px] px-6 py-4 text-right", soon ? "bg-[#ffc83d] text-[#2a1d00]" : "bg-white/[0.06]", live && "animate-pulse")}>
          <p className={cn("text-base font-semibold", soon ? "text-[#2a1d00]/75" : "text-white/60")}>{bigLabel}</p>
          <p className="font-display text-[clamp(3rem,7vw,6rem)] leading-none font-semibold tabular-nums tracking-[-0.04em]">{bigValue}</p>
        </div>
      </div>

      <div className="mt-7 grid gap-3 sm:grid-cols-2">
        <AllianceBox alliance="red" teams={match.red} teamNumber={teamNumber} info={teams} onTeam={onTeam} />
        <AllianceBox alliance="blue" teams={match.blue} teamNumber={teamNumber} info={teams} onTeam={onTeam} />
      </div>
      <StrengthLine match={match} teams={teams} />
    </section>
  );
}

function AllianceBox({
  alliance,
  teams,
  teamNumber,
  info,
  onTeam,
}: {
  alliance: "red" | "blue";
  teams: string[];
  teamNumber: string;
  info: Record<string, PitTeamInfo>;
  onTeam: OnTeam;
}) {
  const styles = allianceStyles(alliance);
  return (
    <div className={cn("flex items-stretch gap-2 rounded-[20px] p-2", styles.soft)}>
      {teams.map((team) => {
        const row = info[team];
        const us = team === teamNumber;
        return (
          <button
            key={team}
            type="button"
            onClick={() => onTeam(team)}
            className={cn(
              "flex-1 rounded-[14px] px-1 py-2.5 text-center transition-[transform,background-color] duration-200 ease-[cubic-bezier(0.3,1.5,0.5,1)] hover:-translate-y-0.5 active:scale-95",
              us ? cn(styles.solid, "text-white") : "text-white/90 hover:bg-white/10",
            )}
          >
            <span className="block font-display text-[clamp(1.4rem,2.6vw,2.2rem)] leading-tight font-semibold tabular-nums tracking-[-0.03em]">{team}</span>
            <span className={cn("block truncate text-xs", us ? "text-white/80" : "text-white/55")}>
              {[row?.epa !== undefined && `${row.epa.toFixed(0)} EPA`, row?.rank && `#${row.rank}`, row?.pit && `Pit ${row.pit}`]
                .filter(Boolean)
                .join(" · ") || "tap for info"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** One sentence on who's favored, from Statbotics EPA. */
function StrengthLine({ match, teams }: { match: PitMatch; teams: Record<string, PitTeamInfo> }) {
  const strength = allianceStrength(match, teams);
  if (strength.red === undefined || strength.blue === undefined || !match.ourAlliance) return null;

  const ours = match.ourAlliance === "red" ? strength.red : strength.blue;
  const theirs = match.ourAlliance === "red" ? strength.blue : strength.red;
  const gap = Math.round(ours - theirs);
  const theirTeams = match.ourAlliance === "red" ? match.blue : match.red;
  const threat = [...theirTeams].sort((a, b) => (teams[b]?.epa ?? 0) - (teams[a]?.epa ?? 0))[0];

  return (
    <p className="mt-4 text-[17px] text-white/75">
      {Math.abs(gap) <= 3 ? (
        <>Even match on paper: <strong className="text-white">{Math.round(ours)}</strong> vs <strong className="text-white">{Math.round(theirs)}</strong> EPA.</>
      ) : gap > 0 ? (
        <>We're favored by <strong className="text-[#5ee39a]">{gap}</strong> points ({Math.round(ours)} vs {Math.round(theirs)} EPA).</>
      ) : (
        <>We're <strong className="text-[#ffc83d]">{-gap}</strong> points behind on paper ({Math.round(ours)} vs {Math.round(theirs)} EPA).</>
      )}
      {threat && teams[threat]?.epa !== undefined && <span className="text-white/55"> Watch {threat}, their top scorer.</span>}
    </p>
  );
}

function EmptyHero({ snapshot, lastPlayed }: { snapshot: PitSnapshot; lastPlayed: PitMatch | null }) {
  return (
    <section className="rounded-[28px] bg-white/[0.06] p-8 ring-1 ring-white/10">
      <p className="text-base font-semibold text-white/60">Next match</p>
      <p className="mt-2 font-display text-4xl font-semibold tracking-[-0.04em]">
        {snapshot.matches.length === 0 ? "No schedule yet" : "No more matches on the schedule"}
      </p>
      <p className="mt-3 max-w-[50ch] text-lg text-white/65">
        {snapshot.matches.length === 0
          ? "It shows up here the moment the event posts it. The checklist and pit tools work in the meantime."
          : lastPlayed
            ? `Last one was ${lastPlayed.label}. If we make playoffs, those matches show up here once they're scheduled.`
            : "Our matches show up here when they're scheduled."}
      </p>
    </section>
  );
}

function TeamLine({ snapshot }: { snapshot: PitSnapshot }) {
  const rank = snapshot.ourRanking;
  if (!rank && snapshot.epa === undefined) return null;

  return (
    <p className="text-xl text-white/80">
      {rank ? (
        <>
          We're <strong className="font-display font-semibold text-white">#{rank.rank}</strong> of {snapshot.rankings.length} at {rank.wins}-{rank.losses}-{rank.ties}
          {rank.rankingScore !== undefined && <span className="text-white/60"> · {rank.rankingScore.toFixed(2)} {snapshot.rankingScoreName === "Ranking Score" ? "RS" : (snapshot.rankingScoreName ?? "RS")}</span>}
        </>
      ) : (
        "Not ranked yet"
      )}
      {snapshot.epa !== undefined && <span className="text-white/60"> · {snapshot.epa.toFixed(1)} EPA</span>}
    </p>
  );
}

function OurMatches({
  matches,
  now,
  teamNumber,
  nextKey,
  onTeam,
}: {
  matches: PitMatch[];
  now: number;
  teamNumber: string;
  nextKey?: string;
  onTeam: OnTeam;
}) {
  if (matches.length === 0) return null;

  const nextIndex = nextKey ? matches.findIndex((match) => match.key === nextKey) : matches.length;
  const recent = matches.slice(Math.max(0, nextIndex - 2), nextIndex);
  const upcoming = matches.slice(nextIndex + 1, nextIndex + 5);

  return (
    <section className="grid gap-5 md:grid-cols-2">
      <div>
        <h2 className="text-sm font-semibold text-white/55">Coming up</h2>
        {upcoming.length === 0 ? (
          <p className="mt-2 text-white/50">Nothing else scheduled.</p>
        ) : (
          <ul className="mt-2 divide-y divide-white/[0.07]">
            {upcoming.map((match) => (
              <MatchRow key={match.key} match={match} teamNumber={teamNumber} onTeam={onTeam} right={matchTiming(match, now)} />
            ))}
          </ul>
        )}
      </div>
      <div>
        <h2 className="text-sm font-semibold text-white/55">Last played</h2>
        {recent.length === 0 ? (
          <p className="mt-2 text-white/50">No results yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-white/[0.07]">
            {recent.reverse().map((match) => (
              <MatchRow key={match.key} match={match} teamNumber={teamNumber} onTeam={onTeam} right={<ResultChip match={match} />} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function TeamLink({ team, onTeam, className }: { team: string; onTeam: OnTeam; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => onTeam(team)}
      className={cn("rounded-md px-0.5 tabular-nums underline-offset-4 hover:bg-white/10 hover:text-white hover:underline", className)}
    >
      {team}
    </button>
  );
}

function MatchRow({ match, teamNumber, right, onTeam }: { match: PitMatch; teamNumber: string; right: ReactNode; onTeam: OnTeam }) {
  const partners = match.ourAlliance ? (match.ourAlliance === "red" ? match.red : match.blue).filter((team) => team !== teamNumber) : [];
  const opponents = match.ourAlliance === "red" ? match.blue : match.ourAlliance === "blue" ? match.red : [];
  return (
    <li className="flex items-center gap-3 py-2.5 text-[17px]">
      <span className={cn("size-3 shrink-0 rounded-full", match.ourAlliance === "red" ? "bg-[#e5394a]" : "bg-[#2b8fd6]")} />
      <span className="w-14 font-display font-semibold tracking-[-0.03em]">{match.label}</span>
      <span className="min-w-0 flex-1 truncate text-white/60">
        with {partners.map((team) => <TeamLink key={team} team={team} onTeam={onTeam} />)}
        <span className="text-white/35"> vs </span>
        {opponents.map((team) => <TeamLink key={team} team={team} onTeam={onTeam} />)}
      </span>
      <span className="shrink-0 text-white/80">{right}</span>
    </li>
  );
}

function ResultChip({ match }: { match: PitMatch }) {
  if (match.redScore === undefined || match.blueScore === undefined || !match.ourAlliance) {
    return <span className="text-white/50">waiting on score</span>;
  }
  const ourScore = match.ourAlliance === "red" ? match.redScore : match.blueScore;
  const theirScore = match.ourAlliance === "red" ? match.blueScore : match.redScore;
  const result = match.winner === "tie" ? "T" : match.winner === match.ourAlliance ? "W" : "L";
  return (
    <span className="flex items-center gap-2 tabular-nums">
      <span
        className={cn(
          "grid size-7 place-items-center rounded-full text-sm font-bold",
          result === "W" ? "bg-[#5ee39a] text-[#0a1a3d]" : result === "L" ? "bg-white/15 text-white/80" : "bg-[#ffc83d] text-[#2a1d00]",
        )}
      >
        {result}
      </span>
      {ourScore}–{theirScore}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Event stream
// ---------------------------------------------------------------------------

function StreamPanel({
  snapshot,
  nextMatch,
  lastPlayed,
  now,
}: {
  snapshot: PitSnapshot;
  nextMatch: PitMatch | null;
  lastPlayed: PitMatch | null;
  now: number;
}) {
  const streamMode = usePitStore((state) => state.streamMode);
  const streamLink = usePitStore((state) => state.streamLink);
  const setSettings = usePitStore((state) => state.setSettings);

  if (streamMode === "off") return null;

  const webcast = parseStreamLink(streamLink) ?? pickWebcast(snapshot.webcasts ?? [], now);
  const src = webcast ? webcastEmbedUrl(webcast, window.location.hostname) : null;

  // "Our matches" mode: from on deck until a few minutes after the match starts.
  const field = nextMatch ? matchFieldTime(nextMatch) : undefined;
  const ourMatchSoon =
    (nextMatch?.nexusStatus === "On deck" || nextMatch?.nexusStatus === "On field") ||
    (field !== undefined && field - now < 6 * 60_000 && field - now > -5 * 60_000) ||
    (lastPlayed?.actualTime !== undefined && now - lastPlayed.actualTime < 4 * 60_000);
  const showing = Boolean(src) && (streamMode === "always" || ourMatchSoon);

  return (
    <section className="overflow-hidden rounded-[22px] bg-black/40 ring-1 ring-white/10">
      <div className="flex items-center gap-2 px-4 py-2.5 text-sm">
        <span className={cn("size-2.5 rounded-full", showing ? "bg-[#e5394a]" : "bg-white/25")} />
        <span className="font-semibold text-white/85">{showing ? "Live stream" : "Stream"}</span>
        <span className="truncate text-white/45">
          {!src
            ? "No stream listed for this event. Paste a YouTube or Twitch link in Settings."
            : showing
              ? `${webcast!.type === "twitch" ? "Twitch" : "YouTube"} · ${webcast!.channel}`
              : "Turns on when we're on deck"}
        </span>
        <div className="ml-auto flex shrink-0 gap-1">
          {(["always", "ours"] as PitStreamMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setSettings({ streamMode: mode })}
              className={cn("h-8 rounded-full px-3 text-xs font-semibold", streamMode === mode ? "bg-white text-[#0a1a3d]" : "text-white/60 hover:bg-white/10 hover:text-white")}
            >
              {mode === "always" ? "Always" : "Our matches"}
            </button>
          ))}
          <button type="button" onClick={() => setSettings({ streamMode: "off" })} className="grid size-8 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white" aria-label="Hide stream">
            <EyeOff className="size-4" />
          </button>
        </div>
      </div>
      {showing && src && (
        <div className="aspect-video w-full bg-black">
          <iframe
            key={src}
            src={src}
            title="Event stream"
            className="size-full"
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Pit tools: shown or hidden from the Tools menu
// ---------------------------------------------------------------------------

const TOOL_ICONS: Record<PitToolId, LucideIcon> = {
  batteries: BatteryCharging,
  timer: TimerReset,
  notes: NotebookPen,
  messages: Megaphone,
  rankings: Trophy,
  schedule: ListOrdered,
};

function ToolsMenu({ onClose }: { onClose: () => void }) {
  const tools = usePitStore((state) => state.tools);
  const toggleTool = usePitStore((state) => state.toggleTool);
  const streamMode = usePitStore((state) => state.streamMode);
  const setSettings = usePitStore((state) => state.setSettings);

  return (
    <div className="relative z-40 px-5 sm:px-8">
      <div className="flex flex-wrap items-center gap-2 rounded-[22px] bg-white/[0.07] p-2 ring-1 ring-white/10 animate-rise">
        <span className="px-3 text-sm text-white/60">Show on screen:</span>
        <button
          type="button"
          aria-pressed={streamMode !== "off"}
          onClick={() => setSettings({ streamMode: streamMode === "off" ? "always" : "off" })}
          className={cn(
            "flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.3,1.5,0.5,1)] active:scale-95",
            streamMode !== "off" ? "bg-white text-[#0a1a3d]" : "bg-white/[0.06] text-white/75 hover:bg-white/15 hover:text-white",
          )}
        >
          <Tv className="size-4" />
          Stream
          {streamMode !== "off" ? <Eye className="size-3.5 opacity-60" /> : <EyeOff className="size-3.5 opacity-50" />}
        </button>
        {(Object.keys(PIT_TOOL_LABELS) as PitToolId[]).map((tool) => {
          const Icon = TOOL_ICONS[tool];
          const on = tools[tool];
          return (
            <button
              key={tool}
              type="button"
              aria-pressed={on}
              onClick={() => toggleTool(tool)}
              className={cn(
                "flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.3,1.5,0.5,1)] active:scale-95",
                on ? "bg-white text-[#0a1a3d]" : "bg-white/[0.06] text-white/75 hover:bg-white/15 hover:text-white",
              )}
            >
              <Icon className="size-4" />
              {PIT_TOOL_LABELS[tool]}
              {on ? <Eye className="size-3.5 opacity-60" /> : <EyeOff className="size-3.5 opacity-50" />}
            </button>
          );
        })}
        <button type="button" onClick={onClose} className="ml-auto grid size-10 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white" aria-label="Close tools menu">
          <X className="size-5" />
        </button>
      </div>
    </div>
  );
}

function ToolCard({ tool, onHide, children }: { tool: PitToolId; onHide: () => void; children: ReactNode }) {
  const Icon = TOOL_ICONS[tool];
  return (
    <section className="rounded-[22px] bg-white/[0.06] p-4 ring-1 ring-white/10 animate-rise">
      <div className="mb-3 flex items-center gap-2">
        <Icon className="size-4 text-white/60" />
        <h2 className="flex-1 text-sm font-semibold text-white/80">{PIT_TOOL_LABELS[tool]}</h2>
        <button type="button" onClick={onHide} className="grid size-8 place-items-center rounded-full text-white/45 hover:bg-white/10 hover:text-white" aria-label={`Hide ${PIT_TOOL_LABELS[tool]}`}>
          <EyeOff className="size-4" />
        </button>
      </div>
      {children}
    </section>
  );
}

function BatteriesTool({ program }: { program: "frc_5199" | "frc_9271" }) {
  const batteries = useQuery(api.batteries.list, { program });
  const list = (batteries ?? []).filter((battery) => !battery.retired && battery.pool === "competition");

  if (batteries === undefined) return <div className="h-20 animate-pulse rounded-xl bg-white/5" />;
  if (list.length === 0) return <p className="text-sm text-white/55">No competition batteries yet.</p>;

  const charged = list.filter((battery) => battery.state === "ready").length;

  return (
    <>
      <p className="mb-2 text-[15px] text-white/75">
        <strong className="text-white">{charged}</strong> of {list.length} charged
      </p>
      <ul className="space-y-1">
        {list.map((battery) => (
          <li key={battery._id} className="flex items-center gap-3 rounded-xl px-2 py-1.5 text-[15px]">
            <span
              className={cn(
                "size-2.5 shrink-0 rounded-full",
                battery.state === "ready" ? "bg-[#5ee39a]" : battery.state === "in_robot" ? "bg-[#7cc4ff]" : "bg-[#ffc83d]",
              )}
            />
            <span className="flex-1 truncate font-semibold">{battery.name}</span>
            <span className="text-white/60">
              {battery.state === "in_robot" ? `In robot · ${battery.openUse?.label}` : battery.state === "unknown" ? STATE_LABELS.unknown : formatPercent(battery.lastChargePercent)}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function TimerTool() {
  const presets = [{ label: "2:30", ms: 150_000 }, { label: "0:15", ms: 15_000 }, { label: "5:00", ms: 300_000 }];
  const [duration, setDuration] = useState(presets[0].ms);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [remainingWhenPaused, setRemainingWhenPaused] = useState(presets[0].ms);
  const now = useNow(200);
  const remaining = endsAt ? Math.max(0, endsAt - now) : remainingWhenPaused;
  const finished = endsAt !== null && remaining === 0;

  return (
    <div>
      <p className={cn("text-center font-display text-6xl font-semibold tabular-nums tracking-[-0.04em]", finished && "text-[#ffc83d]", remaining < 30_000 && remaining > 0 && endsAt && "text-[#ffc83d]")}>
        {formatCountdown(remaining)}
      </p>
      <div className="mt-3 flex items-center justify-center gap-2">
        <Button
          size="icon"
          variant="cta"
          className="size-12"
          aria-label={endsAt ? "Pause" : "Start"}
          onClick={() => {
            if (endsAt) {
              setRemainingWhenPaused(remaining);
              setEndsAt(null);
            } else {
              setEndsAt(Date.now() + (remaining || duration));
            }
          }}
        >
          {endsAt && !finished ? <Pause className="size-5" /> : <Play className="size-5" />}
        </Button>
        <button
          type="button"
          className="grid size-12 place-items-center rounded-full border border-white/15 text-white/80 hover:bg-white/10"
          aria-label="Reset"
          onClick={() => {
            setEndsAt(null);
            setRemainingWhenPaused(duration);
          }}
        >
          <RotateCcw className="size-5" />
        </button>
        {presets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => {
              setDuration(preset.ms);
              setEndsAt(null);
              setRemainingWhenPaused(preset.ms);
            }}
            className={cn("h-9 rounded-full px-3 text-sm font-semibold", duration === preset.ms ? "bg-white text-[#0a1a3d]" : "bg-white/[0.07] text-white/70 hover:bg-white/15")}
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function NotesTool() {
  const notes = usePitStore((state) => state.notes);
  const addNote = usePitStore((state) => state.addNote);
  const toggleNote = usePitStore((state) => state.toggleNote);
  const clearDone = usePitStore((state) => state.clearDoneNotes);
  const [draft, setDraft] = useState("");

  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.trim()) return;
          addNote(draft);
          setDraft("");
        }}
      >
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Fix before next match…"
          className="h-10 rounded-xl border-white/15 bg-white/[0.07] text-white placeholder:text-white/40"
        />
        <Button type="submit" size="icon" aria-label="Add">
          <Plus className="size-4" />
        </Button>
      </form>
      {notes.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {notes.map((note) => (
            <li key={note.id}>
              <button type="button" onClick={() => toggleNote(note.id)} className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-[15px] hover:bg-white/[0.06]">
                <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", note.done ? "border-[#5ee39a] bg-[#5ee39a] text-[#0a1a3d]" : "border-white/35")}>
                  {note.done && <Check className="size-3" strokeWidth={3} />}
                </span>
                <span className={cn(note.done && "text-white/40 line-through")}>{note.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {notes.some((note) => note.done) && (
        <button type="button" onClick={clearDone} className="mt-1 px-2 text-xs text-white/50 hover:text-white">
          Clear finished
        </button>
      )}
    </div>
  );
}

function timeAgo(time: number | undefined, now = Date.now()) {
  if (!time) return "";
  const minutes = Math.round((now - time) / 60_000);
  return minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min ago` : formatClock(time);
}

function MessagesTool({ snapshot }: { snapshot: PitSnapshot | null }) {
  if (!snapshot) return null;
  if (snapshot.sources.nexus === "missing_key" && !snapshot.demo) {
    return <p className="text-sm text-white/55">Field messages and parts requests come from FRC Nexus. Add NEXUS_API_KEY in Convex to turn them on.</p>;
  }
  const items = [
    ...snapshot.announcements.map((row) => ({ id: row.id, text: row.text, postedAt: row.postedAt, who: "Event" })),
    ...snapshot.partsRequests.map((row) => ({ id: row.id, text: `Needs ${row.parts}`, postedAt: row.postedAt, who: row.team ? `Team ${row.team}` : "Parts request" })),
  ].sort((a, b) => (b.postedAt ?? 0) - (a.postedAt ?? 0));

  if (items.length === 0) return <p className="text-sm text-white/55">Nothing from the field right now.</p>;

  return (
    <ul className="space-y-2.5">
      {items.slice(0, 6).map((item) => (
        <li key={item.id} className="text-[15px] leading-snug">
          <span className="text-xs text-white/50">
            {item.who} · {timeAgo(item.postedAt)}
          </span>
          <p className="text-white/90">{item.text}</p>
        </li>
      ))}
    </ul>
  );
}

function RankingsTool({ snapshot, teamNumber, onTeam }: { snapshot: PitSnapshot | null; teamNumber: string; onTeam: OnTeam }) {
  const rows = snapshot?.rankings ?? [];
  if (rows.length === 0) return <p className="text-sm text-white/55">Rankings show up after the first qual matches.</p>;

  const top = rows.slice(0, 8);
  const us = rows.find((row) => row.team === teamNumber);
  const shown = us && !top.includes(us) ? [...top, us] : top;

  return (
    <ol className="space-y-0.5">
      {shown.map((row) => (
        <li key={row.team} className={cn("flex items-center gap-3 rounded-xl px-2 py-1.5 text-[15px] tabular-nums", row.team === teamNumber && "bg-[#ffc83d] font-semibold text-[#2a1d00]")}>
          <span className="w-7 text-right opacity-70">{row.rank}</span>
          <span className="flex-1">
            <TeamLink team={row.team} onTeam={onTeam} className="font-semibold" />
          </span>
          <span className="opacity-75">
            {row.wins}-{row.losses}-{row.ties}
          </span>
          {row.rankingScore !== undefined && <span className="w-12 text-right opacity-60">{row.rankingScore.toFixed(2)}</span>}
        </li>
      ))}
    </ol>
  );
}

function ScheduleTool({ matches, teamNumber, onTeam }: { matches: PitMatch[]; teamNumber: string; onTeam: OnTeam }) {
  const firstUnplayed = Math.max(0, matches.findIndex((match) => !isPlayed(match)));
  const rows = matches.slice(Math.max(0, firstUnplayed - 1), firstUnplayed + 7);

  if (rows.length === 0) return <p className="text-sm text-white/55">No schedule yet.</p>;

  return (
    <ul className="space-y-0.5">
      {rows.map((match) => (
        <li key={match.key} className={cn("flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm tabular-nums", match.ourAlliance && "bg-white/[0.08]", isPlayed(match) && "opacity-45")}>
          <span className="w-10 font-semibold">{match.label}</span>
          <span className="flex-1 truncate">
            {match.red.map((team) => (
              <TeamLink key={team} team={team} onTeam={onTeam} className={cn("mr-1 text-[#ff8a94]", team === teamNumber && "font-bold text-white")} />
            ))}
            <span className="mr-1.5 text-white/30">v</span>
            {match.blue.map((team) => (
              <TeamLink key={team} team={team} onTeam={onTeam} className={cn("mr-1 text-[#7cc4ff]", team === teamNumber && "font-bold text-white")} />
            ))}
          </span>
          <span className="shrink-0 text-white/55">{match.nexusStatus && LIVE_STATUSES.includes(match.nexusStatus) ? match.nexusStatus : formatClock(match.queueTime ?? matchFieldTime(match))}</span>
        </li>
      ))}
      <li className="px-2 pt-1 text-xs text-white/40">Times are {matches.some((match) => match.queueTime) ? "queue" : "field"} times.</li>
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Team drill-down: works for partners, opponents, anyone at the event
// ---------------------------------------------------------------------------

function TeamPanel({
  team,
  snapshot,
  now,
  onTeam,
  onClose,
}: {
  team: string;
  snapshot: PitSnapshot;
  now: number;
  onTeam: OnTeam;
  onClose: () => void;
}) {
  const info = snapshot.teams[team] ?? { team };
  const us = snapshot.teamNumber;
  const [showMap, setShowMap] = useState(false);
  const theirMatches = snapshot.matches.filter((match) => match.red.includes(team) || match.blue.includes(team));
  const played = theirMatches.filter(isPlayed);
  const upcoming = theirMatches.filter((match) => !isPlayed(match));
  const fieldSize = Object.values(snapshot.teams).filter((row) => row.epa !== undefined).length;
  const relation = (match: PitMatch) => {
    if (team === us) return null;
    const side = match.red.includes(team) ? "red" : "blue";
    if (!match.ourAlliance) return null;
    return match.ourAlliance === side ? "with us" : "against us";
  };
  const avgScore = played.length
    ? Math.round(
        played.reduce((total, match) => total + ((match.red.includes(team) ? match.redScore : match.blueScore) ?? 0), 0) / played.length,
      )
    : undefined;

  return (
    <div className="fixed inset-0 z-[55] grid place-items-center bg-[#050d22]/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-label={`Team ${team}`}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[28px] bg-[#0f2656] text-white ring-1 ring-white/15 animate-pop"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start gap-4 p-6 pb-4">
          <div className="min-w-0 flex-1">
            <p className="font-display text-5xl leading-none font-semibold tracking-[-0.05em]">{team}</p>
            <p className="mt-2 truncate text-lg text-white/75">{info.name ?? "Team name not loaded yet"}</p>
            {info.location && <p className="text-sm text-white/50">{info.location}</p>}
          </div>
          <button
            type="button"
            onClick={() => setShowMap(true)}
            className="flex items-center gap-3 rounded-[20px] bg-[#ffc83d] px-4 py-3 text-left text-[#2a1d00] shadow-[0_10px_24px_-12px_rgb(255_200_61/0.8)] transition-transform duration-200 ease-[cubic-bezier(0.3,1.5,0.5,1)] hover:-translate-y-0.5 active:scale-95"
          >
            <MapPin className="size-6" />
            <span>
              <span className="block text-xs font-bold uppercase tracking-wide opacity-70">Find their pit</span>
              <span className="block font-display text-2xl leading-none font-semibold">{info.pit ?? "Map"}</span>
            </span>
          </button>
          <button type="button" onClick={onClose} className="grid size-10 place-items-center rounded-full text-white/60 hover:bg-white/10" aria-label="Close">
            <X className="size-5" />
          </button>
        </header>

        <p className="px-6 text-[17px] text-white/80">
          {info.rank ? (
            <>
              Ranked <strong className="text-white">#{info.rank}</strong> at {info.wins}-{info.losses}-{info.ties}
            </>
          ) : (
            "Not ranked yet"
          )}
          {info.epa !== undefined && (
            <>
              {" · "}
              <strong className="text-white">{info.epa.toFixed(1)}</strong> EPA{info.epaRank && fieldSize ? ` (${ordinal(info.epaRank)} of ${fieldSize} here)` : ""}
            </>
          )}
          {info.opr !== undefined && <> · {info.opr.toFixed(1)} OPR</>}
          {avgScore !== undefined && <> · alliance averages {avgScore} pts</>}
        </p>

        {showMap ? (
          <PitMapView snapshot={snapshot} team={team} onBack={() => setShowMap(false)} />
        ) : (
        <div className="mt-4 grid flex-1 gap-5 overflow-y-auto px-6 pb-6 sm:grid-cols-2">
          <TeamMatchList title="Coming up" matches={upcoming} team={team} us={us} relation={relation} onTeam={onTeam} right={(match) => matchTiming(match, now)} empty="No more matches scheduled." />
          <TeamMatchList title="Played" matches={[...played].reverse()} team={team} us={us} relation={relation} onTeam={onTeam} right={(match) => <TeamResult match={match} team={team} />} empty="No results yet." />
        </div>
        )}

        <p className="border-t border-white/10 px-6 py-3 text-xs text-white/40">
          Results from FIRST, EPA from Statbotics, OPR from The Blue Alliance, pits from FRC Nexus.
        </p>
      </div>
    </div>
  );
}

function PitMapView({ snapshot, team, onBack }: { snapshot: PitSnapshot; team: string; onBack: () => void }) {
  const map = snapshot.pitMap;
  const us = snapshot.teamNumber;
  const theirPit = snapshot.teams[team]?.pit;
  const ourPit = snapshot.teams[us]?.pit;
  const find = (address?: string) => (address ? map?.pits.find((pit) => pit.address === address) : undefined);
  const theirs = find(theirPit);
  const ours = team === us ? undefined : find(ourPit);
  const center = (box: { x: number; y: number; w: number; h: number }) => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 });

  return (
    <div className="mt-4 flex min-h-0 flex-1 flex-col px-6 pb-6">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onBack} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-white/70 hover:bg-white/10 hover:text-white">
          <ArrowLeft className="size-4" /> Stats and matches
        </button>
        <p className="ml-auto text-[15px] text-white/75">
          {theirPit ? (
            <>
              {team === us ? "Our pit" : `${team} is in`} <strong className="text-[#ffc83d]">{theirPit}</strong>
              {ours && ourPit && <span className="text-white/55"> · we're in {ourPit}</span>}
            </>
          ) : (
            "Nexus hasn't posted pit spots for this event yet."
          )}
        </p>
      </div>
      {map ? (
        <svg viewBox={`0 0 ${map.width} ${map.height}`} className="mt-3 max-h-[60vh] w-full rounded-[18px] bg-white/[0.04]" role="img" aria-label={`Pit map with ${theirPit ?? "no pit"} highlighted`}>
          {map.walls.map((wall, index) => (
            <rect key={`w${index}`} x={wall.x} y={wall.y} width={wall.w} height={wall.h} fill="rgb(255 255 255 / 0.25)" />
          ))}
          {map.areas.map((area, index) => (
            <g key={`a${index}`}>
              <rect x={area.x} y={area.y} width={area.w} height={area.h} rx={8} fill="rgb(255 255 255 / 0.06)" stroke="rgb(255 255 255 / 0.15)" />
              <text x={area.x + area.w / 2} y={area.y + area.h / 2} textAnchor="middle" dominantBaseline="middle" fill="rgb(255 255 255 / 0.55)" fontSize={Math.min(18, area.h / 2.5)}>
                {area.label}
              </text>
            </g>
          ))}
          {map.labels.map((label, index) => (
            <text key={`l${index}`} x={label.x + label.w / 2} y={label.y + label.h / 2} textAnchor="middle" dominantBaseline="middle" fill="rgb(255 255 255 / 0.45)" fontSize={Math.min(18, label.h / 1.8)}>
              {label.label}
            </text>
          ))}
          {ours && theirs && (
            <line
              x1={center(ours).x}
              y1={center(ours).y}
              x2={center(theirs).x}
              y2={center(theirs).y}
              stroke="#ffc83d"
              strokeWidth={4}
              strokeDasharray="10 8"
              strokeLinecap="round"
            />
          )}
          {map.pits.map((pit) => {
            const isTheirs = pit === theirs;
            const isOurs = pit === ours || (team === us && pit === theirs);
            const fill = isTheirs ? "#ffc83d" : isOurs ? "#e5394a" : "rgb(255 255 255 / 0.08)";
            const text = isTheirs ? "#2a1d00" : isOurs ? "#ffffff" : "rgb(255 255 255 / 0.6)";
            const fontSize = Math.max(9, Math.min(pit.w, pit.h) / 3.2);
            return (
              <g key={pit.address}>
                <rect x={pit.x + 2} y={pit.y + 2} width={pit.w - 4} height={pit.h - 4} rx={6} fill={fill} stroke={isTheirs ? "#fff3c4" : "rgb(255 255 255 / 0.14)"} strokeWidth={isTheirs ? 3 : 1} />
                <text x={pit.x + pit.w / 2} y={pit.y + pit.h / 2} textAnchor="middle" dominantBaseline="middle" fill={text} fontSize={fontSize} fontWeight={isTheirs || isOurs ? 700 : 500}>
                  {pit.team ?? pit.address}
                </text>
              </g>
            );
          })}
        </svg>
      ) : (
        <p className="mt-6 text-white/60">
          {theirPit ? `Nexus has the pit number but no map for this event. Look for ${theirPit} on the pit signs.` : "No pit map for this event."}
        </p>
      )}
    </div>
  );
}

function ordinal(value: number) {
  const suffix = value % 10 === 1 && value % 100 !== 11 ? "st" : value % 10 === 2 && value % 100 !== 12 ? "nd" : value % 10 === 3 && value % 100 !== 13 ? "rd" : "th";
  return `${value}${suffix}`;
}

function TeamMatchList({
  title,
  matches,
  team,
  us,
  relation,
  onTeam,
  right,
  empty,
}: {
  title: string;
  matches: PitMatch[];
  team: string;
  us: string;
  relation: (match: PitMatch) => string | null;
  onTeam: OnTeam;
  right: (match: PitMatch) => ReactNode;
  empty: string;
}) {
  return (
    <section>
      <h3 className="text-sm font-semibold text-white/55">{title}</h3>
      {matches.length === 0 ? (
        <p className="mt-2 text-sm text-white/45">{empty}</p>
      ) : (
        <ul className="mt-1 divide-y divide-white/[0.07]">
          {matches.map((match) => {
            const side = match.red.includes(team) ? "red" : "blue";
            const partners = (side === "red" ? match.red : match.blue).filter((row) => row !== team);
            const tag = relation(match);
            return (
              <li key={match.key} className="py-2 text-[15px]">
                <div className="flex items-center gap-2">
                  <span className={cn("size-2.5 shrink-0 rounded-full", side === "red" ? "bg-[#e5394a]" : "bg-[#2b8fd6]")} />
                  <span className="w-11 font-display font-semibold tracking-[-0.03em]">{match.label}</span>
                  {tag && (
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", tag === "with us" ? "bg-[#5ee39a]/20 text-[#5ee39a]" : "bg-[#ffc83d]/20 text-[#ffc83d]")}>
                      {tag}
                    </span>
                  )}
                  <span className="ml-auto shrink-0 text-white/75">{right(match)}</span>
                </div>
                <p className="mt-0.5 truncate pl-[1.1rem] text-sm text-white/50">
                  with{" "}
                  {partners.map((row) => (
                    <TeamLink key={row} team={row} onTeam={onTeam} className={cn(row === us && "font-bold text-white")} />
                  ))}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function TeamResult({ match, team }: { match: PitMatch; team: string }) {
  if (match.redScore === undefined || match.blueScore === undefined) return <span className="text-white/45">no score yet</span>;
  const side = match.red.includes(team) ? "red" : "blue";
  const mine = side === "red" ? match.redScore : match.blueScore;
  const theirs = side === "red" ? match.blueScore : match.redScore;
  const result = match.winner === "tie" ? "T" : match.winner === side ? "W" : "L";
  return (
    <span className="tabular-nums">
      <strong className={cn(result === "W" ? "text-[#5ee39a]" : result === "L" ? "text-white/60" : "text-[#ffc83d]")}>{result}</strong> {mine}–{theirs}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const SOURCE_TEXT: Record<string, string> = {
  ok: "connected",
  missing_key: "no API key yet",
  error: "not answering",
  skipped: "not used",
};

function SettingsPanel({ snapshot, onClose, onSaved }: { snapshot: PitSnapshot | null; onClose: () => void; onSaved: () => void }) {
  const store = usePitStore();
  const [team, setTeam] = useState(store.teamNumber);
  const [eventKey, setEventKey] = useState(store.eventKey);
  const [demo, setDemo] = useState(store.demo);
  const [streamMode, setStreamMode] = useState(store.streamMode);
  const [streamLink, setStreamLink] = useState(store.streamLink);
  const linkProblem = streamLink.trim() && !parseStreamLink(streamLink);

  function save() {
    store.setSettings({ teamNumber: team.trim() || "5199", eventKey: eventKey.trim().toLowerCase(), demo, streamMode, streamLink: streamLink.trim() });
    onClose();
    window.setTimeout(onSaved, 50);
  }

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-[#050d22]/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md rounded-[26px] bg-[#0f2656] p-6 text-white ring-1 ring-white/15 animate-pop" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center">
          <h2 className="flex-1 font-display text-xl font-semibold tracking-[-0.03em] text-white">Display settings</h2>
          <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-full text-white/60 hover:bg-white/10" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>

        <p className="mt-5 text-sm font-semibold text-white/70">Team</p>
        <div className="mt-2 flex gap-2">
          {["5199", "9271"].map((number) => (
            <button
              key={number}
              type="button"
              onClick={() => setTeam(number)}
              className={cn("h-11 flex-1 rounded-full font-display font-semibold", team === number ? "bg-white text-[#0a1a3d]" : "bg-white/[0.07] hover:bg-white/15")}
            >
              {number}
            </button>
          ))}
          <Input value={team} onChange={(event) => setTeam(event.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" aria-label="Other team number" className="h-11 w-24 rounded-full border-white/15 bg-white/[0.07] text-center text-white" />
        </div>

        <p className="mt-5 text-sm font-semibold text-white/70">Event</p>
        <select
          value={eventKey}
          onChange={(event) => setEventKey(event.target.value)}
          className="mt-2 h-11 w-full rounded-xl border border-white/15 bg-white/[0.07] px-3 text-white [&>option]:text-black"
        >
          <option value="">Whatever event is on today</option>
          {(snapshot?.events ?? [])
            .filter((event) => event.key !== "demo")
            .map((event) => (
              <option key={event.key} value={event.key}>
                {event.name} ({event.startDate})
              </option>
            ))}
          {eventKey && !(snapshot?.events ?? []).some((event) => event.key === eventKey) && <option value={eventKey}>{eventKey}</option>}
        </select>
        <Input value={eventKey} onChange={(event) => setEventKey(event.target.value)} placeholder="or type an event key, like 2026mimil" className="mt-2 h-10 rounded-xl border-white/15 bg-white/[0.07] text-white placeholder:text-white/40" />

        <p className="mt-5 text-sm font-semibold text-white/70">Event stream</p>
        <div className="mt-2 flex gap-2">
          {(["always", "ours", "off"] as PitStreamMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setStreamMode(mode)}
              className={cn("h-10 flex-1 rounded-full text-sm font-semibold", streamMode === mode ? "bg-white text-[#0a1a3d]" : "bg-white/[0.07] hover:bg-white/15")}
            >
              {mode === "always" ? "Always" : mode === "ours" ? "Our matches" : "Off"}
            </button>
          ))}
        </div>
        <Input
          value={streamLink}
          onChange={(event) => setStreamLink(event.target.value)}
          placeholder="Uses the event's stream from TBA, or paste a YouTube/Twitch link"
          className="mt-2 h-10 rounded-xl border-white/15 bg-white/[0.07] text-white placeholder:text-white/40"
        />
        {linkProblem && <p className="mt-1 text-xs text-[#ffc83d]">That doesn't look like a YouTube or Twitch link.</p>}

        <label className="mt-5 flex items-center gap-3 text-[15px]">
          <input type="checkbox" checked={demo} onChange={(event) => setDemo(event.target.checked)} className="size-5 accent-[#d42a36]" />
          Run the demo event (for practice and the off-season)
        </label>

        {snapshot && !snapshot.demo && (
          <p className="mt-5 text-sm leading-relaxed text-white/60">
            FIRST: {SOURCE_TEXT[snapshot.sources.first]}. The Blue Alliance: {SOURCE_TEXT[snapshot.sources.tba]}. FRC Nexus: {SOURCE_TEXT[snapshot.sources.nexus]}. Statbotics: {SOURCE_TEXT[snapshot.sources.statbotics]}.
            {snapshot.scheduleSource && snapshot.scheduleSource !== "first" && ` Schedule is coming from ${snapshot.scheduleSource === "tba" ? "The Blue Alliance" : "Nexus"} right now.`}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" className="text-white hover:bg-white/10 hover:text-white" asChild>
            <Link to="/batteries">
              <ArrowLeft className="size-4" /> Batteries app
            </Link>
          </Button>
          <Button variant="cta" onClick={save}>
            Save
          </Button>
        </div>
        <p className="mt-4 text-xs text-white/40">Shortcuts: C checklist · T tools · F full screen</p>
      </div>
    </div>
  );
}
