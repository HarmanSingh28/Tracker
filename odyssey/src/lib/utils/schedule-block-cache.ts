/**
 * Frame-0 mirror of one day's schedule blocks in localStorage.
 *
 * IndexedDB is authoritative; this only lets a screen paint the last known
 * state of a day before the async read resolves. The planner used to keep its
 * own copy of this cache while `/day-schedule` never wrote one, so the two
 * screens could disagree on frame 0 after an edit on the other screen.
 *
 * Every read is scoped to the date asked for: a cache entry that somehow holds
 * another day's rows (an old build, a partial write) yields nothing rather
 * than a wrong day on screen.
 */

import { readString, writeString } from "@/lib/utils/logger";
import type { ScheduleBlock } from "@/lib/db";

const cacheKey = (dateStr: string) => `odyssey_blocks_cache_${dateStr}`;

const storageUsable = (): boolean => {
  try {
    return typeof window !== "undefined" && !!window.localStorage;
  } catch {
    // Accessing localStorage itself throws in some privacy modes; the cache is
    // an optimisation, so "unusable" is a safe answer.
    return false;
  }
};

export function getCachedBlocks(dateStr: string): ScheduleBlock[] {
  if (!storageUsable()) return [];
  const raw = readString(cacheKey(dateStr), "");
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row): row is ScheduleBlock => {
      if (!row || typeof row !== "object") return false;
      const b = row as Partial<ScheduleBlock>;
      return (
        typeof b.id === "string" &&
        typeof b.startTime === "string" &&
        typeof b.endTime === "string" &&
        b.date === dateStr
      );
    });
  } catch {
    return [];
  }
}

export function setCachedBlocks(dateStr: string, blocks: ScheduleBlock[]): void {
  if (!storageUsable()) return;
  try {
    writeString(cacheKey(dateStr), JSON.stringify(blocks));
  } catch {
    // The cache is an optimisation; a quota or private-mode failure must never
    // break the write path that put the real data in IndexedDB.
  }
}
