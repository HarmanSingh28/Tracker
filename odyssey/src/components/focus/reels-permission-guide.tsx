"use client";

/**
 * P8F-7 / BUG-28: the pre-permission explanation.
 *
 * Android's own Accessibility dialog warns that the service can "view and
 * control the screen", which is alarming and not what this counter does. This
 * card says what Odyssey actually reads before the user is sent to system
 * Settings, so the scary system warning arrives with context, not out of nowhere.
 */

interface ReelsPermissionGuideProps {
  onOpenSettings: () => void;
  onDismiss: () => void;
}

export function ReelsPermissionGuide({ onOpenSettings, onDismiss }: ReelsPermissionGuideProps) {
  return (
    <section
      aria-labelledby="reels-guide-title"
      className="rounded-2xl bg-surface-container-low p-4 space-y-3"
    >
      <h3 id="reels-guide-title" className="text-sm font-bold text-on-surface">
        Allow reel counting
      </h3>
      <p className="text-xs text-on-surface-variant leading-relaxed">
        Android needs Accessibility access before Odyssey can notice that you moved to the
        next reel. Odyssey reads two things only: which short-video app is on screen, and
        when the screen scrolls.
      </p>
      <ul className="text-xs text-on-surface-variant leading-relaxed space-y-1 list-disc pl-4">
        <li>It never reads what you type and never takes a screenshot.</li>
        <li>Nothing leaves your phone. There is no account and no upload.</li>
      </ul>
      <p className="text-[11px] text-on-surface-variant/80 leading-relaxed">
        Android&apos;s own warning says the service can view screen content. That is the
        standard wording for every Accessibility service; Odyssey&apos;s service is built
        to count app switches and scrolls only.
      </p>
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex-1 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-on-primary cursor-pointer"
        >
          Open Accessibility settings
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-xl bg-surface-container px-4 py-2.5 text-xs font-semibold text-on-surface-variant cursor-pointer"
        >
          Not now
        </button>
      </div>
      <p className="text-[11px] text-on-surface-variant/70">
        You can turn counting off at any time on this screen.
      </p>
    </section>
  );
}
