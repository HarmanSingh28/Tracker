"use client";

import { hourlyReelBars, topReelApps } from "@/lib/utils/android-bridge";

/** P8F-3: hourly reels histogram and top short-video apps for today. */
export function ReelsProgress({
  byApp,
  byHour,
}: {
  byApp: Record<string, number>;
  byHour: Record<string, number>;
}) {
  const bars = hourlyReelBars(byHour);
  const apps = topReelApps(byApp);
  const maxBar = Math.max(0, ...bars.map((b) => b.count));

  if (maxBar === 0 && apps.length === 0) {
    return null;
  }

  return (
    <div className="rounded-xl bg-surface-container-lowest shadow-sm px-4 py-3 space-y-3">
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs font-semibold text-on-surface">Reels by hour</p>
          <span className="text-[10px] font-mono text-on-surface-variant">est. today</span>
        </div>
        <div className="h-14 flex items-end gap-[2px]" aria-label="Hourly reels histogram">
          {bars.map((bar) => (
            <div
              key={bar.hour}
              title={`${bar.hour}:00 · ~${bar.count} est.`}
              className="flex-1 h-full flex items-end"
            >
              <span
                className={`w-full rounded-t-[2px] ${bar.count > 0 ? "bg-primary" : "bg-surface-container-high"}`}
                style={{ height: bar.count > 0 ? `${Math.max(12, Math.round((bar.count / maxBar) * 100))}%` : "4%" }}
              />
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[9px] font-mono text-on-surface-variant/70 mt-1">
          <span>0h</span>
          <span>6h</span>
          <span>12h</span>
          <span>18h</span>
          <span>23h</span>
        </div>
      </div>

      {apps.length > 0 && (
        <div className="pt-2 border-t border-outline/10 space-y-1.5">
          <p className="text-xs font-semibold text-on-surface">Top apps</p>
          <div className="space-y-1">
            {apps.map((app) => (
              <div key={app.label} className="flex items-center justify-between text-xs">
                <span className="text-on-surface">{app.label}</span>
                <span className="font-mono text-on-surface-variant tabular-nums">~{app.count} est.</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
