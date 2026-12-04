import { useState } from "react";
import { Link } from "react-router";

import { Choice, Goals, Lab, LineChart, Readouts, Slider, Takeaway } from "@/components/learning/lab-ui";
import { OrderSteps } from "@/components/learning/lesson-bits";
import { LessonShell, SkillCheckChapter } from "@/components/learning/lesson-shell";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/*
 * Basics lesson matching RDOS-SOP-ELEC-003 (wiring standards, crimping, CAN, network)
 * and ELEC-001 (batteries). Wire resistance uses standard copper values per foot.
 */

const SOP_WIRING = "/SOP/electrical-software/ELEC-003";

// ---- Chapter 1: follow the power ---------------------------------------------

type PartId = "battery" | "main" | "pdh" | "branch" | "controller" | "motor" | "systemcore" | "radio";

const PARTS: Record<PartId, { name: string; what: string; rule: string }> = {
  battery: {
    name: "Battery",
    what: "A 12 V sealed lead-acid battery. It can deliver hundreds of amps, which is why it's dangerous to short.",
    rule: "ELEC-001: test it before it goes on the robot. Internal resistance under 0.02 Ω. Charge only on the cart.",
  },
  main: {
    name: "Main breaker (120 A)",
    what: "The robot's on/off switch and its biggest fuse. Everything flows through it.",
    rule: "ELEC-003: battery to main breaker to power distribution uses 6 AWG wire.",
  },
  pdh: {
    name: "Power distribution (PDH)",
    what: "Splits one big supply into channels, each with its own breaker, and reports each channel's current over CAN.",
    rule: "A red channel light means that channel lost power: check its breaker (see the Read the Lights lesson).",
  },
  branch: {
    name: "Branch breaker (40 A)",
    what: "Protects one channel and the wire behind it. It trips before the wire overheats, if the wire is thick enough.",
    rule: "ELEC-003: a 31–40 A breaker needs at least 12 AWG wire.",
  },
  controller: {
    name: "Motor controller",
    what: "Takes power from the PDH and commands over CAN, and decides how much power the motor gets. On a Kraken it's built in.",
    rule: "Every CAN device has a unique ID recorded in the CAN table (ELEC-002).",
  },
  motor: {
    name: "Motor",
    what: "Turns electrical power into motion. Under heavy load it pulls the most current on the robot.",
    rule: "2027 robots can have at most 18 motors.",
  },
  systemcore: {
    name: "Systemcore",
    what: "The 2027 robot controller. It runs the code and sends commands over its CAN buses.",
    rule: "Powered from the power distribution's low-current channel. Uses Molex-SL power and CAN cables.",
  },
  radio: {
    name: "Radio",
    what: "Connects the robot to the Driver Station over Wi-Fi, and to Systemcore over Ethernet.",
    rule: "ELEC-003: program it for the right team number before every event, and mount it high, away from motors and metal.",
  },
};

