"use client";

/**
 * P8F-17 Block Schedule form: an overlay sheet (same pattern as the Start
 * focus sheet) where the user pre-selects the session type and settings.
 * Nothing is started here; saving stores the schedule, and at the set time
 * a notification asks before that exact session runs.
 */

import { useState } from "react";
import { X } from "lucide-react";
import { useEscapeDismiss } from "@/lib/hooks/use-escape-dismiss";
import type { NativeSchedule } from "@/lib/utils/android-bridge";
import {
  BREAK_LENGTHS,
  POMODORO_BREAK_MINUTES,
  POMODORO_FOCUS_MINUTES,
} from "@/lib/utils/focus-timer";
import { DrumWheel } from "./drum-wheel";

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

const SECTION_HEADING =
  "text-[11px] font-bold uppercase tracking-widest text-on-surface-variant";

export function FocusScheduleForm({
  onSave,
  onClose,
}: {
  onSave: (schedule: NativeSchedule) => void;
  onClose: () => void;
}) {
  useEscapeDismiss(true, onClose);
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

  const toggleDay = (day: number) => {
    setDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  };

  const save = () => {
    if (days.length === 0) return;
    const focusMin =
      mode === "pomodoro" ? pomoFocusMin : mode === "timer" ? timerFocusMin : 25;
    onSave({
      id: Date.now().toString(36),
      days: [...days].sort((a, b) => a - b),
      startMinute: hour * 60 + minute,
      durationMin: focusMin,
      mode,
      focusMin,
      breakMin: mode === "pomodoro" ? pomoBreakMin : timerBreakMin,
      breakCount: mode === "timer" ? timerBreakCount : 0,
      enabled: true,
    });
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-surface-container-lowest/80 p-0 sm:p-4 animate-in fade-in duration-200"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Add schedule"
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-surface-container-lowest rounded-t-[32px] sm:rounded-[32px] border border-outline/10 shadow-2xl px-6 pt-3 pb-8 modal-sheet-in"
      >
        <div className="w-10 h-1.5 bg-outline-variant/60 rounded-full mx-auto mb-4" />
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-on-surface">Add schedule</h2>
            <p className="text-xs text-on-surface-variant">
              We will ask you before starting at the set time.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="p-1 bg-surface-container-low rounded-xl flex items-center gap-1" role="tablist" aria-label="Session type">
            {(Object.keys(MODE_LABELS) as ScheduleMode[]).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  mode === m
                    ? "bg-surface-container-lowest text-primary shadow-sm"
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
                      : "bg-surface-container-low text-on-surface-variant"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="relative bg-surface-container-low rounded-2xl p-4 border border-outline/10 overflow-hidden">
            <p className={`${SECTION_HEADING} text-center pb-1 border-b border-outline/10 mb-1`}>
              Select starting time
            </p>
            <div className="grid grid-cols-2 gap-3">
              <DrumWheel label="Start hour" values={HOURS} value={hour} showLabel={false} onChange={setHour} />
              <DrumWheel label="Start minute" values={MINUTES} value={minute} showLabel={false} onChange={setMinute} />
            </div>
          </div>

          {mode === "pomodoro" && (
            <div className="relative bg-surface-container-low rounded-2xl p-4 border border-outline/10 overflow-hidden">
              <div className="grid grid-cols-2 gap-3 pb-1 border-b border-outline/10 text-center mb-1">
                <span className={SECTION_HEADING}>Focus length</span>
                <span className={SECTION_HEADING}>Break length</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <DrumWheel label="Focus minutes" values={POMODORO_FOCUS_MINUTES} value={pomoFocusMin} showLabel={false} onChange={setPomoFocusMin} />
                <DrumWheel label="Break minutes" values={POMODORO_BREAK_MINUTES} value={pomoBreakMin} showLabel={false} onChange={setPomoBreakMin} />
              </div>
            </div>
          )}

          {mode === "timer" && (
            <div className="space-y-3">
              <div className="relative bg-surface-container-low rounded-2xl p-4 border border-outline/10 overflow-hidden">
                <p className={`${SECTION_HEADING} text-center pb-1 border-b border-outline/10 mb-1`}>
                  Total focus (minutes)
                </p>
                <DrumWheel label="Total focus minutes" values={TIMER_TOTALS} value={timerFocusMin} showLabel={false} onChange={setTimerFocusMin} />
              </div>
              <div className="bg-surface-container-low rounded-2xl p-4 border border-outline/10 flex flex-col gap-3">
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
              onClick={save}
              disabled={days.length === 0}
              className="flex-1 h-11 rounded-full bg-primary text-on-primary text-sm font-bold cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
            >
              Save schedule
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 h-11 rounded-full bg-surface-container-low text-sm font-bold text-on-surface cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
