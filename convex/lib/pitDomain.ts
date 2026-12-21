// Shared pit display rules used by convex/pit.ts and the web pit display.
// Keep this file free of Convex server imports so the browser bundle can use it too.
import type { BatteryMatchLevel } from "./batteryDomain";

export type PitAlliance = "red" | "blue";
export type PitCompLevel = "pr" | "qm" | "sf" | "f";

export type PitMatch = {
  key: string;
  compLevel: PitCompLevel;
  /** Qual / practice / final number, or the playoff set number. */
  number: number;
  /** "Q14", "P3", "M5" (playoff match 5), "F2". */
  label: string;
  /** "Qualification 14", as the field and Nexus say it. */
  longLabel: string;
  red: string[];
  blue: string[];
  ourAlliance: PitAlliance | null;
  /** Milliseconds. TBA's scheduled time. */
  scheduledTime?: number;
  /** Milliseconds. TBA's predicted on-field time. */
  predictedTime?: number;
  /** Milliseconds. Set once the match was played. */
  actualTime?: number;
  /** Milliseconds. Nexus estimates. */
  queueTime?: number;
  onDeckTime?: number;
  onFieldTime?: number;
  /** Nexus status, e.g. "Queuing soon", "Now queuing", "On deck", "On field". */
  nexusStatus?: string;
  redScore?: number;
  blueScore?: number;
  winner?: PitAlliance | "tie";
};

export type PitRanking = {
  rank: number;
  team: string;
  wins: number;
  losses: number;
  ties: number;
  /** First sort order, usually average ranking score. */
  rankingScore?: number;
  matchesPlayed?: number;
};

export type PitEventSummary = {
  key: string;
  name: string;
  startDate: string;
  endDate: string;
  location?: string;
};

/** A live video feed for the event, from TBA's webcast list. */
export type PitWebcast = { type: string; channel: string; date?: string };

type Box = { x: number; y: number; w: number; h: number };
/** Nexus pit map, flattened for drawing. Boxes are top-left based. */
export type PitMap = {
  width: number;
  height: number;
  pits: (Box & { address: string; team?: string })[];
  areas: (Box & { label: string })[];
  labels: (Box & { label: string })[];
  walls: Box[];
};

export type PitSourceState = "ok" | "missing_key" | "error" | "skipped";

/** What we know about one team at this event, from every source combined. */
export type PitTeamInfo = {
  team: string;
  name?: string;
  location?: string;
  /** Nexus pit address, e.g. "A12". */
  pit?: string;
  rank?: number;
  wins?: number;
  losses?: number;
  ties?: number;
  rankingScore?: number;
  /** Statbotics expected points added (total). */
  epa?: number;
  /** Where that EPA sits among teams at this event, 1 = best. */
  epaRank?: number;
  /** TBA offensive power rating. */
  opr?: number;
};

export type PitSnapshot = {
  teamNumber: string;
  demo: boolean;
  fetchedAt: number;
  event: PitEventSummary | null;
  events: PitEventSummary[];
  matches: PitMatch[];
  rankings: PitRanking[];
  rankingScoreName?: string;
  ourRanking: PitRanking | null;
  nowQueuing: string | null;
  announcements: { id: string; text: string; postedAt?: number }[];
  partsRequests: { id: string; team: string; parts: string; postedAt?: number }[];
  epa?: number;
  /** Keyed by team number. */
  teams: Record<string, PitTeamInfo>;
  webcasts: PitWebcast[];
  pitMap?: PitMap | null;
  /** Which feed the schedule came from. */
  scheduleSource: "first" | "tba" | "nexus" | "demo" | null;
  sources: { first: PitSourceState; tba: PitSourceState; nexus: PitSourceState; statbotics: PitSourceState };
  messages: string[];
};

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------

const LEVEL_ORDER: Record<PitCompLevel, number> = { pr: 0, qm: 1, sf: 2, f: 3 };

export function matchShortLabel(compLevel: PitCompLevel, number: number) {
  switch (compLevel) {
    case "pr":
      return `P${number}`;
    case "qm":
      return `Q${number}`;
    case "sf":
      return `M${number}`;
    case "f":
      return `F${number}`;
  }
}

export function matchLongLabel(compLevel: PitCompLevel, number: number) {
  switch (compLevel) {
    case "pr":
      return `Practice ${number}`;
    case "qm":
      return `Qualification ${number}`;
    case "sf":
      return `Playoff ${number}`;
    case "f":
      return `Final ${number}`;
  }
}

