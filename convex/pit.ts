import { v } from "convex/values";

import { internal } from "./_generated/api";
import { internalAction, internalMutation, mutation, query } from "./_generated/server";
import {
  buildTeams,
  mergeNexus,
  parseFirstEvents,
  parseFirstMatches,
  parseFirstRankings,
  parseFirstTeams,
  parseNexusEvent,
  parseNexusMap,
  parseNexusPits,
  parseStatboticsTeamEvents,
  parseTbaEvents,
  parseTbaMatches,
  parseTbaOprs,
  parseTbaRankings,
  parseTbaTeams,
  parseTbaWebcasts,
  pickCurrentEvent,
  sortMatches,
  type PitEventSummary,
  type PitSnapshot,
} from "./lib/pitDomain";

// Pit display data.
//
// Speed: displays read a cached row with a live query, so the page paints
// from Convex instantly and updates the moment a refresh lands. Displays
// ping `requestRefresh` every few seconds; if the row is stale, one refresh
// runs on the server no matter how many displays are open.
//
// Sources (keys are Convex env vars and never reach the browser):
//   FIRST (primary)    FRC_API_USERNAME + FRC_API_TOKEN  frc-events.firstinspires.org/services/API
//   The Blue Alliance  TBA_API_KEY    backup schedule and rankings, OPRs, team names
//   FRC Nexus          NEXUS_API_KEY  queue times, pit addresses, field messages
//   Statbotics         (no key)       EPA for every team at the event

const FIRST_BASE = "https://frc-api.firstinspires.org/v3.0";
const TBA_BASE = "https://www.thebluealliance.com/api/v3";
const NEXUS_BASE = "https://frc.nexus/api/v1";
const STATBOTICS_BASE = "https://api.statbotics.io/v3";

/** A row younger than this is fresh enough; no refresh is scheduled. */
const FRESH_MS = 8_000;
/** If a refresh hasn't finished in this long, assume it died and allow another. */
const REFRESH_TIMEOUT_MS = 45_000;

function cacheKeyFor(teamNumber: string, eventKey: string | undefined) {
  return `${teamNumber}:${eventKey ?? "auto"}`;
}

function cleanArgs(args: { teamNumber: string; eventKey?: string }) {
  const teamNumber = args.teamNumber.trim();
  const eventKey = args.eventKey?.trim().toLowerCase() || undefined;

  if (!/^\d{1,5}$/.test(teamNumber)) {
    throw new Error("Team number should be digits, like 5199.");
  }

  if (eventKey && !/^\d{4}[a-z0-9]+$/.test(eventKey)) {
    throw new Error("Event keys look like 2026mimil.");
  }

  return { teamNumber, eventKey };
}

// ---------------------------------------------------------------------------
// What the display calls
// ---------------------------------------------------------------------------

export const cached = query({
  args: { teamNumber: v.string(), eventKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { teamNumber, eventKey } = cleanArgs(args);
    const row = await ctx.db
      .query("pitSnapshots")
      .withIndex("by_cache_key", (q) => q.eq("cacheKey", cacheKeyFor(teamNumber, eventKey)))
      .unique();

    return (row?.snapshot as PitSnapshot | undefined) ?? null;
  },
});

export const requestRefresh = mutation({
  args: { teamNumber: v.string(), eventKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { teamNumber, eventKey } = cleanArgs(args);
    const cacheKey = cacheKeyFor(teamNumber, eventKey);
    const now = Date.now();
    const row = await ctx.db
      .query("pitSnapshots")
      .withIndex("by_cache_key", (q) => q.eq("cacheKey", cacheKey))
      .unique();

    const fresh = row?.fetchedAt !== undefined && now - row.fetchedAt < FRESH_MS;
    const busy = row?.refreshingSince !== undefined && now - row.refreshingSince < REFRESH_TIMEOUT_MS;

    if (row && (fresh || busy)) {
      // Only touch the row now and then, so live queries don't churn.
      if (now - row.lastRequestedAt > 30_000) await ctx.db.patch(row._id, { lastRequestedAt: now });
      return { scheduled: false };
    }

    if (row) {
      await ctx.db.patch(row._id, { refreshingSince: now, lastRequestedAt: now });
    } else {
      await ctx.db.insert("pitSnapshots", { cacheKey, teamNumber, eventKey, refreshingSince: now, lastRequestedAt: now });
    }

    await ctx.scheduler.runAfter(0, internal.pit.refresh, { cacheKey, teamNumber, eventKey });
    return { scheduled: true };
  },
});

