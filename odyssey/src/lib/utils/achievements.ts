import { readJson, writeJson } from "./logger";

export const ACHIEVEMENT_STORAGE_KEY = "odyssey_achievements_celebrated";

export interface Achievement {
  id: string;
  title: string;
  narrative: string;
  threshold: number;
}

/**
 * Per-habit milestones, now counted in **days done** rather than consecutive
 * days (ADR 0005). Reaching them is permanent -- undoing an old day no longer
 * walks a user back below a milestone they already crossed. The rungs are
 * 3, 7, 14, 21, 30, 50, 75, 100, 125, 150, 175, 200, 225, 250, 300, 325, 365
 * days done.
 *
 * **The ladder changed on 2026-11-11 by owner instruction:** 60 days was
 * retired and ten rungs were added from 50 upward, so the long middle of the
 * journey is no longer eight silent weeks between 30 and 100. `streak-60`
 * stays out of the list; any already-celebrated flag for it is inert, because
 * a celebration can only fire by crossing a rung that is in this array.
 *
 * The `id`s keep their `streak-` prefix on purpose: they are the keys in the
 * celebrated-log (`odyssey_achievements_celebrated`), so renaming them would
 * orphan every already-celebrated flag and replay a toast. They are internal.
 */
export const DAYS_MILESTONES: Achievement[] = [
  { id: "streak-3", title: "3 days done", narrative: "Three days in the bank. Momentum is real.", threshold: 3 },
  { id: "streak-7", title: "7 days done", narrative: "A whole week of showing up. That's a habit forming.", threshold: 7 },
  { id: "streak-14", title: "14 days done", narrative: "Fourteen days done. The routine is yours now.", threshold: 14 },
  { id: "streak-21", title: "21 days done", narrative: "Twenty-one days done. You did not need a round number to keep going.", threshold: 21 },
  { id: "streak-30", title: "30 days done", narrative: "Thirty days done. Quietly remarkable.", threshold: 30 },
  { id: "streak-50", title: "50 days done", narrative: "Fifty days done. Not a run that got lucky - fifty separate decisions.", threshold: 50 },
  { id: "streak-75", title: "75 days done", narrative: "Seventy-five days done. Three quarters of a hundred, if you were counting. You were just showing up.", threshold: 75 },
  { id: "streak-100", title: "100 days done", narrative: "A hundred days done. Each one was a decision you made, and you kept making it.", threshold: 100 },
  { id: "streak-125", title: "125 days done", narrative: "A hundred and twenty-five days done. Whatever was hard at the start is ordinary work now.", threshold: 125 },
  { id: "streak-150", title: "150 days done", narrative: "A hundred and fifty days done. This is no longer something you are trying. It is something you do.", threshold: 150 },
  { id: "streak-175", title: "175 days done", narrative: "A hundred and seventy-five days done. Halfway to a year, and long past the point where it needed willpower.", threshold: 175 },
  { id: "streak-200", title: "200 days done", narrative: "Two hundred days done. You have already outlasted most intentions you will ever have.", threshold: 200 },
  { id: "streak-225", title: "225 days done", narrative: "Two hundred and twenty-five days done. The habit has outlived the mood you started it in - several times over.", threshold: 225 },
  { id: "streak-250", title: "250 days done", narrative: "Two hundred and fifty days done. A number this size is only ever built one unremarkable day at a time.", threshold: 250 },
  { id: "streak-300", title: "300 days done", narrative: "Three hundred days done. Sixty-five short of a year, and no part of this is a sprint any more.", threshold: 300 },
  { id: "streak-325", title: "325 days done", narrative: "Three hundred and twenty-five days done. Six weeks from a full year of showing up.", threshold: 325 },
  { id: "streak-365", title: "365 days done", narrative: "Three hundred and sixty-five days done. However long that took on a calendar, each one was a day you showed up.", threshold: 365 },
];

export function getAchievement(id: string): Achievement | undefined {
  return DAYS_MILESTONES.find((a) => a.id === id);
}

/** The first rung above `daysDone`, or `undefined` once every rung is earned. */
export function nextDaysMilestone(daysDone: number): Achievement | undefined {
  const safe = Number.isFinite(daysDone) ? Math.max(0, Math.floor(daysDone)) : 0;
  return DAYS_MILESTONES.find((a) => a.threshold > safe);
}

/** One earned rung and the day it was earned. */
export interface EarnedMilestone {
  achievement: Achievement;
  /** The date the counter reached the threshold, ascending-sorted input. */
  date: string;
}

/**
 * The rungs a habit has earned and the day each was reached, newest first.
 *
 * `doneDates` must be the habit's counted days in **ascending date order**
 * (`daysDoneDates`): the nth entry is the day the counter reached n, so a rung
 * at threshold T was reached on `doneDates[T - 1]`. Nothing is stored — a date
 * that can drift from the logs that justify it is worse than one recomputed
 * from them, and unticking an old day moves a rung back instead of leaving a
 * stale claim on screen.
 */
export function earnedMilestones(doneDates: readonly string[]): EarnedMilestone[] {
  const earned: EarnedMilestone[] = [];
  for (const achievement of DAYS_MILESTONES) {
    const date = doneDates[achievement.threshold - 1];
    if (date) earned.push({ achievement, date });
  }
  // Newest rung first: the owner asked for the most recent milestone at the top.
  return earned.reverse();
}

/**
 * Returns the ids of day milestones crossed when moving from `prev` to `next`.
 * Only counts upward crossings (prev < threshold <= next). A decrease or no-change
 * yields nothing -- the same refusal logic as M14's rank dialog.
 */
export function newlyCrossedDayMilestones(prev: number, next: number): string[] {
  const safePrev = Number.isFinite(prev) ? Math.max(0, Math.floor(prev)) : 0;
  const safeNext = Number.isFinite(next) ? Math.max(0, Math.floor(next)) : 0;
  if (safeNext <= safePrev) return [];
  return DAYS_MILESTONES.filter(
    (a) => safePrev < a.threshold && safeNext >= a.threshold
  ).map((a) => a.id);
}

type CelebratedMap = Record<string, string[]>;

function readCelebrated(): CelebratedMap {
  const v = readJson<CelebratedMap>(ACHIEVEMENT_STORAGE_KEY, {});
  if (v && typeof v === "object" && !Array.isArray(v)) return v;
  return {};
}

function writeCelebrated(map: CelebratedMap): void {
  writeJson(ACHIEVEMENT_STORAGE_KEY, map);
}

export function hasCelebrated(habitId: string, achievementId: string): boolean {
  const map = readCelebrated();
  const list = map[habitId];
  return Array.isArray(list) && list.includes(achievementId);
}

export function markCelebrated(habitId: string, achievementId: string): void {
  const map = readCelebrated();
  const list = Array.isArray(map[habitId]) ? map[habitId] : [];
  if (!list.includes(achievementId)) list.push(achievementId);
  map[habitId] = list;
  writeCelebrated(map);
}

/**
 * Returns the achievements that should fire for a habit moving from `prev` to `next`,
 * excluding any already celebrated. Marks them celebrated as a side effect so a reload
 * cannot re-fire them.
 */
export function consumeNewAchievements(habitId: string, prev: number, next: number): Achievement[] {
  const ids = newlyCrossedDayMilestones(prev, next);
  const result: Achievement[] = [];
  for (const id of ids) {
    if (hasCelebrated(habitId, id)) continue;
    const a = getAchievement(id);
    if (a) {
      result.push(a);
      markCelebrated(habitId, id);
    }
  }
  return result;
}