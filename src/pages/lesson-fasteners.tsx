import { Play, RotateCcw, Shuffle } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Choice, Goals, Lab, Readouts, Slider, Takeaway } from "@/components/learning/lab-ui";
import { PickOne } from "@/components/learning/lesson-bits";
import { LessonShell, SkillCheckChapter, Sorter } from "@/components/learning/lesson-shell";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Link } from "react-router";

/*
 * Basics lesson matching RDOS-SOP-BUILD-007 (Assembly Standards) and MACH-008 (hand tools).
 * Drawings are simplified side views, roughly to scale.
 */

const SOP_LINK = "/SOP/build-season/BUILD-007";

// ---- Chapter 1: know your bolt ----------------------------------------------

type Size = "8-32" | "10-32" | "1/4-20";
type Head = "button" | "socket";

const SIZES: Record<Size, { label: string; diameterIn: number; tpi: number; said: string }> = {
  "8-32": { label: "#8-32", diameterIn: 0.164, tpi: 32, said: "number 8 size, 32 threads per inch" },
  "10-32": { label: "#10-32", diameterIn: 0.19, tpi: 32, said: "number 10 size, 32 threads per inch" },
  "1/4-20": { label: "1/4-20", diameterIn: 0.25, tpi: 20, said: "1/4 inch diameter, 20 threads per inch" },
};

/** Hex key sizes and the shop's T-handle colors (MACH-008). */
const HEX_KEY: Record<Size, Record<Head, { size: string; color?: { name: string; className: string } }>> = {
  "8-32": { button: { size: "3/32 in." }, socket: { size: "9/64 in." } },
  "10-32": {
    button: { size: "1/8 in.", color: { name: "red", className: "bg-red-500" } },
    socket: { size: "5/32 in.", color: { name: "yellow", className: "bg-yellow-400" } },
  },
  "1/4-20": {
    button: { size: "5/32 in.", color: { name: "yellow", className: "bg-yellow-400" } },
    socket: { size: "3/16 in.", color: { name: "blue", className: "bg-blue-500" } },
  },
};

function BoltDrawing({ size, head }: { size: Size; head: Head }) {
  const scale = 240; // px per inch
  const { diameterIn, tpi } = SIZES[size];
  const d = diameterIn * scale;
  const length = 0.75 * scale;
  const x0 = 60;
  const cy = 62;
  const pitch = scale / tpi;
  const headW = head === "button" ? d * 1.9 : d * 1.5;
  const headH = head === "button" ? d * 0.55 : d * 1.0;
  const teeth: string[] = [];

  for (let x = x0; x < x0 + length - pitch; x += pitch) {
    teeth.push(`${x},${cy - d / 2} ${x + pitch / 2},${cy - d / 2 - 3.5} ${x + pitch},${cy - d / 2}`);
  }

  return (
    <svg viewBox="0 0 330 130" className="w-full max-w-lg" role="img" aria-label={`${SIZES[size].label} ${head} head bolt, side view`}>
      {/* head */}
      {head === "button" ? (
        <path
          d={`M ${x0} ${cy - headW / 2} Q ${x0 - headH * 2.2} ${cy} ${x0} ${cy + headW / 2} Z`}
          className="fill-zinc-300 stroke-foreground dark:fill-zinc-600"
          strokeWidth={1.5}
        />
      ) : (
        <rect x={x0 - headH} y={cy - headW / 2} width={headH} height={headW} rx={2} className="fill-zinc-300 stroke-foreground dark:fill-zinc-600" strokeWidth={1.5} />
      )}
      {/* shank */}
      <rect x={x0} y={cy - d / 2} width={length} height={d} className="fill-zinc-200 stroke-foreground dark:fill-zinc-500" strokeWidth={1.5} />
      {/* threads (top and bottom edges) */}
      {teeth.map((points) => (
        <polyline key={points} points={points} className="fill-none stroke-foreground" strokeWidth={1} />
      ))}
      {teeth.map((points) => (
        <polyline
          key={`b${points}`}
          points={points.split(" ").map((p) => { const [x, y] = p.split(",").map(Number); return `${x},${2 * cy - y}`; }).join(" ")}
          className="fill-none stroke-foreground"
          strokeWidth={1}
        />
      ))}
      {/* 1 inch ruler */}
      <line x1={x0} y1={118} x2={x0 + scale * 0.5} y2={118} className="stroke-muted-foreground" strokeWidth={1.5} />
      <line x1={x0} y1={113} x2={x0} y2={123} className="stroke-muted-foreground" strokeWidth={1.5} />
      <line x1={x0 + scale * 0.5} y1={113} x2={x0 + scale * 0.5} y2={123} className="stroke-muted-foreground" strokeWidth={1.5} />
      <text x={x0 + scale * 0.25} y={109} textAnchor="middle" className="fill-muted-foreground text-[10px]">
        1/2 in.
      </text>
      <text x={x0 + length + 8} y={cy + 4} className="fill-foreground text-[12px] font-semibold">
        {SIZES[size].label}
      </text>
    </svg>
  );
}

