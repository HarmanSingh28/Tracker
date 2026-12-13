"use client";

/**
 * E8 Goals: weekly, monthly, and yearly goal checklists, opened from the
 * Journey page. Each horizon tab stacks one card per period (this week
 * first, then next week, and so on). Weekly goals tick by hand; monthly
 * and yearly goals complete by upward inheritance from connected goals.
 * Goals are completely separate from habits.
 */

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { useUserStore } from "@/lib/stores/user-store";
import type { Goal } from "@/lib/db";
import { localDateStr } from "@/lib/utils/shared-clock";
import {
  connectCandidates,
  createGoal,
  deleteGoal,
  loadGoals,
  orderedPeriodKeys,
  periodKeyFor,
  periodLabel,
  renameGoal,
  setGoalDone,
  setGoalParent,
  type GoalHorizon,
} from "@/lib/utils/goals";
import { GoalPeriodCard } from "./goal-period-card";
import { GoalFormSheet } from "./goal-form-sheet";
import { GoalConnectSheet } from "./goal-connect-sheet";

const TABS: Array<{ id: GoalHorizon; label: string }> = [
  { id: "week", label: "Week goals" },
  { id: "month", label: "Month goals" },
  { id: "year", label: "Year goals" },
];

const CURRENT_LABEL: Record<GoalHorizon, string> = {
  week: "This week",
  month: "This month",
  year: "This year",
};

type FormState = { periodKey: string; goal?: Goal };

export function GoalsContent({ onBack }: { onBack: () => void }) {
  const user = useUserStore((state) => state.user);
  const fetchUser = useUserStore((state) => state.fetchUser);
  const userId = user?.id ?? "";

  const [todayStr] = useState(() => localDateStr(new Date()));
  const [horizon, setHorizon] = useState<GoalHorizon>("week");
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [formState, setFormState] = useState<FormState | null>(null);
  const [connectParent, setConnectParent] = useState<Goal | null>(null);

  useEffect(() => {
    void fetchUser();
  }, [fetchUser]);

  const reload = useCallback(async () => {
    if (!userId) {
      setLoaded(true);
      return;
    }
    setGoals(await loadGoals(userId));
    setLoaded(true);
  }, [userId]);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!userId) {
        if (active) setLoaded(true);
        return;
      }
      const rows = await loadGoals(userId);
      if (active) {
        setGoals(rows);
        setLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const horizonGoals = goals.filter((g) => g.horizon === horizon);
  const periodKeys = orderedPeriodKeys(
    horizon,
    new Set(horizonGoals.map((g) => g.periodKey)),
    todayStr
  );
  const currentKey = periodKeyFor(horizon, todayStr);

  const handleToggleDone = (goal: Goal) => {
    void setGoalDone(goal.id, !goal.done).then(reload);
  };

  const handleDelete = (goal: Goal) => {
    void deleteGoal(goal.id).then(reload);
  };

  const handleSaveForm = (title: string) => {
    if (!formState) return;
    const { periodKey, goal } = formState;
    setFormState(null);
    void (async () => {
      if (goal) {
        await renameGoal(goal.id, title);
      } else if (userId) {
        await createGoal(userId, title, horizon, periodKey);
      }
      await reload();
    })();
  };

  const handleToggleConnect = (childId: string, connected: boolean) => {
    if (!connectParent) return;
    void setGoalParent(childId, connected ? connectParent.id : null).then(reload);
  };

  return (
    <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Journey"
          className="w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h2 className="text-xl font-bold tracking-tight text-on-surface">Goals</h2>
      </div>

      <div
        role="tablist"
        aria-label="Goal horizon"
        className="p-1 bg-surface-container-low rounded-xl flex items-center gap-1"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={horizon === tab.id}
            onClick={() => setHorizon(tab.id)}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              horizon === tab.id
                ? "bg-surface-container-lowest text-primary shadow-sm"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {!loaded ? (
        <p className="text-sm text-on-surface-variant">Loading goals…</p>
      ) : (
        periodKeys.map((key) => (
          <GoalPeriodCard
            key={key}
            horizon={horizon}
            label={
              key === currentKey
                ? `${CURRENT_LABEL[horizon]} · ${periodLabel(horizon, key)}`
                : periodLabel(horizon, key)
            }
            isCurrent={key === currentKey}
            goals={horizonGoals
              .filter((g) => g.periodKey === key)
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt))}
            allGoals={goals}
            onToggleDone={handleToggleDone}
            onAdd={() => setFormState({ periodKey: key })}
            onEdit={(goal) => setFormState({ periodKey: goal.periodKey, goal })}
            onDelete={handleDelete}
            onConnect={setConnectParent}
          />
        ))
      )}

      {formState && (
        <GoalFormSheet
          heading={formState.goal ? "Edit goal" : "New goal"}
          periodText={periodLabel(horizon, formState.periodKey)}
          initialTitle={formState.goal?.title ?? ""}
          submitLabel={formState.goal ? "Save changes" : "Add goal"}
          onSave={handleSaveForm}
          onClose={() => setFormState(null)}
        />
      )}

      {connectParent && (
        <GoalConnectSheet
          parent={connectParent}
          candidates={connectCandidates(connectParent, goals)}
          onToggle={handleToggleConnect}
          onClose={() => setConnectParent(null)}
        />
      )}
    </div>
  );
}
