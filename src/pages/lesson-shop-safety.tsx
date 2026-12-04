import { useState } from "react";
import { Link } from "react-router";

import { Choice, Goals, Lab, Takeaway } from "@/components/learning/lab-ui";
import { OrderSteps } from "@/components/learning/lesson-bits";
import { LessonShell, SkillCheckChapter, Sorter } from "@/components/learning/lesson-shell";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/*
 * Basics lesson matching RDOS-SOP-SAFE-003 (general shop safety and injury response).
 * Ends with the Gate 0 shop safety test from SAFE-002.
 */

const SOP_SAFETY = "/SOP/shop-safety/SAFE-003";

// ---- Chapter 1: dress for the shop --------------------------------------------------

type Gear = "glasses" | "shoes" | "hair" | "gloves" | "earbuds" | "lanyard";
type Task = "drill" | "wiring";

const GEAR: Record<Gear, { label: string; wanted: Record<Task, boolean>; why: string }> = {
  glasses: { label: "Safety glasses", wanted: { drill: true, wiring: true }, why: "Glasses go on in every work area, not just at machines." },
  shoes: { label: "Closed-toe shoes", wanted: { drill: true, wiring: true }, why: "Dropped parts and tools land on feet." },
  hair: { label: "Long hair tied back", wanted: { drill: true, wiring: true }, why: "Hair can wrap around anything that spins." },
  gloves: { label: "Gloves", wanted: { drill: false, wiring: false }, why: "Never at a spinning machine: a glove can catch and pull your hand in. Not needed for wiring either." },
  earbuds: { label: "Earbuds or headphones", wanted: { drill: false, wiring: false }, why: "You need to hear warnings and machines." },
  lanyard: { label: "Lanyard or hoodie strings", wanted: { drill: false, wiring: false }, why: "Dangling things catch in machines." },
};

function Person({ worn }: { worn: Set<Gear> }) {
  return (
    <svg viewBox="0 0 160 220" className="w-40" role="img" aria-label="Student getting ready for the shop">
      {/* hair */}
      {worn.has("hair") ? (
        <circle cx={80} cy={30} r={8} className="fill-amber-800" />
      ) : (
        <path d="M 58 45 Q 50 90 60 110 L 66 60 Z M 102 45 Q 110 90 100 110 L 94 60 Z" className="fill-amber-800" />
      )}
      <circle cx={80} cy={48} r={22} className="fill-orange-200 stroke-foreground" strokeWidth={1.5} />
      <path d="M 58 42 Q 80 20 102 42" className="fill-amber-800" />
      {worn.has("glasses") && (
        <g>
          <rect x={64} y={42} width={14} height={10} rx={3} className="fill-sky-300/60 stroke-foreground" />
          <rect x={82} y={42} width={14} height={10} rx={3} className="fill-sky-300/60 stroke-foreground" />
          <line x1={78} y1={47} x2={82} y2={47} className="stroke-foreground" />
        </g>
      )}
      {worn.has("earbuds") && (
        <g>
          <circle cx={58} cy={52} r={4} className="fill-zinc-100 stroke-foreground" />
          <circle cx={102} cy={52} r={4} className="fill-zinc-100 stroke-foreground" />
        </g>
      )}
      {/* body */}
      <rect x={52} y={72} width={56} height={70} rx={10} className="fill-primary" />
      {worn.has("lanyard") && <path d="M 66 74 L 80 120 L 94 74" className="fill-none stroke-amber-400" strokeWidth={3} />}
      {worn.has("lanyard") && <rect x={73} y={118} width={14} height={18} rx={2} className="fill-white stroke-foreground" />}
      {/* arms */}
      <rect x={36} y={76} width={14} height={60} rx={7} className="fill-primary" />
      <rect x={110} y={76} width={14} height={60} rx={7} className="fill-primary" />
      <circle cx={43} cy={142} r={8} className={worn.has("gloves") ? "fill-zinc-700" : "fill-orange-200 stroke-foreground"} />
      <circle cx={117} cy={142} r={8} className={worn.has("gloves") ? "fill-zinc-700" : "fill-orange-200 stroke-foreground"} />
      {/* legs and shoes */}
      <rect x={58} y={142} width={18} height={56} className="fill-zinc-600" />
      <rect x={84} y={142} width={18} height={56} className="fill-zinc-600" />
      {worn.has("shoes") ? (
        <g>
          <rect x={52} y={196} width={28} height={12} rx={5} className="fill-zinc-900" />
          <rect x={80} y={196} width={28} height={12} rx={5} className="fill-zinc-900" />
        </g>
      ) : (
        <g>
          <path d="M 54 206 L 80 206 L 78 200 L 56 200 Z" className="fill-amber-500" />
          <path d="M 82 206 L 108 206 L 106 200 L 84 200 Z" className="fill-amber-500" />
          <circle cx={60} cy={203} r={2} className="fill-orange-200" />
          <circle cx={102} cy={203} r={2} className="fill-orange-200" />
        </g>
      )}
    </svg>
  );
}