function ChapterBolt() {
  const [size, setSizeState] = useState<Size>("10-32");
  const [head, setHeadState] = useState<Head>("button");
  const [found, setFound] = useState<Set<string>>(() => new Set(["10-32-button"]));
  const key = HEX_KEY[size][head];

  function setSize(value: Size) {
    setSizeState(value);
    setFound((current) => new Set(current).add(`${value}-${head}`));
  }

  function setHead(value: Head) {
    setHeadState(value);
    setFound((current) => new Set(current).add(`${size}-${value}`));
  }

  return (
    <>
      <p>
        Almost every bolt on our robot is the same one: a <span className="font-semibold">#10-32</span>. Using one standard size means one
        set of drills, taps, nuts and hex keys, and a pit crew that never hunts for the right tool. The SOP also allows 1/4-20 and #8-32,
        but ask before adding another size.
      </p>
      <p>
        The name tells you two things. "#10" is the diameter, a little under 3/16 in. "32" is threads per inch. Switch sizes below and
        watch the threads get coarser on the 1/4-20.
      </p>

      <Lab title="Bolt explorer" caption="Hex key colors are the shop's T-handle color code from MACH-008.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Choice<Size>
            label="Size"
            value={size}
            options={(Object.keys(SIZES) as Size[]).map((value) => ({ value, label: SIZES[value].label }))}
            onChange={setSize}
          />
          <Choice<Head>
            label="Head"
            value={head}
            options={[
              { value: "button", label: "Button head" },
              { value: "socket", label: "Socket head" },
            ]}
            onChange={setHead}
          />
        </div>
        <div className="flex justify-center rounded-lg bg-muted/40 p-4">
          <BoltDrawing size={size} head={head} />
        </div>
        <Readouts
          items={[
            { label: "Say it as", value: SIZES[size].label, note: SIZES[size].said },
            { label: "Hex key", value: key.size, note: key.color ? `${key.color.name} T-handle` : "no color code" },
            { label: "Head", value: head === "button" ? "Button" : "Socket", note: head === "button" ? "low profile, tight spaces" : "stronger, high loads" },
            { label: "Team standard?", value: size === "10-32" ? "Yes" : "Ask first", tone: size === "10-32" ? "good" : "warn" },
          ]}
        />
        {key.color && (
          <p className="flex items-center gap-2 text-sm">
            <span className={cn("inline-block h-3 w-10 rounded-full", key.color.className)} aria-hidden />
            Grab the {key.color.name} T-handle.
          </p>
        )}
        <Goals goals={[{ label: "Look at all six size and head combinations", met: found.size >= 6 }]} />
      </Lab>

      <PickOne
        prompt="You need to tighten a #10-32 button head bolt. Which T-handle do you grab?"
        options={[
          { label: "Red (1/8 in.)", correct: true, why: "#10 button heads take a 1/8 in. key, the red handle." },
          { label: "Yellow (5/32 in.)", why: "5/32 fits a #10 socket head, not a button head. A key that's loose in the bolt strips it." },
          { label: "Blue (3/16 in.)", why: "3/16 is for 1/4-20 socket heads. It won't fit." },
        ]}
      />
      <Takeaway>If the hex key feels loose in the bolt, stop. A stripped head costs far more time than finding the right size.</Takeaway>
    </>
  );
}

