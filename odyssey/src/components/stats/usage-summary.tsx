"use client";

/** INT-1: the Reclaim summary card and its real seven-day chart. */

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  formatTodayLabel,
  formatUsageDuration,
  openUsageAccessSettings,
  type UsageCategory,
} from "@/lib/utils/android-bridge";

/** Weekday initials in Monday-first order to match the chart's left-to-right layout. */
const WEEKDAYS_MON = ["M", "T", "W", "T", "F", "S", "S"];
const FALLBACK_DAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** Today's date as `YYYY-MM-DD` in local time, for future-day detection. */
function todayIso(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/** `YYYY-MM-DD` from the bridge -> local weekday initial (Mon-first), or empty for future days. */
function dayLabels(days: string[]): string[] {
  if (days.length !== 7) return FALLBACK_DAYS;
  const today = todayIso();
  return days.map((date) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!match) return "";
    // Future days render empty -- no data, no navigation target.
    if (date > today) return "";
    // getDay() is 0=Sunday; shift so Monday=0 to index WEEKDAYS_MON.
    const dow = (new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getDay() + 6) % 7;
    return WEEKDAYS_MON[dow];
  });
}

/** Category order for stacking: bottom to top. */
const STACK_ORDER: UsageCategory[] = ["Useful", "Need Friction", "Distracting"];

const CATEGORY_COLORS: Record<UsageCategory, string> = {
  "Distracting": "bg-[var(--category-distracting)]",
  "Need Friction": "bg-[var(--category-friction)]",
  "Useful": "bg-[var(--category-useful)]",
};

/** Muted/desaturated greys per category -- used for bars that are not selected. */
const CATEGORY_COLORS_MUTED: Record<UsageCategory, string> = {
  "Distracting": "bg-[var(--category-distracting-muted)]",
  "Need Friction": "bg-[var(--category-friction-muted)]",
  "Useful": "bg-[var(--category-useful-muted)]",
};

/**
 * A single stacked bar for one day. Segments are drawn bottom-to-top in
 * {@link STACK_ORDER}. Empty categories are skipped so the bar never shows
 * invisible zero-height layers.
 */
function StackedBar({
  breakdown,
  height,
  isSelected,
  onClick,
  hasData,
  index,
  isHovered,
}: {
  breakdown: Record<UsageCategory, number>;
  height: number;
  isSelected?: boolean;
  onClick?: (index: number) => void;
  hasData?: boolean;
  index?: number;
  isHovered?: boolean;
}) {
  const total = STACK_ORDER.reduce((sum, cat) => sum + (breakdown[cat] ?? 0), 0);
  const effectiveHasData = hasData ?? (total > 0);
  if (total <= 0) {
    return <span className="w-4 rounded-t-sm bg-surface-container-highest" style={{ height: 4 }} />;
  }
  /** Pre-compute segment geometry without mutation. */
  interface Segment { cat: UsageCategory; bottomPct: number; segmentH: number; }
  /** Use vibrant colors when selected/hovered, muted (gray) colors otherwise. */
  const palette = (isSelected || isHovered) ? CATEGORY_COLORS : CATEGORY_COLORS_MUTED;
  const segments = STACK_ORDER.reduce<Segment[]>((acc, cat) => {
    const value = breakdown[cat] ?? 0;
    if (value <= 0) return acc;
    const bottomPct = (acc.reduce((s, seg) => s + seg.segmentH, 0) / total) * 100;
    const segmentH = (value / total) * 100;
    acc.push({ cat, bottomPct, segmentH });
    return acc;
  }, []).map(({ cat, bottomPct, segmentH }) => (
    <div
      key={cat}
      className={`${palette[cat]} w-4 rounded-t-sm`}
      style={{
        height: `${segmentH}%`,
        position: "absolute",
        bottom: `${bottomPct}%`,
        left: 0,
        right: 0,
      }}
    />
  ));
  return (
    <button
      type="button"
      onClick={() => onClick?.(index ?? 0)}
      className={`relative w-4 rounded-t-sm overflow-hidden cursor-pointer transition-transform duration-200 ${
        isSelected || isHovered ? "scale-y-105" : "scale-y-100"
      } ${!effectiveHasData ? "opacity-30 cursor-default" : ""}`}
      style={{ height }}
      aria-label={`${formatUsageDuration(total)} total`}
      aria-pressed={isSelected}
    >
      {segments}
    </button>
  );
}

