import { useConvexAuth } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { ArrowRight, GraduationCap } from "lucide-react";
import { Link } from "react-router";

import {
  HardwareFader,
  ModuleIconLens,
  OledDisplay,
} from "@/components/hardware-ui";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageSkeleton, Skeleton } from "@/components/ui/skeleton";
import { canReviewLearning } from "@/lib/role-access";
import { useEffectiveRole } from "@/providers/role-preview-provider";
import { api } from "@convex/_generated/api";

function StatLink({
  to,
  label,
  value,
  detail,
}: {
  to: string;
  label: string;
  value: string | number | undefined;
  detail: string;
}) {
  return (
    <Link
      to={to}
      className="te-key group flex flex-col gap-1 rounded-[22px] p-5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      {value === undefined ? (
        <Skeleton className="h-9 w-14" />
      ) : (
        <span className="font-display text-[2rem] leading-none font-semibold tracking-[-0.04em] tabular-nums">
          {value}
        </span>
      )}
      <span className="mt-1 flex items-center gap-1 text-[15px] font-bold">
        {label}
        <ArrowRight
          className="size-4 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.3,1.5,0.5,1)] group-hover:translate-x-1"
          aria-hidden
        />
      </span>
      <span className="text-sm leading-relaxed text-muted-foreground">{detail}</span>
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
              <span className="text-xs text-muted-foreground font-medium">
                Learning
              </span>
            </div>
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

      {/* One panel: the next skill, and how far along each path is. */}
      {learning === undefined ? (
        <div className="chassis-panel space-y-4 rounded-[24px] p-7" aria-busy>
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-8 w-2/3" />
        </div>
      ) : (
        <OledDisplay className="p-6 sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 max-w-2xl space-y-1.5">
              {nextSkillPath && (
                <p className="text-sm font-medium text-white/70">
                  {nextSkillPath.title}
                  {nextSkill?.stage ? `, ${nextSkill.stage}` : ""}
                </p>
              )}
              <h2 id="next-skill" className="font-display text-2xl leading-tight font-semibold tracking-[-0.03em] text-white sm:text-[1.75rem]">
                {nextSkill
                  ? nextSkill.title
                  : pathProgress.length === 0
                    ? "No skills are published yet"
                    : "Every skill is done or waiting for a mentor"}
              </h2>
            </div>
            <Button asChild size="lg" variant="cta" className="self-start lg:self-auto">
              <Link to={nextSkill ? `/training/skills/${nextSkill._id}` : "/training"}>
                {nextSkill ? "Continue" : "Open Learning"}
                <ArrowRight />
              </Link>
            </Button>
          </div>

          {pathProgress.length > 0 && (
            <ul className="mt-6 grid gap-x-8 gap-y-4 border-t border-white/15 pt-5 sm:grid-cols-2 lg:grid-cols-3">
              {pathProgress.map((path) => (
                <li key={path.id}>
                  <div className="flex items-baseline justify-between gap-2 text-sm text-white">
                    <span className="truncate font-semibold">{path.title}</span>
                    <span className="shrink-0 text-white/75 tabular-nums">
                      {path.done} of {path.total}
                    </span>
                  </div>
                  <HardwareFader
                    percent={path.percent}
                    surface="brand"
                    label={`${path.title}: ${path.done} of ${path.total} done`}
                  />
                </li>
              ))}
            </ul>
          )}
        </OledDisplay>
      )}

      <section aria-label="Readiness" className={canReview ? "grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4" : "grid gap-3.5 sm:grid-cols-2"}>
        <StatLink
          to="/tools"
          label="Tool sign-offs"
          value={equipment === undefined ? undefined : equipmentApprovalSummary?.approved ?? 0}
          detail={
            equipmentApprovalSummary && equipmentApprovalSummary.pending > 0
              ? `${equipmentApprovalSummary.pending} ${equipmentApprovalSummary.pending === 1 ? "tool still needs" : "tools still need"} a hands-on check`
              : "Every tool that needs a sign-off is done"
          }
        />
        <StatLink
          to="/badges"
          label="Badges earned"
          value={isLoadingBadges ? undefined : earnedVisibleBadgeCount}
          detail="Awarded when training and sign-offs are complete"
        />
        {canReview && (
          <StatLink
            to="/training/sign-offs"
            label="Skill sign-offs waiting"
            value={signoffQueue === undefined ? undefined : signoffCount}
            detail="Students asking a mentor to check them off"
          />
        )}
        {canReview && (
          <StatLink
            to="/reviews"
            label="Tool checks waiting"
            value={reviewQueue === undefined ? undefined : handsOnReviewCount + lessonReviewCount}
            detail="Hands-on equipment checks and uploaded files"
          />
        )}
      </section>
    </div>
  );
}