// ---- Chapter 2: never just tight --------------------------------------------

type Method = "tight" | "nyloc" | "threadlocker" | "rivetnut";
type Material = "aluminum" | "polycarbonate";

const METHODS: Record<Method, { label: string }> = {
  tight: { label: "Just tight" },
  nyloc: { label: "Nyloc nut" },
  threadlocker: { label: "Tapped hole + threadlocker" },
  rivetnut: { label: "Rivet nut" },
};

function outcome(method: Method, material: Material, longEnough: boolean) {
  if (method === "threadlocker" && material === "polycarbonate") {
    return { perMatch: 0, crack: true, note: "Threadlocker attacks polycarbonate and cracks it. The SOP bans it on poly." };
  }
  if (method === "tight") return { perMatch: 0.38, crack: false, note: "Vibration backs it out in a couple of matches." };
  if (method === "nyloc" && !longEnough) return { perMatch: 0.22, crack: false, note: "The nylon never grabbed a thread, so the nut is just a regular nut." };
  return { perMatch: 0, crack: false, note: "Retained. It stays put match after match." };
}

function ChapterRetention() {
  const [method, setMethod] = useState<Method>("tight");
  const [material, setMaterial] = useState<Material>("aluminum");
  const [longEnough, setLongEnough] = useState(true);
  const [match, setMatch] = useState(0);
  const [running, setRunning] = useState(false);
  const [survivors, setSurvivors] = useState<Set<Method>>(() => new Set());
  const [sawCrack, setSawCrack] = useState(false);
  const [sawShortNyloc, setSawShortNyloc] = useState(false);
  const timer = useRef<number | null>(null);
  const result = outcome(method, material, longEnough);
  const loose = Math.min(1, result.perMatch * match);
  const fellOff = loose >= 1;
  const cracked = result.crack && match >= 1;

  useEffect(() => () => { if (timer.current) window.clearInterval(timer.current); }, []);

  function reset() {
    if (timer.current) window.clearInterval(timer.current);
    setRunning(false);
    setMatch(0);
  }

  function run() {
    reset();
    setRunning(true);
    let m = 0;
    timer.current = window.setInterval(() => {
      m += 1;
      setMatch(m);
      if (m >= 5) {
        if (timer.current) window.clearInterval(timer.current);
        setRunning(false);
        if (result.perMatch === 0 && !result.crack && material === "aluminum") setSurvivors((s) => new Set(s).add(method));
        if (result.crack) setSawCrack(true);
        if (method === "nyloc" && !longEnough) setSawShortNyloc(true);
      }
    }, 550);
  }

  const shift = loose * 26;
  const shake = running ? "animate-shake" : "";

  return (
    <>
      <p>
        The team rule: every bolt is retained one of three ways, never "just tight." A robot vibrates hard for two and a half minutes
        every match, and that slowly turns a tight nut loose.
      </p>
      <ul className="list-disc space-y-1 pl-6">
        <li><span className="font-semibold">Nyloc nut</span>, with at least one full thread showing past the nylon.</li>
        <li><span className="font-semibold">Tapped hole plus threadlocker</span> (blue, medium strength), never on polycarbonate.</li>
        <li><span className="font-semibold">Rivet nut</span> for blind spots you can't reach from behind.</li>
      </ul>

      <Lab title="Shake test" caption="Each run is 5 simulated matches. The looseness numbers are made up to show the pattern, not measured.">
        <div className="grid gap-4 md:grid-cols-2">
          <Choice<Method>
            label="How is the bolt held?"
            value={method}
            options={(Object.keys(METHODS) as Method[]).map((value) => ({ value, label: METHODS[value].label }))}
            onChange={(value) => { setMethod(value); reset(); }}
          />
          <Choice<Material>
            label="Plate material"
            value={material}
            options={[
              { value: "aluminum", label: "Aluminum" },
              { value: "polycarbonate", label: "Polycarbonate" },
            ]}
            onChange={(value) => { setMaterial(value); reset(); }}
          />
        </div>
        {method === "nyloc" && (
          <Choice<"yes" | "no">
            label="Thread showing past the nylon?"
            value={longEnough ? "yes" : "no"}
            options={[
              { value: "yes", label: "At least one full thread" },
              { value: "no", label: "Bolt too short" },
            ]}
            onChange={(value) => { setLongEnough(value === "yes"); reset(); }}
          />
        )}

        <div className="flex justify-center rounded-lg bg-muted/40 p-4">
          <svg viewBox="0 0 260 140" className={cn("w-full max-w-sm", shake)} role="img" aria-label="Bolt through two plates">
            {/* plates */}
            <rect x={20} y={40} width={220} height={14} className={material === "polycarbonate" ? "fill-sky-200/70 stroke-sky-500" : "fill-zinc-300 stroke-zinc-500 dark:fill-zinc-600"} />
            <rect x={20} y={54} width={220} height={14} className="fill-zinc-300 stroke-zinc-500 dark:fill-zinc-600" />
            {cracked && <polyline points="118,40 124,47 119,51 127,54" className="fill-none stroke-destructive" strokeWidth={2} />}
            {cracked && <polyline points="142,40 136,46 142,50 135,54" className="fill-none stroke-destructive" strokeWidth={2} />}
            {/* bolt */}
            <g style={{ transform: `translate(${fellOff ? 40 : 0}px, ${fellOff ? -14 : 0}px) rotate(${fellOff ? 25 : 0}deg)`, transformOrigin: "130px 60px", transition: "transform .4s" }}>
              <rect x={118} y={22} width={24} height={8} rx={4} className="fill-zinc-400 stroke-foreground" />
              <rect x={124} y={30} width={12} height={method === "nyloc" && !longEnough ? 58 : 66} className="fill-zinc-200 stroke-foreground dark:fill-zinc-500" />
            </g>
            {/* nut or retention */}
            {method !== "threadlocker" && method !== "rivetnut" && !fellOff && (
              <g style={{ transform: `translateY(${shift}px)`, transition: "transform .4s" }}>
                <rect x={114} y={68} width={32} height={12} className="fill-zinc-400 stroke-foreground" />
                {method === "nyloc" && <rect x={117} y={80} width={26} height={5} className="fill-blue-400 stroke-blue-700" />}
              </g>
            )}
            {method === "threadlocker" && <rect x={122} y={54} width={16} height={14} className="fill-blue-500/50" />}
            {method === "rivetnut" && <path d="M 116 68 L 144 68 L 140 78 L 120 78 Z" className="fill-zinc-400 stroke-foreground" />}
            <text x={130} y={132} textAnchor="middle" className="fill-muted-foreground text-[11px]">
              {match === 0 ? "Ready" : fellOff ? `Fell out in match ${Math.ceil(1 / result.perMatch)}` : `Match ${match} of 5`}
            </text>
          </svg>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="cta" onClick={run} disabled={running}>
            <Play />
            Run 5 matches
          </Button>
          <Button type="button" variant="ghost" onClick={reset}>
            <RotateCcw />
            Reset
          </Button>
        </div>
        {match >= 5 && (
          <p className={cn("animate-rise text-sm", fellOff || cracked ? "text-destructive" : "text-success")} aria-live="polite">
            <span className="font-semibold">{fellOff ? "Failed. " : cracked ? "Cracked. " : "Held. "}</span>
            {result.note}
          </p>
        )}
        <Goals
          goals={[
            { label: "Find two retention methods that hold on aluminum", met: survivors.size >= 2 },
            { label: "Find out why a short bolt ruins a nyloc", met: sawShortNyloc },
            { label: "Find out what threadlocker does to polycarbonate", met: sawCrack },
          ]}
        />
      </Lab>
      <p>
        Two more habits from the SOP: start every bolt in a pattern by hand before tightening any of them, then tighten in a star pattern.
        Put the nyloc's nylon side away from the bolt head, and hold the nut with a wrench while you turn the bolt.
      </p>
      <Takeaway>Tight is not retained. Nyloc with a thread showing, threadlocker in a tapped hole, or a rivet nut.</Takeaway>
    </>
  );
}

