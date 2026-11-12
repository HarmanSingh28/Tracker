"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Archive, ChevronDown, ChevronRight } from "lucide-react";
import { useUserStore } from "@/lib/stores/user-store";
import { db, type Habit } from "@/lib/db";
import { getLocalTodayStr } from "@/lib/utils/habit-colors";
import { addDays, buildHistoryMapsForHabit, type HabitHistoryMaps } from "@/lib/utils/habit-stats";
import { HEATMAP_VISIBLE_WEEKS } from "@/components/habits/heatmap-window";
import { HabitGraphCards } from "@/components/stats/habit-graph-cards";

const EMPTY_HABITS: Habit[] = [];
const EMPTY_HISTORY: Record<string, HabitHistoryMaps> = {};
const EMPTY_LOADED: Record<string, boolean> = {};

/**
 * Progressive history loading for the graphs page.
 *
 * Only the recent window a user sees on arrival is loaded up front; older
 * history fills in gradually in the background, one habit at a time. A habit
 * scrolled into view or interacted with is loaded ahead of the rest. Archived
 * habits are not loaded at all until the user expands the archived section.
 */
function needsBackgroundLoad(habit: Habit, recentStart: string): boolean {
  if (habit.challengeId) return false;
  const created = typeof habit.createdAt === "string" ? habit.createdAt.slice(0, 10) : "";
  if (!created) return true;
  return created < recentStart;
}

function mergeHistoryMaps(base: HabitHistoryMaps, extra: HabitHistoryMaps): HabitHistoryMaps {
  return {
    completedByDate: { ...base.completedByDate, ...extra.completedByDate },
    valueByDate: { ...base.valueByDate, ...extra.valueByDate },
  };
}

