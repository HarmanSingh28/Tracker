"use client";

/**
 * E8 Goals: create/edit title sheet, opened over the Goals page the same
 * way the schedule form opens over Focus. The period is fixed by the card
 * the goal is added from; this sheet only edits the title.
 */

import { useState } from "react";
import { X } from "lucide-react";
import { useEscapeDismiss } from "@/lib/hooks/use-escape-dismiss";

export function GoalFormSheet({
  heading,
  periodText,
  initialTitle,
  submitLabel,
  onSave,
  onClose,
}: {
  heading: string;
  periodText: string;
  initialTitle: string;
  submitLabel: string;
  onSave: (title: string) => void;
  onClose: () => void;
}) {
  useEscapeDismiss(true, onClose);
  const [title, setTitle] = useState(initialTitle);

  const submit = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    onSave(trimmed);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-surface-container-lowest/80 p-0 sm:p-4 animate-in fade-in duration-200"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={heading}
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-surface-container-lowest rounded-t-[32px] sm:rounded-[32px] border border-outline/10 shadow-2xl px-6 pt-3 pb-8 modal-sheet-in"
      >
        <div className="w-10 h-1.5 bg-outline-variant/60 rounded-full mx-auto mb-4" />
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-on-surface">{heading}</h2>
            <p className="text-xs text-on-surface-variant">{periodText}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          className="space-y-4"
        >
          <input
            type="text"
            value={title}
            autoFocus
            onChange={(event) => setTitle(event.target.value)}
            aria-label="Goal title"
            placeholder="Goal title"
            className="w-full rounded-xl bg-surface-container-low border border-outline/15 px-4 py-3 text-sm text-on-surface placeholder:text-on-surface-variant/60 outline-none focus:border-primary/50"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!title.trim()}
              className="flex-1 h-11 rounded-full bg-primary text-on-primary text-sm font-bold cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
            >
              {submitLabel}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 h-11 rounded-full bg-surface-container-low text-sm font-bold text-on-surface cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
