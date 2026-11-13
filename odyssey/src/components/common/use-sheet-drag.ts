"use client";

/**
 * Shared drag gesture for bottom sheets.
 *
 * Two sheets need the same vocabulary: drag the top bar down and the sheet
 * closes, drag it up and it grows where there is a bigger snap to grow into.
 * This owns the plumbing only (window listeners, clamps, pointer cancel, and
 * the 1:1 transform the caller draws while dragging). Callers supply a policy
 * describing what a gesture means for them.
 *
 * Pointer Events rather than the touch/mouse pair the habit cards use: a sheet
 * drag must survive the finger leaving the sheet's edge, and `touch-none` on
 * the zone is what stops the browser from scrolling instead. A zone that holds
 * scrollable content cannot take `touch-none`, so it damps upward travel in
 * `move` and lets `pointercancel` end the gesture when the browser wins.
 *
 * The window listeners are attached inside pointer-down, not in an effect
 * keyed on the drag state: a fast flick can deliver its first pointermove
 * before the state update has committed, and an effect would swallow it.
 */

import { useState } from "react";

/** Live drag offset in px, or null when no drag is in progress. */
export type SheetDragOffset = number | null;

/** Drag distance (px) past which a downward drag on the top bar closes. */
export const CLOSE_DRAG_PX = 80;

export interface SheetDragPolicy {
  /** How far the sheet may travel upward during the drag (px). */
  upClamp: number;
  /** How far it may travel downward (px). */
  downClamp: number;
  /** Offset to draw for raw travel `dy`; defaults to a plain clamp. */
  move?: (dy: number) => number;
  /** Runs at pointer-down, before the first move: capture the starting state. */
  start?: () => void;
  /** Release. Receives raw travel, so thresholds match the finger. */
  end: (dy: number) => void;
}

export function useSheetDrag() {
  const [offsetY, setOffsetY] = useState<SheetDragOffset>(null);

  const dragging = offsetY !== null;

  const begin = (e: React.PointerEvent, policy: SheetDragPolicy) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const startY = e.clientY;
    policy.start?.();

    const onMove = (ev: PointerEvent) => {
      const dy = ev.clientY - startY;
      setOffsetY(
        policy.move
          ? policy.move(dy)
          : Math.min(Math.max(dy, -policy.upClamp), policy.downClamp),
      );
    };

    const stop = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      setOffsetY(null);
    };

    const onUp = (ev: PointerEvent) => {
      const dy = ev.clientY - startY;
      stop();
      policy.end(dy);
    };

    // The browser took the gesture over (it started scrolling the zone).
    const onCancel = () => stop();

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    setOffsetY(0);
  };

  /**
   * Spread onto a drag zone. The policy is built when the gesture starts, so
   * its handlers always see the state of the render they came from.
   */
  const dragProps = (build: () => SheetDragPolicy) => ({
    onPointerDown: (e: React.PointerEvent) => begin(e, build()),
  });

  return {
    /** Spread onto the sheet root. */
    style: { transform: offsetY === null ? undefined : `translateY(${offsetY}px)` },
    /** True while a drag is live; suspend the snap transition then. */
    dragging,
    dragProps,
  };
}
