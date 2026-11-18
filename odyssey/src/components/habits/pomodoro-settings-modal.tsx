"use client";

/**
 * Pomodoro duration settings (D2, 2026-11-09).
 *
 * Shown as a small sheet above the session when the user taps the gear icon
 * in Pomodoro mode. Validates focus > relax > 0 before enabling the Save
 * button, the cap the owner specified.
 */

import { useState } from "react";
import { useEscapeDismiss } from "@/lib/hooks/use-escape-dismiss";
import { X } from "lucide-react";
import { isValidPomodoro, PomodoroSettings } from "@/lib/utils/session-timer";

interface PomodoroSettingsModalProps {
  settings: PomodoroSettings;
  onSave: (s: PomodoroSettings) => void;
  onClose: () => void;
}

const STEP = 1;
const MIN_FOCUS = 1;

interface NumberStepperProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
}

/** File-level: extracted to satisfy the "no inline sub-render functions" rule. */
const NumberStepper = ({ label, value, onChange, min }: NumberStepperProps) => {
  const adjust = (current: number, delta: number, setter: (v: number) => void) => {
    const next = Math.max(min, current + delta);
    setter(next);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-on-surface-variant">{label}</span>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => adjust(value, -STEP, onChange)}
          className="w-10 h-10 rounded-full bg-surface-container-high flex items-center justify-center text-lg font-bold text-on-surface cursor-pointer active:scale-95 transition-transform"
          aria-label={`Decrease ${label}`}
        >
          −
        </button>
        <span className="text-2xl font-black font-mono text-on-surface w-12 text-center tabular-nums">
          {value}
        </span>
        <button
          type="button"
          onClick={() => adjust(value, STEP, onChange)}
          className="w-10 h-10 rounded-full bg-surface-container-high flex items-center justify-center text-lg font-bold text-on-surface cursor-pointer active:scale-95 transition-transform"
          aria-label={`Increase ${label}`}
        >
          +
        </button>
        <span className="text-xs text-on-surface-variant ml-1">min</span>
      </div>
    </div>
  );
};

export function PomodoroSettingsModal({ settings, onSave, onClose }: PomodoroSettingsModalProps) {
  const [focusMin, setFocusMin] = useState(settings.focusMin);
  const [relaxMin, setRelaxMin] = useState(settings.relaxMin);
  useEscapeDismiss(true, onClose);

  const preview: PomodoroSettings = { focusMin, relaxMin };
  const valid = isValidPomodoro(preview);
  const errorMsg =
    focusMin <= relaxMin
      ? "Focus must be longer than relax"
      : focusMin <= 0 || relaxMin <= 0
        ? "Both must be greater than 0"
        : null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-surface-container-lowest/85 animate-in fade-in duration-200 cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-surface-container rounded-t-[28px] sm:rounded-[28px] border border-outline/15 shadow-2xl p-5 space-y-4 animate-in slide-in-from-bottom-6 duration-300 cursor-default"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-on-surface">Pomodoro Settings</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Duration pickers */}
        <div className="flex gap-6">
          <NumberStepper
            label="Focus"
            value={focusMin}
            onChange={setFocusMin}
            min={MIN_FOCUS}
          />
          <NumberStepper
            label="Relax"
            value={relaxMin}
            onChange={setRelaxMin}
            min={1}
          />
        </div>

        {/* Validation message */}
        {!valid && errorMsg && (
          <p role="alert" className="text-xs text-error font-semibold">
            {errorMsg}
          </p>
        )}

        {valid && (
          <p className="text-[10px] text-on-surface-variant">
            {focusMin} min focus → {relaxMin} min relax, repeating
          </p>
        )}

        {/* Actions */}
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-2xl bg-surface-container-high text-on-surface text-sm font-semibold cursor-pointer active:scale-95 transition-transform"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSave({ focusMin, relaxMin })}
            disabled={!valid}
            className="flex-1 py-2.5 rounded-2xl bg-primary text-on-primary text-sm font-bold shadow-primary/25 shadow-lg cursor-pointer active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
