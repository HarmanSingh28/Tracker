"use client";

import { useEffect, useState } from "react";
import { X, Sparkles } from "lucide-react";
import { FocusRing } from "./focus-ring";

/** Animated centre number: counts from the old daily total to the new one. */
function AnimatedTotal({ from, to }: { from: number; to: number }) {
  const [value, setValue] = useState(() =>
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? to : from
  );
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / 900);
      setValue(from + (to - from) * progress);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [from, to]);
  return <span className="text-3xl font-extrabold tabular-nums leading-none text-primary">{Math.round(value)}</span>;
}

/** Session-complete modal from the Stitch project. */
export function FocusCompleteModal({
  open,
  from,
  to,
  target,
  minutes,
  onClose,
}: {
  open: boolean;
  from: number;
  to: number;
  target: number;
  minutes: number;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-surface-container-lowest/80 p-4 animate-in fade-in duration-200">
      <div role="dialog" aria-modal="true" aria-label="Focus session complete" className="relative w-full max-w-sm rounded-[28px] bg-surface-container-lowest border border-outline/10 p-6 shadow-2xl flex flex-col items-center">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-5 right-5 w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant cursor-pointer">
          <X className="w-4 h-4" />
        </button>
        <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mb-3">
          <Sparkles className="w-7 h-7 text-primary" />
        </div>
        <h2 className="text-lg font-bold text-on-surface text-center mb-4">Focus session complete!</h2>
        <FocusRing
          compact
          progress={target > 0 ? to / target : 0}
          label=""
          caption="today total"
        />
        <div className="absolute" style={{ top: 0, left: 0 }} aria-hidden="true" />
        <div className="mt-[-146px] mb-8 flex flex-col items-center pointer-events-none">
          <div className="flex items-baseline">
            <AnimatedTotal from={from} to={to} />
            <span className="ml-0.5 text-lg font-bold text-primary">m</span>
          </div>
        </div>
        <div className="w-full rounded-2xl bg-surface-container-low p-4 text-sm text-on-surface-variant text-center">
          <span className="font-bold text-on-surface">{minutes}m</span> of focused time added to your day.
        </div>
        <button type="button" onClick={onClose} className="mt-5 w-full h-11 rounded-full bg-primary text-on-primary font-bold text-sm cursor-pointer">
          Done
        </button>
      </div>
    </div>
  );
}
