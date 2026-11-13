import type { Habit } from "@/lib/db";
import { isHabitComplete, isHabitSlipped } from "@/lib/utils/habit-completion";
import { isHabitScheduledOnDate } from "@/lib/utils/habit-colors";
import type { WeekComparison, WeekHabit, WeekLog } from "./weekly-completion";

/**
 * E4 - weekly review, companion to getWeekComparison.
 *
 * All numbers are derived from existing log rows through isHabitComplete, so
 * backfilling a past day corrects the review; no schema field was added.
 *
 * The card shows three actionable lines; the sheet reads `habits`, one row per
 * habit, weakest first, so the worst gap is always the first thing on screen.
 */

export interface HabitReview {
  id: string;
  name: string;
  done: number;
  due: number;
  /** This week's completion rate over due days. */
  rate: number;
  /** Last week's rate over the same days, or null when nothing was due then. */
  prevRate: number | null;
  trend: "up" | "down" | "flat";
  /** One actionable line, at most two rendered lines in the sheet. */
  note: string;
}

export interface WeeklyReview {
  /** Up / down / flat, taken from the current-week vs last-week comparison. */
  trend: "up" | "down" | "flat";
  /** Percentage-point delta between this week and last week. */
  deltaPp: number;
  /** This week's completion rate over due habit-days. */
  currentRate: number;
  /** Last week's completion rate over the same days. */
  previousRate: number;
  /** Total due habit-days this week so far. */
  dueDays: number;
  /** Total done habit-days this week so far. */
  doneDays: number;
  /** dueDays - doneDays: the misses the week has accumulated. */
  missedDays: number;
  /** Days where every due habit came in. */
  perfectDays: number;
  /** Weekday (Mon-first) with the best done/due so far. */
  bestWeekday: { name: string; done: number; due: number } | null;
  /** Habit with the best completion rate in the current week. */
  strongest: { name: string; rate: number } | null;
  /** Habit with the lowest completion rate in the current week. */
  needsAttention: { name: string; rate: number } | null;
  /** One-line suggested action, derived from needsAttention. */
  suggestedAction: string;
  /** Warm closing line, derived from trend. */
  warmClosing: string;
  /** Per-habit review for the detail sheet, weakest first. */
  habits: HabitReview[];
}

interface HabitStats {
  due: number;
  done: number;
  slipped: number;
  started: number;
}

