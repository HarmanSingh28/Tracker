"use client";

/** P8F-3: daily focus bars with left-side values, a target line and tap cards. */

import { useRef, useState } from "react";
import type { FocusBarPoint } from "@/lib/utils/focus-time";
import { focusChartAxis, formatFocusHours } from "@/lib/utils/focus-time";

const PAD_X = 8;

export function FocusProgressChart({
  points,
  targetHours,
}: {
  points: FocusBarPoint[];
  targetHours: number;
}) {
  const plotRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const maxBarHours = Math.max(0, ...points.map((point) => point.hours));
  const axis = focusChartAxis(targetHours, maxBarHours);
  const total = points.reduce((sum, point) => sum + point.hours, 0);
  const step = Math.max(1, Math.ceil(points.length / 4));

  const pickFromPointer = (clientX: number) => {
    const rect = plotRef.current?.getBoundingClientRect();
    if (!rect || points.length === 0) return;
    const width = Math.max(1, rect.width - PAD_X * 2);
    const index = Math.floor(((clientX - rect.left - PAD_X) / width) * points.length);
    setActive(Math.max(0, Math.min(points.length - 1, index)));
  };

  const bar = points[active ?? -1];

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="flex w-10 flex-col justify-between py-2 text-left text-[9px] font-mono text-on-surface-variant">
          {axis.ticks.map((tick) => (
            <span key={tick}>{tick}h</span>
          ))}
        </div>

        <div
          ref={plotRef}
          onPointerDown={(event) => pickFromPointer(event.clientX)}
          onPointerMove={(event) => { if (event.buttons > 0) pickFromPointer(event.clientX); }}
          className="relative h-40 flex-1 min-w-0 cursor-crosshair rounded-xl bg-surface-container-high/40 border border-outline/[0.06] px-2 pt-2 pb-5 touch-pan-y"
        >
          {targetHours > 0 && (
            <div
              className="absolute inset-x-2 border-t-2 border-dashed border-primary/80 pointer-events-none"
              style={{ top: `${100 - axis.linePercent}%` }}
            >
              <span className="absolute left-0 -top-4 rounded border border-primary/40 bg-surface-container-lowest px-1 text-[9px] font-mono font-bold text-primary">
                target {formatFocusHours(targetHours)}
              </span>
            </div>
          )}

          <div className="absolute inset-x-2 top-2 bottom-5 flex items-end gap-[3px]">
            {points.map((point, index) => (
              <button
                key={point.date}
                type="button"
                aria-label={`${point.date}: ${formatFocusHours(point.hours)}`}
                onPointerEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                onClick={() => setActive(index)}
                className="flex-1 min-w-0 h-full flex items-end justify-center focus-visible:outline-2 focus-visible:outline-primary rounded-t-[3px]"
              >
                <span
                  className={`w-full rounded-t-[3px] transition-all ${index === active ? "bg-secondary" : "bg-primary"}`}
                  style={{ height: point.hours > 0 ? `${Math.max(3, (point.hours / axis.max) * 100)}%` : "0%" }}
                />
              </button>
            ))}
            {bar && active !== null && (
              <div
                className="absolute -top-5 z-20 -translate-x-1/2 whitespace-nowrap rounded-lg bg-surface-container-highest border border-outline/20 px-2 py-1 text-[10px] font-mono text-on-surface shadow-lg pointer-events-none"
                style={{ left: `${((active + 0.5) / points.length) * 100}%` }}
              >
                {bar.date.slice(5)} · {formatFocusHours(bar.hours)}
              </div>
            )}
          </div>

          <div className="pointer-events-none absolute inset-x-2 bottom-1 flex gap-[3px]">
            {points.map((point, index) => (
              <span key={point.date} className="flex-1 text-center text-[8px] font-mono leading-none text-on-surface-variant/50">
                {index % step === 0 || index === points.length - 1 ? point.shortLabel : ""}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-[10px] font-mono text-on-surface-variant">
        <span className="w-4 border-t-2 border-dashed border-primary" />
        target {formatFocusHours(targetHours)} · achieved {formatFocusHours(total)}
      </div>
    </div>
  );
}
