"use client";

import { TrendingUp, TrendingDown, Minus, CalendarCheck, ChevronRight } from "lucide-react";
import type { WeeklyReview } from "@/lib/utils/weekly-review";

/**
 * E4 - weekly review card, companion to the HabitCompletionCard.
 *
 * Three content lines, each one something the user can act on: where the week
 * stands, the single thing to do next, and the shape of the week. Tapping it
 * opens the half-page sheet with one row per habit.
 *
 * Built on the same isHabitComplete-derived numbers as the comparison card, so
 * backfilling a past day corrects the review.
 */
interface WeeklyReviewCardProps {
  review: WeeklyReview;
  onOpen: () => void;
}

function percent(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

export function WeeklyReviewCard({ review, onOpen }: WeeklyReviewCardProps) {
  const { trend, deltaPp, currentRate, previousRate, suggestedAction } = review;

  const TrendIcon = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus;
  const tone =
    trend === "up"
      ? "text-emerald-600 dark:text-emerald-400"
      : trend === "down"
        ? "text-amber-600 dark:text-amber-400"
        : "text-on-surface-variant";

  const count = review.habits.length;
  const detailLabel = count === 0 ? "No habits due yet" : `Review ${count} habit${count === 1 ? "" : "s"}`;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${detailLabel}, open weekly review`}
      className="w-full text-left p-3.5 sm:p-4 rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] space-y-1.5 hover:border-primary/30 transition-colors cursor-pointer item-enter"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
          <CalendarCheck className="w-4 h-4 shrink-0" />
          <span>Weekly review</span>
        </div>
        <span className={`inline-flex items-center gap-1 text-[11px] font-mono font-bold ${tone}`}>
          <TrendIcon className="w-3.5 h-3.5" aria-hidden="true" />
          {percent(currentRate)}
          <ChevronRight className="w-3.5 h-3.5 text-on-surface-variant" aria-hidden="true" />
        </span>
      </div>

      {/* Line one: the headline number against the same days last week. */}
      <p className="text-[11px] font-mono text-on-surface-variant truncate">
        {percent(currentRate)} this week against {percent(previousRate)} last week
        {deltaPp !== 0 && (
          <span className={tone}>
            {" "}· {deltaPp > 0 ? "+" : ""}
            {deltaPp} pts
          </span>
        )}
      </p>

      {/* Line two: the one thing to do next, naming the habit to work on. */}
      <p className="text-xs text-on-surface leading-snug">{suggestedAction}</p>

      {/* Line three: the week's shape, so a good day is visible as well. */}
      <p className="text-[11px] font-mono text-on-surface-variant truncate">
        {review.perfectDays > 0 && (
          <>
            {review.perfectDays} perfect day{review.perfectDays === 1 ? "" : "s"}
            {(review.missedDays > 0 || review.bestWeekday) && " · "}
          </>
        )}
        {review.missedDays > 0 && (
          <>
            {review.missedDays} to make up
            {review.bestWeekday && " · "}
          </>
        )}
        {review.bestWeekday && <>best on {review.bestWeekday.name}</>}
      </p>
    </button>
  );
}
