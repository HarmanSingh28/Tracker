"use client";

/**
 * E8 Goals: one period card (a week, a month, or a year) holding that
 * period's goals. Weekly goals tick by hand; monthly/yearly goals show
 * their inherited completion and connect children from their menu.
 */

import { useState } from "react";
import { Check, Link2, MoreVertical, Pencil, Plus, Trash2 } from "lucide-react";
import type { Goal } from "@/lib/db";
import { childProgress, isGoalComplete, type GoalHorizon } from "@/lib/utils/goals";

function GoalRow({
  goal,
  allGoals,
  menuOpen,
  onToggleMenu,
  onToggleDone,
  onEdit,
  onDelete,
  onConnect,
}: {
  goal: Goal;
  allGoals: Goal[];
  menuOpen: boolean;
  onToggleMenu: () => void;
  onToggleDone: (goal: Goal) => void;
  onEdit: (goal: Goal) => void;
  onDelete: (goal: Goal) => void;
  onConnect: (goal: Goal) => void;
}) {
  const isWeekly = goal.horizon === "week";
  const complete = isGoalComplete(goal, allGoals);
  const progress = childProgress(goal, allGoals);
  const subtext = isWeekly
    ? null
    : progress.total > 0
      ? `${progress.done} of ${progress.total} connected goals done`
      : "Connect goals from the menu to complete this";

  return (
    <div className="relative flex items-center gap-3">
      {isWeekly ? (
        <button
          type="button"
          onClick={() => onToggleDone(goal)}
          aria-label={goal.done ? `Mark ${goal.title} not done` : `Mark ${goal.title} done`}
          aria-pressed={goal.done}
          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
            goal.done
              ? "bg-primary border-primary text-on-primary"
              : "border-outline text-transparent"
          }`}
        >
          <Check className="w-3.5 h-3.5" strokeWidth={3} />
        </button>
      ) : (
        <span
          aria-hidden="true"
          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
            complete
              ? "bg-primary border-primary text-on-primary"
              : "border-outline text-transparent"
          }`}
        >
          <Check className="w-3.5 h-3.5" strokeWidth={3} />
        </span>
      )}

      <span className="flex-1 min-w-0">
        <span
          className={`block text-sm font-semibold truncate ${
            isWeekly && goal.done ? "text-on-surface-variant line-through" : "text-on-surface"
          }`}
        >
          {goal.title}
        </span>
        {subtext && (
          <span className="block text-[11px] text-on-surface-variant truncate">{subtext}</span>
        )}
      </span>

      <button
        type="button"
        onClick={onToggleMenu}
        aria-label={`Options for ${goal.title}`}
        aria-expanded={menuOpen}
        className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer shrink-0"
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {menuOpen && (
        <div className="absolute right-0 top-full z-30 mt-1 w-48 rounded-2xl bg-surface-container-high p-1 shadow-xl">
          {!isWeekly && (
            <button
              type="button"
              onClick={() => onConnect(goal)}
              className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm text-on-surface hover:bg-surface-container-highest cursor-pointer"
            >
              <Link2 className="w-4 h-4 shrink-0" /> Connect goals
            </button>
          )}
          <button
            type="button"
            onClick={() => onEdit(goal)}
            className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm text-on-surface hover:bg-surface-container-highest cursor-pointer"
          >
            <Pencil className="w-4 h-4 shrink-0" /> Edit title
          </button>
          <button
            type="button"
            onClick={() => onDelete(goal)}
            className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm text-on-surface hover:bg-surface-container-highest cursor-pointer"
          >
            <Trash2 className="w-4 h-4 shrink-0" /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

export function GoalPeriodCard({
  horizon,
  label,
  isCurrent,
  goals,
  allGoals,
  onToggleDone,
  onAdd,
  onEdit,
  onDelete,
  onConnect,
}: {
  horizon: GoalHorizon;
  label: string;
  isCurrent: boolean;
  goals: Goal[];
  allGoals: Goal[];
  onToggleDone: (goal: Goal) => void;
  onAdd: () => void;
  onEdit: (goal: Goal) => void;
  onDelete: (goal: Goal) => void;
  onConnect: (goal: Goal) => void;
}) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const completeCount = goals.filter((g) => isGoalComplete(g, allGoals)).length;
  const countText =
    goals.length === 0
      ? ""
      : horizon === "week"
        ? `${completeCount} of ${goals.length} done`
        : `${completeCount} of ${goals.length} complete`;

  const closeMenu = (action: () => void) => () => {
    setOpenMenuId(null);
    action();
  };

  return (
    <section className="rounded-2xl bg-surface-container-low border border-outline/10 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-on-surface flex items-center gap-2 min-w-0">
          <span className="truncate">{label}</span>
          {isCurrent && (
            <span className="text-[10px] font-bold uppercase tracking-widest text-primary shrink-0">
              Now
            </span>
          )}
        </h3>
        <span className="flex items-center gap-2 shrink-0">
          {countText && (
            <span className="text-[11px] text-on-surface-variant">{countText}</span>
          )}
          <button
            type="button"
            onClick={onAdd}
            aria-label={`Add goal to ${label}`}
            className="w-8 h-8 rounded-full bg-surface-container-lowest text-primary flex items-center justify-center cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
          </button>
        </span>
      </div>

      {goals.length === 0 ? (
        <p className="text-xs text-on-surface-variant">No goals yet.</p>
      ) : (
        <div className="space-y-2.5">
          {goals.map((goal) => (
            <GoalRow
              key={goal.id}
              goal={goal}
              allGoals={allGoals}
              menuOpen={openMenuId === goal.id}
              onToggleMenu={() => setOpenMenuId((open) => (open === goal.id ? null : goal.id))}
              onToggleDone={onToggleDone}
              onEdit={closeMenu(() => onEdit(goal))}
              onDelete={closeMenu(() => onDelete(goal))}
              onConnect={closeMenu(() => onConnect(goal))}
            />
          ))}
        </div>
      )}

    </section>
  );
}
