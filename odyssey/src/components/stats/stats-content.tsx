"use client";

/**
 * BUG-21: this screen CANNOT be server-rendered. It reads three things that
 * only exist on the client, all during the first render: the persisted user
 * store (journey start month), IndexedDB, and the device clock , the same
 * failure class as the planner's BUG-9. Server-rendered HTML from the build
 * machine ("November 2026", no user) desynced from the hydrated client
 * ("September 2026", real user) and React threw a hydration error on the
 * month picker. Per AGENTS rule 15, a client-only screen reading local cache
 * on frame 0 is mounted with `next/dynamic { ssr: false }` , which
 * `src/app/stats/page.tsx` now does; this component must stay the ONLY thing
 * that file renders.
 */
import { logWarn, writeString } from "@/lib/utils/logger";
import { useEffect, useState, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUserStore } from "@/lib/stores/user-store";
import { db, type Habit, type HabitLog, type ScheduleBlock } from "@/lib/db";
import { HabitsStatsSection } from "@/components/stats/habits-stats-section";
import { WeeklyReviewCard } from "@/components/stats/weekly-review-card";
import { WeeklyReviewSheet } from "@/components/stats/weekly-review-sheet";
import { getWeekComparison, type WeekComparison } from "@/lib/utils/weekly-completion";
import { getWeeklyReview, type WeeklyReview } from "@/lib/utils/weekly-review";
import { buildHistoryMaps, logsByHabitDateMap } from "@/lib/utils/habit-stats";
import { calculateRank, getRankInfo, getNextRank } from "@/lib/utils/gamification";
import { getJourneyStartDate, getJourneyDayNumberForDate } from "@/lib/utils/journey";
import { useWallpaperToggle } from "@/lib/stores/wallpaper-toggle-store";
import {
  computeAdherence,
  evaluateDayCompletion,
  getHeatmapCellStyles,
  resolveHourOwners,
  type DayCompletionStats,
} from "@/lib/utils/day-status";
import {
  Flame,
  Gem,
  Zap,
  TrendingUp,
  Clock,
  ShieldCheck,
  Smartphone,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Calendar,
  X,
} from "lucide-react";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAY_NAMES = ["M", "T", "W", "T", "F", "S", "S"];

