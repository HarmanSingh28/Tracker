"use client";

/**
 * BUG-28 / Phase 8: Reclaim permission controls on Profile.
 *
 * Mounted client-side only (see the profile page): answers come from
 * localStorage and the phone bridge, so server-rendered HTML would disagree
 * with the device. Status re-reads when the user returns from Settings.
 *
 * D10: blocking needs Usage access (what is in front) and Display over other
 * apps (the block card). Both rows stay visible so a missing grant is never
 * silent. No Accessibility service is involved (BP-1 on hold).
 */

import { useEffect, useState } from "react";
import { AlarmClock, BatteryMedium, Eye, Layers, Shield } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { readString, writeString } from "@/lib/utils/logger";
import {
  canScheduleExactAlarms,
  isBatteryOptimizationIgnored,
  isOverlayPermissionGranted,
  isUsageAccessGranted,
  openExactAlarmSettings,
  openOverlayPermissionSettings,
  openUsageAccessSettings,
  requestIgnoreBatteryOptimizations,
  syncReclaimEnforcement,
} from "@/lib/utils/android-bridge";

const RECLAIM_ENABLED_KEY = "odyssey_reclaim_enabled";

function PermissionRow({
  icon: Icon,
  label,
  granted,
  onOpen,
}: {
  icon: typeof Shield;
  label: string;
  granted: boolean;
  onOpen: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-container-high/60 px-3 py-2">
      <div className="flex items-center gap-2">
        <Icon
          className={`w-3.5 h-3.5 ${
            granted ? "text-[var(--category-useful)]" : "text-[var(--category-friction)]"
          }`}
        />
        <span className="text-[11px] font-mono text-on-surface-variant">
          {label}: {granted ? "Granted" : "Not Granted"}
        </span>
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:opacity-90 active:scale-95 transition-all cursor-pointer"
      >
        {granted ? "Settings" : "Grant"}
      </button>
    </div>
  );
}

export function ReclaimSettingsCard() {
  const [enabled, setEnabled] = useState(() => readString(RECLAIM_ENABLED_KEY, "1") !== "0");
  const [usageGranted, setUsageGranted] = useState(() => isUsageAccessGranted());
  const [overlayGranted, setOverlayGranted] = useState(() => isOverlayPermissionGranted());
  const [batteryGranted, setBatteryGranted] = useState(() => isBatteryOptimizationIgnored());
  const [exactGranted, setExactGranted] = useState(() => canScheduleExactAlarms());

  useEffect(() => {
    const refresh = () => {
      setUsageGranted(isUsageAccessGranted());
      setOverlayGranted(isOverlayPermissionGranted());
      setBatteryGranted(isBatteryOptimizationIgnored());
      setExactGranted(canScheduleExactAlarms());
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
    // The native watcher follows this toggle immediately (start on enable,
    // stop on disable) instead of waiting for the next Reclaim/Focus sync.
    syncReclaimEnforcement();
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
        Track screen time and block the apps you choose, locally on your device.
      </p>

      {enabled && (
        <div className="space-y-2">
          <PermissionRow
            icon={Shield}
            label="Usage Access"
            granted={usageGranted}
            onOpen={() => openUsageAccessSettings()}
          />
          <PermissionRow
            icon={Layers}
            label="Display over other apps"
            granted={overlayGranted}
            onOpen={() => openOverlayPermissionSettings()}
          />
          <PermissionRow
            icon={BatteryMedium}
            label="Background battery use"
            granted={batteryGranted}
            onOpen={() => requestIgnoreBatteryOptimizations()}
          />
          <PermissionRow
            icon={AlarmClock}
            label="Exact alarms (restart)"
            granted={exactGranted}
            onOpen={() => openExactAlarmSettings()}
          />
        </div>
      )}
    </section>
  );
}
