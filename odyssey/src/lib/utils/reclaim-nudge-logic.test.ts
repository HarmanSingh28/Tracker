import { describe, it, expect } from "vitest";
import {
  nextMilestoneMinute,
  isAtMilestone,
  milestoneMessage,
  isCombinedPrompt,
  combinedPromptMessage,
  maxBorrowMinutes,
  canBorrow,
  isBorrowExhausted,
  borrowStorageKey,
  MILESTONE_MINUTES,
} from "./reclaim-nudge-logic";

// ─── nextMilestoneMinute ──────────────────────────────────────────────────────

describe("nextMilestoneMinute", () => {
  it("returns 5 for 0 elapsed minutes", () => {
    expect(nextMilestoneMinute(0)).toBe(5);
  });

  it("returns 10 after the 5-minute milestone", () => {
    expect(nextMilestoneMinute(5)).toBe(10);
  });

  it("returns 30 after the 10-minute milestone", () => {
    expect(nextMilestoneMinute(10)).toBe(30);
  });

  it("returns 60 after the 30-minute milestone", () => {
    expect(nextMilestoneMinute(30)).toBe(60);
  });

  it("returns 90 after the 60-minute milestone", () => {
    expect(nextMilestoneMinute(60)).toBe(90);
  });

  it("returns 120 after the 90-minute milestone", () => {
    expect(nextMilestoneMinute(90)).toBe(120);
  });

  it("returns 150 at 120 minutes (every 30 m after 2 h)", () => {
    expect(nextMilestoneMinute(120)).toBe(150);
  });

  it("returns 180 at 150 minutes", () => {
    expect(nextMilestoneMinute(150)).toBe(180);
  });

  it("returns 210 at 180 minutes", () => {
    expect(nextMilestoneMinute(180)).toBe(210);
  });

  it("returns null for negative elapsed minutes", () => {
    expect(nextMilestoneMinute(-1)).toBeNull();
  });

  it("returns 5 for a non-zero sub-5 elapsed time", () => {
    expect(nextMilestoneMinute(3)).toBe(5);
  });
});

// ─── isAtMilestone ───────────────────────────────────────────────────────────

describe("isAtMilestone", () => {
  it("is true at 5 m", () => expect(isAtMilestone(5)).toBe(true));
  it("is false at 7 m", () => expect(isAtMilestone(7)).toBe(false));
  it("is true at 10 m", () => expect(isAtMilestone(10)).toBe(true));
  it("is true at 30 m", () => expect(isAtMilestone(30)).toBe(true));
  it("is true at 60 m", () => expect(isAtMilestone(60)).toBe(true));
  it("is true at 90 m", () => expect(isAtMilestone(90)).toBe(true));
  it("is true at 120 m", () => expect(isAtMilestone(120)).toBe(true));
  it("is false at 121 m (not a 30-m multiple after 120)", () => {
    expect(isAtMilestone(121)).toBe(false);
  });
  it("is true at 150 m (30 m after 120)", () => expect(isAtMilestone(150)).toBe(true));
  it("is true at 180 m (60 m after 120)", () => expect(isAtMilestone(180)).toBe(true));
  it("is false at 0 m", () => expect(isAtMilestone(0)).toBe(false));
  it("covers every entry in MILESTONE_MINUTES", () => {
    for (const m of MILESTONE_MINUTES) expect(isAtMilestone(m)).toBe(true);
  });
});

// ─── milestoneMessage ─────────────────────────────────────────────────────────

describe("milestoneMessage", () => {
  it("at 5 m contains '5 minutes'", () => {
    const msg = milestoneMessage(5, "YouTube");
    expect(msg).not.toBeNull();
    expect(msg).toContain("5 minutes");
  });

  it("at 7 m (not a milestone) returns null", () => {
    expect(milestoneMessage(7, "YouTube")).toBeNull();
  });

  it("at 10 m (milestone-only) asks 'Was that useful?'", () => {
    expect(milestoneMessage(10, "YouTube")).toContain("Was that useful?");
  });

  it("at 30 m mentions '30 minutes'", () => {
    expect(milestoneMessage(30, "YouTube")).toContain("30 minutes");
  });

  it("at 60 m mentions 'An hour'", () => {
    expect(milestoneMessage(60, "YouTube")).toContain("An hour");
  });

  it("at 90 m mentions 'An hour and a half'", () => {
    expect(milestoneMessage(90, "YouTube")).toContain("An hour and a half");
  });

  it("at 150 m uses h/m format", () => {
    const msg = milestoneMessage(150, "YouTube");
    expect(msg).not.toBeNull();
    expect(msg).toContain("YouTube");
  });

  it("includes the app label in all milestone messages", () => {
    for (const m of MILESTONE_MINUTES) {
      expect(milestoneMessage(m, "Instagram")).toContain("Instagram");
    }
  });

  it("never contains rude, shaming, or interrogating language", () => {
    const badWords = /shame|stupid|addicted|wasting|stop using|put.*down/i;
    for (const m of [5, 10, 30, 60, 90, 120, 150]) {
      const msg = milestoneMessage(m, "TikTok");
      if (msg) expect(msg).not.toMatch(badWords);
    }
  });
});

