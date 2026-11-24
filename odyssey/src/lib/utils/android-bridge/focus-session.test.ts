import { describe, expect, it } from "vitest";
import {
  nativeFocusRemainingMs,
  NO_NATIVE_FOCUS_SESSION,
  parseNativeFocusSession,
} from "./focus-session";

describe("native focus session mirror (P8F-9)", () => {
  it("treats a missing or unreadable session as no session", () => {
    expect(parseNativeFocusSession(undefined)).toEqual(NO_NATIVE_FOCUS_SESSION);
    expect(parseNativeFocusSession("")).toEqual(NO_NATIVE_FOCUS_SESSION);
    expect(parseNativeFocusSession("not json")).toEqual(NO_NATIVE_FOCUS_SESSION);
    expect(parseNativeFocusSession('{"running":false}')).toEqual(NO_NATIVE_FOCUS_SESSION);
  });

  it("rejects a session whose end time is not a usable number", () => {
    expect(parseNativeFocusSession('{"running":true,"endAt":"soon","durationMs":1000}')).toEqual(
      NO_NATIVE_FOCUS_SESSION
    );
    expect(parseNativeFocusSession('{"running":true,"endAt":0,"durationMs":1000}')).toEqual(
      NO_NATIVE_FOCUS_SESSION
    );
  });

  it("reads a real session and its mode", () => {
    expect(parseNativeFocusSession('{"running":true,"endAt":5000,"durationMs":3000,"mode":"pomodoro"}')).toEqual({
      running: true,
      endAt: 5000,
      durationMs: 3000,
      mode: "pomodoro",
    });
  });

  it("derives remaining from the absolute end, never from an accrued tick", () => {
    const session = { running: true, endAt: 5000, durationMs: 3000, mode: "timer" as const };
    expect(nativeFocusRemainingMs(session, 1000)).toBe(4000);
    expect(nativeFocusRemainingMs(session, 5000)).toBe(0);
    expect(nativeFocusRemainingMs(session, 9000)).toBe(0);
    expect(nativeFocusRemainingMs(NO_NATIVE_FOCUS_SESSION, 1000)).toBe(0);
  });
});
