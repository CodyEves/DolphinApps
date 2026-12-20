import { useConvexAuth } from "@convex-dev/auth/react";
import { useMutation, useQuery } from "convex/react";
import { ArrowRight, CheckCircle2, GraduationCap } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import {
  BraunGrille,
  HardwareFader,
  ModuleIconLens,
  OledDisplay,
  StatusLamp,
  StepLedStrip,
} from "@/components/hardware-ui";
import {
  CheckTypeLabel,
  StatusPill,
  formatMinutes,
  groupByStage,
  pathIcon,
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

function pathAccent(slug: string): "blue" | "amber" | "red" | "neutral" {
  if (slug.startsWith("electrical")) return "amber";
  if (slug.startsWith("business")) return "red";
  if (slug.startsWith("mechanical")) return "blue";
  return "neutral";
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
        description="Pick your path, work through the skills at your own pace, and prove each one with a self-check, a quiz, or a mentor sign-off."
      />

      {!isLoading && !isAuthenticated && (
        <Card className="chassis-panel overflow-hidden rounded-[18px] p-0">
          <div className="chassis-seam flex items-center justify-between border-b px-6 py-4">
            <div className="flex items-center gap-2.5">
              <ModuleIconLens icon={GraduationCap} accent="blue" size="sm" />
              <span className="font-mono text-xs tracking-[0.08em] text-muted-foreground uppercase">
                Learning Paths
              </span>
            </div>
            <BraunGrille className="h-5 w-20 rounded-[3px]" />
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
          {/* Physical Channel Selector Keys */}
          <div role="tablist" aria-label="Learning paths" className="grid gap-3 sm:grid-cols-3">
            {paths.map((path, index) => {
              const Icon = pathIcon(path.slug);
              const counts = countByStatus(path.skills);
              const pct = counts.total > 0 ? Math.round((counts.done / counts.total) * 100) : 0;
              const isActive = path._id === activePath._id;

              return (
                <button
                  key={path._id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => choosePath(path._id)}
                  className={cn(
                    "te-key flex flex-col gap-3 rounded-[14px] p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                    isActive && "ring-2 ring-primary/50",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <ModuleIconLens
                      icon={Icon}
                      accent={isActive ? pathAccent(path.slug) : "neutral"}
                      size="sm"
                    />
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10.5px] text-muted-foreground">
                        CH 0{index + 1}
                      </span>
                      <StatusLamp state={isActive ? "red" : pct === 100 ? "green" : "off"} size="xs" />
                    </div>
                  </div>

                  <div className="min-w-0 space-y-2">
                    <span className="block truncate font-heading text-sm font-semibold">
                      {path.title}
                    </span>
                    <StepLedStrip percent={pct} steps={8} />
                    <span className="flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
                      <span>
                        {counts.done}/{counts.total} skills
                        {!path.isPublished && " · hidden"}
                      </span>
                      <span>{pct}%</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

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
    <div className="grid gap-6">
      <section className="chassis-panel overflow-hidden rounded-[18px] p-5 sm:p-6">
        <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr] lg:items-stretch">
          <OledDisplay className="flex flex-col justify-between gap-4 p-5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-white/45 uppercase">
                <span>ACTIVE PATH</span>
                <span className="text-[#60a5fa] tabular-nums">
                  {counts.done}/{counts.total} · {percent}%
                </span>
              </div>
              <h2 className="text-xl font-semibold text-white sm:text-2xl">{title}</h2>
              <p className="max-w-[55ch] text-sm leading-relaxed text-white/65">{summary}</p>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3.5">
              <div className="flex flex-wrap justify-between gap-2 font-mono text-[11px] text-white/50 tabular-nums">
                <span>COMPLETION</span>
                <span>
                  {counts.waiting > 0 && `${counts.waiting} AWAITING MENTOR`}
                  {counts.waiting > 0 && counts.needsWork > 0 && " · "}
                  {counts.needsWork > 0 && `${counts.needsWork} NEEDS WORK`}
                </span>
              </div>
              <StepLedStrip percent={percent} steps={12} />
            </div>
          </OledDisplay>

          <div className="milled-recess flex flex-col justify-between gap-4 rounded-[12px] p-5">
            {upNext ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">
                      {upNext.status === "needs_work" ? "Fix next" : "Up next"} · {upNext.stage}
                    </span>
                    <StatusLamp state={upNext.status === "needs_work" ? "red" : "blue"} size="xs" />
                  </div>
                  <p className="font-heading text-base font-semibold leading-snug">{upNext.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatMinutes(upNext.estimatedMinutes)} · <CheckTypeLabel checkType={upNext.checkType} />
                  </p>
                </div>

                <div className="space-y-3">
                  <HardwareFader
                    percent={percent}
                    tone={percent === 100 ? "green" : "blue"}
                    label={`${title} progress`}
                  />
                  <div className="flex justify-end">
                    <Button asChild size="sm" className="te-key-red border-0">
                      <Link to={`/training/skills/${upNext._id}`}>
                        {canTrackProgress ? "Start skill" : "Open skill"}
                        <ArrowRight className="size-4" />
                      </Link>
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-success">
                  <CheckCircle2 className="size-4" aria-hidden />
                  {counts.waiting > 0 ? "Almost there" : "Path complete"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {counts.waiting > 0
                    ? "Everything else is done. Your mentor sign-offs are in the queue."
                    : "You've finished every skill in this path. Try another path to cross-train."}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-5">
        {stages.map((group, stageIndex) => {
          const stageDone = group.items.filter((skill) => skill.status === "completed").length;
          const stageComplete = group.items.length > 0 && stageDone === group.items.length;

          return (
            <section key={group.stage} aria-labelledby={`stage-${group.stage}`} className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 id={`stage-${group.stage}`} className="flex items-center gap-2 text-base font-semibold">
                  <span className="font-mono text-xs text-muted-foreground">
                    {String(stageIndex + 1).padStart(2, "0")}
                  </span>
                  {group.stage}
                  {stageComplete && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-success/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-success uppercase">
                      <StatusLamp state="green" size="xs" />
                      Done
                    </span>
                  )}
                </h3>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {stageDone}/{group.items.length}
                </span>
              </div>
              <ul className="chassis-panel divide-y overflow-hidden rounded-[14px]">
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
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {formatMinutes(skill.estimatedMinutes)}
                            </span>
                            {!skill.isPublished && (
                              <span className="text-xs text-muted-foreground">Hidden from students</span>
                            )}
                          </span>
                        </span>
                        <span className="hidden shrink-0 sm:block">
                          {skill.status && <StatusPill status={skill.status} checkType={skill.checkType} />}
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