// ---- Chapter 3: spread the load ----------------------------------------------

function ChapterLoad() {
  const [state, setState] = useState({ tight: 20, crushBlock: false, washer: false, plate: "polycarbonate" as Material, done: false });
  const { tight, crushBlock, washer, plate, done } = state;
  const evaluate = (next: typeof state) => {
    const bowNext = next.crushBlock ? 0 : Math.max(0, (next.tight - 35) / 65) * 16;
    const crackNext = next.plate === "polycarbonate" && !next.washer && next.tight > 60;
    return bowNext <= 9 && !crackNext && next.tight >= 100 && next.plate === "polycarbonate";
  };
  const update = (patch: Partial<typeof state>) =>
    setState((current) => {
      const next = { ...current, ...patch };
      return { ...next, done: next.done || evaluate(next) };
    });
  const setTight = (value: number) => update({ tight: value });
  const setCrushBlock = (value: boolean) => update({ crushBlock: value });
  const setWasher = (value: boolean) => update({ washer: value });
  const setPlate = (value: Material) => update({ plate: value });
  const bow = crushBlock ? 0 : Math.max(0, (tight - 35) / 65) * 16;
  const crushed = bow > 9;
  const cracked = plate === "polycarbonate" && !washer && tight > 60;
  const success = tight >= 100 && !crushed && !cracked;

  return (
    <>
      <p>
        A bolt squeezes hard. Two parts in the SOP keep that squeeze from damaging what it holds:
        <span className="font-semibold"> washers</span> spread the load on polycarbonate, plastic, 3D prints and thin aluminum, and
        <span className="font-semibold"> crush blocks</span> (a spacer inside the tube) stop thin-wall tube from collapsing.
      </p>
      <Lab title="Bolt through a tube" caption="Front view of a bolt through 1 x 1 in. thin-wall tube, with a plate on top.">
        <div className="grid gap-4 md:grid-cols-3">
          <Choice<Material>
            label="Plate on top"
            value={plate}
            options={[
              { value: "polycarbonate", label: "Polycarb" },
              { value: "aluminum", label: "Aluminum" },
            ]}
            onChange={setPlate}
          />
          <Choice<"yes" | "no"> label="Crush block" value={crushBlock ? "yes" : "no"} options={[{ value: "no", label: "None" }, { value: "yes", label: "Installed" }]} onChange={(v) => setCrushBlock(v === "yes")} />
          <Choice<"yes" | "no"> label="Washer under the head" value={washer ? "yes" : "no"} options={[{ value: "no", label: "None" }, { value: "yes", label: "Washer" }]} onChange={(v) => setWasher(v === "yes")} />
        </div>
        <Slider id="tighten" label="Tighten" value={tight} min={0} max={100} step={5} onChange={setTight} format={(v) => `${v}%`} />
        <div className="flex justify-center rounded-lg bg-muted/40 p-4">
          <svg viewBox="0 0 220 190" className="w-full max-w-xs" role="img" aria-label="Cross-section of a bolt through a tube">
            {/* plate */}
            <rect x={40} y={24} width={140} height={12} className={plate === "polycarbonate" ? "fill-sky-200/70 stroke-sky-500" : "fill-zinc-300 stroke-zinc-500 dark:fill-zinc-600"} />
            {cracked && <polyline points="96,24 103,31 98,36" className="fill-none stroke-destructive" strokeWidth={2} />}
            {cracked && <polyline points="124,24 117,30 123,36" className="fill-none stroke-destructive" strokeWidth={2} />}
            {/* washer + head */}
            {washer && <rect x={88} y={18} width={44} height={6} className="fill-zinc-400 stroke-foreground" />}
            <rect x={98} y={washer ? 8 : 14} width={24} height={10} rx={5} className="fill-zinc-400 stroke-foreground" />
            {/* tube with bowing walls */}
            <path
              d={`M 60 36 L 160 36 Q ${110} ${36 + bow} 160 36 L 160 136 L 60 136 L 60 36`}
              className="fill-none"
            />
            <path d={`M 60 36 Q 110 ${36 + bow * 1.6} 160 36`} className="fill-none stroke-zinc-500" strokeWidth={5} />
            <path d={`M 60 136 Q 110 ${136 - bow * 1.6} 160 136`} className="fill-none stroke-zinc-500" strokeWidth={5} />
            <line x1={60} y1={36} x2={60} y2={136} className="stroke-zinc-500" strokeWidth={5} />
            <line x1={160} y1={36} x2={160} y2={136} className="stroke-zinc-500" strokeWidth={5} />
            {crushBlock && <rect x={102} y={39} width={16} height={94} className="fill-amber-300/80 stroke-amber-600" />}
            {/* bolt and nut */}
            <rect x={105} y={18} width={10} height={136} className="fill-zinc-200 stroke-foreground dark:fill-zinc-500" />
            <rect x={96} y={139} width={28} height={10} className="fill-zinc-400 stroke-foreground" />
            <text x={110} y={176} textAnchor="middle" className={cn("text-[12px] font-semibold", crushed || cracked ? "fill-destructive" : "fill-muted-foreground")}>
              {crushed ? "Tube crushed: the joint is loose" : cracked ? "Polycarbonate cracked" : success ? "Tight and undamaged" : `${tight}% tight`}
            </text>
          </svg>
        </div>
        <Goals goals={[{ label: "Tighten to 100% on a polycarbonate plate with nothing crushed or cracked", met: done }]} />
      </Lab>
      <Takeaway>Bolt through tube: crush block. Bolt through polycarbonate, plastic, prints or thin aluminum: washer.</Takeaway>
    </>
  );
}

