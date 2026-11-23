"use client";

/**
 * P8F-2 rebuild: a centred wheel column.
 *
 * Five rows are always present. The middle row is the selection and sits inside
 * a highlight band; rows above and below fade and scale away. Tapping any row
 * selects it (a scroll wheel would need momentum the repo deliberately avoids).
 * No raw colour: every value comes from a globals.css token.
 */

interface WheelColumnProps {
  label: string;
  values: number[];
  value: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
  highlight?: boolean;
}

export function WheelColumn({ label, values, value, onChange, format, highlight }: WheelColumnProps) {
  const index = Math.max(0, values.indexOf(value));
  const render = (position: number) => {
    const i = index + position;
    if (i < 0 || i >= values.length) return null;
    const option = values[i];
    const selected = position === 0;
    const distance = Math.abs(position);
    const opacity = selected ? 1 : distance === 1 ? 0.5 : 0.25;
    const scale = selected ? 1 : distance === 1 ? 0.94 : 0.86;
    return (
      <button
        key={option}
        type="button"
        role="option"
        aria-selected={selected}
        aria-label={`${label} ${format ? format(option) : option}`}
        onClick={() => onChange(option)}
        style={{ opacity, transform: `scale(${scale})` }}
        className={`h-11 shrink-0 flex items-center justify-center text-center tabular-nums transition-all duration-150 cursor-pointer ${
          selected
            ? `text-xl font-bold ${highlight ? "text-primary" : "text-on-surface"}`
            : "text-base text-on-surface-variant hover:opacity-80"
        }`}
      >
        {format ? format(option) : option}
      </button>
    );
  };

  return (
    <div className="flex-1 min-w-0">
      <p className="text-center text-[10px] font-mono uppercase tracking-widest text-on-surface-variant mb-1">
        {label}
      </p>
      <div className="relative h-44 overflow-hidden flex flex-col items-center justify-center">
        {/* selection band */}
        <div className="absolute inset-x-1 top-1/2 -translate-y-1/2 h-11 rounded-xl bg-surface-container-high/80 pointer-events-none z-0" />
        {/* fade masks so clipped neighbours do not end in a hard cut */}
        <div className="absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-surface-container-low to-transparent z-20 pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-surface-container-low to-transparent z-20 pointer-events-none" />
        <div className="relative z-10 flex flex-col items-center">
          {render(-2)}
          {render(-1)}
          {render(0)}
          {render(1)}
          {render(2)}
        </div>
      </div>
    </div>
  );
}

interface ChipRowProps {
  label: string;
  values: number[];
  value: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
}

export function ChipRow({ label, values, value, onChange, format }: ChipRowProps) {
  return (
    <div className="space-y-2">
      <p className="text-[11px] font-mono uppercase tracking-widest text-on-surface-variant">{label}</p>
      <div className="flex flex-wrap gap-2">
        {values.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            className={`px-3 py-1.5 rounded-full text-xs tabular-nums cursor-pointer transition-colors ${
              option === value
                ? "bg-primary/15 text-primary font-bold"
                : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high"
            }`}
          >
            {format(option)}
          </button>
        ))}
      </div>
    </div>
  );
}

interface StepperProps {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

export function Stepper({ label, hint, value, min, max, onChange }: StepperProps) {
  const dec = () => onChange(Math.max(min, value - 1));
  const inc = () => onChange(Math.min(max, value + 1));
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm font-semibold text-on-surface">{label}</p>
        {hint ? <p className="text-[11px] text-on-surface-variant">{hint}</p> : null}
      </div>
      <div className="flex items-center gap-1 rounded-full bg-surface-container-high p-1">
        <button
          type="button"
          onClick={dec}
          disabled={value <= min}
          aria-label={`Decrease ${label.toLowerCase()}`}
          className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-lg text-on-surface disabled:opacity-40 cursor-pointer"
        >
          −
        </button>
        <span className="w-7 text-center text-sm font-bold tabular-nums text-on-surface">{value}</span>
        <button
          type="button"
          onClick={inc}
          disabled={value >= max}
          aria-label={`Increase ${label.toLowerCase()}`}
          className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-lg text-on-surface disabled:opacity-40 cursor-pointer"
        >
          +
        </button>
      </div>
    </div>
  );
}
