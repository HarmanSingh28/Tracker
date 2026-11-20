"use client";

/**
 * E7: daily focus hours as a paged bar chart - hours on the vertical axis,
 * dates on the horizontal one. The paging constants and clamp helper are the
 * same ones the counted-habit chart uses, so both charts page identically.
 */

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BAR_VISIBLE_DAYS, BAR_WINDOW_STEP } from "./habit-count-bar-chart";
import { clampWindowStart } from "@/components/habits/heatmap-window";
import type { FocusBarPoint } from "@/lib/utils/focus-time";

interface FocusHoursBarChartProps {
  points: FocusBarPoint[];
}

export function FocusHoursBarChart({ points }: FocusHoursBarChartProps) {
  const maxStart = Math.max(0, points.length - BAR_VISIBLE_DAYS);
  const [windowStart, setWindowStart] = useState(maxStart);
  const start = Math.min(windowStart, maxStart);
  const visible = useMemo(
    () => points.slice(start, start + BAR_VISIBLE_DAYS),
    [points, start]
  );
  const maxHours = Math.max(1, ...visible.map((p) => p.hours));
  const atOldest = start === 0;
  const atNewest = start >= maxStart;

  const page = (dir: -1 | 1) => {
    setWindowStart((s) => clampWindowStart(s + dir * BAR_WINDOW_STEP, maxStart));
  };

  const arrow =
    "w-7 h-7 shrink-0 rounded-full flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[10px] font-mono text-on-surface-variant">
        <span>{`${Math.round(maxHours * 10) / 10}h`}</span>
        <span>0h</span>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => page(-1)}
          disabled={atOldest}
          aria-label="Earlier dates"
          className={`${arrow} ${atOldest ? "text-on-surface-variant/25" : "text-on-surface-variant hover:bg-surface-container-highest cursor-pointer"}`}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="relative flex-1 min-w-0 h-36 rounded-xl bg-surface-container-high/40 border border-outline/[0.06] px-2 pt-2 pb-5">
          <div className="pointer-events-none absolute inset-x-2 top-2 bottom-5 flex items-end gap-[3px]">
            {visible.map((p) => {
              const height = p.hours > 0 ? Math.max(3, (p.hours / maxHours) * 100) : 0;
              return (
                <div key={p.date} className="flex-1 min-w-0 h-full flex items-end justify-center">
                  <span
                    className="w-full rounded-t-[3px] bg-primary transition-all"
                    style={{ height: `${height}%` }}
                    title={`${p.date}: ${p.hours.toFixed(1)}h`}
                  />
                </div>
              );
            })}
          </div>
          <div className="pointer-events-none absolute inset-x-2 bottom-1 flex gap-[3px]">
            {visible.map((p, i) => (
              <span
                key={p.date}
                className={`flex-1 text-center text-[8px] font-mono leading-none ${i === visible.length - 1 ? "text-on-surface-variant" : "text-on-surface-variant/45"}`}
              >
                {i % Math.ceil(visible.length / 4) === 0 || i === visible.length - 1
                  ? p.shortLabel
                  : ""}
              </span>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => page(1)}
          disabled={atNewest}
          aria-label="Later dates"
          className={`${arrow} ${atNewest ? "text-on-surface-variant/25" : "text-on-surface-variant hover:bg-surface-container-highest cursor-pointer"}`}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
