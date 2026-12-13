import { describe, expect, it } from "vitest";
import type { Goal } from "@/lib/db";
import {
  childProgress,
  connectCandidates,
  isGoalComplete,
  monthInYear,
  monthKeyFor,
  nextPeriodKey,
  orderedPeriodKeys,
  periodKeyFor,
  periodLabel,
  prevPeriodKey,
  weekKeyFor,
  weekOverlapsMonth,
  weekOverlapsYear,
  yearKeyFor,
} from "./goals";

function mkGoal(partial: Partial<Goal> & Pick<Goal, "id" | "horizon" | "periodKey">): Goal {
  return {
    userId: "u1",
    title: partial.id,
    parentId: null,
    done: false,
    createdAt: "2026-12-01T00:00:00.000Z",
    ...partial,
  };
}

describe("goal period keys", () => {
  it("keys weeks by their Monday, including Sunday edge", () => {
    expect(weekKeyFor("2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(weekKeyFor("2026-12-07")).toBe("2026-12-07"); // Monday itself
    expect(weekKeyFor("2026-12-12")).toBe("2026-12-07"); // Saturday
    expect(weekKeyFor("2026-12-14")).toBe("2026-12-14"); // next Monday
  });

  it("keys months and years by slicing the date", () => {
    expect(monthKeyFor("2026-12-13")).toBe("2026-12");
    expect(yearKeyFor("2026-12-13")).toBe("2026");
    expect(periodKeyFor("week", "2026-12-13")).toBe("2026-12-07");
  });

  it("labels periods the way the cards read them", () => {
    expect(periodLabel("week", "2026-12-07")).toBe("7 – 13 Dec");
    expect(periodLabel("week", "2026-12-28")).toBe("28 Dec – 3 Jan");
    expect(periodLabel("month", "2026-12")).toBe("December 2026");
    expect(periodLabel("year", "2026")).toBe("2026");
  });

  it("steps periods across year boundaries", () => {
    expect(nextPeriodKey("month", "2026-12")).toBe("2027-01");
    expect(prevPeriodKey("month", "2027-01")).toBe("2026-12");
    expect(nextPeriodKey("week", "2026-12-28")).toBe("2027-01-04");
    expect(nextPeriodKey("year", "2026")).toBe("2027");
    expect(prevPeriodKey("year", "2026")).toBe("2025");
  });

  it("orders cards current, next, future with goals, then past newest first", () => {
    const existing = new Set(["2026-11-30", "2026-12-21"]);
    expect(orderedPeriodKeys("week", existing, "2026-12-13")).toEqual([
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
      "2026-11-30",
    ]);
    // The next period always shows even when empty; empty past periods do not.
    expect(orderedPeriodKeys("month", new Set(), "2026-12-13")).toEqual(["2026-12", "2027-01"]);
  });
});

describe("goal completion by upward inheritance", () => {
  const w1 = mkGoal({ id: "w1", horizon: "week", periodKey: "2026-12-07", done: true, parentId: "m1" });
  const w2 = mkGoal({ id: "w2", horizon: "week", periodKey: "2026-12-07", done: false, parentId: "m1" });
  const w3 = mkGoal({ id: "w3", horizon: "week", periodKey: "2026-12-14", done: true, parentId: "m2" });
  const m1 = mkGoal({ id: "m1", horizon: "month", periodKey: "2026-12", parentId: "y1" });
  const m2 = mkGoal({ id: "m2", horizon: "month", periodKey: "2026-12" });
  const y1 = mkGoal({ id: "y1", horizon: "year", periodKey: "2026" });
  const linked: Goal[] = [w1, w2, w3, m1, m2, y1];

  it("weekly goals use only their manual tick", () => {
    expect(isGoalComplete(w1, linked)).toBe(true);
    expect(isGoalComplete(w2, linked)).toBe(false);
  });

  it("monthly goals complete only when every connected weekly is done", () => {
    // m1 has w1 (done) and w2 (not done).
    expect(isGoalComplete(m1, linked)).toBe(false);
    expect(childProgress(m1, linked)).toEqual({ done: 1, total: 2 });
    // m2 has only w3 (done).
    expect(isGoalComplete(m2, linked)).toBe(true);
    const allDone = linked.map((g) => (g.id === "w2" ? { ...g, done: true } : g));
    expect(isGoalComplete(m1, allDone)).toBe(true);
  });

  it("a monthly goal with nothing connected never completes", () => {
    expect(isGoalComplete(y1, linked)).toBe(false); // m1 not complete yet
    expect(isGoalComplete(mkGoal({ id: "mx", horizon: "month", periodKey: "2026-11" }), linked)).toBe(false);
  });

  it("yearly goals inherit transitively through monthly goals", () => {
    const allDone = linked.map((g) =>
      g.id === "w2" ? { ...g, done: true } : g
    );
    expect(isGoalComplete(y1, allDone)).toBe(true);
  });

  it("a week straddling two months or years overlaps both periods", () => {
    // Week of Mon 2026-12-28 runs to Sun 2027-01-03: in Dec 2026 and Jan 2027.
    expect(weekOverlapsMonth("2026-12-28", "2026-12")).toBe(true);
    expect(weekOverlapsMonth("2026-12-28", "2027-01")).toBe(true);
    expect(weekOverlapsMonth("2026-12-28", "2026-11")).toBe(false);
    expect(weekOverlapsYear("2026-12-28", "2026")).toBe(true);
    expect(weekOverlapsYear("2026-12-28", "2027")).toBe(true);
    expect(weekOverlapsYear("2026-12-28", "2025")).toBe(false);
    expect(monthInYear("2026-12", "2026")).toBe(true);
    expect(monthInYear("2026-12", "2027")).toBe(false);
  });

  it("connect candidates are filtered to the parent period", () => {
    const decWeek = mkGoal({ id: "wd", horizon: "week", periodKey: "2026-12-07" });
    const straddleWeek = mkGoal({ id: "ws", horizon: "week", periodKey: "2026-12-28" });
    const janWeek = mkGoal({ id: "wj", horizon: "week", periodKey: "2027-01-04" });
    const decMonth = mkGoal({ id: "md", horizon: "month", periodKey: "2026-12" });
    const janMonth = mkGoal({ id: "mj", horizon: "month", periodKey: "2027-01" });
    const pool = [decWeek, straddleWeek, janWeek, decMonth, janMonth, y1];
    // December month picker: December weeks plus the straddling week, no January week.
    expect(connectCandidates(decMonth, pool).map((g) => g.id)).toEqual(["wd", "ws"]);
    // January month picker: the straddling week reappears here too.
    expect(connectCandidates(janMonth, pool).map((g) => g.id)).toEqual(["ws", "wj"]);
    // Year picker: only that year's months and weeks (straddle counts for 2026 too).
    expect(connectCandidates(y1, pool).map((g) => g.id)).toEqual(["md", "wd", "ws"]);
  });

  it("offers only unconnected lower goals (or this parent's own) for connecting", () => {
    const candidates = connectCandidates(m1, linked).map((g) => g.id);
    // w1/w2 are m1's own; w3 belongs to m2; m1/y1 are not lower horizon.
    expect(candidates).toEqual(["w1", "w2"]);
    const forYearly = connectCandidates(y1, linked).map((g) => g.id);
    // m2 is unconnected; weeklies already parented elsewhere are excluded.
    expect(forYearly).toEqual(expect.arrayContaining(["m2"]));
    expect(forYearly).not.toContain("w3");
  });
});