function ChapterDress() {
  const [task, setTask] = useState<Task>("drill");
  const [worn, setWorn] = useState<Set<Gear>>(() => new Set(["earbuds", "lanyard"]));
  const [passed, setPassed] = useState<Set<Task>>(() => new Set());
  const [checked, setChecked] = useState(false);
  const wrong = (Object.keys(GEAR) as Gear[]).filter((g) => worn.has(g) !== GEAR[g].wanted[task]);

  function toggle(g: Gear) {
    setChecked(false);
    setWorn((current) => {
      const next = new Set(current);
      if (next.has(g)) next.delete(g);
      else next.add(g);
      return next;
    });
  }

  function check() {
    setChecked(true);
    if (wrong.length === 0) setPassed((p) => new Set(p).add(task));
  }

  return (
    <>
      <p>
        The shop dress code from SAFE-003 is short, and it applies the moment you walk in: safety glasses, closed-toe shoes, and long hair
        tied back. Leave off jewelry, lanyards, hoodie strings, earbuds, and gloves at any spinning machine.
      </p>
      <Lab title="Get ready for the shop">
        <Choice<Task>
          label="What are you about to do?"
          value={task}
          options={[
            { value: "drill", label: "Drill a plate on the drill press" },
            { value: "wiring", label: "Wire the practice board" },
          ]}
          onChange={(value) => { setTask(value); setChecked(false); }}
        />
        <div className="grid items-center gap-5 sm:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex justify-center rounded-lg bg-muted/40 p-4">
            <Person worn={worn} />
          </div>
          <div className="grid gap-1.5">
            {(Object.keys(GEAR) as Gear[]).map((g) => (
              <label key={g} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                <input type="checkbox" checked={worn.has(g)} onChange={() => toggle(g)} className="size-4 accent-[var(--primary)]" />
                {GEAR[g].label}
              </label>
            ))}
            <Button type="button" variant="cta" className="mt-2 justify-self-start" onClick={check}>
              Check me
            </Button>
          </div>
        </div>
        {checked && (
          <div key={`${task}-${wrong.join()}`} className={cn("space-y-1 text-sm", wrong.length ? "animate-shake" : "animate-rise")} aria-live="polite">
            {wrong.length === 0 ? (
              <p className="font-semibold text-success">Ready to work.</p>
            ) : (
              wrong.map((g) => (
                <p key={g} className="text-destructive">
                  <span className="font-semibold">{GEAR[g].label}: </span>
                  {GEAR[g].why}
                </p>
              ))
            )}
          </div>
        )}
        <Goals
          goals={[
            { label: "Dress correctly for the drill press", met: passed.has("drill") },
            { label: "Dress correctly for wiring", met: passed.has("wiring") },
          ]}
        />
      </Lab>
      <Takeaway>Glasses, closed toes, hair back. Nothing dangling, nothing in your ears, no gloves near anything that spins.</Takeaway>
    </>
  );
}

// ---- Chapter 2: safe or not -------------------------------------------------------------

function ChapterRules() {
  return (
    <>
      <p>
        Most shop rules come down to a few ideas: never work alone, use only the tools you're signed off on, keep the shop clean, and stop
        when you're unsure. Sort these situations.
      </p>
      <Lab title="Safe or not?">
        <Sorter<"safe" | "unsafe">
          buckets={[
            { value: "safe", label: "Safe" },
            { value: "unsafe", label: "Not safe" },
          ]}
          items={[
            { text: "You're the last one in the shop and want to finish a cut on the bandsaw.", answer: "unsafe", why: "Never work alone. Someone else must be in the shop, and a mentor on site when tools are in use." },
            { text: "You've used a drill press at home, so you use the shop's without a sign-off.", answer: "unsafe", why: "Trained tools only: you need the sign-off in the training tool, even if you've used one before." },
            { text: "You clear the bench, gather your tools, and clamp the part before drilling.", answer: "safe", why: "Set up before you start. A clamped part can't spin." },
            { text: "You blow chips off the bench with compressed air.", answer: "unsafe", why: "Vacuum or sweep. Never blow chips, especially toward people." },
            { text: "You're not sure how to make a cut safely, so you stop and ask a Lead.", answer: "safe", why: "A stop for safety is never a failure." },
            { text: "You eat a snack at the electronics bench.", answer: "unsafe", why: "Food and drinks stay in approved areas, away from machines, batteries and electronics." },
            { text: "You feel sick and rushed, so you skip the drill press today.", answer: "safe", why: "Step away from machines when tired, sick or rushed." },
            { text: "In the last 15 minutes of the meeting you help clean, even though the mess wasn't yours.", answer: "safe", why: "Cleanup is everyone's job, every meeting. Nobody leaves until they've cleaned something." },
          ]}
        />
      </Lab>
      <Takeaway>Never alone. Trained tools only. Clean as you go. Stop when unsure.</Takeaway>
    </>
  );
}

