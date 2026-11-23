"use client";

import { useCallback, useEffect, useRef } from "react";
import { formatCountdown, remainingMs } from "@/lib/utils/focus-timer";

interface FocusCountdownProps {
  plannedMs: number;
  startedAt: number | null;
  accumulatedMs: number;
  onElapsed: (elapsedMs: number) => void;
  onComplete: () => void;
  children?: (remainingText: string, progress: number) => React.ReactNode;
}

/**
 * P8F-2. One shared wall-clock tick for the whole Focus page. Time is derived
 * from `Date.now()` at every read, never accrued by the tick, so a backgrounded
 * tab returns the true value on its next frame. One interval, owned here, runs
 * only while a session is active and pauses while the document is hidden.
 */
export function useFocusCountdown({
  plannedMs,
  startedAt,
  accumulatedMs,
  onElapsed,
  onComplete,
}: FocusCountdownProps) {
  const elapsedRef = useRef(0);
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
      elapsedRef.current = elapsed;
      onElapsed(elapsed);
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
  }, [startedAt, plannedMs, read, onElapsed, onComplete]);

  const elapsed = startedAt === null ? accumulatedMs : read();
  const remaining = remainingMs(plannedMs, elapsed);
  return {
    elapsed,
    remaining,
    text: formatCountdown(remaining),
    progress: plannedMs > 0 ? Math.min(1, elapsed / plannedMs) : 0,
  };
}

export interface FocusRingProps {
  progress: number;
  /** One label at the centre; the page supplies the animated completion value. */
  label: string;
  caption?: string;
}

/** A quiet, static progress ring. No glow, no pulsing; colour from tokens. */
export function FocusRing({ progress, label, caption }: FocusRingProps) {
  const clamped = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped);
  return (
    <div className="relative w-[200px] h-[200px] mx-auto" role="img" aria-label={`${label}${caption ? ` ${caption}` : ""}`}>
      <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle cx="100" cy="100" r={radius} fill="none" stroke="var(--outline)" strokeOpacity="0.25" strokeWidth="6" />
        <circle
          cx="100"
          cy="100"
          r={radius}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
        <span className="text-4xl font-bold tabular-nums text-on-surface">{label}</span>
        {caption ? <span className="text-[11px] font-mono text-on-surface-variant">{caption}</span> : null}
      </div>
    </div>
  );
}
