import type { Habit } from "@/lib/db";
import { isHabitComplete, isHabitSlipped } from "@/lib/utils/habit-completion";
import { isHabitScheduledOnDate } from "@/lib/utils/habit-colors";
import type { WeekComparison, WeekHabit, WeekLog } from "./weekly-completion";

/**
 * E4 - weekly review, companion to getWeekComparison.
 *
 * All numbers are derived from existing log rows through isHabitComplete, so
 * backfilling a past day corrects the review; no schema field was added.
 */

export interface WeeklyReview {
  /** Up / down / flat, taken from the current-week vs last-week comparison. */
  trend: "up" | "down" | "flat";
  /** Habit with the best completion rate in the current week. */
  strongest: { name: string; rate: number } | null;
  /** Habit with the lowest completion rate in the current week. */
  needsAttention: { name: string; rate: number } | null;
  /** One-line suggested action, derived from needsAttention. */
  suggestedAction: string;
  /** Warm closing line, derived from trend. */
  warmClosing: string;
}

interface HabitStats {
  due: number;
  done: number;
  slipped: number;
  started: number;
}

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
 * Weekly review of the current week.
 *
 * Returns null when there is no comparison data (empty comparisons array),
 * because without a comparison there is nothing to review against last week.
 *
 * Strongest and needsAttention require at least two habits with due days; with
 * one habit there is no comparison to draw, consistent with the stats card's
 * "no change" state.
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

  if (stats.size < 2) {
    return { trend: "flat", strongest: null, needsAttention: null, suggestedAction: "Keep it up!", warmClosing: "One habit at a time." };
  }

  // Pair each habit with its stats and name for readable sorting/selection.
  const scored: Array<{ id: string; name: string; stats: HabitStats }> = [];
  for (const habit of habits) {
    const s = stats.get(habit.id);
    if (s) scored.push({ id: habit.id, name: habit.name, stats: s });
  }
  scored.sort((a, b) => {
    // Rate descending (b - a), then done descending, then name ascending.
    const ra = rateOf(b.stats) - rateOf(a.stats);
    if (ra !== 0) return ra;
    if (b.stats.done !== a.stats.done) return b.stats.done - a.stats.done;
    return a.name.localeCompare(b.name);
  });

  const best = scored[0];
  const worst = scored[scored.length - 1];
  const deltaPp = comparisons[0].deltaPp;

  const trend: "up" | "down" | "flat" = deltaPp > 0 ? "up" : deltaPp < 0 ? "down" : "flat";

  // A habit whose due days did not all come in deserves a nudge - completed,
  // incomplete, or skipped, it all counts against a full week.
  const needsAttentionName = worst.stats.done < worst.stats.due ? worst.name : null;
  const suggestedAction = needsAttentionName
    ? `Make ${best.name} a priority this week - ${needsAttentionName} only got ${worst.stats.done}/${worst.stats.due} days done.`
    : `Keep it up!`;

  const warmClosing =
    trend === "up"
      ? "Great momentum this week - keep it going."
      : trend === "down"
        ? "A softer week than last week - a light restart can reset the streak."
        : "Steady as she goes - consistency is the win here.";

  return {
    trend,
    strongest: { name: best.name, rate: rateOf(best.stats) },
    needsAttention: needsAttentionName ? { name: needsAttentionName, rate: rateOf(worst.stats) } : null,
    suggestedAction,
    warmClosing,
  };
}
