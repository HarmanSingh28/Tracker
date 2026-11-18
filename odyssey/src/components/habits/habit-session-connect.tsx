"use client";

/**
 * The habit picker for the block-entry focus session (D1 / ADR 0009).
 *
 * Opened from the focus page's "Connect to a habit" control. Lists COUNTED
 * habits only , simple and quit habits have no daily quantity to bank focus
 * minutes against, so linking them would promise something that never writes.
 * Tapping a row links the block to that habit; the row already linked is
 * marked so the user can see the current connection.
 */

import { X, Check } from "lucide-react";
import { useEscapeDismiss } from "@/lib/hooks/use-escape-dismiss";
import { type Habit } from "@/lib/db";
import { getHabitColor } from "@/lib/utils/habit-colors";

interface HabitSessionConnectSheetProps {
  open: boolean;
  /** The user's habits; already filtered to non-archived by the caller. */
  habits: Habit[];
  /** habitId -> today's logged value, for the progress line on each row. */
  todayValues: Record<string, number>;
  /** The habit the block is currently linked to, if any. */
  linkedHabitId: string | null;
  onPick: (habitId: string) => void;
  onClose: () => void;
}

export function HabitSessionConnectSheet({
  open,
  habits,
  todayValues,
  linkedHabitId,
  onPick,
  onClose,
}: HabitSessionConnectSheetProps) {
  useEscapeDismiss(open, onClose);
  if (!open) return null;

  // Counted only: `unit`/`targetValue` exist on counted habits, and a link
  // without a quantity to count into would be a promise that never writes.
  const connectable = habits.filter(
    (h) => !h.archivedAt && h.type === "counted" && h.unit && (h.targetValue ?? 0) > 0
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-surface-container-lowest/85 animate-in fade-in duration-200 cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[70vh] overflow-y-auto bg-surface-container rounded-t-[32px] sm:rounded-[32px] border border-outline/15 shadow-2xl p-5 space-y-3 animate-in slide-in-from-bottom-6 duration-300 cursor-default"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold tracking-tight text-on-surface">
              Connect to a habit
            </h3>
            <p className="text-[11px] font-mono text-on-surface-variant">
              Focus time will count toward the habit&apos;s daily target
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {connectable.length === 0 ? (
          <div className="rounded-2xl bg-surface-container-low border border-outline/[0.08] p-5 text-center space-y-1">
            <p className="text-sm font-semibold text-on-surface">No counted habits yet</p>
            <p className="text-[11px] font-mono text-on-surface-variant">
              Create a habit with a unit and target on the Habits screen, then connect it here.
            </p>
          </div>
        ) : (
          connectable.map((habit) => {
            const color = getHabitColor(habit);
            const logged = todayValues[habit.id] ?? 0;
            const target = habit.targetValue ?? 0;
            const isLinked = habit.id === linkedHabitId;
            return (
              <button
                key={habit.id}
                type="button"
                onClick={() => onPick(habit.id)}
                className={`w-full rounded-2xl border px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${
                  isLinked
                    ? "border-primary/40 bg-primary/10"
                    : "border-outline/[0.08] bg-surface-container-low hover:bg-surface-container-high"
                }`}
              >
                <span className="text-xl shrink-0">{habit.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-on-surface truncate">
                    {habit.name}
                  </p>
                  <p className="text-[11px] font-mono" style={{ color }}>
                    {logged} of {target} {habit.unit} today
                  </p>
                </div>
                {isLinked && (
                  <span className="flex items-center gap-1 text-[10px] font-bold text-primary uppercase shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    Linked
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
