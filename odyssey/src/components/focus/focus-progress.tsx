"use client";

/** P8F-3: daily focus totals on the Focus page, from measured session time. */

import { useMemo, useState } from "react";
import type { FocusLog } from "@/lib/db";
import { useSharedClock, localDateStr } from "@/lib/utils/shared-clock";
import {
  focusHoursByDate,
  formatFocusHours,
  monthDates,
  weekDates,
  type FocusBarPoint,
} from "@/lib/utils/focus-time";
import { formatGoalOption } from "@/lib/utils/focus-timer";
import { FocusProgressChart } from "./focus-progress-chart";

type ProgressView = "day" | "week" | "month";
const VIEWS: Array<{ id: ProgressView; label: string }> = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
];

export function FocusProgress({
  logs,
  targetMin,
  onEditGoal,
}: {
  logs: FocusLog[];
  targetMin: number;
  onEditGoal: () => void;
}) {
  const todayStr = localDateStr(useSharedClock());
  const [view, setView] = useState<ProgressView>("week");

  const dates = useMemo(
    () => view === "day" ? [todayStr] : view === "week" ? weekDates(todayStr) : monthDates(todayStr),
    [view, todayStr]
  );
  const totalHours = useMemo(() => {
    const totals = focusHoursByDate(logs);
    return dates.reduce((sum, date) => sum + (totals[date] ?? 0), 0);
  }, [logs, dates]);
  const points = useMemo<FocusBarPoint[]>(() => {
    const totals = focusHoursByDate(logs);
    return dates.map((date) => ({
      date,
      hours: totals[date] ?? 0,
      shortLabel: date.slice(5).replace("-", "/"),
    }));
  }, [logs, dates]);

  return (
    <section className="bg-surface-container-lowest rounded-2xl border border-outline/10 p-4 shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-on-surface">Focus progress</h2>
          <p className="text-[11px] text-on-surface-variant">
            {formatFocusHours(totalHours)} focused
            {targetMin > 0 ? ` · ${formatGoalOption(targetMin)} goal` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={onEditGoal}
          className="px-3 py-1.5 rounded-full bg-surface-container text-primary text-[11px] font-semibold cursor-pointer"
        >
          Edit goal
        </button>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-container-low">
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setView(item.id)}
            aria-pressed={view === item.id}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              view === item.id
                ? "bg-surface-container-lowest text-primary shadow-sm"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {view === "day" ? (
        <div className="rounded-xl bg-surface-container-low px-4 py-5 text-center">
          <span className="text-3xl font-extrabold tabular-nums text-on-surface">
            {formatFocusHours(totalHours)}
          </span>
          <p className="mt-1 text-[11px] text-on-surface-variant">focused today</p>
        </div>
      ) : (
        <FocusProgressChart points={points} targetHours={targetMin / 60} />
      )}
    </section>
  );
}
