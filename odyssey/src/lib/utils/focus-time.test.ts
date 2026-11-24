import { describe, it, expect } from "vitest";
import type { FocusLog } from "@/lib/db";
import {
  focusBarSeries,
  focusHourlyMinutes,
  focusHoursByDate,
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

  it("places sessions in their local hour for the day chart", () => {
    const at = (hour: number) => new Date(2026, 10, 20, hour, 30).toISOString();
    const rows: FocusLog[] = [
      { ...log("2026-11-20", 25), loggedAt: at(9) },
      { ...log("2026-11-20", 35, "later"), loggedAt: at(9) },
      { ...log("2026-11-20", 10, "other"), loggedAt: at(14) },
      { ...log("2026-11-19", 60, "other day"), loggedAt: at(9) },
    ];
    const hours = focusHourlyMinutes(rows, "2026-11-20");
    expect(hours).toHaveLength(24);
    expect(hours[9]).toBe(60);
    expect(hours[14]).toBe(10);
    expect(hours.reduce((a, b) => a + b, 0)).toBe(70);
  });

  it("lists every date in the month, including a non-leap February", () => {
    const dates = monthDates("2026-02-10");
    expect(dates).toHaveLength(28);
    expect(dates[0]).toBe("2026-02-01");
    expect(dates[27]).toBe("2026-02-28");
  });
});
