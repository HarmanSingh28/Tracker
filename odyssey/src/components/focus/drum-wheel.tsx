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
/** Rows and ticks share this offset so one scroll moves them identically. */
const rowTop = (index: number, i: number) => LENS_CENTER - ROW_HEIGHT / 2 + (index - i) * ROW_HEIGHT;
/** Same size falloff for the number and its tick, with no layout-affecting animation. */
const wheelScale = (distance: number) => Math.max(0.5, 1 - distance * 0.16);
// The global `button` rule outranks Tailwind utilities here: without an inline
// transition the numbers move in 150ms while the ticks move in 200ms, which
// reads as the ticks lagging behind and leaving a trail at the ends.
const DIAL_TRANSITION = "transform 200ms ease-out, opacity 200ms ease-out";
const DIAL_FADE = "linear-gradient(to bottom, transparent, black 18%, black 82%, transparent)";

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
        <div className="absolute inset-x-1 top-1/2 -translate-y-1/2 h-12 rounded-2xl border border-primary/50 bg-transparent pointer-events-none z-20" />
        {/* One notch per listed value, riding the same column as the numbers:
            as a value nears the lens centre its mark grows, then shrinks away. */}
        <div className="absolute left-1 top-0 bottom-0 w-5 pointer-events-none z-20" aria-hidden="true" style={{ maskImage: DIAL_FADE, WebkitMaskImage: DIAL_FADE }}>
          {values.map((_, i) => {
            const distance = Math.abs(i - index);
            return (
              <span
                key={`notch-${i}`}
                className="absolute left-0 top-0 h-px w-[18px] rounded-full bg-primary"
                style={{
                  opacity: Math.max(0.08, 0.7 - distance * 0.22),
                  transform: `translateY(${rowTop(index, i) + ROW_HEIGHT / 2}px) scaleX(${wheelScale(distance)})`,
                  transition: DIAL_TRANSITION,
                }}
              />
            );
          })}
        </div>
        <div className="absolute inset-0" style={{ maskImage: DIAL_FADE, WebkitMaskImage: DIAL_FADE }}>
          {values.map((option, i) => {
            const distance = Math.abs(i - index);
            const selected = distance === 0;
            // Brightness falls off with every row away from the lens centre;
            // one token keeps the gradient purely about lightness.
            const opacity = Math.max(0.14, 1 - distance * 0.24);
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
                  transform: `translateY(${rowTop(index, i)}px) scale(${wheelScale(distance)})`,
                  opacity,
                  fontSize: compact ? 26 : 28,
                  transition: DIAL_TRANSITION,
                }}
                className={`absolute left-0 right-0 h-9 leading-9 text-center tabular-nums text-on-surface select-none ${
                  selected ? "font-extrabold" : "font-semibold"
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