/** Reads a Nexus label like "Qualification 24" or "Playoff 8 Replay". */
export function parseNexusLabel(label: string): { compLevel: PitCompLevel; number: number } | null {
  const match = /^(practice|qualification|playoff|final)\s+(\d+)/i.exec(label.trim());

  if (!match) {
    return null;
  }

  const word = match[1].toLowerCase();
  const compLevel: PitCompLevel =
    word === "practice" ? "pr" : word === "qualification" ? "qm" : word === "playoff" ? "sf" : "f";

  return { compLevel, number: Number(match[2]) };
}

/** What the battery log calls this match. */
export function batteryFieldsForMatch(match: Pick<PitMatch, "compLevel" | "number">): {
  matchLevel: BatteryMatchLevel;
  matchNumber: number;
} {
  if (match.compLevel === "pr") return { matchLevel: "practice", matchNumber: match.number };
  if (match.compLevel === "qm") return { matchLevel: "qualification", matchNumber: match.number };
  // Double elimination has 13 playoff matches before the finals.
  if (match.compLevel === "f") return { matchLevel: "playoff", matchNumber: 13 + match.number };
  return { matchLevel: "playoff", matchNumber: match.number };
}

export function sortMatches(matches: PitMatch[]) {
  return [...matches].sort(
    (a, b) => LEVEL_ORDER[a.compLevel] - LEVEL_ORDER[b.compLevel] || a.number - b.number,
  );
}

/** The best time we have for when a match hits the field. */
export function matchFieldTime(match: PitMatch) {
  return match.onFieldTime ?? match.predictedTime ?? match.scheduledTime;
}

/**
 * How far behind the field is running, in whole minutes (negative = ahead).
 * Nexus has no delay field, so compare its on-field estimate (or TBA's
 * prediction) with the published schedule for the next unplayed match.
 */
export function scheduleDelayMinutes(matches: PitMatch[], now = Date.now()) {
  const next = matches.find(
    (match) =>
      !isPlayed(match) &&
      match.scheduledTime !== undefined &&
      (match.onFieldTime ?? match.predictedTime) !== undefined &&
      (match.onFieldTime ?? match.predictedTime)! > now - 10 * 60_000,
  );

  if (!next) {
    return null;
  }

  const estimate = next.onFieldTime ?? next.predictedTime!;
  return {
    minutes: Math.round((estimate - next.scheduledTime!) / 60_000),
    basedOn: next.label,
    source: next.onFieldTime !== undefined ? ("nexus" as const) : ("tba" as const),
  };
}

export function isPlayed(match: PitMatch) {
  return match.actualTime !== undefined || match.winner !== undefined || match.nexusStatus === "Completed";
}

// ---------------------------------------------------------------------------
// TBA + Nexus parsing (shapes are loose on purpose: we only trust what we read)
// ---------------------------------------------------------------------------

type Loose = Record<string, unknown>;

function asObject(value: unknown): Loose | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Loose) : null;
}

function asNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function asString(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

function teamsFromKeys(value: unknown) {
  return Array.isArray(value)
    ? value.map((key) => String(key).replace(/^frc/, "")).filter(Boolean)
    : [];
}

function secondsToMs(value: unknown) {
  const seconds = asNumber(value);
  return seconds && seconds > 0 ? seconds * 1000 : undefined;
}

export function parseTbaMatches(raw: unknown, teamNumber: string): PitMatch[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const matches: PitMatch[] = [];

  for (const item of raw) {
    const match = asObject(item);
    const compLevel = asString(match?.comp_level);

    if (!match || (compLevel !== "qm" && compLevel !== "sf" && compLevel !== "f")) {
      continue;
    }

    const number = compLevel === "sf" ? asNumber(match.set_number) : asNumber(match.match_number);

    if (!number) {
      continue;
    }

    const alliances = asObject(match.alliances);
    const red = asObject(alliances?.red);
    const blue = asObject(alliances?.blue);
    const redTeams = teamsFromKeys(red?.team_keys);
    const blueTeams = teamsFromKeys(blue?.team_keys);
    const redScore = asNumber(red?.score);
    const blueScore = asNumber(blue?.score);
    const played = redScore !== undefined && redScore >= 0 && blueScore !== undefined && blueScore >= 0;
    const winning = asString(match.winning_alliance);

    matches.push({
      key: asString(match.key) ?? `${compLevel}${number}`,
      compLevel,
      number,
      label: matchShortLabel(compLevel, number),
      longLabel: matchLongLabel(compLevel, number),
      red: redTeams,
      blue: blueTeams,
      ourAlliance: redTeams.includes(teamNumber) ? "red" : blueTeams.includes(teamNumber) ? "blue" : null,
      scheduledTime: secondsToMs(match.time),
      predictedTime: secondsToMs(match.predicted_time),
      actualTime: secondsToMs(match.actual_time),
      redScore: played ? redScore : undefined,
      blueScore: played ? blueScore : undefined,
      winner: played ? (winning === "red" || winning === "blue" ? winning : "tie") : undefined,
    });
  }

  return matches;
}

export function parseTbaRankings(raw: unknown): { rankings: PitRanking[]; rankingScoreName?: string } {
  const data = asObject(raw);
  const list = Array.isArray(data?.rankings) ? data.rankings : [];
  const info = Array.isArray(data?.sort_order_info) ? asObject(data.sort_order_info[0]) : null;

  const rankings: PitRanking[] = [];

  for (const item of list) {
    const row = asObject(item);
    const record = asObject(row?.record);
    const rank = asNumber(row?.rank);
    const team = asString(row?.team_key)?.replace(/^frc/, "");

    if (!row || !rank || !team) {
      continue;
    }

    rankings.push({
      rank,
      team,
      wins: asNumber(record?.wins) ?? 0,
      losses: asNumber(record?.losses) ?? 0,
      ties: asNumber(record?.ties) ?? 0,
      rankingScore: Array.isArray(row.sort_orders) ? asNumber(row.sort_orders[0]) : undefined,
      matchesPlayed: asNumber(row.matches_played),
    });
  }

  return { rankings: rankings.sort((a, b) => a.rank - b.rank), rankingScoreName: asString(info?.name) };
}

export function parseTbaEvents(raw: unknown): PitEventSummary[] {
  const events: PitEventSummary[] = [];

  for (const item of Array.isArray(raw) ? raw : []) {
    const event = asObject(item);
    const key = asString(event?.key);
    const name = asString(event?.name);
    const startDate = asString(event?.start_date);
    const endDate = asString(event?.end_date);

    if (!event || !key || !name || !startDate || !endDate) {
      continue;
    }

    const location = [asString(event.city), asString(event.state_prov)].filter(Boolean).join(", ");
    events.push({ key, name, startDate, endDate, location: location || undefined });
  }

  return events.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** The event happening today, else the next one, else the most recent. */
export function pickCurrentEvent(events: PitEventSummary[], now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10);
  // Events run Thursday to Saturday; keep showing it through Sunday.
  const live = events.find((event) => event.startDate <= today && addDays(event.endDate, 1) >= today);

  return live ?? events.find((event) => event.startDate > today) ?? events.at(-1) ?? null;
}

function addDays(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}


// ---------------------------------------------------------------------------
// FIRST (FRC Events API v3). Times come back in the event's local time with
// no offset, so we convert using the event's time zone.
// ---------------------------------------------------------------------------

/** FIRST reports Windows time zone names. */
const WINDOWS_TO_IANA: Record<string, string> = {
  "Eastern Standard Time": "America/New_York",
  "Central Standard Time": "America/Chicago",
  "Mountain Standard Time": "America/Denver",
  "US Mountain Standard Time": "America/Phoenix",
  "Pacific Standard Time": "America/Los_Angeles",
  "Alaskan Standard Time": "America/Anchorage",
  "Hawaiian Standard Time": "Pacific/Honolulu",
  "Atlantic Standard Time": "America/Halifax",
  "Newfoundland Standard Time": "America/St_Johns",
  "Canada Central Standard Time": "America/Regina",
  "Central Standard Time (Mexico)": "America/Mexico_City",
  "Pacific Standard Time (Mexico)": "America/Tijuana",
  "SA Pacific Standard Time": "America/Bogota",
  "E. South America Standard Time": "America/Sao_Paulo",
  "Israel Standard Time": "Asia/Jerusalem",
  "Turkey Standard Time": "Europe/Istanbul",
  "China Standard Time": "Asia/Shanghai",
  "AUS Eastern Standard Time": "Australia/Sydney",
  "GMT Standard Time": "Europe/London",
  "W. Europe Standard Time": "Europe/Berlin",
};

/** Offsets (minutes east of UTC) during the FRC season, if Intl can't help. */
const SEASON_OFFSETS: Record<string, number> = {
  "America/New_York": -240,
  "America/Chicago": -300,
  "America/Denver": -360,
  "America/Phoenix": -420,
  "America/Los_Angeles": -420,
  "America/Anchorage": -480,
  "Pacific/Honolulu": -600,
  "America/Halifax": -180,
  "America/St_Johns": -150,
  "America/Regina": -360,
  "America/Mexico_City": -360,
  "America/Tijuana": -420,
  "America/Bogota": -300,
  "America/Sao_Paulo": -180,
  "Asia/Jerusalem": 180,
  "Europe/Istanbul": 180,
  "Asia/Shanghai": 480,
  "Australia/Sydney": 660,
  "Europe/London": 60,
  "Europe/Berlin": 120,
};

function zoneOffsetMinutes(zone: string, utcMs: number) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(new Date(utcMs));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
    if (Number.isFinite(asUtc)) return Math.round((asUtc - utcMs) / 60_000);
  } catch {
    // Fall through to the table.
  }
  return SEASON_OFFSETS[zone] ?? -300;
}

