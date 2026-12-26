import { useConvexAuth } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { ArrowRight, BatteryCharging, Bell, LogIn } from "lucide-react";
import type { CSSProperties } from "react";
import { Link } from "react-router";

import { HardwareFader } from "@/components/hardware-ui";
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
  title: string;
  href: string;
  /** Sticker art in /public/art. */
  art: string;
  /** A live marker, shown only when there is something to say. */
  note?: { text: string; tone: "live" | "alert" };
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

/** A four-point sparkle. Purely decorative. */
function Sparkle({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("absolute motion-safe:animate-twinkle", className)} style={style}>
      <path
        fill="currentColor"
        d="M12 0c.9 6.300 5.100 10.800 12 12-6.900 1.200-11.100 5.700-12 12-.9-6.300-5.100-10.800-12-12 6.900-1.200 11.100-5.700 12-12Z"
      />
    </svg>
  );
}

/** A small link in the hero's status line. */
const heroLink =
  "inline-flex items-center gap-1.5 rounded-full underline-offset-4 outline-none transition-colors hover:text-white hover:underline focus-visible:ring-[3px] focus-visible:ring-white/60";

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
  const pathComplete = skillsTotal > 0 && !nextSkill;

  const canCheckIn = effectiveRole !== "kiosk" && isActive;
  const shopAction = !canCheckIn
    ? { label: "Open attendance", href: "/shop" }
    : !isShopOpen
      ? { label: "See shop hours", href: "/shop?tab=checkin" }
      : isSignedInShop
        ? { label: "Sign out of shop", href: "/shop?tab=checkin" }
        : { label: "Sign in to shop", href: "/shop?tab=checkin" };

  /** One plain sentence about what is happening right now. */
  const headline = signedOut
    ? "Learning, shop hours, tools, parts and batteries for teams 5199 and 9271, all in one place."
    : shop === undefined
      ? "Checking on the shop."
      : !isShopOpen
        ? nextSkill
          ? "The shop is closed right now. A good time to knock out your next skill."
          : "The shop is closed right now."
        : isSignedInShop && myAttendance
          ? `You've been in the shop since ${timeFormat.format(myAttendance.signInAt)}.`
          : shop.openCount === 1
            ? "The shop is open and one person is in."
            : `The shop is open and ${shop.openCount} people are in.`;

  const apps: AppTile[] = [
    {
      title: activeProgramMeta.trainingTitle,
      href: "/dashboard",
      art: "/art/app-learning.webp",
    },
    {
      title: "Shop Attendance",
      href: "/shop",
      art: "/art/app-shop.webp",
      note: isShopOpen ? { text: "Open now", tone: "live" } : undefined,
    },
    {
      title: "Shop Tools",
      href: "/tools",
      art: "/art/app-tools.webp",
    },
    {
      title: activeProgramMeta.partsTitle,
      href: "/parts",
      art: "/art/app-parts.webp",
    },
    ...(signedOut
      ? []
      : [
          {
            title: "Robot",
            href: "/robot",
            art: "/art/dolphin-rocket.svg",
          },
        ]),
    {
      title: "Batteries",
      href: "/batteries",
      art: "/art/app-batteries.webp",
    },
    {
      title: "SOP Book",
      href: "/SOP",
      art: "/art/app-sop.webp",
    },
    ...(hasManagementAccess
      ? [
          {
            title: "Interviews",
            href: "/interviews",
            art: "/art/app-interviews.webp",
          },
          {
            title: "Management",
            href: "/management",
            art: "/art/app-management.webp",
            note: unreadCount > 0 ? { text: `${unreadCount} waiting`, tone: "alert" as const } : undefined,
          },
        ]
      : []),
  ];

  return (
    <div>
      {/* Hero: the same blue as the app bar above it, so the two read as one sky. */}
      <section className="relative isolate overflow-hidden bg-app-bar text-white">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute inset-0 bg-[radial-gradient(70%_120%_at_82%_30%,rgb(96_165_255/0.38)_0%,transparent_60%)]" />
          <div className="starfield absolute inset-0 opacity-70" />
          <Sparkle className="top-[18%] left-[46%] size-4 text-brand-star" />
          <Sparkle className="top-[62%] left-[58%] size-3 text-white" style={{ animationDelay: "1.2s" }} />
          <Sparkle className="top-[12%] right-[7%] size-5 text-white" style={{ animationDelay: "0.6s" }} />
          <Sparkle className="top-[70%] right-[4%] size-3.5 text-brand-star" style={{ animationDelay: "2.1s" }} />
          <Sparkle className="top-[30%] left-[4%] hidden size-3 text-white sm:block" style={{ animationDelay: "1.7s" }} />
        </div>

        <div className="mx-auto grid max-w-[75rem] items-center gap-6 px-5 pt-7 pb-24 sm:px-7 sm:pt-9 sm:pb-28 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0 space-y-5">
            {canSwitchPrograms && availablePrograms.length > 1 ? (
              <TeamSwitcher
                size="md"
                tone="onBrand"
                options={availablePrograms.map((program) => ({
                  value: program,
                  teamNumber: programMeta[program].teamNumber,
                }))}
                value={selectedProgram}
                onChange={selectProgram}
              />
            ) : signedOut ? (
              <div className="flex items-center gap-1.5">
                <TeamPlate number="5199" size="md" tone="onBrand" />
                <TeamPlate number="9271" size="md" tone="onBrand" />
              </div>
            ) : (
              <TeamPlate number={teamNumber} size="md" tone="onBrand" />
            )}

            <div className="space-y-3 pr-24 sm:pr-0">
              <h1 className="text-[1.75rem] leading-[1.1] text-white sm:text-[2.75rem]">
                {signedOut ? "Robot Dolphins team apps" : name ? `${greeting()}, ${name}` : greeting()}
              </h1>
              <p className="max-w-[46ch] text-base leading-relaxed text-white/85 sm:text-lg">{headline}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {signedOut ? (
                <Button asChild size="lg" variant="cta">
                  <Link to="/auth">
                    <LogIn />
                    Sign in
                  </Link>
                </Button>
              ) : (
                <>
                  <Button asChild size="lg" variant="cta">
                    <Link to={shopAction.href}>{shopAction.label}</Link>
                  </Button>
                </>
              )}
            </div>

            {/* Quiet status line: the small stuff that used to be its own cards. */}
            <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-sm text-white/80">
              {!signedOut && shop !== undefined && isShopOpen && (
                <li>
                  <Link to={shopAction.href} className={heroLink}>
                    <span aria-hidden className="size-2 rounded-full bg-[#4ade80]" />
                    {shop.openCount} in the shop
                  </Link>
                </li>
              )}
              {batteries !== undefined && activeBatteries.length > 0 && (
                <li>
                  <Link to="/batteries" className={heroLink}>
                    <BatteryCharging className="size-4" aria-hidden />
                    {readyBatteries} of {activeBatteries.length} batteries ready
                  </Link>
                </li>
              )}
              {!signedOut && feed !== undefined && unreadCount > 0 && (
                <li>
                  <Link to={feed.canReview ? "/management/reviews" : "/dashboard"} className={heroLink}>
                    <Bell className="size-4" aria-hidden />
                    {unreadCount} waiting on you
                  </Link>
                </li>
              )}
            </ul>
          </div>

          {/* The logo mascot, exactly as drawn, flies in once and then hovers. */}
          <div
            aria-hidden
            className="pointer-events-none absolute top-4 right-2 w-[5.5rem] sm:top-6 sm:right-8 sm:w-32 lg:static lg:-my-4 lg:mr-14 lg:w-[12.5rem]"
          >
            <div className="motion-safe:animate-fly-in">
              <img
                src="/art/dolphin-rocket.svg"
                alt=""
                width={248}
                height={423}
                className="h-auto w-full rotate-[22deg] drop-shadow-[0_18px_22px_rgb(4_18_48/0.45)] motion-safe:animate-bob"
              />
            </div>
          </div>
        </div>

        {/* Water line: the page below is the sea the rocket just left. */}
        <svg
          aria-hidden
          viewBox="0 0 1440 90"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-[-1px] h-10 w-full text-background sm:h-14"
        >
          <path
            fill="currentColor"
            fillOpacity="0.35"
            d="M0 38c120-26 240-26 360 0s240 26 360 0 240-26 360 0 240 26 360 0v52H0Z"
          />
          <path
            fill="currentColor"
            d="M0 58c120 22 240 22 360 0s240-22 360 0 240 22 360 0 240-22 360 0v32H0Z"
          />
        </svg>
      </section>

      <div className="mx-auto max-w-[75rem] space-y-10 px-4 pb-14 sm:space-y-12 sm:px-6">
        {/* The one thing to do next. Sits up over the water line. */}
        <section aria-label="Pick up where you left off" className="relative z-10 -mt-12 sm:-mt-14">
          {signedOut ? (
            <div className="chassis-panel flex items-center gap-4 rounded-[26px] p-5 sm:gap-5 sm:p-6">
              <img
                src="/robot-dolphins-error.png"
                alt="Robot Dolphins From Outer Space logo"
                width={72}
                height={72}
                className="size-18 shrink-0 rounded-[18px]"
              />
              <div className="min-w-0 space-y-1">
                <h2 className="text-lg leading-snug">Sign in with Slack or your team ID</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Then you can check in to the shop, work through your skills, and see which tools you're signed off
                  on.
                </p>
              </div>
            </div>
          ) : learning === undefined ? (
            <div className="chassis-panel space-y-3 rounded-[26px] p-6" aria-busy>
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-6 w-3/5" />
            </div>
          ) : (
            <Link
              to={nextSkill ? `/training/skills/${nextSkill._id}` : "/training"}
              className="te-key group grid items-center gap-x-8 gap-y-4 rounded-[26px] p-5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-medium text-muted-foreground">
                  {nextSkill ? "Up next" : "Learning"}
                  {focusPath ? ` in ${focusPath.title}` : ""}
                </p>
                <h2 className="text-xl leading-snug">
                  {nextSkill
                    ? nextSkill.title
                    : skillsTotal === 0
                      ? "No skills published yet"
                      : "Path complete. Nice flying."}
                </h2>
              </div>

              {skillsTotal > 0 && (
                <div className="min-w-0">
                  <HardwareFader percent={skillsPercent} label={`${skillsDone} of ${skillsTotal} skills done`} />
                  <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                    {skillsDone} of {skillsTotal} skills done
                  </p>
                </div>
              )}

              <span className="inline-flex h-11 items-center justify-center gap-2 justify-self-start rounded-full bg-[#16478e] px-5 text-sm font-semibold text-white shadow-[0_8px_18px_-9px_rgb(22_71_142/0.75)] transition-transform duration-200 ease-[cubic-bezier(0.3,1.5,0.5,1)] group-hover:translate-x-1 md:justify-self-end dark:bg-[#2460b8]">
                {pathComplete || skillsTotal === 0 ? "See all paths" : "Open skill"}
                <ArrowRight className="size-4" aria-hidden />
              </span>
            </Link>
          )}
        </section>

        {/* Apps as icons on the page itself, like a phone's home screen: no boxes. */}
        <section aria-labelledby="apps-heading" className="space-y-5">
          <h2 id="apps-heading" className="text-xl">
            {signedOut ? "What's inside" : "Your apps"}
          </h2>

          <ul
            className={cn(
              "grid grid-cols-3 gap-x-2 gap-y-7 sm:grid-cols-4",
              apps.length > 7 ? "lg:grid-cols-5" : apps.length === 7 ? "lg:grid-cols-7" : "lg:grid-cols-6",
            )}
          >
            {apps.map((app) => (
              <li key={app.href}>
                <Link
                  to={app.href}
                  className="group flex flex-col items-center gap-2.5 rounded-[24px] px-1 py-2 text-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span className="relative grid size-[5.25rem] place-items-center transition-transform duration-300 ease-[cubic-bezier(0.3,1.5,0.5,1)] group-hover:-translate-y-1.5 group-active:translate-y-0 group-active:scale-95 sm:size-28">
                    <span
                      aria-hidden
                      className="absolute inset-0 rounded-[38%_62%_55%_45%/55%_45%_55%_45%] bg-card shadow-card transition-transform duration-300 ease-[cubic-bezier(0.3,1.5,0.5,1)] group-hover:rotate-12 group-hover:scale-105 dark:bg-white/8"
                    />
                    <img
                      src={app.art}
                      alt=""
                      width={88}
                      height={88}
                      loading="lazy"
                      className="relative size-16 drop-shadow-[0_5px_6px_rgb(15_45_100/0.25)] group-hover:animate-wiggle sm:size-[5.5rem]"
                    />
                    {app.note?.tone === "live" && (
                      <span
                        aria-hidden
                        className="absolute top-1.5 right-1.5 size-3.5 rounded-full border-[3px] border-background bg-[#22c55e] text-[#22c55e] motion-safe:animate-[ping-soft_2.4s_ease-out_infinite]"
                      />
                    )}
                    {app.note?.tone === "alert" && (
                      <span className="absolute top-0 right-0 grid h-6 min-w-6 place-items-center rounded-full border-[3px] border-background bg-cta px-1 text-[11px] font-bold text-white tabular-nums">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </span>
                  <span className="block">
                    <span className="block text-[15px] leading-5 font-bold text-foreground">{app.title}</span>
                    {app.note?.tone === "live" && (
                      <span className="mt-0.5 block text-xs font-semibold text-success">{app.note.text}</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
