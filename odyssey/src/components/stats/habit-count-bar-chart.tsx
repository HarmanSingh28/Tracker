"use client";

import { useMemo, useState, useCallback, type CSSProperties } from "react";
import type { Habit } from "@/lib/db";
import { getHabitColor } from "@/lib/utils/habit-colors";
import { type CompletedByDate, type ValueByDate } from "@/lib/utils/compliance";
import { countedBarSeries, type CountedBarPoint } from "@/lib/utils/habit-stats";

interface Props {
  habit: Habit;
  completedByDate: CompletedByDate;
  valueByDate: ValueByDate;
  todayStr: string;
  days?: number;
}

function detailText(habit: Habit, p: CountedBarPoint): string {
  if (!p.scheduled) return "Rest day";
  const unit = habit.unit ? ` ${habit.unit}` : "";
  if (p.value <= 0) return `No entry · target ${p.target}${unit}`;
  return `${p.complete ? "Done" : "In progress"} · target ${p.target}${unit}`;
}

export function HabitCountBarChart({
  habit,
  completedByDate,
  valueByDate,
  todayStr,
  days = 14,
}: Props) {
  const color = useMemo(() => getHabitColor(habit), [habit]);
  const points = useMemo(
    () => countedBarSeries(habit, completedByDate, valueByDate, todayStr, days),
    [habit, completedByDate, valueByDate, todayStr, days]
  );
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const maxVal = useMemo(
    () => Math.max(habit.targetValue || 1, ...points.map((p) => p.value), 1),
    [habit.targetValue, points]
  );
  const active = activeIdx != null ? points[activeIdx] : null;

  const pickFromClientX = useCallback(
    (el: HTMLDivElement, clientX: number) => {
      const rect = el.getBoundingClientRect();
      const x = Math.min(rect.width, Math.max(0, clientX - rect.left));
      const idx = Math.min(points.length - 1, Math.max(0, Math.floor((x / Math.max(1, rect.width)) * points.length)));
      setActiveIdx(idx);
    },
    [points.length]
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      pickFromClientX(e.currentTarget, e.clientX);
    },
    [pickFromClientX]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      pickFromClientX(e.currentTarget, e.clientX);
    },
    [pickFromClientX]
  );

  const clear = useCallback(() => setActiveIdx(null), []);

  const tooltipStyle: CSSProperties | undefined = activeIdx == null ? undefined : {
    left: `${((activeIdx + 0.5) / points.length) * 100}%`,
  };

  return (
    <div
      className="relative h-28 rounded-xl bg-surface-container-high/40 border border-outline/[0.06] px-2 pt-2 pb-5 select-none touch-none cursor-crosshair"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerLeave={clear}
      onPointerUp={clear}
      onPointerCancel={clear}
    >
      {/* target line */}
      {typeof habit.targetValue === "number" && habit.targetValue > 0 && (
        <div
          className="absolute left-2 right-2 border-t border-dashed border-on-surface-variant/25 pointer-events-none"
          style={{ bottom: `${20 + (habit.targetValue / maxVal) * 72}px` }}
        />
      )}
      <div className="pointer-events-none absolute inset-x-2 top-2 bottom-5 flex items-end gap-[3px]">
        {points.map((p, i) => {
          const h = p.value > 0 ? Math.max(3, (p.value / maxVal) * 100) : 0;
          const isActive = activeIdx === i;
          const fill = !p.scheduled ? "transparent" : p.complete ? color : `${color}88`;
          return (
            <div
              key={p.date}
              className="flex-1 min-w-0 h-full flex items-end justify-center rounded-t-[3px]"
              aria-hidden="true"
            >
              <span
                className="w-full rounded-t-[3px] transition-all"
                style={{
                  height: `${h}%`,
                  backgroundColor: fill,
                  boxShadow: isActive ? `0 0 0 1.5px ${color}, 0 0 8px ${color}55` : undefined,
                  opacity: p.scheduled ? 1 : 0.25,
                  minHeight: p.value > 0 ? 3 : 0,
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="pointer-events-none absolute inset-x-2 bottom-1 flex gap-[3px]">
        {points.map((p, i) => (
          <span
            key={p.date}
            className={`flex-1 text-center text-[8px] font-mono leading-none ${i === points.length - 1 ? "text-on-surface-variant" : "text-on-surface-variant/45"}`}
          >
            {i % Math.ceil(points.length / 5) === 0 || i === points.length - 1 ? p.shortLabel : ""}
          </span>
        ))}
      </div>

      {active && tooltipStyle && (
        <div
          className="pointer-events-none absolute bottom-[calc(100%-0.25rem)] z-20 -translate-x-1/2"
          style={tooltipStyle}
        >
          <div className="whitespace-nowrap rounded-lg bg-surface-container-highest/95 border border-outline/[0.12] shadow-lg px-2.5 py-1.5 text-[11px] font-mono text-on-surface">
            <div className="font-bold" style={{ color }}>
              {active.value}{habit.unit ? ` ${habit.unit}` : ""}
            </div>
            <div className="text-on-surface-variant text-[10px]">{active.shortLabel} · {detailText(habit, active)}</div>
          </div>
        </div>
      )}
    </div>
  );
}
