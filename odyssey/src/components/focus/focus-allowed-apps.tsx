"use client";

import { useState } from "react";
import { readInstalledApps } from "@/lib/utils/android-bridge";
import {
  focusEligibleApps,
  loadFocusAllowedIds,
  loadReclaimSettings,
  saveFocusAllowedIds,
} from "@/lib/utils/reclaim-settings";

/**
 * P8F-16: pick which eligible apps stay allowed during a Focus session.
 * Useful apps are allowed by default; Distracting/Need Friction apps appear
 * only when their Manage App toggle is ON.
 */
export function FocusAllowedAppsPicker() {
  const [eligible] = useState(() => {
    const apps = readInstalledApps();
    const settings = loadReclaimSettings(apps);
    return { apps: focusEligibleApps(apps, settings), settings };
  });
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    loadFocusAllowedIds(eligible.apps, eligible.settings)
  );

  if (eligible.apps.length === 0) return null;

  const toggle = (id: string) => {
    const next = selectedIds.includes(id)
      ? selectedIds.filter((x) => x !== id)
      : [...selectedIds, id];
    setSelectedIds(next);
    saveFocusAllowedIds(next);
  };

  return (
    <section className="mb-6">
      <div className="bg-surface-container-low rounded-2xl p-4 space-y-2.5">
        <div>
          <p className="text-sm font-semibold text-on-surface">Allowed apps during focus</p>
          <p className="text-xs text-on-surface-variant">
            Useful apps are allowed by default; other apps appear only if opted in via Reclaim
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
          {eligible.apps.map((app) => {
            const active = selectedIds.includes(app.id);
            return (
              <button
                key={app.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggle(app.id)}
                className={`px-2.5 py-1 rounded-md text-xs cursor-pointer transition-colors ${
                  active
                    ? "bg-primary text-on-primary font-semibold"
                    : "bg-surface-container-lowest text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {app.label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
