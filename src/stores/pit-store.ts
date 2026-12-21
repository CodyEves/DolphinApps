import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** Pit tools that can be shown or hidden beside the match display. */
export type PitToolId = "batteries" | "timer" | "notes" | "messages" | "rankings" | "schedule";

export type PitChecklistItem = { id: string; text: string };
export type PitNote = { id: string; text: string; done: boolean };

export const DEFAULT_CHECKLIST: PitChecklistItem[] = [
  { id: "battery", text: "Fresh battery in, strapped down, leads tight" },
  { id: "bumpers", text: "Bumpers on and the right color" },
  { id: "breaker", text: "Main breaker reset and on" },
  { id: "radio", text: "Radio powered, Ethernet clicked in" },
  { id: "lights", text: "No red or orange lights on the CAN devices" },
  { id: "fasteners", text: "Walk-around: nothing loose, no rubbing wires" },
  { id: "start", text: "Mechanisms in starting position" },
  { id: "auto", text: "Auto picked and confirmed with the drive coach" },
  { id: "laptop", text: "Driver station laptop charged, controllers packed" },
  { id: "cart", text: "Cart has spare battery, tools, and zip ties" },
];

export const PIT_TOOL_LABELS: Record<PitToolId, string> = {
  batteries: "Batteries",
  timer: "Match timer",
  notes: "Pit to-do",
  messages: "Field messages",
  rankings: "Rankings",
  schedule: "Full schedule",
};

/** Off, always on, or only around our matches (like PitRadar's video modes). */
export type PitStreamMode = "off" | "always" | "ours";

type PitState = {
  streamMode: PitStreamMode;
  /** A pasted YouTube or Twitch link that overrides the event's webcast. */
  streamLink: string;
  teamNumber: string;
  /** Blank means "pick the event happening now". */
  eventKey: string;
  demo: boolean;
  tools: Record<PitToolId, boolean>;
  checklist: PitChecklistItem[];
  /** Checked item ids, per match key. */
  checks: Record<string, string[]>;
  notes: PitNote[];
  setSettings: (settings: Partial<Pick<PitState, "teamNumber" | "eventKey" | "demo" | "streamMode" | "streamLink">>) => void;
  toggleTool: (tool: PitToolId, visible?: boolean) => void;
  toggleCheck: (matchKey: string, itemId: string, checked?: boolean) => void;
  clearChecks: (matchKey: string) => void;
  addChecklistItem: (text: string) => void;
  removeChecklistItem: (id: string) => void;
  moveChecklistItem: (id: string, direction: -1 | 1) => void;
  resetChecklist: () => void;
  addNote: (text: string) => void;
  toggleNote: (id: string) => void;
  clearDoneNotes: () => void;
};

const newId = () => Math.random().toString(36).slice(2, 10);

export const usePitStore = create<PitState>()(
  persist(
    (set) => ({
      teamNumber: "5199",
      eventKey: "",
      demo: false,
      streamMode: "always",
      streamLink: "",
      tools: { batteries: true, timer: false, notes: false, messages: true, rankings: false, schedule: false },
      checklist: DEFAULT_CHECKLIST,
      checks: {},
      notes: [],
      setSettings: (settings) => set(settings),
      toggleTool: (tool, visible) =>
        set((state) => ({ tools: { ...state.tools, [tool]: visible ?? !state.tools[tool] } })),
      toggleCheck: (matchKey, itemId, checked) =>
        set((state) => {
          const current = new Set(state.checks[matchKey] ?? []);
          const next = checked ?? !current.has(itemId);

          if (next) current.add(itemId);
          else current.delete(itemId);

          // Keep the last 40 matches so storage doesn't grow all season.
          const entries = Object.entries({ ...state.checks, [matchKey]: [...current] }).slice(-40);
          return { checks: Object.fromEntries(entries) };
        }),
      clearChecks: (matchKey) =>
        set((state) => {
          const checks = { ...state.checks };
          delete checks[matchKey];
          return { checks };
        }),
      addChecklistItem: (text) =>
        set((state) => ({ checklist: [...state.checklist, { id: newId(), text: text.trim() }] })),
      removeChecklistItem: (id) => set((state) => ({ checklist: state.checklist.filter((item) => item.id !== id) })),
      moveChecklistItem: (id, direction) =>
        set((state) => {
          const list = [...state.checklist];
          const index = list.findIndex((item) => item.id === id);
          const target = index + direction;

          if (index < 0 || target < 0 || target >= list.length) return {};

          [list[index], list[target]] = [list[target], list[index]];
          return { checklist: list };
        }),
      resetChecklist: () => set({ checklist: DEFAULT_CHECKLIST }),
      addNote: (text) => set((state) => ({ notes: [...state.notes, { id: newId(), text: text.trim(), done: false }] })),
      toggleNote: (id) =>
        set((state) => ({ notes: state.notes.map((note) => (note.id === id ? { ...note, done: !note.done } : note)) })),
      clearDoneNotes: () => set((state) => ({ notes: state.notes.filter((note) => !note.done) })),
    }),
    {
      name: "dolphin.pit",
      storage: createJSONStorage(() => localStorage),
      version: 1,
    },
  ),
);
