"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useUserStore } from "@/lib/stores/user-store";
import { db, type Habit, type HabitLog } from "@/lib/db";
import { getLocalTodayStr } from "@/lib/utils/habit-colors";
import { buildHistoryMaps } from "@/lib/utils/habit-stats";
import { HabitGraphCards } from "@/components/stats/habit-graph-cards";
import { Archive } from "lucide-react";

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
      setData({ userId, habits: h, logs: l });
    });
    return () => { cancelled = true; };
  }, [user?.id]);

  const habits = data && data.userId === user?.id ? data.habits : EMPTY_HABITS;
  const logs = data && data.userId === user?.id ? data.logs : EMPTY_LOGS;
  const loading = Boolean(user?.id) && data?.userId !== user?.id;
  const activeHabits = habits.filter((h) => !h.archivedAt);
  // Newest archive first, matching the habits page's archive ordering.
  const archivedHabits = habits
    .filter((h) => h.archivedAt)
    .sort((a, b) => (b.archivedAt ?? "").localeCompare(a.archivedAt ?? ""));

  const userId = user?.id;
  // A challenge strip's tap toggles a day through the habit store, which writes
  // the log row , but this page reads its rows straight from IndexedDB, not the
  // store, so it must re-read or the tapped day would not show until reload.
  const refreshLogs = useCallback(() => {
    if (!userId) return;
    db.habitLogs
      .where("userId")
      .equals(userId)
      .toArray()
      .then((l) => {
        setData((prev) => (prev && prev.userId === userId ? { ...prev, logs: l } : prev));
      });
  }, [userId]);

  // One pass over the logs groups every habit's history at once (rule 17) , 
  // the per-habit builder here scanned the full log set once PER habit.
  const historyByHabit = useMemo(
    () => buildHistoryMaps(logs, habits.map((h) => h.id)),
    [habits, logs]
  );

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
            Tap a day for details · drag across counted bars for their values
          </p>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] p-4 text-sm text-on-surface-variant font-mono">
          Loading habits…
        </div>
      ) : activeHabits.length === 0 ? (
        <div className="rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] p-5 text-center space-y-1">
          <p className="text-sm font-semibold text-on-surface">No active habits</p>
          <p className="text-[11px] font-mono text-on-surface-variant">Create a habit to see its heatmap or progress chart here.</p>
        </div>
      ) : (
        <HabitGraphCards habits={activeHabits} historyByHabit={historyByHabit} todayStr={todayStr} onChanged={refreshLogs} />
      )}

      {/* Archived habits keep their full graphs, frozen at the archive date.
          The heading renders only when there is something under it. */}
      {archivedHabits.length > 0 && (
        <>
          <div className="flex items-center gap-1.5 pt-1" aria-label="Archived habits">
            <Archive className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-on-surface-variant">
              Archived ({archivedHabits.length})
            </h3>
          </div>
          <HabitGraphCards habits={archivedHabits} historyByHabit={historyByHabit} todayStr={todayStr} onChanged={refreshLogs} />
        </>
      )}
    </div>
  );
}
