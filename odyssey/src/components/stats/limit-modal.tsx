"use client";

/** P8F-12: the Focus-style dial used to choose a Distracting app limit. */

import { useState } from "react";
import { X } from "lucide-react";
import { DrumWheel } from "@/components/focus/drum-wheel";
import { useEscapeDismiss } from "@/lib/hooks/use-escape-dismiss";

export const LIMIT_VALUES = Array.from({ length: 60 }, (_, index) => (index + 1) * 5);
export const formatLimit = (minutes: number) =>
  minutes < 60 ? `${minutes}m` : minutes % 60 === 0 ? `${minutes / 60}h` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;

export function LimitModal({
  open,
  value,
  onSave,
  onClose,
}: {
  open: boolean;
  value: number;
  onSave: (minutes: number) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return <LimitDialog value={value} onSave={onSave} onClose={onClose} />;
}

function LimitDialog({
  value,
  onSave,
  onClose,
}: {
  value: number;
  onSave: (minutes: number) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(() => (LIMIT_VALUES.includes(value) ? value : 30));
  const [picked, setPicked] = useState(false);
  useEscapeDismiss(true, onClose);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-surface-container-lowest/80 p-4 animate-in fade-in duration-200">
      <div role="dialog" aria-modal="true" aria-label="Edit daily limit" className="relative w-full max-w-sm rounded-2xl bg-surface-container-lowest border border-outline/10 p-6 shadow-2xl flex flex-col items-center">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-4 right-4 w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface-variant cursor-pointer">
          <X className="w-4 h-4" />
        </button>
        <h2 className="text-lg font-bold text-on-surface text-center">Daily focus limit</h2>
        <p className="mt-1 text-xs text-on-surface-variant text-center">Slide or scroll to choose a time.</p>
        <div className="w-full relative my-5 rounded-2xl bg-surface-container-low py-2 px-3 border border-outline/10 flex items-center justify-center">
          <DrumWheel label="Limit" values={LIMIT_VALUES} value={draft} onChange={(option) => { setDraft(option); setPicked(true); }} compact formatValue={formatLimit} />
        </div>
        <button
          type="button"
          disabled={!picked}
          onClick={() => onSave(draft)}
          className="mt-2 w-full h-11 rounded-full bg-primary text-on-primary font-bold text-sm disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
        >
          Select
        </button>
      </div>
    </div>
  );
}
