"use client";

/** P8F-11: swipeable tabs on the Stats screen. Both screens stay mounted. */

import { useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { StatsContent } from "./stats-content";
import { ReclaimContent } from "./reclaim-content";

type StatsTab = "analytics" | "reclaim";
const TABS: Array<{ id: StatsTab; label: string }> = [
  { id: "analytics", label: "Analytics" },
  { id: "reclaim", label: "Reclaim" },
];

export function StatsTabs() {
  const [tab, setTab] = useState<StatsTab>("analytics");
  const [detailApp, setDetailApp] = useState<string | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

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
    setTab(dx < 0 ? "reclaim" : "analytics");
  };

  return (
    <div className="flex-1 flex flex-col" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {detailApp && tab === "reclaim" && (
        <div className="w-full max-w-xl mx-auto px-4 pt-2">
          <button
            type="button"
            onClick={() => setDetailApp(null)}
            aria-label="Back to usage list"
            className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5 text-on-surface" />
          </button>
        </div>
      )}
      <div className="w-full max-w-xl mx-auto px-4 mt-2">
        <div
          className="flex items-center gap-5 overflow-x-auto py-2 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          role="tablist"
          aria-label="Stats views"
        >
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-base font-semibold cursor-pointer transition-colors ${
                tab === item.id
                  ? "bg-surface-container-high text-primary"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div className={tab === "analytics" ? "flex-1 flex flex-col touch-pan-y" : "hidden"} aria-hidden={tab !== "analytics"}>
        <StatsContent />
      </div>
      <div className={tab === "reclaim" ? "flex-1 flex flex-col touch-pan-y" : "hidden"} aria-hidden={tab !== "reclaim"}>
        <ReclaimContent selected={detailApp} onSelect={setDetailApp} />
      </div>
    </div>
  );
}
