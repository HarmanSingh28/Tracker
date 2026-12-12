import { readString, writeString } from "@/lib/utils/logger";
import type { InstalledApp } from "@/lib/utils/android-bridge";
import {
  syncReclaimEnforcement,
  BLOCK_NOTIFICATIONS_ENABLED_KEY,
  BLOCK_NOTIFICATIONS_INCLUDE_FRICTION_KEY,
} from "./android-bridge/enforcement";

export type ReclaimCategory = "Distracting" | "Need Friction" | "Useful";

export interface ReclaimAppSetting {
  category: ReclaimCategory;
  limit: number;
  allowSkipDelay: boolean;
  productiveCheck: boolean;
  milestoneNudges: boolean;
  allowFocusSession: boolean;
}

export const RECLAIM_CATEGORIES: ReclaimCategory[] = ["Distracting", "Need Friction", "Useful"];
export const RECLAIM_SETTINGS_KEY = "odyssey_reclaim_app_settings";
export const RECLAIM_ENABLED_KEY = "odyssey_reclaim_enabled";

const INITIAL_CATEGORIES: Record<string, ReclaimCategory> = {
  whatsapp: "Need Friction",
  youtube: "Distracting",
  chrome: "Need Friction",
};

export function isReclaimEnabled(): boolean {
  return readString(RECLAIM_ENABLED_KEY, "1") !== "0";
}

export function loadReclaimSettings(apps: InstalledApp[]): Record<string, ReclaimAppSetting> {
  const defaults: Record<string, ReclaimAppSetting> = {};
  for (const app of apps) {
    defaults[app.id] = {
      category: INITIAL_CATEGORIES[app.id] ?? "Useful",
      limit: 30,
      allowSkipDelay: false,
      productiveCheck: true,
      milestoneNudges: true,
      allowFocusSession: false,
    };
  }
  try {
    const stored: unknown = JSON.parse(readString(RECLAIM_SETTINGS_KEY, "{}"));
    if (!stored || typeof stored !== "object") return defaults;
    for (const [id, value] of Object.entries(stored as Record<string, unknown>)) {
      if (!defaults[id] || !value || typeof value !== "object") continue;
      const entry = value as Partial<ReclaimAppSetting>;
      if (RECLAIM_CATEGORIES.includes(entry.category as ReclaimCategory)) {
        defaults[id].category = entry.category as ReclaimCategory;
      }
      // 0 is a stored choice too: it means no daily limit for this app.
      if (
        typeof entry.limit === "number" &&
        (entry.limit === 0 || (entry.limit >= 5 && entry.limit <= 300))
      ) {
        defaults[id].limit = entry.limit;
      }
      if (typeof entry.allowSkipDelay === "boolean") defaults[id].allowSkipDelay = entry.allowSkipDelay;
      if (typeof entry.productiveCheck === "boolean") defaults[id].productiveCheck = entry.productiveCheck;
      if (typeof entry.milestoneNudges === "boolean") defaults[id].milestoneNudges = entry.milestoneNudges;
      if (typeof entry.allowFocusSession === "boolean") defaults[id].allowFocusSession = entry.allowFocusSession;
    }
  } catch {
    /* stored settings are optional */
  }
  return defaults;
}

export function saveReclaimSettings(next: Record<string, ReclaimAppSetting>): void {
  writeString(RECLAIM_SETTINGS_KEY, JSON.stringify(next));
  syncReclaimEnforcement();
}

/** P8F-18: silence categorized app notifications while a focus phase runs. */
export function isBlockNotificationsEnabled(): boolean {
  return readString(BLOCK_NOTIFICATIONS_ENABLED_KEY, "0") === "1";
}

export function setBlockNotificationsEnabled(value: boolean): void {
  writeString(BLOCK_NOTIFICATIONS_ENABLED_KEY, value ? "1" : "0");
  syncReclaimEnforcement();
}

/** P8F-18: also silence Need Friction apps, not only Distracting ones. */
export function isBlockNotificationsIncludeFriction(): boolean {
  return readString(BLOCK_NOTIFICATIONS_INCLUDE_FRICTION_KEY, "0") === "1";
}

export function setBlockNotificationsIncludeFriction(value: boolean): void {
  writeString(BLOCK_NOTIFICATIONS_INCLUDE_FRICTION_KEY, value ? "1" : "0");
  syncReclaimEnforcement();
}
