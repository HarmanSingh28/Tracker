"use client";

/**
 * P8F-2. A small, calm duration wheel. One column of tappable values with the
 * selected one centred; no momentum animation, no decorative motion. Values
 * are supplied by the caller, so minutes and hours share the one component.
 */

interface DurationWheelProps {
  label: string;
  values: number[];
  value: number;
  onChange: (value: number) => void;
  suffix: string;
}

export function DurationWheel({ label, values, value, onChange, suffix }: DurationWheelProps) {
  return (
    <div className="flex-1 min-w-0">
      <p className="text-center text-[11px] font-mono text-on-surface-variant mb-2">{label}</p>
      <div
        role="listbox"
        aria-label={label}
        className="h-32 overflow-y-auto snap-y snap-mandatory rounded-xl bg-surface-container-low border border-outline/10 scrollbar-hide"
      >
        {values.map((number) => {
          const selected = number === value;
          return (
            <button
              key={number}
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => onChange(number)}
              className={`w-full h-11 snap-center flex items-center justify-center text-sm tabular-nums transition-colors cursor-pointer ${
                selected
                  ? "bg-primary/10 text-primary font-bold"
                  : "text-on-surface-variant hover:bg-surface-container-high"
              }`}
            >
              {number} {suffix}
            </button>
          );
        })}
      </div>
    </div>
  );
}
