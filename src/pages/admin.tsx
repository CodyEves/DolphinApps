import { useConvexAuth } from "@convex-dev/auth/react";
import { Authenticated, Unauthenticated, useQuery } from "convex/react";
import {
  ArrowRight,
  Award,
  BookOpen,
  ClipboardCheck,
  Database,
  FileCheck,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router";

import {
  BraunGrille,
  ModuleIconLens,
  OledDisplay,
  StatusLamp,
} from "@/components/hardware-ui";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  canEditLearning,
  canManageBadges,
  canOpenManagement,
  canReviewLearning,
  isAdminRole,
} from "@/lib/role-access";
import { cn } from "@/lib/utils";
import { useEffectiveRole } from "@/providers/role-preview-provider";
import { api } from "@convex/_generated/api";

type Tool = {
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  accent: "neutral" | "blue" | "red" | "green" | "amber";
  visible: boolean;
  group: "students" | "content" | "admin";
};

const groupLabels: Record<Tool["group"], string> = {
  students: "Students",
  content: "Learning content",
  admin: "Accounts and setup",
};

function WaitingCount({
  label,
  count,
  href,
  action,
}: {
  label: string;
  count: number | undefined;
  href: string;
  action: string;
}) {
  const hasWaiting = count !== undefined && count > 0;

  return (
    <Link
      to={href}
      className="group flex flex-col gap-1.5 p-4 outline-none transition-colors hover:bg-white/[0.04] focus-visible:bg-white/[0.06] sm:p-5"
    >
      <span className="flex items-center gap-1.5 font-mono text-[10.5px] font-medium tracking-[0.07em] text-white/45 uppercase">
        <StatusLamp state={count === undefined ? "off" : hasWaiting ? "red" : "green"} size="xs" />
        {label}
      </span>
      {count === undefined ? (
        <Skeleton className="my-1 h-8 w-12 bg-white/10" />
      ) : (
        <span
          className={cn(
            "font-mono text-[2rem] leading-10 font-semibold tabular-nums",
            hasWaiting ? "text-[#f87171]" : "text-[#34d399]",
          )}
        >
          {String(count).padStart(2, "0")}
        </span>
      )}
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[#60a5fa] group-hover:underline">
        {count === 0 ? "All clear" : action}
        {count !== 0 && <ArrowRight className="size-3.5" aria-hidden />}
      </span>
    </Link>
  );
}

export function AdminPage() {
  const { isAuthenticated } = useConvexAuth();
  const viewer = useQuery(api.profiles.viewer, isAuthenticated ? {} : "skip");
  const effectiveRole = useEffectiveRole(viewer?.profile.role);
  const isActive = viewer?.profile.status === "active";
  const isAdmin = isAdminRole(effectiveRole);
  const hasManagementAccess = canOpenManagement(effectiveRole);
  const canReview = canReviewLearning(effectiveRole) && isActive;
  const canManageBadgeRecords = canManageBadges(effectiveRole);
  const reviewQueue = useQuery(api.adminLms.listReviewQueue, isAuthenticated && canReview ? {} : "skip");
  const signoffQueue = useQuery(api.learning.signoffQueue, isAuthenticated && canReview ? {} : "skip");
  const attendanceQueue = useQuery(api.shopAttendance.listReviewQueue, isAuthenticated && canReview ? {} : "skip");

  const tools: Tool[] = [
    {
      title: "Team progress",
      description: "Where every student is in each learning path.",
      href: "/training/team",
      icon: ShieldCheck,
      accent: "green" as const,
      visible: true,
      group: "students" as const,
    },
    {
      title: "Reviews",
      description: "Uploaded lesson files and hands-on tool checks.",
      href: "/management/reviews",
      icon: ClipboardCheck,
      accent: "red" as const,
      visible: canReview,
      group: "students" as const,
    },
    {
      title: "Paperwork",
      description: "Signed forms, consent records, and deadlines.",
      href: "/management/paperwork",
      icon: FileCheck,
      accent: "neutral" as const,
      visible: true,
      group: "students" as const,
    },
    {
      title: "Learning skills",
      description: "Paths, skills, resource links, and quizzes.",
      href: "/training/manage",
      icon: BookOpen,
      accent: "blue" as const,
      visible: canEditLearning(effectiveRole),
      group: "content" as const,
    },
    {
      title: "Badges",
      description: "Badge rules, manual awards, and award records.",
      href: "/management/badges",
      icon: Award,
      accent: "amber" as const,
      visible: canManageBadgeRecords,
      group: "content" as const,
    },
    {
      title: "People",
      description: "Accounts, roles, graduation years, and status.",
      href: "/management/people",
      icon: Users,
      accent: "blue" as const,
      visible: isAdmin,
      group: "admin" as const,
    },
    {
      title: "Progress resets",
      description: "Clear old lesson progress, quiz attempts, or sign-offs.",
      href: "/management/lms",
      icon: Database,
      accent: "red" as const,
      visible: isAdmin,
      group: "admin" as const,
    },
    {
      title: "Parts Admin",
      description: "Build seasons, subsystems, and catalog options.",
      href: "/management/parts",
      icon: Settings,
      accent: "neutral" as const,
      visible: isAdmin,
      group: "admin" as const,
    },
  ].filter((tool) => tool.visible);
  const groups = (Object.keys(groupLabels) as Tool["group"][])
    .map((group) => ({ group, items: tools.filter((tool) => tool.group === group) }))
    .filter((entry) => entry.items.length > 0);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeading
        title="Team management"
        description="What's waiting on a mentor, and every tool for running the team."
      />

      <Unauthenticated>
        <Card className="overflow-hidden rounded-[18px] p-0">
          <div className="chassis-seam flex items-center justify-between border-b px-6 py-4">
            <div className="flex items-center gap-2.5">
              <ModuleIconLens icon={Settings} accent="neutral" size="sm" />
              <span className="font-mono text-xs tracking-[0.08em] text-muted-foreground uppercase">
                Mentor &amp; Admin Console
              </span>
            </div>
            <BraunGrille className="h-5 w-20 rounded-[3px]" />
          </div>
          <CardHeader className="justify-items-center px-6 py-7 text-center">
            <CardTitle>Sign in required</CardTitle>
            <CardDescription>
              Sign in with an admin or mentor account to use these tools.
            </CardDescription>
            <div className="pt-2">
              <Button asChild variant="cta">
                <Link to="/auth">Sign in</Link>
              </Button>
            </div>
          </CardHeader>
        </Card>
      </Unauthenticated>

      <Authenticated>
        {!hasManagementAccess ? (
          <Card>
            <CardHeader>
              <CardTitle>Management tools are for mentors</CardTitle>
              <CardDescription>
                Sign in with an admin or mentor account to use them.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <div className="space-y-8">
            {canReview && (
              <section aria-labelledby="waiting-heading" className="chassis-panel overflow-hidden rounded-[18px] p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h2 id="waiting-heading" className="font-mono text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                    Waiting on you
                  </h2>
                  <BraunGrille className="hidden h-5 w-20 rounded-[3px] sm:block" />
                </div>
                <OledDisplay>
                  <div className="grid divide-y divide-white/10 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                    <WaitingCount
                      label="Skill sign-offs"
                      count={signoffQueue?.length}
                      href="/training/sign-offs"
                      action="Sign students off"
                    />
                    <WaitingCount
                      label="Tool checks & uploads"
                      count={
                        reviewQueue === undefined
                          ? undefined
                          : reviewQueue.handsOnReviews.length + reviewQueue.lessonSubmissions.length
                      }
                      href="/management/reviews"
                      action="Open reviews"
                    />
                    <WaitingCount
                      label="Attendance to fix"
                      count={attendanceQueue?.length}
                      href="/shop/review"
                      action="Fix sign-outs"
                    />
                  </div>
                </OledDisplay>
              </section>
            )}

            <div className="grid gap-6 lg:grid-cols-3">
              {groups.map(({ group, items }, groupIndex) => (
                <section key={group} aria-labelledby={`group-${group}`} className="space-y-3">
                  <h2 id={`group-${group}`} className="flex items-center gap-2 font-mono text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                    <span>0{groupIndex + 1}</span>
                    <span>{groupLabels[group]}</span>
                  </h2>
                  <ul className="grid gap-2.5">
                    {items.map((tool) => (
                      <li key={tool.href}>
                        <Link
                          to={tool.href}
                          className="te-key group flex items-start gap-3.5 rounded-[12px] p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        >
                          <ModuleIconLens icon={tool.icon} accent={tool.accent} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2 font-heading text-sm font-semibold leading-5">
                              <span>{tool.title}</span>
                              <ArrowRight className="size-3.5 text-muted-foreground opacity-45 transition-all group-hover:translate-x-0.5 group-hover:text-foreground group-hover:opacity-100" aria-hidden />
                            </span>
                            <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                              {tool.description}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        )}
      </Authenticated>
    </div>
  );
}
