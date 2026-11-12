/**
 * Wall-clock session timer math (D1/D2 session work, 2026-10-25).
 *
 * The elapsed time is computed from `Date.now()` at read time, never from a
 * counting interval: the session view ticks only to *display* the value, and a
 * page hidden for an hour answers with the true hour on the next tick. This is
 * the same correctness the app's day-rollover handling relies on , a timer
 * that accrues by interval goes wrong the moment the tab is backgrounded.
 *
 * Pure: every function takes its `now`, so the test suite pins the accounting
 * without a single fake clock.
 */

export interface TimerSnapshot {
  /** Epoch ms the current running span started; null while paused. */
  startedAt: number | null;
  /** Running time banked from spans that already ended. */
  accumulatedMs: number;
}

/** A paused timer at zero , the state the session view opens on. */
export function freshTimer(): TimerSnapshot {
  return { startedAt: null, accumulatedMs: 0 };
}

export function isTimerRunning(snapshot: TimerSnapshot): boolean {
  return snapshot.startedAt !== null;
}

/** Begin (or resume) from a paused state. Starting a running timer is a no-op:
 *  re-dispatching the start because of a re-render must never re-bank time. */
export function startTimer(snapshot: TimerSnapshot, now: number): TimerSnapshot {
  if (snapshot.startedAt !== null) return snapshot;
  return { startedAt: now, accumulatedMs: snapshot.accumulatedMs };
}

/** Stop the clock, banking the running span. Pausing a paused timer is a
 *  no-op for the same re-renders-never-re-bank reason: callers pause with
 *  `now = Date.now()` while the timer is long since stopped. */
export function pauseTimer(snapshot: TimerSnapshot, now: number): TimerSnapshot {
  if (snapshot.startedAt === null) return snapshot;
  return {
    startedAt: null,
    accumulatedMs: snapshot.accumulatedMs + Math.max(0, now - snapshot.startedAt),
  };
}

/** Total running time as of `now`; paused time is never added. */
export function timerElapsedMs(snapshot: TimerSnapshot, now: number): number {
  const running = snapshot.startedAt !== null ? Math.max(0, now - snapshot.startedAt) : 0;
  return snapshot.accumulatedMs + running;
}

/** mm:ss below the hour, h:mm:ss after; garbage clamps to 00:00 (the value is
 *  a display of running time , a negative "remaining" must render as debt). */
export function formatStopwatch(ms: number): string {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const s = total % 60;
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  const two = (v: number) => String(v).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Pomodoro timer (D2 Pomodoro layout, 2026-11-09).
//
// The session runs in cycles: focus → relax → focus → relax … Each transition
// banks the focus minutes into the habit log, then starts the next phase.
// The tick logic lives in the parent modal, identical to the simple timer (same
// 500ms setInterval reading Date.now() for correct background-tab accounting).
// ─────────────────────────────────────────────────────────────────────────────

export interface PomodoroSettings {
  focusMin: number;
  relaxMin: number;
}

export const DEFAULT_POMODORO: PomodoroSettings = {
  focusMin: 25,
  relaxMin: 5,
};

/**
 * Valid when focusMin > relaxMin > 0.
 * Both zero is caught first so the inequality is meaningful.
 */
export function isValidPomodoro(s: PomodoroSettings): boolean {
  return s.focusMin > s.relaxMin && s.focusMin > 0 && s.relaxMin > 0;
}

export type PomodoroPhase = "focus" | "relax";

export interface PomodoroSnapshot {
  /** Epoch ms the current phase started; null while paused. */
  startedAt: number | null;
  /** Focus minutes already banked this session. */
  bankedMinutes: number;
  /** How many focus→relax cycles have fully completed. */
  completedCycles: number;
  /** Which phase is currently running (focus or relax). */
  phase: PomodoroPhase;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function freshPomodoro(_focusMin: number, _relaxMin: number): PomodoroSnapshot {
  return {
    startedAt: null,
    bankedMinutes: 0,
    completedCycles: 0,
    phase: "focus" as PomodoroPhase,
  };
}

export function isPomodoroRunning(s: PomodoroSnapshot): boolean {
  return s.startedAt !== null;
}

/** Start (or resume) the current phase. Idempotent like the simple timer. */
export function startPomodoro(s: PomodoroSnapshot, now: number): PomodoroSnapshot {
  if (s.startedAt !== null) return s;
  return { ...s, startedAt: now };
}

/**
 * Pause, banking the running focus span if in focus phase.
 * Relax minutes are never banked (they are breaks, not work).
 */
export function pausePomodoro(
  s: PomodoroSnapshot,
  settings: PomodoroSettings,
  now: number,
): PomodoroSnapshot {
  if (s.startedAt === null) return s;
  const elapsed = Math.max(0, now - s.startedAt);
  const banked =
    s.phase === "focus" ? s.bankedMinutes + Math.floor(elapsed / 60000) : s.bankedMinutes;
  return { ...s, startedAt: null, bankedMinutes: banked };
}

/** Total elapsed ms in the current phase as of `now`. */
export function pomodoroPhaseElapsedMs(s: PomodoroSnapshot, now: number): number {
  if (s.startedAt === null) return 0;
  return Math.max(0, now - s.startedAt);
}

/** Duration of the current phase in ms. */
export function pomodoroPhaseDurationMs(phase: PomodoroPhase, settings: PomodoroSettings): number {
  return (phase === "focus" ? settings.focusMin : settings.relaxMin) * 60000;
}

/**
 * Advance to the next phase, banking focus minutes if leaving a focus phase.
 * Called by the parent tick callback when the current phase's duration expires.
 */
export function advancePomodoro(
  s: PomodoroSnapshot,
  settings: PomodoroSettings,
  now: number,
): PomodoroSnapshot {
  if (s.startedAt === null) return s; // paused  -  nothing to advance
  const elapsed = Math.max(0, now - s.startedAt);
  let banked = s.bankedMinutes;
  let cycles = s.completedCycles;
  let nextPhase: PomodoroPhase;
  if (s.phase === "focus") {
    // Bank this focus session and start relax
    banked += Math.floor(elapsed / 60000);
    nextPhase = "relax";
  } else {
    // Relax finished , one full cycle done, start next focus
    cycles += 1;
    nextPhase = "focus";
  }
  return { startedAt: now, bankedMinutes: banked, completedCycles: cycles, phase: nextPhase };
}
