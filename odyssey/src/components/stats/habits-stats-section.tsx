"use client";

import Link from "next/link";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import type { Habit } from "@/lib/db";
import type { WeekComparison } from "@/lib/utils/weekly-completion";
import type { WeeklyReview } from "@/lib/utils/weekly-review";
import { countDueAndDoneToday, type HabitLogLike } from "@/lib/utils/habit-stats";
import type { CompletedByDate, ValueByDate } from "@/lib/utils/compliance";
import { WeeklyReviewCard } from "@/components/stats/weekly-review-card";

interface Props {
  habits: Habit[];
  logs: HabitLogLike[];
  logsByHabitDate: Map<string, HabitLogLike>;
  historyByHabit: Record<string, { completedByDate: CompletedByDate; valueByDate: ValueByDate }>;
  todayStr: string;
  weekComparison: WeekComparison | null;
  weeklyReview: WeeklyReview | null;
}

function percent(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

export function HabitsStatsSection({ habits, logsByHabitDate, todayStr, weekComparison, weeklyReview }: Props) {
  const active = habits.filter((h) => !h.archivedAt);
  const today = countDueAndDoneToday(active, logsByHabitDate, todayStr);
  const todayPct = today.due > 0 ? Math.round((today.done / today.due) * 100) : null;

  if (active.length === 0) {
    return (
      <div className="rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] p-4 text-center">
        <p className="text-sm text-on-surface">No habits yet</p>
        <p className="text-[11px] font-mono text-on-surface-variant mt-1">Add a habit to see your habit stats here.</p>
      </div>
    );
  }

  const direction = weekComparison ? (weekComparison.deltaPp > 0 ? "up" : weekComparison.deltaPp < 0 ? "down" : "flat") : "flat";
  const tone =
    direction === "up"
      ? "text-emerald-600 dark:text-emerald-400"
      : direction === "down"
        ? "text-amber-600 dark:text-amber-400"
        : "text-on-surface-variant";
  const DeltaIcon = direction === "up" ? TrendingUp : direction === "down" ? TrendingDown : Minus;
  const deltaLabel = !weekComparison
    ? "Not enough data yet"
    : weekComparison.deltaPp === 0
      ? "No change"
      : `${weekComparison.deltaPp > 0 ? "+" : ""}${weekComparison.deltaPp} pts`;

  return (
    <Link
      href="/stats/habits"
      className="block rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] p-3.5 sm:p-4 hover:border-primary/30 transition-colors space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
          <TrendingUp className="w-4 h-4 shrink-0" />
          <span>Habit completion</span>
        </div>
        <span className={`inline-flex items-center gap-1 text-[11px] font-mono font-bold ${tone}`}>
          <DeltaIcon className="w-3.5 h-3.5" />
          {deltaLabel}
        </span>
      </div>

      {weekComparison ? (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">This week</p>
            <p className="text-2xl font-bold font-mono text-on-surface">{percent(weekComparison.current.rate)}</p>
            <p className="text-[11px] font-mono text-on-surface-variant">
              {weekComparison.current.completed} of {weekComparison.current.due} habits
            </p>
          </div>
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">Last week</p>
            <p className="text-2xl font-bold font-mono text-on-surface-variant">{percent(weekComparison.previous.rate)}</p>
            <p className="text-[11px] font-mono text-on-surface-variant">
              {weekComparison.previous.completed} of {weekComparison.previous.due} habits
            </p>
          </div>
        </div>
      ) : (
        <p className="text-[11px] font-mono text-on-surface-variant">
          Keep logging habits to compare this week with last week.
        </p>
      )}

      <div className="space-y-1.5 pt-0.5">
        <div className="flex items-center justify-between text-[11px] font-mono">
          <span className="text-on-surface-variant">Today</span>
          <span className="text-on-surface font-bold">
            {today.due === 0 ? "No habits due" : `${today.done}/${today.due} done`}
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
          <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${todayPct ?? 0}%` }} />
        </div>
      </div>

      {weeklyReview && <WeeklyReviewCard review={weeklyReview} />}
    </Link>
  );
}
