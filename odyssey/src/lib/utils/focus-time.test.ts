import { describe, it, expect } from "vitest";
import type { FocusLog } from "@/lib/db";
import {
  focusBarSeries,
  focusChartAxis,
  focusHoursByDate,
  focusLogIdForDay,
  dateBeforeMidnight,
  localMidnightAfter,
  formatFocusHours,
  monthDates,
  weekDates,
} from "./focus-time";

const log = (date: string, minutes: number, id = `${date}-${minutes}`): FocusLog => ({
  id,
  userId: "u1",
  date,
  minutes,
  loggedAt: `${date}T08:00:00.000Z`,
});

describe("E7  -  measured focus time", () => {
  it("sums sessions on the same day and ignores invalid rows", () => {
    const totals = focusHoursByDate([
      log("2026-11-20", 25),
      log("2026-11-20", 35, "second"),
      log("2026-11-19", 60),
      log("2026-11-18", -5),
    ]);
    expect(totals).toEqual({ "2026-11-20": 1, "2026-11-19": 1 });
  });

  it("builds a Monday-to-Sunday week that contains the given date", () => {
    expect(weekDates("2026-11-22")).toEqual([
      "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19",
      "2026-11-20", "2026-11-21", "2026-11-22",
    ]);
    expect(weekDates("2026-11-16")[0]).toBe("2026-11-16");
  });

  it("keeps zero days in the bar series and stops at today", () => {
    const points = focusBarSeries([log("2026-11-18", 90)], "2026-11-20");
    expect(points[0].date).toBe("2026-11-07");
    expect(points[points.length - 1].date).toBe("2026-11-20");
    expect(points.slice(-3).map((p) => p.hours)).toEqual([1.5, 0, 0]);
    expect(points[points.length - 3].shortLabel).toBe("11/18");
  });

  it("shows at least two weeks of dates on an empty history", () => {
    const points = focusBarSeries([], "2026-11-20");
    expect(points).toHaveLength(14);
    expect(points[13].date).toBe("2026-11-20");
  });

  it("prints a compact hours label", () => {
    expect(formatFocusHours(0)).toBe("0h");
    expect(formatFocusHours(1)).toBe("1h");
    expect(formatFocusHours(2.5)).toBe("2.5h");
  });

  it("uses the daily total row and ignores older per-session rows for that day", () => {
    const dailyId = focusLogIdForDay("u1", "2026-11-20");
    const rows: FocusLog[] = [
      log("2026-11-20", 60, dailyId),
      log("2026-11-20", 25),
      log("2026-11-20", 35, "later"),
      log("2026-11-19", 30, "legacy only"),
    ];
    expect(focusHoursByDate(rows)).toEqual({ "2026-11-20": 1, "2026-11-19": 0.5 });
  });

  it("uses a stable per-user per-day key", () => {
    expect(focusLogIdForDay("u1", "2026-11-20")).toBe("day_u1_2026-11-20");
  });

  it("finds the midnight a session crosses and the day that ended", () => {
    const beforeMidnight = new Date(2026, 10, 24, 23, 30).getTime();
    const midnight = localMidnightAfter(beforeMidnight);
    expect(new Date(midnight).getHours()).toBe(0);
    expect(new Date(midnight).getDate()).toBe(25);
    expect(dateBeforeMidnight(midnight)).toBe("2026-11-24");
  });

  it("scales the chart axis so the target starts at 80 percent and drops when bars exceed it", () => {
    const small = focusChartAxis(1.5, 1);
    expect(small.max).toBeCloseTo(1.875);
    expect(small.ticks).toEqual([1, 0]);
    expect(small.linePercent).toBeCloseTo(80);

    const large = focusChartAxis(1.5, 3);
    expect(large.max).toBe(3);
    expect(large.ticks).toEqual([3, 2, 1, 0]);
    expect(large.linePercent).toBe(50);

    const huge = focusChartAxis(1, 32);
    expect(huge.ticks[0]).toBe(32);
    expect(huge.linePercent).toBe(12);
  });

  it("lists every date in the month, including a non-leap February", () => {
    const dates = monthDates("2026-02-10");
    expect(dates).toHaveLength(28);
    expect(dates[0]).toBe("2026-02-01");
    expect(dates[27]).toBe("2026-02-28");
  });
});
