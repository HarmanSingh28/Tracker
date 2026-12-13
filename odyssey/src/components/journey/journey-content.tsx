"use client";

/**
 * BUG-23: this screen reads client-only state during its FIRST render - the
 * persisted profile / localStorage (journey day number) - the same failure
 * class as the planner's BUG-9 and the stats screen's BUG-21. Server HTML
 * (no storage: "Day 1") and the hydrated client (stored journey start:
 * "Day 60") disagreed and React threw a hydration error on the banner. Per
 * AGENTS rule 15, the screen mounts client-side only via next/dynamic
 * { ssr: false } - the page file now only renders this component inside that
 * wrapper. Body moved here unchanged except the export rename.
 */

import { readString } from "@/lib/utils/logger";
import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useUserStore } from "@/lib/stores/user-store";
import { db, type ScheduleBlock } from "@/lib/db";
import { getJourneyDayNumber, getDateForJourneyDay } from "@/lib/utils/journey";
import { calculateRank, getRankInfo, getNextRank } from "@/lib/utils/gamification";
import { getDaysDoneLabel, isDaysDoneActive } from "@/lib/utils/warm-copy";
import { evaluateDayCompletion, type DayCompletionStats } from "@/lib/utils/day-status";
import {
  Check,
  Bolt,
  Lock,
  Gift,
  Flame,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Sparkles,
  Target,
  Zap,
  Clock,
  CircleDot,
} from "lucide-react";
import { GoalsContent } from "@/components/goals/goals-content";

