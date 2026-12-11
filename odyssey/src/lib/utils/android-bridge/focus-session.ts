import { callNative, callNativeBool, hasNative } from "./core";

/**
 * Native focus session mirror (P8F-9).
 *
 * The phone keeps only an absolute end time. Nothing here accrues time or
 * starts a timer: a reopened page reads that end time and derives the truth.
 * An unreadable or missing session is always "no session running", never a
 * stale remaining number.
 *
 * A stopwatch session is open-ended: it has a start instant and no end, and
 * blocking (D10) runs for as long as it is running. The web Stop is its only
 * end signal, same as before.
 */
export type NativeFocusMode = "timer" | "pomodoro" | "stopwatch";

export type NativeFocusPhase = "focus" | "break";

export interface NativeFocusSession {
  running: boolean;
  /** Epoch ms the session ends; 0 for a stopwatch or when there is no session. */
  endAt: number;
  durationMs: number;
  /** Epoch ms the session started; 0 when there is no session. */
  startAt: number;
  mode: NativeFocusMode;
  /** Current phase of the native schedule; "focus" for stopwatch/legacy. */
  phase: NativeFocusPhase;
  segmentIndex: number;
  /** Planned length of the current phase in ms. */
  plannedMs: number;
  /** Focus time ending at/before this instant is already banked by the web. */
  bankedThrough: number;
  /** Segment index of the last banked focus phase, or -1 when none. */
  bankedSegment: number;
  focusMin: number;
  breakMin: number;
  breakCount: number;
  /** Clock frozen by Pause; the session (and its restrictions) stay live. */
  paused: boolean;
  /** Phase time left when paused (countdown modes). */
  pausedRemainingMs: number;
  /** Phase time already spent when paused. */
  pausedElapsedMs: number;
  /** A manual break is running: restrictions lifted until it ends. */
  manualBreak: boolean;
  /** Focus time left in the frozen segment when the manual break began. */
  resumeRemainingMs: number;
  /** Stopwatch elapsed frozen when a manual break began a stopwatch session. */
  stopwatchElapsedMs: number;
  /** Manual breaks already taken in this session (the selected break count is the limit). */
  manualBreaksTaken: number;
}

export const NO_NATIVE_FOCUS_SESSION: NativeFocusSession = {
  running: false,
  endAt: 0,
  durationMs: 0,
  startAt: 0,
  mode: "timer",
  phase: "focus",
  segmentIndex: 0,
  plannedMs: 0,
  bankedThrough: 0,
  bankedSegment: -1,
  focusMin: 0,
  breakMin: 0,
  breakCount: 0,
  paused: false,
  pausedRemainingMs: 0,
  pausedElapsedMs: 0,
  manualBreak: false,
  resumeRemainingMs: 0,
  stopwatchElapsedMs: 0,
  manualBreaksTaken: 0,
};

