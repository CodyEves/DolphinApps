import { useQuery } from "convex/react";
import { CheckCircle2, CircleDashed } from "lucide-react";
import { useEffect, useState } from "react";

import { StatusLamp } from "@/components/hardware-ui";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { api } from "@convex/_generated/api";
import { formatMinutes, formatShort } from "@convex/lib/shopPlanTimes";

/** Matches LATE_AFTER_MINUTES in convex/shopPlans.ts. */
const LATE_AFTER_MINUTES = 20;

type Status = "here" | "left" | "late" | "expected";

function shopMinutesNow() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return value("hour") * 60 + value("minute");
}

function clockTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

const STATUS_STYLE: Record<Status, string> = {
  here: "bg-success text-white",
  left: "bg-muted text-muted-foreground",
  late: "border border-warning text-warning",
  expected: "border border-border text-foreground",
};

/**
 * Tonight, live: who planned to come, who's signed in, who's late, by subsystem,
 * with each subsystem's wrap-up status. Updates as students plan and sign in.
 */
export function ShopTonightBoard() {
  const board = useQuery(api.shopPlans.tonightBoard, {});
  const [nowMinutes, setNowMinutes] = useState(shopMinutesNow);

  useEffect(() => {
    const interval = window.setInterval(() => setNowMinutes(shopMinutesNow()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  if (board === undefined) return <ListSkeleton label="Loading tonight" />;

  const statusOf = (person: (typeof board.groups)[number]["people"][number]): Status =>
    person.here
      ? "here"
      : person.left
        ? "left"
        : board.hadSession && nowMinutes >= person.arrivalMinutes + LATE_AFTER_MINUTES
          ? "late"
          : "expected";
  const everyone = board.groups.flatMap((group) => group.people);
  const counts = {
    here: everyone.filter((person) => statusOf(person) === "here").length,
    late: everyone.filter((person) => statusOf(person) === "late").length,
    expected: everyone.filter((person) => statusOf(person) === "expected").length,
    left: everyone.filter((person) => statusOf(person) === "left").length,
    walkIns: everyone.filter((person) => !person.planned).length,
  };
  const description = board.closedLabel !== null
    ? `Shop is closed today${board.closedLabel ? ` (${board.closedLabel})` : ""}.`
    : !board.isShopDay
      ? "Not a scheduled shop day."
      : board.sessionOpen
        ? "Shop is open."
        : board.hadSession
          ? "Shop has closed for today."
          : `Opens ${formatMinutes(board.startMinutes)}.`;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>
            {board.weekday} {board.dayLabel.split(" ")[1]}
          </CardTitle>
          <div className="flex flex-wrap gap-1.5">
            {board.hadSession ? (
              <>
                <Badge variant="success">{counts.here} here</Badge>
                {counts.late > 0 && <Badge variant="warning">{counts.late} late</Badge>}
                {counts.expected > 0 && <Badge variant="outline">{counts.expected} still coming</Badge>}
                {counts.left > 0 && <Badge variant="secondary">{counts.left} left</Badge>}
                {counts.walkIns > 0 && <Badge variant="secondary">{counts.walkIns} no plan</Badge>}
              </>
            ) : (
              <Badge variant="outline">{everyone.length} coming</Badge>
            )}
          </div>
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {board.groups.length === 0 ? (
          <p className="rounded-md border p-4 text-sm text-muted-foreground">
            Nobody has planned to come yet. Students plan with Plan my days in Slack or Shop &gt; My plan.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {board.groups.map((group) => {
              const here = group.people.filter((person) => statusOf(person) === "here").length;

              return (
                <div key={group.key} className="rounded-lg border bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-heading font-semibold">{group.title}</span>
                      {board.showTeams && group.team && <Badge variant="secondary">{group.team}</Badge>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {group.wrapup !== undefined && board.hadSession && (
                        group.wrapup ? (
                          group.wrapup.permalink ? (
                            <a href={group.wrapup.permalink} target="_blank" rel="noreferrer" title={`Posted by ${group.wrapup.postedBy}, ${clockTime(group.wrapup.createdAt)}`}>
                              <Badge variant="success">
                                <CheckCircle2 />
                                Wrap-up
                              </Badge>
                            </a>
                          ) : (
                            <Badge variant="success">
                              <CheckCircle2 />
                              Wrap-up
                            </Badge>
                          )
                        ) : (
                          <Badge variant="warning">
                            <CircleDashed />
                            No wrap-up
                          </Badge>
                        )
                      )}
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {board.hadSession ? `${here}/${group.people.length}` : group.people.length}
                      </span>
                    </div>
                  </div>
                  <ul className="mt-2 grid gap-1.5">
                    {group.people.map((person) => {
                      const status = statusOf(person);

                      return (
                        <li key={person.userId} className="flex items-center gap-2.5 text-sm">
                          <span
                            className={cn(
                              "inline-flex h-6 w-16 shrink-0 items-center justify-center gap-1 rounded-[6px] font-mono text-xs tabular-nums",
                              STATUS_STYLE[status],
                            )}
                          >
                            {status === "left" ? "left" : formatShort(person.arrivalMinutes)}
                          </span>
                          <span className={cn("min-w-0 truncate", status === "left" && "text-muted-foreground")}>
                            {person.name}
                          </span>
                          {status === "here" && <StatusLamp state="green" size="xs" />}
                          {status === "late" && <span className="text-xs font-medium text-warning">late</span>}
                          {!person.planned && <span className="text-xs text-muted-foreground">no plan</span>}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
