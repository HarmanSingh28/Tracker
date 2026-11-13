import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import type { WeeklyReview } from "@/lib/utils/weekly-review";

/**
 * E4 - weekly review card, companion to the HabitCompletionCard.
 *
 * Shows a warm, one-sentence review of the current week: trend arrow, the
 * strongest habit, the habit that needs attention, a suggested action, and a
 * warm closing. Built on top of the same isHabitComplete-derived numbers, so
 * backfilling a past day corrects the review.
 */
interface WeeklyReviewCardProps {
  review: WeeklyReview;
}

const TrendIcon = ({ direction }: { direction: WeeklyReview["trend"] }) => {
  if (direction === "up") return TrendingUp;
  if (direction === "down") return TrendingDown;
  return Minus;
};

const trendTone = (direction: WeeklyReview["trend"]) =>
  direction === "up"
    ? "text-emerald-600 dark:text-emerald-400"
    : direction === "down"
      ? "text-amber-600 dark:text-amber-400"
      : "text-on-surface-variant";

export function WeeklyReviewCard({ review }: WeeklyReviewCardProps) {
  const { trend, strongest, needsAttention, suggestedAction, warmClosing } = review;
  const trendTone =
    trend === "up"
      ? "text-emerald-600 dark:text-emerald-400"
      : trend === "down"
        ? "text-amber-600 dark:text-amber-400"
        : "text-on-surface-variant";
  const TrendIconComponent = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus;

  return (
    <div className="p-3.5 sm:p-4 rounded-2xl bg-surface-container-low/95 border border-outline/[0.08] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
          <TrendingUp className="w-4 h-4 shrink-0" />
          <span>Weekly review</span>
        </div>
        <span className={`inline-flex items-center gap-1 text-[11px] font-mono font-bold ${trendTone}`}>
          <TrendIconComponent className="w-3.5 h-3.5" />
          {trend === "up"
            ? "+1 this week"
            : trend === "down"
              ? "-1 this week"
              : "steady"}
        </span>
      </div>

      <div className="space-y-2">
        {strongest ? (
          <p className="text-sm text-on-surface">
            Strongest habit this week:{" "}
            <span className="font-semibold text-on-surface">{strongest.name}</span>{" "}
            (
            {Math.round(strongest.rate * 100)}
            % of due days)
            .
          </p>
        ) : (
          <p className="text-sm text-on-surface">Keep it up - your habits are small, and small habits win.</p>
        )}

        {needsAttention ? (
          <p className="text-sm text-on-surface">
            {suggestedAction}
          </p>
        ) : (
          <p className="text-sm text-on-surface">
            All your due days came in - that is the win.
          </p>
        )}

        <p className="text-[11px] font-mono text-on-surface-variant italic">
          {warmClosing}
        </p>
      </div>
    </div>
  );
}