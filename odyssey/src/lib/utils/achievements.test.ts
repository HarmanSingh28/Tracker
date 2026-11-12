import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  newlyCrossedDayMilestones,
  consumeNewAchievements,
  hasCelebrated,
  markCelebrated,
  getAchievement,
  nextDaysMilestone,
  earnedMilestones,
  DAYS_MILESTONES,
  ACHIEVEMENT_STORAGE_KEY,
} from "./achievements";
import { remove } from "./logger";

function mkStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; },
  };
}

beforeEach(() => {
  const s = mkStorage();
  vi.stubGlobal("window", { localStorage: s });
  vi.stubGlobal("localStorage", s);
  remove(ACHIEVEMENT_STORAGE_KEY);
});

describe("newlyCrossedDayMilestones", () => {
  it("fires on upward crossing", () => {
    expect(newlyCrossedDayMilestones(2, 3)).toEqual(["streak-3"]);
    expect(newlyCrossedDayMilestones(2, 7)).toEqual(["streak-3", "streak-7"]);
  });
  it("does not fire on no-change or a decrease", () => {
    expect(newlyCrossedDayMilestones(3, 3)).toEqual([]);
    expect(newlyCrossedDayMilestones(5, 2)).toEqual([]);
  });
  it("handles non-finite safely", () => {
    expect(newlyCrossedDayMilestones(NaN, 3)).toEqual(["streak-3"]);
    expect(newlyCrossedDayMilestones(2, NaN)).toEqual([]);
  });
});

