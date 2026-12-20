import { useConvexAuth } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import {
  ArrowRight,
  BatteryCharging,
  BookOpenCheck,
  CalendarDays,
  Clock,
  GraduationCap,
  LogIn,
  Package,
  Settings,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link } from "react-router";

import {
  BraunGrille,
  HardwareFader,
  ModuleIconLens,
  OledDisplay,
  StatusLamp,
  StepLedStrip,
} from "@/components/hardware-ui";
import { TeamPlate, TeamSwitcher } from "@/components/team-plate";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useProgramView } from "@/hooks/use-program-view";
import { programMeta } from "@/lib/programs";
import { canOpenManagement } from "@/lib/role-access";
import { cn } from "@/lib/utils";
import { useEffectiveRole } from "@/providers/role-preview-provider";
import { api } from "@convex/_generated/api";

type AppTile = {
  code: string;
  title: string;
  href: string;
  icon: LucideIcon;
  accent: "neutral" | "blue" | "red" | "green" | "amber";
  ledState: "off" | "green" | "red" | "amber" | "blue";
  description: string;
};

function greeting(now = new Date()) {
  const hour = now.getHours();

  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";

  return "Good evening";
}

function firstName(profile: { firstName?: string; displayName?: string } | null | undefined) {
  const name = profile?.firstName?.trim() || profile?.displayName?.trim().split(/\s+/)[0];

  return name || null;
}

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" });

const cellStyles = {
  ready: "bg-[#22c55e]",
  in_robot: "bg-[#3b82f6]",
  needs_charge: "bg-[#f59e0b]",
  unknown: "bg-white/20",
  retired: "bg-white/15",
} as const;