/** Weekday abbreviations, Monday-first, matching mondayOf's week start. */
const WEEKDAY_ABBREV = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The current week's Monday. Same Monday-start rule as getWeekComparison. */
export function mondayOf(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dateObj = new Date(Date.UTC(y, m - 1, d));
  const day = dateObj.getUTCDay(); // 0=Sun .. 6=Sat
  const offset = (day + 6) % 7;
  return addDays(dateStr, -offset);
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dateObj = new Date(Date.UTC(y, m - 1, d));
  dateObj.setUTCDate(dateObj.getUTCDate() + days);
  const year = dateObj.getUTCFullYear();
  const month = String(dateObj.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Monday-first index for a date, so per-weekday totals line up with the labels. */
function weekdayIndex(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/**
 * Whether the habit counts against the given date: created on or before,
 * archived strictly after, and scheduled for that weekday.
 */
function isDueOn(habit: Habit, dateStr: string): boolean {
  const createdAt = typeof habit.createdAt === "string" ? habit.createdAt.slice(0, 10) : "";
  if (createdAt && createdAt > dateStr) return false;
  const archivedAt = habit.archivedAt ? habit.archivedAt.slice(0, 10) : "";
  if (archivedAt && archivedAt <= dateStr) return false;
  return isHabitScheduledOnDate(habit, dateStr);
}

/** Count this habit's due / done / slipped / started days in [start..end]. */
export function countHabitStats(habit: Habit, logsByHabitDate: Map<string, WeekLog>, start: string, end: string): HabitStats {
  let due = 0;
  let done = 0;
  let slipped = 0;
  let started = 0;

  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (!isDueOn(habit, d)) continue;
    due++;
    const log = logsByHabitDate.get(`${habit.id}|${d}`) ?? null;
    if (!log) continue;
    started++;
    if (isHabitSlipped(habit, log)) {
      slipped++;
    } else if (isHabitComplete(habit, log)) {
      done++;
    }
  }

  return { due, done, slipped, started };
}

/** Rate over due days, 0 when nothing was due. */
function rateOf({ due, done }: HabitStats): number {
  return due === 0 ? 0 : done / due;
}

/**
 * One actionable line per habit. It states the number that is true and the one
 * move that changes it next week; it never guesses at a cause.
 */
function habitNote(trend: "up" | "down" | "flat", done: number, due: number, isNew: boolean): string {
  if (done === due) {
    return isNew ? "New this week and perfect. Keep the setup as it is." : "Full week done. Keep the slot where it is.";
  }
  if (done === 0) {
    return isNew
      ? "New and not started. Do it once tomorrow to anchor it."
      : "Nothing done yet. Shrink it to two minutes and start tomorrow.";
  }
  if (isNew) {
    return `New this week (${done}/${due}). Keep it on the same days next week.`;
  }
  if (trend === "down") {
    return `Slipping from last week (${done}/${due}). Move it earlier in the day.`;
  }
  if (trend === "up") {
    return `Improving (${done}/${due}). Same slot next week to lock it in.`;
  }
  return `${done}/${due} done. Front-load the first half of the week.`;
}

/** Best weekday: highest done/due with due > 0; ties go to the most done. */
function bestWeekdayOf(due: number[], done: number[]): WeeklyReview["bestWeekday"] {
  let best: WeeklyReview["bestWeekday"] = null;
  for (let i = 0; i < 7; i++) {
    if (due[i] === 0) continue;
    if (!best || done[i] / due[i] > best.done / best.due) {
      best = { name: WEEKDAY_ABBREV[i], done: done[i], due: due[i] };
    }
  }
  return best;
}

/**
 * Weekly review of the current week.
 *
 * Returns null when there is no comparison data (empty comparisons array),
 * because without a comparison there is nothing to review against last week.
 *
 * Strongest and needsAttention require at least two habits with due days; with
 * one habit there is no comparison to draw, consistent with the stats card's
 * "no change" state. The week totals still analyse a single-habit week.
 */
export function getWeeklyReview(
  habits: readonly Habit[],
  logs: readonly WeekLog[],
  comparisons: readonly WeekComparison[],
  todayStr: string
): WeeklyReview | null {
  if (comparisons.length === 0) return null;

  const start = mondayOf(todayStr);
  const logsByHabitDate = new Map<string, WeekLog>();
  for (const log of logs) logsByHabitDate.set(`${log.habitId}|${log.date}`, log);

  const stats: Map<string, HabitStats> = new Map();
  for (const habit of habits) {
    const s = countHabitStats(habit, logsByHabitDate, start, todayStr);
    if (s.due > 0) stats.set(habit.id, s);
  }

  const dueDays = Array.from(stats.values()).reduce((sum, s) => sum + s.due, 0);
  const doneDays = Array.from(stats.values()).reduce((sum, s) => sum + s.done, 0);

  // Per-weekday totals across the week so far: which day the user shows up on.
  // The perfect-day scan rides the same walk instead of a second loop.
  const perWeekdayDue = new Array(7).fill(0);
  const perWeekdayDone = new Array(7).fill(0);
  const dueIds = Array.from(stats.keys());
  const habitById = new Map(habits.map((h) => [h.id, h]));
  let perfectDays = 0;
  for (let d = start; d <= todayStr; d = addDays(d, 1)) {
    const idx = weekdayIndex(d);
    let dayDue = 0;
    let dayDone = 0;
    for (const id of dueIds) {
      const habit = habitById.get(id);
      if (!habit) continue;
      if (!isDueOn(habit, d)) continue;
      dayDue++;
      const log = logsByHabitDate.get(`${id}|${d}`);
      if (log && isHabitComplete(habit, log) && !isHabitSlipped(habit, log)) dayDone++;
    }
    perWeekdayDue[idx] += dayDue;
    perWeekdayDone[idx] += dayDone;
    if (dayDue > 0 && dayDone === dayDue) perfectDays++;
  }

  const deltaPp = comparisons[0].deltaPp;
  const trend: "up" | "down" | "flat" = deltaPp > 0 ? "up" : deltaPp < 0 ? "down" : "flat";

  // Last week's window mirrors the comparison: the same weekdays, one week back.
  const prevStart = addDays(start, -7);
  const prevEnd = addDays(todayStr, -7);

  const scored: Array<{ id: string; name: string; stats: HabitStats }> = [];
  const habitReviews: HabitReview[] = [];
  for (const habit of habits) {
    const s = stats.get(habit.id);
    if (!s) continue;
    const name = habit.name || "Habit";
    scored.push({ id: habit.id, name, stats: s });

    const prev = countHabitStats(habit, logsByHabitDate, prevStart, prevEnd);
    const rate = rateOf(s);
    const prevRate = prev.due === 0 ? null : rateOf(prev);
    const diff = prevRate === null ? 0 : rate - prevRate;
    const habitTrend: "up" | "down" | "flat" = diff > 0.05 ? "up" : diff < -0.05 ? "down" : "flat";
    habitReviews.push({
      id: habit.id,
      name,
      done: s.done,
      due: s.due,
      rate,
      prevRate,
      trend: habitTrend,
      note: habitNote(habitTrend, s.done, s.due, prevRate === null),
    });
  }
  // Weakest first: the sheet is a work list, so the biggest gap leads.
  habitReviews.sort((a, b) => a.rate - b.rate || b.done - a.done || a.name.localeCompare(b.name));

  const baseline: WeeklyReview = {
    trend,
    deltaPp,
    currentRate: comparisons[0].current.rate,
    previousRate: comparisons[0].previous.rate,
    dueDays,
    doneDays,
    missedDays: dueDays - doneDays,
    perfectDays,
    bestWeekday: bestWeekdayOf(perWeekdayDue, perWeekdayDone),
    strongest: null,
    needsAttention: null,
    suggestedAction: "Keep it up!",
    warmClosing: "One habit at a time.",
    habits: habitReviews,
  };

  if (stats.size < 2) return baseline;

  scored.sort((a, b) => {
    // Rate descending (b - a), then done descending, then name ascending.
    const ra = rateOf(b.stats) - rateOf(a.stats);
    if (ra !== 0) return ra;
    if (b.stats.done !== a.stats.done) return b.stats.done - a.stats.done;
    return a.name.localeCompare(b.name);
  });

  const best = scored[0];
  const worst = scored[scored.length - 1];

  // A habit whose due days did not all come in deserves a nudge - completed,
  // incomplete, or skipped, it all counts against a full week.
  const needsAttentionName = worst.stats.done < worst.stats.due ? worst.name : null;
  const suggestedAction = needsAttentionName
    ? `Start with ${needsAttentionName}: ${worst.stats.done}/${worst.stats.due} done. Give it the first slot tomorrow.`
    : `Every due day came in. Protect ${best.name}'s slot.`;

  const warmClosing =
    trend === "up"
      ? "A step up from last week. Keep the momentum."
      : trend === "down"
        ? "A softer week than last week. One good day restarts it."
        : "Steady and consistent, which is progress in itself.";

  return {
    ...baseline,
    strongest: { name: best.name, rate: rateOf(best.stats) },
    needsAttention: needsAttentionName ? { name: needsAttentionName, rate: rateOf(worst.stats) } : null,
    suggestedAction,
    warmClosing,
  };
}
