import { useConvexAuth } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { ArrowRight, Award, ClipboardCheck, GraduationCap, UserCheck, Wrench } from "lucide-react";
import { Link } from "react-router";

import {
  BraunGrille,
  HardwareFader,
  ModuleIconLens,
  OledDisplay,
  StatusLamp,
  StepLedStrip,
} from "@/components/hardware-ui";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageSkeleton, Skeleton } from "@/components/ui/skeleton";
import { canReviewLearning } from "@/lib/role-access";
import { useEffectiveRole } from "@/providers/role-preview-provider";
import { api } from "@convex/_generated/api";

function StatLink({
  code,
  to,
  icon,
  accent = "neutral",
  label,
  value,
  detail,
  ledState = "off",
}: {
  code: string;
  to: string;
  icon: typeof Award;
  accent?: "neutral" | "blue" | "red" | "green" | "amber";
  label: string;
  value: string | number | undefined;
  detail: string;
  ledState?: "off" | "green" | "amber" | "blue";
}) {
  return (
    <Link
      to={to}
      className="te-key group flex flex-col justify-between gap-4 rounded-[14px] p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <div className="flex items-start justify-between gap-2">
        <ModuleIconLens icon={icon} accent={accent} size="sm" />
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10.5px] text-muted-foreground">{code}</span>
          <StatusLamp state={ledState} size="xs" />
        </div>
      </div>

      <span className="min-w-0 space-y-1">
        <span className="block text-sm font-medium text-muted-foreground">{label}</span>
        {value === undefined ? (
          <Skeleton className="mt-1 h-8 w-14" />
        ) : (
          <span className="block font-mono text-3xl font-semibold tracking-tight tabular-nums">
            {value}
          </span>
        )}
        <span className="block text-xs leading-relaxed text-muted-foreground">{detail}</span>
      </span>
    </Link>
  );
}

