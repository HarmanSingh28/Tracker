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

    // Week totals: both habits are due Mon-Wed, Reading 2 done, Sleep 1 done.
    expect(result!.dueDays).toBe(6);
    expect(result!.doneDays).toBe(3);
    expect(result!.missedDays).toBe(3);
    // Monday was the only day every due habit came in (2 of 2).
    expect(result!.perfectDays).toBe(1);
    expect(result!.bestWeekday).toEqual({ name: "Mon", done: 2, due: 2 });
    // Rates are the comparison's, not re-derived, so the two cards agree.
    expect(result!.currentRate).toBe(0.75);
    expect(result!.previousRate).toBe(1);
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
    // The week totals still describe a single-habit week.
    expect(result?.dueDays).toBe(1);
    expect(result?.doneDays).toBe(1);
    expect(result?.missedDays).toBe(0);
    expect(result?.perfectDays).toBe(1);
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

  it("gives every measured habit a review row, weakest first", () => {
    const habits = [
      mkHabit({ id: "h1", name: "Reading" }),
      mkHabit({ id: "h2", name: "Exercise" }),
      mkHabit({ id: "h3", name: "Journal" }),
    ];
    // Mon 19 to Wed 21 is three due days each: Reading 1, Exercise 2, Journal 0.
    const logs: HabitLog[] = [
      mkLog("h1", "2026-10-19", true),
      mkLog("h2", "2026-10-19", true),
      mkLog("h2", "2026-10-20", true),
    ];

    const result = getWeeklyReview(habits, logs, [
      { current: { due: 9, completed: 3, rate: 0.33, start: "2026-10-19", end: "2026-10-21" }, previous: { due: 0, completed: 0, rate: 0, start: "2026-10-12", end: "2026-10-14" }, deltaPp: 0 },
    ], "2026-10-21");

    // Weakest first, so the biggest gap is the first thing the sheet shows.
    expect(result?.habits.map((h) => h.name)).toEqual(["Journal", "Reading", "Exercise"]);
    expect(result?.habits.map((h) => `${h.done}/${h.due}`)).toEqual(["0/3", "1/3", "2/3"]);

    // These habits all existed last week, so a silent week is a real 0%, not "new".
    expect(result?.habits[0].prevRate).toBe(0);
    expect(result?.habits[0].note).toContain("Shrink it to two minutes");

    // Exercise climbed from nothing last week, so the note locks the slot in.
    expect(result?.habits[2].trend).toBe("up");
    expect(result?.habits[2].note).toContain("Same slot next week");
  });

  it("calls a habit created this week new instead of a 0% drop", () => {
    const habits = [
      mkHabit({ id: "h1", name: "Reading" }),
      mkHabit({ id: "h2", name: "Stretch", createdAt: "2026-10-20T08:00:00.000Z" }),
    ];
    const logs: HabitLog[] = [
      mkLog("h1", "2026-10-19", true),
      mkLog("h2", "2026-10-20", true),
    ];

    const result = getWeeklyReview(habits, logs, [
      { current: { due: 5, completed: 2, rate: 0.4, start: "2026-10-19", end: "2026-10-21" }, previous: { due: 3, completed: 1, rate: 0.33, start: "2026-10-12", end: "2026-10-14" }, deltaPp: 7 },
    ], "2026-10-21");

    const stretch = result?.habits.find((h) => h.name === "Stretch");
    // Nothing was due last week, so there is no rate to compare against.
    expect(stretch?.prevRate).toBeNull();
    expect(stretch?.trend).toBe("flat");
    expect(stretch?.note).toContain("New this week");
  });

  it("compares each habit with its own last week", () => {
    const habits = [mkHabit({ id: "h1", name: "Reading" }), mkHabit({ id: "h2", name: "Sleep" })];
    const logs: HabitLog[] = [
      // This week (Mon 19, Tue 20): Reading 1 of 2, Sleep 1 of 2.
      mkLog("h1", "2026-10-19", true),
      mkLog("h2", "2026-10-20", true),
      // Last week, same weekdays: Reading 2 of 2, Sleep 0 of 2.
      mkLog("h1", "2026-10-12", true),
      mkLog("h1", "2026-10-13", true),
    ];

    const result = getWeeklyReview(habits, logs, [
      { current: { due: 4, completed: 2, rate: 0.5, start: "2026-10-19", end: "2026-10-20" }, previous: { due: 4, completed: 2, rate: 0.5, start: "2026-10-12", end: "2026-10-13" }, deltaPp: 0 },
    ], "2026-10-20");

    const reading = result?.habits.find((h) => h.name === "Reading");
    const sleep = result?.habits.find((h) => h.name === "Sleep");

    expect(reading?.prevRate).toBe(1);
    expect(reading?.trend).toBe("down");
    expect(reading?.note).toContain("Move it earlier");

    expect(sleep?.prevRate).toBe(0);
    expect(sleep?.trend).toBe("up");
    expect(sleep?.note).toContain("Same slot next week");
  });
});