export default function HabitGraphsPage() {
  const { user, fetchUser } = useUserStore();
  const todayStr = useMemo(() => getLocalTodayStr(), []);
  const recentStart = useMemo(() => addDays(todayStr, -(HEATMAP_VISIBLE_WEEKS * 7)), [todayStr]);

  const [allHabits, setAllHabits] = useState<Habit[]>(EMPTY_HABITS);
  const [historyByHabit, setHistoryByHabit] = useState<Record<string, HabitHistoryMaps>>(EMPTY_HISTORY);
  const [fullyLoaded, setFullyLoaded] = useState<Record<string, boolean>>(EMPTY_LOADED);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [archivedLoaded, setArchivedLoaded] = useState(false);
  const [archivedLoading, setArchivedLoading] = useState(false);

  const pendingRef = useRef<string[]>([]);
  const loadingIdRef = useRef<string | null>(null);
  const cancelledRef = useRef(false);
  const pumpRef = useRef<() => void>(() => {});
  const fullyLoadedRef = useRef<Record<string, boolean>>(EMPTY_LOADED);

  useEffect(() => {
    fullyLoadedRef.current = fullyLoaded;
  }, [fullyLoaded]);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const pump = useCallback(() => {
    if (cancelledRef.current) return;
    if (loadingIdRef.current) return;
    const id = pendingRef.current.shift();
    if (!id) return;
    loadingIdRef.current = id;

    db.habitLogs
      .where("habitId")
      .equals(id)
      .toArray()
      .then((logs) => {
        if (cancelledRef.current) return;
        const maps = buildHistoryMapsForHabit(logs, id);
        setHistoryByHabit((prev) => ({
          ...prev,
          [id]: mergeHistoryMaps(prev[id] ?? { completedByDate: {}, valueByDate: {} }, maps),
        }));
        fullyLoadedRef.current = { ...fullyLoadedRef.current, [id]: true };
        setFullyLoaded((prev) => ({ ...prev, [id]: true }));
      })
      .catch(() => {
        if (!cancelledRef.current) {
          pendingRef.current.push(id);
        }
      })
      .finally(() => {
        if (cancelledRef.current) return;
        loadingIdRef.current = null;
        setTimeout(() => pumpRef.current(), 0);
      });
  }, []);

  useEffect(() => {
    pumpRef.current = pump;
  }, [pump]);

  const requestFullHistory = useCallback((habitId: string) => {
    if (fullyLoadedRef.current[habitId]) return;
    pendingRef.current = [habitId, ...pendingRef.current.filter((id) => id !== habitId)];
    pumpRef.current();
  }, []);

  // Load recent history for a set of habits, merge into state, and queue the
  // rest of their older history for background loading.
  const loadHistoryForHabits = useCallback(
    async (userId: string, habitsToLoad: Habit[]) => {
      if (habitsToLoad.length === 0) return;
      const ids = new Set(habitsToLoad.map((h) => h.id));

      const recentLogs = await db.habitLogs
        .where("[userId+date]")
        .between([userId, recentStart], [userId, todayStr], true, true)
        .toArray();
      if (cancelledRef.current) return;
      const recentForSet = recentLogs.filter((l) => ids.has(l.habitId));

      const challengeHabits = habitsToLoad.filter((h) => h.challengeId);
      const challengeLogGroups = challengeHabits.length
        ? await Promise.all(challengeHabits.map((h) => db.habitLogs.where("habitId").equals(h.id).toArray()))
        : [];
      if (cancelledRef.current) return;

      const historyPatch: Record<string, HabitHistoryMaps> = {};
      const loadedPatch: Record<string, boolean> = {};
      for (const h of habitsToLoad) {
        if (h.challengeId) {
          const idx = challengeHabits.indexOf(h);
          historyPatch[h.id] = buildHistoryMapsForHabit(challengeLogGroups[idx] ?? [], h.id);
          loadedPatch[h.id] = true;
        } else {
          historyPatch[h.id] = buildHistoryMapsForHabit(recentForSet, h.id);
          loadedPatch[h.id] = !needsBackgroundLoad(h, recentStart);
        }
      }

      setHistoryByHabit((prev) => ({ ...prev, ...historyPatch }));
      fullyLoadedRef.current = { ...fullyLoadedRef.current, ...loadedPatch };
      setFullyLoaded((prev) => ({ ...prev, ...loadedPatch }));

      const toQueue = habitsToLoad.filter((h) => !loadedPatch[h.id]).map((h) => h.id);
      if (toQueue.length > 0) {
        // Append behind any existing pending work; interactions reprioritize.
        const existing = new Set(pendingRef.current);
        for (const id of toQueue) {
          if (!existing.has(id)) pendingRef.current.push(id);
        }
        pumpRef.current();
      }
    },
    [recentStart, todayStr]
  );

  // Initial load: fetch all habit records (so we know the archived count) but
  // only load history for active habits. Archived history loads on expand.
  useEffect(() => {
    if (!user?.id) return;
    const userId = user.id;
    cancelledRef.current = false;
    loadingIdRef.current = null;
    pendingRef.current = [];

    (async () => {
      const habits = await db.habits.where("userId").equals(userId).toArray();
      if (cancelledRef.current) return;
      setAllHabits(habits);

      const active = habits.filter((h) => !h.archivedAt);
      await loadHistoryForHabits(userId, active);
      if (cancelledRef.current) return;
      setLoadedUserId(userId);
    })();

    return () => {
      cancelledRef.current = true;
      pendingRef.current = [];
    };
  }, [user?.id, loadHistoryForHabits]);

  const activeHabits = useMemo(() => allHabits.filter((h) => !h.archivedAt), [allHabits]);
  const archivedHabits = useMemo(
    () => allHabits.filter((h) => h.archivedAt).sort((a, b) => (b.archivedAt ?? "").localeCompare(a.archivedAt ?? "")),
    [allHabits]
  );

  const handleToggleArchived = useCallback(() => {
    if (archivedOpen) {
      setArchivedOpen(false);
      return;
    }
    setArchivedOpen(true);
    if (archivedLoaded || archivedLoading || !user?.id) return;
    setArchivedLoading(true);
    void (async () => {
      await loadHistoryForHabits(user.id, archivedHabits);
      if (!cancelledRef.current) {
        setArchivedLoaded(true);
        setArchivedLoading(false);
      }
    })();
  }, [archivedOpen, archivedLoaded, archivedLoading, user, loadHistoryForHabits, archivedHabits]);

  const uid = user?.id;
  const isReady = Boolean(uid) && loadedUserId === uid;
  const showHistory = isReady || archivedLoaded ? historyByHabit : EMPTY_HISTORY;
  const showLoaded = isReady || archivedLoaded ? fullyLoaded : EMPTY_LOADED;
  const showLoading = Boolean(uid) && !isReady;

  const refreshLogs = useCallback(
    (habitId?: string) => {
      if (!uid) return;
      if (habitId) {
        db.habitLogs
          .where("habitId")
          .equals(habitId)
          .toArray()
          .then((logs) => {
            const maps = buildHistoryMapsForHabit(logs, habitId);
            setHistoryByHabit((prev) => ({ ...prev, [habitId]: maps }));
          });
        return;
      }
      db.habitLogs
        .where("[userId+date]")
        .between([uid, recentStart], [uid, todayStr], true, true)
        .toArray()
        .then((logs) => {
          setHistoryByHabit((prev) => {
            const next = { ...prev };
            for (const h of allHabits) {
              if (fullyLoadedRef.current[h.id]) continue;
              // Only refresh habits whose initial data has been loaded.
              if (h.archivedAt && !archivedLoaded) continue;
              if (!h.archivedAt && !isReady) continue;
              next[h.id] = buildHistoryMapsForHabit(logs, h.id);
            }
            return next;
          });
        });
    },
    [uid, recentStart, todayStr, allHabits, archivedLoaded, isReady]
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

      {showLoading ? (
        <div className="rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] p-4 text-sm text-on-surface-variant font-mono">
          Loading habits…
        </div>
      ) : activeHabits.length === 0 && archivedHabits.length === 0 ? (
        <div className="rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] p-5 text-center space-y-1">
          <p className="text-sm font-semibold text-on-surface">No habits yet</p>
          <p className="text-[11px] font-mono text-on-surface-variant">Create a habit to see its heatmap or progress chart here.</p>
        </div>
      ) : (
        <>
          {activeHabits.length === 0 ? (
            <div className="rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] p-5 text-center space-y-1">
              <p className="text-sm font-semibold text-on-surface">No active habits</p>
              <p className="text-[11px] font-mono text-on-surface-variant">Create a habit to see its heatmap or progress chart here.</p>
            </div>
          ) : (
            <HabitGraphCards
              habits={activeHabits}
              historyByHabit={showHistory}
              fullyLoadedByHabit={showLoaded}
              todayStr={todayStr}
              recentStart={recentStart}
              onChanged={refreshLogs}
              onNeedFullHistory={requestFullHistory}
            />
          )}

          {archivedHabits.length > 0 && (
            <div className="pt-1 space-y-3">
              <button
                type="button"
                onClick={() => void handleToggleArchived()}
                className="flex items-center gap-1.5 w-full text-left cursor-pointer"
                aria-expanded={archivedOpen}
                aria-label={`Archived habits (${archivedHabits.length})`}
              >
                {archivedOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
                )}
                <Archive className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
                <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-on-surface-variant">
                  Archived ({archivedHabits.length})
                </h3>
              </button>

              {archivedOpen && (
                archivedLoading || !archivedLoaded ? (
                  <div className="rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] p-4 text-sm text-on-surface-variant font-mono">
                    Loading archived habits…
                  </div>
                ) : (
                  <HabitGraphCards
                    habits={archivedHabits}
                    historyByHabit={historyByHabit}
                    fullyLoadedByHabit={fullyLoaded}
                    todayStr={todayStr}
                    recentStart={recentStart}
                    onChanged={refreshLogs}
                    onNeedFullHistory={requestFullHistory}
                  />
                )
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
