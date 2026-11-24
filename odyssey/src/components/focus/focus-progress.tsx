"use client";

/** P8F-3: focus progress on the Focus page, from measured session logs only. */

import { useMemo, useState } from "react";
import type { FocusLog } from "@/lib/db";
import { useSharedClock, localDateStr } from "@/lib/utils/shared-clock";
import {
  focusHourlyMinutes,
  focusHoursByDate,
  formatFocusHours,
  monthDates,
  weekDates,
  type FocusBarPoint,
} from "@/lib/utils/focus-time";
import { formatGoalOption } from "@/lib/utils/focus-timer";
import { FocusHoursBarChart } from "@/components/stats/focus-hours-bar-chart";
import { FocusHourlyChart } from "./focus-hourly-chart";

type ProgressView = "day" | "week" | "month";
const VIEWS: Array<{ id: ProgressView; label: string }> = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
];

function SessionRow({ log }: { log: FocusLog }) {
  const at = new Date(log.loggedAt);
  const time = Number.isNaN(at.getTime())
    ? ""
    : ` · ${at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  return (
    <li className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-surface-container-low text-xs">
      <span className="text-on-surface-variant tabular-nums truncate">
        {log.date.slice(5)}{time}
      </span>
      <span className="font-bold text-on-surface tabular-nums shrink-0">{log.minutes}m</span>
    </li>
  );
}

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
  const sessions = useMemo(
    () => logs
      .filter((log) => dates.includes(log.date))
      .slice()
      .sort((a, b) => b.loggedAt.localeCompare(a.loggedAt)),
    [logs, dates]
  );
  const hourly = useMemo(() => focusHourlyMinutes(logs, todayStr), [logs, todayStr]);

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

      {view === "day" ? <FocusHourlyChart minutes={hourly} /> : <FocusHoursBarChart points={points} />}

      <div className="space-y-2">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
          Sessions
        </h3>
        {sessions.length === 0 ? (
          <p className="text-xs text-on-surface-variant rounded-xl bg-surface-container-low px-3 py-4 text-center">
            no focus time recorded yet
          </p>
        ) : (
          <ul className="space-y-1.5">
            {sessions.map((log) => <SessionRow key={log.id} log={log} />)}
          </ul>
        )}
      </div>
    </section>
  );
}
