"use client";

/**
 * E8 Goals: connect lower-horizon goals upward to one parent goal.
 * Tick a goal to connect it; untick to disconnect. The parent completes
 * itself once every connected goal is complete (see goals.ts).
 */

import { useState } from "react";
import { Check, X } from "lucide-react";
import { useEscapeDismiss } from "@/lib/hooks/use-escape-dismiss";
import type { Goal } from "@/lib/db";
import { periodLabel, type GoalHorizon } from "@/lib/utils/goals";

const TAB_LABEL: Record<GoalHorizon, string> = {
  week: "Weekly goals",
  month: "Monthly goals",
  year: "Yearly goals",
};

export function GoalConnectSheet({
  parent,
  candidates,
  onToggle,
  onClose,
}: {
  parent: Goal;
  candidates: Goal[];
  onToggle: (childId: string, connected: boolean) => void;
  onClose: () => void;
}) {
  useEscapeDismiss(true, onClose);

  // A yearly parent connects from two tabs (its months, its weeks); a
  // monthly parent only connects weeklies. Candidates arrive pre-filtered
  // to the parent's period by connectCandidates (straddling weeks appear
  // for every month/year they touch).
  const tabs: GoalHorizon[] = parent.horizon === "year" ? ["month", "week"] : ["week"];
  const [activeTab, setActiveTab] = useState<GoalHorizon>(tabs[0]);
  const tabItems = candidates.filter((g) => g.horizon === activeTab);

  // Group the active tab's goals by their period, in candidate order.
  const groups: Array<{ periodKey: string; items: Goal[] }> = [];
  for (const goal of tabItems) {
    const group = groups.find((gr) => gr.periodKey === goal.periodKey);
    if (group) group.items.push(goal);
    else groups.push({ periodKey: goal.periodKey, items: [goal] });
  }

  const emptyText =
    parent.horizon === "month"
      ? "No weekly goals in this month to connect."
      : activeTab === "month"
        ? "No monthly goals in this year to connect."
        : "No weekly goals in this year to connect.";

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-surface-container-lowest/80 p-0 sm:p-4 animate-in fade-in duration-200"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Connect goals"
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-surface-container-lowest rounded-t-[32px] sm:rounded-[32px] border border-outline/10 shadow-2xl px-6 pt-3 pb-8 modal-sheet-in"
      >
        <div className="w-10 h-1.5 bg-outline-variant/60 rounded-full mx-auto mb-4" />
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-on-surface">Connect goals</h2>
            <p className="text-xs text-on-surface-variant">
              To “{parent.title}”. It completes when all connected goals are done.
            </p>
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

        {tabs.length > 1 && (
          <div
            role="tablist"
            aria-label="Goal type to connect"
            className="p-1 bg-surface-container-low rounded-xl flex items-center gap-1 mb-4"
          >
            {tabs.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === tab
                    ? "bg-surface-container-lowest text-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {TAB_LABEL[tab]}
              </button>
            ))}
          </div>
        )}

        {tabItems.length === 0 ? (
          <p className="text-sm text-on-surface-variant">{emptyText}</p>
        ) : (
          <div className="space-y-4">
            {groups.map((group) => (
              <div key={group.periodKey} className="space-y-2">
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">
                  {periodLabel(activeTab, group.periodKey)}
                </h3>
                <div className="space-y-1">
                  {group.items.map((goal) => {
                    const connected = goal.parentId === parent.id;
                    return (
                      <button
                        key={goal.id}
                        type="button"
                        role="checkbox"
                        aria-checked={connected}
                        aria-label={`${connected ? "Disconnect" : "Connect"} ${goal.title}`}
                        onClick={() => onToggle(goal.id, !connected)}
                        className="w-full flex items-center gap-3 rounded-xl bg-surface-container-low px-3 py-2.5 text-left cursor-pointer"
                      >
                        <span
                          className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 ${
                            connected
                              ? "bg-primary border-primary text-on-primary"
                              : "border-outline text-transparent"
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={3} />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-semibold text-on-surface truncate">
                            {goal.title}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
