import { useMutation, useQuery } from "convex/react";
import { CircleDashed, Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { PageHeading } from "@/components/page-heading";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { arrivalOptions } from "@convex/lib/shopPlanTimes";

type Choice = number | "no" | null;

const selectClass =
  "h-10 w-full rounded-md border bg-background px-2 text-sm disabled:opacity-50 sm:w-56";

function errorText(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return message.match(/Uncaught Error:\s*([^\n]+)/)?.[1] ?? message;
}

/** Monday of the week a YYYY-MM-DD day falls in (weeks run Mon–Sun, like Slack). */
function weekStart(dayKey: string) {
  const date = new Date(`${dayKey}T12:00:00Z`);
  const back = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - back);
  return date.toISOString().slice(0, 10);
}

function weekTitle(mondayKey: string) {
  const [, month, day] = mondayKey.split("-").map(Number);
  return `Week of ${month}/${day}`;
}

function toValue(choice: Choice) {
  return choice === null ? "" : String(choice);
}

function fromValue(value: string): Choice {
  if (!value) return null;
  if (value === "no") return "no";
  return Number(value);
}

export function ShopMyPlanPage() {
  const plan = useQuery(api.shopPlans.myPlan, {});
  const setMyDay = useMutation(api.shopPlans.setMyDay);
  const setMySubsystem = useMutation(api.shopPlans.setMySubsystem);
  const [savingDay, setSavingDay] = useState<string | null>(null);
  const [savingSubsystem, setSavingSubsystem] = useState(false);

  const weeks = useMemo(() => {
    const groups = new Map<string, NonNullable<typeof plan>["days"]>();


    for (const day of plan?.days ?? []) {
      const key = weekStart(day.dayKey);
      groups.set(key, [...(groups.get(key) ?? []), day]);
    }

    return [...groups.entries()];
  }, [plan]);

  if (plan === undefined) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeading title="My shop plan" description="Loading your shop days..." />
        <ListSkeleton />
      </div>
    );
  }

  if (plan === null) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeading title="My shop plan" description="Sign in with your own account to plan your shop days." />
      </div>
    );
  }

  async function changeDay(dayKey: string, value: string) {
    setSavingDay(dayKey);

    try {
      await setMyDay({ dayKey, choice: fromValue(value) });
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setSavingDay(null);
    }
  }

  async function changeSubsystem(value: string) {
    setSavingSubsystem(true);

    try {
      await setMySubsystem({ subsystemId: value ? (value as Id<"subsystems">) : null });
      toast.success("Subsystem saved.");
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setSavingSubsystem(false);
    }
  }

  const planned = plan.days.filter((day) => day.choice !== null).length;
  const open = plan.days.length - planned;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeading
        title="My shop plan"
        description="For each shop day, pick about when you'll get there, or Not coming. Change it any time; it saves as you go."
      />

      {plan.subsystems.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>My subsystem</CardTitle>
            <CardDescription>
              You're listed under it in #shop-today, and wrap-up reminders go to your subsystem.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-2">
            <select
              aria-label="My subsystem"
              className={selectClass}
              value={plan.mySubsystemId ?? ""}
              disabled={savingSubsystem}
              onChange={(event) => void changeSubsystem(event.target.value)}
            >
              <option value="">Not on a subsystem</option>
              {plan.subsystems.map((subsystem) => (
                <option key={subsystem.id} value={subsystem.id}>
                  {subsystem.name}
                </option>
              ))}
            </select>
            {savingSubsystem && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted-foreground">
          {plan.seasonStartLabel ? `Season starts ${plan.seasonStartLabel}. ` : ""}
          Shop days through {plan.throughLabel}
          {plan.isSeasonEnd ? " (end of season)" : ""}.
        </p>
        {plan.days.length > 0 && (
          <Badge variant={open > 0 ? "warning" : "success"}>
            {open > 0 ? `${open} not planned yet` : "All planned"}
          </Badge>
        )}
      </div>

      {plan.days.length === 0 && (
        <Card>
          <CardContent className="py-6 text-sm text-muted-foreground">
            No shop days are scheduled yet. Check back once the shop schedule is set.
          </CardContent>
        </Card>
      )}

      {weeks.map(([monday, days]) => {
        const weekOpen = days.filter((day) => day.choice === null).length;

        return (
          <Card key={monday}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base">{weekTitle(monday)}</CardTitle>
                {weekOpen > 0 && (
                  <span className="text-xs text-muted-foreground">{weekOpen} to plan</span>
                )}
              </div>
            </CardHeader>
            <CardContent className="divide-y">
              {days.map((day) => (
                <div
                  key={day.dayKey}
                  className="flex flex-col gap-1.5 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <label htmlFor={`day-${day.dayKey}`} className="flex items-center gap-2 text-sm font-medium">
                    {day.choice === null && <CircleDashed className="size-4 text-warning" aria-label="Not planned" />}
                    {day.label}
                    {savingDay === day.dayKey && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
                  </label>
                  <select
                    id={`day-${day.dayKey}`}
                    className={cn(selectClass, day.choice === null && "border-warning/60")}
                    value={toValue(day.choice)}
                    disabled={savingDay === day.dayKey}
                    onChange={(event) => void changeDay(day.dayKey, event.target.value)}
                  >
                    <option value="">Not planned yet</option>
                    {arrivalOptions(day.startMinutes).map((option) => (
                      <option key={option.minutes} value={option.minutes}>
                        Coming {option.label}
                      </option>
                    ))}
                    <option value="no">Not coming</option>
                  </select>
                </div>
              ))}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
