"use client";

import { Target } from "lucide-react";

/**
 * P8F-1 -- the Focus tab's shell. Deliberately empty: the focus ring, session
 * list and reel count arrive in later Phase 8 features, and this tab must not
 * invent a number before its source exists. The copy says so plainly instead
 * of leaving a blank screen to be interpreted as a broken one.
 */
export function FocusContent() {
  return (
    <div className="w-full max-w-xl sm:max-w-2xl mx-auto px-4 py-6 flex flex-col gap-4">
      <header className="item-enter">
        <h1 className="text-xl font-bold tracking-tight text-on-surface">Focus</h1>
        <p className="text-sm text-on-surface-variant">Your focus day, in one place.</p>
      </header>
      <section
        className="item-enter flex flex-col items-center text-center gap-3 rounded-2xl border border-outline/10 bg-surface-container-low px-6 py-10"
        style={{ animationDelay: "30ms" }}
      >
        <Target className="w-8 h-8 text-primary" aria-hidden="true" />
        <h2 className="text-base font-bold text-on-surface">Nothing here yet</h2>
        <p className="text-sm text-on-surface-variant max-w-xs">
          Focus sessions, today&apos;s focus time and your reel count will appear on this
          tab as they ship. Nothing is measured here yet.
        </p>
      </section>
    </div>
  );
}
