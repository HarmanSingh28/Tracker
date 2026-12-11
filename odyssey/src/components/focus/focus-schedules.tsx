"use client";

/**
 * P8F-17 Block Schedule: weekly tap-to-start focus sessions. The user
 * pre-selects the session type (Timer / Pomodoro / Stopwatch) and its
 * settings; at the scheduled time the phone posts a notification instead
 * of starting by itself, and tapping it starts that exact session.
 * Schedules are stored in web storage and mirrored to the native exact
 * alarm scheduler. A schedule that fires while a session is already
 * running is skipped, never stacked. Adding one opens an overlay sheet
 * (FocusScheduleForm), like the Start focus sheet.
 */

import { useEffect, useState } from "react";
import { CalendarClock, Plus, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { readString, writeString } from "@/lib/utils/logger";
import {
  syncNativeFocusSchedules,
  type NativeSchedule,
} from "@/lib/utils/android-bridge";
import { FocusScheduleForm } from "./focus-schedule-form";

const SCHEDULES_KEY = "odyssey_focus_schedules";
const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Normalizes stored schedules, including pre-mode legacy (timer) entries. */
function normalize(raw: Partial<NativeSchedule>): NativeSchedule | null {
  if (typeof raw.id !== "string" || !raw.id) return null;
  if (!Array.isArray(raw.days) || typeof raw.startMinute !== "number") return null;
  const mode =
    raw.mode === "pomodoro" || raw.mode === "stopwatch" ? raw.mode : "timer";
  const legacyDuration =
    typeof raw.durationMin === "number" && raw.durationMin > 0 ? raw.durationMin : 25;
  return {
    id: raw.id,
    days: raw.days.filter((d): d is number => typeof d === "number" && d >= 1 && d <= 7),
    startMinute: raw.startMinute,
    durationMin: legacyDuration,
    mode,
    focusMin:
      typeof raw.focusMin === "number" && raw.focusMin > 0 ? raw.focusMin : legacyDuration,
    breakMin:
      typeof raw.breakMin === "number" && raw.breakMin >= 0
        ? raw.breakMin
        : mode === "pomodoro"
          ? 5
          : 10,
    breakCount: typeof raw.breakCount === "number" && raw.breakCount >= 0 ? raw.breakCount : 0,
    enabled: raw.enabled !== false,
  };
}

function loadSchedules(): NativeSchedule[] {
  try {
    const parsed: unknown = JSON.parse(readString(SCHEDULES_KEY, "[]"));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => (item && typeof item === "object" ? normalize(item as Partial<NativeSchedule>) : null))
      .filter((s): s is NativeSchedule => s !== null);
  } catch {
    return [];
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function daysSummary(days: number[]): string {
  return [...days]
    .sort((a, b) => a - b)
    .map((d) => DAY_LABELS[d - 1] ?? "")
    .filter(Boolean)
    .join(" · ");
}

function modeSummary(schedule: NativeSchedule): string {
  if (schedule.mode === "stopwatch") return "Stopwatch · until stopped";
  if (schedule.mode === "pomodoro") return `Pomodoro · ${schedule.focusMin}/${schedule.breakMin}m`;
  return `Timer · ${schedule.focusMin}m${schedule.breakCount > 0 ? ` · ${schedule.breakCount} breaks` : ""}`;
}

export function FocusSchedulesSection() {
  const [schedules, setSchedules] = useState<NativeSchedule[]>(() => loadSchedules());
  const [showForm, setShowForm] = useState(false);

  // Re-arm native alarms with the stored schedules whenever the page loads
  // (covers app updates and any missed sync).
  useEffect(() => {
    syncNativeFocusSchedules(loadSchedules());
    // Mount-only by design.
  }, []);

  const persist = (next: NativeSchedule[]) => {
    setSchedules(next);
    writeString(SCHEDULES_KEY, JSON.stringify(next));
    syncNativeFocusSchedules(next);
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-sm font-bold text-on-surface flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-primary" />
          Scheduled focus
        </h2>
        <button
          type="button"
          onClick={() => setShowForm(true)}
          aria-label="Add a schedule"
          className="w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {schedules.length === 0 && (
        <p className="px-1 text-xs text-on-surface-variant">
          No schedules yet. At the set time you will get a notification. Tap it to start that session.
        </p>
      )}

      <div className="space-y-2">
        {schedules.map((schedule) => (
          <div
            key={schedule.id}
            className="flex items-center gap-3 rounded-2xl bg-surface-container-low px-4 py-3"
          >
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold tabular-nums text-on-surface">
                {pad2(Math.floor(schedule.startMinute / 60))}:{pad2(schedule.startMinute % 60)}
              </p>
              <p className="text-[11px] text-on-surface-variant mt-0.5 truncate">
                {modeSummary(schedule)}
              </p>
              <p className="text-[11px] text-on-surface-variant truncate">
                {daysSummary(schedule.days) || "No days"}
              </p>
            </div>
            <Switch
              checked={schedule.enabled}
              onCheckedChange={(value) =>
                persist(schedules.map((s) => (s.id === schedule.id ? { ...s, enabled: value } : s)))
              }
              aria-label={`Enable schedule at ${pad2(Math.floor(schedule.startMinute / 60))}:${pad2(schedule.startMinute % 60)}`}
            />
            <button
              type="button"
              onClick={() => persist(schedules.filter((s) => s.id !== schedule.id))}
              aria-label="Delete schedule"
              className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant cursor-pointer shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {showForm && (
        <FocusScheduleForm
          onSave={(schedule) => {
            persist([...schedules, schedule]);
            setShowForm(false);
          }}
          onClose={() => setShowForm(false)}
        />
      )}
    </section>
  );
}
