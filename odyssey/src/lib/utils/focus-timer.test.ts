import { describe, expect, it } from "vitest";
import {
  DEFAULT_FOCUS_CONFIG,
  focusMinutesFromElapsed,
  formatCountdown,
  formatGoalOption,
  formatMinutes,
  isValidFocusConfig,
  nextPhaseAfterComplete,
  NOT_SELECTED,
  plannedPhaseMs,
  remainingMs,
  ringOffset,
  splitDuration,
  TARGET_OPTIONS,
} from "./focus-timer";

describe("focus timer math (Stitch Focus page)", () => {
  it("formats countdowns without negative debt", () => {
    expect(formatCountdown(25 * 60_000)).toBe("25:00");
    expect(formatCountdown(3_600_000)).toBe("1:00:00");
    expect(formatCountdown(-1)).toBe("00:00");
  });

  it("clamps countdown remaining", () => {
    expect(remainingMs(100, 30)).toBe(70);
    expect(remainingMs(100, 130)).toBe(0);
  });

  it("banks only focus minutes, never break time", () => {
    expect(focusMinutesFromElapsed(DEFAULT_FOCUS_CONFIG, 25 * 60_000)).toBe(25);
    expect(focusMinutesFromElapsed(DEFAULT_FOCUS_CONFIG, 40 * 60_000)).toBe(25);
  });

  it("validates configurations", () => {
    expect(isValidFocusConfig(DEFAULT_FOCUS_CONFIG)).toBe(true);
    expect(isValidFocusConfig({ ...DEFAULT_FOCUS_CONFIG, focusMin: 0 })).toBe(false);
    expect(isValidFocusConfig({ ...DEFAULT_FOCUS_CONFIG, breakCount: -1 })).toBe(false);
  });

  it("splits durations for the drum wheels", () => {
    expect(splitDuration(90)).toEqual({ hours: 1, minutes: 30 });
    expect(splitDuration(25)).toEqual({ hours: 0, minutes: 25 });
  });

  it("computes ring offsets and minute labels", () => {
    expect(ringOffset(0, 86)).toBeCloseTo(2 * Math.PI * 86);
    expect(ringOffset(1, 86)).toBeCloseTo(0);
    expect(formatMinutes(60)).toBe("1h 0m");
    expect(formatMinutes(42)).toBe("42m");
  });

  it("offers daily goals in 30-minute steps", () => {
    expect(TARGET_OPTIONS[0]).toBe(NOT_SELECTED);
    expect(TARGET_OPTIONS.slice(1, 5)).toEqual([30, 60, 90, 120]);
    expect(TARGET_OPTIONS.slice(1).every((minutes) => minutes % 30 === 0)).toBe(true);
    expect(TARGET_OPTIONS.at(-1)).toBe(1440);
  });

  it("labels goal steps the way the owner reads them", () => {
    expect(formatGoalOption(NOT_SELECTED)).toBe("Not selected");
    expect(formatGoalOption(30)).toBe("30 min");
    expect(formatGoalOption(60)).toBe("1h");
    expect(formatGoalOption(90)).toBe("1h 30 min");
    expect(formatGoalOption(120)).toBe("2h");
    expect(formatGoalOption(720)).toBe("12h");
    expect(formatGoalOption(1440)).toBe("24h");
  });

  it("counts a timer session down in full; breaks are manual, never segments", () => {
    const cfg = { mode: "timer" as const, focusMin: 25, breakMin: 10, breakCount: 2 };
    // Selecting breaks must not shrink the countdown: 25 selected is 25:00.
    expect(plannedPhaseMs(cfg, "focus", 0)).toBe(25 * 60_000);
    expect(plannedPhaseMs(cfg, "break", 0)).toBe(10 * 60_000);
    expect(nextPhaseAfterComplete(cfg, "focus", 0)).toBeNull();
    expect(nextPhaseAfterComplete(cfg, "break", 0)).toEqual({ phase: "focus", segmentIndex: 0 });

    const watch = { mode: "stopwatch" as const, focusMin: 25, breakMin: 10, breakCount: 2 };
    expect(plannedPhaseMs(watch, "focus", 0)).toBe(Number.MAX_SAFE_INTEGER);
    expect(plannedPhaseMs(watch, "break", 0)).toBe(10 * 60_000);

    const pomo = { mode: "pomodoro" as const, focusMin: 25, breakMin: 5, breakCount: 0 };
    expect(nextPhaseAfterComplete(pomo, "focus", 0)).toEqual({ phase: "break", segmentIndex: 0 });
    expect(nextPhaseAfterComplete(pomo, "break", 0)).toEqual({ phase: "focus", segmentIndex: 1 });
  });
});
