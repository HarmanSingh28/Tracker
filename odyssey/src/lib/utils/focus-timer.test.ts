import { describe, expect, it } from "vitest";
import {
  DEFAULT_FOCUS_CONFIG,
  focusMinutesFromElapsed,
  formatCountdown,
  formatMinutes,
  isValidFocusConfig,
  remainingMs,
  ringOffset,
  splitDuration,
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
});