/** Hours-only label for the chart's y-axis -- never shows minutes. */
function hoursLabel(ms: number): string {
  return `${Math.round(ms / 3_600_000)}h`;
}

/** A single day label button that selects/highlights that day in the chart. */
function DayLabelButton({
  label,
  index,
  isSelected,
  isToday,
  hasData,
  onClick,
}: {
  label: string;
  index: number;
  isSelected: boolean;
  isToday: boolean;
  hasData: boolean;
  onClick: (index: number) => void;
}) {
  if (!label) {
    return <div className="flex flex-col items-center gap-1.5" />;
  }
  return (
    <button
      type="button"
      onClick={() => onClick(index)}
      aria-label={`Select day ${label}`}
      aria-pressed={isSelected}
      className={`flex flex-col items-center gap-1.5 cursor-pointer ${
        isSelected ? "text-primary font-bold" : "text-on-surface-variant"
      } ${!hasData ? "opacity-30 cursor-default" : ""}`}
    >
      <span className="text-[10px] font-mono">{label}</span>
    </button>
  );
}

interface UsageChartProps {
  breakdown: Record<UsageCategory, number[]>;
  days: string[];
  tall: boolean;
  onWeekChange?: (offset: number) => void;
  weekOffset: number;
  onDayChange?: (dayIndex: number | null) => void;
  selectedDayIndex?: number | null;
  dailyTotals: number[];
}

