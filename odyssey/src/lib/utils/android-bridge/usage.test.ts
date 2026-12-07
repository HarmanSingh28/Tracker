import { describe, it, expect } from "vitest";
import {
  USAGE_HISTORY_DAYS,
  parseUsageReport,
  formatUsageDuration,
  formatTodayLabel,
  usageForApp,
  dailyTotals,
  dailyTotalsByCategory,
  dayTotalFromCategories,
  todayTotal,
  todayOpens,
  opensByCategory,
  type UsageCategory,
  type UsageReport,
} from "./usage";

/**
 * INT-1: the Reclaim screen must show real screen time and app-open counts
 * from the phone, and must never invent a number when the bridge is absent or
 * usage access is off. These tests pin the contract the Kotlin bridge fills
 * and the pure helpers the screen renders, so a malformed payload can only
 * degrade to an honest placeholder.
 */

const DAYS = ["2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22", "2026-11-23", "2026-11-24", "2026-11-25"];

function payload(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    granted: true,
    today: "2026-11-25",
    days: DAYS,
    apps: {
      youtube: { todayMs: 3_600_000, opens: 4, dailyMs: [0, 0, 0, 0, 0, 0, 3_600_000] },
      whatsapp: { todayMs: 1_800_000, opens: 2, dailyMs: [0, 0, 0, 0, 0, 0, 1_800_000] },
    },
    ...overrides,
  });
}

function report(): UsageReport {
  return parseUsageReport(payload()) as UsageReport;
}

describe("USAGE_HISTORY_DAYS", () => {
  it("is a full week", () => {
    expect(USAGE_HISTORY_DAYS).toBe(7);
  });
});

