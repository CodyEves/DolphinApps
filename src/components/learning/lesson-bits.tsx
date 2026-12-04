import { RotateCcw } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Small interactive pieces shared by the basics lessons.
 */

/** One question with buttons; explains the answer after a pick. */
export function PickOne({
  prompt,
  options,
  onCorrect,
}: {
  prompt: string;
  options: { label: string; correct?: boolean; why: string }[];
  onCorrect?: () => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const choice = picked === null ? null : options[picked];

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">{prompt}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((option, index) => (
          <Button
            key={option.label}
            type="button"
            variant="outline"
            aria-pressed={picked === index}
            className={cn(
              "h-auto justify-start py-2.5 text-left whitespace-normal",
              picked === index && option.correct && "border-success bg-emerald-50 dark:bg-emerald-950/40",
              picked === index && !option.correct && "animate-shake border-destructive bg-rose-50 dark:bg-rose-950/40",
            )}
            onClick={() => {
              setPicked(index);
              if (option.correct) onCorrect?.();
            }}
          >
            {option.label}
          </Button>
        ))}
      </div>
      {choice && (
        <p key={picked} className={cn("text-sm", choice.correct ? "animate-rise" : "")} aria-live="polite">
          <span className={cn("font-semibold", choice.correct ? "text-success" : "text-destructive")}>
            {choice.correct ? "Right. " : "Not quite. "}
          </span>
          {choice.why}
        </p>
      )}
    </div>
  );
}

/** Click the steps in the right order. Wrong clicks shake and explain. */
export function OrderSteps({
  title,
  steps,
  onDone,
}: {
  title: string;
  /** In the correct order. Shown shuffled. */
  steps: { text: string; why: string }[];
  onDone?: () => void;
}) {
  const [shuffled] = useState(() => {
    const copy = steps.map((step, index) => ({ ...step, index }));
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  });
  const [done, setDone] = useState<number[]>([]);
  const [miss, setMiss] = useState<{ index: number; at: number } | null>(null);
  const [missCount, setMissCount] = useState(0);
  const finished = done.length === steps.length;

  function pick(index: number) {
    if (done.includes(index) || finished) return;
    if (index === done.length) {
      const next = [...done, index];
      setDone(next);
      setMiss(null);
      if (next.length === steps.length) onDone?.();
    } else {
      setMiss({ index, at: missCount + 1 });
      setMissCount((count) => count + 1);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">{title}</p>
      <ol className="grid gap-2">
        {shuffled.map((step) => {
          const position = done.indexOf(step.index);
          return (
            <li key={step.text}>
              <button
                type="button"
                onClick={() => pick(step.index)}
                className={cn(
                  "flex w-full items-start gap-3 rounded-lg border bg-card p-3 text-left text-sm transition-colors hover:bg-accent",
                  position >= 0 && "border-success/50 bg-emerald-50 dark:bg-emerald-950/30",
                  miss?.index === step.index && "animate-shake border-destructive",
                )}
                key={miss?.index === step.index ? miss.at : undefined}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums",
                    position >= 0 ? "border-success bg-success text-white" : "text-muted-foreground",
                  )}
                >
                  {position >= 0 ? position + 1 : "?"}
                </span>
                <span>
                  {step.text}
                  {position >= 0 && <span className="mt-1 block text-xs text-muted-foreground">{step.why}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {miss && !finished && (
        <p className="text-sm text-destructive" aria-live="polite">
          Not yet. Think about what has to happen before that.
        </p>
      )}
      {finished && (
        <div className="flex items-center justify-between gap-3">
          <p className="animate-rise text-sm font-semibold text-success">All in order.</p>
          <Button type="button" variant="ghost" size="sm" onClick={() => { setDone([]); setMiss(null); }}>
            <RotateCcw />
            Again
          </Button>
        </div>
      )}
    </div>
  );
}
