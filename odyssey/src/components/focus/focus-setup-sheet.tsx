"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { FocusConfig, FocusMode } from "@/lib/utils/focus-timer";
import { useEscapeDismiss } from "@/lib/hooks/use-escape-dismiss";
import { DurationWheel } from "./duration-wheel";

const MODES: Array<{ id: FocusMode; label: string }> = [
  { id: "timer", label: "Timer" },
  { id: "stopwatch", label: "Stopwatch" },
  { id: "pomodoro", label: "Pomodoro" },
];

const HOURS = Array.from({ length: 5 }, (_, i) => i);
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
const COUNTS = Array.from({ length: 9 }, (_, i) => i);

interface FocusSetupSheetProps {
  open: boolean;
  config: FocusConfig;
  onStart: (config: FocusConfig) => void;
  onClose: () => void;
}

/** P8F-2. The three-mode setup window opened by Start focus. */
export function FocusSetupSheet({ open, config, onStart, onClose }: FocusSetupSheetProps) {
  const [draft, setDraft] = useState<FocusConfig>(config);
  useEscapeDismiss(open, onClose);
  if (!open) return null;

  const hours = Math.floor(draft.focusMin / 60);
  const minutes = draft.focusMin % 60;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-surface-container-lowest/85 animate-in fade-in duration-200"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Set up focus session"
        className="w-full max-w-lg max-h-[88vh] overflow-y-auto bg-surface-container rounded-t-[32px] sm:rounded-[32px] border border-outline/15 shadow-2xl p-5 space-y-5 animate-in slide-in-from-bottom-6 duration-300"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-on-surface">Start focus</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div role="tablist" aria-label="Focus mode" className="flex rounded-xl bg-surface-container-low p-1">
          {MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={draft.mode === mode.id}
              onClick={() => setDraft({ ...draft, mode: mode.id })}
              className={`flex-1 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
                draft.mode === mode.id
                  ? "bg-primary/10 text-primary font-bold"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {draft.mode === "stopwatch" ? (
          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-on-surface">Number of breaks</h4>
            <DurationWheel label="Breaks" values={COUNTS} value={draft.breakCount} onChange={(n) => setDraft({ ...draft, breakCount: n })} suffix="" />
          </section>
        ) : (
          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-on-surface">
              {draft.mode === "pomodoro" ? "Focus duration" : "Session length"}
            </h4>
            <div className="flex gap-2">
              <DurationWheel label="Hours" values={HOURS} value={hours} onChange={(h) => setDraft({ ...draft, focusMin: h * 60 + minutes })} suffix="h" />
              <DurationWheel label="Minutes" values={MINUTES} value={minutes} onChange={(m) => setDraft({ ...draft, focusMin: hours * 60 + m })} suffix="m" />
            </div>
          </section>
        )}

        {draft.mode === "pomodoro" ? (
          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-on-surface">Break duration</h4>
            <DurationWheel label="Minutes" values={MINUTES.filter((m) => m > 0)} value={draft.breakMin} onChange={(m) => setDraft({ ...draft, breakMin: m })} suffix="m" />
          </section>
        ) : draft.mode === "timer" ? (
          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-on-surface">Breaks</h4>
            <div className="flex gap-2">
              <DurationWheel label="Number" values={COUNTS} value={draft.breakCount} onChange={(n) => setDraft({ ...draft, breakCount: n })} suffix="" />
              <DurationWheel label="Length" values={MINUTES.filter((m) => m > 0)} value={draft.breakMin} onChange={(m) => setDraft({ ...draft, breakMin: m })} suffix="m" />
            </div>
          </section>
        ) : null}

        <button
          type="button"
          disabled={draft.mode === "stopwatch" ? draft.breakCount < 0 : draft.focusMin <= 0}
          onClick={() => onStart(draft)}
          className="w-full h-12 rounded-full bg-primary text-on-primary font-bold text-sm disabled:opacity-50 disabled:pointer-events-none cursor-pointer hover:bg-primary/90 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
