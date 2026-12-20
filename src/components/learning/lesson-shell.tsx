import { useConvexAuth } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import { BraunGrille, HardwareFader, OledDisplay, StatusLamp } from "@/components/hardware-ui";
import { checkTypeMeta } from "@/components/learning/learning-ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { MentorCheck, QuizCheck, SelfCheck } from "@/pages/learning-skill";
import { api } from "@convex/_generated/api";

export type LessonChapter = {
  id: string;
  title: string;
  minutes: number;
  render: () => ReactNode;
};

/**
 * Layout shared by every interactive lesson: a chapter list on the left,
 * one chapter at a time on the right, and Next/Back at the bottom.
 * The current chapter lives in the URL hash so links and refreshes keep your place.
 */
export function LessonShell({ title, chapters }: { title: string; chapters: LessonChapter[] }) {
  const location = useLocation();
  const navigate = useNavigate();
  const hash = location.hash.replace("#", "");
  const index = Math.max(0, chapters.findIndex((chapter) => chapter.id === hash));
  const chapter = chapters[index];
  const totalMinutes = chapters.reduce((sum, item) => sum + item.minutes, 0);
  const chapterProgress = Math.round(((index + 1) / Math.max(1, chapters.length)) * 100);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [index]);

  function go(target: number) {
    navigate({ hash: chapters[target].id });
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <nav aria-label="Lesson chapters" className="lg:sticky lg:top-24 lg:self-start">
        <div className="chassis-panel rounded-[16px] p-4">
          <Link to="/training" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden />
            Back to Learning
          </Link>
          <div className="chassis-seam mb-4 space-y-2 border-b pb-3.5">
            <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
              <span>EST. {totalMinutes} MIN</span>
              <span className="font-semibold text-foreground">
                CH {String(index + 1).padStart(2, "0")}/{String(chapters.length).padStart(2, "0")}
              </span>
            </div>
            <HardwareFader
              percent={chapterProgress}
              label={`Chapter ${index + 1} of ${chapters.length}`}
            />
          </div>
          <ol className="grid gap-1">
            {chapters.map((item, itemIndex) => {
              const isCurrent = itemIndex === index;
              const isDone = itemIndex < index;

              return (
                <li key={item.id}>
                  <Link
                    to={{ hash: item.id }}
                    aria-current={isCurrent ? "step" : undefined}
                    className={cn(
                      "flex items-start gap-2.5 rounded-[8px] px-2.5 py-2 text-sm transition-colors hover:bg-accent",
                      isCurrent
                        ? "te-key font-semibold text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    <span className="mt-1 flex items-center gap-1.5">
                      <StatusLamp
                        size="xs"
                        state={isCurrent ? "red" : isDone ? "green" : "off"}
                      />
                      <span className="font-mono text-[10.5px] font-medium tabular-nums">
                        {String(itemIndex + 1).padStart(2, "0")}
                      </span>
                    </span>
                    <span className="leading-snug">{item.title}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      </nav>

      <article className="min-w-0 max-w-3xl">
        <header className="mb-7">
          <OledDisplay className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tracking-[0.06em] text-white/55 uppercase">
                  <span className="text-[#60a5fa]">
                    CH {String(index + 1).padStart(2, "0")} / {String(chapters.length).padStart(2, "0")}
                  </span>
                  <span>·</span>
                  <span>{title}</span>
                  <span>·</span>
                  <span>{chapter.minutes} min</span>
                </div>
                <h1 className="text-[1.625rem] leading-tight font-semibold text-white sm:text-[1.95rem]">
                  {chapter.title}
                </h1>
              </div>
              <BraunGrille className="hidden h-6 w-20 shrink-0 rounded-[3px] opacity-60 sm:block" />
            </div>
          </OledDisplay>
        </header>

        <div key={chapter.id} className="animate-rise space-y-4 text-base leading-7 [&>p]:max-w-[65ch]">
          {chapter.render()}
        </div>

        <nav aria-label="Chapter navigation" className="mt-10 flex flex-wrap justify-between gap-3 border-t pt-5">
          {index > 0 ? (
            <Button variant="outline" className="te-key" onClick={() => go(index - 1)}>
              <ArrowLeft />
              {chapters[index - 1].title}
            </Button>
          ) : (
            <span />
          )}
          {index < chapters.length - 1 && (
            <Button className="te-key-red border-0" onClick={() => go(index + 1)}>
              Next: {chapters[index + 1].title}
              <ArrowRight />
            </Button>
          )}
        </nav>
      </article>
    </div>
  );
}

/**
 * The last chapter of a lesson: shows the linked skill's own check (quiz,
 * self-check, or mentor sign-off) so finishing the lesson counts in Learning.
 */
export function SkillCheckChapter({ seedKey, intro }: { seedKey: string; intro?: ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const skillId = useQuery(api.learning.skillIdBySeedKey, isAuthenticated ? { seedKey } : "skip");
  const data = useQuery(api.learning.skill, skillId ? { skillId } : "skip");

  if (!isAuthenticated) {
    return <p>Sign in to get credit for this skill.</p>;
  }

  if (skillId === undefined || (skillId && data === undefined)) {
    return (
      <div className="space-y-3" aria-busy>
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (!skillId || !data || data.notFound) {
    return (
      <p>
        This skill isn't published yet, so there is nothing to check off. A mentor can add it from Learning by clicking Load starter
        skills.
      </p>
    );
  }

  const { skill, progress } = data;
  const check = checkTypeMeta[skill.checkType];

  return (
    <>
      {intro}
      <p>
        This lesson counts toward the skill “{skill.title.replace(/^I can /, "")}”. {check.hint}
      </p>
      <div className="rounded-xl border bg-card p-5">
        <p className="mb-4 flex items-center gap-2 text-sm font-semibold">
          <check.icon className="size-4 text-primary" aria-hidden />
          {check.label}
        </p>
        {!data.canTrackProgress ? (
          <p className="text-sm text-muted-foreground">Your profile is view-only, so progress can't be saved.</p>
        ) : skill.checkType === "quiz" ? (
          <QuizCheck
            skillId={skill._id}
            questions={skill.quiz}
            passPercent={skill.passPercent}
            completedAt={progress?.status === "completed" ? progress.completedAt : undefined}
            bestPercent={progress?.quizBestPercent}
          />
        ) : skill.checkType === "self" ? (
          <SelfCheck skillId={skill._id} completedAt={progress?.status === "completed" ? progress.completedAt : undefined} />
        ) : (
          <MentorCheck skillId={skill._id} progress={progress} />
        )}
      </div>
      <p className="text-sm">
        <Link to={`/training/skills/${skill._id}`} className="text-primary hover:underline">
          Open the skill page
        </Link>{" "}
        for the practice task and more resources.
      </p>
    </>
  );
}

/** Pick-the-right-bucket exercise with instant feedback. */
export function Sorter<T extends string>({
  items,
  buckets,
}: {
  items: { text: string; answer: T; why: string }[];
  buckets: { value: T; label: string }[];
}) {
  return (
    <ol className="grid gap-3">
      {items.map((item, index) => (
        <SorterItem key={item.text} index={index} item={item} buckets={buckets} />
      ))}
    </ol>
  );
}


function SorterItem<T extends string>({
  index,
  item,
  buckets,
}: {
  index: number;
  item: { text: string; answer: T; why: string };
  buckets: { value: T; label: string }[];
}) {
  const [picked, setPicked] = useState<T | null>(null);
  const correct = picked === item.answer;

  return (
    <li className="rounded-lg border bg-card p-4">
      <p className="text-sm font-medium">
        <span className="mr-2 text-muted-foreground tabular-nums">{index + 1}.</span>
        {item.text}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {buckets.map((bucket) => (
          <Button
            key={bucket.value}
            type="button"
            size="sm"
            variant={picked === bucket.value ? (correct ? "default" : "destructive") : "outline"}
            onClick={() => setPicked(bucket.value)}
            aria-pressed={picked === bucket.value}
          >
            {bucket.label}
          </Button>
        ))}
      </div>
      {picked && (
        <p key={picked} className={cn("mt-3 text-sm", correct ? "animate-rise text-success" : "animate-shake text-destructive")}>
          <span className="font-semibold">{correct ? "Right. " : "Not quite. "}</span>
          {item.why}
        </p>
      )}
    </li>
  );
}
