import { describe, expect, it } from "vitest";
import type { Habit, HabitLog } from "@/lib/db";
import { getWeeklyReview, type WeeklyReview } from "./weekly-review";

/**
 * E4 - weekly review, companion to getWeekComparison.
 *
 * All numbers are derived from existing log rows through isHabitComplete.
 * A backfilled past day corrects the review; no schema field was added.
 *
 * Tested separately from the card because the card is a thin renderer;
 * the logic lives in the utility and must be right before it is wired.
 */

const DAILY = [1, 2, 3, 4, 5, 6, 7];

function mkHabit(over: Partial<Habit> = {}): Habit {
  return {
    id: "h1",
    userId: "u1",
    name: "Reading",
    icon: "book",
    category: "Growth",
    type: "simple",
    targetDays: DAILY,
    targetDaysPerWeek: 7,
    totalCompletions: 0,
    createdAt: "2026-01-01T10:00:00.000Z",
    ...over,
  } as Habit;
}

function mkLog(habitId: string, date: string, completed = true, value?: number): HabitLog {
  return {
    id: `${habitId}_${date}`,
    habitId,
    date,
    userId: "u1",
    completed,
    value,
    loggedAt: `2026-01-01T10:00:00.000Z`,
  };
}

describe("getWeeklyReview - data sufficiency", () => {
  it("returns null when getWeekComparison has nothing to compare", () => {
    // 2026-10-21 is a Wednesday; both weeks empty.
    const result = getWeeklyReview([], [], [], "2026-10-21");
    expect(result).toBeNull();
  });
});

describe("getWeeklyReview - fields", () => {
  it("returns trend, strongest habit, and warm closing when data exists", () => {
    const habits = [mkHabit({ id: "h1", name: "Reading" }), mkHabit({ id: "h2", name: "Sleep" })];
    // Week 1: Reading done Mon-Tue, Sleep done Mon only.
    const logs: HabitLog[] = [
      mkLog("h1", "2026-10-19", true),
      mkLog("h1", "2026-10-20", true),
      mkLog("h2", "2026-10-19", true),
    ];
    // Week 0: last week, Reading done Mon-Wed, Sleep done Mon-Wed (all 3 days).
    const prevLogs: HabitLog[] = [
      mkLog("h1", "2026-10-12", true),
      mkLog("h1", "2026-10-13", true),
      mkLog("h1", "2026-10-14", true),
      mkLog("h2", "2026-10-12", true),
      mkLog("h2", "2026-10-13", true),
      mkLog("h2", "2026-10-14", true),
    ];

    const result = getWeeklyReview(habits, [...logs, ...prevLogs], [
      { current: { due: 4, completed: 3, rate: 0.75, start: "2026-10-19", end: "2026-10-21" }, previous: { due: 6, completed: 6, rate: 1, start: "2026-10-12", end: "2026-10-14" }, deltaPp: -25 },
    ], "2026-10-21");

    expect(result).not.toBeNull();
    expect(result!.trend).toBe("down");
    expect(result!.strongest).not.toBeNull();
    expect(result!.strongest!.name).toBe("Reading"); // both habits were 100% over the days they logged (Reading 2/2, Sleep 1/1), tie broken by most days done
    expect(result!.needsAttention).not.toBeNull();
    expect(typeof result!.suggestedAction).toBe("string");
    expect(result!.warmClosing.length).toBeGreaterThan(0);
  });

  it("identifies the habit with the best completion rate as strongest", () => {
    const habits = [
      mkHabit({ id: "h1", name: "Reading" }),
      mkHabit({ id: "h2", name: "Exercise" }),
      mkHabit({ id: "h3", name: "Journal" }),
    ];
    // h1: 1/2 done, h2: 2/2 done, h3: 0/2 done (not logged).
    const logs: HabitLog[] = [
      mkLog("h1", "2026-10-19", true),
      mkLog("h2", "2026-10-19", true),
      mkLog("h2", "2026-10-20", true),
    ];
    const prevLogs: HabitLog[] = [];

    const result = getWeeklyReview(habits, logs, [
      { current: { due: 6, completed: 3, rate: 0.5, start: "2026-10-19", end: "2026-10-21" }, previous: { due: 0, completed: 0, rate: 0, start: "2026-10-12", end: "2026-10-14" }, deltaPp: 0 },
    ], "2026-10-21");

    expect(result?.strongest?.name).toBe("Exercise");
    expect(result?.needsAttention?.name).toBe("Journal");
  });

  it("returns null for strongest / needsAttention when only one habit is active", () => {
    const habits = [mkHabit({ id: "h1", name: "Reading" })];
    const logs: HabitLog[] = [mkLog("h1", "2026-10-19", true)];
    const prevLogs: HabitLog[] = [];

    const result = getWeeklyReview(habits, logs, [
      { current: { due: 1, completed: 1, rate: 1, start: "2026-10-19", end: "2026-10-19" }, previous: { due: 0, completed: 0, rate: 0, start: "2026-10-12", end: "2026-10-12" }, deltaPp: 0 },
    ], "2026-10-19");

    // With one habit, neither is "stronger" or "needs attention" - no comparison possible.
    expect(result?.strongest).toBeNull();
    expect(result?.needsAttention).toBeNull();
    expect(result?.suggestedAction).toBe("Keep it up!");
  });

  it("produces a suggested action with a habit name", () => {
    const habits = [mkHabit({ id: "h1", name: "Reading" }), mkHabit({ id: "h2", name: "Exercise" })];
    const logs: HabitLog[] = [
      mkLog("h1", "2026-10-19", true),
      mkLog("h2", "2026-10-19", false),
    ];
    const prevLogs: HabitLog[] = [];

    const result = getWeeklyReview(habits, logs, [
      { current: { due: 2, completed: 1, rate: 0.5, start: "2026-10-19", end: "2026-10-19" }, previous: { due: 0, completed: 0, rate: 0, start: "2026-10-12", end: "2026-10-12" }, deltaPp: 0 },
    ], "2026-10-19");

    expect(result?.needsAttention?.name).toBe("Exercise");
    expect(result?.suggestedAction).toContain("Exercise");
    expect(result?.strongest?.name).toBe("Reading");
  });
});
