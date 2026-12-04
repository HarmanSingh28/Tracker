"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { FocusConfig, FocusMode } from "@/lib/utils/focus-timer";
import { BREAK_LENGTHS, isValidFocusConfig, POMODORO_BREAK_MINUTES, POMODORO_FOCUS_MINUTES, splitDuration } from "@/lib/utils/focus-timer";
import { useEscapeDismiss } from "@/lib/hooks/use-escape-dismiss";
import { DrumWheel } from "./drum-wheel";
import { FocusAllowedAppsPicker } from "./focus-allowed-apps";

const MODES: Array<{ id: FocusMode; label: string }> = [
  { id: "timer", label: "Timer" },
  { id: "stopwatch", label: "Stopwatch" },
  { id: "pomodoro", label: "Pomodoro" },
];
const HOURS = Array.from({ length: 25 }, (_, i) => i);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);

/** Pomodoro starts at 25/5 unless the owner has picked another value. */
const focusMinForMode = (config: FocusConfig) =>
  POMODORO_FOCUS_MINUTES.includes(config.focusMin) ? config.focusMin : 25;
const breakMinForMode = (config: FocusConfig) =>
  POMODORO_BREAK_MINUTES.includes(config.breakMin) ? config.breakMin : 5;

/** P8F-2: the Start focus sheet, modelled on the Stitch 3-tab reference. */
export function FocusSetupSheet({
  open,
  config,
  onStart,
  onClose,
  onConfigChange,
}: {
  open: boolean;
  config: FocusConfig;
  onStart: (config: FocusConfig) => void;
  onClose: () => void;
  onConfigChange?: (config: FocusConfig) => void;
}) {
  const [draft, setDraft] = useState<FocusConfig>(config);
  const [phase, setPhase] = useState<"idle" | "closing" | "opening">("idle");
  const switchTimer = useRef<number | null>(null);
  useEscapeDismiss(open, onClose);
  useEffect(() => () => {
    if (switchTimer.current !== null) window.clearTimeout(switchTimer.current);
  }, []);

  /** Switching a mode drops the window down, then brings it back with that type selected. */
  const switchMode = (mode: FocusMode) => {
    if (mode === draft.mode || phase === "closing") return;
    setPhase("closing");
    if (switchTimer.current !== null) window.clearTimeout(switchTimer.current);
    // 200ms matches .modal-sheet-out; 320ms matches .modal-sheet-in.
    switchTimer.current = window.setTimeout(() => {
      const next = mode === "pomodoro"
        ? { ...draft, mode, focusMin: 25, breakMin: 5 }
        : { ...draft, mode };
      setDraft(next);
      onConfigChange?.(next);
      setPhase("opening");
      switchTimer.current = window.setTimeout(() => setPhase("idle"), 340);
    }, 200);
  };
  if (!open) return null;

  const parts = splitDuration(draft.focusMin);
  // A zero-hour session still needs a positive duration, so the minute wheel
  // starts at 5 instead of offering 00 when no hours are selected.
  const minuteValues = parts.hours === 0 ? MINUTES.filter((minute) => minute > 0) : MINUTES;
  const minuteValue = parts.hours === 0 && parts.minutes === 0 ? 5 : parts.minutes;
  // Pomodoro defaults: 25 minutes focus, 5 minutes break.
  const pomodoroFocus = focusMinForMode(draft);
  const pomodoroBreak = breakMinForMode(draft);

  return (
    <div onClick={onClose} className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-surface-container-lowest/80 p-0 sm:p-4 animate-in fade-in duration-200">
      <div
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Start focus"
        className={`w-full max-w-lg max-h-[92vh] overflow-y-auto bg-surface-container-lowest rounded-t-[32px] sm:rounded-[32px] border border-outline/10 shadow-2xl px-6 pt-3 pb-8 ${
          phase === "closing"
            ? "modal-sheet-out pointer-events-none"
            : "modal-sheet-in"
        }`}
      >
        <div className="w-10 h-1.5 bg-outline-variant/60 rounded-full mx-auto mb-4" />
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-on-surface">Start focus</h2>
            <p className="text-xs text-on-surface-variant">Set your deep work boundary</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div role="tablist" aria-label="Focus mode" className="p-1 bg-surface-container-low rounded-xl flex items-center gap-1 mb-5">
          {MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={draft.mode === mode.id}
              onClick={() => switchMode(mode.id)}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                draft.mode === mode.id
                  ? "bg-surface-container-lowest text-primary shadow-sm"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {draft.mode === "pomodoro" ? (
          <section className="mb-5">
            <div className="relative bg-surface-container-low rounded-2xl p-4 border border-outline/10 overflow-hidden">
              <div className="grid grid-cols-2 gap-3 pb-1 border-b border-outline/10 text-center mb-1">
                <span className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">Focus</span>
                <span className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">Break</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <DrumWheel
                  label="Focus minutes"
                  values={POMODORO_FOCUS_MINUTES}
                  value={pomodoroFocus}
                  showLabel={false}
                  onChange={(minutes) => setDraft({ ...draft, focusMin: minutes })}
                />
                <DrumWheel
                  label="Break minutes"
                  values={POMODORO_BREAK_MINUTES}
                  value={pomodoroBreak}
                  showLabel={false}
                  onChange={(minutes) => setDraft({ ...draft, breakMin: minutes })}
                />
              </div>
            </div>
          </section>
        ) : draft.mode === "timer" ? (
          <section className="mb-5">
            <div className="relative bg-surface-container-low rounded-2xl p-4 border border-outline/10 overflow-hidden">
              <div className="grid grid-cols-2 gap-3 pb-1 border-b border-outline/10 text-center mb-1">
                <span className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">Hours</span>
                <span className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">Minutes</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <DrumWheel
                  label="Hours"
                  values={HOURS}
                  value={parts.hours}
                  showLabel={false}
                  onChange={(h) => {
                    // Dropping to zero hours while minutes are 00 would leave an
                    // unstartable 0m session behind a wheel that reads "05".
                    const minutes = h === 0 && parts.minutes === 0 ? 5 : parts.minutes;
                    setDraft({ ...draft, focusMin: h * 60 + minutes });
                  }}
                />
                <DrumWheel
                  label="Minutes"
                  values={minuteValues}
                  value={minuteValue}
                  showLabel={false}
                  onChange={(m) => setDraft({ ...draft, focusMin: parts.hours * 60 + m })}
                />
              </div>
            </div>
          </section>
        ) : null}

        {draft.mode !== "pomodoro" ? (
        <section className="mb-6">
          <div className="bg-surface-container-low rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-on-surface">Breaks</p>
                <p className="text-xs text-on-surface-variant">Rest periods between focus blocks</p>
              </div>
              <div className="flex items-center gap-1 bg-surface-container-lowest rounded-lg p-1">
                <button
                  type="button"
                  aria-label="Decrease intervals"
                  disabled={draft.breakCount <= 0}
                  onClick={() => setDraft({ ...draft, breakCount: Math.max(0, draft.breakCount - 1) })}
                  className="w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-primary disabled:opacity-40 cursor-pointer"
                >
                  −
                </button>
                <span className="w-7 text-center text-sm font-bold tabular-nums text-on-surface">{draft.breakCount}</span>
                <button
                  type="button"
                  aria-label="Increase intervals"
                  disabled={draft.breakCount >= 8}
                  onClick={() => setDraft({ ...draft, breakCount: Math.min(8, draft.breakCount + 1) })}
                  className="w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-primary disabled:opacity-40 cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
            <div className="flex gap-2 overflow-x-auto">
              {BREAK_LENGTHS.map((length) => (
                <button
                  key={length}
                  type="button"
                  onClick={() => setDraft({ ...draft, breakMin: length })}
                  className={`px-3.5 py-1.5 rounded-lg text-xs whitespace-nowrap cursor-pointer transition-colors ${
                    draft.breakMin === length
                      ? "bg-primary text-on-primary font-semibold"
                      : "bg-surface-container-lowest text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {length}m
                </button>
              ))}
            </div>
          </div>
        </section>
        ) : null}

        <FocusAllowedAppsPicker />

        <button
          type="button"
          disabled={!isValidFocusConfig(draft)}
          onClick={() => onStart(draft)}
          className="w-full h-12 rounded-full bg-primary text-on-primary font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
        >
          Start session
        </button>
      </div>
    </div>
  );
}
