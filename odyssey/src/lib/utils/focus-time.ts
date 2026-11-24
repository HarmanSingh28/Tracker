/**
 * E7: the measured focus-time ledger (ADR 0012) and its pure readers.
 *
 * One row per DAY, keyed by user and date, holding the day's measured total.
 * Older builds wrote one row per session portion; those rows are still counted
 * for days that have no daily row, but new sessions only add to the daily row.
 */

import { db, type FocusLog } from "@/lib/db";
import { addDays } from "./habit-lifecycle";
import { localDateStr } from "./shared-clock";

/** Lets the always-mounted Stats screen refresh without a polling timer. */
export const FOCUS_LOGGED_EVENT = "odyssey:focus-logged";

export interface FocusLogInput {
  userId: string;
  date: string;
  minutes: number;
  habitId?: string;
  blockId?: string;
}

/** Stable key for the one total row a user has on a given day. */
export const DAILY_FOCUS_ID_PREFIX = "day_";
export function focusLogIdForDay(userId: string, date: string): string {
  return `${DAILY_FOCUS_ID_PREFIX}${userId}_${date}`;
}

export async function addFocusLog(input: FocusLogInput): Promise<void> {
  if (!Number.isFinite(input.minutes) || input.minutes <= 0) return;
  const id = focusLogIdForDay(input.userId, input.date);
  const existing = await db.focusLogs.get(id);
  const log: FocusLog = {
    id,
    userId: input.userId,
    date: input.date,
    minutes: (existing?.minutes ?? 0) + Math.round(input.minutes),
    habitId: input.habitId ?? existing?.habitId,
    blockId: input.blockId ?? existing?.blockId,
    loggedAt: new Date().toISOString(),
  };
  await db.focusLogs.put(log);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(FOCUS_LOGGED_EVENT));
}

export async function getFocusLogs(userId: string): Promise<FocusLog[]> {
  return db.focusLogs.where("userId").equals(userId).toArray();
}

/** Monday-to-Sunday week containing `dateStr`, as local YYYY-MM-DD strings. */
export function weekDates(dateStr: string): string[] {
  const [y, m, d] = dateStr.split("-").map(Number);
  const weekday = new Date(y, m - 1, d).getDay(); // 0 = Sunday
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  const monday = addDays(dateStr, mondayOffset);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Summed focus minutes per date, converted to hours. A daily total row wins
 * over older per-session rows so the same day is never counted twice. */
export function focusHoursByDate(logs: FocusLog[]): Record<string, number> {
  const totals: Record<string, number> = {};
  const hasDailyRow = new Set(
    logs
      .filter((log) => log.id.startsWith(DAILY_FOCUS_ID_PREFIX))
      .map((log) => `${log.userId}_${log.date}`)
  );
  for (const log of logs) {
    if (!Number.isFinite(log.minutes) || log.minutes <= 0) continue;
    if (hasDailyRow.has(`${log.userId}_${log.date}`) && !log.id.startsWith(DAILY_FOCUS_ID_PREFIX)) continue;
    totals[log.date] = (totals[log.date] ?? 0) + log.minutes / 60;
  }
  return totals;
}

export interface FocusBarPoint {
  date: string;
  hours: number;
  shortLabel: string;
}

/**
 * One point per day from the oldest log (or 13 days back when empty) to today.
 * Zero days stay in the series so the date axis has no gaps.
 */
export function focusBarSeries(logs: FocusLog[], todayStr: string): FocusBarPoint[] {
  const totals = focusHoursByDate(logs);
  let first = addDays(todayStr, -13);
  for (const log of logs) {
    if (log.date < first) first = log.date;
  }
  const points: FocusBarPoint[] = [];
  for (let date = first; date <= todayStr; date = addDays(date, 1)) {
    points.push({
      date,
      hours: totals[date] ?? 0,
      shortLabel: date.slice(5).replace("-", "/"),
    });
  }
  return points;
}

/** Axis values and target-line position for the focus chart. The axis starts
 * at the value that puts the target at 80% height, and grows when bars exceed
 * it, which moves the target line down with the left-side labels. */
export function focusChartAxis(targetHours: number, maxBarHours: number) {
  const max = Math.max(1, targetHours > 0 ? targetHours / 0.8 : 0, maxBarHours);
  const top = Math.floor(max);
  const step = Math.max(1, Math.ceil(top / 4));
  const ticks: number[] = [];
  for (let value = top; value >= 0; value -= step) ticks.push(value);
  if (ticks[ticks.length - 1] !== 0) ticks.push(0);
  // Keep the line inside the plot when one bar dwarfs the goal, otherwise it
  // lands on the date labels and looks like it fell out of the chart.
  const rawPercent = max > 0 ? (targetHours / max) * 100 : 0;
  return { max, ticks, linePercent: Math.min(92, Math.max(12, rawPercent)) };
}

/** Next local midnight strictly after `ms`. */
export function localMidnightAfter(ms: number): number {
  const at = new Date(ms);
  return new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1, 0, 0, 0, 0).getTime();
}

/** Local date string for the day that ended at this midnight. */
export function dateBeforeMidnight(midnightMs: number): string {
  return localDateStr(new Date(midnightMs - 1));
}

/** Every local date in the month containing `dateStr`. */
export function monthDates(dateStr: string): string[] {
  const [year, month] = dateStr.split("-").map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return [];
  const first = new Date(year, month - 1, 1);
  const last = new Date(year, month, 0);
  const dates: string[] = [];
  let cursor = localDateStr(first);
  const lastDate = localDateStr(last);
  while (cursor <= lastDate) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

/** "0h", "2.5h", "12h" - one decimal only when it changes the value. */
export function formatFocusHours(hours: number): string {
  if (!Number.isFinite(hours) || hours < 0.05) return "0h";
  return `${hours.toFixed(1).replace(/\.0$/, "")}h`;
}