export function StatsContent() {
  const router = useRouter();
  const { user, fetchUser } = useUserStore();
  // Master wallpaper switch -- gates the Wallpaper Studio entry point. Individual
  // selectors, not the whole store object, so ordinary store writes (e.g. the
  // `loaded` flag) do not re-render this entire page.
  const wallpaperEnabled = useWallpaperToggle((s) => s.enabled);
  const refreshWallpaperToggle = useWallpaperToggle((s) => s.refresh);
  // Until the authoritative state has been resolved for THIS visit we render no
  // wallpaper UI at all. Fail-closed: showing the card and then hiding it would
  // flash a feature the user may have already switched off.
  const [wallpaperResolved, setWallpaperResolved] = useState(false);
  const [allBlocks, setAllBlocks] = useState<ScheduleBlock[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);

  // Month navigation for heatmap
  const today = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => {
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, "0");
    const d = String(today.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }, [today]);

  const startDate = useMemo(() => {
    const startStr = getJourneyStartDate(user?.createdAt);
    const [y, m, d] = startStr.split("-").map(Number);
    return new Date(y, m - 1, d);
  }, [user?.createdAt]);

  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth());
  const [popupDate, setPopupDate] = useState<string | null>(null);
  const [reviewSheetOpen, setReviewSheetOpen] = useState(false);

  // Long press / tap-and-hold timer refs
  const pressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressRef = useRef<boolean>(false);
  const pressStartPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    fetchUser();
    db.scheduleBlocks.toArray().then((blocks) => {
      setAllBlocks(blocks);
    });
  }, [fetchUser]);

  // S23: habits and their logs are a second small read. The rate is computed on
  // read from `isHabitComplete`, never stored in the dead `weeklyReports` table,
  // so a backfilled past day corrects the card instead of leaving it stale.
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    Promise.all([
      db.habits.where("userId").equals(user.id).toArray(),
      db.habitLogs.where("userId").equals(user.id).toArray(),
    ]).then(([loadedHabits, loadedLogs]) => {
      if (cancelled) return;
      setHabits(loadedHabits);
      setHabitLogs(loadedLogs);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const weekComparison = useMemo(
    () => getWeekComparison(habits, habitLogs, todayStr),
    [habits, habitLogs, todayStr]
  );

  const weeklyReview = useMemo(
    () => getWeeklyReview(habits, habitLogs, weekComparison ? [weekComparison] : [], todayStr),
    [habits, habitLogs, weekComparison, todayStr]
  );

  const logsByHabitDate = useMemo(() => logsByHabitDateMap(habitLogs), [habitLogs]);
  const historyByHabit = useMemo(
    () => buildHistoryMaps(habitLogs, habits.map((h) => h.id)),
    [habits, habitLogs]
  );

  // Resolve native state separately, and only reveal the studio once it has
  // actually answered -- see wallpaperResolved above.
  useEffect(() => {
    let cancelled = false;
    refreshWallpaperToggle().finally(() => {
      if (cancelled) return;
      setWallpaperResolved(true);
    });
    return () => {
      cancelled = true;
    };
  }, [refreshWallpaperToggle]);

  // Compute day completion stats for all recorded dates
  const dayStatsByDate = useMemo(() => {
    const map: Record<string, DayCompletionStats> = {};
    const blocksByDate: Record<string, ScheduleBlock[]> = {};

    allBlocks.forEach((b) => {
      if (!blocksByDate[b.date]) blocksByDate[b.date] = [];
      blocksByDate[b.date].push(b);
    });

    Object.keys(blocksByDate).forEach((dateStr) => {
      const jDay = getJourneyDayNumberForDate(dateStr, user?.createdAt);
      map[dateStr] = evaluateDayCompletion(blocksByDate[dateStr], dateStr, jDay);
    });

    return map;
  }, [allBlocks, user?.createdAt]);

  // Days done: a day counts only when its schedule was fully written (>=18h) and
  // fully reviewed (ADR 0005). `isCompletelyDone` is exactly that rule; the old
  // `status === "fully_completed"` check was looser before `day-status.ts` was
  // aligned with its own documented contract.
  const daysDoneCount = useMemo(() => {
    return Object.values(dayStatsByDate).filter((s) => s.isCompletelyDone).length;
  }, [dayStatsByDate]);

  // BUG-20: this tile used to print a hardcoded 93%. Real figure, derived from
  // the same per-hour stats the heatmap paints, over finished days only.
  const adherence = useMemo(
    () => computeAdherence(dayStatsByDate, todayStr),
    [dayStatsByDate, todayStr]
  );

  const currentRankName = calculateRank(daysDoneCount);
  const rankInfo = useMemo(() => {
    return getRankInfo(currentRankName);
  }, [currentRankName]);

  const nextRank = useMemo(() => {
    return getNextRank(rankInfo.name);
  }, [rankInfo.name]);

  const divisionProgress = useMemo(() => {
    if (!nextRank) {
      return {
        current: daysDoneCount,
        target: rankInfo.streak,
        pct: 100,
        label: "Max Division Reached",
      };
    }
    const target = nextRank.streak;
    const current = daysDoneCount;
    const pct = Math.min(100, Math.max(0, Math.round((current / target) * 100)));
    return {
      current,
      target,
      pct,
      label: `Next: ${nextRank.name} (${nextRank.division})`,
    };
  }, [daysDoneCount, rankInfo.streak, nextRank]);

  const currentXp = user?.xp ?? 0;
  const currentLevel = user?.level || (Math.floor(currentXp / 500) + 1);

  // Month options starting from the user's initial join month to current month
  const availableMonths = useMemo(() => {
    const list: { year: number; month: number; label: string }[] = [];
    const curYear = today.getFullYear();
    const curMonth = today.getMonth();

    const startY = startDate.getFullYear();
    const startM = startDate.getMonth();

    for (let y = startY; y <= curYear; y++) {
      const minM = y === startY ? startM : 0;
      const maxM = y === curYear ? curMonth : 11;
      for (let m = minM; m <= maxM; m++) {
        list.push({
          year: y,
          month: m,
          label: `${MONTH_NAMES[m]} ${y}`,
        });
      }
    }
    return list;
  }, [startDate, today]);

  const canGoPrev = useMemo(() => {
    const startY = startDate.getFullYear();
    const startM = startDate.getMonth();
    return viewYear > startY || (viewYear === startY && viewMonth > startM);
  }, [viewYear, viewMonth, startDate]);

  const canGoNext = useMemo(() => {
    const curY = today.getFullYear();
    const curM = today.getMonth();
    return viewYear < curY || (viewYear === curY && viewMonth < curM);
  }, [viewYear, viewMonth, today]);

  const handlePrevMonth = () => {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewYear((prev) => prev - 1);
      setViewMonth(11);
    } else {
      setViewMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (!canGoNext) return;
    if (viewMonth === 11) {
      setViewYear((prev) => prev + 1);
      setViewMonth(0);
    } else {
      setViewMonth((prev) => prev + 1);
    }
  };

  // Calendar cells for the selected month view
  const monthCells = useMemo(() => {
    // 0 = Monday, 6 = Sunday
    const firstDayIndex = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: {
      dateStr: string;
      dayNumber: number;
      journeyDay: number;
      stats: DayCompletionStats;
      isPad?: boolean;
    }[] = [];

    // Leading padding days
    for (let p = 0; p < firstDayIndex; p++) {
      cells.push({
        dateStr: `pad-${p}`,
        dayNumber: 0,
        journeyDay: 0,
        stats: evaluateDayCompletion([], "", 0),
        isPad: true,
      });
    }

    // Days in current month (1 to daysInMonth)
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const journeyDay = getJourneyDayNumberForDate(dateStr, user?.createdAt);
      const stats =
        dayStatsByDate[dateStr] ||
        evaluateDayCompletion(
          allBlocks.filter((b) => b.date === dateStr),
          dateStr,
          journeyDay
        );

      cells.push({
        dateStr,
        dayNumber: d,
        journeyDay,
        stats,
      });
    }

    return cells;
  }, [viewYear, viewMonth, dayStatsByDate, allBlocks, user?.createdAt]);

  const popupDayStats = useMemo(() => {
    if (!popupDate) return null;
    const jDay = getJourneyDayNumberForDate(popupDate, user?.createdAt);
    return (
      dayStatsByDate[popupDate] ||
      evaluateDayCompletion(
        allBlocks.filter((b) => b.date === popupDate),
        popupDate,
        jDay
      )
    );
  }, [popupDate, dayStatsByDate, allBlocks, user?.createdAt]);

  // 24-Hour hourly breakdown (0..23) for popup date in a 4x6 grid.
  // BUG-17: this used to be its own "first block that covers the hour" scan,
  // which disagreed with the day-review counters whenever blocks overlapped , 
  // the grid hid a pending duplicate while the chip demanded its review,
  // freezing progress below 100% with every cell already colored. Both sides
  // now share resolveHourOwners, so one hour has exactly one winner here and
  // in the numbers.
  const popupHourlyBlocks = useMemo(() => {
    if (!popupDate) return [];
    const dayBlocks = allBlocks.filter((b) => b.date === popupDate);
    const owners = resolveHourOwners(dayBlocks);

    return owners.map((block, hour) => {
      if (!block) {
        return {
          hour,
          status: "empty" as const,
          block: null,
        };
      }

      const blockStatus = (block.status || "pending") as "pending" | "completed" | "missed";
      return {
        hour,
        status: blockStatus,
        block,
      };
    });
  }, [popupDate, allBlocks]);

  // Tap & hold (long press) gesture handlers - Navigates directly to planner
  const startPress = (cell: (typeof monthCells)[0], e: React.TouchEvent | React.MouseEvent) => {
    if (cell.isPad) return;
    isLongPressRef.current = false;
    if ("touches" in e) {
      pressStartPosRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    } else {
      pressStartPosRef.current = { x: e.clientX, y: e.clientY };
    }
    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    pressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      if (typeof window !== "undefined" && window.getSelection) {
        try {
          window.getSelection()?.removeAllRanges();
        } catch (e) { logWarn("page", "could not clear text selection", e); }
      }
      try {
        if (typeof window !== "undefined" && navigator?.vibrate) {
          navigator.vibrate(40);
        }
      } catch (e) { logWarn("page", "browser call failed: window.getSelection", e); }
      try {
        writeString("odyssey_planner_selected_date", cell.dateStr);
      } catch (e) { logWarn("page", "could not write to storage", e); }
      router.push(`/planner?date=${cell.dateStr}&day=${cell.journeyDay}`);
    }, 450);
  };

  const movePress = (e: React.TouchEvent | React.MouseEvent) => {
    if (!pressTimerRef.current) return;
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;
    const dist = Math.hypot(clientX - pressStartPosRef.current.x, clientY - pressStartPosRef.current.y);
    if (dist > 10) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const endPress = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  // Regular Tap (click) opens the 24-Hour Overview popup modal
  const handleCellClick = (cell: (typeof monthCells)[0]) => {
    if (cell.isPad) return;
    if (isLongPressRef.current) {
      isLongPressRef.current = false;
      return;
    }
    setPopupDate(cell.dateStr);
  };

  return (
    <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-4">
      {/* Title */}
      <div className="pt-1 flex items-center justify-between">
        <h2 className="text-xl font-bold tracking-tight text-on-surface">Analytics &amp; Stats</h2>
        <span className="text-xs font-mono font-semibold text-primary px-2.5 py-1 rounded-full bg-primary/10 border border-primary/20">
          Rank {rankInfo.division}
        </span>
      </div>

      {/* Hero Rank Card - Akiflow Obsidian Glassmorphism */}
      <div className="item-enter relative overflow-hidden rounded-3xl bg-surface-container-low/95 p-4 sm:p-5 border border-outline/[0.08] shadow-lg space-y-3.5">
        <div className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-primary/10 blur-2xl pointer-events-none" />
        <div className="flex items-start justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-surface-container-high text-primary flex items-center justify-center text-2xl shadow-inner border border-primary/25 shrink-0">
              {rankInfo.badge}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-on-surface truncate">{rankInfo.name}</h3>
              </div>
              <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs font-mono text-on-surface-variant mt-1">
                <span className="inline-flex items-center gap-1 text-sky-400 whitespace-nowrap font-semibold">
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                  <span>Lv. {currentLevel}</span>
                </span>
                <span className="text-outline/40">•</span>
                <span className="inline-flex items-center gap-1 text-amber-400 whitespace-nowrap font-semibold">
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  <span>{daysDoneCount} Done</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Division Tier Progress Bar */}
        <div className="space-y-1.5 pt-1 relative z-10">
          <div className="flex items-center justify-between text-xs font-mono whitespace-nowrap">
            <span className="inline-flex items-center gap-1.5 text-on-surface-variant truncate">
              <ShieldCheck className="w-3.5 h-3.5 text-primary shrink-0" />
              <span>Next Division Tier</span>
            </span>
            <span className="text-primary font-bold shrink-0 pl-2">
              {divisionProgress.current} / {divisionProgress.target} days
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-surface-container-highest overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-700 shadow-sm shadow-primary/40"
              style={{ width: `${divisionProgress.pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* MONTHLY HEATMAP CALENDAR (Akiflow Dark Glassmorphism) */}
      <div className="item-enter p-4 sm:p-5 rounded-3xl bg-surface-container-low/95 border border-outline/[0.08] space-y-4 shadow-sm" style={{ animationDelay: "40ms" }}>
        {/* Month Navigation Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-primary shrink-0" />
            <select
              value={`${viewYear}-${viewMonth}`}
              onChange={(e) => {
                const [y, m] = e.target.value.split("-").map(Number);
                setViewYear(y);
                setViewMonth(m);
              }}
              className="bg-transparent text-sm sm:text-base font-bold text-on-surface cursor-pointer focus:outline-none hover:text-primary transition-colors"
            >
              {availableMonths.map((opt) => (
                <option
                  key={`${opt.year}-${opt.month}`}
                  value={`${opt.year}-${opt.month}`}
                  className="bg-surface-container-low text-on-surface text-xs"
                >
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={!canGoPrev}
              aria-label="Previous Month"
              className={`w-8 h-8 rounded-xl flex items-center justify-center border transition-all ${
                canGoPrev
                  ? "bg-surface-container hover:bg-surface-container-high text-on-surface border-outline/[0.08] cursor-pointer active:scale-95"
                  : "bg-surface-container-lowest text-on-surface-variant/30 border-transparent cursor-not-allowed"
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              disabled={!canGoNext}
              aria-label="Next Month"
              className={`w-8 h-8 rounded-xl flex items-center justify-center border transition-all ${
                canGoNext
                  ? "bg-surface-container hover:bg-surface-container-high text-on-surface border-outline/[0.08] cursor-pointer active:scale-95"
                  : "bg-surface-container-lowest text-on-surface-variant/30 border-transparent cursor-not-allowed"
              }`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Heatmap 7-Column Grid */}
        <div className="space-y-1.5">
          {/* Weekday Labels Header */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-mono font-bold text-on-surface-variant/70 pb-1">
            {WEEKDAY_NAMES.map((w, idx) => (
              <span key={idx}>{w}</span>
            ))}
          </div>

          {/* Month Days Grid */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 w-full min-w-0">
            {monthCells.map((cell, idx) => {
              if (cell.isPad) {
                return <div key={`pad-${idx}`} className="w-full min-w-0 aspect-[1.35/1] sm:aspect-[1.3/1]" />;
              }

              const isToday = cell.dateStr === todayStr;
              const isSelected = cell.dateStr === popupDate;
              const styles = getHeatmapCellStyles(cell.stats, isSelected, isToday);

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onTouchStart={(e) => startPress(cell, e)}
                  onTouchMove={movePress}
                  onTouchEnd={endPress}
                  onTouchCancel={endPress}
                  onMouseDown={(e) => startPress(cell, e)}
                  onMouseMove={movePress}
                  onMouseUp={endPress}
                  onMouseLeave={endPress}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    try {
                      writeString("odyssey_planner_selected_date", cell.dateStr);
                    } catch (e) { logWarn("page", "could not write to storage", e); }
                    router.push(`/planner?date=${cell.dateStr}&day=${cell.journeyDay}`);
                  }}
                  onClick={() => handleCellClick(cell)}
                  title={`${cell.dateStr} (Day ${cell.journeyDay}): ${styles.label}\nTap for overview • Hold to open schedule`}
                  className={`w-full min-w-0 aspect-[1.35/1] sm:aspect-[1.3/1] rounded-[6px] flex flex-col items-center justify-center text-[10.5px] font-mono border transition-all duration-200 cursor-pointer select-none relative group hover:scale-105 active:scale-95 ${styles.bgClass} ${styles.textClass} ${styles.borderClass} ${styles.glowClass}`}
                >
                  <span className="leading-none">{cell.dayNumber}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <HabitsStatsSection
        habits={habits}
        logs={habitLogs}
        logsByHabitDate={logsByHabitDate}
        historyByHabit={historyByHabit}
        todayStr={todayStr}
        weekComparison={weekComparison}
      />

      {/* E4 - weekly review: its own card with three actionable lines; tapping
          it opens the half-page sheet with one row per habit, weakest first. */}
      {weeklyReview && (
        <>
          <WeeklyReviewCard review={weeklyReview} onOpen={() => setReviewSheetOpen(true)} />
          {reviewSheetOpen && (
            <WeeklyReviewSheet review={weeklyReview} onClose={() => setReviewSheetOpen(false)} />
          )}
        </>
      )}

      {/* WALLPAPER STUDIO GATEWAY CARD -- hidden entirely when the wallpaper
          master switch is off, so the feature is unreachable rather than
          merely inert. Also hidden until the authoritative state resolves, so
          a switch flipped elsewhere never flashes this card on arrival. */}
      {wallpaperResolved && wallpaperEnabled && (
        <Link
          href="/wallpaper"
          className="item-enter group relative overflow-hidden rounded-3xl bg-gradient-to-br from-surface-container-low via-surface-container-low to-background border border-primary/30 hover:border-primary/60 p-4 sm:p-5 shadow-[0_0_24px_rgba(108,0,255,0.08)] hover:shadow-[0_0_32px_rgba(108,0,255,0.18)] transition-all duration-300 block"
          style={{ animationDelay: "80ms" }}
        >
        <div className="absolute -right-8 -bottom-8 w-32 h-32 rounded-full bg-primary/15 blur-2xl pointer-events-none group-hover:bg-primary/25 transition-all" />
        <div className="absolute top-0 right-0 w-24 h-24 bg-secondary/10 rounded-full blur-xl pointer-events-none" />

        <div className="flex items-center justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-surface-container border border-primary/30 flex items-center justify-center text-primary shrink-0 shadow-inner group-hover:scale-105 transition-transform">
              <Smartphone className="w-5 h-5" />
            </div>

            <div className="min-w-0 space-y-0.5">
              <h3 className="text-sm sm:text-base font-bold text-on-surface group-hover:text-primary transition-colors truncate">
                Wallpaper Studio
              </h3>
              <p className="text-xs font-mono text-on-surface-variant truncate">
                Schedule Lockscreen Sync
              </p>
            </div>
          </div>

          <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/15 group-hover:bg-primary text-primary group-hover:text-on-primary border border-primary/30 group-hover:border-primary shrink-0 transition-all duration-300 shadow-md group-hover:scale-110">
            <ArrowRight className="w-5 h-5 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>
        </Link>
      )}

      {/* 2x2 KPI Matrix (Akiflow Obsidian Glass) */}
      <div className="grid grid-cols-2 gap-3">
        {/* Days Done */}
        <div className="item-enter p-3.5 sm:p-4 rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] space-y-1.5 overflow-hidden" style={{ animationDelay: "120ms" }}>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
            <Flame className="w-4 h-4 shrink-0" />
            <span>Days Done</span>
          </div>
          <div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold font-mono text-on-surface">{daysDoneCount}</span>
              <span className="text-xs text-on-surface-variant font-mono">days</span>
            </div>
            <p className="text-[11px] font-mono text-on-surface-variant mt-0.5 truncate">
              Fully written &amp; reviewed
            </p>
          </div>
        </div>

        {/* Diamonds */}
        <div className="item-enter p-3.5 sm:p-4 rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] space-y-1.5 overflow-hidden" style={{ animationDelay: "150ms" }}>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
            <Gem className="w-4 h-4 shrink-0" />
            <span>Diamonds</span>
          </div>
          <div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold font-mono text-on-surface">{user?.diamonds || 0}</span>
              <span className="text-xs text-on-surface-variant">💎</span>
            </div>
            <p className="text-[11px] font-mono text-on-surface-variant mt-0.5 truncate">
              Armory Vault
            </p>
          </div>
        </div>

        {/* Total XP */}
        <div className="item-enter p-3.5 sm:p-4 rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] space-y-1.5 overflow-hidden" style={{ animationDelay: "180ms" }}>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-400">
            <Zap className="w-4 h-4 shrink-0" />
            <span>Total XP</span>
          </div>
          <div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold font-mono text-on-surface">{currentXp}</span>
              <span className="text-xs text-on-surface-variant font-mono">XP</span>
            </div>
            <p className="text-[11px] font-mono text-on-surface-variant mt-0.5 truncate">
              Level {currentLevel}
            </p>
          </div>
        </div>

        {/* Adherence */}
        <div className="item-enter p-3.5 sm:p-4 rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] space-y-1.5 overflow-hidden" style={{ animationDelay: "210ms" }}>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <TrendingUp className="w-4 h-4 shrink-0" />
            <span>Adherence</span>
          </div>
          <div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold font-mono text-on-surface">
                {adherence.percent === null ? " - " : `${adherence.percent}%`}
              </span>
            </div>
            <p className="text-[11px] font-mono text-on-surface-variant mt-0.5 truncate">
              {adherence.percent === null
                ? "No finished days yet"
                : `${adherence.completedHours}h of ${adherence.plannedHours}h`}
            </p>
          </div>
        </div>
      </div>

      {/* Day Overview Pop-up Modal (Opens on Tap) */}
      {popupDate && popupDayStats && (
        <div
          onClick={() => setPopupDate(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-3xl bg-surface-container-low border border-outline/15 p-5 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-wider block">
                  Day {popupDayStats.dayNumber} Overview
                </span>
                <h3 className="text-base font-bold text-on-surface truncate">
                  {popupDayStats.date}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPopupDate(null)}
                aria-label="Close Overview"
                className="w-8 h-8 rounded-full bg-surface-container-high hover:bg-surface-container-highest flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Status Pill */}
            <div>
              <span
                className={`inline-block px-2.5 py-1 rounded-full text-xs font-mono font-bold border ${
                  popupDayStats.status === "fully_completed"
                    ? "bg-journey-completed/20 text-journey-completed border-journey-completed/40 shadow-[0_0_10px_var(--journey-completed)]/30"
                    : popupDayStats.status === "planned_unreviewed"
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                    : popupDayStats.status === "mostly_reviewed" || popupDayStats.status === "partially_reviewed"
                    ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                    : "bg-surface-container-low text-on-surface-variant border-outline/10"
                }`}
              >
                {popupDayStats.status === "fully_completed"
                  ? "100% Reviewed"
                  : popupDayStats.status === "planned_unreviewed"
                  ? "Planned (0h Reviewed)"
                  : popupDayStats.status === "mostly_reviewed" || popupDayStats.status === "partially_reviewed"
                  ? `${popupDayStats.reviewedHours}/${popupDayStats.plannedHours}h Reviewed`
                  : "Not Planned"}
              </span>
            </div>

            {/* 4 Rows x 6 Columns Hourly Heatmap */}
            <div className="space-y-2 p-3.5 rounded-2xl bg-surface-container-low/80 border border-outline/[0.08]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono font-bold text-on-surface flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-primary" />
                  <span>24-Hour Schedule Heatmap</span>
                </span>
                <span className="text-[10px] font-mono text-on-surface-variant">4×6 Grid</span>
              </div>

              {/* 4x6 Grid of Rectangles with slightly curved edges */}
              <div className="grid grid-cols-6 gap-1 w-full min-w-0">
                {popupHourlyBlocks.map((item) => {
                  const hourFormatted = String(item.hour).padStart(2, "0");
                  const nextHourFormatted = String((item.hour + 1) % 24).padStart(2, "0");

                  let bgClass =
                    "bg-surface-container-highest/20 text-on-surface-variant/40 border-outline/10";
                  let statusTitle = "Nothing (Empty)";

                  if (item.status === "completed") {
                    bgClass =
                      "bg-journey-completed text-on-primary font-black border-journey-node-completed-border shadow-[0_0_6px_var(--journey-completed)]/40";
                    statusTitle = `Done ✓: ${item.block?.title || "Task"}`;
                  } else if (item.status === "missed") {
                    bgClass =
                      "bg-rose-500 text-on-surface font-black border-rose-400 shadow-[0_0_6px_rgba(244,63,94,0.45)]";
                    statusTitle = `Missed ✕: ${item.block?.title || "Task"}`;
                  } else if (item.status === "pending") {
                    bgClass =
                      "bg-amber-500/20 text-amber-300 font-semibold border-amber-500/40";
                    statusTitle = `Unreviewed: ${item.block?.title || "Task"}`;
                  }

                  return (
                    <div
                      key={item.hour}
                      title={`${hourFormatted}:00 - ${nextHourFormatted}:00: ${statusTitle}`}
                      className={`w-full min-w-0 aspect-[1.4/1] rounded-[4px] flex flex-col items-center justify-center text-[9.5px] font-mono border transition-all duration-150 select-none ${bgClass}`}
                    >
                      <span className="leading-none">{hourFormatted}</span>
                    </div>
                  );
                })}
              </div>

              {/* Hourly Heatmap Legend */}
              <div className="flex items-center justify-between flex-wrap gap-2 pt-1 border-t border-outline/[0.08] text-[9px] font-mono text-on-surface-variant">
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-2 rounded-[2px] bg-journey-completed border-journey-node-completed-border inline-block shadow-xs" />
                  <span>Done</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-2 rounded-[2px] bg-rose-500 border border-rose-400 inline-block shadow-xs" />
                  <span>Missed</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-2 rounded-[2px] bg-amber-500/25 border border-amber-500/50 inline-block" />
                  <span>Unreviewed</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-2 rounded-[2px] bg-surface-container-highest/30 border border-outline/15 inline-block" />
                  <span>Nothing</span>
                </div>
              </div>
            </div>

            {/* Metrics Breakdown */}
            <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono">
              <div className="p-2.5 rounded-2xl bg-surface-container-low border border-outline/[0.06]">
                <span className="text-[10px] text-on-surface-variant block mb-0.5">Planned</span>
                <span className="font-bold text-primary text-sm">{popupDayStats.plannedHours}h</span>
              </div>
              <div className="p-2.5 rounded-2xl bg-surface-container-low border border-outline/[0.06]">
                <span className="text-[10px] text-on-surface-variant block mb-0.5">Reviewed</span>
                <span className="font-bold text-journey-completed text-sm">{popupDayStats.reviewedHours}h</span>
              </div>
              <div className="p-2.5 rounded-2xl bg-surface-container-low border border-outline/[0.06]">
                <span className="text-[10px] text-on-surface-variant block mb-0.5">Unreviewed</span>
                <span className="font-bold text-on-surface-variant text-sm">{popupDayStats.pendingHours}h</span>
              </div>
            </div>

            {/* Review Progress Bar */}
            <div className="space-y-1 pt-0.5">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-on-surface-variant">Review Progress</span>
                <span className="text-journey-completed font-bold">
                  {popupDayStats.plannedHours > 0
                    ? `${Math.round((popupDayStats.reviewedHours / popupDayStats.plannedHours) * 100)}%`
                    : "0%"}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
                <div
                  className="h-full bg-journey-completed rounded-full transition-all duration-500 shadow-[0_0_8px_var(--journey-completed)]/50"
                  style={{
                    width: `${
                      popupDayStats.plannedHours > 0
                        ? Math.min(100, (popupDayStats.reviewedHours / popupDayStats.plannedHours) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            {/* Open Day Schedule Button */}
            <button
              type="button"
              onClick={() => {
                const targetDate = popupDayStats.date;
                const targetDay = popupDayStats.dayNumber;
                setPopupDate(null);
                try {
                  writeString("odyssey_planner_selected_date", targetDate);
                } catch (e) { logWarn("page", "could not write to storage", e); }
                router.push(`/planner?date=${targetDate}&day=${targetDay}`);
              }}
              className="w-full py-2.5 px-4 rounded-2xl bg-primary hover:bg-primary/90 text-on-primary text-xs font-mono font-bold flex items-center justify-center gap-2 shadow-lg shadow-primary/25 transition-all cursor-pointer active:scale-95"
            >
              <span>Open Day {popupDayStats.dayNumber} Schedule</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
