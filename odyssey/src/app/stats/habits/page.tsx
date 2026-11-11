"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useUserStore } from "@/lib/stores/user-store";
import { db, type Habit, type HabitLog } from "@/lib/db";
import { getLocalTodayStr } from "@/lib/utils/habit-colors";
import { buildHistoryMapsForHabit } from "@/lib/utils/habit-stats";
import { HabitGraphCard } from "@/components/stats/habit-graph-card";

const EMPTY_HABITS: Habit[] = [];
const EMPTY_LOGS: HabitLog[] = [];

export default function HabitGraphsPage() {
  const { user, fetchUser } = useUserStore();
  const [data, setData] = useState<{ userId: string; habits: Habit[]; logs: HabitLog[] } | null>(null);
  const todayStr = useMemo(() => getLocalTodayStr(), []);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  useEffect(() => {
    if (!user?.id) return;
    const userId = user.id;
    let cancelled = false;
    Promise.all([
      db.habits.where("userId").equals(userId).toArray(),
      db.habitLogs.where("userId").equals(userId).toArray(),
    ]).then(([h, l]) => {
      if (cancelled) return;
      setData({ userId, habits: h.filter((x) => !x.archivedAt), logs: l });
    });
    return () => { cancelled = true; };
  }, [user?.id]);

  const habits = data && data.userId === user?.id ? data.habits : EMPTY_HABITS;
  const logs = data && data.userId === user?.id ? data.logs : EMPTY_LOGS;
  const loading = Boolean(user?.id) && data?.userId !== user?.id;

  const historyByHabit = useMemo(() => {
    const map: Record<string, ReturnType<typeof buildHistoryMapsForHabit>> = {};
    for (const h of habits) map[h.id] = buildHistoryMapsForHabit(logs, h.id);
    return map;
  }, [habits, logs]);

  return (
    <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-4">
      <div className="pt-1 flex items-center gap-3">
        <Link
          href="/stats"
          className="w-9 h-9 rounded-xl bg-surface-container-low border border-outline/[0.08] flex items-center justify-center text-on-surface-variant hover:text-on-surface"
          aria-label="Back to stats"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h2 className="text-xl font-bold tracking-tight text-on-surface">Habit graphs</h2>
          <p className="text-[11px] font-mono text-on-surface-variant">
            Tap a day or bar for details · simple & quit habits show heatmaps, counted habits show values
          </p>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] p-4 text-sm text-on-surface-variant font-mono">
          Loading habits…
        </div>
      ) : habits.length === 0 ? (
        <div className="rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] p-5 text-center space-y-1">
          <p className="text-sm font-semibold text-on-surface">No active habits</p>
          <p className="text-[11px] font-mono text-on-surface-variant">Create a habit to see its heatmap or progress chart here.</p>
        </div>
      ) : (
        habits.map((habit) => {
          const hist = historyByHabit[habit.id] || { completedByDate: {}, valueByDate: {} };
          return (
            <HabitGraphCard
              key={habit.id}
              habit={habit}
              completedByDate={hist.completedByDate}
              valueByDate={hist.valueByDate}
              todayStr={todayStr}
            />
          );
        })
      )}
    </div>
  );
}
