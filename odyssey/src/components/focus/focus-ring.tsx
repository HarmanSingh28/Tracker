"use client";

/** P8F-2: the 204px focus progress ring with centre readout (Stitch layout). */
export function FocusRing({
  progress,
  label,
  unit,
  caption,
  compact,
  children,
}: {
  progress: number;
  label: string;
  unit?: string;
  caption?: string;
  compact?: boolean;
  children?: React.ReactNode;
}) {
  const radius = compact ? 72 : 86;
  const circumference = 2 * Math.PI * radius;
  const clamped = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const offset = circumference * (1 - clamped);
  const size = compact ? 170 : 204;
  return (
    <div
      className="relative mx-auto"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}${unit ?? ""}${caption ? ` ${caption}` : ""}`}
    >
      <svg viewBox={compact ? "0 0 170 170" : "0 0 200 200"} className="w-full h-full -rotate-90" aria-hidden="true">
        <circle
          cx={compact ? 85 : 100}
          cy={compact ? 85 : 100}
          r={radius}
          fill="none"
          stroke="var(--surface-container-high)"
          strokeWidth={compact ? 12 : 8}
        />
        <circle
          cx={compact ? 85 : 100}
          cy={compact ? 85 : 100}
          r={radius}
          fill="none"
          stroke="var(--primary)"
          strokeWidth={compact ? 12 : 8}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none">
        {children ?? (
          <>
            <span className={`${compact ? "text-3xl" : "text-4xl"} font-extrabold leading-none tracking-tight text-on-surface tabular-nums`}>
              {label}
              {unit ? <span className="ml-0.5 text-lg font-semibold text-secondary">{unit}</span> : null}
            </span>
            {caption ? <span className="mt-1.5 text-[11px] font-medium tracking-wide text-on-surface-variant">{caption}</span> : null}
          </>
        )}
      </div>
    </div>
  );
}
