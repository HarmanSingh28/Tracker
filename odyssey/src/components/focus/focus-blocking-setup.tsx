"use client";

/**
 * D10: blocking only works with Usage access (which app is in front) and
 * Display over other apps (the block card). This strip appears on Focus only
 * when one of them is missing, so an unenforced session is never silent.
 * Browser builds render nothing.
 */

import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import {
  canScheduleExactAlarms,
  isBatteryOptimizationIgnored,
  isNativeBridgeAvailable,
  isOverlayPermissionGranted,
  isUsageAccessGranted,
  openExactAlarmSettings,
  openOverlayPermissionSettings,
  openUsageAccessSettings,
  requestIgnoreBatteryOptimizations,
} from "@/lib/utils/android-bridge";

type Grants = { usage: boolean; overlay: boolean; battery: boolean; exact: boolean };

export function FocusBlockingSetup() {
  const [grants, setGrants] = useState<Grants | null>(null);

  useEffect(() => {
    const read = () => {
      if (!isNativeBridgeAvailable()) {
        setGrants(null);
        return;
      }
      setGrants({
        usage: isUsageAccessGranted(),
        overlay: isOverlayPermissionGranted(),
        battery: isBatteryOptimizationIgnored(),
        exact: canScheduleExactAlarms(),
      });
    };
    read();
    const onVisibility = () => {
      if (document.visibilityState === "visible") read();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  if (!grants || (grants.usage && grants.overlay && grants.battery && grants.exact)) return null;

  return (
    <section className="rounded-2xl border border-[var(--category-friction)]/40 bg-[var(--category-friction)]/10 px-4 py-3 space-y-2">
      <div className="flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 text-[var(--category-friction)]" />
        <p className="text-xs font-semibold text-on-surface">
          Some protections are off until these are granted
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {!grants.usage && (
          <button
            type="button"
            onClick={() => openUsageAccessSettings()}
            className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            Grant Usage Access
          </button>
        )}
        {!grants.overlay && (
          <button
            type="button"
            onClick={() => openOverlayPermissionSettings()}
            className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            Allow display over apps
          </button>
        )}
        {!grants.battery && (
          <button
            type="button"
            onClick={() => requestIgnoreBatteryOptimizations()}
            className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            Allow background battery use
          </button>
        )}
        {!grants.exact && (
          <button
            type="button"
            onClick={() => openExactAlarmSettings()}
            className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            Allow exact alarms
          </button>
        )}
      </div>
    </section>
  );
}
