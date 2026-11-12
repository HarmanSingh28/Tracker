"use client";

/**
 * E2 , the milestone list inside a habit's graph card.
 *
 * Collapsed by default to ONE row (newest rung + how far to the next), because
 * a habit with a year of history has a dozen rows and the card's job is the
 * chart above it. The owner asked for newest-first ordering, so the list reads
 * as a recent-history log rather than a ladder to climb.
 *
 * Every date comes from `earnedMilestones`, which derives it positionally from
 * the counted days , nothing here stores or caches a milestone date, so
 * unticking an old day moves or removes a rung instead of leaving a stale claim.
 */

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { nextDaysMilestone, type EarnedMilestone } from "@/lib/utils/achievements";

interface Props {
  earned: EarnedMilestone[];
  daysDone: number;
  accentColor: string;
}

function shortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { day: "numeric", month: "short" });
}

export function HabitMilestoneList({ earned, daysDone, accentColor }: Props) {
  const [open, setOpen] = useState(false);
  const [revealed, setRevealed] = useState<string | null>(null);
  const next = nextDaysMilestone(daysDone);

  if (earned.length === 0) {
    return (
      <p className="text-[11px] font-mono text-on-surface-variant">
        {next
          ? `First milestone: ${next.threshold} days done  -  ${next.threshold - daysDone} to go`
          : "No milestones yet  -  3 days done starts the ladder"}
      </p>
    );
  }

  const newest = earned[0];
  const toNext = next ? next.threshold - daysDone : 0;

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 text-left rounded-lg px-0.5 py-0.5 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span className="min-w-0 flex items-baseline gap-1.5 text-[11px] font-mono">
          <span className="text-on-surface-variant/70 uppercase tracking-wider text-[9px]">Milestones</span>
          <span className="font-bold text-on-surface truncate">
            {newest.achievement.threshold} days
          </span>
          <span className="text-on-surface-variant shrink-0">· {shortDate(newest.date)}</span>
        </span>
        <span className="flex items-center gap-1.5 shrink-0">
          {next ? (
            <span className="text-[10px] font-mono text-on-surface-variant">next {next.threshold}</span>
          ) : (
            <span className="text-[10px] font-mono font-bold" style={{ color: accentColor }}>
              complete
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-on-surface-variant transition-transform ${open ? "rotate-180" : ""}`}
          />
        </span>
      </button>

      {next && (
        <div className="h-1 rounded-full bg-surface-container-highest overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${Math.max(2, Math.round((daysDone / next.threshold) * 100))}%`,
              backgroundColor: accentColor,
            }}
          />
        </div>
      )}

      {open && (
        <ul className="space-y-0.5 pt-1">
          {earned.map((entry) => {
            const id = entry.achievement.id;
            const isRevealed = revealed === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setRevealed((v) => (v === id ? null : id))}
                  aria-expanded={isRevealed}
                  className="w-full text-left rounded-lg px-1.5 py-1 hover:bg-surface-container-high/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span className="flex items-baseline justify-between gap-2 text-[11px] font-mono">
                    <span className="text-on-surface font-semibold">{entry.achievement.title}</span>
                    <span className="text-on-surface-variant shrink-0">{shortDate(entry.date)}</span>
                  </span>
                  {isRevealed && (
                    <span className="block mt-0.5 text-[10px] font-mono text-on-surface-variant leading-relaxed">
                      {entry.achievement.narrative}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          {next && (
            <li className="px-1.5 pt-1 text-[10px] font-mono text-on-surface-variant/70">
              Next: {next.title}  -  {toNext} to go
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
