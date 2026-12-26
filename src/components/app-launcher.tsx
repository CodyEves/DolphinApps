import {
  BatteryCharging,
  BookOpenCheck,
  Bot,
  CalendarDays,
  ChevronDown,
  Clock,
  GraduationCap,
  Grid3X3,
  Home,
  MonitorPlay,
  Package,
  Settings,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useConvexAuth } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { Link, useLocation } from "react-router";

import { ModuleIconLens } from "@/components/hardware-ui";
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
  href: string;
  /** Sticker art in /public/art. The "All apps" entry uses its icon instead. */
  art?: string;
  titleKey?: "trainingTitle" | "partsTitle";
  title?: string;
  description: string;
  icon: LucideIcon;
  accent: "neutral" | "blue" | "red" | "green" | "amber";
  managementOnly?: boolean;
};

const apps: LauncherApp[] = [
  {
    href: "/",
    title: "All apps",
    description: "Home",
    icon: Home,
    accent: "neutral",
  },
  {
    href: "/dashboard",
    art: "/art/app-learning.webp",
    titleKey: "trainingTitle",
    description: "Skills, labs, badges",
    icon: GraduationCap,
    accent: "blue",
  },
  {
    href: "/shop",
    art: "/art/app-shop.webp",
    title: "Shop Attendance",
    description: "Sign-ins & hours",
    icon: Clock,
    accent: "neutral",
  },
  {
    href: "/tools",
    art: "/art/app-tools.webp",
    title: "Shop Tools",
    description: "Machine how-tos",
    icon: Wrench,
    accent: "red",
  },
  {
    href: "/parts",
    art: "/art/app-parts.webp",
    titleKey: "partsTitle",
    description: "Parts, BOMs, orders",
    icon: Package,
    accent: "neutral",
  },
  {
    href: "/robot",
    title: "Robot",
    description: "Progress, checks, tasks",
    icon: Bot,
    accent: "blue",
  },
  {
    href: "/batteries",
    art: "/art/app-batteries.webp",
    title: "Batteries",
    description: "Charge and health",
    icon: BatteryCharging,
    accent: "green",
  },
  {
    href: "/pit",
    title: "Pit Display",
    description: "Matches & checklist",
    icon: MonitorPlay,
    accent: "red",
  },
  {
    href: "/SOP",
    art: "/art/app-sop.webp",
    title: "SOP Book",
    description: "Team manual",
    icon: BookOpenCheck,
    accent: "neutral",
  },
  {
    href: "/interviews",
    art: "/art/app-interviews.webp",
    title: "Interviews",
    description: "Tryout schedule",
    icon: CalendarDays,
    accent: "amber",
    managementOnly: true,
  },
  {
    href: "/management",
    art: "/art/app-management.webp",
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

  if (href === "/robot") {
    return pathname.startsWith("/robot");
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
    !pathname.startsWith("/robot") &&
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
            className="group flex h-10 min-w-0 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-semibold text-white outline-none transition-colors hover:bg-white/10 focus-visible:ring-[3px] focus-visible:ring-white/50 data-[state=open]:bg-white/15"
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
        className="w-[calc(100vw-1.5rem)] max-w-[27rem] rounded-[22px] p-2.5 shadow-pop"
      >
        <div className="grid grid-cols-2 gap-1">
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
                  "group flex items-center gap-2.5 rounded-[16px] p-2 text-left outline-none transition-[background-color,transform] duration-200 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97]",
                  isActive && "bg-secondary",
                )}
              >
                {app.art ? (
                  <img
                    src={app.art}
                    alt=""
                    width={40}
                    height={40}
                    className="size-10 shrink-0 group-hover:animate-wiggle"
                  />
                ) : (
                  <ModuleIconLens icon={app.icon} accent={app.accent} size="sm" className="mx-0.5" />
                )}
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="truncate text-sm leading-5 font-semibold">{title}</span>
                  <span className="truncate text-xs leading-4 text-muted-foreground">{app.description}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
