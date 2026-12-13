/**
 * E8 Goals: standalone checklist goals for week, month, and year periods,
 * kept completely separate from habits (owner 2026-12-13). Weekly goals
 * are ticked by hand. Monthly and yearly goals complete by upward
 * inheritance: when every connected lower-horizon goal is complete, the
 * parent completes itself. Completion of monthly/yearly goals is always
 * derived at read time, never stored.
 */

import { db, type Goal } from "@/lib/db";
import { addDays } from "./habit-lifecycle";

export type GoalHorizon = Goal["horizon"];

export const GOAL_HORIZONS: GoalHorizon[] = ["week", "month", "year"];

const HORIZON_RANK: Record<GoalHorizon, number> = {
  week: 0,
  month: 1,
  year: 2,
};

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function parseYmd(dateStr: string): { y: number; m: number; d: number } {
  const [y, m, d] = dateStr.split("-").map(Number);
  return { y, m, d };
}

/** Monday (YYYY-MM-DD) of the week containing `dateStr`. Weeks run Mon-Sun. */
export function weekKeyFor(dateStr: string): string {
  const { y, m, d } = parseYmd(dateStr);
  const weekday = new Date(y, m - 1, d).getDay(); // 0 = Sunday
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  return addDays(dateStr, mondayOffset);
}

