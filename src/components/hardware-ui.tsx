import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Tiny recessed physical LED indicator — modeled after OP-XY & Braun Atelier
 * status lamps.
 */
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
        state === "green" &&
          "bg-[#22c55e] shadow-[0_0_8px_rgb(34_197_94/0.7),inset_0_1px_1px_rgb(255_255_255/0.75)] ring-1 ring-emerald-950/40",
        state === "red" &&
          "bg-[#e12d39] shadow-[0_0_8px_rgb(225_45_57/0.7),inset_0_1px_1px_rgb(255_255_255/0.65)] ring-1 ring-rose-950/40",
        state === "amber" &&
          "bg-[#f59e0b] shadow-[0_0_8px_rgb(245_158_11/0.65),inset_0_1px_1px_rgb(255_255_255/0.7)] ring-1 ring-amber-950/40",
        state === "blue" &&
          "bg-[#3b82f6] shadow-[0_0_8px_rgb(59_130_246/0.7),inset_0_1px_1px_rgb(255_255_255/0.65)] ring-1 ring-blue-950/40",
        state === "off" &&
          "bg-[#7c808a]/35 shadow-[inset_0_1px_1.5px_rgb(0_0_0/0.45)] ring-1 ring-black/15 dark:bg-white/12 dark:ring-black/60",
        className,
      )}
    />
  );
}

/**
 * Braun / Dieter Rams perforated acoustic grille block.
 */
export function BraunGrille({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("braun-grille select-none", className)} />;
}

/**
 * Recessed dark-glass OLED telemetry display housing (OP-XY / Field aesthetic).
 */
export function OledDisplay({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("oled-screen relative overflow-hidden rounded-[12px]", className)}>
      {/* Subtle diagonal glass reflection */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(124deg,rgb(255_255_255/0.065)_0%,rgb(255_255_255/0.02)_33%,transparent_33.5%)]"
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

/**
 * Physical Teenage Engineering / Braun linear fader progress rail with a
 * machined thumb cap riding inside a milled slot.
 */
export function HardwareFader({
  percent,
  label,
  tone = "blue",
  className,
}: {
  percent: number;
  label: string;
  tone?: "blue" | "red" | "green";
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-label={label}
      className={cn("relative flex h-6 items-center", className)}
    >
      <div className="milled-recess relative h-2 w-full overflow-hidden rounded-full">
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500",
            tone === "red"
              ? "bg-[#e03440]"
              : tone === "green"
                ? "bg-[#22c55e]"
                : "bg-[#2563eb] dark:bg-[#3b82f6]",
          )}
          style={{ width: `${clamped}%` }}
        />
      </div>

      {/* Physical machined thumb cap */}
      <span
        aria-hidden="true"
        className="te-key pointer-events-none absolute top-1/2 flex h-5 w-3.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[3px]"
        style={{ left: `clamp(7px, ${clamped}%, calc(100% - 7px))` }}
      >
        <span
          className={cn(
            "h-2.5 w-[2px] rounded-full",
            tone === "red"
              ? "bg-[#e03440]"
              : tone === "green"
                ? "bg-[#22c55e]"
                : "bg-[#16478e] dark:bg-[#60a5fa]",
          )}
        />
      </span>
    </div>
  );
}

/**
 * OP-XY step-sequencer LED pip row for clean hardware progress readouts.
 */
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
    <div aria-hidden="true" className={cn("flex items-center justify-between gap-1.5", className)}>
      {Array.from({ length: steps }).map((_, index) => {
        const isHead = litCount > 0 && litCount < steps && index === litCount - 1;
        const isLit = index < litCount;

        return (
          <StatusLamp
            key={index}
            size="xs"
            state={isHead ? "red" : isLit ? "blue" : "off"}
          />
        );
      })}
    </div>
  );
}

/**
 * Crisp backlit/machined icon graphic lens mounted on each main App keycap.
 * Tactile, physical, high-contrast — zero wireframe clutter.
 */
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
        "relative grid shrink-0 place-items-center overflow-hidden rounded-[10px] border transition-all duration-150",
        size === "sm" ? "size-9 rounded-[8px]" : "size-11 rounded-[10px]",
        accent === "blue" &&
          "border-[#235cb0] bg-gradient-to-b from-[#1d54a4] to-[#133b77] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.28),0_2px_6px_rgb(22_71_142/0.35)]",
        accent === "red" &&
          "border-[#b81f2a] bg-gradient-to-b from-[#df3642] to-[#b51d28] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.28),0_2px_6px_rgb(212_42_54/0.35)]",
        accent === "green" &&
          "border-[#167339] bg-gradient-to-b from-[#1f964a] to-[#136631] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_2px_6px_rgb(22_128_60/0.35)]",
        accent === "amber" &&
          "border-[#b45309] bg-gradient-to-b from-[#d97706] to-[#a14d08] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_2px_6px_rgb(217_119_6/0.32)]",
        accent === "neutral" &&
          "border-black/15 bg-gradient-to-b from-[#343844] to-[#22252e] text-[#f1f2f5] shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_2px_5px_rgb(0_0_0/0.28)] dark:border-white/12 dark:from-[#2d323e] dark:to-[#1f232c]",
        className,
      )}
    >
      <Icon
        className={cn(size === "sm" ? "size-4" : "size-5", "drop-shadow-[0_1px_1px_rgb(0_0_0/0.35)]")}
        strokeWidth={1.9}
      />
    </span>
  );
}

/**
 * Machined anodized metal encoder disc / token for Badges.
 * Earned badges feature a gleaming brushed aluminum collar + anodized cap +
 * 12-o'clock encoder pip; unearned badges sit as recessed milled empty wells.
 */
export function EncoderBadgeToken({
  icon: Icon,
  earned,
  accent = "blue",
  className,
}: {
  icon: LucideIcon;
  earned: boolean;
  accent?: "blue" | "red" | "green" | "amber";
  className?: string;
}) {
  if (!earned) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          "milled-recess relative grid size-16 shrink-0 place-items-center rounded-full text-muted-foreground/50",
          className,
        )}
      >
        <div className="grid size-11 place-items-center rounded-full border border-dashed border-foreground/15">
          <Icon className="size-5" strokeWidth={1.6} />
        </div>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={cn(
        "anodized-disc relative grid size-16 shrink-0 place-items-center rounded-full p-[5px]",
        className,
      )}
    >
      <div
        className={cn(
          "relative grid size-full place-items-center rounded-full text-white shadow-[inset_0_2px_4px_rgb(255_255_255/0.25),inset_0_-2px_5px_rgb(0_0_0/0.5)]",
          accent === "red"
            ? "bg-gradient-to-b from-[#df3642] to-[#b51d28]"
            : accent === "green"
              ? "bg-gradient-to-b from-[#1f964a] to-[#136931]"
              : accent === "amber"
                ? "bg-gradient-to-b from-[#d97706] to-[#a85507]"
                : "bg-gradient-to-b from-[#1d54a4] to-[#113770]",
        )}
      >
        <Icon className="size-5 drop-shadow-[0_1px_1px_rgb(0_0_0/0.45)]" strokeWidth={2} />
        <span className="absolute top-1.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-white/85" />
      </div>
    </div>
  );
}
