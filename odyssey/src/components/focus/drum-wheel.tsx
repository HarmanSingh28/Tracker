"use client";

/**
 * A drum wheel column from the Stitch Focus reference: five values, the centre
 * one selected inside a lens frame, neighbours faded. Tapping a row selects it.
 * Every colour comes from globals.css tokens, never the reference's hex.
 */

interface DrumWheelProps {
  label: string;
  values: number[];
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
  compact?: boolean;
  showLabel?: boolean;
}

export function DrumWheel({ label, values, value, onChange, suffix, compact, showLabel = true }: DrumWheelProps) {
  const index = Math.max(0, values.indexOf(value));
  const row = (offset: number) => {
    const i = index + offset;
    // The selected row must always sit in the lens, even at the ends of the
    // list, so out-of-range positions render as empty spacers of equal height.
    if (i < 0 || i >= values.length) {
      return <div key={`pad-${offset}`} className="h-9 shrink-0" aria-hidden="true" />;
    }
    const option = values[i];
    const selected = offset === 0;
    const distance = Math.abs(offset);
    return (
      <button
        key={`${option}-${i}`}
        type="button"
        role="option"
        aria-selected={selected}
        aria-label={`${label} ${option}${suffix ?? ""}`}
        onClick={() => onChange(option)}
        style={{
          opacity: selected ? 1 : distance === 1 ? 0.7 : 0.4,
          fontSize: selected ? (compact ? 26 : 28) : distance === 1 ? 18 : 15,
        }}
        className={`h-9 shrink-0 leading-none tabular-nums transition-all cursor-pointer ${
          selected
            ? "font-extrabold text-on-surface"
            : "font-semibold text-on-surface-variant hover:opacity-90"
        }`}
      >
        {String(option).padStart(2, "0")}
      </button>
    );
  };

  return (
    <div className="relative flex-1 min-w-0">
      {showLabel ? (
        <p className="text-center text-[11px] font-bold uppercase tracking-widest text-on-surface-variant mb-1">
          {label}
        </p>
      ) : null}
      <div className="relative h-40 overflow-hidden flex items-center justify-center">
        {/* lens frame for the selected row */}
        <div className="absolute inset-x-1 top-1/2 -translate-y-1/2 h-12 rounded-2xl border border-primary/50 bg-surface-container/80 pointer-events-none" />
        {/* graduation notches */}
        <div className="absolute left-1 top-0 bottom-0 flex flex-col justify-between py-4 opacity-30 pointer-events-none" aria-hidden="true">
          {[6, 10, 6, 16, 6, 10, 6].map((width, i) => (
            <span key={i} className="h-px rounded-full bg-primary" style={{ width }} />
          ))}
        </div>
        <div className="relative z-10 flex flex-col items-center justify-center gap-1.5">
          {row(-2)}
          {row(-1)}
          {row(0)}
          {row(1)}
          {row(2)}
        </div>
      </div>
    </div>
  );
}
