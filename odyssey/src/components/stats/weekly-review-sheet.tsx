"use client";

import { useEffect, useRef, useState } from "react";
import { X, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { useSheetDrag } from "@/components/common/use-sheet-drag";
import type { HabitReview, WeeklyReview } from "@/lib/utils/weekly-review";

/**
 * E4 - the weekly review's half-page sheet, draggable.
 *
 * Two snap heights: collapsed (60vh) and expanded (92vh). An upward swipe on
 * the body expands the sheet; it never closes it. Dragging the top bar down
 * closes from either height, and in the expanded state a downward drag on the
 * body at its scroll top collapses back first. The gesture plumbing is the
 * shared `useSheetDrag` hook, the same one the habit session modal uses.
 *
 * Rows arrive weakest first, so the sheet reads as a work list rather than a
 * report. Same bottom-sheet shape as the profile sheet, so it feels like the
 * rest of the app: rises from the bottom, closes on the backdrop or Escape.
 */
interface WeeklyReviewSheetProps {
  review: WeeklyReview;
  onClose: () => void;
}

/** Drag distances (px) that decide a snap: past these, the gesture wins. */
const CLOSE_DRAG = 80;
const EXPAND_DRAG = 60;
/** Upward travel on the top bar is clamped so the sheet cannot fly away. */
const HANDLE_UP_CLAMP = 48;
/** Downward travel is clamped too; past this it snaps back anyway. */
const HANDLE_DOWN_CLAMP = 480;
/** The body barely moves while collapsed: the lift is a hint, not a lift-off. */
const BODY_HINT_DAMP = 0.25;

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

export function WeeklyReviewSheet({ review, onClose }: WeeklyReviewSheetProps) {
  const [expanded, setExpanded] = useState(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const drag = useSheetDrag();

  // Escape closes, matching every other sheet here. The listener is scoped to
  // the sheet's lifetime so a closed sheet cannot swallow the key.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const atScrollTop = () => (bodyRef.current?.scrollTop ?? 0) <= 0;

  // Wheel mirrors the touch gesture on desktop. Boundary-only so a normal
  // scroll inside the sheet keeps scrolling instead of snapping the height.
  const onBodyWheel = (e: React.WheelEvent) => {
    const body = bodyRef.current;
    if (!body) return;
    const atBottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 1;
    if (!expanded && e.deltaY > 0 && atBottom) setExpanded(true);
    else if (expanded && e.deltaY < 0 && body.scrollTop <= 0) setExpanded(false);
  };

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
        style={{ height: expanded ? "92vh" : "60vh", ...drag.style }}
        className={`relative flex w-full max-w-lg flex-col overflow-hidden rounded-t-[32px] bg-surface-container border border-outline/15 shadow-2xl p-5 animate-in slide-in-from-bottom-6 duration-300 ${
          drag.dragging ? "select-none" : "transition-all ease-out"
        }`}
      >
        {/* The top bar owns both exits: down closes, up expands. touch-none
            keeps the browser from stealing the gesture for its own scroll. */}
        <div
          {...drag.dragProps(() => ({
            upClamp: HANDLE_UP_CLAMP,
            downClamp: HANDLE_DOWN_CLAMP,
            end: (dy: number) => {
              if (dy > CLOSE_DRAG) onClose();
              else if (dy < -EXPAND_DRAG) setExpanded(true);
            },
          }))}
          className="shrink-0 touch-none select-none space-y-2"
        >
          <div className="mx-auto h-1.5 w-12 rounded-full bg-on-surface-variant/30" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3 pt-1">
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
        </div>

        <div
          ref={bodyRef}
          {...drag.dragProps(() => ({
            upClamp: 0,
            downClamp: HANDLE_DOWN_CLAMP,
            move: (dy: number) => {
              // Collapsed: the body cannot scroll yet, so upward travel is the
              // expand gesture and gets a damped lift as feedback.
              if (!expanded) return Math.min(dy * BODY_HINT_DAMP, 0);
              // Expanded at the top: downward travel heads back to collapsed;
              // upward travel belongs to the body's own scroll.
              return atScrollTop() ? Math.max(dy, 0) : 0;
            },
            end: (dy: number) => {
              if (!expanded && dy < -EXPAND_DRAG) setExpanded(true);
              else if (expanded && atScrollTop() && dy > CLOSE_DRAG) setExpanded(false);
            },
          }))}
          onWheel={onBodyWheel}
          className={`mt-3 flex-1 overflow-y-auto overscroll-contain ${
            // Collapsed: the body is a pure gesture zone, so the browser
            // cannot cancel the swipe by starting its own scroll. Expanded:
            // upward travel belongs to the list, so the browser scrolls.
            expanded ? "touch-pan-y" : "touch-none"
          }`}
        >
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

          <p className="text-[10px] font-mono text-on-surface-variant/80 pt-3 mt-2 border-t border-outline/[0.08]">
            Weakest first. Monday start. A backfilled day corrects these numbers.
          </p>
        </div>
      </div>
    </div>
  );
}
