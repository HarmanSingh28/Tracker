"use client";

import type { Habit } from "@/lib/db";
import { getHabitColor } from "@/lib/utils/habit-colors";
import { habitTypeLabel, daysDoneForHabit, recentScheduledPerformance } from "@/lib/utils/habit-stats";
import type { CompletedByDate, ValueByDate } from "@/lib/utils/compliance";
import { daysDoneDates } from "@/lib/utils/compliance";
import { earnedMilestones } from "@/lib/utils/achievements";
import { HabitGraphHeatmap } from "./habit-graph-heatmap";
import { HabitCountBarChart } from "./habit-count-bar-chart";
import { HabitMilestoneList } from "./habit-milestone-list";
import { HabitGraphChallengeCard } from "./habit-graph-challenge-card";
import { useMemo } from "react";

interface Props {
  habit: Habit;
  completedByDate: CompletedByDate;
  valueByDate: ValueByDate;
  todayStr: string;
  /** Start (inclusive) of the recent window already in memory. */
  recentStart: string;
  /** True once this habit's full history has been loaded. */
  isFullyLoaded: boolean;
  /** Called after the challenge strip writes a day (optionally for that habit). */
  onChanged: (habitId?: string) => void;
  /** Request this habit's full history ahead of the background queue. */
  onNeedFullHistory: () => void;
}

export function HabitGraphCard({
  habit,
  completedByDate,
  valueByDate,
  todayStr,
  recentStart,
  isFullyLoaded,
  onChanged,
  onNeedFullHistory,
}: Props) {
  const color = getHabitColor(habit);
  const type = habit.type ?? "simple";
  const daysDone = daysDoneForHabit(habit, completedByDate, valueByDate);
  const recent = recentScheduledPerformance(habit, completedByDate, valueByDate, todayStr, 14);
  const recentPct = recent.due > 0 ? Math.round((recent.done / recent.due) * 100) : null;
  // The graph already ends at the archive date (the page freezes `todayStr`
  // there); this note is so the card itself says why it stopped.
  const archivedNote = habit.archivedAt
    ? ` · archived ${new Date(habit.archivedAt).toLocaleDateString()}`
    : "";

  // Ascending counted days feed the milestone dates positionally, so this list
  // must stay in date order , `daysDoneDates` sorts.
  const earned = useMemo(
    () => earnedMilestones(daysDoneDates(habit, completedByDate, valueByDate)),
    [habit, completedByDate, valueByDate]
  );

  return (
    <section className="rounded-xl bg-surface-container-low/95 border border-outline/[0.08] p-3.5 sm:p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ backgroundColor: color }} />
            <h3 className="text-sm font-bold text-on-surface truncate">{habit.icon ? `${habit.icon} ` : ""}{habit.name}</h3>
          </div>
          <p className="text-[11px] font-mono text-on-surface-variant mt-0.5">
            {habitTypeLabel(habit)} · {daysDone} days done
            {recentPct !== null ? ` · last 14 days: ${recent.done}/${recent.due} (${recentPct}%)` : ""}
            {archivedNote}
          </p>
        </div>
      </div>

      {/* A challenge habit renders exactly as it does on the habits page  -  its
          Day 1..N strip in the challenge's own units, never the year grid.
          Archived habits get a frozen, read-only strip. */}
      {habit.challengeId ? (
        <HabitGraphChallengeCard
          habit={habit}
          completedByDate={completedByDate}
          todayStr={todayStr}
          onChanged={() => onChanged(habit.id)}
          readOnly={Boolean(habit.archivedAt)}
        />
      ) : type === "counted" ? (
        <HabitCountBarChart
          habit={habit}
          completedByDate={completedByDate}
          valueByDate={valueByDate}
          todayStr={todayStr}
          recentStart={recentStart}
          isFullyLoaded={isFullyLoaded}
          onNeedFullHistory={onNeedFullHistory}
        />
      ) : (
        <HabitGraphHeatmap
          habit={habit}
          completedByDate={completedByDate}
          valueByDate={valueByDate}
          weeksCount={52}
          todayStr={todayStr}
          recentStart={recentStart}
          isFullyLoaded={isFullyLoaded}
          onNeedFullHistory={onNeedFullHistory}
        />
      )}

      <div className="pt-2 border-t border-outline/[0.06]">
        <HabitMilestoneList earned={earned} daysDone={daysDone} accentColor={color} />
      </div>

      {type === "avoid" && (
        <p className="text-[10px] font-mono text-on-surface-variant/70">Heatmap shows clean days for this quit habit.</p>
      )}
    </section>
  );
}
