"use client";

import { useEffect, useRef } from "react";
import type { Habit } from "@/lib/db";
import { getLocalDateStr } from "@/lib/utils/habit-colors";
import type { HabitHistoryMaps } from "@/lib/utils/habit-stats";
import { HabitGraphCard } from "./habit-graph-card";

interface Props {
  habits: Habit[];
  historyByHabit: Record<string, HabitHistoryMaps>;
  fullyLoadedByHabit: Record<string, boolean>;
  todayStr: string;
  /** Start (inclusive) of the recent window already in memory for every habit. */
  recentStart: string;
  /** Called after a challenge strip writes a day (optionally for that habit). */
  onChanged: (habitId?: string) => void;
  /** Request a habit's full history ahead of the background queue. */
  onNeedFullHistory: (habitId: string) => void;
}

/**
 * One graph card per habit. Shared by the active list and the archived list -
 * the only difference is the date each habit's graph ends on: an archived
 * habit's life ended at its archive date, so its graph, its "last 14 days"
 * summary and its milestone ladder freeze there instead of reading the
 * post-archive days as ones it missed.
 *
 * A card scrolled into view asks for its full history first, so what the user
 * is looking at fills in before habits further down the page.
 */
function ObservedCard({
  habit,
  index,
  historyByHabit,
  fullyLoadedByHabit,
  todayStr,
  recentStart,
  onChanged,
  onNeedFullHistory,
}: {
  habit: Habit;
  /** Position in the list, for the entrance stagger (P0-T9). */
  index: number;
  historyByHabit: Record<string, HabitHistoryMaps>;
  fullyLoadedByHabit: Record<string, boolean>;
  todayStr: string;
  recentStart: string;
  onChanged: (habitId?: string) => void;
  onNeedFullHistory: (habitId: string) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const hist = historyByHabit[habit.id] || { completedByDate: {}, valueByDate: {} };
  const endStr = habit.archivedAt ? getLocalDateStr(new Date(habit.archivedAt)) : todayStr;
  const isFullyLoaded = Boolean(fullyLoadedByHabit[habit.id]);

  useEffect(() => {
    if (isFullyLoaded) return;
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      onNeedFullHistory(habit.id);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          onNeedFullHistory(habit.id);
        }
      },
      { rootMargin: "200px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [habit.id, isFullyLoaded, onNeedFullHistory]);

  return (
    <div
      ref={ref}
      className="item-enter"
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
    >
      <HabitGraphCard
        habit={habit}
        completedByDate={hist.completedByDate}
        valueByDate={hist.valueByDate}
        todayStr={endStr}
        recentStart={recentStart}
        isFullyLoaded={isFullyLoaded}
        onChanged={onChanged}
        onNeedFullHistory={() => onNeedFullHistory(habit.id)}
      />
    </div>
  );
}

export function HabitGraphCards({
  habits,
  historyByHabit,
  fullyLoadedByHabit,
  todayStr,
  recentStart,
  onChanged,
  onNeedFullHistory,
}: Props) {
  return (
    <>
      {habits.map((habit, idx) => (
        <ObservedCard
          key={habit.id}
          index={idx}
          habit={habit}
          historyByHabit={historyByHabit}
          fullyLoadedByHabit={fullyLoadedByHabit}
          todayStr={todayStr}
          recentStart={recentStart}
          onChanged={onChanged}
          onNeedFullHistory={onNeedFullHistory}
        />
      ))}
    </>
  );
}
