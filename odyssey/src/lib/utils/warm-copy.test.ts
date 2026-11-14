import { describe, it, expect } from "vitest";
import {
  getCompletionToast,
  getDaysDoneLabel,
  isDaysDoneActive,
} from "./warm-copy";

describe("getCompletionToast", () => {
  it("does not claim a day is finished on an ordinary completion", () => {
    const toast = getCompletionToast("scheduled");
    expect(toast).not.toMatch(/perfect|all habits|every/i);
  });

  it("only says 'perfect day' when told the day is perfect", () => {
    expect(getCompletionToast("perfect-day")).toMatch(/perfect day/i);
  });

  it("says the rest-day habit was NOT scheduled, rather than claiming a routine was ticked", () => {
    const toast = getCompletionToast("rest-day");
    expect(toast).toMatch(/not scheduled today/i);
    expect(toast).not.toMatch(/routine complete|habit completed/i);
  });

  it("gives reverting no praise", () => {
    const toast = getCompletionToast("reverted");
    expect(toast).not.toMatch(/great|nice|awesome|well done/i);
  });

  it("never mentions XP, diamonds, or pending currency (ADR 0010)", () => {
    for (const kind of ["scheduled", "rest-day", "perfect-day", "reverted"] as const) {
      expect(getCompletionToast(kind)).not.toMatch(/xp|diamond|pending|vault/i);
    }
  });

  it("keeps the four toasts distinct", () => {
    const all = (["perfect-day", "scheduled", "rest-day", "reverted"] as const).map((k) =>
      getCompletionToast(k)
    );
    expect(new Set(all).size).toBe(4);
  });
});

describe("getDaysDoneLabel", () => {
  it("renders nothing for a real zero -- never a fabricated 1d", () => {
    // The bug this replaces: `{h.currentStreak || 1}d` printed "1d" for a habit
    // with no days done, on the habit card, next to a completion count.
    expect(getDaysDoneLabel(0)).toBe("");
    expect(getDaysDoneLabel(0)).not.toContain("1");
  });

  it("renders a positive count compactly", () => {
    expect(getDaysDoneLabel(1)).toBe("1d");
    expect(getDaysDoneLabel(3)).toBe("3d");
    expect(getDaysDoneLabel(365)).toBe("365d");
  });

  it("renders a positive count as a phrase for the profile sheet", () => {
    expect(getDaysDoneLabel(1, "long")).toBe("1 day done");
    expect(getDaysDoneLabel(12, "long")).toBe("12 days done");
  });

  it("uses the same honest zero phrase in both variants", () => {
    expect(getDaysDoneLabel(0, "long")).toBe("");
  });

  it("treats a missing or nonsense value as zero rather than inventing one", () => {
    expect(getDaysDoneLabel(Number.NaN)).toBe("");
    expect(getDaysDoneLabel(-4)).toBe("");
    expect(getDaysDoneLabel(undefined as unknown as number)).toBe("");
  });

  it("never renders a fractional day count", () => {
    expect(getDaysDoneLabel(3.7)).toBe("3d");
  });

  it("is never the same string for zero and one", () => {
    expect(getDaysDoneLabel(0)).not.toBe(getDaysDoneLabel(1));
    expect(getDaysDoneLabel(0, "long")).not.toBe(getDaysDoneLabel(1, "long"));
  });
});

describe("isDaysDoneActive", () => {
  it("is false for a zero or missing count", () => {
    expect(isDaysDoneActive(0)).toBe(false);
    expect(isDaysDoneActive(Number.NaN)).toBe(false);
    expect(isDaysDoneActive(-1)).toBe(false);
  });

  it("is true only for a real count", () => {
    expect(isDaysDoneActive(1)).toBe(true);
  });

  it("agrees with the label: every active count shows a number", () => {
    for (const days of [0, 1, 2, 30]) {
      const label = getDaysDoneLabel(days);
      if (isDaysDoneActive(days)) expect(label).toMatch(/\d+d$/);
      else expect(label).toBe("");
    }
  });
});
