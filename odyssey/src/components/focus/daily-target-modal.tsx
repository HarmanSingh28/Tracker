"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { NOT_SELECTED, TARGET_OPTIONS } from "@/lib/utils/focus-timer";
import { DrumWheel } from "./drum-wheel";

interface FocusGoalProps {
  value: number;
  onSave: (minutes: number) => void;
  onClose: () => void;
}

/** Focus goal dialog: slide or scroll to a value, then press Select. */
export function DailyTargetModal({ open, value, onSave, onClose }: FocusGoalProps & { open: boolean }) {
  // Mounting the body only while open gives it the saved value on every visit;
  // a closed dialog used to keep a stale draft (and an armed Select button).
  if (!open) return null;
  return <FocusGoalDialog value={value} onSave={onSave} onClose={onClose} />;
}

function FocusGoalDialog({ value, onSave, onClose }: FocusGoalProps) {
  const [draft, setDraft] = useState(() => (TARGET_OPTIONS.includes(value) ? value : NOT_SELECTED));
  const [picked, setPicked] = useState(false);
  const format = (option: number) => (option === NOT_SELECTED ? "Not selected" : `${option}m`);

  const pick = (option: number) => {
    setDraft(option);
    setPicked(true);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-surface-container-lowest/80 p-4 animate-in fade-in duration-200">
      <div role="dialog" aria-modal="true" aria-label="Daily focus goal" className="relative w-full max-w-sm rounded-3xl bg-surface-container-lowest border border-outline/10 p-6 shadow-2xl flex flex-col items-center">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-4 right-4 w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface-variant cursor-pointer">
          <X className="w-4 h-4" />
        </button>
        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-3">
          <div className="w-6 h-6 rounded-full border-2 border-primary flex items-center justify-center">
            <div className="w-2 h-2 rounded-full bg-primary" />
          </div>
        </div>
        <h2 className="text-lg font-bold text-on-surface text-center">Daily focus goal</h2>
        <p className="mt-1 text-xs text-on-surface-variant text-center">Slide or scroll to pick your focus time.</p>
        <div className="w-full relative my-5 rounded-2xl bg-surface-container-low py-2 px-3 border border-outline/10 flex items-center justify-center">
          <DrumWheel label="Goal" values={TARGET_OPTIONS} value={draft} onChange={pick} compact formatValue={format} />
        </div>
        <div className="flex flex-wrap gap-2 w-full justify-center">
          {TARGET_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => pick(option)}
              className={`px-3 py-2 rounded-full text-xs cursor-pointer ${option === draft ? "bg-primary text-on-primary font-bold" : "bg-surface-container-low text-on-surface-variant"}`}
            >
              {format(option)}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={!picked}
          onClick={() => onSave(draft)}
          className="mt-5 w-full h-11 rounded-full bg-primary text-on-primary font-bold text-sm disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
        >
          Select
        </button>
      </div>
    </div>
  );
}
