"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  // The parent passes a fresh closure every render. Holding it in a ref keeps
  // this effect mounted for the whole session: with the closure in the deps,
  // each one-second repaint restarted the effect, reset the completion guard
  // and fired onComplete again every second once the clock reached zero.
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);
  // One tick state per second forces the displayed value to refresh. Time is
  // still read from Date.now(); this only re-paints the derived number.
  const [, setTick] = useState(0);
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
        onCompleteRef.current();
      }
    };
    const frame = () => { tick(); setTick((value) => value + 1); };
    // The first read is already reflected by this render; tick() only handles
    // completion. Starting setState here would cascade synchronously.
    tick();
    const id = window.setInterval(frame, 1000);
    const onVisible = () => { if (document.visibilityState === "visible") frame(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [startedAt, plannedMs, read]);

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