/** "2026-03-07T09:12:00" at the event → Unix ms. */
export function firstLocalToMs(local: unknown, windowsZone: string | undefined) {
  if (typeof local !== "string" || !local) return undefined;
  const naive = Date.parse(local.replace(/Z$/, "") + "Z");
  if (!Number.isFinite(naive)) return undefined;
  const zone = WINDOWS_TO_IANA[windowsZone ?? ""] ?? "America/New_York";
  return naive - zoneOffsetMinutes(zone, naive) * 60_000;
}

export function firstEventKey(season: number, code: string) {
  return `${season}${code.toLowerCase()}`;
}

export function parseFirstEvents(raw: unknown, season: number): (PitEventSummary & { timezone?: string })[] {
  const data = asObject(raw);
  const events: (PitEventSummary & { timezone?: string })[] = [];

  for (const item of Array.isArray(data?.Events) ? data.Events : []) {
    const event = asObject(item);
    const code = asString(event?.code);
    const name = asString(event?.name);
    const start = asString(event?.dateStart)?.slice(0, 10);
    const end = asString(event?.dateEnd)?.slice(0, 10);

    if (!event || !code || !name || !start || !end) continue;

    const location = [asString(event.city), asString(event.stateprov)].filter(Boolean).join(", ");
    events.push({
      key: firstEventKey(season, code),
      name,
      startDate: start,
      endDate: end,
      location: location || undefined,
      timezone: asString(event.timezone),
    });
  }

  return events.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

function firstLevel(level: unknown, number: number): { compLevel: PitCompLevel; number: number } | null {
  const text = String(level ?? "").toLowerCase();
  if (text.startsWith("qual")) return { compLevel: "qm", number };
  if (text.startsWith("play")) return number > 13 ? { compLevel: "f", number: number - 13 } : { compLevel: "sf", number };
  if (text.startsWith("prac")) return { compLevel: "pr", number };
  return null;
}

/** Joins FIRST's schedule (who plays when) with its results (scores). */
export function parseFirstMatches(
  schedules: unknown[],
  results: unknown[],
  teamNumber: string,
  timezone: string | undefined,
): PitMatch[] {
  const byKey = new Map<string, PitMatch>();

  const ingest = (raw: unknown, listKey: "Schedule" | "Matches") => {
    const data = asObject(raw);
    for (const item of Array.isArray(data?.[listKey]) ? (data[listKey] as unknown[]) : []) {
      const row = asObject(item);
      const matchNumber = asNumber(row?.matchNumber);
      const level = row && matchNumber ? firstLevel(row.tournamentLevel, matchNumber) : null;
      if (!row || !level) continue;

      const id = `${level.compLevel}${level.number}`;
      const teams = Array.isArray(row.teams) ? row.teams.map(asObject).filter((team): team is Loose => team !== null) : [];
      const red = teams.filter((team) => String(team.station).startsWith("Red")).map((team) => String(team.teamNumber));
      const blue = teams.filter((team) => String(team.station).startsWith("Blue")).map((team) => String(team.teamNumber));
      const existing = byKey.get(id);
      const match: PitMatch = existing ?? {
        key: id,
        compLevel: level.compLevel,
        number: level.number,
        label: matchShortLabel(level.compLevel, level.number),
        longLabel: matchLongLabel(level.compLevel, level.number),
        red,
        blue,
        ourAlliance: red.includes(teamNumber) ? "red" : blue.includes(teamNumber) ? "blue" : null,
      };

      if (listKey === "Schedule") {
        match.scheduledTime = firstLocalToMs(row.startTime, timezone) ?? match.scheduledTime;
      } else {
        const redScore = asNumber(row.scoreRedFinal);
        const blueScore = asNumber(row.scoreBlueFinal);
        const actual = firstLocalToMs(row.actualStartTime, timezone);
        if (redScore !== undefined && blueScore !== undefined && (actual || row.postResultTime)) {
          match.redScore = redScore;
          match.blueScore = blueScore;
          match.actualTime = actual;
          match.winner = redScore > blueScore ? "red" : blueScore > redScore ? "blue" : "tie";
        }
        if (!existing && red.length) {
          match.red = red;
          match.blue = blue;
        }
      }

      byKey.set(id, match);
    }
  };

  schedules.forEach((raw) => ingest(raw, "Schedule"));
  results.forEach((raw) => ingest(raw, "Matches"));

  return sortMatches([...byKey.values()]);
}

export function parseFirstRankings(raw: unknown): PitRanking[] {
  const data = asObject(raw);
  const rankings: PitRanking[] = [];

  for (const item of Array.isArray(data?.Rankings) ? data.Rankings : []) {
    const row = asObject(item);
    const rank = asNumber(row?.rank);
    const team = asNumber(row?.teamNumber);
    if (!row || !rank || !team) continue;
    rankings.push({
      rank,
      team: String(team),
      wins: asNumber(row.wins) ?? 0,
      losses: asNumber(row.losses) ?? 0,
      ties: asNumber(row.ties) ?? 0,
      rankingScore: asNumber(row.sortOrder1),
      matchesPlayed: asNumber(row.matchesPlayed),
    });
  }

  return rankings.sort((a, b) => a.rank - b.rank);
}

export function parseFirstTeams(raw: unknown): { team: string; name?: string; location?: string }[] {
  const data = asObject(raw);
  const list = Array.isArray(data?.teams) ? data.teams : Array.isArray(data?.Teams) ? data.Teams : [];
  return list
    .map(asObject)
    .filter((row): row is Loose => row !== null && asNumber(row.teamNumber) !== undefined)
    .map((row) => ({
      team: String(row.teamNumber),
      name: asString(row.nameShort),
      location: [asString(row.city), asString(row.stateProv)].filter(Boolean).join(", ") || undefined,
    }));
}

// ---------------------------------------------------------------------------
// Opponent strength
// ---------------------------------------------------------------------------

/** Statbotics /v3/team_events?event=… → team → total EPA. */
export function parseStatboticsTeamEvents(raw: unknown) {
  const epas = new Map<string, number>();
  for (const item of Array.isArray(raw) ? raw : []) {
    const row = asObject(item);
    const team = row?.team;
    const epa = asObject(row?.epa);
    const total = epa?.total_points;
    const value = asNumber(total) ?? asNumber(asObject(total)?.mean) ?? asNumber(asObject(epa?.breakdown)?.total_points);
    if (team !== undefined && value !== undefined) epas.set(String(team), value);
  }
  return epas;
}

/** TBA /event/{key}/oprs → team → OPR. */
export function parseTbaOprs(raw: unknown) {
  const oprs = new Map<string, number>();
  const data = asObject(asObject(raw)?.oprs);
  for (const [key, value] of Object.entries(data ?? {})) {
    const opr = asNumber(value);
    if (opr !== undefined) oprs.set(key.replace(/^frc/, ""), opr);
  }
  return oprs;
}

export function parseTbaTeams(raw: unknown) {
  return (Array.isArray(raw) ? raw : [])
    .map(asObject)
    .filter((row): row is Loose => row !== null && asNumber(row.team_number) !== undefined)
    .map((row) => ({
      team: String(row.team_number),
      name: asString(row.nickname),
      location: [asString(row.city), asString(row.state_prov)].filter(Boolean).join(", ") || undefined,
    }));
}

export function parseTbaWebcasts(raw: unknown): PitWebcast[] {
  const list = asObject(raw)?.webcasts;
  return (Array.isArray(list) ? list : [])
    .map(asObject)
    .map((row): PitWebcast | null => {
      const type = asString(row?.type);
      const channel = asString(row?.channel);
      return type && channel ? { type, channel, date: asString(row?.date) } : null;
    })
    .filter((row): row is PitWebcast => row !== null);
}

/** Where a stream can be embedded. `parentHost` is required by Twitch. */
export function webcastEmbedUrl(webcast: PitWebcast, parentHost: string) {
  const channel = encodeURIComponent(webcast.channel);
  if (webcast.type === "twitch") {
    return `https://player.twitch.tv/?channel=${channel}&parent=${encodeURIComponent(parentHost)}&muted=true&autoplay=true`;
  }
  if (webcast.type === "youtube") {
    return webcast.channel.startsWith("UC")
      ? `https://www.youtube.com/embed/live_stream?channel=${channel}&autoplay=1&mute=1`
      : `https://www.youtube.com/embed/${channel}?autoplay=1&mute=1`;
  }
  return null;
}

/** Reads a pasted YouTube or Twitch link into a webcast. */
export function parseStreamLink(link: string): PitWebcast | null {
  const text = link.trim();
  if (!text) return null;
  try {
    const url = new URL(text.startsWith("http") ? text : `https://${text}`);
    const host = url.hostname.replace(/^www\.|^m\./, "");
    if (host === "twitch.tv") {
      const channel = url.pathname.split("/").filter(Boolean)[0];
      return channel ? { type: "twitch", channel } : null;
    }
    if (host === "youtu.be") {
      const id = url.pathname.slice(1);
      return id ? { type: "youtube", channel: id } : null;
    }
    if (host === "youtube.com") {
      const id = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:live|embed|shorts)\/([\w-]+)/)?.[1] ?? url.pathname.match(/^\/channel\/(UC[\w-]+)/)?.[1];
      return id ? { type: "youtube", channel: id } : null;
    }
  } catch {
    return null;
  }
  return null;
}

