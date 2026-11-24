"use client";

import { useEffect, useRef } from "react";

/**
 * A drum wheel from the Stitch Focus reference.
 *
 * Every move lands on one of the listed values, never between them. The column
 * slides to the next row with a short CSS transition, so motion feels smooth
 * but the lens always frames a real value. Pointer drag advances a row each
 * time the finger crosses half a row; a trackpad wheel consumes its own event
 * and advances one row per gesture step, so the Focus page never scrolls.
 */

const ROW_HEIGHT = 36;
const LENS_CENTER = 80;
const clampIndex = (i: number, length: number) => Math.max(0, Math.min(length - 1, i));

interface DrumWheelProps {
  label: string;
  values: number[];
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
  compact?: boolean;
  showLabel?: boolean;
  formatValue?: (value: number) => string;
}

export function DrumWheel({ label, values, value, onChange, suffix, compact, showLabel = true, formatValue }: DrumWheelProps) {
  const pointer = useRef<{ id: number; startY: number } | null>(null);
  const dragged = useRef(false);
  const dragAccum = useRef(0);
  const wheelAccum = useRef(0);
  const viewport = useRef<HTMLDivElement | null>(null);
  const index = Math.max(0, values.indexOf(value));

  const stepBy = (steps: number) => {
    const next = clampIndex(index + steps, values.length);
    if (next !== index) onChange(values[next]);
  };

  // Native non-passive listener: React's wheel listener is passive, so
  // preventDefault there is ignored and the page scrolls instead of the wheel.
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      wheelAccum.current += event.deltaY;
      const threshold = ROW_HEIGHT / 2;
      if (Math.abs(wheelAccum.current) < threshold) return;
      const steps = Math.trunc(wheelAccum.current / threshold);
      wheelAccum.current -= steps * threshold;
      // Wheel down -> show the next value down the list. The rows above the
      // lens are the higher indices, so advancing the index moves them down;
      // invert the sign so a downward scroll moves the column upward.
      stepBy(-steps);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  });

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    pointer.current = { id: event.pointerId, startY: event.clientY };
    dragged.current = false;
    dragAccum.current = 0;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointer.current || pointer.current.id !== event.pointerId) return;
    const delta = event.clientY - pointer.current.startY;
    if (Math.abs(delta) > 4) dragged.current = true;
    dragAccum.current += delta;
    pointer.current.startY = event.clientY;
    const threshold = ROW_HEIGHT / 2;
    if (Math.abs(dragAccum.current) >= threshold) {
      const steps = Math.trunc(dragAccum.current / threshold);
      dragAccum.current -= steps * threshold;
      stepBy(steps);
    }
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.current?.id === event.pointerId) pointer.current = null;
    dragAccum.current = 0;
  };

  return (
    <div className="relative flex-1 min-w-0">
      {showLabel ? (
        <p className="text-center text-[11px] font-bold uppercase tracking-widest text-on-surface-variant mb-1">
          {label}
        </p>
      ) : null}
      <div
        ref={viewport}
        className="relative h-40 overflow-hidden touch-none overscroll-contain cursor-grab active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="absolute inset-x-1 top-1/2 -translate-y-1/2 h-12 rounded-2xl border border-primary/50 bg-surface-container/80 pointer-events-none z-20" />
        <div className="absolute left-1 top-0 bottom-0 flex flex-col justify-between py-4 opacity-30 pointer-events-none z-20" aria-hidden="true">
          {[6, 10, 6, 16, 6, 10, 6].map((width, i) => (
            <span key={i} className="h-px rounded-full bg-primary" style={{ width }} />
          ))}
        </div>
        <div className="absolute inset-0">
          {values.map((option, i) => {
            const distance = Math.abs(i - index);
            const selected = distance === 0;
            // The centre row is brightest; each step away is visibly dimmer.
            const opacity = selected ? 1 : distance === 1 ? 0.42 : 0.2;
            const fontSize = selected ? (compact ? 26 : 28) : distance === 1 ? 18 : 15;
            const scale = selected ? 1 : distance === 1 ? 0.92 : 0.82;
            return (
              <button
                key={`${option}-${i}`}
                type="button"
                role="option"
                aria-selected={selected}
                aria-label={`${label} ${option}${suffix ?? ""}`}
                onClick={() => {
                  if (dragged.current) return;
                  if (i !== index) onChange(values[i]);
                }}
                style={{
                  transform: `translateY(${LENS_CENTER - ROW_HEIGHT / 2 + (index - i) * ROW_HEIGHT}px) scale(${scale})`,
                  opacity,
                  fontSize,
                }}
                className={`absolute left-0 right-0 h-9 leading-9 text-center tabular-nums transition-all duration-200 ease-out select-none ${
                  selected ? "font-extrabold text-on-surface" : "font-semibold text-on-surface-variant"
                }`}
              >
                {formatValue ? formatValue(option) : String(option).padStart(2, "0")}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