/** Tolerates a missing bridge, an empty string and a malformed payload. */
export function parseNativeFocusSession(raw: string | undefined | null): NativeFocusSession {
  if (!raw) return NO_NATIVE_FOCUS_SESSION;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return NO_NATIVE_FOCUS_SESSION;
    const value = parsed as Record<string, unknown>;
    if (value.running !== true) return NO_NATIVE_FOCUS_SESSION;
    const mode: NativeFocusMode =
      value.mode === "pomodoro" ? "pomodoro" : value.mode === "stopwatch" ? "stopwatch" : "timer";
    const startAt = Number(value.startAt);
    if (mode === "stopwatch") {
      if (!Number.isFinite(startAt) || startAt <= 0) return NO_NATIVE_FOCUS_SESSION;
      return {
        running: true, endAt: 0, durationMs: 0, startAt, mode,
        phase: value.phase === "break" ? "break" : "focus",
        segmentIndex: Math.floor(Math.max(0, Number(value.segmentIndex) || 0)),
        plannedMs: Math.max(0, Number(value.plannedMs) || 0),
        bankedThrough: startAt, bankedSegment: -1,
        focusMin: Math.floor(Math.max(0, Number(value.focusMin) || 0)),
        breakMin: Math.floor(Math.max(0, Number(value.breakMin) || 0)),
        breakCount: Math.floor(Math.max(0, Number(value.breakCount) || 0)),
        paused: value.paused === true,
        pausedRemainingMs: Math.max(0, Number(value.pausedRemainingMs) || 0),
        pausedElapsedMs: Math.max(0, Number(value.pausedElapsedMs) || 0),
        manualBreak: value.manualBreak === true,
        resumeRemainingMs: Math.max(0, Number(value.resumeRemainingMs) || 0),
        stopwatchElapsedMs: Math.max(0, Number(value.stopwatchElapsedMs) || 0),
        manualBreaksTaken: Math.floor(Math.max(0, Number(value.manualBreaksTaken) || 0)),
      };
    }
    const endAt = Number(value.endAt);
    const durationMs = Number(value.durationMs);
    if (!Number.isFinite(endAt) || endAt <= 0 || !Number.isFinite(durationMs) || durationMs <= 0) {
      return NO_NATIVE_FOCUS_SESSION;
    }
    const resolvedStart = Number.isFinite(startAt) && startAt > 0 ? startAt : endAt - durationMs;
    const numOr = (raw: unknown, fallback: number): number => {
      const n = Number(raw);
      return Number.isFinite(n) && n >= 0 ? n : fallback;
    };
    const bankedSegmentRaw = Number(value.bankedSegment);
    return {
      running: true,
      endAt,
      durationMs,
      startAt: resolvedStart,
      mode,
      phase: value.phase === "break" ? "break" : "focus",
      segmentIndex: Math.floor(numOr(value.segmentIndex, 0)),
      plannedMs: numOr(value.plannedMs, durationMs),
      bankedThrough: numOr(value.bankedThrough, resolvedStart),
      bankedSegment: Number.isFinite(bankedSegmentRaw) ? Math.floor(bankedSegmentRaw) : -1,
      focusMin: Math.floor(numOr(value.focusMin, 0)),
      breakMin: Math.floor(numOr(value.breakMin, 0)),
      breakCount: Math.floor(numOr(value.breakCount, 0)),
      paused: value.paused === true,
      pausedRemainingMs: Math.max(0, numOr(value.pausedRemainingMs, 0)),
      pausedElapsedMs: Math.max(0, numOr(value.pausedElapsedMs, 0)),
      manualBreak: value.manualBreak === true,
      resumeRemainingMs: Math.max(0, numOr(value.resumeRemainingMs, 0)),
      stopwatchElapsedMs: Math.max(0, numOr(value.stopwatchElapsedMs, 0)),
      manualBreaksTaken: Math.floor(Math.max(0, numOr(value.manualBreaksTaken, 0))),
    };
  } catch {
    return NO_NATIVE_FOCUS_SESSION;
  }
}

/** Remaining time from the phone's end timestamp, clamped at zero. A stopwatch has no end, so this is 0. */
export function nativeFocusRemainingMs(session: NativeFocusSession, now: number): number {
  if (!session.running || !Number.isFinite(session.endAt) || session.endAt <= 0) return 0;
  return Math.max(0, session.endAt - now);
}

export function hasNativeFocusSession(): boolean {
  return hasNative("readFocusSession");
}

export function readNativeFocusSession(): NativeFocusSession {
  return parseNativeFocusSession(callNative<string>("readFocusSession"));
}

/** Only countdown modes have an end; use {@link startNativeStopwatchSession} for a stopwatch. */
export function startNativeFocusSession(
  endAt: number,
  durationMs: number,
  mode: "timer" | "pomodoro"
): boolean {
  if (
    !Number.isFinite(endAt) ||
    !Number.isFinite(durationMs) ||
    endAt <= Date.now() ||
    durationMs <= 0
  ) {
    return false;
  }
  return callNativeBool("startFocusSession", [Math.floor(endAt), Math.floor(durationMs), mode]);
}

/** D10: an open-ended stopwatch session so blocking covers stopwatch focus too. */
export function startNativeStopwatchSession(startAtMs: number): boolean {
  if (!Number.isFinite(startAtMs) || startAtMs <= 0 || startAtMs > Date.now()) return false;
  return callNativeBool("startStopwatchSession", [Math.floor(startAtMs)]);
}

export function hasNativeScheduledSession(): boolean {
  return hasNative("startFocusSessionScheduled");
}

