"use client";

/** P8F-3: minutes per local hour for one day, from logged sessions. */

export function FocusHourlyChart({ minutes }: { minutes: number[] }) {
  const max = Math.max(1, ...minutes);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[10px] font-mono text-on-surface-variant">
        <span>{max}m</span>
        <span>0m</span>
      </div>
      <div className="relative h-36 rounded-xl bg-surface-container-high/40 border border-outline/[0.06] px-2 pt-2 pb-5">
        <div className="pointer-events-none absolute inset-x-2 top-2 bottom-5 flex items-end gap-[2px]">
          {minutes.map((value, hour) => (
            <div key={hour} className="flex-1 min-w-0 h-full flex items-end justify-center">
              <span
                className="w-full rounded-t-[3px] bg-primary transition-all"
                style={{ height: value > 0 ? `${Math.max(3, (value / max) * 100)}%` : "0%" }}
                title={`${String(hour).padStart(2, "0")}:00, ${value}m`}
              />
            </div>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-x-2 bottom-1 flex gap-[2px]">
          {minutes.map((_, hour) => (
            <span key={hour} className="flex-1 text-center text-[8px] font-mono leading-none text-on-surface-variant/50">
              {hour % 4 === 0 ? String(hour).padStart(2, "0") : ""}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
