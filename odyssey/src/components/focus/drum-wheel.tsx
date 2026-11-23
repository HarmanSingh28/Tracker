"use client";

import { useRef, useState } from "react";

/**
 * A sliding drum wheel from the Stitch Focus reference.
 *
 * The whole column moves with the pointer, in continuous pixels; on release the
 * nearest value is selected. Row height is fixed so the math is exact. The
 * lens frame stays still. Tap a row (without dragging) still selects it, and
 * every row remains a real option for keyboard and screen-reader users.
 */

const ROW_HEIGHT = 36;
const LENS_CENTER = 80;

interface DrumWheelProps {
  label: string;
  values: number[];
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
  compact?: boolean;
  showLabel?: boolean;
}

export function DrumWheel({ label, values, value, onChange, suffix, compact, showLabel = true }: DrumWheelProps) {
  const [dragDelta, setDragDelta] = useState(0);
  const pointer = useRef<{ id: number; startY: number } | null>(null);
  const moved = useRef(false);
  const index = Math.max(0, values.indexOf(value));
  const visualIndex = index - dragDelta / ROW_HEIGHT;

  const clamp = (i: number) => Math.max(0, Math.min(values.length - 1, i));

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    pointer.current = { id: event.pointerId, startY: event.clientY };
    moved.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointer.current || pointer.current.id !== event.pointerId) return;
    const delta = event.clientY - pointer.current.startY;
    if (Math.abs(delta) > 4) moved.current = true;
    // Resist dragging past the ends so the first and last values stay in the lens.
    const min = -(values.length - 1 - index) * ROW_HEIGHT;
    const max = index * ROW_HEIGHT;
    setDragDelta(Math.max(min, Math.min(max, delta)));
  };

  const settle = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointer.current || pointer.current.id !== event.pointerId) return;
    const steps = Math.round(dragDelta / ROW_HEIGHT);
    const next = clamp(index + steps);
    pointer.current = null;
    setDragDelta(0);
    if (next !== index) onChange(values[next]);
  };

  return (
    <div className="relative flex-1 min-w-0">
      {showLabel ? (
        <p className="text-center text-[11px] font-bold uppercase tracking-widest text-on-surface-variant mb-1">
          {label}
        </p>
      ) : null}
      <div
        className="relative h-40 overflow-hidden touch-none cursor-grab active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={settle}
        onPointerCancel={settle}
      >
        <div className="absolute inset-x-1 top-1/2 -translate-y-1/2 h-12 rounded-2xl border border-primary/50 bg-surface-container/80 pointer-events-none z-20" />
        <div className="absolute left-1 top-0 bottom-0 flex flex-col justify-between py-4 opacity-30 pointer-events-none z-20" aria-hidden="true">
          {[6, 10, 6, 16, 6, 10, 6].map((width, i) => (
            <span key={i} className="h-px rounded-full bg-primary" style={{ width }} />
          ))}
        </div>
        <div className="absolute inset-0">
          {values.map((option, i) => {
            const distance = Math.abs(i - visualIndex);
            const selected = distance < 0.5;
            const opacity = selected ? 1 : distance < 1.5 ? 0.7 : 0.4;
            const fontSize = selected ? (compact ? 26 : 28) : distance < 1.5 ? 18 : 15;
            return (
              <button
                key={`${option}-${i}`}
                type="button"
                role="option"
                aria-selected={selected}
                aria-label={`${label} ${option}${suffix ?? ""}`}
                onClick={() => { if (!moved.current) onChange(option); }}
                style={{
                  transform: `translateY(${LENS_CENTER - ROW_HEIGHT / 2 + (index - i) * ROW_HEIGHT + dragDelta}px)`,
                  opacity,
                  fontSize,
                }}
                className={`absolute left-0 right-0 h-9 leading-9 text-center tabular-nums transition-[opacity,font-size,transform] duration-75 select-none ${
                  selected ? "font-extrabold text-on-surface" : "font-semibold text-on-surface-variant"
                }`}
              >
                {String(option).padStart(2, "0")}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
