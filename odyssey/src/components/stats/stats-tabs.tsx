"use client";

/** P8F-11: swipeable tabs on the Stats screen. Both screens stay mounted. */

import { useRef, useState } from "react";
import { StatsContent } from "./stats-content";
import { ReclaimContent } from "./reclaim-content";

type StatsTab = "analytics" | "reclaim";
const TABS: Array<{ id: StatsTab; label: string }> = [
  { id: "analytics", label: "Analytics" },
  { id: "reclaim", label: "Reclaim" },
];

export function StatsTabs() {
  const [tab, setTab] = useState<StatsTab>("analytics");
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
      <div className="p-1 mx-4 mt-2 rounded-full bg-surface-container grid grid-cols-2 gap-1" role="tablist" aria-label="Stats views">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
              tab === item.id
                ? "bg-primary text-on-primary shadow-sm"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className={tab === "analytics" ? "flex-1 flex flex-col touch-pan-y" : "hidden"} aria-hidden={tab !== "analytics"}>
        <StatsContent />
      </div>
      <div className={tab === "reclaim" ? "flex-1 flex flex-col touch-pan-y" : "hidden"} aria-hidden={tab !== "reclaim"}>
        <ReclaimContent />
      </div>
    </div>
  );
}
