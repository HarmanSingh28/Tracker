import { describe, it, expect } from "vitest";
import { shouldShowPlannerEmptyState } from "./planner-empty-state";

describe("shouldShowPlannerEmptyState", () => {
  it("shows the card when the day has no blocks", () => {
    // P0-T11: the card IS the first paint, so it is no longer gated on a
    // resolved read. The confident-false-zero guard moved into the card itself
    // (`isLoading` switches it to the waiting heading), so an unresolved read
    // shows the card without claiming the day is blank.
    expect(shouldShowPlannerEmptyState([])).toBe(true);
  });

  it("does not show it when the day has blocks", () => {
    expect(shouldShowPlannerEmptyState([{ id: "a" }, { id: "b" }])).toBe(false);
  });

  it("does not show it for a day with exactly one block", () => {
    expect(shouldShowPlannerEmptyState([{ id: "a" }])).toBe(false);
  });

  it("treats a null or undefined list as empty", () => {
    // Defensive: the store types say `ScheduleBlock[]`, but a future caller
    // passing a nullable list must not crash the planner's render.
    expect(shouldShowPlannerEmptyState(null)).toBe(true);
    expect(shouldShowPlannerEmptyState(undefined)).toBe(true);
  });
});
