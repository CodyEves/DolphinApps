// Draws the #shop-today picture: who's coming tonight, grouped by subsystem,
// with roughly when each person gets there. Pure function, SVG out; the action
// in convex/shopTodayImage.ts turns it into a PNG for Slack.
//
// Fonts: Figtree (body) and Poppins (headings), the same as the website.

import { formatMinutes, formatShort } from "./shopPlanTimes";

export type ShopTodayGroup = {
  team: string | null;
  title: string;
  kind: "subsystem" | "none" | "mentors";
  people: { name: string; arrivalMinutes: number }[];
};

export type ShopTodayData = {
  dayKey: string;
  dayLabel: string;
  weekday: string;
  startMinutes: number;
  showTeams: boolean;
  groups: ShopTodayGroup[];
};

const WIDTH = 1080;
const PAD = 48;
const GAP = 24;

const NAVY = "#1c244b";
const MUTED = "#5b6787";
const BG = "#f4f7fc";
const CARD = "#ffffff";
const BORDER = "#dbe2ee";
const TEAM_COLORS: Record<string, string> = { "5199": "#16478e", "9271": "#1f7fb0" };
const MENTOR_COLOR = NAVY;
const NONE_COLOR = "#7b86a3";

const CARD_HEADER = 72;
const ROW = 54;
const CARD_BOTTOM = 18;
const CHIP_W = 100;

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Rough text width for Figtree/Poppins; good enough to keep names inside their card. */
function fit(text: string, fontSize: number, maxWidth: number, widthPerEm = 0.54) {
  const maxChars = Math.max(4, Math.floor(maxWidth / (fontSize * widthPerEm)));
  return text.length > maxChars ? `${text.slice(0, maxChars - 1).trimEnd()}…` : text;
}

function accentFor(group: ShopTodayGroup) {
  if (group.kind === "mentors") return MENTOR_COLOR;
  if (group.kind === "none") return NONE_COLOR;
  return TEAM_COLORS[group.team ?? ""] ?? TEAM_COLORS["5199"];
}

function cardHeight(group: ShopTodayGroup) {
  return CARD_HEADER + group.people.length * ROW + CARD_BOTTOM;
}

function card(group: ShopTodayGroup, x: number, y: number, width: number, data: ShopTodayData) {
  const accent = accentFor(group);
  const height = cardHeight(group);
  // Accent strip down the left edge: an accent card with a white card laid over it, then the border.
  const parts: string[] = [
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="18" fill="${accent}"/>`,
    `<rect x="${x + 8}" y="${y}" width="${width - 8}" height="${height}" rx="14" fill="${CARD}"/>`,
    `<rect x="${x + 8}" y="${y}" width="24" height="${height}" fill="${CARD}"/>`,
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="18" fill="none" stroke="${BORDER}" stroke-width="2"/>`,
  ];
  const countText = `${group.people.length}`;
  const teamTag = data.showTeams && group.team ? group.team : "";
  const tagWidth = teamTag ? 76 : 0;
  const titleMax = width - 40 - 60 - (teamTag ? tagWidth + 12 : 0);
  const title = fit(group.title, 30, titleMax, 0.6);

  parts.push(
    `<text x="${x + 32}" y="${y + 47}" font-family="Poppins" font-weight="700" font-size="30" fill="${NAVY}">${escapeXml(title)}</text>`,
    `<text x="${x + width - 26}" y="${y + 47}" text-anchor="end" font-family="Figtree" font-weight="600" font-size="26" fill="${MUTED}">${countText}</text>`,
    `<line x1="${x + 24}" y1="${y + CARD_HEADER - 6}" x2="${x + width - 20}" y2="${y + CARD_HEADER - 6}" stroke="${BORDER}" stroke-width="2"/>`,
  );

  if (teamTag) {
    const tagX = x + width - 26 - 40 - tagWidth;
    parts.push(
      `<rect x="${tagX}" y="${y + 22}" width="${tagWidth}" height="34" rx="17" fill="${accent}" fill-opacity="0.12"/>`,
      `<text x="${tagX + tagWidth / 2}" y="${y + 46}" text-anchor="middle" font-family="Figtree" font-weight="600" font-size="20" fill="${accent}">${teamTag}</text>`,
    );
  }

  group.people.forEach((person, index) => {
    const rowY = y + CARD_HEADER + index * ROW;
    const atOpening = person.arrivalMinutes <= data.startMinutes;
    const chipX = x + 28;
    const chipY = rowY + 8;

    parts.push(
      atOpening
        ? `<rect x="${chipX}" y="${chipY}" width="${CHIP_W}" height="38" rx="10" fill="${accent}"/>`
        : `<rect x="${chipX}" y="${chipY}" width="${CHIP_W}" height="38" rx="10" fill="${accent}" fill-opacity="0.1" stroke="${accent}" stroke-opacity="0.35" stroke-width="2"/>`,
      `<text x="${chipX + CHIP_W / 2}" y="${chipY + 27}" text-anchor="middle" font-family="Figtree" font-weight="600" font-size="23" fill="${atOpening ? "#ffffff" : accent}">${formatShort(person.arrivalMinutes)}</text>`,
      `<text x="${chipX + CHIP_W + 18}" y="${chipY + 28}" font-family="Figtree" font-size="28" fill="${NAVY}">${escapeXml(
        fit(person.name, 28, width - (CHIP_W + 18) - 28 - 24),
      )}</text>`,
    );
  });

  return parts.join("");
}

