"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useSheetDrag, CLOSE_DRAG_PX } from "@/components/common/use-sheet-drag";
import { HabitReviewRow } from "./habit-review-row";
import type { WeeklyReview } from "@/lib/utils/weekly-review";

/**
 * E4 - the weekly review's half-page sheet, draggable.
 *
 * The height is CONTINUOUS, never a jump between two states: it follows the
 * finger or the wheel 1:1 between 60vh and 92vh and stays where it is let go.
 * Scrolling or dragging up grows it, down shrinks it, and an upward gesture
 * never closes it. Only the top bar drag (past the close threshold), the
 * backdrop and Escape close it.
 *
 * The body is one gesture doing two jobs: it scrolls the rows, and travel left
 * over at either end resizes the sheet, so the list and the sheet edge move as
 * one motion. The page behind is locked, so nothing underneath moves either.
 *
 * Rows arrive weakest first, so the sheet reads as a work list rather than a
 * report. Same bottom-sheet shape as the profile sheet.
 */
interface WeeklyReviewSheetProps {
  review: WeeklyReview;
  onClose: () => void;
}

/** Height bounds as a share of the viewport. */
const MIN_VH = 60;
const MAX_VH = 92;
/** The top bar may be pulled this far while dragging, as close feedback. */
const PULL_VH = 18;

function percent(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

function pxPerVh(): number {
  return typeof window === "undefined" ? 0 : window.innerHeight / 100;
}

export function WeeklyReviewSheet({ review, onClose }: WeeklyReviewSheetProps) {
  const [vh, setVh] = useState(MIN_VH);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  /** Where the list sat when the gesture began; travel is measured from here. */
  const fromRef = useRef({ vh: MIN_VH, scrollTop: 0, room: 0 });
  const drag = useSheetDrag();

  // Recall the start of the gesture. The drag library reports total travel,
  // so every height is computed from this snapshot rather than accumulated.
  const captureStart = () => {
    const body = bodyRef.current;
    fromRef.current = {
      vh,
      scrollTop: body ? body.scrollTop : 0,
      room: body ? Math.max(0, body.scrollHeight - body.clientHeight) : 0,
    };
  };

  // Escape closes, matching every other sheet here.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Nothing behind the sheet may move while it is open. Both elements: mobile
  // Safari scrolls the document through html, other engines through body.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prev = [html.style.overflow, body.style.overflow, body.style.overscrollBehavior];
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    return () => {
      html.style.overflow = prev[0];
      body.style.overflow = prev[1];
      body.style.overscrollBehavior = prev[2];
    };
  }, []);

  // Wheel: the list scrolls normally, and travel past either end resizes the
  // sheet instead of being swallowed, so the two read as one motion.
  const onBodyWheel = (e: React.WheelEvent) => {
    const body = bodyRef.current;
    if (!body) return;
    const unit = pxPerVh();
    if (!unit) return;
    const atTop = body.scrollTop <= 0;
    const atBottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 1;
    if (e.deltaY > 0 && atBottom) setVh((v) => Math.min(MAX_VH, v + e.deltaY / unit));
    else if (e.deltaY < 0 && atTop) setVh((v) => Math.max(MIN_VH, v + e.deltaY / unit));
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex touch-none items-end justify-center overflow-hidden bg-surface-container-lowest/85 animate-in fade-in duration-200"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="weekly-review-sheet-title"
        onClick={(e) => e.stopPropagation()}
        style={{ height: `${vh}vh` }}
        className={`relative flex w-full max-w-lg flex-col overflow-hidden rounded-t-[32px] bg-surface-container border border-outline/15 shadow-2xl p-5 ${
          drag.dragging ? "select-none" : "transition-[height] duration-150 ease-out"
        }`}
      >
        {/* Top bar: the grab handle. Pulling it down lowers the sheet with the
            finger; letting go springs back, or closes once it is past the
            threshold, so the sheet is never stranded halfway. */}
        <div
          {...drag.dragProps(() => ({
            upClamp: 0,
            downClamp: 480,
            start: captureStart,
            move: (dy: number) => {
              const unit = pxPerVh();
              if (unit) setVh(Math.min(MAX_VH, Math.max(PULL_VH, fromRef.current.vh - dy / unit)));
              return 0;
            },
            end: (dy: number) => {
              if (dy > CLOSE_DRAG_PX) onClose();
              // Only a pull that went below the resting height springs back;
              // a grab at 92vh that barely moved stays where it was.
              else setVh((v) => Math.max(MIN_VH, v));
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

        {/* Body: the rows take the travel first, the sheet grows with the rest. */}
        <div
          ref={bodyRef}
          {...drag.dragProps(() => ({
            upClamp: 0,
            downClamp: 480,
            start: captureStart,
            move: (dy: number) => {
              const { vh: startVh, scrollTop, room } = fromRef.current;
              const body = bodyRef.current;
              // Where the list should sit after this much travel, and how much
              // of the travel that absorbed. Both come from the pointer, so
              // the browser never pans underneath at the same time.
              const wanted = Math.min(room, Math.max(0, scrollTop - dy));
              const eaten = scrollTop - wanted;
              if (body) body.scrollTop = wanted;
              const rest = dy - eaten;
              const unit = pxPerVh();
              if (rest !== 0 && unit) {
                setVh(Math.min(MAX_VH, Math.max(MIN_VH, startVh - rest / unit)));
              } else if (unit) {
                setVh(Math.min(MAX_VH, Math.max(MIN_VH, startVh)));
              }
              return 0;
            },
            end: () => {},
          }))}
          onWheel={onBodyWheel}
          className="mt-3 flex-1 touch-none overflow-y-auto overscroll-contain"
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
