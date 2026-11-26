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
  isVibrant,
}: {
  breakdown: Record<UsageCategory, number>;
  height: number;
  isSelected?: boolean;
  onClick?: (index: number) => void;
  hasData?: boolean;
  index?: number;
  isVibrant?: boolean;
}) {
  const total = STACK_ORDER.reduce((sum, cat) => sum + (breakdown[cat] ?? 0), 0);
  const effectiveHasData = hasData ?? (total > 0);
  if (total <= 0) {
    return <span className="w-4 rounded-t-sm bg-surface-container-highest" style={{ height: 4 }} />;
  }
  /** Pre-compute segment geometry without mutation. */
  interface Segment { cat: UsageCategory; bottomPct: number; segmentH: number; }
  /** Choose vibrant or muted palette based on selection state. */
  const palette = isVibrant ? CATEGORY_COLORS : CATEGORY_COLORS_MUTED;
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
      className={`relative w-4 rounded-t-sm overflow-hidden cursor-pointer ${
        isSelected ? "ring-1 ring-primary" : ""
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
      {isToday && !isSelected && (
        <span className="w-1 h-1 rounded-full bg-primary" />
      )}
    </button>
  );
}

interface UsageChartProps {
  breakdown: Record<UsageCategory, number[]>;
  days: string[];
  tall: boolean;
  onWeekChange?: (offset: number) => void;
  weekOffset: number;
}

function UsageChart({ breakdown, days, tall, onWeekChange, weekOffset }: UsageChartProps) {
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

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

  // Exactly 3 labels: max, half, zero -- all in hours only.
  const labels = max > 0
    ? [hoursLabel(max), hoursLabel(max / 2), "0h"]
    : ["0h", "0h", "0h"];

  return (
    <div className={`relative ${tall ? "h-36" : "h-28"}`} aria-label="Usage chart for the past 7 days">
      {onWeekChange && (
        <>
          <button
            type="button"
            onClick={() => onWeekChange(weekOffset - 1)}
            disabled={weekOffset <= 0}
            aria-label="Previous week"
            className="absolute left-2 top-2 p-1.5 rounded-full bg-surface-container-low/90 text-on-surface hover:bg-surface-container-high cursor-pointer disabled:opacity-30 disabled:cursor-default transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onWeekChange(weekOffset + 1)}
            disabled={weekOffset >= 3}
            aria-label="Next week"
            className="absolute right-2 top-2 p-1.5 rounded-full bg-surface-container-low/90 text-on-surface hover:bg-surface-container-high cursor-pointer disabled:opacity-30 disabled:cursor-default transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </>
      )}
      <div className="absolute inset-0 flex flex-col justify-between pb-6">
        {labels.map((label, index) => (
          <div key={index} className="flex items-center gap-2">
            <span className="w-6 text-right text-[10px] font-mono text-on-surface-variant/70">{label}</span>
            <span className="flex-1 h-px bg-outline/20" />
          </div>
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between pl-8 pr-1">
        {dayLabelsList.map((day, index) => {
          const hasData = breakdown.Distracting[index] + breakdown["Need Friction"][index] + breakdown.Useful[index] > 0;
          const isToday = days[index] === today;
          const isSelected = selectedDay === index;
          const isHovered = hoveredDay === index;

          return (
            <div key={index} className="flex flex-col items-center gap-1.5">
              <StackedBar
                breakdown={Object.fromEntries(
                  STACK_ORDER.map((cat) => [cat, breakdown[cat][index] ?? 0])
                ) as Record<UsageCategory, number>}
                height={
                  max > 0
                    ? Math.max(4, Math.round(((STACK_ORDER.reduce((s, c) => s + (breakdown[c][index] ?? 0), 0) / max) * height)))
                    : 4
                }
                isSelected={isSelected || isHovered}
                isVibrant={isSelected || isHovered}
                hasData={hasData}
                index={index}
                onClick={(idx) => setSelectedDay(selectedDay === idx ? null : idx)}
              />
              <DayLabelButton
                label={day}
                index={index}
                isSelected={isSelected}
                isToday={isToday}
                hasData={hasData}
                onClick={(idx) => setSelectedDay(selectedDay === idx ? null : idx)}
              />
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
  { label: "Others", category: "Need Friction" },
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
      className="mx-auto mt-2 px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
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

/** A category breakdown chip: color circle, bold time, category label. */
function CategoryChip({
  category,
  total,
}: {
  category: UsageCategory;
  total: number;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <span className={`w-3 h-3 rounded-full ${CATEGORY_COLORS[category]}`} />
      <span className="text-xs font-bold tabular-nums text-on-surface">
        {formatUsageDuration(total)}
      </span>
      <span className="text-[10px] text-on-surface-variant">
        {LEGEND.find((l) => l.category === category)?.label ?? category}
      </span>
    </div>
  );
}

export function UsageSummary({
  usage,
  variant,
  onWeekChange,
}: {
  usage: UsageViewData;
  variant: "list" | "detail";
  onWeekChange?: (offset: number) => void;
}) {
  const { totalMs, today, days, breakdown, weekOffset, accessNeeded } = usage;
  const total = formatUsageDuration(totalMs);
  const date = today ? `Today, ${formatTodayLabel(today)}` : "Today";
  const accessLine = accessNeeded ? (
    <>
      <p className="text-center text-[11px] text-on-surface-variant">
        Allow usage access in Android settings to see screen time.
      </p>
      <GrantAccessButton />
    </>
  ) : null;

  const categorySums = categoryTotals(breakdown);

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
      />
      <div className="flex items-center justify-center gap-6 pt-2">
        {LEGEND.map(({ label: _label, category }) => (
          <CategoryChip key={category} category={category} total={categorySums[category]} />
        ))}
      </div>
    </section>
  );
}
