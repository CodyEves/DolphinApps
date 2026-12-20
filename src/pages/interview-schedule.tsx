import { useQuery } from "convex/react";
import { CalendarClock, MapPin, Search } from "lucide-react";
import { useState } from "react";

import { BraunGrille, ModuleIconLens, OledDisplay, StatusLamp } from "@/components/hardware-ui";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageSkeleton } from "@/components/ui/skeleton";
import { INTERVIEW_ROUND_SLUG, formatDay, formatTime, formatTimeRange, todayIso } from "@/lib/interviews";
import { cn } from "@/lib/utils";
import { api } from "@convex/_generated/api";

/** Public interview schedule. No login: shows only what mentors last published. */
export function InterviewSchedulePage() {
  const data = useQuery(api.interviews.publicSchedule, { slug: INTERVIEW_ROUND_SLUG });
  const [search, setSearch] = useState("");

  if (data === undefined) {
    return <PageSkeleton />;
  }

  const published = data?.published;
  const title = data?.title ?? "Interviews";

  if (!published || published.slots.length === 0) {
    return (
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-6 font-heading text-[1.625rem] leading-tight font-semibold sm:text-[1.875rem]">{title}</h1>
        <Card className="overflow-hidden rounded-[18px] p-0">
          <div className="chassis-seam flex items-center justify-between border-b px-6 py-4">
            <div className="flex items-center gap-2.5">
              <ModuleIconLens icon={CalendarClock} accent="amber" size="sm" />
              <span className="font-mono text-xs tracking-[0.08em] text-muted-foreground uppercase">
                Posted Schedule
              </span>
            </div>
            <BraunGrille className="h-5 w-20 rounded-[3px]" />
          </div>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="font-heading text-lg font-semibold">The interview schedule isn't posted yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Mentors are still putting it together. Check back here; your time will show up once it's published.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const needle = search.trim().toLowerCase();
  const today = todayIso();
  const rooms = new Set(published.slots.map((slot) => slot.room));
  const showRoom = rooms.size > 1;
  const dates = [...new Set(published.slots.map((slot) => slot.date))].sort();
  const matches = needle ? published.slots.filter((slot) => slot.name.toLowerCase().includes(needle)) : [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="chassis-panel overflow-hidden rounded-[18px]">
        <div className="chassis-seam flex items-center justify-between border-b px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-2">
            <StatusLamp state="green" size="xs" />
            <span className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
              Published Schedule
            </span>
          </div>
          <BraunGrille className="hidden h-5 w-20 rounded-[3px] sm:block" />
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          <OledDisplay className="p-5">
            <div className="space-y-2.5">
              <h1 className="font-heading text-2xl leading-tight font-semibold text-white sm:text-3xl">
                {title}
              </h1>
              {published.location && (
                <p className="flex items-center gap-2 font-mono text-sm text-[#60a5fa]">
                  <MapPin className="size-4 shrink-0" /> {published.location}
                </p>
              )}
              {published.message && (
                <p className="max-w-[65ch] text-sm leading-6 whitespace-pre-line text-white/70">
                  {published.message}
                </p>
              )}
              <p className="font-mono text-[11px] text-white/45 uppercase">
                Posted {new Date(published.at).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              </p>
            </div>
          </OledDisplay>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Find your name"
              aria-label="Find your name"
              className="h-11 pl-10 text-base"
            />
          </div>
        </div>
      </div>

      {needle && (
        <OledDisplay className="p-5" aria-live="polite">
          {matches.length === 0 ? (
            <p className="text-sm text-white/65">
              No one by that name on the schedule. Try your first name, or ask a mentor.
            </p>
          ) : (
            <ul className="space-y-3">
              {matches.map((slot) => (
                <li key={`${slot.date}-${slot.startMinutes}-${slot.room}`}>
                  <p className="font-heading text-lg font-semibold text-white">{slot.name}</p>
                  <p className="font-mono text-sm text-[#34d399]">
                    {formatDay(slot.date, "long")} · {formatTimeRange(slot.startMinutes, slot.durationMinutes)}
                    {showRoom && ` · ${slot.room}`}
                    {slot.note && <span className="text-white/55"> · {slot.note}</span>}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </OledDisplay>
      )}

      <div className="space-y-5">
        {dates.map((date) => {
          const daySlots = published.slots.filter((slot) => slot.date === date);
          return (
            <section key={date} className={cn("chassis-panel overflow-hidden rounded-[16px]", date < today && "opacity-60")}>
              <h2 className="chassis-seam flex items-baseline justify-between gap-2 border-b px-5 py-3 font-heading text-base font-semibold">
                {formatDay(date, "long")}
                <span className="font-mono text-xs font-normal text-muted-foreground uppercase">
                  {date < today ? "Done" : `${daySlots.length} slot${daySlots.length === 1 ? "" : "s"}`}
                </span>
              </h2>
              <ul className="divide-y px-5">
                {daySlots.map((slot) => {
                  const hit = needle && slot.name.toLowerCase().includes(needle);
                  return (
                    <li
                      key={`${slot.startMinutes}-${slot.room}`}
                      className={cn(
                        "grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 py-3 text-sm sm:grid-cols-[9rem_minmax(0,1fr)_auto]",
                        hit && "-mx-3 rounded-[8px] bg-primary/15 px-3",
                      )}
                    >
                      <span className="font-mono text-xs leading-5 whitespace-nowrap text-muted-foreground tabular-nums">
                        <span className="sm:hidden">{formatTime(slot.startMinutes)}</span>
                        <span className="hidden sm:inline">{formatTimeRange(slot.startMinutes, slot.durationMinutes)}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="font-medium">{slot.name}</span>
                        {slot.note && <span className="text-muted-foreground"> · {slot.note}</span>}
                      </span>
                      {showRoom && (
                        <span className="col-start-2 font-mono text-xs text-muted-foreground sm:col-start-auto">
                          {slot.room}
                        </span>
                      )}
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