function PathDiagram({ selected, onSelect }: { selected: PartId; onSelect: (id: PartId) => void }) {
  const boxes: { id: PartId; x: number; y: number; w: number; label: string }[] = [
    { id: "battery", x: 10, y: 40, w: 70, label: "Battery" },
    { id: "main", x: 100, y: 40, w: 70, label: "Main 120 A" },
    { id: "pdh", x: 190, y: 40, w: 80, label: "PDH" },
    { id: "branch", x: 284, y: 40, w: 82, label: "40 A breaker" },
    { id: "controller", x: 380, y: 40, w: 80, label: "Controller" },
    { id: "motor", x: 480, y: 40, w: 60, label: "Motor" },
    { id: "systemcore", x: 190, y: 140, w: 80, label: "Systemcore" },
    { id: "radio", x: 60, y: 140, w: 70, label: "Radio" },
  ];
  const mid = (id: PartId) => boxes.find((b) => b.id === id)!;

  return (
    <svg viewBox="0 0 550 200" className="w-full" role="img" aria-label="Robot power and signal path">
      {/* power wires */}
      {(["battery", "main", "pdh", "branch", "controller"] as PartId[]).map((id, i, arr) => {
        if (i === arr.length - 1) return null;
        const a = mid(id);
        const b = mid(arr[i + 1]);
        return (
          <g key={id}>
            <line x1={a.x + a.w} y1={52} x2={b.x} y2={52} className="stroke-red-500" strokeWidth={4} />
            <line x1={a.x + a.w} y1={68} x2={b.x} y2={68} className="stroke-zinc-800 dark:stroke-zinc-300" strokeWidth={4} />
          </g>
        );
      })}
      <line x1={460} y1={60} x2={480} y2={60} className="stroke-foreground" strokeWidth={3} />
      {/* PDH to Systemcore power */}
      <line x1={225} y1={80} x2={225} y2={140} className="stroke-red-500" strokeWidth={2.5} />
      <line x1={235} y1={80} x2={235} y2={140} className="stroke-zinc-800 dark:stroke-zinc-300" strokeWidth={2.5} />
      {/* CAN: Systemcore to PDH and controller */}
      <path d="M 270 160 L 420 160 L 420 80" className="fill-none stroke-yellow-400" strokeWidth={2.5} />
      <path d="M 270 166 L 426 166 L 426 80" className="fill-none stroke-green-500" strokeWidth={2.5} />
      {/* Ethernet */}
      <line x1={130} y1={160} x2={190} y2={160} className="stroke-sky-500" strokeWidth={2.5} strokeDasharray="5 3" />
      {boxes.map((box) => (
        <g key={box.id} onClick={() => onSelect(box.id)} className="cursor-pointer">
          <rect
            x={box.x}
            y={box.y}
            width={box.w}
            height={40}
            rx={6}
            className={cn(
              "stroke-foreground transition-colors",
              selected === box.id ? "fill-amber-200 dark:fill-amber-700" : "fill-card hover:fill-accent",
            )}
            strokeWidth={selected === box.id ? 2.5 : 1.5}
          />
          <text x={box.x + box.w / 2} y={box.y + 24} textAnchor="middle" className="pointer-events-none fill-foreground text-[11px] font-semibold">
            {box.label}
          </text>
        </g>
      ))}
      <text x={300} y={190} className="fill-muted-foreground text-[10px]">yellow / green = CAN</text>
      <text x={60} y={195} className="fill-muted-foreground text-[10px]">dashed = Ethernet</text>
    </svg>
  );
}

function ChapterPath() {
  const [selected, setSelected] = useState<PartId>("battery");
  const [seen, setSeen] = useState<Set<PartId>>(() => new Set(["battery"]));

  function select(id: PartId) {
    setSelected(id);
    setSeen((current) => new Set(current).add(id));
  }

  return (
    <>
      <p>
        Every motor on the robot gets its power the same way: from the battery, through the main breaker, into the power distribution,
        through one channel's breaker, into a motor controller, and finally to the motor. Separately, the robot controller tells each
        motor controller what to do over CAN. Click each part to see what it does and the rule that goes with it.
      </p>
      <Lab title="Follow the power" caption="Red and black are power. Our standard: red positive, black negative, never reversed (ELEC-003).">
        <div className="overflow-x-auto rounded-lg bg-muted/40 p-3">
          <div className="min-w-[480px]">
            <PathDiagram selected={selected} onSelect={select} />
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(PARTS) as PartId[]).map((id) => (
            <Button key={id} type="button" size="sm" variant={selected === id ? "default" : "outline"} onClick={() => select(id)}>
              {PARTS[id].name}
            </Button>
          ))}
        </div>
        <div key={selected} className="animate-rise space-y-1 rounded-lg border bg-card p-4">
          <p className="font-semibold">{PARTS[selected].name}</p>
          <p className="text-sm">{PARTS[selected].what}</p>
          <p className="text-sm text-muted-foreground">{PARTS[selected].rule}</p>
        </div>
        <Goals goals={[{ label: `Look at every part (${seen.size} of ${Object.keys(PARTS).length})`, met: seen.size === Object.keys(PARTS).length }]} />
      </Lab>
      <OrderSteps
        title="Put the power path in order, from the battery to the motor."
        steps={[
          { text: "Battery", why: "Where all the power starts." },
          { text: "Main breaker", why: "Everything passes through it first." },
          { text: "Power distribution", why: "Splits power into channels." },
          { text: "Channel breaker", why: "Protects that one channel's wire." },
          { text: "Motor controller", why: "Decides how much power the motor gets." },
          { text: "Motor", why: "Turns it into motion." },
        ]}
      />
      <Takeaway>Power flows battery → main breaker → power distribution → channel breaker → controller → motor. Commands travel separately over CAN.</Takeaway>
    </>
  );
}

