"use client";

/**
 * P8F-17 Block Schedule: weekly tap-to-start focus sessions. The user
 * pre-selects the session type (Timer / Pomodoro / Stopwatch) and its
 * settings; at the scheduled time the phone posts a notification instead
 * of starting by itself, and tapping it starts that exact session.
 * Schedules are stored in web storage and mirrored to the native exact
 * alarm scheduler. A schedule that fires while a session is already
 * running is skipped, never stacked.
 */

import { useEffect, useState } from "react";
import { CalendarClock, Plus, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { readString, writeString } from "@/lib/utils/logger";
import {
  syncNativeFocusSchedules,
  type NativeSchedule,
} from "@/lib/utils/android-bridge";
import {
  BREAK_LENGTHS,
  POMODORO_BREAK_MINUTES,
  POMODORO_FOCUS_MINUTES,
} from "@/lib/utils/focus-timer";
import { DrumWheel } from "./drum-wheel";

const SCHEDULES_KEY = "odyssey_focus_schedules";
const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const TIMER_TOTALS = [5, 10, 15, 20, 25, 30, 45, 60, 90, 120, 180];

type ScheduleMode = NativeSchedule["mode"];

const MODE_LABELS: Record<ScheduleMode, string> = {
  timer: "Timer",
  pomodoro: "Pomodoro",
  stopwatch: "Stopwatch",
};

/** Normalizes stored schedules, including pre-mode legacy (timer) entries. */
function normalize(raw: Partial<NativeSchedule>): NativeSchedule | null {
  if (typeof raw.id !== "string" || !raw.id) return null;
  if (!Array.isArray(raw.days) || typeof raw.startMinute !== "number") return null;
  const mode: ScheduleMode =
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
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [mode, setMode] = useState<ScheduleMode>("timer");
  const [hour, setHour] = useState(() => {
    const d = new Date(Date.now() + 5 * 60_000);
    return d.getHours();
  });
  const [minute, setMinute] = useState(() => {
    const d = new Date(Date.now() + 5 * 60_000);
    return Math.floor(d.getMinutes() / 5) * 5;
  });
  const [timerFocusMin, setTimerFocusMin] = useState(25);
  const [timerBreakCount, setTimerBreakCount] = useState(2);
  const [timerBreakMin, setTimerBreakMin] = useState(10);
  const [pomoFocusMin, setPomoFocusMin] = useState(25);
  const [pomoBreakMin, setPomoBreakMin] = useState(5);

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
    const focusMin =
      mode === "pomodoro" ? pomoFocusMin : mode === "timer" ? timerFocusMin : 25;
    const schedule: NativeSchedule = {
      id: Date.now().toString(36),
      days: [...days].sort((a, b) => a - b),
      startMinute: hour * 60 + minute,
      durationMin: focusMin,
      mode,
      focusMin,
      breakMin: mode === "pomodoro" ? pomoBreakMin : timerBreakMin,
      breakCount: mode === "timer" ? timerBreakCount : 0,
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
        <div className="rounded-2xl bg-surface-container-low p-4 space-y-4">
          <div className="p-1 bg-surface-container-lowest rounded-xl flex items-center gap-1" role="tablist" aria-label="Session type">
            {(Object.keys(MODE_LABELS) as ScheduleMode[]).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  mode === m
                    ? "bg-primary text-on-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {MODE_LABELS[m]}
              </button>
            ))}
          </div>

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

          {mode === "pomodoro" && (
            <div className="grid grid-cols-2 gap-3">
              <DrumWheel label="Focus minutes" values={POMODORO_FOCUS_MINUTES} value={pomoFocusMin} showLabel={false} onChange={setPomoFocusMin} />
              <DrumWheel label="Break minutes" values={POMODORO_BREAK_MINUTES} value={pomoBreakMin} showLabel={false} onChange={setPomoBreakMin} />
            </div>
          )}

          {mode === "timer" && (
            <div className="space-y-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant text-center mb-1">
                  Total focus (minutes)
                </p>
                <DrumWheel label="Total focus minutes" values={TIMER_TOTALS} value={timerFocusMin} showLabel={false} onChange={setTimerFocusMin} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-on-surface">Breaks</p>
                  <p className="text-xs text-on-surface-variant">Rest periods between focus blocks</p>
                </div>
                <div className="flex items-center gap-1 bg-surface-container-lowest rounded-lg p-1">
                  <button
                    type="button"
                    aria-label="Decrease breaks"
                    disabled={timerBreakCount <= 0}
                    onClick={() => setTimerBreakCount(Math.max(0, timerBreakCount - 1))}
                    className="w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-primary disabled:opacity-40 cursor-pointer"
                  >
                    −
                  </button>
                  <span className="w-7 text-center text-sm font-bold tabular-nums text-on-surface">{timerBreakCount}</span>
                  <button
                    type="button"
                    aria-label="Increase breaks"
                    disabled={timerBreakCount >= 8}
                    onClick={() => setTimerBreakCount(Math.min(8, timerBreakCount + 1))}
                    className="w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-primary disabled:opacity-40 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
              {timerBreakCount > 0 && (
                <div className="flex gap-2 overflow-x-auto">
                  {BREAK_LENGTHS.map((length) => (
                    <button
                      key={length}
                      type="button"
                      onClick={() => setTimerBreakMin(length)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs whitespace-nowrap cursor-pointer transition-colors ${
                        timerBreakMin === length
                          ? "bg-primary text-on-primary font-semibold"
                          : "bg-surface-container-lowest text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      {length}m
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {mode === "stopwatch" && (
            <p className="text-xs text-on-surface-variant text-center">
              Runs until you stop it. No set duration.
            </p>
          )}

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
