/**
 * P8F-2: pure math for the Focus page timer.
 *
 * The clock is wall-clock: a running span stores an absolute start (or end)
 * timestamp, so a hidden or reloaded screen answers with the true remaining
 * time instead of drifting with a counting interval. Every function takes
 * `now` so tests pin the accounting without a fake clock.
 */

export type FocusMode = "timer" | "stopwatch" | "pomodoro";

export interface FocusConfig {
  mode: FocusMode;
  /** Length of one focus stretch, in minutes. Used by timer and pomodoro. */
  focusMin: number;
  /** Break length in minutes. Used by timer and pomodoro. */
  breakMin: number;
  /** Number of breaks. Used by timer and stopwatch. */
  breakCount: number;
}

export const DEFAULT_FOCUS_CONFIG: FocusConfig = {
  mode: "timer",
  focusMin: 25,
  breakMin: 5,
  breakCount: 1,
};

export function isValidFocusConfig(config: FocusConfig): boolean {
  if (config.focusMin <= 0 || config.breakCount < 0) return false;
  if (config.mode === "stopwatch") return true;
  return config.breakMin > 0 && (config.breakCount === 0 || config.breakMin > 0);
}

/** Focus minutes actually counted toward the daily total, excluding breaks. */
export function focusMinutesFromElapsed(config: FocusConfig, elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  const totalMs =
    config.mode === "stopwatch"
      ? elapsedMs
      : Math.min(elapsedMs, config.focusMin * 60_000);
  return Math.floor(totalMs / 60_000);
}

/** Remaining time in a countdown, clamped at zero (never negative debt). */
export function remainingMs(plannedMs: number, elapsedMs: number): number {
  if (!Number.isFinite(plannedMs) || plannedMs <= 0) return 0;
  const elapsed = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  return Math.max(0, plannedMs - elapsed);
}

/** mm:ss below an hour, h:mm:ss at or past it. Never formats a negative value. */
export function formatCountdown(ms: number): string {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const seconds = total % 60;
  const minutes = Math.floor(total / 60) % 60;
  const hours = Math.floor(total / 3600);
  const two = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${two(minutes)}:${two(seconds)}`;
}

/** Total wall time the session will occupy, including configured breaks. */
export function plannedTotalMs(config: FocusConfig): number {
  const breaks = config.mode === "pomodoro" ? config.breakCount : config.breakCount;
  return (config.focusMin + config.breakMin * breaks) * 60_000;
}
