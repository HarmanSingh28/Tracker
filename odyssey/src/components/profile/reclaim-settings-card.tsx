"use client";

/**
 * BUG-28: Reclaim's enable switch and its Usage Access status.
 *
 * Mounted client-side only (see the profile page): both answers come from
 * localStorage and the phone bridge, so server-rendered HTML would disagree
 * with the device. The status re-reads when the user returns from Settings.
 */

import { useEffect, useState } from "react";
import { Eye, Shield } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { readString, writeString } from "@/lib/utils/logger";
import { isUsageAccessGranted, openUsageAccessSettings } from "@/lib/utils/android-bridge";

const RECLAIM_ENABLED_KEY = "odyssey_reclaim_enabled";

export function ReclaimSettingsCard() {
  const [enabled, setEnabled] = useState(() => readString(RECLAIM_ENABLED_KEY, "1") !== "0");
  const [granted, setGranted] = useState(() => isUsageAccessGranted());

  useEffect(() => {
    const refresh = () => setGranted(isUsageAccessGranted());
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const toggle = (checked: boolean) => {
    setEnabled(checked);
    writeString(RECLAIM_ENABLED_KEY, checked ? "1" : "0");
    if (checked && !granted) openUsageAccessSettings();
  };

  return (
    <section
      className="item-enter rounded-2xl bg-surface-container-low border border-outline/15 p-4 sm:p-5 shadow-sm space-y-3"
      style={{ animationDelay: "60ms" }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-primary font-bold text-sm">
          <Eye className="w-4 h-4" />
          <span>Reclaim (Screen Time &amp; App Limits)</span>
        </div>
        <Switch checked={enabled} onCheckedChange={toggle} aria-label="Toggle Reclaim feature" />
      </div>
      <p className="text-[11px] text-on-surface-variant leading-relaxed">
        Track screen time, categorize apps, and set daily limits. Requires Usage Access permission
        to read app usage data.
      </p>
      {enabled && (
        <div className="flex items-center justify-between rounded-xl bg-surface-container-high/60 px-3 py-2">
          <div className="flex items-center gap-2">
            <Shield
              className={`w-3.5 h-3.5 ${
                granted ? "text-[var(--category-useful)]" : "text-[var(--category-friction)]"
              }`}
            />
            <span className="text-[11px] font-mono text-on-surface-variant">
              Usage Access: {granted ? "Granted" : "Not Granted"}
            </span>
          </div>
          {!granted && (
            <button
              type="button"
              onClick={() => openUsageAccessSettings()}
              className="text-[11px] font-semibold text-primary cursor-pointer"
            >
              Grant
            </button>
          )}
        </div>
      )}
    </section>
  );
}