// ---- Chapter 2: voltage drop ----------------------------------------------------

/** Copper resistance in ohms per foot. */
const OHMS_PER_FT: Record<string, number> = { "6": 0.000395, "10": 0.000999, "12": 0.001588, "14": 0.002525, "18": 0.006385 };
const OPEN_VOLTS = 12.8;
const CONNECTORS = 0.002;

function ChapterDrop() {
  const [current, setCurrent] = useState(200);
  const [gauge, setGauge] = useState<"6" | "10">("6");
  const [length, setLength] = useState(3);
  const [battery, setBattery] = useState<"fresh" | "worn">("fresh");
  const rBatt = battery === "fresh" ? 0.012 : 0.028;
  const rWire = OHMS_PER_FT[gauge] * length * 2;
  const total = rBatt + rWire + CONNECTORS;
  const volts = OPEN_VOLTS - current * total;
  const heat = current * current * rWire;
  const curve = (r: number) => Array.from({ length: 41 }, (_, i) => ({ x: i * 10, y: Math.max(0, OPEN_VOLTS - i * 10 * r) }));
  const best = 0.012 + OHMS_PER_FT["6"] * 3 * 2 + CONNECTORS;

  return (
    <>
      <p>
        Every part of the power path has a little resistance, and current through resistance loses voltage. A full robot can pull a few
        hundred amps at once, so tiny resistances add up. When the voltage sags too far, the robot controller cuts motor power to protect
        itself. That's a brownout, and it can cost you a match.
      </p>
      <Lab title="How low does it sag?" caption={`Starts from ${OPEN_VOLTS} V. Wire length counts both ways (out and back). Connectors and breaker add about 2 mΩ. These are textbook copper values; a loose crimp adds more.`}>
        <div className="grid gap-4 md:grid-cols-2">
          <Slider id="amps" label="Current the robot is pulling" value={current} min={0} max={400} step={10} onChange={setCurrent} format={(v) => `${v} A`} />
          <Slider id="len" label="Main wire length (one way)" value={length} min={1} max={8} step={0.5} onChange={setLength} format={(v) => `${v} ft`} />
          <Choice<"6" | "10">
            label="Main power wire"
            value={gauge}
            options={[
              { value: "6", label: "6 AWG (team standard)" },
              { value: "10", label: "10 AWG (too thin)" },
            ]}
            onChange={setGauge}
          />
          <Choice<"fresh" | "worn">
            label="Battery"
            value={battery}
            options={[
              { value: "fresh", label: "Good (0.012 Ω)" },
              { value: "worn", label: "Worn (0.028 Ω)" },
            ]}
            onChange={setBattery}
          />
        </div>
        <Readouts
          items={[
            { label: "Voltage at the robot", value: `${Math.max(0, volts).toFixed(1)} V`, tone: volts > 9 ? "good" : volts > 7 ? "warn" : "bad" },
            { label: "Lost in the battery", value: `${(current * rBatt).toFixed(1)} V` },
            { label: "Lost in the wire", value: `${(current * rWire).toFixed(2)} V` },
            { label: "Heat in the main wire", value: `${heat.toFixed(0)} W` },
          ]}
        />
        <LineChart
          ariaLabel="Voltage at the robot versus current"
          xLabel="Current (A)"
          yLabel="Volts"
          xDomain={[0, 400]}
          yDomain={[0, 13]}
          series={[
            { label: "Your setup", points: curve(total), strokeClass: "stroke-cta" },
            { label: "Good battery, 6 AWG, 3 ft", points: curve(best), strokeClass: "stroke-primary", dashed: true },
          ]}
          vLine={{ x: current, label: `${current} A` }}
          hLine={{ y: 7, label: "Brownout zone (about 7 V)" }}
        />
        <Goals
          goals={[
            { label: "Find a setup that stays out of the brownout zone (above 7 V) at 300 A", met: current >= 300 && volts > 7 },
            { label: "See how much a worn battery costs at 300 A", met: current >= 300 && battery === "worn" },
          ]}
        />
      </Lab>
      <p>
        Notice which part loses the most voltage: usually the battery itself. That's why the team tests internal resistance before every
        use and retires the worst batteries (ELEC-001), and why short, thick main wiring and good crimps matter.
      </p>
      <Takeaway>Brownouts come from current times resistance. Healthy batteries, thick short main wiring, good crimps and current limits keep the voltage up.</Takeaway>
    </>
  );
}

