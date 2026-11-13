"use client";

import { useEffect } from "react";
import { X, TrendingUp, TrendingDown, Minus } from "lucide-react";
import type { HabitReview, WeeklyReview } from "@/lib/utils/weekly-review";

/**
 * E4 - the weekly review's half-page sheet.
 *
 * One row per habit, at most two lines each: the numbers and a trend arrow,
 * then the one action that changes them. Rows arrive weakest first, so the
 * sheet reads as a work list rather than a report.
 *
 * Same bottom-sheet shape as the profile sheet, so it feels like the rest of
 * the app: rises from the bottom, closes on the backdrop or Escape.
 */
interface WeeklyReviewSheetProps {
  review: WeeklyReview;
  onClose: () => void;
}

function percent(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

function trendClass(trend: HabitReview["trend"]): string {
  if (trend === "up") return "text-emerald-600 dark:text-emerald-400";
  if (trend === "down") return "text-amber-600 dark:text-amber-400";
  return "text-on-surface-variant";
}

function TrendIcon({ trend }: { trend: HabitReview["trend"] }) {
  if (trend === "up") return <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />;
  if (trend === "down") return <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />;
  return <Minus className="w-3.5 h-3.5" aria-hidden="true" />;
}

/** One habit: line one is the numbers, line two is what to do about them. */
function HabitReviewRow({ review }: { review: HabitReview }) {
  return (
    <li className="p-3 rounded-2xl bg-surface-container border border-outline/[0.06] space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-on-surface truncate">{review.name}</span>
        <span className={`inline-flex items-center gap-1 text-[11px] font-mono font-bold shrink-0 ${trendClass(review.trend)}`}>
          <TrendIcon trend={review.trend} />
          {review.done}/{review.due} · {percent(review.rate)}
        </span>
      </div>
      <p className="text-[11px] font-mono text-on-surface-variant leading-snug">{review.note}</p>
    </li>
  );
}

export function WeeklyReviewSheet({ review, onClose }: WeeklyReviewSheetProps) {
  // Escape closes, matching every other sheet here. The listener is scoped to
  // the sheet's lifetime so a closed sheet cannot swallow the key.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-surface-container-lowest/85 animate-in fade-in duration-200"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="weekly-review-sheet-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[60vh] overflow-y-auto rounded-t-[32px] bg-surface-container border border-outline/15 p-5 space-y-3 animate-in slide-in-from-bottom-6 duration-300"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-wider block">
              Weekly review
            </span>
            <h2 id="weekly-review-sheet-title" className="text-base font-bold text-on-surface">
              {percent(review.currentRate)} this week, {percent(review.previousRate)} last week
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close weekly review"
            className="w-8 h-8 rounded-full bg-surface-container-high hover:bg-surface-container-highest flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {review.habits.length === 0 ? (
          <p className="text-sm text-on-surface-variant py-4 text-center">
            No habits were due this week yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {review.habits.map((h) => (
              <HabitReviewRow key={h.id} review={h} />
            ))}
          </ul>
        )}

        <p className="text-[10px] font-mono text-on-surface-variant/80 pt-1 border-t border-outline/[0.08]">
          Weakest first. Monday start. A backfilled day corrects these numbers.
        </p>
      </div>
    </div>
  );
}