export function JourneyContent() {
  const router = useRouter();
  const { user, fetchUser, daysComplied } = useUserStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const todayRef = useRef<HTMLDivElement>(null);
  const [isTodayInView, setIsTodayInView] = useState(true);
  const [showGoals, setShowGoals] = useState(false);
  // Blocks arrive after the profile id resolves (the query is keyed to the
  // journey start), so this mounts empty and fills in. The screen renders its
  // shell from `user` immediately.
  const [allBlocks, setAllBlocks] = useState<ScheduleBlock[]>([]);

  // Dynamic day range: allows extending infinitely forward and scrolling back to Day 1
  const [pastDaysCount, setPastDaysCount] = useState<number>(1);
  const [futureDaysCount, setFutureDaysCount] = useState<number>(7);

  const [curvePaths, setCurvePaths] = useState<{
    completedPath: string;
    upcomingPath: string;
  }>({
    completedPath: "",
    upcomingPath: "",
  });

  const activeDay = useMemo(() => {
    return getJourneyDayNumber(user?.createdAt);
  }, [user?.createdAt]);

  const rankInfo = useMemo(() => {
    return getRankInfo(calculateRank(daysComplied));
  }, [daysComplied]);

  const nextRank = useMemo(() => {
    return getNextRank(rankInfo.name);
  }, [rankInfo.name]);

  const nextRankTarget = nextRank ? nextRank.streak : rankInfo.streak;
  const progressPct = nextRank
    ? Math.min(100, Math.max(0, Math.round((daysComplied / nextRank.streak) * 100)))
    : 100;

  const startDay = useMemo(() => {
    return Math.max(1, activeDay - pastDaysCount);
  }, [activeDay, pastDaysCount]);

  const endDay = useMemo(() => {
    return activeDay + futureDaysCount;
  }, [activeDay, futureDaysCount]);

  // P0-T11: a whole-table read is a startup cost the visible screen pays
  // for. Only the rendered window's days are needed, and `date` is an
  // indexed field, so read exactly those rows once the range is known.
  // The read re-runs when the window grows (expand buttons) -- rows inside an
  // already-fetched window are unchanged, so this stays correct, and the extra
  // reads happen only on a user tap.
  useEffect(() => {
    if (!user?.createdAt) return;
    let cancelled = false;
    const start = getDateForJourneyDay(startDay, user.createdAt);
    const end = getDateForJourneyDay(endDay, user.createdAt);
    db.scheduleBlocks
      .where("date")
      .between(start, end, true, true)
      .toArray()
      .then((rows) => {
        if (!cancelled) setAllBlocks(rows);
      })
      .catch(() => {
        if (!cancelled) setAllBlocks([]);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.createdAt, startDay, endDay]);

  // Map of completion statistics for every day in range
  const dayStatsMap = useMemo(() => {
    const map: Record<number, DayCompletionStats> = {};
    for (let d = startDay; d <= endDay; d++) {
      const dateStr = getDateForJourneyDay(d, user?.createdAt);
      const blocksForDay = allBlocks.filter((b) => b.date === dateStr);
      map[d] = evaluateDayCompletion(blocksForDay, dateStr, d);
    }
    return map;
  }, [allBlocks, startDay, endDay, user?.createdAt]);

  // Generate nodes from startDay (down to 1) to endDay (extended as user wants)
  const nodes = useMemo(() => {
    const list = [];
    for (let d = startDay; d <= endDay; d++) {
      const isPast = d < activeDay;
      const isCurrent = d === activeDay;
      const isMilestone = d % 7 === 0;

      // Smooth serpentine wave pattern:
      const diff = d - activeDay;
      const cycle = ((diff % 4) + 4) % 4;
      const offset =
        cycle === 0
          ? "translate-x-0"
          : cycle === 1
          ? "-translate-x-10 sm:-translate-x-14"
          : cycle === 2
          ? "translate-x-0"
          : "translate-x-10 sm:translate-x-14";

      list.push({ day: d, isPast, isCurrent, isMilestone, offset });
    }
    return list;
  }, [startDay, endDay, activeDay]);

  // Compute smooth curved SVG paths that pass through the center of every icon
  const updatePath = useCallback(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const containerRect = container.getBoundingClientRect();

    const points: { x: number; y: number; day: number; isPast: boolean; isCurrent: boolean }[] = [];

    nodes.forEach((node) => {
      const el = container.querySelector<HTMLElement>(`[data-journey-node="${node.day}"]`);
      if (el) {
        const r = el.getBoundingClientRect();
        points.push({
          x: r.left + r.width / 2 - containerRect.left,
          y: r.top + r.height / 2 - containerRect.top,
          day: node.day,
          isPast: node.isPast,
          isCurrent: node.isCurrent,
        });
      }
    });

    if (points.length < 2) return;

    // Helper to generate cubic Bezier segment between (p0) and (p1)
    const buildSegment = (p0: { x: number; y: number }, p1: { x: number; y: number }) => {
      const dy = p1.y - p0.y;
      const cp1y = p0.y + dy * 0.5;
      const cp2y = p1.y - dy * 0.5;
      return `C ${p0.x.toFixed(1)} ${cp1y.toFixed(1)}, ${p1.x.toFixed(1)} ${cp2y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    };

    const activeIdx = points.findIndex((p) => p.isCurrent);
    const splitIdx = activeIdx !== -1 ? activeIdx : points.length - 1;

    // Completed path (solid & radiant)
    let compPath = "";
    if (splitIdx > 0) {
      compPath = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
      for (let i = 0; i < splitIdx; i++) {
        compPath += " " + buildSegment(points[i], points[i + 1]);
      }
    }

    // Upcoming path (dashed)
    let upPath = "";
    if (splitIdx < points.length - 1) {
      upPath = `M ${points[splitIdx].x.toFixed(1)} ${points[splitIdx].y.toFixed(1)}`;
      for (let i = splitIdx; i < points.length - 1; i++) {
        upPath += " " + buildSegment(points[i], points[i + 1]);
      }
    }

    setCurvePaths({ completedPath: compPath, upcomingPath: upPath });
  }, [nodes]);

  useEffect(() => {
    updatePath();
    const handleResize = () => updatePath();
    window.addEventListener("resize", handleResize);

    const timer = setTimeout(updatePath, 60);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && containerRef.current) {
      ro = new ResizeObserver(() => updatePath());
      ro.observe(containerRef.current);
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      clearTimeout(timer);
      ro?.disconnect();
    };
  }, [updatePath]);

  // Smooth scroll to Today
  const scrollToToday = useCallback((smooth: boolean = true) => {
    if (todayRef.current) {
      todayRef.current.scrollIntoView({
        behavior: smooth ? "smooth" : "auto",
        block: "center",
      });
    }
  }, []);

  // NOTE: no auto-scroll on mount. The page opens at the top and Today sits
  // near the top of the trail (pastDaysCount = 1), so centring it used to yank
  // the header card off-screen on every arrival.

  // Track if Today is in the user's viewport
  useEffect(() => {
    const target = todayRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsTodayInView(entry.isIntersecting);
      },
      {
        root: null,
        threshold: 0.15,
      }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [nodes]);

  // Extend future days
  const handleExtendJourney = () => {
    setFutureDaysCount((prev) => prev + 7);
  };

  // Load earlier past days (steps of 7 or all the way to 1)
  const handleLoadEarlierDays = () => {
    setPastDaysCount((prev) => prev + 7);
  };

  const handleLoadAllEarlierDays = () => {
    setPastDaysCount(activeDay - 1);
  };

  const handleOpenDaySchedule = (dayNum: number) => {
    const dateStr = getDateForJourneyDay(dayNum, user?.createdAt);
    router.push(`/day-schedule?date=${dateStr}&day=${dayNum}`);
  };

  const getSavedDayName = (dayNum: number, dateStr?: string) => {
    if (typeof window === "undefined") return "";
    try {
      return (
        readString(`odyssey_day_name_day_${dayNum}`) ||
        (dateStr ? readString(`odyssey_day_name_${dateStr}`) : null) ||
        ""
      );
    } catch {
      return "";
    }
  };

  if (showGoals) {
    return <GoalsContent onBack={() => setShowGoals(false)} />;
  }

  return (
    <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-6">
      {/* Odyssey Progress Summary Banner */}
      <div className="item-enter relative overflow-hidden rounded-2xl bg-surface-container p-5 border border-outline/10 shadow-xl space-y-4">
        <div className="absolute -right-12 -top-12 w-40 h-40 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -bottom-12 w-40 h-40 rounded-full bg-secondary-container/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold text-primary px-3 py-1 rounded-md bg-primary/15 border border-primary/30">
              Day {activeDay} Active
            </span>
            <div className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-bold ${isDaysDoneActive(daysComplied) ? "bg-surface-container-high text-amber-400" : "bg-surface-container text-on-surface-variant/70"}`}>
              <Flame className="w-3.5 h-3.5" />
              <span>{getDaysDoneLabel(daysComplied, "long") || "No days done yet"}</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-bold tracking-tight text-on-surface">Odyssey</h2>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container-low text-on-surface text-xs font-mono font-semibold border border-outline/10">
              <span>{rankInfo.badge}</span>
              <span className="text-primary">{rankInfo.name}</span>
            </div>
          </div>

          {/* Rank Progress Gauge - progression measured in days done, not XP */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs font-mono whitespace-nowrap overflow-hidden">
              <span className="truncate">
                <span className="text-on-surface-variant">
                  {nextRank ? `Next: ${nextRank.name} (${nextRank.division})` : "Max Rank Reached"}
                </span>
                <span className="text-primary font-bold">
                  {" "}· {daysComplied} / {nextRankTarget} days ({progressPct}%)
                </span>
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-surface-container-high overflow-hidden border border-outline/10">
              {/* Solid `primary`, and a RECESSIVE track  -  both reversed from
                  what was here, because the old bar read backwards.

                  The track was `surface-container-lowest`, which is #FFFFFF in
                  light mode: a pure-white bar punched across a #F5F0F8 lavender
                  card, so the part of the bar you had NOT earned was the
                  loudest thing on it.

                  And the fill was `from-primary to-primary-container`  - 
                  #6C00FF fading to #EBDDFF, a hair away from that white track.
                  So the progress dissolved into the gap it was supposed to be
                  measured against: at 70% the strongest colour on the bar was
                  the empty 30%, and the earned 70% was the part that vanished.

                  One solid colour, and the only saturated thing on the bar is
                  what you have actually earned. `p-0.5` went too  -  it inset
                  the fill 2px and left a sliver of track between fill and edge. */}
              <div
                className="h-full rounded-full bg-primary shadow-sm shadow-primary/30 transition-all duration-700"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* E8 Goals entry: opens the weekly/monthly/yearly goals page. */}
      <button
        type="button"
        onClick={() => setShowGoals(true)}
        className="w-full flex items-center gap-3 rounded-2xl bg-surface-container-low px-4 py-3 border border-outline/15 text-left shadow-sm cursor-pointer"
      >
        <span className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
          <Target className="w-4 h-4" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold text-on-surface">Goals</span>
          <span className="block text-xs text-on-surface-variant">
            Weekly, monthly and yearly goals
          </span>
        </span>
        <ChevronRight className="w-4 h-4 text-on-surface-variant shrink-0" />
      </button>

      {/* Gamified Winding Journey Road Canvas */}
      <div ref={containerRef} className="relative w-full flex flex-col items-center py-3">
        {/* Fluid Curved Path Background SVG passing through the exact center of every icon (No glow) */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none z-0 overflow-visible"
          fill="none"
        >
          {/* Completed Solid Track */}
          {curvePaths.completedPath && (
            <path
              d={curvePaths.completedPath}
              stroke="var(--journey-completed)"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
            />
          )}

          {/* Upcoming Dashed Track */}
          {curvePaths.upcomingPath && (
            <path
              d={curvePaths.upcomingPath}
              stroke="var(--journey-upcoming)"
              strokeWidth="3"
              strokeDasharray="6 6"
              strokeLinecap="round"
              fill="none"
            />
          )}
        </svg>

        {/* Top Earlier Days Expanders */}
        {startDay > 1 ? (
          <div className="pb-4 flex flex-col items-center z-10 animate-in fade-in duration-200">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleLoadEarlierDays}
                className="px-4 py-2 rounded-lg bg-surface-container-high border border-outline/20 hover:border-primary/50 text-xs font-mono font-semibold text-on-surface hover:text-primary shadow-sm flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
                <span>Earlier Days (+7)</span>
              </button>
              <button
                type="button"
                onClick={handleLoadAllEarlierDays}
                className="px-4 py-2 rounded-lg bg-surface-container-low border border-outline/15 hover:border-primary/40 text-xs font-mono text-on-surface-variant hover:text-primary transition-all active:scale-95 cursor-pointer"
              >
                <span>Back to Day 1</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="pb-4 flex flex-col items-center z-10 animate-in fade-in duration-200">
            <span className="px-3.5 py-1 rounded-md bg-surface-container-low border border-outline/15 text-[11px] font-mono text-on-surface-variant flex items-center gap-1.5 shadow-sm">
              <span>🚀</span>
              <span>Journey Origin • Day 1</span>
            </span>
          </div>
        )}

        {/* Nodes Flow */}
        <div className="w-full flex flex-col items-center space-y-5 z-10">
          {nodes.map((node) => {
            const dateStr = getDateForJourneyDay(node.day, user?.createdAt);
            const dayStat = dayStatsMap[node.day] || evaluateDayCompletion([], dateStr, node.day);
            const customDayName = getSavedDayName(node.day, dateStr);

            if (node.isCurrent) {
              return (
                <div
                  key={node.day}
                  ref={todayRef}
                  className={`relative flex flex-col items-center ${node.offset} transition-transform`}
                >
                  {/* Today's Radiant Pulsing Beacon */}
                  <div className="relative flex items-center justify-center">
                    <div className="absolute w-16 h-16 rounded-full bg-primary/20 animate-ping" />
                    <div className="absolute w-14 h-14 rounded-full bg-primary/30 blur-md" />
                    <button
                      data-journey-node={node.day}
                      type="button"
                      onClick={() => handleOpenDaySchedule(node.day)}
                      className="relative w-12 h-12 rounded-full bg-gradient-to-tr from-primary to-primary-container text-on-primary flex items-center justify-center shadow-lg shadow-primary/40 hover:scale-110 active:scale-95 transition-all cursor-pointer group"
                      title={`Open Today's Schedule (Day ${node.day})`}
                    >
                      <Bolt className="w-6 h-6 fill-current group-hover:scale-110 transition-transform" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenDaySchedule(node.day)}
                    className="mt-2 px-3 py-1 rounded-md bg-primary/15 border border-primary/30 text-primary hover:bg-primary/25 text-xs font-mono font-bold transition-colors cursor-pointer shadow-sm"
                  >
                    {customDayName ? `${customDayName} (Day ${node.day})` : `Day ${node.day} • Today`}
                  </button>
                </div>
              );
            }

            if (node.isPast) {
              // Day completion styling with 100% solid opacity colors
              return (
                <div key={node.day} className={`flex flex-col items-center ${node.offset} transition-transform`}>
                  <button
                    type="button"
                    data-journey-node={node.day}
                    onClick={() => handleOpenDaySchedule(node.day)}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shadow-md hover:scale-110 active:scale-95 transition-all cursor-pointer group hover:ring-2 ${
                      dayStat.status === "fully_completed"
                        ? "font-black border-2 shadow-emerald-500/30 hover:ring-primary/40"
                        : dayStat.status === "planned_unreviewed"
                        ? "bg-amber-500 text-white font-bold border-2 border-amber-400 shadow-amber-500/30 hover:ring-amber-400/40"
                        : dayStat.status === "mostly_reviewed" || dayStat.status === "partially_reviewed"
                        ? "bg-emerald-600 text-white font-bold border-2 border-emerald-400 shadow-emerald-600/30 hover:ring-emerald-400/40"
                        : "bg-surface-container-high border-2 border-outline/30 text-on-surface-variant hover:border-outline/50 hover:text-on-surface hover:ring-outline/40"
                    }`}
                    style={dayStat.status === "fully_completed" ? {
                      backgroundColor: "var(--journey-node-completed-bg)",
                      color: "var(--journey-node-completed-text)",
                      borderColor: "var(--journey-node-completed-border)",
                    } : undefined}
                    title={`Open Day ${node.day} Schedule (${dayStat.status})`}
                  >
                    {dayStat.status === "fully_completed" ? (
                      <Check className="w-5 h-5 stroke-[3] group-hover:scale-110 transition-transform" style={{ color: "var(--journey-node-completed-text)" }} />
                    ) : dayStat.status === "planned_unreviewed" ? (
                      <Clock className="w-4 h-4 text-white group-hover:scale-110 transition-transform" />
                    ) : dayStat.status === "mostly_reviewed" || dayStat.status === "partially_reviewed" ? (
                      <Sparkles className="w-4 h-4 text-white group-hover:scale-110 transition-transform" />
                    ) : (
                      <CircleDot className="w-4 h-4 text-on-surface-variant group-hover:scale-110 transition-transform" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenDaySchedule(node.day)}
                    className={`mt-1 px-2.5 py-0.5 rounded-md text-[11px] font-mono transition-colors cursor-pointer border ${
                      dayStat.status === "fully_completed"
                        ? "bg-surface-container hover:bg-surface-container-high border-outline/20 font-bold"
                        : dayStat.status === "planned_unreviewed"
                        ? "bg-surface-container hover:bg-surface-container-high text-amber-400 border-amber-500/30 font-bold"
                        : dayStat.status === "mostly_reviewed" || dayStat.status === "partially_reviewed"
                        ? "bg-surface-container hover:bg-surface-container-high text-emerald-400 border-emerald-500/30 font-bold"
                        : "bg-surface-container hover:bg-surface-container-high text-on-surface-variant border-outline/10"
                    }`}
                    style={dayStat.status === "fully_completed" ? {
                      color: "var(--journey-completed)",
                      borderColor: "color-mix(in srgb, var(--journey-completed) 30%, transparent)",
                    } : undefined}
                  >
                    {customDayName ? (
                      customDayName
                    ) : dayStat.status === "fully_completed" ? (
                      `Day ${node.day} Completed`
                    ) : dayStat.status === "planned_unreviewed" ? (
                      `Day ${node.day} Needs Review`
                    ) : dayStat.status === "mostly_reviewed" || dayStat.status === "partially_reviewed" ? (
                      `Day ${node.day} (${dayStat.reviewedHours}/${dayStat.plannedHours}h)`
                    ) : (
                      `Day ${node.day} Incomplete`
                    )}
                  </button>
                </div>
              );
            }

            // Upcoming Node
            return (
              <div key={node.day} className={`flex flex-col items-center ${node.offset} transition-transform opacity-100`}>
                <button
                  type="button"
                  data-journey-node={node.day}
                  onClick={() => handleOpenDaySchedule(node.day)}
                  className={`w-10 h-10 rounded-full flex items-center justify-center border-2 hover:scale-110 active:scale-95 transition-all cursor-pointer group hover:ring-2 hover:ring-primary/40 ${
                    node.isMilestone
                      ? "bg-secondary text-on-secondary border-secondary-container shadow-md hover:bg-secondary/90"
                      : "bg-surface-container-high border-outline/30 text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface"
                  }`}
                  title={`Plan Day ${node.day} Schedule`}
                >
                  {node.isMilestone ? (
                    <Gift className="w-5 h-5 text-on-secondary group-hover:scale-110 transition-transform" />
                  ) : (
                    <Lock className="w-4 h-4 text-on-surface-variant group-hover:scale-110 transition-transform" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenDaySchedule(node.day)}
                  className="mt-1 px-2.5 py-0.5 rounded-md bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface text-[11px] font-mono transition-colors cursor-pointer border border-outline/10"
                >
                  {customDayName
                    ? customDayName
                    : node.isMilestone
                    ? `Day ${node.day} Milestone Chest`
                    : `Day ${node.day}`}
                </button>
              </div>
            );
          })}
        </div>

        {/* Expansion Button at Bottom */}
        <div className="pt-10 pb-4 flex flex-col items-center z-10">
          <button
            type="button"
            onClick={handleExtendJourney}
            className="px-5 py-2.5 rounded-lg bg-surface-container-high border border-outline/25 hover:border-primary/50 text-xs sm:text-sm font-mono font-semibold text-on-surface hover:text-primary shadow-lg flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-primary" />
            <span>Extend</span>
            <ChevronDown className="w-4 h-4" />
          </button>
          <span className="text-[10px] font-mono text-on-surface-variant/60 mt-1.5">
            Plan as many days ahead as you want
          </span>
        </div>
      </div>

      {/* Floating Quick Return to Today Button (Visible when scrolled away from Today) */}
      {!isTodayInView && (
        <button
          type="button"
          onClick={() => scrollToToday(true)}
          className="fixed bottom-[var(--app-stack-offset)] right-4 sm:right-6 z-40 flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-surface-container-highest/95 border border-primary/40 shadow-2xl text-primary font-mono text-xs font-bold hover:scale-105 active:scale-95 transition-all duration-300 animate-in fade-in slide-in-from-bottom-4 group cursor-pointer"
          title="Scroll to Today"
        >
          <div className="relative flex items-center justify-center">
            <span className="w-2.5 h-2.5 rounded-full bg-primary/40 animate-ping absolute" />
            <Zap className="w-4 h-4 fill-primary shrink-0" />
          </div>
          <span className="tracking-wide">Go to Today</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-primary/20 text-primary font-bold">
            Day {activeDay}
          </span>
        </button>
      )}
    </div>
  );
}