export interface NativeSessionSchedule {
  endAt: number;
  durationMs: number;
  mode: "timer" | "pomodoro";
  phase: NativeFocusPhase;
  segmentIndex: number;
  focusMin: number;
  breakMin: number;
  breakCount: number;
  plannedMs: number;
  startAtMs: number;
  bankedThrough: number;
  bankedSegment: number;
}

/**
 * Starts a session whose focus/break schedule the native timer owns, so
 * phases keep cycling while Odyssey is closed. Falls back to the legacy
 * single-phase start on older APKs (web then drives transitions).
 */
export function startNativeSessionScheduled(schedule: NativeSessionSchedule): boolean {
  if (!Number.isFinite(schedule.endAt) || schedule.endAt <= Date.now()) return false;
  if (hasNativeScheduledSession()) {
    return callNativeBool("startFocusSessionScheduled", [
      Math.floor(schedule.endAt),
      Math.floor(schedule.durationMs),
      schedule.mode,
      schedule.phase,
      Math.floor(schedule.segmentIndex),
      Math.floor(schedule.focusMin),
      Math.floor(schedule.breakMin),
      Math.floor(schedule.breakCount),
      Math.floor(schedule.plannedMs),
      Math.floor(schedule.startAtMs),
      Math.floor(schedule.bankedThrough),
      Math.floor(schedule.bankedSegment),
    ]);
  }
  return startNativeFocusSession(schedule.endAt, schedule.durationMs, schedule.mode);
}

/** Records web banking progress natively so catch-up never double-banks. */
export function markNativeBankedThrough(throughMs: number, segment: number): void {
  if (!Number.isFinite(throughMs) || throughMs <= 0) return;
  callNativeBool("markFocusBankedThrough", [Math.floor(throughMs), Math.floor(segment)]);
}

export interface NativeSchedule {
  id: string;
  /** Weekday numbers, Monday=1 .. Sunday=7. */
  days: number[];
  /** Minutes after midnight the notification fires. */
  startMinute: number;
  /** Legacy single-block duration (kept in sync with focusMin on save). */
  durationMin: number;
  /** Pre-selected session type started when the notification is tapped. */
  mode: "timer" | "pomodoro" | "stopwatch";
  focusMin: number;
  breakMin: number;
  breakCount: number;
  enabled: boolean;
}

/** Mirror Block Schedules to the native alarm scheduler (no-op in browser). */
export function syncNativeFocusSchedules(schedules: NativeSchedule[]): void {
  callNativeBool("syncFocusSchedules", [JSON.stringify(schedules)]);
}

export function stopNativeFocusSession(): boolean {
  return callNativeBool("stopFocusSession");
}

/** Freezes the native phase clock; the session and its restrictions stay live. */
export function pauseNativeFocusSession(): boolean {
  return callNativeBool("pauseFocusSession");
}

export function hasNativeManualBreak(): boolean {
  return hasNative("startManualBreakSession");
}

export interface NativeManualBreak {
  breakMs: number;
  segmentIndex: number;
  focusMin: number;
  breakMin: number;
  breakCount: number;
  /** Focus time left in the frozen segment (timer mode). */
  resumeRemainingMs: number;
  /** Stopwatch elapsed frozen at break start (stopwatch mode). */
  stopwatchElapsedMs: number;
  originalMode: "timer" | "stopwatch";
}

/** Starts a manual break: restrictions lift for breakMs, then the frozen focus phase resumes. */
export function startNativeManualBreak(brk: NativeManualBreak): boolean {
  if (!Number.isFinite(brk.breakMs) || brk.breakMs <= 0) return false;
  return callNativeBool("startManualBreakSession", [
    Math.floor(brk.breakMs),
    Math.floor(brk.segmentIndex),
    Math.floor(brk.focusMin),
    Math.floor(brk.breakMin),
    Math.floor(brk.breakCount),
    Math.floor(brk.resumeRemainingMs),
    Math.floor(brk.stopwatchElapsedMs),
    brk.originalMode,
  ]);
}

/** Ends a manual break now and restores the frozen focus phase. */
export function resumeNativeManualBreak(): boolean {
  return callNativeBool("resumeManualBreak");
}
