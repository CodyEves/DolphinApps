import { useMutation, useQuery } from "convex/react";
import { CalendarX2, Loader2, Plus, Save, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ListSkeleton } from "@/components/ui/skeleton";
import { api } from "@convex/_generated/api";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Monday first, the way people read a school week. */
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

type Entry = { dayOfWeek: number; isActive: boolean; startMinutes: number };
type ClosedDay = { dayKey: string; label?: string };
type Draft = {
  isEnabled: boolean;
  schedule: Entry[];
  closedDays: ClosedDay[];
  seasonStartDayKey: string;
  seasonEndDayKey: string;
};

function toTime(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function fromTime(value: string) {
  const [hours = "0", minutes = "0"] = value.split(":");
  return Number(hours) * 60 + Number(minutes);
}

function closedLabel(dayKey: string) {
  return new Date(`${dayKey}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function errorText(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return message.match(/Uncaught Error:\s*([^\n]+)/)?.[1] ?? message;
}

/**
 * The one shop schedule: which days shop runs and when it opens, plus closed
 * days. Plans, #shop-today, reminders and the display all follow it. Opening
 * the session automatically is a separate switch.
 */
export function ShopScheduleCard() {
  const settings = useQuery(api.shopAttendance.getShopScheduleSettings, {});
  const save = useMutation(api.shopAttendance.updateShopScheduleSettings);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [newClosedDay, setNewClosedDay] = useState("");
  const [newClosedLabel, setNewClosedLabel] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  if (settings === undefined) return <ListSkeleton label="Loading schedule" />;

  const form: Draft = draft ?? {
    isEnabled: settings.isEnabled,
    schedule: settings.schedule,
    closedDays: settings.closedDays.map((day) => ({ dayKey: day.dayKey, label: day.label })),
    seasonStartDayKey: settings.seasonStartDayKey,
    seasonEndDayKey: settings.seasonEndDayKey,
  };
  const set = (patch: Partial<Draft>) => setDraft({ ...form, ...patch });
  const setDay = (dayOfWeek: number, patch: Partial<Entry>) =>
    set({
      schedule: DAYS.map((_, index) => {
        const entry = form.schedule.find((item) => item.dayOfWeek === index) ?? {
          dayOfWeek: index,
          isActive: false,
          startMinutes: 15 * 60,
        };
        return index === dayOfWeek ? { ...entry, ...patch } : entry;
      }),
    });

  function addClosedDay() {
    if (!newClosedDay) return;

    set({
      closedDays: [
        ...form.closedDays.filter((day) => day.dayKey !== newClosedDay),
        { dayKey: newClosedDay, label: newClosedLabel.trim() || undefined },
      ].sort((a, b) => a.dayKey.localeCompare(b.dayKey)),
    });
    setNewClosedDay("");
    setNewClosedLabel("");
  }

  async function handleSave() {
    setIsSaving(true);

    try {
      await save(form);
      setDraft(null);
      toast.success("Shop schedule saved.");
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Shop schedule</CardTitle>
        <CardDescription>
          The days shop runs and when it opens. Student plans, #shop-today and reminders all follow this.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="seasonStart">Season starts</Label>
            <Input
              id="seasonStart"
              type="date"
              value={form.seasonStartDayKey}
              onChange={(event) => set({ seasonStartDayKey: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="seasonEnd">Season ends</Label>
            <Input
              id="seasonEnd"
              type="date"
              value={form.seasonEndDayKey}
              onChange={(event) => set({ seasonEndDayKey: event.target.value })}
            />
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            Plans, #shop-today and DMs only run during the season. You can still open shop any day. No end date =
            students can plan 8 weeks ahead.
          </p>
        </div>

        <div className="grid gap-2">
          {DAY_ORDER.map((dayOfWeek) => {
            const entry = form.schedule.find((item) => item.dayOfWeek === dayOfWeek) ?? {
              dayOfWeek,
              isActive: false,
              startMinutes: 15 * 60,
            };

            return (
              <div key={dayOfWeek} className="grid grid-cols-[1fr_130px] items-center gap-3 rounded-md border p-3">
                <label className="flex items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={entry.isActive}
                    onChange={(event) => setDay(dayOfWeek, { isActive: event.target.checked })}
                  />
                  <span className="font-medium">{DAYS[dayOfWeek]}</span>
                </label>
                <Input
                  type="time"
                  aria-label={`${DAYS[dayOfWeek]} opening time`}
                  value={toTime(entry.startMinutes)}
                  disabled={!entry.isActive}
                  onChange={(event) => setDay(dayOfWeek, { startMinutes: fromTime(event.target.value) })}
                />
              </div>
            );
          })}
        </div>

        <div className="space-y-2">
          <Label className="flex items-center gap-2">
            <CalendarX2 className="size-4" />
            Closed days
          </Label>
          <p className="text-sm text-muted-foreground">Holidays and breaks. No plans, posts or reminders on these days.</p>
          {form.closedDays.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {form.closedDays.map((day) => (
                <li key={day.dayKey} className="flex items-center gap-1.5 rounded-md border bg-card py-1 pr-1 pl-2.5 text-sm">
                  <span className="font-medium">{closedLabel(day.dayKey)}</span>
                  {day.label && <span className="text-muted-foreground">· {day.label}</span>}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-6"
                    aria-label={`Remove ${closedLabel(day.dayKey)}`}
                    onClick={() => set({ closedDays: form.closedDays.filter((item) => item.dayKey !== day.dayKey) })}
                  >
                    <X className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid gap-2 sm:grid-cols-[170px_1fr_auto]">
            <Input type="date" aria-label="Closed day" value={newClosedDay} onChange={(event) => setNewClosedDay(event.target.value)} />
            <Input
              aria-label="Why it's closed (optional)"
              placeholder="Why (optional), e.g. Winter break"
              value={newClosedLabel}
              onChange={(event) => setNewClosedLabel(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") addClosedDay();
              }}
            />
            <Button type="button" variant="outline" disabled={!newClosedDay} onClick={addClosedDay}>
              <Plus className="size-4" />
              Add
            </Button>
          </div>
        </div>

        <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4"
            checked={form.isEnabled}
            onChange={(event) => set({ isEnabled: event.target.checked })}
          />
          <span>
            <span className="font-medium">Open shop automatically</span>
            <span className="block text-muted-foreground">
              Starts the shop session at the opening time so students can sign in without a mentor pressing Open.
            </span>
          </span>
        </label>

        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void handleSave()} disabled={isSaving || draft === null}>
            {isSaving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Save schedule
          </Button>
          <Button type="button" variant="outline" disabled={draft === null} onClick={() => setDraft(null)}>
            Reset
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
