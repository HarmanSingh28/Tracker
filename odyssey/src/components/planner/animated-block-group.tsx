"use client";

import React, { useCallback, useMemo } from "react";
import { type ScheduleBlock } from "@/lib/db";
import { getPlannerCatStyle } from "@/lib/utils/planner-category-style";
import { calculateBlockHeight } from "@/lib/utils/planner-block-time";
import { CheckCircle2, XCircle, Circle } from "lucide-react";

interface MergedBlockSlot {
  hour: number;
  startTime: string;
  endTime: string;
  category: string;
  title: string;
  isCustom: boolean;
  status: string;
  block: ScheduleBlock | null;
}

export interface AnimatedBlockGroupProps {
  group: {
    id: string;
    type: string;
    isCustom: boolean;
    startHour: number;
    endHour: number;
    startMin: number;
    endMin: number;
    hours: number[];
    slots: MergedBlockSlot[];
    title: string;
    category: string;
    primaryBlock?: ScheduleBlock | null;
    status: string;
  };
  isRecentlySaved: boolean;
  onOpenHour: (hour: number, block: ScheduleBlock | null, endHour: number) => void;
  onToggleStatus: (
    e: React.MouseEvent,
    hour: number,
    block: ScheduleBlock | null,
    status?: string
  ) => void;
  selectedDate: string;
  todayStr: string;
  currentHour: number;
  canReview: boolean;
  /** D1/ADR 0009: Deep Focus groups' category icon opens the focus session. */
  onOpenFocus?: (block: ScheduleBlock) => void;
}

/**
 * C2 merged-block card -- a multi-hour plan rendered as ONE proportionally
 * sized card instead of one stacked card per hour.
 *
 * Sizing (`calculateBlockHeight` in planner-block-time.ts): the owner-chosen
 * logarithmic saturation curve -- 45px floor at 5min, 60px at 1h, capped at
 * 90px (150%) from 24h. Growth is gradual BY DESIGN: a 3h block is only ~11px
 * taller than a 1h block.
 *
 * Height is memoized per group span and only recalculates when hours change.
 *
 * Animation, all CSS, no state machinery:
 * - A change while the element persists (absorbing the next hour on save)
 *   animates the height through the inline `transition`.
 * - `mergeIn` plays on mount (a merge that absorbed the PREVIOUS hour builds a
 *   new group id, so the element remounts instead of transitioning), and
 *   `mergeFlash` sweeps while the save/move highlight is up. Both keyframes are
 *   declared under `prefers-reduced-motion: no-preference`, so under reduced
 *   motion they resolve to nothing.
 */
