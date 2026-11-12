"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Habit } from "@/lib/db";
import { getHabitColor, getLocalTodayStr } from "@/lib/utils/habit-colors";
import { completionRatio, isHabitComplete } from "@/lib/utils/habit-completion";
import { HeatmapGrid, type HeatmapDay } from "@/components/habits/habit-heatmap-grid";
import {
  HEATMAP_VISIBLE_WEEKS,
  HEATMAP_WINDOW_STEP,
  clampWindowStart,
  maxWindowStart,
  sliceHeatmapWindow,
} from "@/components/habits/heatmap-window";
import type { CompletedByDate, ValueByDate } from "@/lib/utils/compliance";

/**
 * PERF-8b round 2 (with `habit-github-heatmap.tsx`): `toLocaleDateString` is an
 * Intl.Format call per invocation; the data loop ran it twice per day. Labels
 * depend only on the month/weekday index, so two constant arrays resolve them
 * exactly and cost an index lookup. Same source of truth as the challenge
 * heatmap's formatter.
 */
const MONTH_SHORTS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;
/** Index 0 = Sunday, matching `Date.getDay()`. */
const WEEKDAY_SHORTS = [
  "Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat",
] as const;

interface Props {
  habit: Habit;
  completedByDate: CompletedByDate;
  valueByDate: ValueByDate;
  weeksCount?: number;
  todayStr?: string;
  /** Start of the recent window already in memory (older days load in background). */
  recentStart?: string;
  /** True once this habit's full history is available. */
  isFullyLoaded?: boolean;
  /** Ask the page to load this habit's older history ahead of the queue. */
  onNeedFullHistory?: () => void;
}