/** Today's webcast if TBA dated them, else the first one. */
export function pickWebcast(webcasts: PitWebcast[], now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10);
  const playable = webcasts.filter((row) => row.type === "twitch" || row.type === "youtube");
  return playable.find((row) => row.date === today) ?? playable.find((row) => !row.date) ?? playable[0] ?? null;
}

function parseBox(raw: unknown): Box | null {
  const row = asObject(raw);
  const position = asObject(row?.position);
  const size = asObject(row?.size);
  const x = asNumber(position?.x);
  const y = asNumber(position?.y);
  const w = asNumber(size?.x);
  const h = asNumber(size?.y);
  if (x === undefined || y === undefined || w === undefined || h === undefined) return null;
  // Nexus positions are box centers.
  return { x: x - w / 2, y: y - h / 2, w, h };
}

export function parseNexusMap(raw: unknown): PitMap | null {
  const data = asObject(raw);
  const size = asObject(data?.size);
  const width = asNumber(size?.x);
  const height = asNumber(size?.y);
  if (!data || !width || !height) return null;

  const entries = (value: unknown) => Object.entries(asObject(value) ?? {});
  const pits: PitMap["pits"] = [];
  for (const [address, value] of entries(data.pits)) {
    const box = parseBox(value);
    if (box) pits.push({ ...box, address, team: asString(asObject(value)?.team) });
  }
  const labelled = (value: unknown) =>
    entries(value)
      .map(([, item]) => {
        const box = parseBox(item);
        const label = asString(asObject(item)?.label);
        return box && label ? { ...box, label } : null;
      })
      .filter((row): row is Box & { label: string } => row !== null);

  return {
    width,
    height,
    pits,
    areas: labelled(data.areas),
    labels: labelled(data.labels),
    walls: entries(data.walls)
      .map(([, item]) => parseBox(item))
      .filter((row): row is Box => row !== null),
  };
}

