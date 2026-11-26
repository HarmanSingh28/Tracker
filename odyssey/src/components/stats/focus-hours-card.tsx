"use client";

/**
 * E7: the tappable Stats card. Today's measured focus hours are the headline;
 * the smaller line underneath is the current week. The card itself opens the
 * paged daily chart - no separate page, no target.
 */

import { ChevronRight, Timer } from "lucide-react";
import { formatFocusHours } from "@/lib/utils/focus-time";

interface FocusHoursCardProps {
  todayHours: number;
  weekHours: number;
  onOpen: () => void;
}

export function FocusHoursCard({ todayHours, weekHours, onOpen }: FocusHoursCardProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Focus time, open daily chart"
      className="item-enter w-full text-left rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] shadow-sm p-4 sm:p-5 space-y-2 hover:border-primary/30 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
      style={{ animationDelay: "20ms" }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
          <Timer className="w-4 h-4 text-primary shrink-0" />
          Focus time
        </span>
        <ChevronRight className="w-4 h-4 text-on-surface-variant/60 shrink-0" />
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-bold text-on-surface tabular-nums">
          {formatFocusHours(todayHours)}
        </span>
        <span className="text-[11px] font-mono text-on-surface-variant">today</span>
      </div>
      <p className="text-[11px] font-mono text-on-surface-variant/70">
        This week {formatFocusHours(weekHours)}
      </p>
    </button>
  );
}
