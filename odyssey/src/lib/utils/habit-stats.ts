import type { Habit } from "@/lib/db";
import { isHabitScheduledOnDate, getLocalTodayStr } from "./habit-colors";
import { isHabitComplete } from "./habit-completion";
import { countDaysDoneForHabit, type CompletedByDate, type ValueByDate } from "./compliance";

export interface HabitLogLike {
  habitId: string;
  date: string;
  completed?: boolean;
  value?: number;
}

export interface HabitHistoryMaps {
  completedByDate: CompletedByDate;
  valueByDate: ValueByDate;
}

export function buildHistoryMapsForHabit(
  logs: readonly HabitLogLike[],
  habitId: string
): HabitHistoryMaps {
  const completedByDate: CompletedByDate = {};
  const valueByDate: ValueByDate = {};
  for (const log of logs) {
    if (log.habitId !== habitId) continue;
    completedByDate[log.date] = Boolean(log.completed);
    if (typeof log.value === "number") valueByDate[log.date] = log.value;
  }
  return { completedByDate, valueByDate };
}

export function isActiveHabit(habit: Habit): boolean {
  return !habit.archivedAt;
}

export function countDueAndDoneToday(
  habits: readonly Habit[],
  logsByHabitDate: ReadonlyMap<string, HabitLogLike>,
  todayStr: string
): { due: number; done: number } {
  let due = 0;
  let done = 0;
  for (const habit of habits) {
    if (!isHabitScheduledOnDate(habit, todayStr)) continue;
    due++;
    const log = logsByHabitDate.get(`${habit.id}|${todayStr}`);
    if (isHabitComplete(habit, log)) done++;
  }
  return { due, done };
}

export function logsByHabitDateMap(logs: readonly HabitLogLike[]): Map<string, HabitLogLike> {
  const map = new Map<string, HabitLogLike>();
  for (const log of logs) map.set(`${log.habitId}|${log.date}`, log);
  return map;
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function recentScheduledPerformance(
  habit: Habit,
  completedByDate: CompletedByDate,
  valueByDate: ValueByDate,
  endDate: string,
  lookbackDays: number
): { due: number; done: number } {
  let due = 0;
  let done = 0;
  for (let i = 0; i < lookbackDays; i++) {
    const date = addDays(endDate, -i);
    if (!isHabitScheduledOnDate(habit, date)) continue;
    due++;
    const log = { completed: completedByDate[date], value: valueByDate[date] };
    if (isHabitComplete(habit, log)) done++;
  }
  return { due, done };
}

export function habitTypeLabel(habit: Habit): string {
  const t = habit.type ?? "simple";
  if (t === "counted") return "Counted";
  if (t === "avoid") return "Quit";
  return "Simple";
}

export function daysDoneForHabit(
  habit: Habit,
  completedByDate: CompletedByDate,
  valueByDate: ValueByDate
): number {
  return countDaysDoneForHabit(habit, completedByDate, valueByDate);
}

export interface CountedBarPoint {
  date: string;
  shortLabel: string;
  value: number;
  target: number;
  scheduled: boolean;
  complete: boolean;
}

export function countedBarSeries(
  habit: Habit,
  completedByDate: CompletedByDate,
  valueByDate: ValueByDate,
  endDate: string,
  days: number
): CountedBarPoint[] {
  const target = typeof habit.targetValue === "number" && habit.targetValue > 0 ? habit.targetValue : 1;
  const points: CountedBarPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(endDate, -i);
    const scheduled = isHabitScheduledOnDate(habit, date);
    const value = typeof valueByDate[date] === "number" ? valueByDate[date] : 0;
    const log = { completed: completedByDate[date], value };
    const complete = isHabitComplete(habit, log);
    const [, m, d] = date.split("-");
    points.push({
      date,
      shortLabel: `${Number(m)}/${Number(d)}`,
      value,
      target,
      scheduled,
      complete,
    });
  }
  return points;
}

/**
 * The full bar series from the habit's creation day to `endDate`, oldest first.
 *
 * Built once and paged by the chart, rather than asking for a window per render:
 * the window changes on every arrow tap, so a days-parameterised builder would
 * rebuild the same arithmetic each time. Cheap enough to hold — one object per
 * day of the habit's life, and a habit's life is bounded by its own history.
 *
 * The start never precedes `createdAt` (the plan's eligibility rule): paging back
 * past the day a habit existed would draw a row of days it was never scheduled
 * for and could not have earned.
 */
export function countedBarSeriesAll(
  habit: Habit,
  completedByDate: CompletedByDate,
  valueByDate: ValueByDate,
  endDate: string
): CountedBarPoint[] {
  const first = typeof habit.createdAt === "string" ? habit.createdAt.slice(0, 10) : "";
  // A creation date we cannot read means we cannot know when it began, so the
  // series stops at today rather than inventing a start.
  if (!first || first > endDate) {
    return countedBarSeries(habit, completedByDate, valueByDate, endDate, 1);
  }
  const [fy, fm, fd] = first.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const span = Math.round(
    (new Date(ey, em - 1, ed).getTime() - new Date(fy, fm - 1, fd).getTime()) / 86_400_000
  );
  return countedBarSeries(habit, completedByDate, valueByDate, endDate, Math.max(1, span + 1));
}

export function resolveToday(): string {
  return getLocalTodayStr();
}

export function storeSnapshotForHabit(
  habitId: string,
  completedByDate: CompletedByDate,
  valueByDate: ValueByDate,
  todayStr: string
) {
  // Matches getCompletionRecord expectations; we treat "today" specially only if present.
  const todayCompleted = completedByDate[todayStr];
  const todayValue = valueByDate[todayStr];
  return {
    todayLogs: todayCompleted !== undefined || todayValue !== undefined
      ? { [habitId]: { id: "", habitId, userId: "", date: todayStr, completed: Boolean(todayCompleted), value: todayValue, loggedAt: "" } as never }
      : {},
    historyLogs: { [habitId]: completedByDate },
    historyValues: { [habitId]: valueByDate },
  };
}
