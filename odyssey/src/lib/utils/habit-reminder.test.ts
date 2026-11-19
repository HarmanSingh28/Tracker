import { describe, it, expect } from "vitest";
import { normalizeHabitTime } from "./habit-reminder";

describe("normalizeHabitTime  -  HD9's fixed-time gate", () => {
  it("keeps the 24-hour value the time inputs write", () => {
    expect(normalizeHabitTime("07:30")).toBe("07:30");
    expect(normalizeHabitTime("23:05")).toBe("23:05");
  });

  it("reads the older 12-hour planned-time strings", () => {
    expect(normalizeHabitTime("7:30 AM")).toBe("07:30");
    expect(normalizeHabitTime("01:00 PM")).toBe("13:00");
    expect(normalizeHabitTime("12:05 am")).toBe("00:05");
    expect(normalizeHabitTime("12:05 PM")).toBe("12:05");
  });

  it("never guesses from an empty or unclear value", () => {
    expect(normalizeHabitTime("")).toBe("");
    expect(normalizeHabitTime("morning")).toBe("");
    expect(normalizeHabitTime("25:00")).toBe("");
    expect(normalizeHabitTime(undefined)).toBe("");
  });
});