export function HomePage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const {
    viewer,
    profile,
    activeProgramMeta,
    selectedProgram,
    availablePrograms,
    canSwitchPrograms,
    selectProgram,
  } = useProgramView();
  const effectiveRole = useEffectiveRole(viewer?.profile.role);
  const hasManagementAccess = canOpenManagement(effectiveRole);
  const isActive = profile?.status === "active";

  const learning = useQuery(api.learning.myLearning, isAuthenticated ? {} : "skip");
  const shop = useQuery(api.shopAttendance.currentShopSession, isAuthenticated ? {} : "skip");
  const myAttendance = useQuery(
    api.shopAttendance.myCurrentAttendance,
    isAuthenticated && isActive && effectiveRole !== "kiosk" ? {} : "skip",
  );
  const feed = useQuery(api.notifications.listMine, isAuthenticated ? {} : "skip");
  const batteries = useQuery(api.batteries.list, { program: selectedProgram });

  const name = firstName(profile);
  const signedOut = !isLoading && !isAuthenticated;
  const teamNumber = activeProgramMeta.teamNumber;

  const isShopOpen = Boolean(shop?.session);
  const isSignedInShop = Boolean(myAttendance);
  const activeBatteries = batteries?.filter((battery) => !battery.retired) ?? [];
  const readyBatteries = activeBatteries.filter((battery) => battery.state === "ready").length;
  const unreadCount = feed?.unreadCount ?? 0;

  const paths = learning?.paths ?? [];
  const focusPath = paths.find((path) => path._id === learning?.focusPathId) ?? paths[0];
  const nextSkill =
    focusPath?.skills.find((skill) => skill.status === "needs_work") ??
    focusPath?.skills.find((skill) => skill.status === null);
  const skillsDone = focusPath?.skills.filter((skill) => skill.status === "completed").length ?? 0;
  const skillsTotal = focusPath?.skills.length ?? 0;
  const skillsPercent = skillsTotal ? Math.round((skillsDone / skillsTotal) * 100) : 0;

  const canCheckIn = effectiveRole !== "kiosk" && isActive;
  const shopAction = !canCheckIn
    ? { label: "Open attendance", href: "/shop" }
    : !isShopOpen
      ? { label: "See hours", href: "/shop?tab=checkin" }
      : isSignedInShop
        ? { label: "Sign out", href: "/shop?tab=checkin" }
        : { label: "Sign in to shop", href: "/shop?tab=checkin" };

  const apps: AppTile[] = [
    {
      code: "01",
      title: activeProgramMeta.trainingTitle,
      href: "/dashboard",
      icon: GraduationCap,
      accent: "blue",
      ledState: nextSkill ? "blue" : "off",
      description: "Skills, interactive labs, and badges",
    },
    {
      code: "02",
      title: "Shop Attendance",
      href: "/shop",
      icon: Clock,
      accent: "neutral",
      ledState: isShopOpen ? "green" : "off",
      description: "Check in, live roster, and hours",
    },
    {
      code: "03",
      title: "Shop Tools",
      href: "/tools",
      icon: Wrench,
      accent: "red",
      ledState: "red",
      description: "Machine SOPs and badge interlocks",
    },
    {
      code: "04",
      title: activeProgramMeta.partsTitle,
      href: "/parts",
      icon: Package,
      accent: "neutral",
      ledState: "off",
      description: "BOMs, shop queue, and orders",
    },
    {
      code: "05",
      title: "Batteries",
      href: "/batteries",
      icon: BatteryCharging,
      accent: "green",
      ledState: readyBatteries > 0 ? "green" : "off",
      description: "12V Beak health and match cycles",
    },
    {
      code: "06",
      title: "SOP Book",
      href: "/SOP",
      icon: BookOpenCheck,
      accent: "neutral",
      ledState: "off",
      description: "Operating handbook by subteam",
    },
    ...(hasManagementAccess
      ? [
          {
            code: "07",
            title: "Interviews",
            href: "/interviews",
            icon: CalendarDays,
            accent: "amber" as const,
            ledState: "amber" as const,
            description: "Tryout board and mentor slots",
          },
          {
            code: "08",
            title: "Management",
            href: "/management",
            icon: Settings,
            accent: "neutral" as const,
            ledState: unreadCount > 0 ? ("red" as const) : ("off" as const),
            description: "People, reviews, and badge admin",
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-[75rem] px-4 py-6 sm:px-6 sm:py-9">
      {/* Main OP-XY Obsidian / Braun Atelier Hardware Console */}
      <div className="chassis-panel overflow-hidden rounded-[20px]">
        {/* Top Machined Bezel Strip */}
        <div className="chassis-seam flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4 sm:px-7">
          <div className="flex flex-wrap items-center gap-3">
            {canSwitchPrograms && availablePrograms.length > 1 ? (
              <TeamSwitcher
                size="md"
                options={availablePrograms.map((program) => ({
                  value: program,
                  teamNumber: programMeta[program].teamNumber,
                }))}
                value={selectedProgram}
                onChange={selectProgram}
              />
            ) : signedOut ? (
              <div className="flex items-center gap-1.5" aria-hidden>
                <TeamPlate number="5199" size="md" />
                <TeamPlate number="9271" size="md" muted />
              </div>
            ) : (
              <TeamPlate number={teamNumber} size="md" />
            )}

            <div className="flex items-center gap-2 font-mono text-xs tracking-[0.06em] text-muted-foreground uppercase">
              <span className="font-semibold text-foreground">Dolphin Apps</span>
              <span aria-hidden>/</span>
              <span>OPS CONSOLE</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <BraunGrille className="hidden h-6 w-28 rounded-[4px] md:block" />
            <div className="milled-recess flex items-center gap-2 rounded-full px-3 py-1">
              <StatusLamp state={isShopOpen ? "green" : "off"} size="xs" />
              <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-foreground/85 uppercase">
                {signedOut ? `FRC ${teamNumber}` : isShopOpen ? "Shop Open" : "Shop Standby"}
              </span>
            </div>
          </div>
        </div>

        {/* Console Instrument Deck */}
        <div className="space-y-6 p-5 sm:p-7">
          <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
            {/* Left: Recessed Obsidian Glass OLED Telemetry Screen */}
            <OledDisplay className="p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-mono text-[11px] tracking-[0.08em] text-white/45 uppercase">
                      {signedOut ? "FRC 5199 · 9271 OPERATIONS" : dateFormat.format(new Date())}
                    </p>
                    <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[1.875rem]">
                      {signedOut
                        ? "Robot Dolphins team apps"
                        : name
                          ? `${greeting()}, ${name}`
                          : greeting()}
                    </h1>
                  </div>
                  <span className="rounded-[5px] border border-white/12 bg-white/6 px-2 py-1 font-mono text-[11px] font-medium text-[#60a5fa] tabular-nums">
                    TEAM {teamNumber}
                  </span>
                </div>

                {/* 3 Live Telemetry Counters Inside the OLED Glass */}
                <div
                  className={cn(
                    "grid gap-4 border-t border-white/10 pt-4",
                    signedOut ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-3",
                  )}
                >
                  {!signedOut && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.07em] text-white/45 uppercase">
                        <StatusLamp state={isShopOpen ? "green" : "off"} size="xs" />
                        <span>Shop</span>
                      </div>
                      {shop === undefined ? (
                        <Skeleton className="h-7 w-14 bg-white/10" />
                      ) : (
                        <>
                          <p className="font-mono text-2xl font-semibold text-white tabular-nums">
                            {isShopOpen ? String(shop.openCount).padStart(2, "0") : "00"}
                          </p>
                          <p className="truncate text-xs text-white/55">
                            {!isShopOpen
                              ? "Closed"
                              : isSignedInShop && myAttendance
                                ? `In ${timeFormat.format(myAttendance.signInAt)}`
                                : "On floor"}
                          </p>
                          <Link
                            to={shopAction.href}
                            className="inline-flex items-center gap-1 pt-0.5 font-mono text-[11px] text-[#60a5fa] hover:underline"
                          >
                            {shopAction.label}
                            <ArrowRight className="size-3" aria-hidden />
                          </Link>
                        </>
                      )}
                    </div>
                  )}

                  <div className="space-y-1">
                    <div className="font-mono text-[10.5px] tracking-[0.07em] text-white/45 uppercase">
                      12V Fleet
                    </div>
                    {batteries === undefined ? (
                      <Skeleton className="h-7 w-16 bg-white/10" />
                    ) : activeBatteries.length === 0 ? (
                      <>
                        <p className="font-mono text-2xl font-semibold text-white/75 tabular-nums">--</p>
                        <Link
                          to="/batteries"
                          className="inline-flex items-center gap-1 pt-0.5 font-mono text-[11px] text-[#60a5fa] hover:underline"
                        >
                          Set up fleet
                          <ArrowRight className="size-3" aria-hidden />
                        </Link>
                      </>
                    ) : (
                      <>
                        <p className="font-mono text-2xl font-semibold text-[#34d399] tabular-nums">
                          {readyBatteries}
                          <span className="text-sm text-white/40">/{activeBatteries.length}</span>
                        </p>
                        <ul className="flex h-4 items-end gap-[3px] pt-0.5" aria-label="Battery charge states">
                          {activeBatteries.slice(0, 16).map((battery, index) => (
                            <li
                              key={battery._id}
                              title={`${battery.displayName}: ${battery.state.replace("_", " ")}`}
                              className="relative h-3.5 w-1.5 overflow-hidden rounded-[1px] bg-white/12"
                            >
                              <span
                                className={cn("absolute inset-0 origin-bottom animate-cell", cellStyles[battery.state])}
                                style={{ animationDelay: `${index * 28}ms` }}
                              />
                            </li>
                          ))}
                        </ul>
                        <Link
                          to="/batteries"
                          className="inline-flex items-center gap-1 pt-0.5 font-mono text-[11px] text-[#60a5fa] hover:underline"
                        >
                          Batteries
                          <ArrowRight className="size-3" aria-hidden />
                        </Link>
                      </>
                    )}
                  </div>

                  {!signedOut ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.07em] text-white/45 uppercase">
                        <StatusLamp state={unreadCount > 0 ? "red" : "green"} size="xs" />
                        <span>Queue</span>
                      </div>
                      {feed === undefined ? (
                        <Skeleton className="h-7 w-14 bg-white/10" />
                      ) : (
                        <>
                          <p
                            className={cn(
                              "font-mono text-2xl font-semibold tabular-nums",
                              unreadCount > 0 ? "text-[#f87171]" : "text-white",
                            )}
                          >
                            {unreadCount > 99 ? "99+" : String(unreadCount).padStart(2, "0")}
                          </p>
                          <p className="truncate text-xs text-white/55">
                            {unreadCount === 0 ? "All clear" : feed.notifications[0]?.title ?? "Waiting"}
                          </p>
                          {feed.canReview && unreadCount > 0 && (
                            <Link
                              to="/management/reviews"
                              className="inline-flex items-center gap-1 pt-0.5 font-mono text-[11px] text-[#f87171] hover:underline"
                            >
                              Reviews
                              <ArrowRight className="size-3" aria-hidden />
                            </Link>
                          )}
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col justify-between gap-2">
                      <div className="font-mono text-[10.5px] tracking-[0.07em] text-white/45 uppercase">
                        Team Access
                      </div>
                      <p className="text-xs leading-relaxed text-white/65">
                        Sign in to check shop hours, skill sign-offs, and tool locks.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </OledDisplay>

            {/* Right: Recessed Active Track / Sign-In Tactile Unit */}
            <div className="milled-recess flex flex-col justify-between gap-4 rounded-[12px] p-5">
              {signedOut ? (
                <>
                  <div className="flex items-center gap-4">
                    <img
                      src="/robot-dolphins-error.png"
                      alt="Robot Dolphins from Outer Space logo"
                      width={60}
                      height={60}
                      className="size-15 shrink-0 rounded-[12px] border border-white/15 shadow-md"
                    />
                    <div className="min-w-0 space-y-1">
                      <p className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                        Operator Access
                      </p>
                      <h2 className="text-lg font-semibold leading-snug">
                        Sign in with Slack or team ID
                      </h2>
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Training paths, shop attendance, badge-reader tool interlocks, robot BOMs, and 12V battery tracking for 5199 &amp; 9271.
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <Button asChild size="lg" className="te-key-red border-0">
                      <Link to="/auth">
                        <LogIn />
                        Sign in
                      </Link>
                    </Button>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      TEAMS 5199 · 9271
                    </span>
                  </div>
                </>
              ) : learning === undefined ? (
                <div className="space-y-3" aria-busy>
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-7 w-4/5" />
                  <Skeleton className="h-4 w-full" />
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="font-mono text-[11px] tracking-[0.07em] text-muted-foreground uppercase">
                        {nextSkill ? "Active Track" : "Learning"}
                        {focusPath ? ` · ${focusPath.title}` : ""}
                      </p>
                      <h2 className="text-lg font-semibold leading-snug">
                        {nextSkill
                          ? nextSkill.title
                          : skillsTotal === 0
                            ? "No skills published yet"
                            : "Path complete"}
                      </h2>
                      {nextSkill?.stage && (
                        <p className="text-xs text-muted-foreground">{nextSkill.stage}</p>
                      )}
                    </div>
                    <Button asChild size="sm" className="te-key-red shrink-0 border-0">
                      <Link to={nextSkill ? `/training/skills/${nextSkill._id}` : "/training"}>
                        {nextSkill ? "Open" : "Paths"}
                        <ArrowRight className="size-3.5" />
                      </Link>
                    </Button>
                  </div>

                  {skillsTotal > 0 && (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
                        <span>PATH PROGRESS</span>
                        <span>
                          {skillsDone}/{skillsTotal} · {skillsPercent}%
                        </span>
                      </div>
                      <HardwareFader
                        percent={skillsPercent}
                        label={`${skillsDone} of ${skillsTotal} skills done`}
                      />
                      <StepLedStrip percent={skillsPercent} steps={10} className="pt-0.5" />
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Main 6 (or 8) Tactile Module Keycaps — each with a crisp icon graphic */}
          <section aria-labelledby="apps-heading" className="space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="apps-heading"
                className="font-mono text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase"
              >
                Operations Modules
              </h2>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {String(apps.length).padStart(2, "0")} KEYS
              </span>
            </div>

            <ul
              className={cn(
                "grid grid-cols-2 gap-3 sm:grid-cols-3",
                apps.length > 6 ? "lg:grid-cols-4" : "lg:grid-cols-3",
              )}
            >
              {apps.map((app) => (
                <li key={app.href}>
                  <Link
                    to={app.href}
                    className="te-key group flex h-full flex-col justify-between gap-4 rounded-[12px] p-4 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <ModuleIconLens
                        icon={app.icon}
                        accent={app.accent}
                        className="transition-transform duration-150 group-hover:scale-[1.04]"
                      />
                      <div className="flex flex-col items-end gap-1.5">
                        <span className="font-mono text-[11px] font-medium text-muted-foreground">
                          {app.code}
                        </span>
                        <StatusLamp state={app.ledState} size="xs" />
                      </div>
                    </div>

                    <div className="min-w-0 space-y-0.5">
                      <span className="flex items-center justify-between gap-1.5 font-heading text-[15px] leading-5 font-semibold text-foreground">
                        <span className="truncate">{app.title}</span>
                        <ArrowRight
                          className="size-3.5 shrink-0 text-muted-foreground opacity-50 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-foreground group-hover:opacity-100"
                          aria-hidden
                        />
                      </span>
                      <span className="block text-xs leading-4.5 text-muted-foreground">
                        {app.description}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