describe("parseUsageReport", () => {
  it("returns null when there is no bridge payload", () => {
    expect(parseUsageReport(null)).toBeNull();
    expect(parseUsageReport(undefined)).toBeNull();
    expect(parseUsageReport("")).toBeNull();
  });

  it("returns null for malformed JSON rather than throwing", () => {
    expect(parseUsageReport("not json")).toBeNull();
    expect(parseUsageReport("[]")).toBeNull();
  });

  it("keeps the explicit 'not granted' payload instead of inventing data", () => {
    const parsed = parseUsageReport(JSON.stringify({ granted: false }));
    expect(parsed).toEqual({ granted: false, today: "", days: [], apps: {} });
  });

  it("normalises a valid payload", () => {
    const parsed = report();
    expect(parsed.granted).toBe(true);
    expect(parsed.today).toBe("2026-11-25");
    expect(parsed.days).toEqual(DAYS);
    expect(parsed.apps.youtube.todayMs).toBe(3_600_000);
    expect(parsed.apps.youtube.opens).toBe(4);
    expect(parsed.apps.youtube.dailyMs).toHaveLength(7);
  });

  it("clamps negative time and open counts to zero", () => {
    const parsed = parseUsageReport(
      payload({ apps: { youtube: { todayMs: -500, opens: -2, dailyMs: [-1, -2, -3, -4, -5, -6, -7] } } })
    ) as UsageReport;
    expect(parsed.apps.youtube.todayMs).toBe(0);
    expect(parsed.apps.youtube.opens).toBe(0);
    expect(parsed.apps.youtube.dailyMs).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it("pads or truncates daily arrays to the history window", () => {
    const parsed = parseUsageReport(
      payload({ apps: { youtube: { todayMs: 0, opens: 0, dailyMs: [10, 20] } } })
    ) as UsageReport;
    expect(parsed.apps.youtube.dailyMs).toEqual([10, 20, 0, 0, 0, 0, 0]);

    const long = parseUsageReport(
      payload({ apps: { youtube: { todayMs: 0, opens: 0, dailyMs: [1, 2, 3, 4, 5, 6, 7, 8, 9] } } })
    ) as UsageReport;
    expect(long.apps.youtube.dailyMs).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("ignores non-object app entries", () => {
    const parsed = parseUsageReport(payload({ apps: { youtube: null, whatsapp: "x" } })) as UsageReport;
    expect(parsed.apps).toEqual({});
  });
});

describe("formatUsageDuration", () => {
  it("shows the honest placeholder when there is no value", () => {
    expect(formatUsageDuration(null)).toBe("-- h -- m");
    expect(formatUsageDuration(undefined)).toBe("-- h -- m");
    expect(formatUsageDuration(Number.NaN)).toBe("-- h -- m");
  });

  it("keeps a real zero as zero", () => {
    expect(formatUsageDuration(0)).toBe("0m");
  });

  it("formats minutes under an hour", () => {
    expect(formatUsageDuration(45 * 60_000)).toBe("45m");
  });

  it("formats whole hours without a minute remainder", () => {
    expect(formatUsageDuration(60 * 60_000)).toBe("1h");
    expect(formatUsageDuration(120 * 60_000)).toBe("2h");
  });

  it("formats hours and minutes together", () => {
    expect(formatUsageDuration(90 * 60_000)).toBe("1h 30m");
    expect(formatUsageDuration(65 * 60_000)).toBe("1h 5m");
  });
});

describe("formatTodayLabel", () => {
  it("formats a YYYY-MM-DD date as day + short month", () => {
    expect(formatTodayLabel("2026-11-25")).toBe("25 Nov");
  });

  it("falls back to 'Today' when the date is missing or malformed", () => {
    expect(formatTodayLabel("")).toBe("Today");
    expect(formatTodayLabel(null)).toBe("Today");
    expect(formatTodayLabel("not-a-date")).toBe("Today");
  });
});

describe("usageForApp", () => {
  it("returns the app's own row", () => {
    expect(usageForApp(report(), "youtube")).toMatchObject({ todayMs: 3_600_000, opens: 4 });
  });

  it("returns zeros for an app the phone has no usage for", () => {
    expect(usageForApp(report(), "missing")).toEqual({ todayMs: 0, opens: 0, dailyMs: [0, 0, 0, 0, 0, 0, 0], opensDaily: [0, 0, 0, 0, 0, 0, 0] });
  });

  it("returns zeros when there is no report", () => {
    expect(usageForApp(null, "youtube").todayMs).toBe(0);
  });
});

describe("aggregates", () => {
  it("sums only the requested app ids", () => {
    expect(todayTotal(report(), ["youtube"])).toBe(3_600_000);
    expect(todayTotal(report(), ["youtube", "whatsapp"])).toBe(5_400_000);
    expect(todayTotal(report(), ["youtube", "missing"])).toBe(3_600_000);
  });

  it("returns a zero when there is no report", () => {
    expect(todayTotal(null, ["youtube"])).toBe(0);
    expect(todayOpens(null, ["youtube"])).toBe(0);
    expect(dailyTotals(null, ["youtube"])).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it("sums opens across the requested apps", () => {
    expect(todayOpens(report(), ["youtube", "whatsapp"])).toBe(6);
  });

  it("sums each day of the weekly history", () => {
    expect(dailyTotals(report(), ["youtube", "whatsapp"])).toEqual([0, 0, 0, 0, 0, 0, 5_400_000]);
  });

  it("groups opens by the category map, ignoring unknown ids", () => {
    const counts = opensByCategory(report(), {
      youtube: "Distracting",
      whatsapp: "Need Friction",
      missing: "Useful",
    });
    expect(counts).toEqual({ Distracting: 4, "Need Friction": 2, Useful: 0 });
  });

  it("returns zero categories when there is no report", () => {
    expect(opensByCategory(null, { youtube: "Distracting" })).toEqual({
      Distracting: 0,
      "Need Friction": 0,
      Useful: 0,
    });
  });
});

describe("dailyTotalsByCategory", () => {
  const categories = { youtube: "Distracting", whatsapp: "Need Friction" };

  it("returns three zero-filled arrays when there is no report", () => {
    const result = dailyTotalsByCategory(null, ["youtube", "whatsapp"], categories);
    expect(result.Distracting).toEqual(Array<number>(USAGE_HISTORY_DAYS).fill(0));
    expect(result["Need Friction"]).toEqual(Array<number>(USAGE_HISTORY_DAYS).fill(0));
    expect(result.Useful).toEqual(Array<number>(USAGE_HISTORY_DAYS).fill(0));
  });

  it("places each app's daily time into its category array", () => {
    const parsed = parseUsageReport(
      payload({
        apps: {
          youtube: { todayMs: 3_600_000, opens: 4, dailyMs: [0, 0, 0, 0, 0, 0, 3_600_000] },
          whatsapp: { todayMs: 1_800_000, opens: 2, dailyMs: [0, 0, 0, 0, 0, 0, 1_800_000] },
        },
      })
    ) as UsageReport;
    const result = dailyTotalsByCategory(parsed, ["youtube", "whatsapp"], categories);
    expect(result.Distracting[6]).toBe(3_600_000);
    expect(result["Need Friction"][6]).toBe(1_800_000);
    expect(result.Useful).toEqual(Array<number>(USAGE_HISTORY_DAYS).fill(0));
  });

  it("ignores apps not present in the category map", () => {
    const parsed = parseUsageReport(
      payload({
        apps: {
          youtube: { todayMs: 3_600_000, opens: 4, dailyMs: [0, 0, 0, 0, 0, 0, 3_600_000] },
          whatsapp: { todayMs: 1_800_000, opens: 2, dailyMs: [0, 0, 0, 0, 0, 0, 1_800_000] },
        },
      })
    ) as UsageReport;
    const result = dailyTotalsByCategory(parsed, ["youtube"], categories);
    expect(result.Distracting[6]).toBe(3_600_000);
    expect(result["Need Friction"]).toEqual(Array<number>(USAGE_HISTORY_DAYS).fill(0));
  });
});

describe("dayTotalFromCategories", () => {
  it("sums all category arrays for a single day index", () => {
    const breakdown: Record<UsageCategory, number[]> = {
      Distracting: [100, 200, 0, 0, 0, 0, 0],
      "Need Friction": [50, 0, 0, 0, 0, 0, 0],
      Useful: [0, 0, 300, 0, 0, 0, 0],
    };
    expect(dayTotalFromCategories(breakdown, 0)).toBe(150);
    expect(dayTotalFromCategories(breakdown, 1)).toBe(200);
    expect(dayTotalFromCategories(breakdown, 2)).toBe(300);
  });
});
