"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { FocusConfig, FocusMode } from "@/lib/utils/focus-timer";
import { useEscapeDismiss } from "@/lib/hooks/use-escape-dismiss";
import { ChipRow, Stepper, WheelColumn } from "./wheel-column";

const MODES: Array<{ id: FocusMode; label: string }> = [
  { id: "timer", label: "Timer" },
  { id: "stopwatch", label: "Stopwatch" },
  { id: "pomodoro", label: "Pomodoro" },
];

const HOURS = Array.from({ length: 5 }, (_, i) => i);
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
const BREAK_LENGTHS = [5, 10, 15, 30];

interface FocusSetupSheetProps {
  open: boolean;
  config: FocusConfig;
  onStart: (config: FocusConfig) => void;
  onClose: () => void;
}

/** P8F-2 rebuilt: a calm, centred setup sheet after the Stitch reference. */
export function FocusSetupSheet({ open, config, onStart, onClose }: FocusSetupSheetProps) {
  const [draft, setDraft] = useState<FocusConfig>(config);
  useEscapeDismiss(open, onClose);
  if (!open) return null;

  const hours = Math.floor(draft.focusMin / 60);
  const minutes = draft.focusMin % 60;
  const label = draft.focusMin > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;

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
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-surface-container rounded-t-[32px] sm:rounded-[32px] border border-outline/15 shadow-2xl p-5 space-y-5 animate-in slide-in-from-bottom-6 duration-300"
      >
        <div className="w-10 h-1 rounded-full bg-outline-variant/60 mx-auto -mt-1" />

        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold tracking-tight text-on-surface">Start focus</h3>
            <p className="text-[11px] text-on-surface-variant">Set your deep work boundary</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div role="tablist" aria-label="Focus mode" className="grid grid-cols-3 rounded-xl bg-surface-container-lowest p-1">
          {MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={draft.mode === mode.id}
              onClick={() => setDraft({ ...draft, mode: mode.id })}
              className={`py-2 rounded-lg text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                draft.mode === mode.id
                  ? "bg-primary/15 text-primary"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {draft.mode === "stopwatch" ? (
          <div className="rounded-2xl bg-surface-container-low p-4">
            <Stepper
              label="Breaks"
              hint="How many breaks do you want?"
              value={draft.breakCount}
              min={0}
              max={8}
              onChange={(n) => setDraft({ ...draft, breakCount: n })}
            />
          </div>
        ) : (
          <div className="rounded-2xl bg-surface-container-low p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-on-surface">
                {draft.mode === "pomodoro" ? "Focus duration" : "Session length"}
              </p>
              <span className="text-xs font-mono text-on-surface-variant">{label}</span>
            </div>
            <div className="flex gap-2">
              <WheelColumn
                label="Hours"
                values={HOURS}
                value={hours}
                onChange={(h) => setDraft({ ...draft, focusMin: h * 60 + minutes })}
                format={(v) => String(v).padStart(2, "0")}
              />
              <WheelColumn
                label="Minutes"
                values={MINUTES}
                value={minutes}
                onChange={(m) => setDraft({ ...draft, focusMin: hours * 60 + m })}
                format={(v) => String(v).padStart(2, "0")}
                highlight
              />
            </div>
          </div>
        )}

        {draft.mode === "pomodoro" ? (
          <div className="rounded-2xl bg-surface-container-low p-4">
            <ChipRow
              label="Break duration"
              values={BREAK_LENGTHS}
              value={draft.breakMin}
              onChange={(m) => setDraft({ ...draft, breakMin: m })}
              format={(m) => `${m}m`}
            />
          </div>
        ) : draft.mode === "timer" ? (
          <div className="rounded-2xl bg-surface-container-low p-4 space-y-4">
            <Stepper
              label="Breaks"
              hint="Rest periods between focus stretches"
              value={draft.breakCount}
              min={0}
              max={8}
              onChange={(n) => setDraft({ ...draft, breakCount: n })}
            />
            <ChipRow
              label="Break length"
              values={BREAK_LENGTHS}
              value={draft.breakMin}
              onChange={(m) => setDraft({ ...draft, breakMin: m })}
              format={(m) => `${m}m`}
            />
          </div>
        ) : null}

        <button
          type="button"
          disabled={draft.mode !== "stopwatch" && draft.focusMin <= 0}
          onClick={() => onStart(draft)}
          className="w-full h-12 rounded-full bg-primary text-on-primary font-bold text-sm disabled:opacity-50 disabled:pointer-events-none cursor-pointer hover:bg-primary/90 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
