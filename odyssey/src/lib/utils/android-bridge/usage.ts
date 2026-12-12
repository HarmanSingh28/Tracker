import { callNative } from "./core";

/**
 * INT-1: real screen time and app-open counts from the phone.
 *
 * The Kotlin bridge reads `UsageStatsManager` on demand and hands back one JSON
 * blob; this module is a read-only mirror of it. There is no second writable
 * copy and no background read: `readUsageReport` runs when the Reclaim screen
 * mounts, and nothing polls while it is off-screen (ADR 0014).
 *
 * A missing bridge, a refused usage-access grant and a malformed payload all
 * degrade to the same honest answer: no numbers. The screen keeps its
 * placeholder rather than inventing a value (the `BUG-5` class).
 */

export const USAGE_HISTORY_DAYS = 7;

/** One app's foreground time and launch count, per day of the history window. */
export interface UsageAppRow {
  todayMs: number;
  opens: number;
  /** Oldest first, length always {@link USAGE_HISTORY_DAYS}; last entry is today. */
  dailyMs: number[];
  /** Opens per day, same order as {@link dailyMs}. */
  opensDaily: number[];
}

export interface UsageReport {
  granted: boolean;
  /** Local date of the last bucket, `YYYY-MM-DD`; empty when not granted. */
  today: string;
  /** Local dates, oldest first, `YYYY-MM-DD`; empty when not granted. */
  days: string[];
  apps: Record<string, UsageAppRow>;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Milliseconds, or 0 for anything the phone could not have measured. */
const nonNegative = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;

const emptyRow = (): UsageAppRow => ({
  todayMs: 0,
  opens: 0,
  dailyMs: Array<number>(USAGE_HISTORY_DAYS).fill(0),
  opensDaily: Array<number>(USAGE_HISTORY_DAYS).fill(0),
});

export function parseUsageReport(raw: string | null | undefined): UsageReport | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const payload = parsed as Record<string, unknown>;
  if (payload.granted !== true) return { granted: false, today: "", days: [], apps: {} };

  const apps: Record<string, UsageAppRow> = {};
  if (payload.apps && typeof payload.apps === "object" && !Array.isArray(payload.apps)) {
    for (const [id, value] of Object.entries(payload.apps as Record<string, unknown>)) {
      if (!value || typeof value !== "object") continue;
      const row = value as Partial<UsageAppRow>;
      const daily = Array.isArray(row.dailyMs) ? row.dailyMs : [];
      const opensValue = Math.floor(nonNegative(row.opens));
      const opensDailyRaw = Array.isArray(row.opensDaily) ? row.opensDaily : [];
      apps[id] = {
        todayMs: nonNegative(row.todayMs),
        opens: opensValue,
        dailyMs: Array.from({ length: USAGE_HISTORY_DAYS }, (_, index) => nonNegative(daily[index])),
        opensDaily: Array.from({ length: USAGE_HISTORY_DAYS }, (_, index) =>
          index === USAGE_HISTORY_DAYS - 1 && opensDailyRaw.length === 0
            ? opensValue
            : nonNegative(opensDailyRaw[index]),
        ),
      };
    }
  }

  return {
    granted: true,
    today: typeof payload.today === "string" ? payload.today : "",
    days: Array.isArray(payload.days)
      ? payload.days.filter((day): day is string => typeof day === "string")
      : [],
    apps,
  };
}

/** One bridge read for the whole history window. Null in a browser, or on a bad payload. */
export function readUsageReport(weekOffset = 0): UsageReport | null {
  return parseUsageReport(callNative<string>("getUsageReport", weekOffset));
}

/**
 * Check whether Usage Access (PACKAGE_USAGE_STATS) is granted.
 * Returns false in a browser (no bridge) or when the native check says not granted.
 *
 * BUG-28: this used to pass `[]` and `false` as arguments to a zero-argument
 * bridge method, which the WebView cannot bind, so the answer was always false.
 */
export function isUsageAccessGranted(): boolean {
  return callNative<boolean>("isUsageAccessGranted") === true;
}

/** Open Android Usage Access settings so the user can grant the permission. */
export function openUsageAccessSettings(): void {
  callNative<void>("openUsageAccessSettings");
}

/**
 * P8F-18: true when the user granted notification access. Without it the
 * notification listener is never bound and blocking stays off.
 */
export function isNotificationAccessGranted(): boolean {
  return callNative<boolean>("isNotificationAccessGranted") === true;
}

/** Open Android notification-access settings so the user can grant it. */
export function openNotificationAccessSettings(): void {
  callNative<void>("openNotificationAccessSettings");
}

