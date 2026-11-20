/**
 * E7: the measured focus-time ledger (ADR 0012) and its pure readers.
 *
 * One row per finished session portion; a day's hours are the SUM of its rows.
 * The writers only ever append, so a paused/resumed session cannot double count.
 */

import { v4 as uuidv4 } from "uuid";
import { db, type FocusLog } from "@/lib/db";
import { addDays } from "./habit-lifecycle";

/** Lets the always-mounted Stats screen refresh without a polling timer. */
export const FOCUS_LOGGED_EVENT = "odyssey:focus-logged";

export interface FocusLogInput {
  userId: string;
  date: string;
  minutes: number;
  habitId?: string;
  blockId?: string;
}

export async function addFocusLog(input: FocusLogInput): Promise<void> {
  if (!Number.isFinite(input.minutes) || input.minutes <= 0) return;
  const log: FocusLog = {
    id: uuidv4(),
    userId: input.userId,
    date: input.date,
    minutes: Math.round(input.minutes),
    habitId: input.habitId,
    blockId: input.blockId,
    loggedAt: new Date().toISOString(),
  };
  await db.focusLogs.add(log);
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

/** Summed focus minutes per date, converted to hours. */
export function focusHoursByDate(logs: FocusLog[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const log of logs) {
    if (!Number.isFinite(log.minutes) || log.minutes <= 0) continue;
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

/** "0h", "2.5h", "12h" - one decimal only when it changes the value. */
export function formatFocusHours(hours: number): string {
  if (!Number.isFinite(hours) || hours < 0.05) return "0h";
  return `${hours.toFixed(1).replace(/\.0$/, "")}h`;
}
