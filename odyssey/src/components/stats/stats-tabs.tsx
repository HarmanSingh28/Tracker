"use client";

/** P8F-11: swipeable Stats tabs with directional slide transitions. */

import { useEffect, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { StatsContent } from "./stats-content";
import { ReclaimContent } from "./reclaim-content";
import { GoalsContent } from "@/components/goals/goals-content";

type StatsTab = "analytics" | "reclaim" | "goals";
const TABS: StatsTab[] = ["analytics", "reclaim", "goals"];

export function StatsTabs() {
  const [tab, setTab] = useState<StatsTab>("analytics");
  const [transition, setTransition] = useState<{ from: StatsTab; to: StatsTab } | null>(null);
  const [detailApp, setDetailApp] = useState<string | null>(null);
  const [detailPhase, setDetailPhase] = useState<"idle" | "open" | "close">("idle");
  const touch = useRef<{ x: number; y: number } | null>(null);
  const timer = useRef<number | null>(null);
  const detailTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    if (detailTimer.current !== null) window.clearTimeout(detailTimer.current);
  }, []);

  const openApp = (id: string) => {
    setDetailPhase("open");
    setDetailApp(id);
    if (detailTimer.current !== null) window.clearTimeout(detailTimer.current);
    detailTimer.current = window.setTimeout(() => {
      setDetailPhase("idle");
      detailTimer.current = null;
    }, 300);
  };
  const closeApp = () => {
    setDetailPhase("close");
    if (detailTimer.current !== null) window.clearTimeout(detailTimer.current);
    detailTimer.current = window.setTimeout(() => {
      setDetailApp(null);
      setDetailPhase("idle");
      detailTimer.current = null;
    }, 300);
  };

  const switchTab = (next: StatsTab) => {
    if (next === tab) return;
    setTransition({ from: tab, to: next });
    setTab(next);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setTransition(null);
      timer.current = null;
    }, 300);
  };

  const onTouchStart = (event: React.TouchEvent) => {
    const point = event.touches[0];
    if (point) touch.current = { x: point.clientX, y: point.clientY };
  };
  const onTouchEnd = (event: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    const point = event.changedTouches[0];
    if (!start || !point) return;
    const dx = point.clientX - start.x;
    const dy = point.clientY - start.y;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
    const idx = TABS.indexOf(tab);
    const nextIdx = dx < 0 ? Math.min(TABS.length - 1, idx + 1) : Math.max(0, idx - 1);
    switchTab(TABS[nextIdx]);
  };

  const panelClass = (id: StatsTab) => {
    if (!transition) return id === tab ? "touch-pan-y" : "hidden";
    const forward = TABS.indexOf(transition.to) > TABS.indexOf(transition.from);
    if (id === transition.from) {
      return `absolute inset-x-0 top-0 z-10 pointer-events-none ${
        forward ? "nav-slide-out-left" : "nav-slide-out-right"
      }`;
    }
    if (id === transition.to) {
      return `touch-pan-y ${forward ? "nav-slide-in-right" : "nav-slide-in-left"}`;
    }
    return "hidden";
  };

  return (
    <div className="flex-1 flex flex-col" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {detailApp && tab === "reclaim" && (
        <div className="w-full max-w-xl mx-auto px-4 pt-2">
          <button
            type="button"
            onClick={closeApp}
            aria-label="Back to usage list"
            className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5 text-on-surface" />
          </button>
        </div>
      )}
      {!(detailApp && tab === "reclaim") && (
        <div className="w-full max-w-xl mx-auto px-4 mt-2">
          <div
            className="flex items-center gap-5 overflow-x-auto py-2 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
            role="tablist"
            aria-label="Stats views"
          >
            {TABS.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => switchTab(id)}
                className={`shrink-0 rounded-md px-3 py-1.5 text-sm font-semibold cursor-pointer transition-colors ${
                  tab === id ? "bg-surface-container-high text-primary" : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {id === "analytics" ? "Analytics" : id === "reclaim" ? "Reclaim" : "Goals"}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="relative flex flex-col overflow-hidden">
        <div className={panelClass("analytics")} aria-hidden={tab !== "analytics"}>
          <StatsContent />
        </div>
        <div className={panelClass("reclaim")} aria-hidden={tab !== "reclaim"}>
          <ReclaimContent selected={detailApp} phase={detailPhase} onSelect={openApp} />
        </div>
        <div className={panelClass("goals")} aria-hidden={tab !== "goals"}>
          <GoalsContent />
        </div>
      </div>
    </div>
  );
}