export function DashboardPage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const viewer = useQuery(api.profiles.viewer, isAuthenticated ? {} : "skip");
  const learning = useQuery(api.learning.myLearning, isAuthenticated ? {} : "skip");
  const equipment = useQuery(api.equipment.listEquipment, isAuthenticated ? {} : "skip");
  const badges = useQuery(api.badges.listBadges, isAuthenticated ? {} : "skip");
  const badgeAwards = useQuery(
    api.badges.listMyBadgeAwards,
    isAuthenticated ? {} : "skip",
  );
  const role = useEffectiveRole(viewer?.profile.role);
  const canReview = canReviewLearning(role);
  const reviewQueue = useQuery(
    api.adminLms.listReviewQueue,
    isAuthenticated && canReview ? {} : "skip",
  );
  const signoffQueue = useQuery(
    api.learning.signoffQueue,
    isAuthenticated && canReview ? {} : "skip",
  );
  const earnedBadgeIds = new Set(badgeAwards?.map((award) => award.badgeId));
  const pathProgress =
    learning?.paths.map((path) => {
      const done = path.skills.filter((skill) => skill.status === "completed").length;
      const total = path.skills.length;

      return {
        id: path._id,
        slug: path.slug,
        title: path.title,
        done,
        total,
        percent: total > 0 ? Math.round((done / total) * 100) : 0,
        next:
          path.skills.find((skill) => skill.status === "needs_work") ??
          path.skills.find((skill) => skill.status === null),
      };
    }) ?? [];
  const focusPath =
    pathProgress.find((path) => path.id === learning?.focusPathId) ??
    pathProgress.find((path) => path.done > 0 && path.done < path.total) ??
    pathProgress[0];
  const nextSkill = focusPath?.next ?? pathProgress.find((path) => path.next)?.next;
  const nextSkillPath = focusPath?.next ? focusPath : pathProgress.find((path) => path.next);
  const earnedVisibleBadgeCount =
    badges?.filter((badge) => badge && earnedBadgeIds.has(badge._id)).length ?? 0;
  const equipmentApprovalSummary = equipment?.reduce(
    (summary, item) => {
      if (!item.instructorApprovalRequired) {
        return summary;
      }

      const mySignOff = item.signOffs.find(
        (signOff) => signOff.userId === viewer?.user._id,
      );

      if (mySignOff?.status === "approved") {
        return { ...summary, approved: summary.approved + 1 };
      }

      return { ...summary, pending: summary.pending + 1 };
    },
    { approved: 0, pending: 0 },
  );
  const isLoadingBadges = badges === undefined || badgeAwards === undefined;
  const lessonReviewCount = reviewQueue?.lessonSubmissions.length ?? 0;
  const handsOnReviewCount = reviewQueue?.handsOnReviews.length ?? 0;
  const signoffCount = signoffQueue?.length ?? 0;

  if (isLoading) {
    return <PageSkeleton rows={3} />;
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-2xl">
        <Card className="chassis-panel overflow-hidden rounded-[18px] p-0">
          <div className="chassis-seam flex items-center justify-between border-b px-6 py-4">
            <div className="flex items-center gap-2.5">
              <ModuleIconLens icon={GraduationCap} accent="blue" size="sm" />
              <span className="font-mono text-xs tracking-[0.08em] text-muted-foreground uppercase">
                Learning Console
              </span>
            </div>
            <BraunGrille className="h-5 w-20 rounded-[3px]" />
          </div>
          <CardHeader className="px-6 pt-6 pb-2">
            <CardTitle className="text-xl">Sign in to see your next skill</CardTitle>
            <CardDescription>
              Your learning progress, tool sign-offs, and anodized badges load after you sign in.
            </CardDescription>
          </CardHeader>
          <div className="px-6 pb-6 pt-2">
            <Button asChild size="lg" className="te-key-red border-0">
              <Link to="/auth">Sign in</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeading
        title={nextSkill ? "Your next skill" : "Your learning"}
        description="Pick up where you left off, then check your tool sign-offs and badges."
      />

      <section aria-labelledby="next-skill" className="chassis-panel overflow-hidden rounded-[18px]">
        <div className="chassis-seam flex items-center justify-between border-b px-5 py-3.5 sm:px-7">
          <div className="flex items-center gap-2">
            <StatusLamp state={nextSkill ? "blue" : "green"} size="xs" />
            <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
              {nextSkillPath ? `${nextSkillPath.title} / ${nextSkill?.stage ?? "Active"}` : "Learning Console"}
            </span>
          </div>
          <BraunGrille className="hidden h-5 w-24 rounded-[3px] sm:block" />
        </div>

        {learning === undefined ? (
          <div className="space-y-4 p-6 sm:p-7" aria-busy>
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-full" />
          </div>
        ) : (
          <div className="space-y-6 p-5 sm:p-7">
            <OledDisplay className="p-5 sm:p-6">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 max-w-2xl space-y-2">
                  <p className="font-mono text-[11px] tracking-[0.08em] text-[#60a5fa] uppercase">
                    {nextSkill ? "NEXT SKILL" : "STATUS"}
                  </p>
                  <h2 id="next-skill" className="text-2xl leading-tight font-semibold text-white sm:text-3xl">
                    {nextSkill
                      ? nextSkill.title
                      : pathProgress.length === 0
                        ? "No skills are published yet"
                        : "Every skill is done or waiting for a mentor"}
                  </h2>
                </div>
                <Button asChild size="lg" className="te-key-red self-start border-0 lg:self-auto">
                  <Link to={nextSkill ? `/training/skills/${nextSkill._id}` : "/training"}>
                    {nextSkill ? "Continue" : "Open Learning"}
                    <ArrowRight />
                  </Link>
                </Button>
              </div>
            </OledDisplay>

            {pathProgress.length > 0 && (
              <ul className="grid gap-4 sm:grid-cols-3">
                {pathProgress.map((path, idx) => (
                  <li key={path.id} className="milled-recess space-y-2.5 rounded-[12px] p-4">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="truncate font-semibold">
                        <span className="mr-1.5 font-mono text-[11px] text-muted-foreground">
                          0{idx + 1}
                        </span>
                        {path.title}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                        {path.done}/{path.total}
                      </span>
                    </div>
                    <HardwareFader
                      percent={path.percent}
                      tone={path.percent === 100 ? "green" : "blue"}
                      label={`${path.title}: ${path.done} of ${path.total} done`}
                    />
                    <StepLedStrip percent={path.percent} steps={8} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section aria-label="Readiness" className={canReview ? "grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4" : "grid gap-3.5 sm:grid-cols-2"}>
        <StatLink
          code="01"
          to="/tools"
          icon={Wrench}
          accent="red"
          label="Tool sign-offs"
          ledState={equipmentApprovalSummary?.pending === 0 ? "green" : "blue"}
          value={equipment === undefined ? undefined : equipmentApprovalSummary?.approved ?? 0}
          detail={
            equipmentApprovalSummary && equipmentApprovalSummary.pending > 0
              ? `${equipmentApprovalSummary.pending} ${equipmentApprovalSummary.pending === 1 ? "tool still needs" : "tools still need"} a hands-on check`
              : "Every tool that needs a sign-off is done"
          }
        />
        <StatLink
          code="02"
          to="/badges"
          icon={Award}
          accent="blue"
          label="Badges earned"
          ledState={earnedVisibleBadgeCount > 0 ? "green" : "off"}
          value={isLoadingBadges ? undefined : earnedVisibleBadgeCount}
          detail="Awarded when training and sign-offs are complete"
        />
        {canReview && (
          <StatLink
            code="03"
            to="/training/sign-offs"
            icon={UserCheck}
            accent="amber"
            label="Skill sign-offs waiting"
            ledState={signoffCount > 0 ? "amber" : "green"}
            value={signoffQueue === undefined ? undefined : signoffCount}
            detail="Students asking a mentor to check them off"
          />
        )}
        {canReview && (
          <StatLink
            code="04"
            to="/reviews"
            icon={ClipboardCheck}
            accent="neutral"
            label="Tool checks waiting"
            ledState={handsOnReviewCount + lessonReviewCount > 0 ? "amber" : "green"}
            value={reviewQueue === undefined ? undefined : handsOnReviewCount + lessonReviewCount}
            detail="Hands-on equipment checks and uploaded files"
          />
        )}
      </section>
    </div>
  );
}
