/**
 * Is this day done?
 *
 * One function, and every caller uses it. That is the entire point of this file.
 *
 * `BUG-5` reported a streak of 0 as 1 in nine places. Nine call sites each deciding for
 * themselves is how that happened. A counted habit adds a second way to be "logged but not
 * complete" -- which is exactly the shape that bug had -- so the predicate lives in one
 * place and the test suite pins it.
 *
 * See ADR 0003.
 */

import type { Habit, HabitLog } from "@/lib/db";

/**
 * The minimum of a habit that the predicate needs. Narrower than `Habit` on purpose, so a
 * caller with a partial record cannot be silently given the wrong answer.
 */
export interface CompletionSubject {
  id?: string;
  type?: Habit["type"];
  targetValue?: number;
}

export interface CompletionRecord {
  completed?: boolean;
  value?: number;
}

/**
 * True when `log` counts as a completed day for `habit`.
 *
 * | type      | complete when                                   |
 * |-----------|-------------------------------------------------|
 * | `simple`  | `log.completed` -- unchanged behaviour           |
 * | `counted` | `value >= targetValue`                          |
 * | `avoid`   | `log.completed` -- a *clean* day. See below.     |
 *
 * `log` may be absent: no log means no completion, for every type.
 *
 * An `avoid` (quit) habit shares the `simple` rule on purpose: `completed` means "stayed
 * clean today", and a slip is written as `completed: false` with `value: 1`, so it can never
 * read as complete. The slip state itself is `isHabitSlipped`.
 */
export function isHabitComplete(
  habit: CompletionSubject,
  log: CompletionRecord | null | undefined
): boolean {
  if (!log) return false;

  // Absent type is `simple`, so a habit written before ADR 0003 behaves exactly as before.
  if ((habit.type ?? "simple") !== "counted") {
    return log.completed === true;
  }

  // A counted habit with no target is not measurable, so it cannot be complete. Falling
  // back to `completed` here would let a half-entered habit report a streak it never earned.
  const target = habit.targetValue;
  if (typeof target !== "number" || !Number.isFinite(target) || target <= 0) {
    return false;
  }

  const value = typeof log.value === "number" && Number.isFinite(log.value) ? log.value : 0;
  return value >= target;
}

/**
 * Whether `habit` records a slip on the day `log` covers.
 *
 * A quit habit is "clean" when it is complete; a slip is the violation state that makes
 * the day red and ends the clean-day run. Only `avoid` can be slipped -- for every other
 * type this is false, so a stray `value` can never mark a normal habit as a violation.
 */
export function isHabitSlipped(
  habit: CompletionSubject,
  log: CompletionRecord | null | undefined
): boolean {
  if ((habit.type ?? "simple") !== "avoid") return false;
  return typeof log?.value === "number" && log.value >= 1;
}

/**
 * Whether a counted habit has logged anything at all, which is not the same as being done.
 *
 * The UI needs the distinction: a habit at 3 of 20 is *logged*, and shows progress. A habit
 * at 0 of 20 shows nothing.
 */
export function hasLoggedValue(
  habit: CompletionSubject,
  log: CompletionRecord | null | undefined
): boolean {
  if ((habit.type ?? "simple") !== "counted") return log?.completed === true;
  return typeof log?.value === "number" && log.value > 0;
}

/**
 * Progress toward a counted habit's target, clamped to 0..1.
 *
 * Returns 0 for a `simple` habit, because a simple habit has no partial state to show.
 */
export function completionRatio(
  habit: CompletionSubject,
  log: CompletionRecord | null | undefined
): number {
  if ((habit.type ?? "simple") !== "counted") return 0;
  const target = habit.targetValue;
  if (typeof target !== "number" || !Number.isFinite(target) || target <= 0) return 0;
  const value = typeof log?.value === "number" && Number.isFinite(log.value) ? log.value : 0;
  return Math.min(1, Math.max(0, value / target));
}

/**
 * The "water in the bucket" fill for a counted day partway to its target, as a
 * two-digit hex alpha suffix , so `${habitColor}${partialFillAlpha(ratio)}` is a
 * valid 8-digit colour and the cell fills in proportion to progress.
 *
 * Returns `""` at ratio 0 (nothing to fill). The alpha is floored at ~15% so a
 * 1-of-20 day is still visible rather than indistinguishable from an empty day,
 * and it never reaches full opacity , reaching the target is a *different* state
 * (`isHabitComplete`), drawn solid. See `B17`.
 */
export function partialFillAlpha(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return "";
  const clamped = Math.min(1, ratio);
  const alpha = Math.round((0.15 + 0.85 * clamped) * 255);
  return alpha.toString(16).padStart(2, "0");
}

/**
 * Next value after `current`, given a step.
 *
 * Never goes below zero, and never returns a negative-step trap: decrementing at zero stays
 * at zero rather than going into debt, which would render as a nonsense fraction.
 */
export function nextValue(current: number, step: number, direction: 1 | -1): number {
  const base = Number.isFinite(current) && current > 0 ? current : 0;
  const magnitude = Number.isFinite(step) && step > 0 ? step : 1;
  return Math.max(0, base + magnitude * direction);
}

/**
 * One completion record for `habit` on `date`, merged from the three stores the
 * habits page keeps: the today log (carries a counted `value`), the history map
 * (booleans), and the values map (counted numbers for non-today dates).
 *
 * Without this, a counted habit on a past date read its `value` from a boolean
 * history map, so the fill and step count never moved until a second click.
 */
export interface StoreSnapshot {
  todayLogs: Record<string, HabitLog>;
  historyLogs: Record<string, Record<string, boolean>>;
  historyValues: Record<string, Record<string, number>>;
}

export function getCompletionRecord(
  habit: CompletionSubject,
  date: string,
  todayStr: string,
  stores: StoreSnapshot
): CompletionRecord | undefined {
  const { todayLogs, historyLogs, historyValues } = stores;
  const isToday = date === todayStr;

  const todayLog = todayLogs[habit.id ?? ""];
  const histBool = historyLogs[habit.id ?? ""]?.[date];
  const histValue = historyValues[habit.id ?? ""]?.[date];

  let completed: boolean | undefined;
  let value: number | undefined;

  if (isToday) {
    if (todayLog) {
      completed = todayLog.completed;
      value = typeof todayLog.value === "number" ? todayLog.value : histValue;
    } else {
      completed = histBool;
      value = histValue;
    }
  } else {
    completed = histBool ?? todayLog?.completed;
    value = typeof histValue === "number" ? histValue : todayLog?.value;
  }

  if (completed === undefined && value === undefined) return undefined;
  return { completed, value };
}