// ---- Chapter 4: rivets ----------------------------------------------------------

const RIVETS = [
  { id: "-2", min: 0.02, max: 0.125 },
  { id: "-4", min: 0.126, max: 0.25 },
  { id: "-6", min: 0.251, max: 0.375 },
  { id: "-8", min: 0.376, max: 0.5 },
];

const STACKS = [
  { parts: "1/16 in. plate + 1/16 in. tube wall", inches: 0.125 },
  { parts: "1/8 in. plate + 1/16 in. tube wall", inches: 0.1875 },
  { parts: "1/8 in. plate + 1/8 in. plate", inches: 0.25 },
  { parts: "3/16 in. plate + 1/8 in. plate", inches: 0.3125 },
  { parts: "1/4 in. plate + 1/8 in. plate", inches: 0.375 },
  { parts: "1/4 in. plate + 3/16 in. plate", inches: 0.4375 },
];

function ChapterRivets() {
  const [stackIndex, setStackIndex] = useState(1);
  const [pick, setPick] = useState<string | null>(null);
  const [solved, setSolved] = useState<Set<number>>(() => new Set());
  const stack = STACKS[stackIndex];
  const rivet = RIVETS.find((r) => r.id === pick);
  const verdict = !rivet ? null : stack.inches > rivet.max ? "short" : stack.inches < rivet.min ? "long" : "right";
  const scale = 220;
  const stackH = stack.inches * scale;
  const tail = rivet ? (rivet.max - stack.inches) * scale + 14 : 0;

  function choose(id: string) {
    setPick(id);
    const r = RIVETS.find((x) => x.id === id)!;
    if (stack.inches >= r.min && stack.inches <= r.max) setSolved((s) => new Set(s).add(stackIndex));
  }

  function next() {
    let n = stackIndex;
    while (n === stackIndex) n = Math.floor(Math.random() * STACKS.length);
    setStackIndex(n);
    setPick(null);
  }

  return (
    <>
      <p>
        Our common rivet is a 3/16 in. blind rivet, about the size of a #10 hole. Rivets come in <span className="font-semibold">grip
        ranges</span>: the total thickness they're made to hold. Pick one whose range covers the stack you're joining. Too short and the
        tail can't form a bulb. Too long and the bulb forms away from the plate, so the joint rattles.
      </p>
      <Lab title="Pick the rivet" caption="Grip ranges shown are typical for 3/16 in. blind rivets. Check the box label for the ones we stock.">
        <p className="text-sm">
          Stack: <span className="font-semibold">{stack.parts}</span> = <span className="tabular-nums">{stack.inches.toFixed(3)} in.</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {RIVETS.map((r) => (
            <Button key={r.id} type="button" size="sm" variant={pick === r.id ? "default" : "outline"} onClick={() => choose(r.id)}>
              {r.id} grip · {r.min.toFixed(3)}–{r.max.toFixed(3)} in.
            </Button>
          ))}
        </div>
        <div className="flex justify-center rounded-lg bg-muted/40 p-4">
          <svg viewBox="0 0 240 200" className="w-full max-w-xs" role="img" aria-label="Rivet through a stack of plates">
            <rect x={30} y={40} width={180} height={stackH} className="fill-zinc-300 stroke-zinc-500 dark:fill-zinc-600" />
            <line x1={30} y1={40 + stackH / 2} x2={210} y2={40 + stackH / 2} className="stroke-zinc-500" />
            {/* rivet head */}
            <rect x={104} y={32} width={32} height={8} rx={4} className="fill-zinc-400 stroke-foreground" />
            {rivet && (
              <>
                <rect x={113} y={40} width={14} height={stackH + Math.max(0, tail)} className="fill-zinc-200 stroke-foreground dark:fill-zinc-500" />
                {verdict === "right" && <ellipse cx={120} cy={40 + stackH + 6} rx={13} ry={7} className="fill-zinc-400 stroke-foreground" />}
                {verdict === "long" && <ellipse cx={120} cy={40 + stackH + tail - 4} rx={12} ry={6} className="fill-zinc-400 stroke-foreground" />}
              </>
            )}
            <text x={120} y={190} textAnchor="middle" className={cn("text-[12px] font-semibold", verdict === "right" ? "fill-success" : verdict ? "fill-destructive" : "fill-muted-foreground")}>
              {verdict === "right" ? "Bulb sits tight against the plate" : verdict === "short" ? "Too short: no room to form a bulb" : verdict === "long" ? "Too long: the joint will rattle" : "Pick a rivet"}
            </text>
          </svg>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" onClick={next}>
            <Shuffle />
            New stack
          </Button>
          <span className="text-sm text-muted-foreground tabular-nums">{solved.size} of 3 stacks matched</span>
        </div>
        <Goals goals={[{ label: "Match the right rivet to 3 different stacks", met: solved.size >= 3 }]} />
      </Lab>
      <p>
        The hole must be clean and deburred, and the rivet set square to the surface. To remove one, drill out the head with a bit the size
        of the rivet body, then punch out the rest.
      </p>
      <Takeaway>Add up the thickness first, then pick the rivet whose grip range covers it.</Takeaway>
    </>
  );
}

