"use client";

/**
 * P8F-17 Block Schedule: weekly auto-start focus sessions. Schedules are
 * stored in web storage and mirrored to the native exact-alarm scheduler;
 * at the start time the phone starts a session itself, enforced (and
 * surviving app close) by the native timer/watcher. A schedule that fires
 * while a session is already running is skipped, never stacked.
 */

import { useEffect, useState } from "react";
import { CalendarClock, Plus, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { readString, writeString } from "@/lib/utils/logger";
import {
  syncNativeFocusSchedules,
  type NativeSchedule,
} from "@/lib/utils/android-bridge";
import { DrumWheel } from "./drum-wheel";

const SCHEDULES_KEY = "odyssey_focus_schedules";
const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const DURATIONS = [5, 10, 15, 20, 25, 30, 45, 60, 90, 120, 180];

function loadSchedules(): NativeSchedule[] {
  try {
    const parsed: unknown = JSON.parse(readString(SCHEDULES_KEY, "[]"));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is NativeSchedule => {
      if (!item || typeof item !== "object") return false;
      const s = item as Partial<NativeSchedule>;
      return (
        typeof s.id === "string" &&
        Array.isArray(s.days) &&
        typeof s.startMinute === "number" &&
        typeof s.durationMin === "number"
      );
    });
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

export function FocusSchedulesSection() {
  const [schedules, setSchedules] = useState<NativeSchedule[]>(() => loadSchedules());
  const [showForm, setShowForm] = useState(false);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [hour, setHour] = useState(() => {
    const d = new Date(Date.now() + 5 * 60_000);
    return d.getHours();
  });
  const [minute, setMinute] = useState(() => {
    const d = new Date(Date.now() + 5 * 60_000);
    return Math.floor(d.getMinutes() / 5) * 5;
  });
  const [durationMin, setDurationMin] = useState(25);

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

  const toggleDay = (day: number) => {
    setDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  };

  const addSchedule = () => {
    if (days.length === 0) return;
    const schedule: NativeSchedule = {
      id: Date.now().toString(36),
      days: [...days].sort((a, b) => a - b),
      startMinute: hour * 60 + minute,
      durationMin,
      enabled: true,
    };
    persist([...schedules, schedule]);
    setShowForm(false);
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-sm font-bold text-on-surface flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-primary" />
          Scheduled focus
        </h2>
        {!showForm && (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            aria-label="Add a schedule"
            className="w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
      </div>

      {schedules.length === 0 && !showForm && (
        <p className="px-1 text-xs text-on-surface-variant">
          No schedules yet. Sessions can start themselves at set times, even with Odyssey closed.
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
                <span className="text-on-surface-variant font-semibold"> · {schedule.durationMin}m</span>
              </p>
              <p className="text-[11px] text-on-surface-variant mt-0.5 truncate">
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
        <div className="rounded-2xl bg-surface-container-low p-4 space-y-4">
          <div className="flex gap-1.5" role="group" aria-label="Schedule days">
            {DAY_LABELS.map((label, index) => {
              const day = index + 1;
              const active = days.includes(day);
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleDay(day)}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    active
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container text-on-surface-variant"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <DrumWheel label="Start hour" values={HOURS} value={hour} showLabel={false} onChange={setHour} />
            <DrumWheel label="Start minute" values={MINUTES} value={minute} showLabel={false} onChange={setMinute} />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant text-center mb-1">
              Duration (minutes)
            </p>
            <DrumWheel label="Duration minutes" values={DURATIONS} value={durationMin} showLabel={false} onChange={setDurationMin} />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={addSchedule}
              disabled={days.length === 0}
              className="flex-1 h-11 rounded-full bg-primary text-on-primary text-sm font-bold cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
            >
              Save schedule
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-5 h-11 rounded-full bg-surface-container text-on-surface text-sm font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