// ---- Chapter 3: stored energy ---------------------------------------------------------

type Hazard = "elevator" | "air" | "battery" | "wheels";

const HAZARDS: Record<Hazard, { label: string; options: { text: string; right: boolean }[]; why: string }> = {
  elevator: {
    label: "Raised elevator",
    options: [
      { text: "Support it or lower it fully", right: true },
      { text: "Hold it up with one hand", right: false },
    ],
    why: "A raised mechanism can drop the moment a bolt or belt lets go. Support it or bring it down.",
  },
  air: {
    label: "Air tank at 120 psi",
    options: [
      { text: "Open the vent until both gauges read zero", right: true },
      { text: "Disable the robot; the air can't move anything then", right: false },
    ],
    why: "Cylinders can fire with the robot disabled while there's air in the system. Vent to zero first (ELEC-004).",
  },
  battery: {
    label: "Battery connected",
    options: [
      { text: "Disable and unplug the battery", right: true },
      { text: "Turn off the Driver Station", right: false },
    ],
    why: "Unplugging the battery is the only way to be sure nothing gets power.",
  },
  wheels: {
    label: "Wheels on the floor",
    options: [
      { text: "Put the robot on its cart, wheels off the ground", right: true },
      { text: "Stand behind it", right: false },
    ],
    why: "A robot that moves unexpectedly on blocks goes nowhere.",
  },
};

function RobotDrawing({ safe }: { safe: Set<Hazard> }) {
  return (
    <svg viewBox="0 0 260 200" className="w-full max-w-xs" role="img" aria-label="Robot with stored energy hazards">
      {/* cart */}
      {safe.has("wheels") && <rect x={30} y={168} width={200} height={10} className="fill-amber-700" />}
      {/* chassis */}
      <rect x={40} y={safe.has("wheels") ? 130 : 140} width={180} height={34} rx={4} className="fill-zinc-400 stroke-foreground dark:fill-zinc-600" />
      {[60, 200].map((x) => (
        <circle key={x} cx={x} cy={safe.has("wheels") ? 170 : 180} r={14} className="fill-zinc-800 stroke-foreground" />
      ))}
      {/* elevator */}
      <rect x={70} y={40} width={12} height={96} className="fill-zinc-300 stroke-foreground dark:fill-zinc-500" />
      <rect x={66} y={safe.has("elevator") ? 110 : 40} width={50} height={14} className={cn("stroke-foreground", safe.has("elevator") ? "fill-emerald-300" : "fill-rose-300")} />
      {/* air tank */}
      <rect x={140} y={100} width={50} height={22} rx={11} className={cn("stroke-foreground", safe.has("air") ? "fill-emerald-300" : "fill-rose-300")} />
      <text x={165} y={115} textAnchor="middle" className="fill-zinc-900 text-[9px] font-semibold">{safe.has("air") ? "0 psi" : "120 psi"}</text>
      {/* battery */}
      <rect x={196} y={104} width={20} height={20} className={cn("stroke-foreground", safe.has("battery") ? "fill-emerald-300" : "fill-rose-300")} />
      {!safe.has("battery") && <line x1={206} y1={104} x2={206} y2={92} className="stroke-red-600" strokeWidth={3} />}
    </svg>
  );
}

