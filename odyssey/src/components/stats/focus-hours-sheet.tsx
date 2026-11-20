"use client";

/** E7: the panel the focus card opens. Reuses the Stats day-popup pattern. */

import { X } from "lucide-react";
import { useEscapeDismiss } from "@/lib/hooks/use-escape-dismiss";
import type { FocusBarPoint } from "@/lib/utils/focus-time";
import { FocusHoursBarChart } from "./focus-hours-bar-chart";

interface FocusHoursSheetProps {
  points: FocusBarPoint[];
  onClose: () => void;
}

export function FocusHoursSheet({ points, onClose }: FocusHoursSheetProps) {
  useEscapeDismiss(true, onClose);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm rounded-3xl bg-surface-container-low border border-outline/15 p-5 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-wider block">
              Focus history
            </span>
            <h3 className="text-base font-bold text-on-surface">Measured focus hours</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close focus history"
            className="w-8 h-8 rounded-full bg-surface-container-high hover:bg-surface-container-highest flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <FocusHoursBarChart points={points} />
        <p className="text-[11px] text-on-surface-variant/70">
          Hours come from focus sessions you actually ran, not from scheduled blocks.
        </p>
      </div>
    </div>
  );
}
