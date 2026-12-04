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
      className="rounded-2xl bg-surface-container-low p-3 space-y-2"
    >
      <h3 id="reels-guide-title" className="text-xs font-bold text-on-surface">
        Allow reel counting
      </h3>
      <p className="text-[11px] text-on-surface-variant leading-snug">
        Turn on <strong>Odyssey</strong> in the list, then come back. It only reads which
        short-video app is on screen and when you scroll.
      </p>
      <p className="text-[10px] text-on-surface-variant/80 leading-snug">
        No typing, screenshots or content is read. Nothing leaves your phone.
      </p>
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex-1 rounded-xl bg-primary px-4 py-2 text-[11px] font-semibold text-on-primary cursor-pointer"
        >
          Open Accessibility settings
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-xl bg-surface-container px-4 py-2 text-[11px] font-semibold text-on-surface-variant cursor-pointer"
        >
          Not now
        </button>
      </div>
    </section>
  );
}
