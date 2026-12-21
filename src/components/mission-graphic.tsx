import {
  Award,
  CircuitBoard,
  ClipboardCheck,
  Rocket,
  type LucideIcon,
} from "lucide-react";

import {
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
          <span className="text-xs font-medium text-muted-foreground">
            {config.badge}
          </span>
        </div>
      </div>

      <OledDisplay className="flex items-center gap-3.5 p-3.5">
        <ModuleIconLens icon={config.icon} accent={config.accent} size="sm" />
        <div className="min-w-0">
          <p className="text-xs text-white/45 font-medium">
            STATUS
          </p>
          <p className="truncate text-sm font-semibold text-white">{config.subtitle}</p>
        </div>
      </OledDisplay>
    </div>
  );
}
