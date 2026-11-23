"use client";

/**
 * P8F-1 shell. The timer UI was removed on owner instruction 2026-11-23
 * pending reference images. Only the tab and an honest empty page remain.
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
        <p className="text-sm font-bold text-on-surface">Focus</p>
        <p className="text-sm text-on-surface-variant max-w-xs">
          A new focus timer is being designed. Nothing is measured here yet.
        </p>
      </section>
    </div>
  );
}