// ---- Chapter 5: bearings and shafts --------------------------------------------

function ChapterBearings() {
  const [hit, setHit] = useState<"outer" | "inner" | "balls" | null>(null);
  const messages = {
    outer: { ok: true, text: "Right. Press on the outer race, the part going into the hole, with the press tool for that size." },
    inner: { ok: false, text: "Pushing the inner race sends the force through the balls and dents the races. The bearing will feel gritty and fail." },
    balls: { ok: false, text: "Never push on the balls or seals. Push the race that's going into the hole." },
  } as const;

  return (
    <>
      <p>
        Bearings press into plates with the arbor press. The force has to go through the part that's actually moving into the hole: the
        <span className="font-semibold"> outer race</span>. Click where the press tool should push.
      </p>
      <Lab title="Where do you push?">
        <div className="flex justify-center rounded-lg bg-muted/40 p-4">
          <svg viewBox="0 0 200 200" className="w-full max-w-[16rem]" role="img" aria-label="Bearing, front view">
            <circle cx={100} cy={100} r={80} className={cn("cursor-pointer fill-zinc-300 stroke-foreground transition-colors hover:fill-zinc-400 dark:fill-zinc-600", hit === "outer" && "fill-emerald-300 dark:fill-emerald-700")} strokeWidth={2} onClick={() => setHit("outer")} />
            <circle cx={100} cy={100} r={60} className={cn("cursor-pointer fill-zinc-100 stroke-foreground dark:fill-zinc-800", hit === "balls" && "fill-rose-200 dark:fill-rose-900")} strokeWidth={1.5} onClick={() => setHit("balls")} />
            {Array.from({ length: 10 }, (_, i) => {
              const a = (i / 10) * Math.PI * 2;
              return <circle key={i} cx={100 + Math.cos(a) * 50} cy={100 + Math.sin(a) * 50} r={8} className="pointer-events-none fill-zinc-400 stroke-foreground" />;
            })}
            <circle cx={100} cy={100} r={40} className={cn("cursor-pointer fill-zinc-300 stroke-foreground transition-colors hover:fill-zinc-400 dark:fill-zinc-600", hit === "inner" && "fill-rose-300 dark:fill-rose-800")} strokeWidth={2} onClick={() => setHit("inner")} />
            <polygon points="100,78 119,89 119,111 100,122 81,111 81,89" className="pointer-events-none fill-background stroke-foreground" />
          </svg>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => setHit("outer")}>Outer race</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setHit("balls")}>Balls and seal</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setHit("inner")}>Inner race</Button>
        </div>
        {hit && (
          <p key={hit} className={cn("text-sm", messages[hit].ok ? "animate-rise text-success" : "animate-shake text-destructive")} aria-live="polite">
            {messages[hit].text}
          </p>
        )}
      </Lab>

      <p>Every shaft is retained too. Sort these setups.</p>
      <Lab title="Is the shaft retained?">
        <Sorter<"yes" | "no">
          buckets={[
            { value: "yes", label: "Retained" },
            { value: "no", label: "Not retained" },
          ]}
          items={[
            { text: "Shaft collars on both sides of the bearings", answer: "yes", why: "Collars stop the shaft walking either way." },
            { text: "A bolt and washer in the tapped end of the shaft", answer: "yes", why: "One of the SOP's three retention options." },
            { text: "A retaining clip in a groove on the shaft", answer: "yes", why: "Clips are an approved way to retain a shaft." },
            { text: "Nothing: the shaft is a tight fit in the bearings", answer: "no", why: "Vibration walks shafts out of bearings. Tight is not retained, same as bolts." },
            { text: "A long stub left past the bearing in case we need it", answer: "no", why: "Cut the shaft to length. Stubs catch wires and still need retention." },
          ]}
        />
      </Lab>
      <Takeaway>Press bearings on the outer race. Retain every shaft with collars, a bolt and washer, or a clip.</Takeaway>
    </>
  );
}