// ---- Chapter 3: wire matches breaker ----------------------------------------------

const GAUGES = ["6", "12", "14", "18", "22"] as const;
type Gauge = (typeof GAUGES)[number];

const CIRCUITS: { id: string; label: string; min: Gauge }[] = [
  { id: "main", label: "Battery → main breaker → PDH", min: "6" },
  { id: "drive", label: "Drive motor on a 40 A breaker", min: "12" },
  { id: "intake", label: "Intake motor on a 30 A breaker", min: "14" },
  { id: "sensor", label: "Camera on a 20 A breaker", min: "18" },
];

function ChapterGauge() {
  const [picks, setPicks] = useState<Record<string, Gauge | undefined>>({});
  const thicker = (a: Gauge, b: Gauge) => Number(a) <= Number(b);
  const allGood = CIRCUITS.every((c) => picks[c.id] && thicker(picks[c.id]!, c.min));

  return (
    <>
      <p>
        A breaker protects the wire behind it. It only works if the wire can carry the breaker's current without overheating first. So
        the bigger the breaker, the thicker the wire. Remember the backwards numbering: a <span className="font-semibold">lower AWG number
        is thicker</span> wire.
      </p>
      <Lab title="Match the wire to the breaker" caption="Minimums from ELEC-003, which have held for many seasons. Always confirm in the current Game Manual.">
        <div className="grid gap-4">
          {CIRCUITS.map((circuit) => {
            const pick = picks[circuit.id];
            const ok = pick ? thicker(pick, circuit.min) : null;
            return (
              <div key={circuit.id} className="space-y-2 rounded-lg border bg-card p-3">
                <p className="text-sm font-medium">{circuit.label}</p>
                <div className="flex flex-wrap gap-1.5">
                  {GAUGES.map((g) => (
                    <Button key={g} type="button" size="sm" variant={pick === g ? "default" : "outline"} onClick={() => setPicks((p) => ({ ...p, [circuit.id]: g }))}>
                      {g} AWG
                    </Button>
                  ))}
                </div>
                {pick && (
                  <p key={pick} className={cn("text-sm", ok ? "animate-rise text-success" : "animate-shake text-destructive")}>
                    {ok
                      ? pick === circuit.min
                        ? `Right: ${circuit.min} AWG is the minimum here.`
                        : `Legal, but heavier than needed. ${circuit.min} AWG is the minimum. Thicker is fine when in doubt.`
                      : `Too thin. ${pick} AWG would overheat before the breaker trips. Use ${circuit.min} AWG or thicker.`}
                  </p>
                )}
              </div>
            );
          })}
        </div>
        <Goals goals={[{ label: "Pick a legal wire for every circuit", met: allGood }]} />
      </Lab>
      <Takeaway>40 A → 12 AWG, 30 A → 14 AWG, 20 A → 18 AWG, main path → 6 AWG. When in doubt, go one size thicker.</Takeaway>
    </>
  );
}

