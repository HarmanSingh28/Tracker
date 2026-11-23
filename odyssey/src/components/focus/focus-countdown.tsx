"use client";

import { useCallback, useEffect, useRef } from "react";
import { formatCountdown, remainingMs } from "@/lib/utils/focus-timer";

/**
 * One wall-clock tick for the Focus page. The displayed value is recomputed
 * from Date.now() on every read, never accrued by the tick, so a hidden tab
 * returns the true remaining time. One interval, active only while running.
 */
export function useFocusCountdown({
  plannedMs,
  startedAt,
  accumulatedMs,
  onComplete,
}: {
  plannedMs: number;
  startedAt: number | null;
  accumulatedMs: number;
  onElapsed?: (elapsedMs: number) => void;
  onComplete: () => void;
}) {
  const completeRef = useRef(false);
  const read = useCallback(() => {
    if (startedAt === null) return accumulatedMs;
    return accumulatedMs + Math.max(0, Date.now() - startedAt);
  }, [startedAt, accumulatedMs]);

  useEffect(() => {
    completeRef.current = false;
    if (startedAt === null) return;
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      const elapsed = read();
      if (remainingMs(plannedMs, elapsed) === 0 && !completeRef.current) {
        completeRef.current = true;
        onComplete();
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    const onVisible = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [startedAt, plannedMs, read, onComplete]);

  const elapsed = startedAt === null ? accumulatedMs : read();
  const remaining = remainingMs(plannedMs, elapsed);
  return {
    elapsed,
    remaining,
    text: formatCountdown(remaining),
    /** Stopwatch reads elapsed time upward from zero, never a countdown. */
    elapsedText: formatCountdown(elapsed),
    progress: plannedMs > 0 ? Math.min(1, elapsed / plannedMs) : 0,
  };
}