export const save = internalMutation({
  args: { cacheKey: v.string(), snapshot: v.any(), ok: v.boolean() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("pitSnapshots")
      .withIndex("by_cache_key", (q) => q.eq("cacheKey", args.cacheKey))
      .unique();

    if (!row) return;

    // A failed refresh keeps the last good data on screen.
    await ctx.db.patch(row._id, {
      ...(args.ok || !row.snapshot ? { snapshot: args.snapshot } : {}),
      fetchedAt: Date.now(),
      refreshingSince: undefined,
    });
  },
});

export const refresh = internalAction({
  args: { cacheKey: v.string(), teamNumber: v.string(), eventKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    let snapshot: PitSnapshot;
    let ok: boolean;

    try {
      snapshot = await buildSnapshot(args.teamNumber, args.eventKey);
      ok = snapshot.matches.length > 0 || snapshot.event !== null;
    } catch (error) {
      ok = false;
      snapshot = emptySnapshot(args.teamNumber, [], [`Couldn't load event data: ${(error as Error).message}`]);
    }

    await ctx.runMutation(internal.pit.save, { cacheKey: args.cacheKey, snapshot, ok });
  },
});

// ---------------------------------------------------------------------------
// Fetching
// ---------------------------------------------------------------------------

/** Warm action isolates reuse this, so slow-changing data isn't refetched every refresh. */
const httpCache = new Map<string, { at: number; value: unknown }>();

async function getJson(url: string, headers: Record<string, string>, maxAgeMs: number, timeoutMs = 6_000) {
  const hit = httpCache.get(url);

  if (hit && Date.now() - hit.at < maxAgeMs) {
    return hit.value;
  }

  // A slow source shouldn't hold up the whole refresh.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;

  try {
    response = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    throw new Error(`${new URL(url).host} answered ${response.status}`);
  }

  const value: unknown = await response.json();
  httpCache.set(url, { at: Date.now(), value });

  if (httpCache.size > 300) {
    httpCache.delete(httpCache.keys().next().value!);
  }

  return value;
}

function emptySnapshot(teamNumber: string, events: PitEventSummary[], messages: string[]): PitSnapshot {
  return {
    teamNumber,
    demo: false,
    fetchedAt: Date.now(),
    event: null,
    events,
    matches: [],
    rankings: [],
    ourRanking: null,
    nowQueuing: null,
    announcements: [],
    partsRequests: [],
    teams: {},
    webcasts: [],
    scheduleSource: null,
    sources: { first: "skipped", tba: "skipped", nexus: "skipped", statbotics: "skipped" },
    messages,
  };
}

