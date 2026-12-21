import { useConvexAuth } from "@convex-dev/auth/react";
import { useMutation, useQuery } from "convex/react";
import { ArrowRight, GraduationCap } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import {
  HardwareFader,
  ModuleIconLens,
  OledDisplay,
} from "@/components/hardware-ui";
import {
  CheckTypeLabel,
  StatusPill,
  formatMinutes,
  groupByStage,
  statusMeta,
} from "@/components/learning/learning-ui";
import type { CheckType, PathColor, SkillStatus } from "@/components/learning/learning-ui";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

type SkillRow = {
  _id: Id<"learningSkills">;
  stage: string;
  title: string;
  checkType: CheckType;
  estimatedMinutes: number;
  isPublished: boolean;
  status: SkillStatus;
};

function countByStatus(skills: SkillRow[]) {
  return {
    done: skills.filter((skill) => skill.status === "completed").length,
    waiting: skills.filter((skill) => skill.status === "signoff_requested").length,
    needsWork: skills.filter((skill) => skill.status === "needs_work").length,
    total: skills.length,
  };
}

function nextSkill(skills: SkillRow[]) {
  return (
    skills.find((skill) => skill.status === "needs_work") ??
    skills.find((skill) => skill.status === null)
  );
}

export function LearningHomePage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const data = useQuery(api.learning.myLearning, isAuthenticated ? {} : "skip");
  const setFocusPath = useMutation(api.learning.setFocusPath);
  const loadStarterContent = useMutation(api.learning.loadStarterContent);
  const [selectedPathId, setSelectedPathId] = useState<Id<"learningPaths"> | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);

  const paths = data?.paths ?? [];
  const activePath =
    paths.find((path) => path._id === selectedPathId) ??
    paths.find((path) => path._id === data?.focusPathId) ??
    paths[0];

  function choosePath(pathId: Id<"learningPaths">) {
    setSelectedPathId(pathId);

    if (data?.canTrackProgress) {
      void setFocusPath({ pathId }).catch(() => undefined);
    }
  }

  async function handleSeed() {
    setIsSeeding(true);

    try {
      const result = await loadStarterContent({});
      toast.success(`Added ${result.pathsAdded} paths and ${result.skillsAdded} skills`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't load the starter skills");
    } finally {
      setIsSeeding(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeading
        title="Your skills by path"
        description="Work through these at your own pace. Each skill ends with a self-check, a quiz, or a mentor sign-off."
      />

      {!isLoading && !isAuthenticated && (
        <Card className="chassis-panel overflow-hidden rounded-[18px] p-0">
          <div className="chassis-seam flex items-center justify-between border-b px-6 py-4">
            <div className="flex items-center gap-2.5">
              <ModuleIconLens icon={GraduationCap} accent="blue" size="sm" />
              <span className="text-xs text-muted-foreground font-medium">
                Learning Paths
              </span>
            </div>
          </div>
          <CardHeader className="justify-items-center px-6 py-7 text-center">
            <CardTitle>Sign in to see your skills</CardTitle>
            <CardDescription>Your progress is saved to your team account.</CardDescription>
            <div className="pt-2">
              <Button asChild className="te-key-red border-0">
                <Link to="/auth">Sign in</Link>
              </Button>
            </div>
          </CardHeader>
        </Card>
      )}

      {isAuthenticated && data === undefined && (
        <ListSkeleton label="Loading your skills" />
      )}

      {data && paths.length === 0 && (
        <Card className="border-dashed">
          <CardHeader className="items-center gap-3 text-center">
            <CardTitle>No skills yet</CardTitle>
            <CardDescription className="max-w-md">
              {data.canEdit
                ? "Load the starter skills for Mechanical & Design, Electrical & Control Systems, and Business, Media & Outreach. You can edit them afterward."
                : "Your mentors haven't published any skills yet. Check back soon."}
            </CardDescription>
            {data.canEdit && (
              <Button onClick={handleSeed} pending={isSeeding}>
                {"Load starter skills"}
              </Button>
            )}
          </CardHeader>
        </Card>
      )}

      {data && activePath && (
        <div className="grid gap-6">
          {paths.length > 1 && (
            <div role="tablist" aria-label="Learning paths" className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
              {paths.map((path) => {
                const counts = countByStatus(path.skills);
                const isActive = path._id === activePath._id;

                return (
                  <button
                    key={path._id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => choosePath(path._id)}
                    className={cn(
                      "inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold outline-none transition-[background-color,color,transform] duration-200 focus-visible:ring-[3px] focus-visible:ring-ring/45 active:scale-[0.97]",
                      isActive
                        ? "bg-[#16478e] text-white shadow-[0_6px_14px_-8px_rgb(22_71_142/0.9)] dark:bg-[#2460b8]"
                        : "bg-card text-muted-foreground shadow-card hover:text-foreground",
                    )}
                  >
                    {path.title}
                    <span className={cn("text-xs font-medium tabular-nums", isActive ? "text-white/75" : "text-muted-foreground")}>
                      {counts.done}/{counts.total}
                      {!path.isPublished && ", hidden"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <PathPanel
            title={activePath.title}
            summary={activePath.summary}
            color={activePath.color as PathColor}
            skills={activePath.skills}
            canTrackProgress={data.canTrackProgress}
          />
        </div>
      )}
    </div>
  );
}

function PathPanel({
  title,
  summary,
  skills,
  canTrackProgress,
}: {
  title: string;
  summary: string;
  color: PathColor;
  skills: SkillRow[];
  canTrackProgress: boolean;
}) {
  const counts = countByStatus(skills);
  const percent = counts.total === 0 ? 0 : Math.round((counts.done / counts.total) * 100);
  const upNext = nextSkill(skills);
  const stages = groupByStage(skills);

  return (
    <div className="grid gap-9">
      {/* One panel: where you are in this path, and the next skill to open. */}
      <OledDisplay className="p-6 sm:p-8">
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-end">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-white sm:text-[1.75rem]">{title}</h2>
              <p className="max-w-[52ch] text-[15px] leading-relaxed text-white/80">{summary}</p>
            </div>
            <div>
              <HardwareFader percent={percent} surface="brand" label={`${title} progress`} />
              <p className="mt-0.5 text-sm text-white/80 tabular-nums">
                {counts.done} of {counts.total} skills done
                {counts.waiting > 0 && `, ${counts.waiting} waiting on a mentor`}
                {counts.needsWork > 0 && `, ${counts.needsWork} to fix`}
              </p>
            </div>
          </div>

          {upNext ? (
            <div className="space-y-3 lg:justify-self-end lg:text-right">
              <div className="space-y-1">
                <p className="text-sm font-medium text-white/70">
                  {upNext.status === "needs_work" ? "Fix next" : "Up next"}, {formatMinutes(upNext.estimatedMinutes)}
                </p>
                <p className="text-lg leading-snug font-bold text-white">{upNext.title}</p>
              </div>
              <Button asChild size="lg" variant="cta">
                <Link to={`/training/skills/${upNext._id}`}>
                  {canTrackProgress ? "Start skill" : "Open skill"}
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
          ) : (
            <div className="max-w-sm space-y-1 lg:justify-self-end lg:text-right">
              <p className="text-lg font-bold text-white">{counts.waiting > 0 ? "Almost there" : "Path complete"}</p>
              <p className="text-sm leading-relaxed text-white/80">
                {counts.waiting > 0
                  ? "Everything else is done. Your mentor sign-offs are in the queue."
                  : "You've finished every skill in this path. Try another path to cross-train."}
              </p>
            </div>
          )}
        </div>
      </OledDisplay>

      <div className="grid gap-8">
        {stages.map((group) => {
          const stageDone = group.items.filter((skill) => skill.status === "completed").length;

          return (
            <section key={group.stage} aria-labelledby={`stage-${group.stage}`} className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 id={`stage-${group.stage}`} className="flex items-center gap-2 text-base font-semibold">
                  {group.stage}
                </h3>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {stageDone} of {group.items.length}
                </span>
              </div>
              <ul className="chassis-panel divide-y overflow-hidden rounded-[22px]">
                {group.items.map((skill) => {
                  const meta = statusMeta(skill.status, skill.checkType);

                  return (
                    <li key={skill._id}>
                      <Link
                        to={`/training/skills/${skill._id}`}
                        className="group flex items-start gap-3.5 px-4 py-3.5 transition-colors hover:bg-accent/70 focus-visible:bg-accent focus-visible:outline-none sm:px-5"
                      >
                        <meta.icon
                          className={cn(
                            "mt-0.5 size-5 shrink-0",
                            skill.status === "completed"
                              ? "text-emerald-500"
                              : skill.status === "signoff_requested"
                                ? "text-amber-500"
                                : skill.status === "needs_work"
                                  ? "text-rose-500"
                                  : "text-muted-foreground",
                          )}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1 space-y-1">
                          <span
                            className={cn(
                              "block text-[14.5px] font-medium leading-snug",
                              skill.status === "completed" && "text-muted-foreground",
                            )}
                          >
                            {skill.title}
                          </span>
                          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <CheckTypeLabel checkType={skill.checkType} />
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {formatMinutes(skill.estimatedMinutes)}
                            </span>
                            {!skill.isPublished && (
                              <span className="text-xs text-muted-foreground">Hidden from students</span>
                            )}
                          </span>
                        </span>
                        <span className="hidden shrink-0 sm:block">
                          {skill.status && skill.status !== "completed" && (
                            <StatusPill status={skill.status} checkType={skill.checkType} />
                          )}
                        </span>
                        <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground opacity-40 transition-all group-hover:translate-x-0.5 group-hover:text-foreground group-hover:opacity-100" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
