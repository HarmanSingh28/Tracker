"use client";

/**
 * The challenge habit's strip on the stats graphs page — the SAME view the
 * habits page shows for a challenge habit (its Day 1..N horizontal heatmap),
 * so a challenge habit reads the same in both places instead of borrowing the
 * year-long calendar grid it never had.
 *
 * The strip is the one part of a graph card that WRITES: tapping a past day
 * toggles that day's completion, which goes through the habit store's
 * `toggleHabitLog` — the same path the habits page's strip uses, so the
 * completion rules, the rewards and the wallet all behave identically.
 * A future day is refused with a message, exactly as the habits page does
 * (rule 19: never accept-and-ignore a user action).
 *
 * After the write the page re-reads the log rows (`onChanged`), so the card's
 * history is the database's, not a local guess.
 */

import { useCallback, useState } from "react";
import { useUserStore } from "@/lib/stores/user-store";
import { useHabitStore } from "@/lib/stores/habit-store";
import { HabitChallengeView } from "@/components/habits/habit-challenge-view";
import type { Habit } from "@/lib/db";
import type { CompletedByDate } from "@/lib/utils/compliance";

interface Props {
  habit: Habit;
  /** This habit's completed-by-date history, from the page's one-pass build. */
  completedByDate: CompletedByDate;
  todayStr: string;
  /** Re-read the page's rows after a write, so the card shows the truth. */
  onChanged: () => void;
  /** An archived habit's record is finished — the strip shows, taps never write. */
  readOnly?: boolean;
}

export function HabitGraphChallengeCard({ habit, completedByDate, todayStr, onChanged, readOnly = false }: Props) {
  const userId = useUserStore((s) => s.user?.id);
  const toggleHabitLog = useHabitStore((s) => s.toggleHabitLog);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [message, setMessage] = useState<string | null>(null);

  const handleToggle = useCallback(
    async (habitId: string, date: string) => {
      if (!userId) return;
      if (date > todayStr) {
        setMessage("Cannot complete habits for future dates.");
        return;
      }
      await toggleHabitLog(userId, habitId, date);
      onChanged();
    },
    [userId, todayStr, toggleHabitLog, onChanged]
  );

  return (
    <div className="space-y-1.5">
      <HabitChallengeView
        habit={habit}
        historyRecord={completedByDate}
        todayStr={todayStr}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        onToggle={handleToggle}
        view="heatmap"
        readOnly={readOnly}
      />
      {message ? (
        <p className="text-[11px] font-mono text-on-surface-variant" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
