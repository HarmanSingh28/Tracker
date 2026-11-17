import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { ScheduleBlock } from "@/lib/db";
import { getCachedBlocks, setCachedBlocks } from "./schedule-block-cache";

const block = (over: Partial<ScheduleBlock> = {}): ScheduleBlock => ({
  id: "b1",
  userId: "u1",
  date: "2026-11-13",
  startTime: "09:00",
  endTime: "10:00",
  title: "Evening Walk",
  category: "",
  status: "pending",
  isCommitted: true,
  createdAt: "2026-11-13T09:00:00.000Z",
  ...over,
});

describe("schedule-block-cache", () => {
  let store: Record<string, string>;

  beforeEach(() => {
    store = {};
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => (k in store ? store[k] : null),
        setItem: (k: string, v: string) => {
          store[k] = v;
        },
        removeItem: (k: string) => {
          delete store[k];
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("round-trips one day's rows", () => {
    setCachedBlocks("2026-11-13", [block()]);
    expect(getCachedBlocks("2026-11-13")).toHaveLength(1);
    expect(getCachedBlocks("2026-11-13")[0].title).toBe("Evening Walk");
  });

  it("keeps each day under its own key", () => {
    setCachedBlocks("2026-11-13", [block()]);
    setCachedBlocks("2026-11-14", [block({ id: "b2", date: "2026-11-14", title: "Other" })]);
    expect(getCachedBlocks("2026-11-13").map((b) => b.title)).toEqual(["Evening Walk"]);
    expect(getCachedBlocks("2026-11-14").map((b) => b.title)).toEqual(["Other"]);
  });

  it("drops rows that belong to another day", () => {
    setCachedBlocks("2026-11-13", [
      block(),
      block({ id: "b2", date: "2026-11-12", title: "Yesterday" }),
    ]);
    expect(getCachedBlocks("2026-11-13").map((b) => b.id)).toEqual(["b1"]);
  });

  it("returns nothing for unreadable or malformed entries", () => {
    store["odyssey_blocks_cache_2026-11-13"] = "not json";
    expect(getCachedBlocks("2026-11-13")).toEqual([]);

    store["odyssey_blocks_cache_2026-11-13"] = JSON.stringify({ nope: true });
    expect(getCachedBlocks("2026-11-13")).toEqual([]);

    store["odyssey_blocks_cache_2026-11-13"] = JSON.stringify([{ id: 1 }]);
    expect(getCachedBlocks("2026-11-13")).toEqual([]);
  });

  it("is a no-op without a window (server render)", () => {
    vi.unstubAllGlobals();
    expect(getCachedBlocks("2026-11-13")).toEqual([]);
    expect(() => setCachedBlocks("2026-11-13", [block()])).not.toThrow();
  });
});