/** Arrival summary chips under the title: "3:00 opening · 9", "4:30 · 3", ... */
function arrivalSummary(data: ShopTodayData) {
  const counts = new Map<number, number>();

  for (const group of data.groups) {
    for (const person of group.people) {
      const key = Math.max(person.arrivalMinutes, data.startMinutes);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  return [...counts.entries()].sort((a, b) => a[0] - b[0]);
}

export function headcount(data: ShopTodayData) {
  return data.groups.reduce((sum, group) => sum + group.people.length, 0);
}

export function shopTodayAltText(data: ShopTodayData) {
  const total = headcount(data);
  const groups = data.groups
    .map((group) => `${data.showTeams && group.team ? `${group.team} ` : ""}${group.title}: ${group.people
      .map((person) => `${person.name} ${formatShort(person.arrivalMinutes)}`)
      .join(", ")}`)
    .join(". ");

  return `Shop ${data.dayLabel}: ${total} coming, opens ${formatMinutes(data.startMinutes)}. ${groups}`.slice(0, 1990);
}

export function shopTodaySvg(data: ShopTodayData) {
  const total = headcount(data);
  const columns = data.groups.length > 1 ? 2 : 1;
  const colWidth = (WIDTH - PAD * 2 - GAP * (columns - 1)) / columns;
  const top = 250;
  const heights = new Array<number>(columns).fill(top);
  const cards: string[] = [];

  for (const group of data.groups) {
    const column = heights.indexOf(Math.min(...heights));
    const x = PAD + column * (colWidth + GAP);
    cards.push(card(group, x, heights[column], colWidth, data));
    heights[column] += cardHeight(group) + GAP;
  }

  const height = Math.max(...heights) - GAP + PAD + 40;
  const date = data.dayLabel.split(" ")[1] ?? "";

  // Header: day on the left, headcount on the right, arrival chips underneath.
  const header: string[] = [
    `<text x="${PAD}" y="${PAD + 26}" font-family="Figtree" font-weight="600" font-size="24" letter-spacing="3" fill="#1f7fb0">SHOP TODAY</text>`,
    `<text x="${PAD}" y="${PAD + 92}" font-family="Poppins" font-weight="700" font-size="58" fill="${NAVY}">${escapeXml(data.weekday)} <tspan fill="${MUTED}" font-weight="700">${escapeXml(date)}</tspan></text>`,
    `<text x="${WIDTH - PAD}" y="${PAD + 26}" text-anchor="end" font-family="Figtree" font-weight="600" font-size="24" letter-spacing="3" fill="${MUTED}">OPENS ${formatMinutes(data.startMinutes)}</text>`,
    `<text x="${WIDTH - PAD}" y="${PAD + 92}" text-anchor="end" font-family="Poppins" font-weight="700" font-size="64" fill="${NAVY}">${total}<tspan dx="10" font-family="Figtree" font-weight="600" font-size="30" fill="${MUTED}">coming</tspan></text>`,
  ];
  let chipX = PAD;
  const chipY = PAD + 122;

  for (const [minutes, count] of arrivalSummary(data)) {
    const isOpening = minutes <= data.startMinutes;
    const label = `${formatShort(minutes)}${isOpening ? " open" : ""}`;
    const labelWidth = Math.round(label.length * 24 * 0.54);
    const countWidth = Math.round(String(count).length * 24 * 0.6);
    const width = 20 + labelWidth + 14 + countWidth + 20;

    if (chipX + width > WIDTH - PAD) break;

    header.push(
      `<rect x="${chipX}" y="${chipY}" width="${width}" height="46" rx="23" fill="#ffffff" stroke="${BORDER}" stroke-width="2"/>`,
      `<text x="${chipX + 20}" y="${chipY + 31}" font-family="Figtree" font-weight="600" font-size="24" fill="${NAVY}">${label}</text>`,
      `<text x="${chipX + width - 20}" y="${chipY + 31}" text-anchor="end" font-family="Figtree" font-weight="600" font-size="24" fill="#1f7fb0">${count}</text>`,
    );
    chipX += width + 12;
  }

  const footer = `<text x="${PAD}" y="${height - 34}" font-family="Figtree" font-size="22" fill="${MUTED}">From shop plans in DolphinApps. Change yours with Plan my days.</text>`;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}">`,
    `<rect width="${WIDTH}" height="${height}" fill="${BG}"/>`,
    ...header,
    ...cards,
    footer,
    `</svg>`,
  ].join("");
}
