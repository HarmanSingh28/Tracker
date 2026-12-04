"use client";

/**
 * BUG-28 / Phase 8: Reclaim & Reels permission controls on Profile.
 *
 * Mounted client-side only (see the profile page): answers come from
 * localStorage and the phone bridge, so server-rendered HTML would disagree
 * with the device. Status re-reads when the user returns from Settings.
 */

import { useEffect, useState } from "react";
import { Eye, Shield } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { readString, writeString } from "@/lib/utils/logger";
import {
  isOverlayPermissionGranted,
  isUsageAccessGranted,
  openAccessibilitySettings,
  openOverlayPermissionSettings,
  openUsageAccessSettings,
  readReelStatus,
} from "@/lib/utils/android-bridge";

const RECLAIM_ENABLED_KEY = "odyssey_reclaim_enabled";

export function ReclaimSettingsCard() {
  const [enabled, setEnabled] = useState(() => readString(RECLAIM_ENABLED_KEY, "1") !== "0");
  const [usageGranted, setUsageGranted] = useState(() => isUsageAccessGranted());
  const [accessibilityOn, setAccessibilityOn] = useState(() => readReelStatus().serviceHealthy);
  const [overlayGranted, setOverlayGranted] = useState(() => isOverlayPermissionGranted());

  useEffect(() => {
    const refresh = () => {
      setUsageGranted(isUsageAccessGranted());
      setAccessibilityOn(readReelStatus().serviceHealthy);
      setOverlayGranted(isOverlayPermissionGranted());
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const toggle = (checked: boolean) => {
    setEnabled(checked);
    writeString(RECLAIM_ENABLED_KEY, checked ? "1" : "0");
    if (checked && !usageGranted) openUsageAccessSettings();
  };

  return (
    <section
      className="item-enter rounded-2xl bg-surface-container-low border border-outline/15 p-4 sm:p-5 shadow-sm space-y-3"
      style={{ animationDelay: "60ms" }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-primary font-bold text-sm">
          <Eye className="w-4 h-4" />
          <span>Reclaim &amp; Focus Permissions</span>
        </div>
        <Switch checked={enabled} onCheckedChange={toggle} aria-label="Toggle Reclaim feature" />
      </div>
      <p className="text-[11px] text-on-surface-variant leading-relaxed">
        Track screen time, categorize apps, and count short-form reels locally on your device.
      </p>

      {enabled && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-container-high/60 px-3 py-2">
            <div className="flex items-center gap-2">
              <Shield
                className={`w-3.5 h-3.5 ${
                  usageGranted ? "text-[var(--category-useful)]" : "text-[var(--category-friction)]"
                }`}
              />
              <span className="text-[11px] font-mono text-on-surface-variant">
                Usage Access: {usageGranted ? "Granted" : "Not Granted"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => openUsageAccessSettings()}
              className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:opacity-90 active:scale-95 transition-all cursor-pointer"
            >
              {usageGranted ? "Settings" : "Grant"}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-container-high/60 px-3 py-2">
            <div className="flex items-center gap-2">
              <Shield
                className={`w-3.5 h-3.5 ${
                  accessibilityOn ? "text-[var(--category-useful)]" : "text-[var(--category-friction)]"
                }`}
              />
              <span className="text-[11px] font-mono text-on-surface-variant">
                Reel Counter: {accessibilityOn ? "Active" : "Off"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => openAccessibilitySettings()}
              className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:opacity-90 active:scale-95 transition-all cursor-pointer"
            >
              {accessibilityOn ? "Settings" : "Enable"}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-container-high/60 px-3 py-2">
            <div className="flex items-center gap-2">
              <Shield
                className={`w-3.5 h-3.5 ${
                  overlayGranted ? "text-[var(--category-useful)]" : "text-[var(--category-friction)]"
                }`}
              />
              <span className="text-[11px] font-mono text-on-surface-variant">
                Live Bubble Overlay: {overlayGranted ? "Granted" : "Not Granted"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => openOverlayPermissionSettings()}
              className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:opacity-90 active:scale-95 transition-all cursor-pointer"
            >
              {overlayGranted ? "Settings" : "Grant"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
