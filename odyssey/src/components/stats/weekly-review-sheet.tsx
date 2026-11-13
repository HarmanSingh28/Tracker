"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useSheetDrag, CLOSE_DRAG_PX } from "@/components/common/use-sheet-drag";
import { HabitReviewRow } from "./habit-review-row";
import type { WeeklyReview } from "@/lib/utils/weekly-review";

/**
 * E4 - the weekly review's half-page sheet, draggable.
 *
 * The height is CONTINUOUS and follows the scroll in real time: scrolling or
 * dragging inside the sheet moves the top edge (header included) 1:1 with the
 * gesture, between 60vh and 92vh, with no snap and no per-step animation. The
 * rows take only the travel the height cannot absorb, so sheet and scroll read
 * as one motion. An upward gesture never closes; only the top bar drag past
 * the close threshold, the backdrop and Escape do.
 *
 * The page behind is locked while the sheet is open, so nothing underneath
 * moves either. The gesture plumbing is the shared `useSheetDrag` hook, the
 * same one the habit session modal uses. Rows arrive weakest first.
 */
interface WeeklyReviewSheetProps {
  review: WeeklyReview;
  onClose: () => void;
}

/** Height bounds as a share of the viewport. */
const MIN_VH = 60;
const MAX_VH = 92;
/** The top bar may be pulled down to this height while dragging, as close feedback. */
const PULL_VH = 18;

function percent(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

function pxPerVh(): number {
  return typeof window === "undefined" ? 0 : window.innerHeight / 100;
}

export function WeeklyReviewSheet({ review, onClose }: WeeklyReviewSheetProps) {
  const [vh, setVhState] = useState(MIN_VH);
  // The gesture code reads the live height through this ref: the wheel listener
  // is registered once, so it cannot close over a render-time value.
  const vhRef = useRef(MIN_VH);
  const setVh = (v: number) => {
    vhRef.current = v;
    setVhState(v);
  };
  // True only while settling the one case that deserves animation: a top-bar
  // pull that went below the minimum and was released short of closing. Every
  // gesture-driven change stays unanimated so the height tracks in real time.
  const [settling, setSettling] = useState(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  /** The sheet and list state the running gesture started from. */
  const fromRef = useRef({ vh: MIN_VH, scrollTop: 0, room: 0 });
  const drag = useSheetDrag();

  const captureStart = () => {
    const body = bodyRef.current;
    fromRef.current = {
      vh: vhRef.current,
      scrollTop: body ? body.scrollTop : 0,
      room: body ? Math.max(0, body.scrollHeight - body.clientHeight) : 0,
    };
  };

  // THE gesture mapping, shared by wheel, touch and mouse: travel changes the
  // sheet height first (1:1, so the header moves the moment you scroll), and
  // only what the height cannot absorb goes to the list scroll. Everything is
  // computed absolutely from the start snapshot, so direction reversals and
  // clamped bounds fall out without accumulation errors.
  const applyTravel = (dy: number) => {
    const { vh: startVh, scrollTop, room } = fromRef.current;
    const unit = pxPerVh();
    if (!unit) return;
    const nextVh = Math.min(MAX_VH, Math.max(MIN_VH, startVh - dy / unit));
    const absorbed = (startVh - nextVh) * unit;
    const leftover = dy - absorbed;
    const body = bodyRef.current;
    if (body && leftover !== 0) {
      body.scrollTop = Math.min(room, Math.max(0, scrollTop - leftover));
    }
    setVh(nextVh);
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

  // Wheel goes through the same mapping, but React's onWheel is passive, so a
  // native non-passive listener is needed to stop the browser double-scrolling
  // while the height is absorbing the travel.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      captureStart();
      applyTravel(-e.deltaY);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          drag.dragging ? "select-none" : settling ? "transition-[height] duration-200 ease-out" : ""
        }`}
      >
        {/* Top bar: the grab handle. The sheet follows the pull 1:1 and stays
            where released; past the threshold it closes. No spring-back snap:
            every resting height between the bounds is valid now. */}
        <div
          {...drag.dragProps(() => ({
            upClamp: 0,
            downClamp: 480,
            start: captureStart,
            move: (dy: number) => {
              setSettling(false);
              const unit = pxPerVh();
              if (unit) setVh(Math.min(MAX_VH, Math.max(PULL_VH, fromRef.current.vh - dy / unit)));
              return 0;
            },
            end: (dy: number) => {
              if (dy > CLOSE_DRAG_PX) onClose();
              // A pull that went below the resting height settles back to it;
              // a grab higher up that barely moved stays where it was left.
              else if (dy > 0 && vhRef.current < MIN_VH) {
                setSettling(true);
                setVh(MIN_VH);
              }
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

        {/* Body: scroll here moves the header in real time - the height takes
            the travel first, the rows take the rest. */}
        <div
          ref={bodyRef}
          {...drag.dragProps(() => ({
            upClamp: 0,
            downClamp: 480,
            start: captureStart,
            move: (dy: number) => {
              applyTravel(dy);
              return 0;
            },
            end: () => {},
          }))}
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