export function parseNexusPits(raw: unknown) {
  const pits = new Map<string, string>();
  for (const [team, pit] of Object.entries(asObject(raw) ?? {})) {
    if (typeof pit === "string" && pit) pits.set(team, pit);
  }
  return pits;
}

/** Combines every source into one record per team. */
export function buildTeams(input: {
  matches: PitMatch[];
  rankings: PitRanking[];
  names: { team: string; name?: string; location?: string }[];
  epas: Map<string, number>;
  oprs: Map<string, number>;
  pits: Map<string, string>;
}) {
  const teams: Record<string, PitTeamInfo> = {};
  const touch = (team: string) => (teams[team] ??= { team });

  input.matches.forEach((match) => [...match.red, ...match.blue].forEach(touch));
  input.names.forEach((row) => Object.assign(touch(row.team), { name: row.name, location: row.location }));
  input.rankings.forEach((row) =>
    Object.assign(touch(row.team), { rank: row.rank, wins: row.wins, losses: row.losses, ties: row.ties, rankingScore: row.rankingScore }),
  );
  input.oprs.forEach((opr, team) => (touch(team).opr = opr));
  input.pits.forEach((pit, team) => (touch(team).pit = pit));

  const sortedEpa = [...input.epas.entries()].filter(([team]) => teams[team]).sort((a, b) => b[1] - a[1]);
  sortedEpa.forEach(([team, epa], index) => Object.assign(touch(team), { epa, epaRank: index + 1 }));

  return teams;
}

/** Sum of EPAs on each side, when we know all three. */
export function allianceStrength(match: Pick<PitMatch, "red" | "blue">, teams: Record<string, PitTeamInfo>) {
  const sum = (list: string[]) => {
    const values = list.map((team) => teams[team]?.epa);
    return values.length > 0 && values.every((value) => value !== undefined)
      ? values.reduce((total, value) => total + value!, 0)
      : undefined;
  };
  return { red: sum(match.red), blue: sum(match.blue) };
}

type NexusData = {
  nowQueuing: string | null;
  matches: { compLevel: PitCompLevel; number: number; red: string[]; blue: string[]; status?: string; times: Loose }[];
  announcements: PitSnapshot["announcements"];
  partsRequests: PitSnapshot["partsRequests"];
};

