"use client";

import type { Habit } from "@/lib/db";
import { getLocalDateStr } from "@/lib/utils/habit-colors";
import type { HabitHistoryMaps } from "@/lib/utils/habit-stats";
import { HabitGraphCard } from "./habit-graph-card";

interface Props {
  habits: Habit[];
  historyByHabit: Record<string, HabitHistoryMaps>;
  todayStr: string;
  /** Called after a challenge strip writes a day , the page re-reads its rows. */
  onChanged: () => void;
}

/**
 * One graph card per habit. Shared by the active list and the archived list , 
 * the only difference is the date each habit's graph ends on: an archived
 * habit's life ended at its archive date, so its graph, its "last 14 days"
 * summary and its milestone ladder freeze there instead of reading the
 * post-archive days as ones it missed.
 */
export function HabitGraphCards({ habits, historyByHabit, todayStr, onChanged }: Props) {
  return (
    <>
      {habits.map((habit) => {
        const hist = historyByHabit[habit.id] || { completedByDate: {}, valueByDate: {} };
        const endStr = habit.archivedAt ? getLocalDateStr(new Date(habit.archivedAt)) : todayStr;
        return (
          <HabitGraphCard
            key={habit.id}
            habit={habit}
            completedByDate={hist.completedByDate}
            valueByDate={hist.valueByDate}
            todayStr={endStr}
            onChanged={onChanged}
          />
        );
      })}
    </>
  );
}
