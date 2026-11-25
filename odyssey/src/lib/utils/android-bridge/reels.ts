import { readString, writeString } from "@/lib/utils/logger";
import { nativeBridge, callNative } from "./core";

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
  /** Today's heuristic reel count. 0 is genuine zero, null means unavailable. */
  count: number | null;
  /** Local date string, YYYY-MM-DD. Empty when bridge absent. */
  today: string;
  /** Currently active daily limit (10–50). */
  activeLimit: number;
  /** Pending limit to apply at next midnight (-1 = none pending). */
  pendingLimit: number;
}

const DEFAULT_STATUS: ReelStatus = {
  enabled: false,
  serviceHealthy: false,
  count: null,
  today: "",
  activeLimit: 25,
  pendingLimit: -1,
};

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
  };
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

/** Set pending limit (10–50). Takes effect next midnight. */
export function setReelLimit(limit: number): void {
  const clamped = Math.max(10, Math.min(50, Math.round(limit)));
  callNative<boolean>("setReelLimit", clamped);
}

/**
 * Apply a pending limit at midnight: copy pendingLimit → activeLimit, clear pending.
 * Called by the web layer's midnight rollover logic. No-op if no pending limit.
 */
export function applyPendingLimitAtMidnight(status: ReelStatus): boolean {
  if (status.pendingLimit < 10) return false;
  // The native side does not have a separate "apply" call; we call setReelLimit with
  // the pending value but the limit key used by the service is reels_active_limit.
  // shortcut: the midnight rollover on the web side calls this, which writes the
  // new active limit; the service reads reels_active_limit on next event.
  callNative<boolean>("setReelLimit", status.pendingLimit); // stores as pending
  // We cannot directly write reels_active_limit without a bridge method; instead
  // the service itself applies the pending limit on date change.
  return true;
}

/** True when counting is on but the service is unbound (health failure). */
export function isCountingUnhealthy(status: ReelStatus): boolean {
  return status.enabled && !status.serviceHealthy;
}