async function buildSnapshot(teamNumber: string, eventKeyArg: string | undefined): Promise<PitSnapshot> {
  const firstUser = process.env.FRC_API_USERNAME?.trim();
  const firstToken = process.env.FRC_API_TOKEN?.trim();
  const tbaKey = process.env.TBA_API_KEY?.trim();
  const nexusKey = process.env.NEXUS_API_KEY?.trim();

  const sources: PitSnapshot["sources"] = {
    first: firstUser && firstToken ? "skipped" : "missing_key",
    tba: tbaKey ? "skipped" : "missing_key",
    nexus: nexusKey ? "skipped" : "missing_key",
    statbotics: "skipped",
  };
  const messages: string[] = [];

  const first =
    firstUser && firstToken
      ? (path: string, maxAgeMs: number) =>
          getJson(`${FIRST_BASE}${path}`, { Authorization: `Basic ${btoa(`${firstUser}:${firstToken}`)}` }, maxAgeMs)
      : null;
  const tba = tbaKey
    ? (path: string, maxAgeMs: number) => getJson(`${TBA_BASE}${path}`, { "X-TBA-Auth-Key": tbaKey }, maxAgeMs)
    : null;
  const nexus = nexusKey
    ? (path: string, maxAgeMs: number) => getJson(`${NEXUS_BASE}${path}`, { "Nexus-Api-Key": nexusKey }, maxAgeMs)
    : null;

  if (!first && !tba && !nexus) {
    return {
      ...emptySnapshot(teamNumber, [], [
        "No event data keys are set in Convex yet (FRC_API_USERNAME + FRC_API_TOKEN, TBA_API_KEY, NEXUS_API_KEY). Turn on the demo in Settings to try it.",
      ]),
      sources,
    };
  }

  const season = eventKeyArg ? Number(eventKeyArg.slice(0, 4)) : new Date().getUTCFullYear();

  // 1. Which events is the team at? FIRST first, TBA if FIRST is down.
  let events: (PitEventSummary & { timezone?: string })[] = [];

  if (first) {
    try {
      events = parseFirstEvents(await first(`/${season}/events?teamNumber=${teamNumber}`, 10 * 60_000), season);
      sources.first = "ok";
    } catch (error) {
      sources.first = "error";
      messages.push(`FIRST didn't answer (${(error as Error).message}), so the schedule comes from backups.`);
    }
  }

  if (events.length === 0 && tba) {
    try {
      events = parseTbaEvents(await tba(`/team/frc${teamNumber}/events/${season}/simple`, 10 * 60_000));
      sources.tba = "ok";
    } catch {
      sources.tba = "error";
    }
  }

  let event = eventKeyArg ? events.find((row) => row.key === eventKeyArg) : pickCurrentEvent(events);

  if (!event && eventKeyArg) {
    event = { key: eventKeyArg, name: eventKeyArg.toUpperCase(), startDate: "", endDate: "" };

    if (first) {
      try {
        const found = parseFirstEvents(await first(`/${season}/events?eventCode=${eventKeyArg.slice(4)}`, 10 * 60_000), season)[0];
        if (found) event = found;
      } catch {
        // Keep the bare key.
      }
    }
  }

  if (!event) {
    return { ...emptySnapshot(teamNumber, events, [...messages, `Team ${teamNumber} has no events for ${season} yet.`]), sources };
  }

  const code = event.key.slice(4).toUpperCase();
  const timezone = "timezone" in event && typeof event.timezone === "string" ? event.timezone : undefined;
  const skipped = () => Promise.reject(new Error("skipped"));

  // 2. Everything else in parallel. Slow-changing data is cached longer.
  const [
    firstQualSchedule,
    firstPlayoffSchedule,
    firstQualResults,
    firstPlayoffResults,
    firstRankings,
    firstTeams,
    nexusEvent,
    nexusPits,
    statbotics,
    tbaOprs,
    tbaTeams,
    tbaEvent,
    nexusMap,
  ] = await Promise.allSettled([
    first ? first(`/${season}/schedule/${code}?tournamentLevel=Qualification`, 5 * 60_000) : skipped(),
    first ? first(`/${season}/schedule/${code}?tournamentLevel=Playoff`, 30_000) : skipped(),
    first ? first(`/${season}/matches/${code}?tournamentLevel=Qualification`, 8_000) : skipped(),
    first ? first(`/${season}/matches/${code}?tournamentLevel=Playoff`, 8_000) : skipped(),
    first ? first(`/${season}/rankings/${code}`, 20_000) : skipped(),
    first ? first(`/${season}/teams?eventCode=${code}`, 30 * 60_000) : skipped(),
    nexus ? nexus(`/event/${event.key}`, 4_000) : skipped(),
    nexus ? nexus(`/event/${event.key}/pits`, 10 * 60_000) : skipped(),
    getJson(`${STATBOTICS_BASE}/team_events?event=${event.key}&limit=200`, {}, 3 * 60_000),
    tba ? tba(`/event/${event.key}/oprs`, 2 * 60_000) : skipped(),
    tba ? tba(`/event/${event.key}/teams/simple`, 30 * 60_000) : skipped(),
    tba ? tba(`/event/${event.key}`, 15 * 60_000) : skipped(),
    nexus ? nexus(`/event/${event.key}/map`, 30 * 60_000) : skipped(),
  ]);

  const value = (result: PromiseSettledResult<unknown>) => (result.status === "fulfilled" ? result.value : undefined);

  // 3. Schedule: FIRST, else TBA.
  let matches = parseFirstMatches(
    [value(firstQualSchedule), value(firstPlayoffSchedule)].filter(Boolean),
    [value(firstQualResults), value(firstPlayoffResults)].filter(Boolean),
    teamNumber,
    timezone,
  );
  let scheduleSource: PitSnapshot["scheduleSource"] = matches.length > 0 ? "first" : null;
  let rankings = parseFirstRankings(value(firstRankings));
  let rankingScoreName: string | undefined = rankings.length ? "Ranking Score" : undefined;

  if (first && firstQualSchedule.status === "rejected" && sources.first === "ok") {
    sources.first = "error";
  }

  if (matches.length === 0 && tba) {
    try {
      matches = parseTbaMatches(await tba(`/event/${event.key}/matches/simple`, 8_000), teamNumber);
      if (matches.length) scheduleSource = "tba";
      sources.tba = "ok";
    } catch {
      sources.tba = "error";
    }
  }

  if (rankings.length === 0 && tba) {
    try {
      ({ rankings, rankingScoreName } = parseTbaRankings(await tba(`/event/${event.key}/rankings`, 30_000)));
    } catch {
      // Rankings just stay empty.
    }
  }

  // 4. Nexus: queue times, practice matches, field messages, pits.
  let nowQueuing: string | null = null;
  let announcements: PitSnapshot["announcements"] = [];
  let partsRequests: PitSnapshot["partsRequests"] = [];

  if (nexusEvent.status === "fulfilled") {
    const parsed = parseNexusEvent(nexusEvent.value);
    matches = mergeNexus(matches, parsed, teamNumber);
    nowQueuing = parsed.nowQueuing;
    announcements = parsed.announcements;
    partsRequests = parsed.partsRequests;
    sources.nexus = "ok";
    if (!scheduleSource && matches.length) scheduleSource = "nexus";
  } else {
    matches = sortMatches(matches);
    // Nexus answers 404 for events that don't use it; that's normal.
    if (nexus) sources.nexus = "error";
  }

  // 5. Opponent strength from everyone else.
  const epas = parseStatboticsTeamEvents(value(statbotics));
  sources.statbotics = epas.size > 0 ? "ok" : "error";
  if (tbaOprs.status === "fulfilled") sources.tba = "ok";

  const pitMap = parseNexusMap(value(nexusMap));
  const pits = parseNexusPits(value(nexusPits));
  for (const pit of pitMap?.pits ?? []) {
    if (pit.team && !pits.has(pit.team)) pits.set(pit.team, pit.address);
  }

  const teams = buildTeams({
    matches,
    rankings,
    names: [...parseTbaTeams(value(tbaTeams)), ...parseFirstTeams(value(firstTeams))],
    epas,
    oprs: parseTbaOprs(value(tbaOprs)),
    pits,
  });

  return {
    teamNumber,
    demo: false,
    fetchedAt: Date.now(),
    event: { key: event.key, name: event.name, startDate: event.startDate, endDate: event.endDate, location: event.location },
    events: events.map(({ key, name, startDate, endDate, location }) => ({ key, name, startDate, endDate, location })),
    matches,
    rankings,
    rankingScoreName,
    ourRanking: rankings.find((row) => row.team === teamNumber) ?? null,
    nowQueuing,
    announcements,
    partsRequests,
    epa: teams[teamNumber]?.epa,
    teams,
    webcasts: parseTbaWebcasts(value(tbaEvent)),
    pitMap,
    scheduleSource,
    sources,
    messages,
  };
}