// ---- Chapter 4: good crimp, bad crimp ----------------------------------------------

type CrimpKind = "good" | "insulation" | "strands" | "short";

const CRIMPS: { kind: CrimpKind; good: boolean; why: string }[] = [
  { kind: "insulation", good: false, why: "Insulation is caught in the barrel, so metal isn't touching metal. It will get hot and pull out." },
  { kind: "good", good: true, why: "Bare wire fully in the barrel, no stray strands, insulation stops just behind it." },
  { kind: "strands", good: false, why: "Stray strands outside the barrel can short to nearby metal. Cut it off and redo it." },
  { kind: "short", good: false, why: "Stripped too short, so only the tip is gripped. It will fail the pull test." },
];

function CrimpDrawing({ kind, pulled }: { kind: CrimpKind; pulled: boolean }) {
  const slip = pulled && kind !== "good" && kind !== "strands" ? 22 : 0;
  return (
    <svg viewBox="0 0 200 70" className="w-full" role="img" aria-label="Crimped connector, side view">
      {/* contact barrel */}
      <rect x={100} y={22} width={60} height={26} rx={3} className="fill-amber-300 stroke-amber-700 dark:fill-amber-600" />
      <rect x={160} y={28} width={30} height={14} className="fill-amber-200 stroke-amber-700 dark:fill-amber-500" />
      <g style={{ transform: `translateX(-${slip}px)`, transition: "transform .5s" }}>
        {/* insulation */}
        <rect x={10} y={26} width={kind === "insulation" ? 120 : kind === "short" ? 84 : 88} height={18} rx={3} className="fill-red-600" />
        {/* bare copper */}
        {kind === "good" && <rect x={98} y={29} width={58} height={12} className="fill-orange-400" />}
        {kind === "insulation" && <rect x={130} y={29} width={26} height={12} className="fill-orange-400" />}
        {kind === "short" && <rect x={94} y={29} width={22} height={12} className="fill-orange-400" />}
        {kind === "strands" && (
          <>
            <rect x={98} y={29} width={58} height={12} className="fill-orange-400" />
            <line x1={98} y1={29} x2={92} y2={14} className="stroke-orange-500" strokeWidth={2} />
            <line x1={100} y1={30} x2={98} y2={12} className="stroke-orange-500" strokeWidth={2} />
          </>
        )}
      </g>
      {/* crimp dents */}
      <rect x={112} y={20} width={8} height={30} className="fill-amber-500/60" />
      <rect x={136} y={20} width={8} height={30} className="fill-amber-500/60" />
    </svg>
  );
}

function ChapterCrimps() {
  const [answers, setAnswers] = useState<Record<number, boolean | undefined>>({});
  const [pulled, setPulled] = useState(false);
  const allAnswered = CRIMPS.every((_, i) => answers[i] !== undefined);
  const allRight = CRIMPS.every((c, i) => answers[i] === c.good);

  return (
    <>
      <p>
        A loose crimp adds resistance that no wire chart shows, and it fails at the worst time. The team rule in ELEC-003: every connection
        gets a pull test, once after crimping and again after it clicks into its housing. Judge these four, then pull test them.
      </p>
      <Lab title="Good crimp or bad crimp?">
        <div className="grid gap-3 sm:grid-cols-2">
          {CRIMPS.map((crimp, i) => {
            const answer = answers[i];
            const right = answer === crimp.good;
            return (
              <div key={crimp.kind} className="space-y-2 rounded-lg border bg-card p-3">
                <div className="rounded-md bg-muted/40 p-2">
                  <CrimpDrawing kind={crimp.kind} pulled={pulled} />
                </div>
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant={answer === true ? "default" : "outline"} onClick={() => setAnswers((a) => ({ ...a, [i]: true }))}>
                    Good
                  </Button>
                  <Button type="button" size="sm" variant={answer === false ? "default" : "outline"} onClick={() => setAnswers((a) => ({ ...a, [i]: false }))}>
                    Redo it
                  </Button>
                </div>
                {answer !== undefined && (
                  <p key={String(answer)} className={cn("text-sm", right ? "animate-rise text-success" : "animate-shake text-destructive")}>
                    <span className="font-semibold">{right ? "Right. " : "Look again. "}</span>
                    {crimp.why}
                  </p>
                )}
              </div>
            );
          })}
        </div>
        <Button type="button" variant="cta" onClick={() => setPulled((p) => !p)}>
          {pulled ? "Reset" : "Pull test all four"}
        </Button>
        <Goals goals={[{ label: "Judge all four crimps correctly", met: allAnswered && allRight }]} />
      </Lab>
      <p>
        Wire going into a lever or screw terminal gets a ferrule, never bare strands. If a connector is warm after a match, redo it.
      </p>
      <Takeaway>Bare wire fully in the barrel, no stray strands, no insulation inside. Pull test it twice.</Takeaway>
    </>
  );
}