export function HabitGraphHeatmap({
  habit,
  completedByDate,
  valueByDate,
  weeksCount = 52,
  todayStr: propTodayStr,
  recentStart,
  isFullyLoaded = true,
  onNeedFullHistory,
}: Props) {
  const today = propTodayStr || getLocalTodayStr();
  const habitColor = useMemo(() => getHabitColor(habit), [habit]);
  const [selected, setSelected] = useState<string | null>(null);

  const effectiveScheduledDays = useMemo<number[]>(() => {
    if (habit.targetDays && habit.targetDays.length > 0) return habit.targetDays;
    if (habit.targetDaysPerWeek === 5) return [1, 2, 3, 4, 5];
    if (habit.targetDaysPerWeek === 3) return [1, 3, 5];
    if (habit.targetDaysPerWeek && habit.targetDaysPerWeek < 7) {
      return Array.from({ length: habit.targetDaysPerWeek }, (_, i) => i + 1);
    }
    return [1, 2, 3, 4, 5, 6, 7];
  }, [habit.targetDays, habit.targetDaysPerWeek]);

  const { columns, headerByCol } = useMemo(() => {
    const [ty, tm, td] = today.split("-").map(Number);
    const todayDate = new Date(ty, tm - 1, td);
    const currentJsDay = todayDate.getDay();
    const currentDayOfWeek = currentJsDay === 0 ? 7 : currentJsDay;
    const daysUntilSunday = 7 - currentDayOfWeek;
    const endSunday = new Date(ty, tm - 1, td + daysUntilSunday);
    const startMonday = new Date(endSunday.getFullYear(), endSunday.getMonth(), endSunday.getDate() - (weeksCount * 7 - 1));
    const subject = { type: habit.type, targetValue: habit.targetValue };
    const cols: HeatmapDay[][] = [];
    const headerByCol: Record<number, string> = {};
    let lastMonthIndex = -1;
    let lastHeaderCol = -4;

    for (let c = 0; c < weeksCount; c++) {
      const colDays: HeatmapDay[] = [];
      let colHasMonthStart = false;
      let colNewMonthName = "";
      for (let r = 0; r < 7; r++) {
        const dayOffset = c * 7 + r;
        const d = new Date(startMonday.getFullYear(), startMonday.getMonth(), startMonday.getDate() + dayOffset);
        const year = d.getFullYear();
        const monthIndex = d.getMonth();
        const dateStr = `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const isToday = dateStr === today;
        const isFuture = dateStr > today;
        const isCompleted = Boolean(completedByDate[dateStr]);
        const dayOfWeek = r + 1;
        const isScheduled = effectiveScheduledDays.includes(dayOfWeek);
        const partialRatio = habit.type === "counted" && !isCompleted && isScheduled && !isFuture
          ? completionRatio(subject, { value: valueByDate[dateStr] })
          : 0;
        if (monthIndex !== lastMonthIndex && d.getDate() <= 7) {
          colHasMonthStart = true;
          colNewMonthName = MONTH_SHORTS[monthIndex];
          lastMonthIndex = monthIndex;
        }
        colDays.push({
          dateStr, dayNumber: d.getDate(), monthShort: colNewMonthName || MONTH_SHORTS[monthIndex],
          monthIndex, year, weekday: WEEKDAY_SHORTS[d.getDay()], dayOfWeek, rowIndex: r, colIndex: c,
          isScheduled, isToday, isOpened: selected === dateStr, isFuture, isCompleted, partialRatio,
        });
      }
      if (colHasMonthStart && c - lastHeaderCol >= 3) {
        headerByCol[c] = colNewMonthName;
        lastHeaderCol = c;
      }
      cols.push(colDays);
    }
    return { columns: cols, headerByCol };
  }, [completedByDate, valueByDate, today, weeksCount, effectiveScheduledDays, habit.type, habit.targetValue, selected]);

  const windowMaxStart = maxWindowStart(weeksCount, HEATMAP_VISIBLE_WEEKS);
  const [windowStart, setWindowStart] = useState(() => maxWindowStart(weeksCount, HEATMAP_VISIBLE_WEEKS));
  const { columns: windowedColumns, headerByCol: windowedHeaderByCol } = useMemo(
    () => sliceHeatmapWindow(columns, headerByCol, windowStart, HEATMAP_VISIBLE_WEEKS),
    [columns, headerByCol, windowStart]
  );

  // When the visible window reaches dates we haven't loaded yet, ask for this
  // habit's full history and show a small loading state until it arrives.
  const windowEarliest = windowedColumns[0]?.[0]?.dateStr ?? today;
  const showingUnloaded = !isFullyLoaded && Boolean(recentStart) && windowEarliest < (recentStart as string);
  useEffect(() => {
    if (showingUnloaded) onNeedFullHistory?.();
  }, [showingUnloaded, onNeedFullHistory]);

  const pageWindow = useCallback((dir: -1 | 1) => setWindowStart((s) => clampWindowStart(s + dir * HEATMAP_WINDOW_STEP, windowMaxStart)), [windowMaxStart]);
  const atOldest = windowStart === 0;
  const atNewest = windowStart === windowMaxStart;
  const pager = windowMaxStart > 0;
  const headerLeft = pager ? (
    <button type="button" onClick={() => pageWindow(-1)} disabled={atOldest} aria-label="Earlier weeks" className={`w-6 h-6 rounded-full flex items-center justify-center ${atOldest ? "text-on-surface-variant/25" : "text-on-surface-variant hover:bg-surface-container-highest cursor-pointer"}`}><ChevronLeft className="w-4 h-4" /></button>
  ) : null;
  const headerRight = pager ? (
    <button type="button" onClick={() => pageWindow(1)} disabled={atNewest} aria-label="Later weeks" className={`w-6 h-6 rounded-full flex items-center justify-center ${atNewest ? "text-on-surface-variant/25" : "text-on-surface-variant hover:bg-surface-container-highest cursor-pointer"}`}><ChevronRight className="w-4 h-4" /></button>
  ) : null;

  const onClick = useCallback((e: React.MouseEvent) => {
    const cell = (e.target as HTMLElement).closest("[data-date]") as HTMLElement | null;
    if (!cell) return;
    const dateStr = cell.dataset.date as string;
    setSelected((s) => (s === dateStr ? null : dateStr));
  }, []);

  const detail = useMemo(() => {
    if (!selected) return null;
    const [y, m, d] = selected.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    const jsDay = dt.getDay();
    const dayOfWeek = jsDay === 0 ? 7 : jsDay;
    const scheduled = effectiveScheduledDays.includes(dayOfWeek);
    const completed = isHabitComplete(habit, { completed: completedByDate[selected], value: valueByDate[selected] });
    const value = typeof valueByDate[selected] === "number" ? valueByDate[selected] : null;
    return { selected, label: dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }), scheduled, completed, value };
  }, [selected, effectiveScheduledDays, habit, completedByDate, valueByDate]);

  return (
    <div className="space-y-2">
      <div style={{ touchAction: "pan-y" }} onClick={onClick} className="min-w-0">
        <HeatmapGrid columns={windowedColumns} monthHeaderByCol={windowedHeaderByCol} habitColor={habitColor} headerLeftSlot={headerLeft} headerRightSlot={headerRight} />
      </div>
      {showingUnloaded && (
        <p className="text-[11px] font-mono text-on-surface-variant/80" role="status">
          Loading older history…
        </p>
      )}
      {detail && (
        <div className="rounded-xl bg-surface-container-high/70 border border-outline/[0.08] px-3 py-2 text-[11px] font-mono text-on-surface-variant">
          <span className="font-bold text-on-surface">{detail.label}</span>
          {" · "}
          {!detail.scheduled ? "Rest day" : detail.completed ? "Done" : detail.value != null && detail.value > 0 ? `In progress${habit.targetValue ? ` (${detail.value}/${habit.targetValue}${habit.unit ? ` ${habit.unit}` : ""})` : ""}` : "Not done"}
          {detail.completed && habit.type === "avoid" ? " · clean day" : ""}
          <span className="block mt-0.5 text-on-surface-variant/70">Tap the same day to close</span>
        </div>
      )}
    </div>
  );
}
