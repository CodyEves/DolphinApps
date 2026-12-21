import { useConvexAuth } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { ArrowRight, LogIn } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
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
  description: string;
  /** A short live note, shown only when there is something to say. */
  note?: { text: string; tone: "live" | "alert" | "quiet" };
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

const cellStyles = {
  ready: "bg-[#22c55e]",
  in_robot: "bg-[#3b82f6]",
  needs_charge: "bg-[#f5a524]",
  unknown: "bg-foreground/20",
  retired: "bg-foreground/15",
} as const;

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

/** One "right now" card under the hero. */
function NowCard({
  to,
  className,
  children,
}: {
  to: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className={cn(
        "te-key group flex flex-col justify-between gap-3 rounded-[22px] p-5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
    >
      {children}
    </Link>
  );
}

function CardLink({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary dark:text-[#9cc4ff]">
      {children}
      <ArrowRight
        className="size-3.5 transition-transform duration-200 ease-[cubic-bezier(0.3,1.5,0.5,1)] group-hover:translate-x-1"
        aria-hidden
      />
    </span>
  );
}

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
      description: "Skills, labs and badges",
      note: nextSkill && skillsTotal ? { text: `${skillsDone} of ${skillsTotal} done`, tone: "quiet" } : undefined,
    },
    {
      title: "Shop Attendance",
      href: "/shop",
      art: "/art/app-shop.webp",
      description: "Check in and see your hours",
      note: isShopOpen ? { text: "Open now", tone: "live" } : undefined,
    },
    {
      title: "Shop Tools",
      href: "/tools",
      art: "/art/app-tools.webp",
      description: "How to use each machine safely",
    },
    {
      title: activeProgramMeta.partsTitle,
      href: "/parts",
      art: "/art/app-parts.webp",
      description: "Parts lists, shop queue and orders",
    },
    {
      title: "Batteries",
      href: "/batteries",
      art: "/art/app-batteries.webp",
      description: "Which ones are charged and healthy",
      note: readyBatteries > 0 ? { text: `${readyBatteries} ready`, tone: "quiet" } : undefined,
    },
    {
      title: "SOP Book",
      href: "/SOP",
      art: "/art/app-sop.webp",
      description: "How the team does things",
    },
    ...(hasManagementAccess
      ? [
          {
            title: "Interviews",
            href: "/interviews",
            art: "/art/app-interviews.webp",
            description: "Tryout schedule and mentor slots",
          },
          {
            title: "Management",
            href: "/management",
            art: "/art/app-management.webp",
            description: "People, reviews and badges",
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
                  {nextSkill && (
                    <Button
                      asChild
                      size="lg"
                      className="bg-white text-[#16478e] shadow-[0_8px_18px_-9px_rgb(0_0_0/0.6)] hover:bg-white hover:shadow-[0_12px_22px_-9px_rgb(0_0_0/0.65)] dark:bg-white dark:hover:bg-white"
                    >
                      <Link to={`/training/skills/${nextSkill._id}`}>Keep learning</Link>
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* The mascot flies in once, then hovers. */}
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

      <div className="mx-auto max-w-[75rem] space-y-9 px-4 pb-12 sm:px-6">
        {/* What's happening right now. Sits up over the water line. */}
        <section aria-label="Right now" className="relative z-10 -mt-14 grid grid-cols-2 gap-3 sm:-mt-16 sm:gap-4 lg:grid-cols-[1.55fr_1fr_1fr_1fr]">
          {signedOut ? (
            <div className="chassis-panel flex items-center gap-4 rounded-[22px] p-5 col-span-2 lg:col-span-3">
              <img
                src="/art/dolphin-wave.webp"
                alt=""
                width={88}
                height={88}
                className="size-22 shrink-0"
              />
              <div className="min-w-0 space-y-1">
                <h2 className="text-lg leading-snug">Sign in with Slack or your team ID</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Then you can check in to the shop, work through your skills, and see which tools you're signed off
                  on.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Next skill, with the flight-path progress bar. */}
              {learning === undefined ? (
                <div className="chassis-panel col-span-2 space-y-3 rounded-[22px] p-5 lg:col-span-1" aria-busy>
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-6 w-4/5" />
                  <Skeleton className="h-3 w-full" />
                </div>
              ) : (
                <NowCard
                  to={nextSkill ? `/training/skills/${nextSkill._id}` : "/training"}
                  className="col-span-2 lg:col-span-1"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      {focusPath && <p className="text-sm font-medium text-muted-foreground">{focusPath.title}</p>}
                      <h2 className="text-xl leading-snug">
                        {nextSkill
                          ? nextSkill.title
                          : skillsTotal === 0
                            ? "No skills published yet"
                            : "Path complete. Nice flying."}
                      </h2>
                    </div>
                    {pathComplete && (
                      <img
                        src="/art/dolphin-cheer.webp"
                        alt=""
                        width={72}
                        height={72}
                        className="-mt-2 -mr-1 size-18 shrink-0 group-hover:animate-wiggle"
                      />
                    )}
                  </div>
                  {skillsTotal > 0 && (
                    <div className="space-y-1">
                      <HardwareFader
                        percent={skillsPercent}
                        label={`${skillsDone} of ${skillsTotal} skills done`}
                      />
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm text-muted-foreground tabular-nums">
                          {skillsDone} of {skillsTotal} skills done
                        </p>
                        <CardLink>{pathComplete ? "See all paths" : "Open skill"}</CardLink>
                      </div>
                    </div>
                  )}
                </NowCard>
              )}

              {/* Shop */}
              {shop === undefined ? (
                <div className="chassis-panel space-y-3 rounded-[22px] p-5" aria-busy>
                  <Skeleton className="h-9 w-16" />
                  <Skeleton className="h-4 w-24" />
                </div>
              ) : (
                <NowCard to={shopAction.href}>
                  <div>
                    <p className="font-display text-[2rem] leading-none font-semibold tracking-[-0.04em] tabular-nums">
                      {isShopOpen ? shop.openCount : "Closed"}
                    </p>
                    <p className="mt-1.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                      {isShopOpen && (
                        <span
                          aria-hidden
                          className="size-2 rounded-full bg-[#22c55e] text-[#22c55e] motion-safe:animate-[ping-soft_2.4s_ease-out_infinite]"
                        />
                      )}
                      {isShopOpen ? "in the shop now" : "The shop isn't open"}
                    </p>
                  </div>
                  <CardLink>{shopAction.label}</CardLink>
                </NowCard>
              )}
            </>
          )}

          {/* Batteries: public, so it shows signed out too. */}
          {batteries === undefined ? (
            <div className="chassis-panel space-y-3 rounded-[22px] p-5" aria-busy>
              <Skeleton className="h-9 w-20" />
              <Skeleton className="h-4 w-24" />
            </div>
          ) : (
            <NowCard to="/batteries" className={signedOut ? "col-span-2 lg:col-span-1" : undefined}>
              <div>
                <p className="font-display text-[2rem] leading-none font-semibold tracking-[-0.04em] tabular-nums">
                  {activeBatteries.length === 0 ? (
                    "None yet"
                  ) : (
                    <>
                      {readyBatteries}
                      <span className="text-lg text-muted-foreground"> of {activeBatteries.length}</span>
                    </>
                  )}
                </p>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {activeBatteries.length === 0 ? "No batteries are being tracked" : "batteries ready to run"}
                </p>
                {activeBatteries.length > 0 && (
                  <ul className="mt-2.5 flex h-4 items-end gap-[3px]" aria-label="Battery charge states">
                    {activeBatteries.slice(0, 16).map((battery, index) => (
                      <li
                        key={battery._id}
                        title={`${battery.displayName}: ${battery.state.replace("_", " ")}`}
                        className="relative h-4 w-2 overflow-hidden rounded-[3px] bg-foreground/10"
                      >
                        <span
                          className={cn("absolute inset-0 origin-bottom animate-cell", cellStyles[battery.state])}
                          style={{ animationDelay: `${index * 28}ms` }}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <CardLink>{activeBatteries.length === 0 ? "Set up batteries" : "See batteries"}</CardLink>
            </NowCard>
          )}

          {/* Inbox */}
          {!signedOut &&
            (feed === undefined ? (
              <div className="chassis-panel space-y-3 rounded-[22px] p-5" aria-busy>
                <Skeleton className="h-9 w-12" />
                <Skeleton className="h-4 w-28" />
              </div>
            ) : (
              <NowCard
                to={feed.canReview && unreadCount > 0 ? "/management/reviews" : "/dashboard"}
                className="col-span-2 lg:col-span-1"
              >
                <div>
                  <p
                    className={cn(
                      "font-display text-[2rem] leading-none font-semibold tracking-[-0.04em] tabular-nums",
                      unreadCount > 0 && "text-cta",
                    )}
                  >
                    {unreadCount === 0 ? "All clear" : unreadCount > 99 ? "99+" : unreadCount}
                  </p>
                  <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                    {unreadCount === 0
                      ? "Nothing is waiting on you"
                      : (feed.notifications[0]?.title ?? "Things are waiting on you")}
                  </p>
                </div>
                {unreadCount > 0 && <CardLink>{feed.canReview ? "Open reviews" : "Take a look"}</CardLink>}
              </NowCard>
            ))}
        </section>

        <section aria-labelledby="apps-heading" className="space-y-4">
          <h2 id="apps-heading" className="text-xl">
            {signedOut ? "What's inside" : "Your apps"}
          </h2>

          <ul
            className={cn(
              "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4",
              apps.length > 6 ? "lg:grid-cols-4" : "lg:grid-cols-3",
            )}
          >
            {apps.map((app) => (
              <li key={app.href}>
                <Link
                  to={app.href}
                  className="te-key group relative flex h-full flex-col gap-3 overflow-hidden rounded-[24px] p-4 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:flex-row sm:items-center sm:gap-4 sm:p-5"
                >
                  <span className="relative grid size-16 shrink-0 place-items-center sm:size-[5.5rem]">
                    <span
                      aria-hidden
                      className="absolute inset-0 rounded-[38%_62%_55%_45%/55%_45%_55%_45%] bg-[#e1ecfc] transition-transform duration-300 ease-[cubic-bezier(0.3,1.5,0.5,1)] group-hover:scale-110 group-hover:rotate-12 dark:bg-white/8"
                    />
                    <img
                      src={app.art}
                      alt=""
                      width={80}
                      height={80}
                      loading="lazy"
                      className="relative size-14 drop-shadow-[0_5px_6px_rgb(15_45_100/0.25)] group-hover:animate-wiggle sm:size-20"
                    />
                  </span>

                  <span className="relative block min-w-0 space-y-1">
                    <span className="block font-heading text-[17px] leading-6 font-bold text-foreground">
                      {app.title}
                    </span>
                    <span className="block text-sm leading-5 text-muted-foreground">{app.description}</span>
                    {app.note && (
                      <span
                        className={cn(
                          "mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
                          app.note.tone === "live" && "bg-[#daf4e5] text-[#0f7743] dark:bg-[#3fd68f]/18 dark:text-[#6fe3ac]",
                          app.note.tone === "alert" && "bg-cta text-white",
                          app.note.tone === "quiet" && "bg-muted text-muted-foreground",
                        )}
                      >
                        {app.note.tone === "live" && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
                        {app.note.text}
                      </span>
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
