import { Rocket, type LucideIcon } from "lucide-react";
import type * as React from "react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/*
 * Small shared pieces of the Dolphin Apps look. The component names date from
 * the earlier "hardware console" design and are used on most pages, so the
 * names stay; what they draw is the current look.
 */

/** A status dot. Green, red, amber and blue mean something is live; "off" is idle. */
export function StatusLamp({
  state = "off",
  size = "sm",
  className,
}: {
  state?: "off" | "green" | "red" | "amber" | "blue";
  size?: "xs" | "sm";
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block shrink-0 rounded-full",
        size === "xs" ? "size-2" : "size-2.5",
        state === "green" && "bg-[#22c55e] text-[#22c55e] motion-safe:animate-[ping-soft_2.4s_ease-out_infinite]",
        state === "red" && "bg-[#e23945] text-[#e23945]",
        state === "amber" && "bg-[#f5a524] text-[#f5a524]",
        state === "blue" && "bg-[#3b82f6] text-[#3b82f6]",
        state === "off" && "bg-foreground/15",
        className,
      )}
    />
  );
}

/**
 * The blue panel that holds a page's headline numbers. White text on Dolphin
 * Blue with a few stars, like looking out of the rocket.
 */
export function OledDisplay({
  children,
  className,
  ...props
}: {
  children: ReactNode;
  className?: string;
} & Omit<React.ComponentProps<"div">, "children" | "className">) {
  return (
    <div className={cn("oled-screen relative overflow-hidden rounded-[20px]", className)} {...props}>
      <div aria-hidden="true" className="starfield pointer-events-none absolute inset-0 opacity-40" />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

/**
 * Progress as a flight: the bar fills behind a little rocket. Use for "how far
 * along am I" (a learning path, a badge set), not for loading.
 */
export function HardwareFader({
  percent,
  label,
  tone = "blue",
  surface = "default",
  className,
}: {
  percent: number;
  label: string;
  tone?: "blue" | "red" | "green";
  /** "brand" is for a bar sitting on a Dolphin Blue panel. */
  surface?: "default" | "brand";
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const done = clamped >= 100;
  const onBrand = surface === "brand";

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-label={label}
      className={cn("relative flex h-7 items-center", className)}
    >
      <div className={cn("relative h-2.5 w-full overflow-hidden rounded-full", onBrand ? "bg-white/20" : "bg-foreground/10")}>
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-700 ease-[cubic-bezier(0.2,0.9,0.25,1)]",
            done
              ? "bg-brand-star"
              : onBrand
                ? "bg-white"
                : tone === "red"
                  ? "bg-cta"
                  : tone === "green"
                    ? "bg-[#22c55e]"
                    : "bg-[#2f6fd0] dark:bg-[#5c9bf2]",
          )}
          style={{ width: `${clamped}%` }}
        />
      </div>

      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute top-1/2 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 shadow-[0_4px_10px_-3px_rgb(15_45_100/0.5)] transition-[left] duration-700 ease-[cubic-bezier(0.2,0.9,0.25,1)]",
          onBrand ? "border-[#16478e]" : "border-white dark:border-[#0d2145]",
          done
            ? "bg-brand-star text-[#5a3d00]"
            : onBrand
              ? "bg-white text-[#16478e]"
              : tone === "red"
                ? "bg-cta text-white"
                : "bg-[#16478e] text-white",
        )}
        style={{ left: `clamp(14px, ${clamped}%, calc(100% - 14px))` }}
      >
        <Rocket className="size-3.5 rotate-45" strokeWidth={2.4} />
      </span>
    </div>
  );
}

/** A row of step dots under a progress bar: filled, the one in flight, and to go. */
export function StepLedStrip({
  percent,
  steps = 10,
  className,
}: {
  percent: number;
  steps?: number;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const litCount = Math.round((clamped / 100) * steps);

  return (
    <div aria-hidden="true" className={cn("flex items-center gap-1", className)}>
      {Array.from({ length: steps }).map((_, index) => {
        const isHead = litCount > 0 && litCount < steps && index === litCount - 1;
        const isLit = index < litCount;

        return (
          <span
            key={index}
            className={cn(
              "h-1.5 flex-1 rounded-full",
              isHead ? "bg-cta" : isLit ? "bg-[#2f6fd0] dark:bg-[#5c9bf2]" : "bg-foreground/10",
            )}
          />
        );
      })}
    </div>
  );
}

/** A soft tinted icon chip for an app or a section. */
export function ModuleIconLens({
  icon: Icon,
  accent = "neutral",
  size = "md",
  className,
}: {
  icon: LucideIcon;
  accent?: "neutral" | "blue" | "red" | "green" | "amber";
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid shrink-0 place-items-center transition-transform duration-200",
        size === "sm" ? "size-9 rounded-[11px]" : "size-11 rounded-[14px]",
        accent === "blue" && "bg-[#dfeafb] text-[#16478e] dark:bg-[#5c9bf2]/18 dark:text-[#9cc4ff]",
        accent === "red" && "bg-[#fde3e5] text-[#c1222e] dark:bg-[#e23945]/18 dark:text-[#ff8f97]",
        accent === "green" && "bg-[#daf4e5] text-[#0f7743] dark:bg-[#3fd68f]/16 dark:text-[#6fe3ac]",
        accent === "amber" && "bg-[#ffefc7] text-[#8f5400] dark:bg-[#ffb238]/16 dark:text-[#ffc970]",
        accent === "neutral" && "bg-[#e6edf8] text-[#2b426d] dark:bg-white/10 dark:text-[#cfdcf3]",
        className,
      )}
    >
      <Icon className={size === "sm" ? "size-[18px]" : "size-[22px]"} strokeWidth={2.1} />
    </span>
  );
}

/**
 * A badge medal. Earned badges get a gold rim and a coloured face; badges you
 * haven't earned yet are an empty dashed ring.
 */
export function EncoderBadgeToken({
  icon: Icon,
  earned,
  accent = "blue",
  size = "md",
  className,
}: {
  icon: LucideIcon;
  earned: boolean;
  accent?: "blue" | "red" | "green" | "amber";
  size?: "md" | "lg";
  className?: string;
}) {
  const box = size === "lg" ? "size-24" : "size-16";
  const glyph = size === "lg" ? "size-9" : "size-6";

  if (!earned) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          "relative grid shrink-0 place-items-center rounded-full border-2 border-dashed border-foreground/15 text-muted-foreground/55",
          box,
          className,
        )}
      >
        <Icon className={glyph} strokeWidth={1.7} />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={cn(
        "anodized-disc relative grid shrink-0 place-items-center rounded-full",
        size === "lg" ? "p-[7px]" : "p-[5px]",
        box,
        className,
      )}
    >
      <div
        className={cn(
          "relative grid size-full place-items-center rounded-full text-white shadow-[inset_0_-3px_0_rgb(0_0_0/0.16)]",
          accent === "red"
            ? "bg-[#d42a36]"
            : accent === "green"
              ? "bg-[#15914f]"
              : accent === "amber"
                ? "bg-[#e08a00]"
                : "bg-[#16478e]",
        )}
      >
        <Icon className={glyph} strokeWidth={2.1} />
      </div>
    </div>
  );
}