function ChapterCheck() {
  return (
    <SkillCheckChapter
      seedKey="mech-assembly-standards"
      intro={
        <p>
          You've seen every rule in{" "}
          <Link to={SOP_LINK} className="text-primary hover:underline">
            BUILD-007
          </Link>{" "}
          that this lesson covers. The real check is in the shop: assemble a bearing block, a tube joint with a crush block, a riveted
          gusset and a retained shaft, then ask a mentor to find a problem.
        </p>
      }
    />
  );
}

export function FastenersLessonPage() {
  return (
    <LessonShell
      title="Nuts, bolts and retention"
      chapters={[
        { id: "bolt", title: "Know your bolt", minutes: 5, render: () => <ChapterBolt /> },
        { id: "retain", title: "Never just tight", minutes: 6, render: () => <ChapterRetention /> },
        { id: "load", title: "Washers and crush blocks", minutes: 4, render: () => <ChapterLoad /> },
        { id: "rivets", title: "Pick the right rivet", minutes: 5, render: () => <ChapterRivets /> },
        { id: "bearings", title: "Bearings and shafts", minutes: 5, render: () => <ChapterBearings /> },
        { id: "check", title: "Show a mentor", minutes: 2, render: () => <ChapterCheck /> },
      ]}
    />
  );
}
