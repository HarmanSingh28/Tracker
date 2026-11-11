import { describe, it, expect } from "vitest";
import { countedBarSeriesAll } from "./habit-stats";
import type { Habit } from "@/lib/db";

function mkHabit(over: Partial<Habit> = {}): Habit {
  return {
    id: "h1",
    userId: "u1",
    name: "Water",
    icon: "",
    category: "Renewal & Health",
    type: "counted",
    targetValue: 8,
    unit: "glasses",
    targetDays: [1, 2, 3, 4, 5, 6, 7],
    targetDaysPerWeek: 7,
    totalCompletions: 0,
    createdAt: "2026-01-01T10:00:00.000Z",
    ...over,
  } as Habit;
}

describe("countedBarSeriesAll", () => {
  it("spans creation day to today", () => {
    const points = countedBarSeriesAll(mkHabit(), {}, {}, "2026-01-15");
    expect(points).toHaveLength(15);
    expect(points[0].date).toBe("2026-01-01");
    expect(points[points.length - 1].date).toBe("2026-01-15");
  });

  it("pads a habit younger than the minimum window so the pager has a window at all", () => {
    const points = countedBarSeriesAll(
      mkHabit({ createdAt: "2026-01-14T09:00:00.000Z" }),
      {},
      {},
      "2026-01-15"
    );
    expect(points).toHaveLength(14);
    expect(points[0].date).toBe("2026-01-02");
    expect(points[0].beforeCreation).toBe(true);
    expect(points[points.length - 1].beforeCreation).toBeUndefined();
  });

  it("marks only the days before the habit existed", () => {
    const points = countedBarSeriesAll(
      mkHabit({ createdAt: "2026-01-11T09:00:00.000Z" }),
      {},
      {},
      "2026-01-15"
    );
    expect(points).toHaveLength(14);
    const before = points.filter((p) => p.beforeCreation).map((p) => p.date);
    expect(before).toEqual(["2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08", "2026-01-09", "2026-01-10"]);
  });

  it("still produces a paged series when creation date is unreadable", () => {
    const points = countedBarSeriesAll(mkHabit({ createdAt: "" }), {}, {}, "2026-01-15");
    expect(points).toHaveLength(14);
    expect(points.some((p) => p.beforeCreation)).toBe(false);
  });

  it("a creation stamp ahead of today (UTC vs local date) does not collapse the series to one bar", () => {
    // `createdAt` is written as a UTC instant, so for a user behind UTC it can
    // read as tomorrow in local terms. That must not produce a single column
    // with no pager, which is what the owner reported seeing.
    const points = countedBarSeriesAll(
      mkHabit({ createdAt: "2026-01-16T02:00:00.000Z" }),
      {},
      {},
      "2026-01-15"
    );
    expect(points).toHaveLength(14);
    expect(points[points.length - 1].date).toBe("2026-01-15");
    expect(points.some((p) => p.beforeCreation)).toBe(false);
  });

  it("carries logged values onto the right day", () => {
    const points = countedBarSeriesAll(
      mkHabit({ createdAt: "2026-01-10T09:00:00.000Z" }),
      { "2026-01-12": true, "2026-01-14": false },
      { "2026-01-12": 8, "2026-01-14": 3 },
      "2026-01-15"
    );
    const d12 = points.find((p) => p.date === "2026-01-12");
    const d14 = points.find((p) => p.date === "2026-01-14");
    expect(d12?.value).toBe(8);
    expect(d12?.complete).toBe(true);
    expect(d14?.value).toBe(3);
    expect(d14?.complete).toBe(false);
  });
});
