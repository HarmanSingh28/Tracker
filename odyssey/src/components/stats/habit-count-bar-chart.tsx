"use client";

/**
 * E2 , the counted-habit bar chart, paged like the heatmap.
 *
 * Two behaviours the owner asked for specifically:
 *
 * 1. Horizontal paging, not a scroll container. A visible window of 14 bars
 *    with a chevron on each side, one arrow tap = `BAR_WINDOW_STEP` bars. A nested
 *    scroller would capture vertical page swipes (the same reason the heatmap
 *    pages instead of scrolling , see `heatmap-window.ts`).
 *    The chevrons are always rendered and disabled at the ends. They used to be
 *    conditional on there being more than one window, which made a short history
 *    look like paging had not been built at all.
 * 2. The cursor stays the ordinary arrow. The container used to carry
 *    `cursor-crosshair`, which read as "click to inspect"; the value card now
 *    appears by itself as the pointer moves, so there is nothing to click and the
 *    crosshair promised an interaction that does not exist.
 *
 * The floating value card is unchanged from the approved version: it follows the
 * column under the pointer, shows that column's quantity, and disappears when the
 * pointer leaves the chart.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Habit } from "@/lib/db";
import { getHabitColor } from "@/lib/utils/habit-colors";
import { type CompletedByDate, type ValueByDate } from "@/lib/utils/compliance";
import { countedBarSeriesAll, type CountedBarPoint } from "@/lib/utils/habit-stats";
import { clampWindowStart } from "@/components/habits/heatmap-window";

/** Bars visible at once. Two weeks of columns, narrow enough for a 360px card. */
export const BAR_VISIBLE_DAYS = 14;

/** One arrow tap pages this many days. */
export const BAR_WINDOW_STEP = 7;

interface Props {
  habit: Habit;
  completedByDate: CompletedByDate;
  valueByDate: ValueByDate;
  todayStr: string;
  /** Start of the recent window already in memory (older days load in background). */
  recentStart?: string;
  /** True once this habit's full history is available. */
  isFullyLoaded?: boolean;
  /** Ask the page to load this habit's older history ahead of the queue. */
  onNeedFullHistory?: () => void;
}

