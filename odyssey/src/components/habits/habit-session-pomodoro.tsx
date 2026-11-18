"use client";

/**
 * The Pomodoro timer half of the counted-habit session page (D2, 2026-11-09).
 *
 * Counts DOWN through a repeating focus → relax → focus cycle. Each focus
 * completion banks the elapsed minutes through the same store path the simple
 * timer uses. The relax phase is a break , it does not bank time.
 *
 * When the timer is stopped, the remaining time display becomes clickable:
 * tapping it opens an inline editor to change the current phase's duration.
 * This replaces the settings-gear approach for a cleaner experience.
 *
 * Presentational like `HabitSessionTimer`: all state lives in the session
 * modal, so an Edit-habit detour can bank running time on close.
 */

import { useState, useRef, useEffect } from "react";
import { type Habit } from "@/lib/db";
import { formatStopwatch, PomodoroSettings } from "@/lib/utils/session-timer";
import { getHabitColor } from "@/lib/utils/habit-colors";
import { Check, Pause, Play, RotateCcw } from "lucide-react";
import { SessionStartRipple } from "./session-start-ripple";

interface HabitSessionPomodoroProps {
  /** Null = the block-entry free session (D1/ADR 0009): neutral ring colour. */
  habit: Habit | null;
  settings: PomodoroSettings;
  phaseElapsedMs: number;
  phase: "focus" | "relax";
  running: boolean;
  /** True when the countdown is stopped with time still in the phase left to
   *  finish (Stop pressed mid-phase): the button becomes Resume, not Start. */
  paused: boolean;
  /** Total focus minutes banked this session (from the snapshot). */
  bankedMinutes: number;
  /** How many focus minutes are needed to mark the habit done for the day. */
  targetMinutes: number;
  /** D8: increments on every Start/Resume, re-keying the one-shot radar burst. */
  startPulse: number;
  onToggle: () => void;
  onRestart: () => void;
  /** Called when user edits the current phase duration while paused. */
  onEditPhaseDuration: (phase: "focus" | "relax", newMin: number) => void;
}

const RADIUS = 88;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function HabitSessionPomodoro({
  habit,
  settings,
  phaseElapsedMs,
  phase,
  running,
  paused,
  bankedMinutes,
  targetMinutes,
  startPulse,
  onToggle,
  onRestart,
  onEditPhaseDuration,
}: HabitSessionPomodoroProps) {
  const habitColor = habit ? getHabitColor(habit) : null;
  const phaseDurationMs =
    (phase === "focus" ? settings.focusMin : settings.relaxMin) * 60000;
  const remaining = Math.max(0, phaseDurationMs - phaseElapsedMs);
  const progress = Math.min(1, phaseElapsedMs / phaseDurationMs);

  // ── Inline edit when paused ─────────────────────────────────────────────
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const draftRef = useRef<HTMLInputElement | null>(null);

  const openEditor = () => {
    if (running) return;
    setDraft(String(phase === "focus" ? settings.focusMin : settings.relaxMin));
    setEditing(true);
  };

  const commitDraft = () => {
    setEditing(false);
    const parsed = parseInt(draft.trim(), 10);
    if (isNaN(parsed) || parsed <= 0) return;
    onEditPhaseDuration(phase, parsed);
  };

  useEffect(() => {
    if (editing) draftRef.current?.focus();
  }, [editing]);

  // How many focus sessions this session has contributed to the daily target
  const sessionContribution =
    targetMinutes > 0 ? Math.min(bankedMinutes, targetMinutes) : bankedMinutes;

  return (
    <div className="flex flex-col items-center gap-4 py-2">
      {/* Ring + clock  -  entire area is clickable when stopped */}
      <div
        className="relative w-[200px] h-[200px] flex items-center justify-center"
        onClick={running ? undefined : openEditor}
        aria-label={running ? "Timer running  -  stop to change duration" : "Tap to change the duration"}
        role={running ? undefined : "button"}
        tabIndex={running ? undefined : 0}
        onKeyDown={(e) => { if (!running && (e.key === "Enter" || e.key === " ")) openEditor(); }}
      >
        <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 200 200" aria-hidden="true">
          <circle
            cx="100" cy="100" r={RADIUS}
            className="stroke-outline/15"
            fill="none"
            strokeWidth="10"
          />
          <circle
            cx="100" cy="100" r={RADIUS}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            {...(habitColor ? { stroke: habitColor } : { className: "stroke-primary" })}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        </svg>

        {/* Clock display */}
        {editing ? (
          <input
            ref={draftRef}
            type="number"
            inputMode="numeric"
            min="1"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitDraft();
              if (e.key === "Escape") {
                // C10: cancel this inline edit, not the Pomodoro settings sheet.
                e.stopPropagation();
                setEditing(false);
              }
            }}
            className="w-28 text-4xl font-black font-mono text-on-surface text-center bg-surface-container-low border border-primary/40 rounded-2xl py-2 tabular-nums focus:ring-2 focus:ring-primary/40 outline-none"
          />
        ) : (
          <span className="text-4xl font-black font-mono text-on-surface tabular-nums tracking-tight pointer-events-none select-none">
            {formatStopwatch(remaining)}
          </span>
        )}

        {startPulse > 0 && <SessionStartRipple key={startPulse} />}
      </div>

      {/* tap to edit hint */}
      {!running && !editing && (
        <span className="text-[8px] font-mono text-on-surface-variant uppercase tracking-wide">
          tap to edit
        </span>
      )}

      {/* Focus banking banner */}
      {phase === "relax" && bankedMinutes > 0 && (
        <div
          role="status"
          className="w-full rounded-2xl border border-primary/40 bg-primary/10 px-4 py-3 flex items-center gap-2.5 animate-in fade-in zoom-in-95 duration-300"
        >
          <Check className="w-5 h-5 text-primary shrink-0" />
          <p className="text-xs text-on-surface">
            <span className="font-bold">{bankedMinutes} focus min banked.</span>
            {" "}Keep going  -  the break is earned.
          </p>
        </div>
      )}

      {/* Running log summary */}
      <p className="text-xs font-mono text-on-surface-variant">
        {sessionContribution > 0
          ? `${sessionContribution} of ${targetMinutes} min logged today`
          : targetMinutes > 0
            ? `${targetMinutes} min target`
            : `${bankedMinutes} min banked this session`}
      </p>

      {/* Controls */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onRestart}
          className="px-4 py-3 rounded-2xl bg-surface-container-high text-on-surface text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
          title="Reset the session to the beginning"
        >
          <RotateCcw className="w-4 h-4" />
          Restart
        </button>
        <button
          type="button"
          onClick={onToggle}
          className={`px-8 py-3 rounded-2xl text-sm font-bold shadow-lg flex items-center gap-2 cursor-pointer active:scale-95 transition-all ${
            running
              ? "bg-surface-container-high/80 text-on-surface shadow-none border border-outline/20"
              : "bg-primary text-on-primary shadow-primary/30"
          }`}
        >
          {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {running ? "Stop" : paused ? "Resume" : "Start"}
        </button>
      </div>
    </div>
  );
}