/**
 * Survival parity (Regain): true when battery optimization already ignores
 * this app. A missing bridge counts as already ignored (never prompt).
 */
export function isBatteryOptimizationIgnored(): boolean {
  return callNative<boolean>("isBatteryOptimizationIgnored") !== false;
}

/** Ask the user to exempt Odyssey from battery optimization. */
export function requestIgnoreBatteryOptimizations(): void {
  callNative<boolean>("requestIgnoreBatteryOptimizations");
}

/** True when exact alarms may be scheduled (always true pre-Android 12). */
export function canScheduleExactAlarms(): boolean {
  return callNative<boolean>("canScheduleExactAlarms") !== false;
}

/** Open Android exact-alarm permission settings for this app. */
export function openExactAlarmSettings(): void {
  callNative<boolean>("openExactAlarmSettings");
}

/**
 * `-- h -- m` while there is nothing measured, so an unavailable figure never
 * looks like a small real one.
 */
export function formatUsageDuration(ms: number | null | undefined): string {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return "-- h -- m";
  const totalMinutes = Math.round(ms / 60_000);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

/** `2026-11-25` -> `25 Nov`. Anything unparseable reads as `Today`. */
export function formatTodayLabel(date: string | null | undefined): string {
  const match = typeof date === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(date) : null;
  if (!match) return "Today";
  const month = MONTHS[Number(match[2]) - 1];
  const day = Number(match[3]);
  if (!month || day < 1 || day > 31) return "Today";
  return `${day} ${month}`;
}

export function usageForApp(report: UsageReport | null, id: string): UsageAppRow {
  return report?.apps[id] ?? emptyRow();
}

export function todayTotal(report: UsageReport | null, ids: string[]): number {
  return ids.reduce((sum, id) => sum + usageForApp(report, id).todayMs, 0);
}

export function todayOpens(report: UsageReport | null, ids: string[]): number {
  return ids.reduce((sum, id) => sum + usageForApp(report, id).opens, 0);
}

/** Per-day totals for the chart, oldest first. */
export function dailyTotals(report: UsageReport | null, ids: string[]): number[] {
  const totals = Array<number>(USAGE_HISTORY_DAYS).fill(0);
  for (const id of ids) {
    const row = usageForApp(report, id);
    for (let index = 0; index < USAGE_HISTORY_DAYS; index += 1) {
      totals[index] += row.dailyMs[index] ?? 0;
    }
  }
  return totals;
}

/**
 * App opens per behavioural category. The category map comes from the screen's
 * stored settings, so an app the user never classified contributes nothing.
 */
export function opensByCategory(
  report: UsageReport | null,
  categories: Record<string, string>
): Record<"Distracting" | "Need Friction" | "Useful", number> {
  const counts = { Distracting: 0, "Need Friction": 0, Useful: 0 };
  for (const [id, category] of Object.entries(categories)) {
    if (category in counts) counts[category as keyof typeof counts] += usageForApp(report, id).opens;
  }
  return counts;
}

/** Category names used in the Reclaim screen. */
export type UsageCategory = "Distracting" | "Need Friction" | "Useful";

/**
 * Per-day screen time broken down by category. Returns three arrays of length
 * {@link USAGE_HISTORY_DAYS}, oldest first. Each day's total across the three
 * categories equals that day's total foreground time for the requested apps.
 */
export function dailyTotalsByCategory(
  report: UsageReport | null,
  ids: string[],
  categories: Record<string, string>
): Record<UsageCategory, number[]> {
  const result: Record<UsageCategory, number[]> = {
    Distracting: Array<number>(USAGE_HISTORY_DAYS).fill(0),
    "Need Friction": Array<number>(USAGE_HISTORY_DAYS).fill(0),
    Useful: Array<number>(USAGE_HISTORY_DAYS).fill(0),
  };
  if (!report) return result;
  for (const id of ids) {
    const category = categories[id] as UsageCategory | undefined;
    if (!category || !(category in result)) continue;
    const row = usageForApp(report, id);
    for (let index = 0; index < USAGE_HISTORY_DAYS; index += 1) {
      result[category][index] += row.dailyMs[index] ?? 0;
    }
  }
  return result;
}

/** Sum of all category totals for a single day index. */
export function dayTotalFromCategories(
  breakdown: Record<UsageCategory, number[]>,
  index: number
): number {
  return (Object.values(breakdown) as number[][]).reduce((sum, arr) => sum + (arr[index] ?? 0), 0);
}
