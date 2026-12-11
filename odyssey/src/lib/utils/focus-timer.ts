/**
 * Focus timer math. Wall-clock based: elapsed time is derived from Date.now()
 * at read time, never accrued by an interval, so a hidden tab or a backgrounded
 * app returns the true value on its next read. Every function takes `now` so
 * tests pin the accounting without a fake clock.
 */

export type FocusMode = "timer" | "stopwatch" | "pomodoro";

export interface FocusConfig {
  mode: FocusMode;
  focusMin: number;
  breakMin: number;
  breakCount: number;
}

export const DEFAULT_FOCUS_CONFIG: FocusConfig = {
  mode: "timer",
  focusMin: 25,
  breakMin: 10,
  breakCount: 0,
};

/** 0 means the owner has not chosen a daily target yet. */
export const DEFAULT_DAILY_TARGET_MIN = 0;
/** 0 is the "Not selected" option, shown first in the goal wheel. */
export const NOT_SELECTED = 0;
/** Daily goal steps: every 30 minutes from 30 min up to 24 hours. */
export const TARGET_OPTIONS = [NOT_SELECTED, ...Array.from({ length: 48 }, (_, i) => (i + 1) * 30)];
export const BREAK_LENGTHS = [5, 10, 15, 30];
/** Pomodoro focus lengths: 5..600 minutes in steps of 5. */
export const POMODORO_FOCUS_MINUTES = Array.from({ length: 120 }, (_, i) => (i + 1) * 5);
/** Pomodoro break lengths: 5..30 minutes in steps of 5. */
export const POMODORO_BREAK_MINUTES = Array.from({ length: 6 }, (_, i) => (i + 1) * 5);

export function isValidFocusConfig(config: FocusConfig): boolean {
  if (!Number.isFinite(config.focusMin) || config.focusMin <= 0) return false;
  if (!Number.isFinite(config.breakCount) || config.breakCount < 0) return false;
  if (config.mode === "stopwatch") return true;
  return Number.isFinite(config.breakMin) && config.breakMin > 0;
}

export type FocusPhase = "focus" | "break";

/**
 * Split `focusMin` into `breakCount + 1` positive focus segments (remainder
 * placed on the final segment). If `focusMin <= breakCount`, caps segments so
 * every focus block is at least 1 minute.
 */
export function timerFocusSegments(focusMin: number, breakCount: number): number[] {
  const safeMin = Math.max(1, Math.floor(focusMin));
  const maxBreaks = Math.min(Math.max(0, Math.floor(breakCount)), safeMin - 1);
  const count = maxBreaks + 1;
  const base = Math.floor(safeMin / count);
  const rem = safeMin % count;
  return Array.from({ length: count }, (_, idx) => (idx === count - 1 ? base + rem : base));
}

/** Planned duration (ms) for the active focus or break phase. */
export function plannedPhaseMs(config: FocusConfig, phase: FocusPhase, segmentIndex: number): number {
  // A break is timed even inside a stopwatch session (manual break), so the
  // break length wins over the stopwatch's open-ended focus phase.
  if (phase === "break") return Math.max(1, config.breakMin) * 60_000;
  if (config.mode === "stopwatch") return Number.MAX_SAFE_INTEGER;
  if (config.mode === "pomodoro") return Math.max(1, config.focusMin) * 60_000;
  const segments = timerFocusSegments(config.focusMin, config.breakCount);
  const segMin = segments[Math.min(segmentIndex, segments.length - 1)] ?? config.focusMin;
  return segMin * 60_000;
}

/**
 * Next phase after a countdown phase completes, or null when the session is
 * finished. Pomodoro alternates focus <-> break until stopped by the user;
 * Timer runs breaks between segments and ends after the final focus segment.
 */
export function nextPhaseAfterComplete(
  config: FocusConfig,
  phase: FocusPhase,
  segmentIndex: number
): { phase: FocusPhase; segmentIndex: number } | null {
  if (config.mode === "stopwatch") return null;
  if (config.mode === "pomodoro") {
    if (phase === "focus") {
      return config.breakMin > 0 ? { phase: "break", segmentIndex } : { phase: "focus", segmentIndex: segmentIndex + 1 };
    }
    return { phase: "focus", segmentIndex: segmentIndex + 1 };
  }
  const segments = timerFocusSegments(config.focusMin, config.breakCount);
  if (phase === "focus") {
    return segmentIndex < segments.length - 1 ? { phase: "break", segmentIndex } : null;
  }
  return { phase: "focus", segmentIndex: segmentIndex + 1 };
}

/** Focus minutes that count toward the daily total. Breaks never count. */
export function focusMinutesFromElapsed(config: FocusConfig, elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  const capped = config.mode === "stopwatch" ? elapsedMs : Math.min(elapsedMs, config.focusMin * 60_000);
  return Math.floor(capped / 60_000);
}

/** Countdown remaining, clamped at zero. */
export function remainingMs(plannedMs: number, elapsedMs: number): number {
  if (!Number.isFinite(plannedMs) || plannedMs <= 0) return 0;
  const elapsed = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  return Math.max(0, plannedMs - elapsed);
}

/** mm:ss below an hour, h:mm:ss at or past it. Never renders a negative value. */
export function formatCountdown(ms: number): string {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const seconds = total % 60;
  const minutes = Math.floor(total / 60) % 60;
  const hours = Math.floor(total / 3600);
  const two = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${two(minutes)}:${two(seconds)}`;
}

/** Hours/minutes parts of a minute count, for the drum wheels. */
export function splitDuration(totalMin: number): { hours: number; minutes: number } {
  const safe = Number.isFinite(totalMin) && totalMin > 0 ? Math.floor(totalMin) : 0;
  return { hours: Math.floor(safe / 60), minutes: safe % 60 };
}

/** Ring dash offset for a fraction of a circle with the given radius. */
export function ringOffset(progress: number, radius: number): number {
  const circumference = 2 * Math.PI * radius;
  const clamped = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  return circumference * (1 - clamped);
}

/** "30 min", "1h", "1h 30 min" - the goal wheel and page copy share this. */
export function formatGoalOption(totalMin: number): string {
  if (totalMin === NOT_SELECTED) return "Not selected";
  const safe = Number.isFinite(totalMin) && totalMin > 0 ? Math.floor(totalMin) : 0;
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes} min`;
}

export function formatMinutes(totalMin: number): string {
  const safe = Number.isFinite(totalMin) && totalMin > 0 ? Math.floor(totalMin) : 0;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
