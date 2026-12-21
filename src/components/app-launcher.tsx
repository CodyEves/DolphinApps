import {
  BatteryCharging,
  BookOpenCheck,
  CalendarDays,
  ChevronDown,
  Clock,
  GraduationCap,
  Grid3X3,
  Home,
  Package,
  Settings,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useConvexAuth } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { Link, useLocation } from "react-router";

import { ModuleIconLens, StatusLamp } from "@/components/hardware-ui";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useProgramView } from "@/hooks/use-program-view";
import { canOpenManagement } from "@/lib/role-access";
import { useEffectiveRole } from "@/providers/role-preview-provider";
import { cn } from "@/lib/utils";
import { api } from "@convex/_generated/api";

type AppLauncherProps = {
  collapsed?: boolean;
  /** Top-bar style: a ghost button reading "Apps" (icon only on small screens). */
  labelled?: boolean;
  onSelect?: () => void;
};

type LauncherApp = {
  code: string;
  href: string;
  titleKey?: "trainingTitle" | "partsTitle";
  title?: string;
  description: string;
  icon: LucideIcon;
  accent: "neutral" | "blue" | "red" | "green" | "amber";
  managementOnly?: boolean;
};

const apps: LauncherApp[] = [
  {
    code: "00",
    href: "/",
    title: "All apps",
    description: "Console & modules",
    icon: Home,
    accent: "neutral",
  },
  {
    code: "01",
    href: "/dashboard",
    titleKey: "trainingTitle",
    description: "Skills, labs, badges",
    icon: GraduationCap,
    accent: "blue",
  },
  {
    code: "02",
    href: "/shop",
    title: "Shop Attendance",
    description: "Sign-ins & hours",
    icon: Clock,
    accent: "neutral",
  },
  {
    code: "03",
    href: "/tools",
    title: "Shop Tools",
    description: "SOPs & badge locks",
    icon: Wrench,
    accent: "red",
  },
  {
    code: "04",
    href: "/parts",
    titleKey: "partsTitle",
    description: "Parts, BOMs, orders",
    icon: Package,
    accent: "neutral",
  },
  {
    code: "05",
    href: "/batteries",
    title: "Batteries",
    description: "12V Beak & cycles",
    icon: BatteryCharging,
    accent: "green",
  },
  {
    code: "06",
    href: "/SOP",
    title: "SOP Book",
    description: "Team manual",
    icon: BookOpenCheck,
    accent: "neutral",
  },
  {
    code: "07",
    href: "/interviews",
    title: "Interviews",
    description: "Tryout schedule",
    icon: CalendarDays,
    accent: "amber",
    managementOnly: true,
  },
  {
    code: "08",
    href: "/management",
    titleKey: "trainingTitle",
    title: "Management",
    description: "Reviews & admin",
    icon: Settings,
    accent: "neutral",
    managementOnly: true,
  },
];

function isActiveApp(pathname: string, href: string) {
  if (href === "/") {
    return pathname === "/";
  }

  if (href === "/management") {
    return pathname.startsWith("/management") || pathname.startsWith("/admin");
  }

  if (href === "/parts") {
    return pathname.startsWith("/parts");
  }

  if (href === "/tools") {
    return pathname.startsWith("/tools");
  }

  if (href === "/shop") {
    return pathname.startsWith("/shop");
  }

  if (href === "/batteries") {
    return pathname.startsWith("/batteries");
  }

  if (href === "/interviews") {
    return pathname.startsWith("/interviews");
  }

  if (href === "/SOP") {
    return pathname.toLowerCase().startsWith("/sop");
  }

  return (
    pathname !== "/" &&
    !pathname.startsWith("/batteries") &&
    !pathname.startsWith("/interviews") &&
    !pathname.toLowerCase().startsWith("/sop") &&
    !pathname.startsWith("/parts") &&
    !pathname.startsWith("/shop") &&
    !pathname.startsWith("/auth") &&
    !pathname.startsWith("/tools") &&
    !pathname.startsWith("/management") &&
    !pathname.startsWith("/admin")
  );
}

export function AppLauncher({ collapsed = false, labelled = false, onSelect }: AppLauncherProps) {
  const location = useLocation();
  const { isAuthenticated } = useConvexAuth();
  const viewer = useQuery(api.profiles.viewer, isAuthenticated ? {} : "skip");
  const effectiveRole = useEffectiveRole(viewer?.profile.role);
  const { activeProgramMeta } = useProgramView();
  const visibleApps =
    effectiveRole === "kiosk"
      ? apps
          .filter((app) => app.href === "/shop")
          .map((app) => ({
            ...app,
            href: "/shop/display",
            description: "Display code",
          }))
      : apps.filter((app) => !app.managementOnly || canOpenManagement(effectiveRole));
  const activeApp =
    visibleApps.find((app) => isActiveApp(location.pathname, app.href)) ?? visibleApps[0];
  const activeAppName = activeApp.title ?? activeProgramMeta[activeApp.titleKey ?? "trainingTitle"];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {labelled ? (
          <button
            type="button"
            className="group flex h-10 min-w-0 items-center gap-1.5 rounded-[8px] px-2.5 text-[15px] font-semibold text-white outline-none transition-colors hover:bg-white/10 focus-visible:ring-[3px] focus-visible:ring-white/50 data-[state=open]:bg-white/15"
            aria-label={`Current app: ${activeAppName}. Switch app`}
          >
            <span className="truncate">{activeAppName}</span>
            <ChevronDown className="size-4 shrink-0 text-white/65 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
          </button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            className={cn(
              "h-12 justify-start gap-2 px-0 hover:bg-transparent",
              collapsed && "size-10 justify-center p-0",
            )}
            aria-label="Open Dolphin apps"
          >
            <span className="flex size-9 items-center justify-center rounded-lg border bg-card text-foreground">
              <Grid3X3 className="size-4" />
            </span>
            {!collapsed && (
              <span className="min-w-0 text-left">
                <span className="block truncate text-sm font-semibold">
                  {activeAppName}
                </span>
                <span className="block truncate text-xs font-normal text-muted-foreground">
                  Apps
                </span>
              </span>
            )}
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={8}
        className="chassis-panel w-[calc(100vw-1.5rem)] max-w-[27rem] rounded-xl p-2.5 shadow-pop"
      >
        <div className="mb-2 flex items-center justify-between border-b border-border/80 px-2 pb-2 font-mono text-[10.5px] tracking-[0.08em] text-muted-foreground uppercase">
          <span>Module Selector</span>
          <span>Team {activeProgramMeta.teamNumber}</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {visibleApps.map((app) => {
            const isActive = isActiveApp(location.pathname, app.href);
            const title = app.title ?? activeProgramMeta[app.titleKey ?? "trainingTitle"];

            return (
              <Link
                key={app.href}
                to={app.href}
                onClick={onSelect}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "te-key group flex items-center gap-2.5 rounded-[10px] p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  isActive && "ring-1 ring-primary/50",
                )}
              >
                <ModuleIconLens icon={app.icon} accent={app.accent} size="sm" />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="flex items-center justify-between gap-1">
                    <span className="truncate text-[13.5px] font-semibold leading-4.5">
                      {title}
                    </span>
                    <StatusLamp state={isActive ? "red" : "off"} size="xs" />
                  </span>
                  <span className="truncate text-[11.5px] leading-4 text-muted-foreground">
                    {app.description}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