function ChapterEnergy() {
  const [safe, setSafe] = useState<Set<Hazard>>(() => new Set());
  const [feedback, setFeedback] = useState<{ hazard: Hazard; right: boolean } | null>(null);
  const allSafe = safe.size === Object.keys(HAZARDS).length;

  function choose(hazard: Hazard, right: boolean) {
    setFeedback({ hazard, right });
    if (right) setSafe((s) => new Set(s).add(hazard));
  }

  return (
    <>
      <p>
        Springs, compressed air, raised arms, batteries and wheels can all move without warning. Before reaching into a robot, make every
        one of them safe. Make this robot safe to work on.
      </p>
      <Lab title="Make it safe to reach in">
        <div className="grid items-center gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="flex justify-center rounded-lg bg-muted/40 p-4">
            <RobotDrawing safe={safe} />
          </div>
          <div className="grid gap-3">
            {(Object.keys(HAZARDS) as Hazard[]).map((h) => (
              <div key={h} className={cn("space-y-1.5 rounded-lg border p-3", safe.has(h) ? "border-success/40 bg-emerald-50 dark:bg-emerald-950/30" : "bg-card")}>
                <p className="text-sm font-semibold">{HAZARDS[h].label}</p>
                <div className="flex flex-wrap gap-1.5">
                  {HAZARDS[h].options.map((o) => (
                    <Button key={o.text} type="button" size="sm" variant="outline" disabled={safe.has(h)} onClick={() => choose(h, o.right)} className="h-auto whitespace-normal py-1.5 text-left">
                      {o.text}
                    </Button>
                  ))}
                </div>
                {feedback?.hazard === h && (
                  <p key={String(feedback.right)} className={cn("text-xs", feedback.right ? "animate-rise text-success" : "animate-shake text-destructive")}>
                    {HAZARDS[h].why}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
        <Goals goals={[{ label: "Make all four hazards safe", met: allSafe }]} />
      </Lab>
      <Takeaway>Disable, unplug, vent, support, and get the wheels off the ground before you reach in.</Takeaway>
    </>
  );
}

// ---- Chapter 4: someone got hurt ------------------------------------------------------------

function ChapterInjury() {
  const [done, setDone] = useState<Set<string>>(() => new Set());
  const mark = (key: string) => setDone((d) => new Set(d).add(key));

  return (
    <>
      <p>
        Most shop injuries are small, and the response is the same every time: stop, tell an adult, then first aid. Put each response in
        order.
      </p>
      <Lab title="A teammate cuts a finger on a sharp edge">
        <OrderSteps
          title="Click the steps in order."
          onDone={() => mark("cut")}
          steps={[
            { text: "Stop work and tell an instructor or mentor right away", why: "However small it seems." },
            { text: "Press clean gauze from the first aid kit on the cut", why: "Pressure stops bleeding. Don't pull out anything embedded." },
            { text: "The mentor decides on further care and contacts the family", why: "That's the adult's job, not yours." },
            { text: "Report it to the Safety Captain the same day and log it", why: "Near misses get reported too, so the cause gets fixed." },
          ]}
        />
      </Lab>
      <Lab title="A chemical splashes into someone's eye">
        <OrderSteps
          title="Click the steps in order."
          onDone={() => mark("eye")}
          steps={[
            { text: "Don't rub it", why: "Rubbing pushes the chemical or particle in further." },
            { text: "Flush at the eye wash station for 15 minutes while someone else gets a mentor", why: "Don't stop flushing to go get help yourself." },
            { text: "Report and log it the same day", why: "Every injury gets logged." },
          ]}
        />
      </Lab>
      <p>
        For a serious injury the order changes: <span className="font-semibold">call 911 first, then a mentor</span>, and follow the
        school's emergency procedure. Know where the first aid kit, eye wash, fire extinguisher and exits are before you need them.
      </p>
      <Goals
        goals={[
          { label: "Order the response to a cut", met: done.has("cut") },
          { label: "Order the response to an eye splash", met: done.has("eye") },
        ]}
      />
      <Takeaway>Small injury: stop and tell an adult. Serious injury: 911 first, then a mentor. Report everything the same day.</Takeaway>
    </>
  );
}

function ChapterCheck() {
  return (
    <SkillCheckChapter
      seedKey="safe-shop-test"
      intro={
        <p>
          This is the Gate 0 shop safety test from{" "}
          <Link to="/SOP/shop-safety/SAFE-002" className="text-primary hover:underline">
            SAFE-002
          </Link>
          , covering{" "}
          <Link to={SOP_SAFETY} className="text-primary hover:underline">
            SAFE-003
          </Link>
          . Pass it before using any tool. Your handbook acknowledgment and safety waiver also need to be signed.
        </p>
      }
    />
  );
}

export function ShopSafetyLessonPage() {
  return (
    <LessonShell
      title="Shop safety walk"
      chapters={[
        { id: "dress", title: "Dress for the shop", minutes: 4, render: () => <ChapterDress /> },
        { id: "rules", title: "Safe or not?", minutes: 5, render: () => <ChapterRules /> },
        { id: "energy", title: "Stored energy", minutes: 4, render: () => <ChapterEnergy /> },
        { id: "injury", title: "When someone gets hurt", minutes: 4, render: () => <ChapterInjury /> },
        { id: "check", title: "Take the safety test", minutes: 8, render: () => <ChapterCheck /> },
      ]}
    />
  );
}
