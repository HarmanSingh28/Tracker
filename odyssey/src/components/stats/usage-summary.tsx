"use client";

/** INT-1: the Reclaim summary card and its real seven-day chart. */

import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatTodayLabel, formatUsageDuration, openUsageAccessSettings } from "@/lib/utils/android-bridge";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const FALLBACK_DAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** `YYYY-MM-DD` from the bridge -> local weekday initial, not a device-time read. */
function dayLabels(days: string[]): string[] {
  if (days.length !== 7) return FALLBACK_DAYS;
  return days.map((date) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!match) return "?";
    return WEEKDAYS[new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getDay()];
  });
}

function UsageChart({ values, days, tall }: { values: number[]; days: string[]; tall: boolean }) {
  const max = Math.max(0, ...values);
  const height = tall ? 84 : 56;
  const labels = max > 0
    ? [formatUsageDuration(max), formatUsageDuration(max / 2), "0"]
    : ["--", "--", "0"];
  return (
    <div className={`relative ${tall ? "h-36" : "h-28"}`} aria-hidden="true">
      <div className="absolute inset-0 flex flex-col justify-between pb-6">
        {labels.map((label, index) => (
          <div key={index} className="flex items-center gap-2">
            <span className="w-6 text-right text-[10px] font-mono text-on-surface-variant/70">{label}</span>
            <span className="flex-1 h-px bg-outline/20" />
          </div>
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between pl-8 pr-1">
        {dayLabels(days).map((day, index) => (
          <div key={index} className="flex flex-col items-center gap-1.5">
            <span
              className={`w-2.5 rounded-full ${max > 0 ? "bg-secondary" : "bg-surface-container-highest"}`}
              style={{ height: `${max > 0 ? Math.max(4, Math.round(((values[index] ?? 0) / max) * height)) : 4}px` }}
            />
            <span className="text-[10px] font-mono text-on-surface-variant">{day}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const LEGEND = [
  ["Distracting", "bg-[var(--category-distracting)]"],
  ["Productive", "bg-[var(--category-useful)]"],
  ["Others", "bg-[var(--category-friction)]"],
];

/** `null` figures stay placeholders: a refused grant is never shown as zero. */
export interface UsageViewData {
  totalMs: number | null;
  opens: number | null;
  today: string;
  days: string[];
  values: number[];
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

export function UsageSummary({ usage, variant }: { usage: UsageViewData; variant: "list" | "detail" }) {
  const { totalMs, opens, today, days, values, accessNeeded } = usage;
  const total = formatUsageDuration(totalMs);
  const date = today ? `Today, ${formatTodayLabel(today)}` : "Today";
  const opensLine = (
    <p className="text-center text-[11px] text-on-surface-variant">
      App opens today: {opens === null ? "--" : opens}
    </p>
  );
  const accessLine = accessNeeded ? (
    <>
      <p className="text-center text-[11px] text-on-surface-variant">
        Allow usage access in Android settings to see screen time.
      </p>
      <GrantAccessButton />
    </>
  ) : null;

  if (variant === "detail") {
    return (
      <>
        <div className="text-center space-y-1">
          <p className="text-4xl font-extrabold tabular-nums text-on-surface">{total}</p>
          <div className="flex items-center justify-center gap-4 text-xs text-on-surface-variant">
            <ChevronLeft className="w-4 h-4" /><span>{date}</span><ChevronRight className="w-4 h-4" />
          </div>
          {accessLine}
          {opensLine}
        </div>
        <section className="rounded-2xl bg-surface-container-low p-4">
          <UsageChart values={values} days={days} tall />
        </section>
      </>
    );
  }

  return (
    <section className="rounded-2xl bg-surface-container-low p-4 space-y-2">
      <div className="flex items-center justify-between">
        <ChevronLeft className="w-4 h-4 text-on-surface-variant" />
        <p className="text-3xl font-extrabold tabular-nums text-on-surface">{total}</p>
        <ChevronRight className="w-4 h-4 text-on-surface-variant" />
      </div>
      <p className="text-center text-xs text-on-surface-variant">{date}</p>
      {accessLine}
      <UsageChart values={values} days={days} tall={false} />
      {opensLine}
      <div className="flex items-center justify-center gap-4 pt-1">
        {LEGEND.map(([label, color]) => (
          <span key={label} className="flex items-center gap-1.5 text-[10px] text-on-surface-variant">
            <span className={`w-2 h-2 rounded-full ${color}`} />{label}
          </span>
        ))}
      </div>
    </section>
  );
}
