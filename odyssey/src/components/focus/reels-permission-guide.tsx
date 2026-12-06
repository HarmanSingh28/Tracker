"use client";

/**
 * P8F-7 / BUG-28: the pre-permission explanation + step-by-step setup guide.
 *
 * Android's own Accessibility dialog warns that the service can "view and
 * control the screen", and Android 13+ blocks sideloaded APKs with
 * "Restricted setting" unless allowed in App Info first. This card explains
 * both clearly before sending the user to Settings.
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
        Android needs Accessibility access to notice when you swipe to the next reel.
        Odyssey only checks which short-video app is open and when it scrolls, never
        what you type, never screenshots, and nothing leaves your phone.
      </p>

      <div className="rounded-xl bg-surface-container p-3 space-y-1.5">
        <p className="text-xs font-semibold text-on-surface">How to turn it on:</p>
        <ol className="text-xs text-on-surface-variant leading-relaxed space-y-1 list-decimal pl-4">
          <li>Tap <span className="font-semibold text-on-surface">Open Accessibility settings</span> below.</li>
          <li>
            If the main Accessibility list opens, tap{" "}
            <span className="font-semibold text-on-surface">Downloaded apps</span> (or{" "}
            <span className="font-semibold text-on-surface">Installed services</span>) →{" "}
            <span className="font-semibold text-on-surface">Odyssey</span>.
          </li>
          <li>Turn <span className="font-semibold text-on-surface">Use Odyssey</span> ON and tap Allow.</li>
        </ol>
        <p className="text-[11px] text-on-surface-variant/85 leading-relaxed pt-1">
          <span className="font-semibold text-on-surface">Greyed out / &quot;Restricted setting&quot;?</span>{" "}
          Open <span className="font-semibold">Phone Settings → Apps → Odyssey</span>, tap the{" "}
          <span className="font-semibold">⋮</span> menu (top-right) →{" "}
          <span className="font-semibold">Allow restricted settings</span>, then come back and turn Odyssey ON.
        </p>
      </div>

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