export function parseNexusEvent(raw: unknown): NexusData {
  const data = asObject(raw);
  const matches: NexusData["matches"] = [];

  for (const item of Array.isArray(data?.matches) ? data.matches : []) {
    const match = asObject(item);
    const label = asString(match?.label);
    const parsed = label ? parseNexusLabel(label) : null;

    // Replays keep the original's slot; the newest entry wins below.
    if (!match || !parsed) {
      continue;
    }

    matches.push({
      ...parsed,
      red: Array.isArray(match.redTeams) ? match.redTeams.map(String) : [],
      blue: Array.isArray(match.blueTeams) ? match.blueTeams.map(String) : [],
      status: asString(match.status),
      times: asObject(match.times) ?? {},
    });
  }

  const announcements = (Array.isArray(data?.announcements) ? data.announcements : [])
    .map((item, index) => {
      const row = asObject(item);
      const text = asString(row?.announcement) ?? asString(row?.text) ?? asString(row?.message);
      return text ? { id: asString(row?.id) ?? `a${index}`, text, postedAt: asNumber(row?.postedTime) } : null;
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  const partsRequests = (Array.isArray(data?.partsRequests) ? data.partsRequests : [])
    .map((item, index) => {
      const row = asObject(item);
      const parts = asString(row?.parts) ?? asString(row?.text);
      const team = asString(row?.requestedByTeam) ?? asString(row?.team) ?? "";
      return parts ? { id: asString(row?.id) ?? `p${index}`, team, parts, postedAt: asNumber(row?.postedTime) } : null;
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  return { nowQueuing: asString(data?.nowQueuing) ?? null, matches, announcements, partsRequests };
}

/** Lays Nexus queue times over the TBA schedule, and adds practice matches TBA doesn't have. */
export function mergeNexus(matches: PitMatch[], nexus: NexusData, teamNumber: string) {
  const byKey = new Map(matches.map((match) => [`${match.compLevel}${match.number}`, match]));

  for (const row of nexus.matches) {
    const id = `${row.compLevel}${row.number}`;
    const existing = byKey.get(id);
    const times = {
      queueTime: asNumber(row.times.estimatedQueueTime),
      onDeckTime: asNumber(row.times.estimatedOnDeckTime),
      onFieldTime: asNumber(row.times.estimatedOnFieldTime),
      nexusStatus: row.status,
    };

    if (existing) {
      Object.assign(existing, times);
      continue;
    }

    const ourAlliance = row.red.includes(teamNumber) ? "red" : row.blue.includes(teamNumber) ? "blue" : null;

    byKey.set(id, {
      key: id,
      compLevel: row.compLevel,
      number: row.number,
      label: matchShortLabel(row.compLevel, row.number),
      longLabel: matchLongLabel(row.compLevel, row.number),
      red: row.red,
      blue: row.blue,
      ourAlliance,
      ...times,
    });
  }

  return sortMatches([...byKey.values()]);
}

// ---------------------------------------------------------------------------
// Demo event: lets the display run in the off-season or without API keys.
// Matches start every 7 minutes, anchored to the clock so it loops on its own.
// ---------------------------------------------------------------------------

const DEMO_TEAMS = [
  "5199", "9271", "33", "67", "107", "141", "217", "245", "302", "494", "503", "548",
  "862", "910", "1023", "1114", "1189", "1250", "2054", "2056", "2337", "2767", "3538", "4362",
];

export function demoSnapshot(teamNumber: string, now = Date.now()): PitSnapshot {
  const cycleMs = 7 * 60_000;
  const totalMatches = 48;
  const teams = DEMO_TEAMS.includes(teamNumber) ? DEMO_TEAMS : [teamNumber, ...DEMO_TEAMS.slice(1)];
  // The loop restarts every 48 matches; the event "started" at the last loop boundary minus a bit.
  const loopMs = totalMatches * cycleMs;
  const loopStart = Math.floor(now / loopMs) * loopMs - 10 * cycleMs;
  const matches: PitMatch[] = [];

  for (let number = 1; number <= totalMatches; number += 1) {
    const seed = number * 7;
    // Seeded shuffle so every match has a fresh mix; we play every 6th match.
    const order = [...teams];
    let state = number * 2654435761;
    for (let i = order.length - 1; i > 0; i -= 1) {
      state = (state * 1103515245 + 12345) % 2147483648;
      const j = state % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const six = order.filter((team) => team !== teamNumber).slice(0, 6);
    if (number % 6 === 2) six[number % 4 < 2 ? 1 : 4] = teamNumber;
    const red = six.slice(0, 3);
    const blue = six.slice(3, 6);
    const fieldTime = loopStart + number * cycleMs;
    const played = fieldTime + 3 * 60_000 < now;
    const redScore = played ? 60 + ((seed * 13) % 70) : undefined;
    const blueScore = played ? 60 + ((seed * 17) % 70) : undefined;
    const queueTime = fieldTime - 3 * cycleMs;
    let nexusStatus: string | undefined;

    if (!played) {
      if (now >= fieldTime - 60_000) nexusStatus = "On field";
      else if (now >= fieldTime - cycleMs) nexusStatus = "On deck";
      else if (now >= queueTime) nexusStatus = "Now queuing";
      else if (now >= queueTime - cycleMs) nexusStatus = "Queuing soon";
    }

    matches.push({
      key: `demo_qm${number}`,
      compLevel: "qm",
      number,
      label: matchShortLabel("qm", number),
      longLabel: matchLongLabel("qm", number),
      red,
      blue,
      ourAlliance: red.includes(teamNumber) ? "red" : blue.includes(teamNumber) ? "blue" : null,
      // The demo field runs 6 minutes behind its schedule.
      scheduledTime: fieldTime - 6 * 60_000,
      predictedTime: fieldTime,
      queueTime,
      onDeckTime: fieldTime - cycleMs,
      onFieldTime: fieldTime,
      actualTime: played ? fieldTime : undefined,
      nexusStatus,
      redScore,
      blueScore,
      winner: played ? (redScore! > blueScore! ? "red" : redScore! < blueScore! ? "blue" : "tie") : undefined,
    });
  }

  const records = new Map(teams.map((team) => [team, { wins: 0, losses: 0, ties: 0, rp: 0 }]));

  for (const match of matches) {
    if (!match.winner) continue;
    for (const [alliance, list] of [["red", match.red], ["blue", match.blue]] as const) {
      for (const team of list) {
        const record = records.get(team);
        if (!record) continue;
        if (match.winner === "tie") {
          record.ties += 1;
          record.rp += 1;
        } else if (match.winner === alliance) {
          record.wins += 1;
          record.rp += 3;
        } else {
          record.losses += 1;
        }
      }
    }
  }

  const rankings = [...records.entries()]
    .map(([team, record]) => {
      const played = record.wins + record.losses + record.ties;
      return {
        team,
        wins: record.wins,
        losses: record.losses,
        ties: record.ties,
        matchesPlayed: played,
        rankingScore: played ? Math.round((record.rp / played) * 100) / 100 : 0,
      };
    })
    .sort((a, b) => b.rankingScore - a.rankingScore || b.wins - a.wins || Number(a.team) - Number(b.team))
    .map((row, index) => ({ ...row, rank: index + 1 }));

  const queuing = matches.find((match) => match.nexusStatus === "Now queuing");
  const pitRows = "ABCD";
  const demoTeams = buildTeams({
    matches,
    rankings,
    names: teams.map((team, index) => ({ team, name: team === "5199" ? "Robot Dolphins From Outer Space" : `Demo Team ${index + 1}` })),
    epas: new Map(teams.map((team, index) => [team, 18 + ((index * 37) % 31) + (team === teamNumber ? 9.4 : 0)])),
    oprs: new Map(teams.map((team, index) => [team, 12 + ((index * 23) % 29)])),
    pits: new Map(teams.map((team, index) => [team, `${pitRows[index % 4]}${Math.floor(index / 4) + 1}`])),
  });
  const event = {
    key: "demo",
    name: "Demo Regional",
    startDate: new Date(now).toISOString().slice(0, 10),
    endDate: new Date(now).toISOString().slice(0, 10),
    location: "Practice field",
  };

  return {
    teamNumber,
    demo: true,
    fetchedAt: now,
    event,
    events: [event],
    matches,
    rankings,
    rankingScoreName: "Ranking Score",
    ourRanking: rankings.find((row) => row.team === teamNumber) ?? null,
    nowQueuing: queuing ? queuing.longLabel : null,
    announcements: [
      { id: "d1", text: "Lunch break 12:00 to 1:00. Field reset at 12:55.", postedAt: now - 20 * 60_000 },
      { id: "d2", text: "Robot inspection is open by the field until 11:30.", postedAt: now - 55 * 60_000 },
    ],
    partsRequests: [{ id: "d3", team: "2337", parts: "10-32 x 1/2 in. button head bolts", postedAt: now - 8 * 60_000 }],
    epa: demoTeams[teamNumber]?.epa,
    teams: demoTeams,
    webcasts: [{ type: "twitch", channel: "firstinspires" }],
    pitMap: {
      width: 900,
      height: 600,
      pits: teams.map((team, index) => ({
        address: `${pitRows[index % 4]}${Math.floor(index / 4) + 1}`,
        team,
        x: 60 + Math.floor(index / 4) * 120,
        y: 70 + (index % 4) * 105 + (index % 4 >= 2 ? 40 : 0),
        w: 100,
        h: 80,
      })),
      areas: [{ label: "Pit admin", x: 60, y: 525, w: 200, h: 55 }],
      labels: [{ label: "To the field →", x: 640, y: 535, w: 200, h: 40 }],
      walls: [],
    },
    scheduleSource: "demo",
    sources: { first: "skipped", tba: "skipped", nexus: "skipped", statbotics: "skipped" },
    messages: ["Demo event: these matches are made up and loop every few hours."],
  };
}
