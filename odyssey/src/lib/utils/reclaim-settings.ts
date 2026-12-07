import { readString, writeString } from "@/lib/utils/logger";
import type { InstalledApp } from "@/lib/utils/android-bridge";
import { syncReclaimEnforcement } from "./android-bridge/enforcement";

export type ReclaimCategory = "Distracting" | "Need Friction" | "Useful";

export interface ReclaimAppSetting {
  category: ReclaimCategory;
  limit: number;
  allowSkipDelay: boolean;
  productiveCheck: boolean;
  milestoneNudges: boolean;
  allowFocusSession: boolean;
  hideFromPayments: boolean;
}

export const RECLAIM_CATEGORIES: ReclaimCategory[] = ["Distracting", "Need Friction", "Useful"];
export const RECLAIM_SETTINGS_KEY = "odyssey_reclaim_app_settings";
export const RECLAIM_ENABLED_KEY = "odyssey_reclaim_enabled";
export const FOCUS_ALLOWED_APPS_KEY = "odyssey_focus_allowed_apps";

const INITIAL_CATEGORIES: Record<string, ReclaimCategory> = {
  whatsapp: "Need Friction",
  youtube: "Distracting",
  chrome: "Need Friction",
};

export function isReclaimEnabled(): boolean {
  return readString(RECLAIM_ENABLED_KEY, "1") !== "0";
}

const KNOWN_PAYMENT_PACKAGES = new Set([
  "com.google.android.apps.wallet",
  "com.google.android.apps.googlepay",
  "com.google.android.apps.nbu.paisa.user",
  "com.phonepe.app",
  "net.one97.paytm",
  "in.org.npci.upiapp",
  "com.samsung.android.spay",
  "com.dreamplug.androidapp",
]);

/** Payment/banking look by exact package or a pay/upi/wallet/bank/paisa segment. */
export function isPaymentLikePackage(pkg: string): boolean {
  if (KNOWN_PAYMENT_PACKAGES.has(pkg)) return true;
  return pkg
    .toLowerCase()
    .split(".")
    .some(
      (segment) =>
        segment.includes("pay") ||
        segment.includes("upi") ||
        segment.includes("wallet") ||
        segment.includes("bank") ||
        segment.includes("paisa"),
    );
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
      hideFromPayments: isPaymentLikePackage(app.id),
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
      if (typeof entry.limit === "number" && entry.limit >= 5 && entry.limit <= 300) {
        defaults[id].limit = entry.limit;
      }
      if (typeof entry.allowSkipDelay === "boolean") defaults[id].allowSkipDelay = entry.allowSkipDelay;
      if (typeof entry.productiveCheck === "boolean") defaults[id].productiveCheck = entry.productiveCheck;
      if (typeof entry.milestoneNudges === "boolean") defaults[id].milestoneNudges = entry.milestoneNudges;
      if (typeof entry.allowFocusSession === "boolean") defaults[id].allowFocusSession = entry.allowFocusSession;
      if (typeof entry.hideFromPayments === "boolean") defaults[id].hideFromPayments = entry.hideFromPayments;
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

/**
 * P8F-16: apps eligible for the Focus session allowed-apps picker.
 * Useful apps are always eligible; Distracting and Need Friction apps appear
 * only when their Manage App `allowFocusSession` toggle is enabled.
 */
export function focusEligibleApps(
  apps: InstalledApp[],
  settings: Record<string, ReclaimAppSetting>
): InstalledApp[] {
  return apps.filter((app) => {
    const s = settings[app.id];
    if (!s) return true;
    return s.category === "Useful" || s.allowFocusSession;
  });
}

export function loadFocusAllowedIds(eligible: InstalledApp[], settings: Record<string, ReclaimAppSetting>): string[] {
  try {
    const raw = readString(FOCUS_ALLOWED_APPS_KEY, "");
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const eligibleSet = new Set(eligible.map((a) => a.id));
        return parsed.filter((id): id is string => typeof id === "string" && eligibleSet.has(id));
      }
    }
  } catch {
    /* ignore malformed stored list */
  }
  // Default: Useful apps, plus apps whose Manage App toggle allows them.
  return eligible
    .filter((app) => {
      const s = settings[app.id];
      return !s || s.category === "Useful" || s.allowFocusSession;
    })
    .map((a) => a.id);
}

export function saveFocusAllowedIds(ids: string[]): void {
  writeString(FOCUS_ALLOWED_APPS_KEY, JSON.stringify(ids));
  syncReclaimEnforcement();
}