export function AnimatedBlockGroup({
  group,
  isRecentlySaved,
  onOpenHour,
  onToggleStatus,
  selectedDate,
  todayStr,
  currentHour,
  canReview,
  onOpenFocus,
}: AnimatedBlockGroupProps) {
  // Memoize: only recompute height when minute-level span changes, not on
  // every render. A wrap past midnight (22:00 → 06:00) counts as its two
  // segments (480 min); a raw end − start would go negative and floor the
  // longest block to the shortest card.
  const durationMinutes =
    group.endMin >= group.startMin
      ? group.endMin - group.startMin
      : 1440 - group.startMin + group.endMin;
  const proportionalHeight = useMemo(
    () => calculateBlockHeight(durationMinutes),
    [group.startMin, group.endMin],
  );

  // Format minutes-since-midnight as HH:MM, keeping the planner's `24:00`
  // convention for the end of the day (a raw % 1440 would render it 00:00).
  const formatMin = (min: number) => {
    if (min >= 1440) return "24:00";
    const h = Math.floor(min / 60);
    const m = min % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  };

  const cat = getPlannerCatStyle(group.category, group.isCustom);
  const CatIcon = cat.Icon;

  const isCurrent =
    selectedDate === todayStr &&
    currentHour >= group.startHour &&
    currentHour < group.endHour;

  // Overall status across the covered hours, for the 3-state toggle icon.
  const completedCount = group.slots.filter((s) => s.status === "completed").length;
  const missedCount = group.slots.filter((s) => s.status === "missed").length;
  const totalSlots = group.slots.length;
  const overallStatus =
    completedCount === totalSlots
      ? "completed"
      : missedCount === totalSlots
      ? "missed"
      : completedCount > 0
      ? "partial"
      : "pending";

  const primaryBlock = group.primaryBlock || group.slots[0]?.block || null;

  const handleClick = useCallback(() => {
    onOpenHour(group.startHour, primaryBlock, group.endHour);
  }, [onOpenHour, group.startHour, group.endHour, primaryBlock]);

  const handleStatusClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      const firstSlot = group.slots[0];
      if (firstSlot) {
        onToggleStatus(e, firstSlot.hour, firstSlot.block, firstSlot.status);
      }
    },
    [onToggleStatus, group.slots]
  );

  return (
    <div
      data-hour={group.startHour}
      onClick={handleClick}
      className={`merge-in relative flex items-center gap-3 p-3 rounded-2xl cursor-pointer select-none touch-pan-y [-webkit-touch-callout:none] border border-l-4 ${cat.leftBorder} ${cat.cardBorder} ${cat.cardBg} my-1 shadow-sm ${
        isRecentlySaved
          ? "ring-2 ring-primary border-primary shadow-[0_0_24px_rgba(108,0,255,0.35)]"
          : isCurrent
          ? "ring-2 ring-primary border-primary shadow-[0_0_24px_rgba(108,0,255,0.22)] bg-surface-container-low relative z-20"
          : ""
      }`}
      style={{
        height: `${proportionalHeight}px`,
        transition:
          "height 400ms cubic-bezier(0.34, 1.2, 0.64, 1), box-shadow 300ms ease",
        overflow: "hidden",
      }}
    >
      {/* Light sweep while the save/move highlight is up (also covers a save
          that merged neighbours: that path always sets recentlySaved). */}
      {isRecentlySaved && (
        <div className="merge-flash absolute inset-0 rounded-2xl pointer-events-none z-10" />
      )}

      {/* Time range badge: start → end of the merged span */}
      <div className="flex flex-col items-center justify-center shrink-0 w-12 text-center">
        <span
          className={`text-xs font-mono font-bold leading-tight ${
            isCurrent ? "text-primary font-extrabold" : "text-on-surface"
          }`}
        >
          {formatMin(group.startMin)}
        </span>
        <span className="text-[10px] font-mono text-on-surface-variant/60 leading-tight">
          {formatMin(group.endMin)}
        </span>
      </div>

      {/* Category icon. For a Deep Focus (`work`) group the glyph opens the
          focus session for the group's primary block (D1/ADR 0009) — a 2-hour
          Deep Work card is exactly the case this feature exists for. */}
      <div className="relative shrink-0">
        {isCurrent && (
          <span className="absolute -inset-1 rounded-2xl bg-primary/20 animate-pulse pointer-events-none" />
        )}
        {group.category === "work" && group.primaryBlock && onOpenFocus ? (
          <button
            type="button"
            // onPointerDown: touch/pen/mouse entry + keeps the card's gesture
            // handlers from arming; preventDefault suppresses the synthetic
            // touch click so the session does not open twice.
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onOpenFocus(group.primaryBlock as ScheduleBlock);
            }}
            // onClick: stops this tap from bubbling into the card's handleClick,
            // which would otherwise open the block editor on top of the session.
            // Also the keyboard/AT activation path (Enter/Space fire click only,
            // detail 0 — pointerdown + pointerup + click has detail ≥ 1).
            onClick={(e) => {
              e.stopPropagation();
              if (e.detail === 0) onOpenFocus(group.primaryBlock as ScheduleBlock);
            }}
            onKeyDown={(e) => e.stopPropagation()}
            title="Open focus session for this block"
            className={`relative w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${cat.badgeBg} shadow-inner cursor-pointer hover:brightness-110 active:scale-95 transition-all`}
          >
            <CatIcon className="w-4 h-4" />
          </button>
        ) : (
          <div
            className={`relative w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${cat.badgeBg} shadow-inner`}
          >
            <CatIcon className="w-4 h-4" />
          </div>
        )}
      </div>

      {/* Title, category and live duration */}
      <div className="flex-1 min-w-0 overflow-hidden">
        <div className="flex items-center gap-2">
          <h4
            className={`text-sm font-semibold break-words whitespace-normal leading-snug ${
              isCurrent ? "text-on-surface font-bold" : "text-on-surface"
            }`}
          >
            {group.title || cat.label}
          </h4>
        </div>
        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] font-mono whitespace-nowrap">
          <span className={`font-semibold shrink-0 ${cat.color}`}>{cat.label}</span>
          {totalSlots > 0 && completedCount > 0 && completedCount < totalSlots && (
            <>
              <span className="text-on-surface-variant/30 shrink-0">&bull;</span>
              <span className="text-emerald-500 dark:text-emerald-400 shrink-0">
                {completedCount}/{totalSlots}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Status toggle */}
      <div className="flex items-center gap-1 shrink-0">
        {overallStatus === "completed" ? (
          <button
            type="button"
            disabled={!canReview}
            onClick={handleStatusClick}
            title="Completed (tap to mark missed)"
            className={`w-8 h-8 rounded-full flex items-center justify-center text-emerald-500 transition-all dark:text-emerald-400 ${canReview ? "hover:bg-emerald-500/15 active:scale-95 cursor-pointer" : "opacity-40 cursor-not-allowed"}`}
          >
            <CheckCircle2 className="w-5 h-5 shadow-[0_0_12px_rgba(52,211,153,0.4)]" />
          </button>
          ) : overallStatus === "missed" ? (
            <button
              type="button"
              disabled={!canReview}
              onClick={handleStatusClick}
              title="Missed (tap to reset)"
              className={`w-8 h-8 rounded-full flex items-center justify-center text-rose-500 transition-all dark:text-rose-400 ${canReview ? "hover:bg-rose-500/15 active:scale-95 cursor-pointer" : "opacity-40 cursor-not-allowed"}`}
          >
            <XCircle className="w-5 h-5 shadow-[0_0_12px_rgba(244,63,94,0.4)]" />
          </button>
          ) : !canReview ? (
            <button
              type="button"
              disabled
              onClick={handleStatusClick}
              title="Block cannot be reviewed until its end time"
            className="w-7 h-7 rounded-full border border-outline/[0.08] text-on-surface-variant/20 flex items-center justify-center opacity-30 cursor-not-allowed"
          >
            <Circle className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStatusClick}
            title="Unreviewed (tap to mark completed)"
            className="w-7 h-7 rounded-full border border-outline/25 hover:border-emerald-500 hover:text-emerald-600 text-on-surface-variant/50 flex items-center justify-center transition-colors cursor-pointer dark:border-outline/20 dark:hover:border-emerald-400 dark:hover:text-emerald-400 dark:text-on-surface-variant/40"
          >
            <Circle className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