// ---- Chapter 5: the CAN chain --------------------------------------------------------

function ChapterCan() {
  const [bus, setBus] = useState({ startTerm: true, endTerm: false, broken: false, sawHealthy: false, sawBreak: false });
  const { startTerm, endTerm, broken } = bus;
  const update = (patch: Partial<typeof bus>) =>
    setBus((current) => {
      const next = { ...current, ...patch };
      const healthy = next.startTerm && next.endTerm && !next.broken;
      return { ...next, sawHealthy: next.sawHealthy || healthy, sawBreak: next.sawBreak || (next.startTerm && next.endTerm && next.broken) };
    });
  const setStartTerm = (value: boolean) => update({ startTerm: value });
  const setEndTerm = (value: boolean) => update({ endTerm: value });
  const setBroken = (value: boolean) => update({ broken: value });
  const devices = ["Motor 1", "Motor 2", "Motor 3", "Motor 4"];
  const reachableEnd = !broken && endTerm;
  const terminators = (startTerm ? 1 : 0) + (reachableEnd ? 1 : 0);
  const reading = terminators === 2 ? "60 Ω" : terminators === 1 ? "120 Ω" : "OL (open)";
  const verdict =
    terminators === 2
      ? "Healthy: both ends terminated and the chain is unbroken."
      : broken && endTerm && startTerm
        ? "Only one terminator reachable, but both are installed: the chain is broken somewhere."
        : terminators === 1
          ? "Only one terminator. Check the far end of the chain."
          : "No terminators reachable. Check both ends.";

  return (
    <>
      <p>
        CAN is a twisted pair of wires, yellow and green, chained from device to device. It needs a 120 Ω terminator at
        <span className="font-semibold"> each end</span>. With the robot off, a multimeter across the two wires should read about 60 Ω,
        because the two terminators act together. That one reading tells you a lot.
      </p>
      <Lab title="Measure the bus" caption="Robot off, multimeter on ohms, probes across CAN-H and CAN-L at the start of the chain.">
        <div className="overflow-x-auto rounded-lg bg-muted/40 p-3">
          <svg viewBox="0 0 560 120" className="w-full min-w-[460px]" role="img" aria-label="CAN chain with terminators">
            <rect x={10} y={40} width={70} height={40} rx={6} className="fill-card stroke-foreground" />
            <text x={45} y={64} textAnchor="middle" className="fill-foreground text-[11px] font-semibold">Start</text>
            {devices.map((d, i) => {
              const x = 110 + i * 105;
              const seen = !broken || i < 2;
              return (
                <g key={d}>
                  <line x1={x - 30} y1={56} x2={x} y2={56} className={cn("stroke-yellow-400", broken && i === 2 && "opacity-0")} strokeWidth={3} />
                  <line x1={x - 30} y1={64} x2={x} y2={64} className={cn("stroke-green-500", broken && i === 2 && "opacity-0")} strokeWidth={3} />
                  {broken && i === 2 && <text x={x - 15} y={50} textAnchor="middle" className="fill-destructive text-[14px] font-bold">✕</text>}
                  <rect x={x} y={40} width={75} height={40} rx={6} className={cn("stroke-foreground", seen ? "fill-card" : "fill-rose-100 dark:fill-rose-950")} />
                  <text x={x + 37} y={58} textAnchor="middle" className="fill-foreground text-[11px] font-semibold">{d}</text>
                  <text x={x + 37} y={72} textAnchor="middle" className={cn("text-[10px]", seen ? "fill-success" : "fill-destructive")}>
                    {seen ? "seen in Tuner" : "missing"}
                  </text>
                </g>
              );
            })}
            {startTerm && <rect x={14} y={86} width={62} height={16} rx={3} className="fill-sky-200 stroke-sky-600 dark:fill-sky-800" />}
            {startTerm && <text x={45} y={98} textAnchor="middle" className="fill-foreground text-[9px]">120 Ω</text>}
            {endTerm && <rect x={429} y={86} width={62} height={16} rx={3} className="fill-sky-200 stroke-sky-600 dark:fill-sky-800" />}
            {endTerm && <text x={460} y={98} textAnchor="middle" className="fill-foreground text-[9px]">120 Ω</text>}
          </svg>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Choice<"yes" | "no"> label="Terminator at start" value={startTerm ? "yes" : "no"} options={[{ value: "yes", label: "On" }, { value: "no", label: "Off" }]} onChange={(v) => setStartTerm(v === "yes")} />
          <Choice<"yes" | "no"> label="Terminator at end" value={endTerm ? "yes" : "no"} options={[{ value: "yes", label: "On" }, { value: "no", label: "Off" }]} onChange={(v) => setEndTerm(v === "yes")} />
          <Choice<"yes" | "no"> label="Wire between 2 and 3" value={broken ? "yes" : "no"} options={[{ value: "no", label: "Good" }, { value: "yes", label: "Broken" }]} onChange={(v) => setBroken(v === "yes")} />
        </div>
        <div className="flex flex-wrap items-center gap-4 rounded-lg border bg-card p-4">
          <div className="rounded-md bg-zinc-900 px-4 py-2 font-mono text-2xl text-lime-300 tabular-nums" aria-live="polite">
            {reading}
          </div>
          <p className="min-w-0 flex-1 text-sm">{verdict}</p>
        </div>
        <Goals
          goals={[
            { label: "Get a healthy 60 Ω reading", met: bus.sawHealthy },
            { label: "Find the reading a broken wire gives when both terminators are on", met: bus.sawBreak },
          ]}
        />
      </Lab>
      <p>
        Every device also needs a unique ID recorded in the team's CAN table (ELEC-002). If the robot has more than one CAN bus, as
        Systemcore robots can, note which bus each device is on.
      </p>
      <Takeaway>Robot off, about 60 Ω across CAN means both terminators are there and the chain is whole. 120 Ω means one is missing or the chain is broken.</Takeaway>
    </>
  );
}

function ChapterCheck() {
  return (
    <SkillCheckChapter
      seedKey="elec-wire-gauge"
      intro={
        <p>
          The wiring rules in this lesson come from{" "}
          <Link to={SOP_WIRING} className="text-primary hover:underline">
            ELEC-003
          </Link>
          . Crimping, CAN chains and the multimeter each have their own mentor sign-off in Learning.
        </p>
      }
    />
  );
}

export function PowerPathLessonPage() {
  return (
    <LessonShell
      title="From battery to motor"
      chapters={[
        { id: "path", title: "Follow the power", minutes: 5, render: () => <ChapterPath /> },
        { id: "drop", title: "Why robots brown out", minutes: 6, render: () => <ChapterDrop /> },
        { id: "gauge", title: "Match the wire to the breaker", minutes: 4, render: () => <ChapterGauge /> },
        { id: "crimp", title: "Good crimp, bad crimp", minutes: 5, render: () => <ChapterCrimps /> },
        { id: "can", title: "Measure the CAN bus", minutes: 5, render: () => <ChapterCan /> },
        { id: "check", title: "Check your understanding", minutes: 4, render: () => <ChapterCheck /> },
      ]}
    />
  );
}