export function monthKeyFor(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function yearKeyFor(dateStr: string): string {
  return dateStr.slice(0, 4);
}

/** Period key of the period containing `dateStr` at the given horizon. */
export function periodKeyFor(horizon: GoalHorizon, dateStr: string): string {
  if (horizon === "week") return weekKeyFor(dateStr);
  if (horizon === "month") return monthKeyFor(dateStr);
  return yearKeyFor(dateStr);
}

export function nextPeriodKey(horizon: GoalHorizon, periodKey: string): string {
  if (horizon === "week") return addDays(periodKey, 7);
  if (horizon === "month") {
    const [y, m] = periodKey.split("-").map(Number);
    return m === 12 ? `${y + 1}-01` : `${y}-${pad2(m + 1)}`;
  }
  return `${Number(periodKey) + 1}`;
}

export function prevPeriodKey(horizon: GoalHorizon, periodKey: string): string {
  if (horizon === "week") return addDays(periodKey, -7);
  if (horizon === "month") {
    const [y, m] = periodKey.split("-").map(Number);
    return m === 1 ? `${y - 1}-12` : `${y}-${pad2(m - 1)}`;
  }
  return `${Number(periodKey) - 1}`;
}

/** "7 – 13 Dec" for a week key (Monday), "December 2026" for a month, "2026" for a year. */
export function periodLabel(horizon: GoalHorizon, periodKey: string): string {
  if (horizon === "year") return periodKey;
  if (horizon === "month") {
    const [y, m] = periodKey.split("-").map(Number);
    return `${MONTH_NAMES[m - 1]} ${y}`;
  }
  const start = parseYmd(periodKey);
  const end = parseYmd(addDays(periodKey, 6));
  if (start.m === end.m) return `${start.d} – ${end.d} ${MONTH_SHORT[start.m - 1]}`;
  return `${start.d} ${MONTH_SHORT[start.m - 1]} – ${end.d} ${MONTH_SHORT[end.m - 1]}`;
}

/** Default window per horizon, like the Journey day list: little past, much future. */
export const GOAL_WINDOW_PRESETS: Record<
  GoalHorizon,
  { past: number; future: number; step: number }
> = {
  week: { past: 1, future: 12, step: 12 },
  month: { past: 1, future: 12, step: 12 },
  year: { past: 1, future: 5, step: 5 },
};

/**
 * Period cards inside the loaded window, in display order: the current
 * period first, then future periods ascending, then past periods newest
 * first. The window mirrors the Journey day list: a preset (little past,
 * much future) that the user expands in either direction.
 */
export function windowedPeriodKeys(
  horizon: GoalHorizon,
  todayStr: string,
  pastCount: number,
  futureCount: number
): string[] {
  const current = periodKeyFor(horizon, todayStr);
  const ordered: string[] = [current];
  let cursor = current;
  for (let i = 0; i < futureCount; i++) {
    cursor = nextPeriodKey(horizon, cursor);
    ordered.push(cursor);
  }
  cursor = current;
  for (let i = 0; i < pastCount; i++) {
    cursor = prevPeriodKey(horizon, cursor);
    ordered.push(cursor);
  }
  return ordered;
}

export function goalsById(goals: Goal[]): Map<string, Goal> {
  return new Map(goals.map((g) => [g.id, g]));
}

/** Directly connected child goals (goals whose parentId is this goal). */
export function goalChildren(goalId: string, goals: Goal[]): Goal[] {
  return goals.filter((g) => g.parentId === goalId);
}

/**
 * Completion: weekly goals use their manual tick. Monthly/yearly goals
 * complete only when at least one goal is connected and every connected
 * goal is complete (recursively). A connect cycle (impossible through
 * the UI's horizon ordering) reads as incomplete instead of looping.
 */
export function isGoalComplete(
  goal: Goal,
  goals: Goal[],
  seen: ReadonlySet<string> = new Set()
): boolean {
  if (goal.horizon === "week") return goal.done;
  if (seen.has(goal.id)) return false;
  const nextSeen = new Set(seen);
  nextSeen.add(goal.id);
  const children = goalChildren(goal.id, goals);
  if (children.length === 0) return false;
  return children.every((c) => isGoalComplete(c, goals, nextSeen));
}

/** Direct-child completion count for the "2 of 4 connected goals done" line. */
export function childProgress(
  goal: Goal,
  goals: Goal[]
): { done: number; total: number } {
  const children = goalChildren(goal.id, goals);
  return {
    done: children.filter((c) => isGoalComplete(c, goals)).length,
    total: children.length,
  };
}

/**
 * Whether a week (keyed by its Monday) touches the given month. A week
 * straddling two months overlaps both, so its goals can be connected
 * from either month's picker.
 */
export function weekOverlapsMonth(weekKey: string, monthKey: string): boolean {
  const [y, m] = monthKey.split("-").map(Number);
  const monthStart = `${monthKey}-01`;
  const monthEnd = addDays(monthStart, new Date(y, m, 0).getDate() - 1);
  const weekEnd = addDays(weekKey, 6);
  return weekKey <= monthEnd && weekEnd >= monthStart;
}

/** Whether a week (keyed by its Monday) touches the given year, straddles included. */
export function weekOverlapsYear(weekKey: string, yearKey: string): boolean {
  const yearStart = `${yearKey}-01-01`;
  const yearEnd = `${yearKey}-12-31`;
  return weekKey <= yearEnd && addDays(weekKey, 6) >= yearStart;
}

/** Whether a month periodKey falls inside the given year. */
export function monthInYear(monthKey: string, yearKey: string): boolean {
  return monthKey.slice(0, 4) === yearKey;
}

/**
 * Goals a parent may connect from its picker: lower horizon, period
 * overlapping the parent's period (a straddling week appears for every
 * month/year it touches), and either unconnected or already connected
 * to this parent (so it can be unticked).
 */
export function connectCandidates(parent: Goal, goals: Goal[]): Goal[] {
  const inParentPeriod = (g: Goal): boolean => {
    if (parent.horizon === "month") {
      return g.horizon === "week" && weekOverlapsMonth(g.periodKey, parent.periodKey);
    }
    if (parent.horizon === "year") {
      if (g.horizon === "month") return monthInYear(g.periodKey, parent.periodKey);
      if (g.horizon === "week") return weekOverlapsYear(g.periodKey, parent.periodKey);
    }
    return false;
  };
  return goals
    .filter(
      (g) =>
        HORIZON_RANK[g.horizon] < HORIZON_RANK[parent.horizon] &&
        inParentPeriod(g) &&
        (g.parentId === null || g.parentId === parent.id)
    )
    .sort((a, b) => a.periodKey.localeCompare(b.periodKey) || a.createdAt.localeCompare(b.createdAt));
}

function newGoalId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function loadGoals(userId: string): Promise<Goal[]> {
  if (!userId) return [];
  const rows = await db.goals.where("userId").equals(userId).toArray();
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function createGoal(
  userId: string,
  title: string,
  horizon: GoalHorizon,
  periodKey: string
): Promise<Goal> {
  const goal: Goal = {
    id: newGoalId(),
    userId,
    title: title.trim(),
    horizon,
    periodKey,
    parentId: null,
    done: false,
    createdAt: new Date().toISOString(),
  };
  await db.goals.add(goal);
  return goal;
}

export async function renameGoal(id: string, title: string): Promise<void> {
  const trimmed = title.trim();
  if (!trimmed) return;
  await db.goals.update(id, { title: trimmed });
}

export async function setGoalDone(id: string, done: boolean): Promise<void> {
  await db.goals.update(id, { done });
}

/** Connects (or disconnects, with null) a child goal upward to its parent. */
export async function setGoalParent(childId: string, parentId: string | null): Promise<void> {
  await db.goals.update(childId, { parentId });
}

/** Deletes a goal; its connected children become unconnected, never deleted. */
export async function deleteGoal(id: string): Promise<void> {
  await db.goals.filter((g) => g.parentId === id).modify({ parentId: null });
  await db.goals.delete(id);
}
