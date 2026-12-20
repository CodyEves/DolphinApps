import { useAction, useMutation, useQuery } from "convex/react";
import { CheckCircle2, CircleDashed, Eye, Loader2, Pin, Save, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ListSkeleton } from "@/components/ui/skeleton";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { formatMinutes } from "@convex/lib/shopPlanTimes";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function minutesToTime(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function timeToMinutes(value: string) {
  const [hours = "0", minutes = "0"] = value.split(":");
  return Number(hours) * 60 + Number(minutes);
}

function clockTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function names(rows: { name: string }[], none = "Nobody") {
  return rows.length > 0 ? rows.map((row) => row.name).join(", ") : none;
}

function errorText(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return message.match(/Uncaught Error:\s*([^\n]+)/)?.[1] ?? message;
}

type Settings = {
  channel5199: string;
  channel9271: string;
  remindersEnabled: boolean;
  reminderMinutes: number;
  checkInPromptEnabled: boolean;
  checkInPromptDay: number;
  checkInPromptMinutes: number;
  planThroughDayKey: string;
  shopTodayChannel: string;
  shopTodayEnabled: boolean;
  shopTodayLeadMinutes: number;
};

function ShopTodayActions({ hasChannel }: { hasChannel: boolean }) {
  const preview = useAction(api.shopTodayImage.previewShopToday);
  const postNow = useAction(api.shopTodayImage.postShopTodayNow);
  const postButton = useAction(api.shopCommsSlack.postPlanButton);
  const [busy, setBusy] = useState<"preview" | "post" | "button" | null>(null);
  const [image, setImage] = useState<string | null>(null);

  async function run(kind: "preview" | "post" | "button") {
    setBusy(kind);

    try {
      if (kind === "preview") {
        const result = await preview({});
        setImage(result.dataUrl);
        if (!result.dataUrl) toast.message("Nobody has planned to come today, so there's nothing to draw yet.");
      } else if (kind === "post") {
        const result = await postNow({});
        toast.success(result.headcount > 0 ? `Posted today's picture (${result.headcount} coming).` : "Posted. Nobody has planned to come yet.");
      } else {
        await postButton({});
        toast.success("Posted the Plan my days button. Pin it in Slack so it stays at the top.");
      }
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void run("preview")}>
          {busy === "preview" ? <Loader2 className="size-4 animate-spin" /> : <Eye className="size-4" />}
          Preview today
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={busy !== null || !hasChannel} onClick={() => void run("post")}>
          {busy === "post" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          Post today now
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={busy !== null || !hasChannel} onClick={() => void run("button")}>
          {busy === "button" ? <Loader2 className="size-4 animate-spin" /> : <Pin className="size-4" />}
          Post plan button
        </Button>
      </div>
      {!hasChannel && <p className="text-xs text-muted-foreground">Save a #shop-today channel ID to post.</p>}
      {image && (
        <img src={image} alt="Preview of today's shop picture" className="w-full max-w-xl rounded-md border" />
      )}
    </div>
  );
}

function SettingsCard({ initial }: { initial: Settings }) {
  const updateSettings = useMutation(api.shopComms.updateSettings);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const form = draft ?? initial;
  const set = (patch: Partial<Settings>) => setDraft({ ...form, ...patch });

  async function save() {
    setIsSaving(true);

    try {
      await updateSettings(form);
      setDraft(null);
      toast.success("Shop plan settings saved.");
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Settings</CardTitle>
        <CardDescription>
          Where wrap-ups post, and when Dolphin Apps sends reminder DMs. Both messages are off until you turn them on.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="channel5199">5199 nightly updates channel ID</Label>
            <Input
              id="channel5199"
              placeholder="C0A4NGGLVU3"
              value={form.channel5199}
              onChange={(event) => set({ channel5199: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="channel9271">9271 nightly updates channel ID</Label>
            <Input
              id="channel9271"
              placeholder="C0A486CQC5C"
              value={form.channel9271}
              onChange={(event) => set({ channel9271: event.target.value })}
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          In Slack, open the channel, click its name, and copy the channel ID at the bottom of the About tab.
        </p>

        <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-[1fr_140px] sm:items-center">
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4"
              checked={form.remindersEnabled}
              onChange={(event) => set({ remindersEnabled: event.target.checked })}
            />
            <span>
              <span className="font-medium">Wrap-up reminders</span>
              <span className="block text-muted-foreground">
                On shop nights, DM people from each subsystem that hasn't posted. People who signed in get it; if nobody
                from a subsystem signed in, people who planned to come get it.
              </span>
            </span>
          </label>
          <Input
            type="time"
            aria-label="Wrap-up reminder time"
            value={minutesToTime(form.reminderMinutes)}
            disabled={!form.remindersEnabled}
            onChange={(event) => set({ reminderMinutes: timeToMinutes(event.target.value) })}
          />
        </div>

        <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-[1fr_140px_140px] sm:items-center">
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4"
              checked={form.checkInPromptEnabled}
              onChange={(event) => set({ checkInPromptEnabled: event.target.checked })}
            />
            <span>
              <span className="font-medium">Weekly check-in DM</span>
              <span className="block text-muted-foreground">
                Asks students and leads who haven't planned next week (Mon–Sun) which days they're coming.
              </span>
            </span>
          </label>
          <select
            aria-label="Weekly check-in day"
            className="h-9 rounded-md border bg-background px-2 text-sm disabled:opacity-50"
            value={form.checkInPromptDay}
            disabled={!form.checkInPromptEnabled}
            onChange={(event) => set({ checkInPromptDay: Number(event.target.value) })}
          >
            {DAYS.map((day, index) => (
              <option key={day} value={index}>
                {day}
              </option>
            ))}
          </select>
          <Input
            type="time"
            aria-label="Weekly check-in time"
            value={minutesToTime(form.checkInPromptMinutes)}
            disabled={!form.checkInPromptEnabled}
            onChange={(event) => set({ checkInPromptMinutes: timeToMinutes(event.target.value) })}
          />
        </div>

        <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-[1fr_180px] sm:items-center">
          <div className="text-sm">
            <Label htmlFor="planThrough" className="font-medium">
              Season ends
            </Label>
            <span className="block text-muted-foreground">
              Students can plan every shop day through this date on Shop &gt; My plan. Blank = the next 8 weeks.
            </span>
          </div>
          <Input
            id="planThrough"
            type="date"
            value={form.planThroughDayKey}
            onChange={(event) => set({ planThroughDayKey: event.target.value })}
          />
        </div>

        <div className="space-y-3 rounded-md border p-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_180px] sm:items-center">
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4"
                checked={form.shopTodayEnabled}
                onChange={(event) => set({ shopTodayEnabled: event.target.checked })}
              />
              <span>
                <span className="font-medium">#shop-today picture</span>
                <span className="block text-muted-foreground">
                  Before shop opens on scheduled days, posts a picture of who's coming, grouped by subsystem, with
                  about when each person gets there.
                </span>
              </span>
            </label>
            <select
              aria-label="When to post the shop-today picture"
              className="h-9 rounded-md border bg-background px-2 text-sm disabled:opacity-50"
              value={form.shopTodayLeadMinutes}
              disabled={!form.shopTodayEnabled}
              onChange={(event) => set({ shopTodayLeadMinutes: Number(event.target.value) })}
            >
              {[15, 30, 45, 60, 90, 120].map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} min before opening
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="shopTodayChannel">#shop-today channel ID</Label>
            <Input
              id="shopTodayChannel"
              placeholder="C0…"
              value={form.shopTodayChannel}
              onChange={(event) => set({ shopTodayChannel: event.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              Add the Dolphin Apps bot to the channel first (in the channel, type /invite @Dolphin Apps).
            </p>
          </div>
          <ShopTodayActions hasChannel={Boolean(initial.shopTodayChannel)} />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void save()} disabled={isSaving || draft === null}>
            {isSaving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Save settings
          </Button>
          <Button type="button" variant="outline" disabled={draft === null} onClick={() => setDraft(null)}>
            Reset
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function ShopPlansPanel() {
  const data = useQuery(api.shopComms.overview, {});
  const setMemberSubsystem = useMutation(api.shopComms.setMemberSubsystem);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  if (data === undefined) {
    return <ListSkeleton />;
  }

  async function changeSubsystem(userId: Id<"users">, seasonId: Id<"seasons">, value: string) {
    setBusyUserId(userId);

    try {
      await setMemberSubsystem({ userId, seasonId, subsystemId: value ? (value as Id<"subsystems">) : null });
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusyUserId(null);
    }
  }

  const teams = [...new Set(data.tonight.subsystems.map((row) => row.team))];

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Tonight's wrap-ups</CardTitle>
          <CardDescription>
            {data.tonight.shopTonight
              ? `${data.tonight.label}. Students post from the Dolphin Apps Home tab in Slack.`
              : `No shop session on ${data.tonight.label}.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {data.tonight.subsystems.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No subsystems yet. Add them for the active season in Parts &gt; Admin.
            </p>
          )}
          {teams.map((team) => (
            <div key={team} className="space-y-2">
              {teams.length > 1 && <p className="text-sm font-semibold">{team}</p>}
              <div className="grid gap-2">
                {data.tonight.subsystems
                  .filter((row) => row.team === team)
                  .map((row) => (
                    <div key={row.subsystemId} className="rounded-md border p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{row.name}</span>
                        {row.wrapup ? (
                          <Badge variant="success">
                            <CheckCircle2 />
                            Posted by {row.wrapup.postedBy}, {clockTime(row.wrapup.createdAt)}
                          </Badge>
                        ) : data.tonight.shopTonight ? (
                          <Badge variant="warning">
                            <CircleDashed />
                            Not posted
                          </Badge>
                        ) : null}
                      </div>
                      {data.tonight.shopTonight && (
                        <p className="mt-1 text-muted-foreground">
                          Signed in: {names(row.here)} · Planned: {names(row.planned)}
                        </p>
                      )}
                      {row.wrapup?.permalink && (
                        <a
                          className="mt-1 inline-block text-primary underline-offset-4 hover:underline"
                          href={row.wrapup.permalink}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open in Slack
                        </a>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Who's coming</CardTitle>
          <CardDescription>From students' shop plans (Slack or Shop &gt; My plan), earliest arrivals first.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2">
          {data.upcoming.length === 0 && (
            <p className="text-sm text-muted-foreground">No shop days are scheduled in the next two weeks.</p>
          )}
          {data.upcoming.map((day) => (
            <details key={day.dayKey} className="rounded-md border p-3 text-sm">
              <summary className="flex cursor-pointer items-center justify-between gap-2">
                <span className="font-medium">{day.label}</span>
                <Badge variant="secondary">{day.people.length} planned</Badge>
              </summary>
              <ul className="mt-2 grid gap-1 text-muted-foreground sm:grid-cols-2">
                {day.people.map((person) => (
                  <li key={person.userId}>
                    <span className="font-medium text-foreground tabular-nums">
                      {person.arrivalMinutes <= day.startMinutes ? "Opening" : formatMinutes(person.arrivalMinutes)}
                    </span>{" "}
                    {person.name}
                    {person.subsystem ? ` · ${person.subsystem}` : ""}
                  </li>
                ))}
                {day.people.length === 0 && <li>Nobody yet</li>}
              </ul>
            </details>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Planned vs. signed in</CardTitle>
          <CardDescription>
            Shop days in the last two weeks. A missing sign-in is worth asking about, not proof someone was absent.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2">
          {data.comparison.length === 0 && (
            <p className="text-sm text-muted-foreground">No shop sessions in the last two weeks.</p>
          )}
          {data.comparison.map((day) => (
            <details key={day.dayKey} className="rounded-md border p-3 text-sm">
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{day.label}</span>
                <span className="text-muted-foreground">
                  {day.plannedCount} planned · {day.signedInCount} signed in
                </span>
              </summary>
              <p className="mt-2">
                <span className="font-medium">Planned, no sign-in:</span> {names(day.plannedNoSignIn)}
              </p>
              <p className="mt-1">
                <span className="font-medium">Signed in, didn't plan:</span> {names(day.signedInNotPlanned)}
              </p>
            </details>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Subsystems</CardTitle>
          <CardDescription>
            Students pick their own in Slack when they plan their days. Fix anyone here.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {data.roster.length === 0 && <p className="text-sm text-muted-foreground">No active season.</p>}
          {data.roster.map((season) => {
            const unassigned = season.people.filter((person) => !person.subsystemId).length;
            return (
              <details key={season.seasonId} className="rounded-md border p-3 text-sm" open={data.roster.length === 1}>
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{season.team}</span>
                  <Badge variant={unassigned > 0 ? "warning" : "secondary"}>
                    {unassigned > 0 ? `${unassigned} not on a subsystem` : `${season.people.length} people`}
                  </Badge>
                </summary>
                <div className="mt-3 grid gap-2">
                  {[...season.people]
                    .sort((a, b) => Number(Boolean(a.subsystemId)) - Number(Boolean(b.subsystemId)))
                    .map((person) => (
                      <div key={person.userId} className="grid items-center gap-2 sm:grid-cols-[1fr_220px]">
                        <span>{person.name}</span>
                        <select
                          aria-label={`Subsystem for ${person.name}`}
                          className="h-9 rounded-md border bg-background px-2 text-sm disabled:opacity-50"
                          value={person.subsystemId ?? ""}
                          disabled={busyUserId === person.userId}
                          onChange={(event) =>
                            void changeSubsystem(person.userId, season.seasonId, event.target.value)
                          }
                        >
                          <option value="">Not on a subsystem</option>
                          {season.subsystems.map((subsystem) => (
                            <option key={subsystem.id} value={subsystem.id}>
                              {subsystem.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                </div>
              </details>
            );
          })}
        </CardContent>
      </Card>

      {data.canEditSettings && <SettingsCard initial={data.settings} />}
    </div>
  );
}