function UsageChart({ breakdown, days, tall, onWeekChange, weekOffset, onDayChange, selectedDayIndex, dailyTotals }: UsageChartProps) {
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  // Use provided selectedDayIndex if available, otherwise use local state
  const effectiveSelectedDay = selectedDayIndex !== undefined && selectedDayIndex !== null ? selectedDayIndex : selectedDay;

  const max = Math.max(
    0,
    ...Array.from({ length: 7 }, (_, i) =>
      STACK_ORDER.reduce((sum, cat) => sum + (breakdown[cat][i] ?? 0), 0)
    )
  );
  const height = tall ? 84 : 56;
  const dayLabelsList = dayLabels(days);
  const today = todayIso();
  const todayIndex = days.findIndex((d) => d === today);

  // Helper: find the lowest "nice" number (round number) greater than the given value.
  // Returns a round hour value like 1h, 2h, 3h, 4h, 6h, 8h, 12h, 24h, etc.
  const niceMaxLabel = (maxMs: number): string => {
    if (maxMs <= 0) return "0h";
    // Convert to hours
    const maxHours = maxMs / (1000 * 60 * 60);
    // Find a round number greater than maxHours
    const step = Math.pow(10, Math.floor(Math.log10(maxHours)));
    const normalized = maxHours / step;
    let nice = step * (normalized <= 1.5 ? 2 : normalized <= 2.5 ? 3 : normalized <= 5 ? 6 : 10);
    // Ensure it's strictly greater
    if (nice <= maxHours) nice *= 2;
    return `${Math.round(nice)}h`;
  };

  // Exactly 3 labels: max (nice), half, zero -- all in hours only.
  const labels = max > 0
    ? [niceMaxLabel(max), hoursLabel(max / 2), "0h"]
    : ["0h", "0h", "0h"];

  return (
    <div className={`relative ${tall ? "h-36" : "h-28"}`} aria-label="Usage chart for the past 7 days">
      <div className="absolute inset-0 flex flex-col justify-between pb-6">
        {labels.map((label, index) => (
          <div key={index} className="flex items-center gap-2">
            <span className="w-6 text-right text-[10px] font-mono text-on-surface-variant/70">{label}</span>
            <span className="flex-1 h-px bg-outline/20" />
          </div>
        ))}
      </div>
      {onWeekChange && (
        <>
          <button
            type="button"
            onClick={() => onWeekChange(weekOffset - 1)}
            disabled={weekOffset <= 0}
            aria-label="Previous week"
            className="absolute left-0 top-1/2 -translate-y-1/2 p-2 rounded-full bg-surface-container-low/90 text-on-surface hover:bg-surface-container-high cursor-pointer disabled:opacity-30 disabled:cursor-default transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onWeekChange(weekOffset + 1)}
            disabled={weekOffset >= 3}
            aria-label="Next week"
            className="absolute right-0 top-1/2 -translate-y-1/2 p-2 rounded-full bg-surface-container-low/90 text-on-surface hover:bg-surface-container-high cursor-pointer disabled:opacity-30 disabled:cursor-default transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between pl-8 pr-1">
        {dayLabelsList.map((day, index) => {
          const hasData = breakdown.Distracting[index] + breakdown["Need Friction"][index] + breakdown.Useful[index] > 0;
          const isToday = days[index] === today;
          const isSelected = effectiveSelectedDay === index;
          const isHovered = hoveredDay === index;

          return (
            <div key={index} className="flex flex-col items-center gap-1.5">
              <div
                className="flex flex-col items-center gap-1.5"
                onMouseEnter={() => setHoveredDay(index)}
                onMouseLeave={() => setHoveredDay(null)}
              >
                <StackedBar
                  breakdown={Object.fromEntries(
                    STACK_ORDER.map((cat) => [cat, breakdown[cat][index] ?? 0])
                  ) as Record<UsageCategory, number>}
                  height={
                    max > 0
                      ? Math.max(4, Math.round(((STACK_ORDER.reduce((s, c) => s + (breakdown[c][index] ?? 0), 0) / max) * height)))
                      : 4
                  }
                  isSelected={isSelected}
                  hasData={hasData}
                  index={index}
                  onClick={(idx) => {
                    const newSelected = selectedDay === idx ? null : idx;
                    setSelectedDay(newSelected);
                    onDayChange?.(newSelected);
                  }}
                />
                <DayLabelButton
                  label={day}
                  index={index}
                  isSelected={isSelected}
                  isToday={isToday}
                  hasData={hasData}
                  onClick={(idx) => {
                    const newSelected = selectedDay === idx ? null : idx;
                    setSelectedDay(newSelected);
                    onDayChange?.(newSelected);
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const LEGEND: { label: string; category: UsageCategory }[] = [
  { label: "Distracting", category: "Distracting" },
  { label: "Productive", category: "Useful" },
  { label: "Need Friction", category: "Need Friction" },
];

/** `null` figures stay placeholders: a refused grant is never shown as zero. */
export interface UsageViewData {
  totalMs: number | null;
  opens: number | null;
  today: string;
  days: string[];
  values: number[];
  breakdown: Record<UsageCategory, number[]>;
  weekOffset: number;
  accessNeeded: boolean;
  dailyTotals?: number[];
}

/** A button that opens Android Usage Access settings when usage data is not yet available. */
function GrantAccessButton() {
  return (
    <button
      type="button"
      onClick={() => {
        try {
          openUsageAccessSettings();
        } catch {
          window.alert("Open Android Settings → Usage Access → Odyssey");
        }
      }}
      className="mx-auto mt-2 px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer"
    >
      Grant Usage Access
    </button>
  );
}

/** Category totals for the legend, summed across the visible 7-day window. */
function categoryTotals(
  breakdown: Record<UsageCategory, number[]>
): Record<UsageCategory, number> {
  const totals: Record<UsageCategory, number> = { Distracting: 0, "Need Friction": 0, Useful: 0 };
  for (const cat of Object.keys(totals) as UsageCategory[]) {
    for (const value of breakdown[cat]) totals[cat] += value;
  }
  return totals;
}

/** A category breakdown chip: time (top), category (bottom), circle centered right. */
function CategoryChip({
  category,
  total,
}: {
  category: UsageCategory;
  total: number;
}) {
  const displayName = LEGEND.find((l) => l.category === category)?.label ?? category;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex items-center gap-1">
        <span className="text-xs font-bold tabular-nums text-on-surface">
          {formatUsageDuration(total)}
        </span>
        <span className={`w-3 h-3 rounded-full ${CATEGORY_COLORS[category]}`} />
      </div>
      <span className="text-[10px] text-on-surface-variant">
        {displayName}
      </span>
    </div>
  );
}

export function UsageSummary({
  usage,
  variant,
  onWeekChange,
  onDayChange,
  selectedDayIndex,
  dailyTotals,
}: {
  usage: UsageViewData;
  variant: "list" | "detail";
  onWeekChange?: (offset: number) => void;
  onDayChange?: (dayIndex: number | null) => void;
  selectedDayIndex?: number | null;
  dailyTotals?: number[];
}) {
  const { totalMs, today, days, breakdown, weekOffset, accessNeeded } = usage;
  // If selected day is set and dailyTotals provided, use that day's total
  const totalMsForDisplay = (selectedDayIndex !== null && selectedDayIndex !== undefined && dailyTotals && dailyTotals.length > 0 && dailyTotals[selectedDayIndex] !== undefined)
    ? (dailyTotals[selectedDayIndex] ?? totalMs)
    : totalMs;
  const total = formatUsageDuration(totalMsForDisplay);
  const localToday = todayIso();
  const activeDay = selectedDayIndex !== null && selectedDayIndex !== undefined ? days[selectedDayIndex] : undefined;
  const date = activeDay
    ? (activeDay === localToday ? `Today, ${formatTodayLabel(activeDay)}` : formatTodayLabel(activeDay))
    : weekOffset > 0 && days.length === 7
    ? `${formatTodayLabel(days[0])} – ${formatTodayLabel(days[6])}`
    : today
    ? `Today, ${formatTodayLabel(today)}`
    : "Today";
  const accessLine = accessNeeded ? (
    <>
      <p className="text-center text-[11px] text-on-surface-variant">
        Allow usage access in Android settings to see screen time.
      </p>
      <GrantAccessButton />
    </>
  ) : null;

  // Calculate category totals for the selected day or all weeks
  const categorySums = selectedDayIndex !== null && selectedDayIndex !== undefined && dailyTotals && dailyTotals.length > 0
    ? {
        Distracting: breakdown.Distracting[selectedDayIndex] ?? 0,
        "Need Friction": breakdown["Need Friction"][selectedDayIndex] ?? 0,
        Useful: breakdown.Useful[selectedDayIndex] ?? 0,
      }
    : categoryTotals(breakdown);

  if (variant === "detail") {
    return (
      <>
        <div className="text-center space-y-1">
          <p className="text-4xl font-extrabold tabular-nums text-on-surface">{total}</p>
          <p className="text-xs text-on-surface-variant">{date}</p>
          {accessLine}
        </div>
        <section className="rounded-2xl bg-surface-container-low p-4">
          <UsageChart
            breakdown={breakdown}
            days={days}
            tall
            onWeekChange={onWeekChange}
            weekOffset={weekOffset}
            onDayChange={onDayChange}
            selectedDayIndex={selectedDayIndex}
            dailyTotals={dailyTotals ?? []}
          />
        </section>
        <div className="flex items-center justify-center gap-6 pt-2">
          {LEGEND.map(({ label: _label, category }) => (
            <CategoryChip key={category} category={category} total={categorySums[category]} />
          ))}
        </div>
      </>
    );
  }

  return (
    <section className="rounded-2xl bg-surface-container-low p-4 space-y-2">
      <div className="flex items-center justify-center">
        <p className="text-3xl font-extrabold tabular-nums text-on-surface">{total}</p>
      </div>
      <p className="text-center text-xs text-on-surface-variant">{date}</p>
      {accessLine}
      <UsageChart
        breakdown={breakdown}
        days={days}
        tall={false}
        onWeekChange={onWeekChange}
        weekOffset={weekOffset}
        onDayChange={onDayChange}
        selectedDayIndex={selectedDayIndex}
        dailyTotals={dailyTotals ?? []}
      />
      <div className="flex items-center justify-center gap-6 pt-2">
        {LEGEND.map(({ label: _label, category }) => (
          <CategoryChip key={category} category={category} total={categorySums[category]} />
        ))}
      </div>
    </section>
  );
}