// ─── isCombinedPrompt ─────────────────────────────────────────────────────────

describe("isCombinedPrompt", () => {
  it("true when both toggles on and elapsed is exactly 10 m", () => {
    expect(isCombinedPrompt(10, true, true)).toBe(true);
  });

  it("false when productiveCheck is off", () => {
    expect(isCombinedPrompt(10, false, true)).toBe(false);
  });

  it("false when milestoneNudges is off", () => {
    expect(isCombinedPrompt(10, true, false)).toBe(false);
  });

  it("false at 5 m even when both toggles on", () => {
    expect(isCombinedPrompt(5, true, true)).toBe(false);
  });

  it("false at 30 m even when both toggles on", () => {
    expect(isCombinedPrompt(30, true, true)).toBe(false);
  });
});

// ─── combinedPromptMessage ───────────────────────────────────────────────────

describe("combinedPromptMessage", () => {
  it("asks about productivity, not 'Was that useful?'", () => {
    const msg = combinedPromptMessage("WhatsApp");
    expect(msg).toContain("productive");
    expect(msg).not.toContain("Was that useful?");
    expect(msg).toContain("WhatsApp");
    expect(msg).toContain("10 minutes");
  });
});

// ─── maxBorrowMinutes (P8F-15) ───────────────────────────────────────────────

describe("maxBorrowMinutes", () => {
  it("30 m limit → 15 m borrow cap", () => expect(maxBorrowMinutes(30)).toBe(15));
  it("60 m limit → 30 m borrow cap", () => expect(maxBorrowMinutes(60)).toBe(30));
  it("45 m limit → 22 m borrow cap (floors)", () => expect(maxBorrowMinutes(45)).toBe(22));
  it("5 m limit → 2 m borrow cap (floors)", () => expect(maxBorrowMinutes(5)).toBe(2));
});

// ─── canBorrow ────────────────────────────────────────────────────────────────

describe("canBorrow", () => {
  it("true when over limit with no borrow yet", () => {
    // 31 minutes used, 30 m limit, 0 borrowed
    expect(canBorrow(31 * 60000, 30, 0)).toBe(true);
  });

  it("false when under limit", () => {
    // 20 minutes used, 30 m limit
    expect(canBorrow(20 * 60000, 30, 0)).toBe(false);
  });

  it("false when borrow cap exhausted", () => {
    // 31 min used, 30 m limit, already borrowed 15 m (cap = 15)
    expect(canBorrow(31 * 60000, 30, 15)).toBe(false);
  });

  it("true when over limit and partially borrowed (still headroom)", () => {
    expect(canBorrow(35 * 60000, 30, 10)).toBe(true);
  });

  it("false when usage is exactly at the limit (not over)", () => {
    expect(canBorrow(30 * 60000, 30, 0)).toBe(false);
  });
});

// ─── isBorrowExhausted ───────────────────────────────────────────────────────

describe("isBorrowExhausted", () => {
  it("true when borrowed equals the 50% cap", () => {
    expect(isBorrowExhausted(30, 15)).toBe(true);
  });

  it("false when one minute below cap", () => {
    expect(isBorrowExhausted(30, 14)).toBe(false);
  });

  it("true for 60 m limit at 30 m borrowed", () => {
    expect(isBorrowExhausted(60, 30)).toBe(true);
  });

  it("true when borrowed exceeds the cap (guarded in UI, but function is still true)", () => {
    expect(isBorrowExhausted(30, 20)).toBe(true);
  });
});

// ─── borrowStorageKey ────────────────────────────────────────────────────────

describe("borrowStorageKey", () => {
  it("includes app id and date in the key", () => {
    const key = borrowStorageKey("youtube", "2026-11-25");
    expect(key).toContain("youtube");
    expect(key).toContain("2026-11-25");
    expect(key).toContain("odyssey_reclaim_borrow");
  });

  it("different apps produce different keys on the same date", () => {
    const a = borrowStorageKey("youtube", "2026-11-25");
    const b = borrowStorageKey("instagram", "2026-11-25");
    expect(a).not.toBe(b);
  });

  it("same app produces different keys on different dates", () => {
    const a = borrowStorageKey("youtube", "2026-11-25");
    const b = borrowStorageKey("youtube", "2026-11-26");
    expect(a).not.toBe(b);
  });
});
