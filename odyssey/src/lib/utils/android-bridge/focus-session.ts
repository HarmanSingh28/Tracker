import { callNative, callNativeBool, hasNative } from "./core";

/**
 * Native focus session mirror (P8F-9).
 *
 * The phone keeps only an absolute end time. Nothing here accrues time or
 * starts a timer: a reopened page reads that end time and derives the truth.
 * An unreadable or missing session is always "no session running", never a
 * stale remaining number.
 */
export type NativeFocusMode = "timer" | "pomodoro";

export interface NativeFocusSession {
  running: boolean;
  /** Epoch ms the session ends; 0 when there is no session. */
  endAt: number;
  durationMs: number;
  mode: NativeFocusMode;
}

export const NO_NATIVE_FOCUS_SESSION: NativeFocusSession = {
  running: false,
  endAt: 0,
  durationMs: 0,
  mode: "timer",
};

/** Tolerates a missing bridge, an empty string and a malformed payload. */
export function parseNativeFocusSession(raw: string | undefined | null): NativeFocusSession {
  if (!raw) return NO_NATIVE_FOCUS_SESSION;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return NO_NATIVE_FOCUS_SESSION;
    const value = parsed as Record<string, unknown>;
    if (value.running !== true) return NO_NATIVE_FOCUS_SESSION;
    const endAt = Number(value.endAt);
    const durationMs = Number(value.durationMs);
    if (!Number.isFinite(endAt) || endAt <= 0 || !Number.isFinite(durationMs) || durationMs <= 0) {
      return NO_NATIVE_FOCUS_SESSION;
    }
    return {
      running: true,
      endAt,
      durationMs,
      mode: value.mode === "pomodoro" ? "pomodoro" : "timer",
    };
  } catch {
    return NO_NATIVE_FOCUS_SESSION;
  }
}

/** Remaining time from the phone's end timestamp, clamped at zero. */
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

/** Only countdown modes have an end; a stopwatch has none and stays web-only. */
export function startNativeFocusSession(
  endAt: number,
  durationMs: number,
  mode: NativeFocusMode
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

export function stopNativeFocusSession(): boolean {
  return callNativeBool("stopFocusSession");
}
