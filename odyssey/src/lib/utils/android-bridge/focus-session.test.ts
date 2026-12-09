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
      startAt: 2000,
      mode: "pomodoro",
      phase: "focus",
      segmentIndex: 0,
      plannedMs: 3000,
      bankedThrough: 2000,
      bankedSegment: -1,
      focusMin: 0,
      breakMin: 0,
      breakCount: 0,
    });
    expect(parseNativeFocusSession('{"running":true,"endAt":9000,"durationMs":3000,"startAt":6000,"mode":"timer"}')).toEqual({
      running: true,
      endAt: 9000,
      durationMs: 3000,
      startAt: 6000,
      mode: "timer",
      phase: "focus",
      segmentIndex: 0,
      plannedMs: 3000,
      bankedThrough: 6000,
      bankedSegment: -1,
      focusMin: 0,
      breakMin: 0,
      breakCount: 0,
    });
    // Scheduled payload (native owns cycling): break phase reads through.
    expect(parseNativeFocusSession(
      '{"running":true,"endAt":20000,"durationMs":6000,"startAt":14000,"mode":"pomodoro","phase":"break","segmentIndex":2,"plannedMs":6000,"bankedThrough":14000,"bankedSegment":2,"focusMin":25,"breakMin":5,"breakCount":2}'
    )).toEqual({
      running: true,
      endAt: 20000,
      durationMs: 6000,
      startAt: 14000,
      mode: "pomodoro",
      phase: "break",
      segmentIndex: 2,
      plannedMs: 6000,
      bankedThrough: 14000,
      bankedSegment: 2,
      focusMin: 25,
      breakMin: 5,
      breakCount: 2,
    });
  });

  it("reads an open-ended stopwatch session from its start instant only", () => {
    expect(parseNativeFocusSession('{"running":true,"endAt":0,"durationMs":0,"startAt":4000,"mode":"stopwatch"}')).toEqual({
      running: true,
      endAt: 0,
      durationMs: 0,
      startAt: 4000,
      mode: "stopwatch",
      phase: "focus",
      segmentIndex: 0,
      plannedMs: 0,
      bankedThrough: 4000,
      bankedSegment: -1,
      focusMin: 0,
      breakMin: 0,
      breakCount: 0,
    });
    expect(parseNativeFocusSession('{"running":true,"endAt":0,"durationMs":0,"mode":"stopwatch"}')).toEqual(
      NO_NATIVE_FOCUS_SESSION
    );
    expect(parseNativeFocusSession('{"running":true,"endAt":0,"durationMs":0,"startAt":0,"mode":"stopwatch"}')).toEqual(
      NO_NATIVE_FOCUS_SESSION
    );
  });

  it("derives remaining from the absolute end, never from an accrued tick", () => {
    const session = { ...NO_NATIVE_FOCUS_SESSION, running: true, endAt: 5000, durationMs: 3000, startAt: 2000 };
    expect(nativeFocusRemainingMs(session, 1000)).toBe(4000);
    expect(nativeFocusRemainingMs(session, 5000)).toBe(0);
    expect(nativeFocusRemainingMs(session, 9000)).toBe(0);
    expect(nativeFocusRemainingMs(NO_NATIVE_FOCUS_SESSION, 1000)).toBe(0);
  });
});
