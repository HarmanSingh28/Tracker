import { describe, expect, it } from "vitest";
import {
  DEFAULT_FOCUS_CONFIG,
  focusMinutesFromElapsed,
  formatCountdown,
  isValidFocusConfig,
  plannedTotalMs,
  remainingMs,
} from "./focus-timer";

describe("P8F-2 focus timer math", () => {
  it("formats countdowns without negative debt", () => {
    expect(formatCountdown(25 * 60_000)).toBe("25:00");
    expect(formatCountdown(90_000)).toBe("01:30");
    expect(formatCountdown(3_600_000)).toBe("1:00:00");
    expect(formatCountdown(-50)).toBe("00:00");
    expect(formatCountdown(Number.NaN)).toBe("00:00");
  });

  it("clamps remaining time at zero", () => {
    expect(remainingMs(10, 4)).toBe(6);
    expect(remainingMs(10, 14)).toBe(0);
    expect(remainingMs(10, Number.NaN)).toBe(10);
  });

  it("banks only focus minutes, never break time", () => {
    expect(focusMinutesFromElapsed(DEFAULT_FOCUS_CONFIG, 25 * 60_000)).toBe(25);
    expect(focusMinutesFromElapsed(DEFAULT_FOCUS_CONFIG, 30 * 60_000)).toBe(25);
    expect(focusMinutesFromElapsed(DEFAULT_FOCUS_CONFIG, 0)).toBe(0);
    const stopwatch = { ...DEFAULT_FOCUS_CONFIG, mode: "stopwatch" as const };
    expect(focusMinutesFromElapsed(stopwatch, 30 * 60_000)).toBe(30);
  });

  it("validates configurations per mode", () => {
    expect(isValidFocusConfig(DEFAULT_FOCUS_CONFIG)).toBe(true);
    expect(isValidFocusConfig({ ...DEFAULT_FOCUS_CONFIG, mode: "stopwatch", focusMin: 0 })).toBe(false);
    expect(isValidFocusConfig({ ...DEFAULT_FOCUS_CONFIG, breakCount: -1 })).toBe(false);
  });

  it("totals planned wall time including breaks", () => {
    expect(plannedTotalMs(DEFAULT_FOCUS_CONFIG)).toBe(30 * 60_000);
  });
});