function detailText(habit: Habit, p: CountedBarPoint): string {
  if (p.beforeCreation) return "Before this habit existed";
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
  recentStart,
  isFullyLoaded = true,
  onNeedFullHistory,
}: Props) {
  const color = useMemo(() => getHabitColor(habit), [habit]);
  const allPoints = useMemo(
    () => countedBarSeriesAll(habit, completedByDate, valueByDate, todayStr, BAR_VISIBLE_DAYS),
    [habit, completedByDate, valueByDate, todayStr]
  );

  const maxStart = Math.max(0, allPoints.length - BAR_VISIBLE_DAYS);
  // Opens on the newest window , the recent data is what the card is for.
  const [windowStart, setWindowStart] = useState(maxStart);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  // Clamped at render as well as on the arrows: the series length is derived from
  // the habit's creation date, so an edit that shortens its life must not leave
  // the window pointing past the end of the data.
  const start = Math.min(windowStart, maxStart);
  const points = useMemo(
    () => allPoints.slice(start, start + BAR_VISIBLE_DAYS),
    [allPoints, start]
  );

  // Rescales to the visible window only: a single spike last year must not
  // flatten every bar on screen for the two weeks the user is looking at.
  const maxVal = useMemo(
    () => Math.max(habit.targetValue || 1, ...points.map((p) => (p.beforeCreation ? 0 : p.value)), 1),
    [habit.targetValue, points]
  );

  const active = activeIdx != null ? points[activeIdx] : null;
  const atOldest = start === 0;
  const atNewest = start >= maxStart;

  // When the visible window reaches days not yet loaded, ask for this habit's
  // full history and show a loading state instead of empty-looking bars.
  const windowEarliest = points[0]?.date ?? todayStr;
  const showingUnloaded = !isFullyLoaded && Boolean(recentStart) && windowEarliest < (recentStart as string);
  useEffect(() => {
    if (showingUnloaded) onNeedFullHistory?.();
  }, [showingUnloaded, onNeedFullHistory]);

  const page = useCallback(
    (dir: -1 | 1) => {
      setActiveIdx(null);
      setWindowStart((s) => clampWindowStart(s + dir * BAR_WINDOW_STEP, maxStart));
    },
    [maxStart]
  );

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

  const clear = useCallback(() => setActiveIdx(null), []);

  const chartRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [tipLeft, setTipLeft] = useState<number | null>(null);

  // Centering on the column puts the card half its width past the chart edge at
  // the first and last bars, which clipped it off-screen on a 390px phone. Measure
  // both widths and clamp, rather than translate a percentage and hope.
  useLayoutEffect(() => {
    const chart = chartRef.current;
    const tip = tipRef.current;
    if (activeIdx == null || !chart || !tip) {
      setTipLeft(null);
      return;
    }
    const chartWidth = chart.clientWidth;
    const tipWidth = tip.offsetWidth;
    const center = ((activeIdx + 0.5) / points.length) * chartWidth;
    setTipLeft(Math.max(0, Math.min(chartWidth - tipWidth, center - tipWidth / 2)));
  }, [activeIdx, points.length]);

  const arrowBase =
    "w-6 h-6 shrink-0 rounded-full flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1 min-w-0">
      <button
        type="button"
        onClick={() => page(-1)}
        disabled={atOldest}
        aria-label="Earlier days"
        className={`${arrowBase} ${atOldest ? "text-on-surface-variant/25" : "text-on-surface-variant hover:bg-surface-container-highest cursor-pointer"}`}
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <div
        ref={chartRef}
        className="relative flex-1 min-w-0 h-28 rounded-xl bg-surface-container-high/40 border border-outline/[0.06] px-2 pt-2 pb-5 select-none touch-none"
        onPointerDown={onPointerDown}
        onPointerMove={(e) => pickFromClientX(e.currentTarget, e.clientX)}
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
            if (p.beforeCreation) {
              // A day before the habit existed: drawn as an empty slot so the
              // two-week grid stays regular without implying a missed day.
              return (
                <div key={p.date} className="flex-1 min-w-0 h-full flex items-end justify-center" aria-hidden="true">
                  <span className="w-full rounded-t-[3px]" style={{ height: "2px", backgroundColor: "transparent" }} />
                </div>
              );
            }
            const h = p.value > 0 ? Math.max(3, (p.value / maxVal) * 100) : 0;
            const isActive = activeIdx === i;
            const fill = !p.scheduled ? "transparent" : p.complete ? color : `${color}88`;
            return (
              <div key={p.date} className="flex-1 min-w-0 h-full flex items-end justify-center rounded-t-[3px]" aria-hidden="true">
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
              {i % Math.ceil(points.length / 4) === 0 || i === points.length - 1 ? p.shortLabel : ""}
            </span>
          ))}
        </div>

        {active && (
          <div
            ref={tipRef}
            className="pointer-events-none absolute top-1 z-20"
            style={{ left: tipLeft ?? 0, opacity: tipLeft == null ? 0 : 1 }}
          >
            <div className="whitespace-nowrap rounded-lg bg-surface-container-highest border border-outline/[0.12] shadow-lg px-2.5 py-1.5 text-[11px] font-mono text-on-surface">
              {active.beforeCreation ? (
                <div className="text-on-surface-variant">Before this habit existed</div>
              ) : (
                <>
                  <div className="font-bold" style={{ color }}>
                    {active.value}{habit.unit ? ` ${habit.unit}` : ""}
                  </div>
                  <div className="text-on-surface-variant text-[10px]">{active.shortLabel} · {detailText(habit, active)}</div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => page(1)}
        disabled={atNewest}
        aria-label="Later days"
        className={`${arrowBase} ${atNewest ? "text-on-surface-variant/25" : "text-on-surface-variant hover:bg-surface-container-highest cursor-pointer"}`}
      >
        <ChevronRight className="w-4 h-4" />
      </button>
      </div>
      {showingUnloaded && (
        <p className="text-[11px] font-mono text-on-surface-variant/80" role="status">
          Loading older history…
        </p>
      )}
    </div>
  );
}
