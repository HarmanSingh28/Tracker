"use client";

import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import type { HabitReview } from "@/lib/utils/weekly-review";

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
export function HabitReviewRow({ review }: { review: HabitReview }) {
  return (
    <li className="p-3 rounded-2xl bg-surface-container border border-outline/[0.06] space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-on-surface truncate">{review.name}</span>
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-mono font-bold shrink-0 ${trendClass(review.trend)}`}
        >
          <TrendIcon trend={review.trend} />
          {review.done}/{review.due} · {percent(review.rate)}
        </span>
      </div>
      <p className="text-[11px] font-mono text-on-surface-variant leading-snug">{review.note}</p>
    </li>
  );
}