describe("consumeNewAchievements", () => {
  it("fires once and marks celebrated", () => {
    const first = consumeNewAchievements("h1", 2, 3);
    expect(first.map((a) => a.id)).toEqual(["streak-3"]);
    expect(hasCelebrated("h1", "streak-3")).toBe(true);
    const second = consumeNewAchievements("h1", 3, 4);
    expect(second).toEqual([]);
  });
  it("different habits tracked separately", () => {
    consumeNewAchievements("h1", 2, 3);
    const r = consumeNewAchievements("h2", 2, 3);
    expect(r.map((a) => a.id)).toEqual(["streak-3"]);
  });
  it("getAchievement resolves", () => {
    expect(getAchievement("streak-7")?.threshold).toBe(7);
    expect(getAchievement("nope")).toBeUndefined();
  });
  it("catalogue is the 17-rung ladder (60 retired, ten rungs added 2026-11-11 by owner instruction)", () => {
    // S24: the ladder users see is per-habit DAYS DONE (ADR 0005) , the
    // `streak-*` ids are internal keys only, kept so celebrated flags survive.
    expect(DAYS_MILESTONES.map((a) => a.threshold)).toEqual([
      3, 7, 14, 21, 30, 50, 75, 100, 125, 150, 175, 200, 225, 250, 300, 325, 365,
    ]);
  });
  it("60 days is not a rung any more", () => {
    expect(DAYS_MILESTONES.some((a) => a.threshold === 60)).toBe(false);
    expect(newlyCrossedDayMilestones(59, 60)).toEqual([]);
  });
  it("fires the big rungs on upward crossing", () => {
    expect(newlyCrossedDayMilestones(20, 21)).toEqual(["streak-21"]);
    expect(newlyCrossedDayMilestones(49, 50)).toEqual(["streak-50"]);
    expect(newlyCrossedDayMilestones(74, 75)).toEqual(["streak-75"]);
    expect(newlyCrossedDayMilestones(99, 100)).toEqual(["streak-100"]);
    expect(newlyCrossedDayMilestones(324, 325)).toEqual(["streak-325"]);
    expect(newlyCrossedDayMilestones(364, 365)).toEqual(["streak-365"]);
  });
  it("a restore jump lists every rung it passes in ASCENDING order (the popup takes them one at a time)", () => {
    expect(newlyCrossedDayMilestones(0, 366)).toEqual(DAYS_MILESTONES.map((a) => a.id));
  });
  it("already being past a big rung never re-fires it", () => {
    expect(newlyCrossedDayMilestones(100, 101)).toEqual([]);
    expect(newlyCrossedDayMilestones(365, 366)).toEqual([]);
  });
  it("the ladder is strictly ascending (a rung that is not above the last can never fire)", () => {
    const thresholds = DAYS_MILESTONES.map((a) => a.threshold);
    for (let i = 1; i < thresholds.length; i++) {
      expect(thresholds[i]).toBeGreaterThan(thresholds[i - 1]);
    }
  });
  it("every rung has a title and a narrative (warm-copy rule: never celebrate an empty promise)", () => {
    for (const a of DAYS_MILESTONES) {
      expect(a.title.trim().length).toBeGreaterThan(0);
      expect(a.narrative.trim().length).toBeGreaterThan(0);
      expect(a.id.trim().length).toBeGreaterThan(0);
    }
    const ids = DAYS_MILESTONES.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("nextDaysMilestone", () => {
  it("returns the first rung above the total", () => {
    expect(nextDaysMilestone(0)?.threshold).toBe(3);
    expect(nextDaysMilestone(2)?.threshold).toBe(3);
    expect(nextDaysMilestone(3)?.threshold).toBe(7);
    expect(nextDaysMilestone(49)?.threshold).toBe(50);
    expect(nextDaysMilestone(60)?.threshold).toBe(75);
  });
  it("skips the retired 60 rung", () => {
    expect(nextDaysMilestone(50)?.threshold).toBe(75);
  });
  it("returns undefined once the ladder is complete", () => {
    expect(nextDaysMilestone(365)).toBeUndefined();
    expect(nextDaysMilestone(9999)).toBeUndefined();
  });
  it("treats garbage as zero", () => {
    expect(nextDaysMilestone(NaN)?.threshold).toBe(3);
    expect(nextDaysMilestone(-5)?.threshold).toBe(3);
  });
});

describe("earnedMilestones", () => {
  // Ten counted days, ascending: the rung at threshold T is reached on
  // doneDates[T - 1], so dates are positional, not calendar-adjacent.
  const dates = [
    "2026-01-01", "2026-01-03", "2026-01-05", "2026-01-07", "2026-01-09",
    "2026-01-11", "2026-01-13", "2026-01-15", "2026-01-17", "2026-01-19",
  ];

  it("earns only the rungs the total covers, newest first", () => {
    const earned = earnedMilestones(dates);
    expect(earned.map((e) => e.achievement.threshold)).toEqual([7, 3]);
  });
  it("dates a rung on the counted day that reached it", () => {
    const earned = earnedMilestones(dates);
    expect(earned.find((e) => e.achievement.threshold === 3)?.date).toBe("2026-01-05");
    expect(earned.find((e) => e.achievement.threshold === 7)?.date).toBe("2026-01-13");
  });
  it("earns nothing below the first rung", () => {
    expect(earnedMilestones([])).toEqual([]);
    expect(earnedMilestones(["2026-01-01", "2026-01-02"])).toEqual([]);
  });
  it("earns the top rung only at the full 365", () => {
    const many = Array.from({ length: 365 }, (_, i) => `2026-${String(Math.floor(i / 28) + 1).padStart(2, "0")}-${String((i % 28) + 1).padStart(2, "0")}`);
    const earned = earnedMilestones(many);
    expect(earned[0].achievement.threshold).toBe(365);
    expect(earned).toHaveLength(DAYS_MILESTONES.length);
  });
  it("dropping a day rolls the later rungs back, rather than leaving a stale date", () => {
    const short = dates.slice(0, 6); // 6 days done: only the 3 rung
    const earned = earnedMilestones(short);
    expect(earned.map((e) => e.achievement.threshold)).toEqual([3]);
    expect(earned[0].date).toBe("2026-01-05");
  });
});