import { readString, writeString } from "@/lib/utils/logger";
import { callNative } from "./core";

/**
 * BP-1: reel/Shorts count mirror - read-only web view of the native counter.
 *
 * The Accessibility service writes to SharedPreferences; this module reads it
 * via the bridge. All writes (enable/disable/limit) go through bridge calls too,
 * never a second local copy. Local-only, zero upload (ADR 0014).
 *
 * A missing bridge, a refused Accessibility grant, or a malformed payload all
 * degrade to the same honest answer: counting off, no number shown.
 */

export interface ReelStatus {
  /** User has opted counting in. False also covers "bridge absent". */
  enabled: boolean;
  /** Accessibility service is listed as enabled in system settings. */
  serviceHealthy: boolean;
  /** Fallback polling-enforcement tier is running without Accessibility. It never counts reels (exact tier only). */
  fallbackActive: boolean;
  /** Today's exact detected reel count. 0 is genuine zero, null means unavailable. */
  count: number | null;
  /** Local date string, YYYY-MM-DD. Empty when bridge absent. */
  today: string;
  /** Currently active daily limit (10–50). */
  activeLimit: number;
  /** Pending limit to apply at next midnight (-1 = none pending). */
  pendingLimit: number;
  /** Per-package exact reel counts for today. */
  byApp: Record<string, number>;
  /** Per-hour (0..23) exact reel counts for today. */
  byHour: Record<string, number>;
}

const DEFAULT_STATUS: ReelStatus = {
  enabled: false,
  serviceHealthy: false,
  fallbackActive: false,
  count: null,
  today: "",
  activeLimit: 25,
  pendingLimit: -1,
  byApp: {},
  byHour: {},
};

function parseCountMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) {
      result[k] = Math.floor(v);
    }
  }
  return result;
}

export function parseReelStatus(raw: string | null | undefined): ReelStatus {
  if (!raw) return DEFAULT_STATUS;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_STATUS;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return DEFAULT_STATUS;
  const p = parsed as Record<string, unknown>;
  return {
    enabled: p.enabled === true,
    serviceHealthy: p.serviceHealthy === true,
    fallbackActive: p.fallbackActive === true,
    count:
      typeof p.count === "number" && Number.isFinite(p.count) && p.count >= 0
        ? Math.floor(p.count)
        : null,
    today: typeof p.today === "string" ? p.today : "",
    activeLimit:
      typeof p.activeLimit === "number" && p.activeLimit >= 10 && p.activeLimit <= 50
        ? p.activeLimit
        : 25,
    pendingLimit: typeof p.pendingLimit === "number" ? p.pendingLimit : -1,
    byApp: parseCountMap(p.byApp),
    byHour: parseCountMap(p.byHour),
  };
}

const REEL_APP_LABELS: Record<string, string> = {
  "com.zhiliaoapp.musically": "TikTok",
  "com.ss.android.ugc.trill": "TikTok",
  "com.google.android.youtube": "YouTube",
  "com.instagram.android": "Instagram",
  "com.snapchat.android": "Snapchat",
  "com.facebook.katana": "Facebook",
};

/** Top tracked short-video apps sorted by today's exact reel count descending. */
export function topReelApps(byApp: Record<string, number>): Array<{ label: string; count: number }> {
  const grouped: Record<string, number> = {};
  for (const [pkg, count] of Object.entries(byApp)) {
    if (!Number.isFinite(count) || count <= 0) continue;
    const label = REEL_APP_LABELS[pkg] ?? pkg;
    grouped[label] = (grouped[label] ?? 0) + Math.floor(count);
  }
  return Object.entries(grouped)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

/** 24-hour histogram buckets (0..23) for today's exact reels. */
export function hourlyReelBars(byHour: Record<string, number>): Array<{ hour: number; count: number }> {
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    count: Math.max(0, Math.floor(byHour[String(hour)] ?? 0)),
  }));
}

/** Read the current reel status from the native bridge. Returns DEFAULT_STATUS in a browser. */
export function readReelStatus(): ReelStatus {
  return parseReelStatus(callNative<string>("getReelStatus"));
}

export function enableReelCounting(): void {
  callNative<boolean>("enableReelCounting");
}

export function disableReelCounting(): void {
  callNative<boolean>("disableReelCounting");
}

export function resetReelCountToday(): void {
  callNative<boolean>("resetReelCountToday");
}

/** P8F-8: enable the live-count bubble opt-in (requires overlay permission + counting). */
export function enableReelBubble(): void {
  callNative<boolean>("enableReelBubble");
}

/** P8F-8: disable the live-count bubble opt-in. */
export function disableReelBubble(): void {
  callNative<boolean>("disableReelBubble");
}

/** P8F-8: read bubble opt-in state. */
export function isReelBubbleEnabled(): boolean {
  return callNative<boolean>("isReelBubbleEnabled") === true;
}

/** When on, the service disables itself in payment apps and re-enables automatically in any other app. */
export function setHideFromPaymentsEnabled(enabled: boolean): void {
  callNative<boolean>("setHideFromPaymentsEnabled", enabled);
}

/** Opt-in hide-from-payments state. */
export function isHideFromPaymentsEnabled(): boolean {
  return callNative<boolean>("isHideFromPaymentsEnabled") === true;
}

/** Open Android Accessibility settings so the user can enable the service. */
export function openAccessibilitySettings(): void {
  callNative<void>("openAccessibilitySettings");
}

/** P8F-8: open the overlay permission settings screen. */
export function openOverlayPermissionSettings(): void {
  callNative<void>("openOverlayPermissionSettings");
}

/** P8F-8: returns true if overlay permission (SYSTEM_ALERT_WINDOW) is granted. */
export function isOverlayPermissionGranted(): boolean {
  return callNative<boolean>("isOverlayPermissionGranted") === true;
}

/** Set pending limit (10–50). Takes effect next midnight. */
export function setReelLimit(limit: number): void {
  const clamped = Math.max(10, Math.min(50, Math.round(limit)));
  callNative<boolean>("setReelLimit", clamped);
}

/**
 * True when counting is on but the service is unbound (health failure).
 */
export function isCountingUnhealthy(status: ReelStatus): boolean {
  return status.enabled && !status.serviceHealthy;
}
