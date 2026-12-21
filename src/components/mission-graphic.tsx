import {
  Award,
  CircuitBoard,
  ClipboardCheck,
  Rocket,
  type LucideIcon,
} from "lucide-react";

import {
  BraunGrille,
  ModuleIconLens,
  OledDisplay,
  StatusLamp,
} from "@/components/hardware-ui";
import { cn } from "@/lib/utils";

type MissionGraphicVariant = "learning" | "team" | "track" | "celebration";

const variantConfig: Record<
  MissionGraphicVariant,
  {
    icon: LucideIcon;
    accent: "blue" | "red" | "green" | "amber";
    badge: string;
    subtitle: string;
    ledState: "blue" | "green" | "amber";
  }
> = {
  learning: {
    icon: Rocket,
    accent: "blue",
    badge: "CHECKLIST",
    subtitle: "Skills & training",
    ledState: "blue",
  },
  team: {
    icon: ClipboardCheck,
    accent: "blue",
    badge: "TEAM OPS",
    subtitle: "Progress & readiness",
    ledState: "blue",
  },
  track: {
    icon: CircuitBoard,
    accent: "amber",
    badge: "SKILL PATH",
    subtitle: "Hands-on engineering",
    ledState: "amber",
  },
  celebration: {
    icon: Award,
    accent: "green",
    badge: "COMPLETE",
    subtitle: "Track verified",
    ledState: "green",
  },
};

export function MissionGraphic({
  variant = "learning",
  className,
}: {
  variant?: MissionGraphicVariant;
  className?: string;
}) {
  const config = variantConfig[variant];

  return (
    <div
      aria-hidden="true"
      className={cn(
        "chassis-panel hidden min-h-44 flex-col justify-between gap-4 overflow-hidden rounded-[16px] p-4 lg:flex",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <StatusLamp state={config.ledState} size="xs" />
          <span className="font-mono text-[10.5px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
            {config.badge}
          </span>
        </div>
        <BraunGrille className="h-4 w-16 rounded-[3px]" />
      </div>

      <OledDisplay className="flex items-center gap-3.5 p-3.5">
        <ModuleIconLens icon={config.icon} accent={config.accent} size="sm" />
        <div className="min-w-0">
          <p className="font-mono text-[10px] tracking-[0.08em] text-white/45 uppercase">
            STATUS
          </p>
          <p className="truncate text-sm font-semibold text-white">{config.subtitle}</p>
        </div>
      </OledDisplay>
    </div>
  );
}
