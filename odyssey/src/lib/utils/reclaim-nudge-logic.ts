/**
 * Pure nudge / borrow logic for Reclaim (P8F-14, P8F-15).
 *
 * Nothing here touches React, localStorage, or the Android bridge - it is
 * plain data-in / data-out so every case can be unit-tested without a DOM.
 *
 * D10 (enforcement layer) reads these functions to decide when to fire popups
 * and when to hard-lock an app. The UI reads them to decide what to display.
 */

/** Minutes at which a usage-milestone nudge fires (P8F-14). */
export const MILESTONE_MINUTES = [5, 10, 30, 60, 90, 120] as const;

/**
 * Returns the next milestone minute that comes strictly after `elapsedMinutes`.
 * After 120 m the schedule continues every 30 m (150, 180, …).
 * Returns null when `elapsedMinutes` is negative (should not happen in practice).
 */
export function nextMilestoneMinute(elapsedMinutes: number): number | null {
  if (elapsedMinutes < 0) return null;
  for (const m of MILESTONE_MINUTES) {
    if (m > elapsedMinutes) return m;
  }
  // Past 120 m: every 30 m after 120 m
  const base = 120;
  const step = 30;
  const stepsNeeded = Math.floor((elapsedMinutes - base) / step) + 1;
  return base + stepsNeeded * step;
}

/**
 * True when `elapsedMinutes` exactly hits a scheduled milestone.
 * After 120 m, every 30-minute mark qualifies.
 */
export function isAtMilestone(elapsedMinutes: number): boolean {
  if (elapsedMinutes <= 0) return false;
  if ((MILESTONE_MINUTES as readonly number[]).includes(elapsedMinutes)) return true;
  // After 120 m: 150, 180, 210 … - i.e. (elapsed - 120) divisible by 30
  if (elapsedMinutes > 120 && (elapsedMinutes - 120) % 30 === 0) return true;
  return false;
}

/**
 * Formats elapsed minutes as a human label for milestone messages.
 * Never rude or shaming - warm and honest.
 */
function formatElapsed(minutes: number): string {
  if (minutes < 60) return `${minutes} minutes`;
  if (minutes === 60) return "An hour";
  if (minutes === 90) return "An hour and a half";
  if (minutes % 60 === 0) return `${minutes / 60} hours`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

/**
 * The nudge message shown at a usage milestone (milestone-only variant).
 * Returns null when `elapsedMinutes` is not a milestone.
 * Copy: warm, honest, never rude or shaming.
 */
export function milestoneMessage(
  elapsedMinutes: number,
  appLabel: string,
): string | null {
  if (!isAtMilestone(elapsedMinutes)) return null;
  if (elapsedMinutes === 5) return `You've been on ${appLabel} for 5 minutes.`;
  if (elapsedMinutes === 10) return `10 minutes on ${appLabel}. Was that useful?`;
  if (elapsedMinutes === 30) return `30 minutes on ${appLabel}. Still on track?`;
  if (elapsedMinutes === 60) return `An hour on ${appLabel}. Worth it?`;
  if (elapsedMinutes === 90) return `An hour and a half on ${appLabel}.`;
  // 120 m+ - use h/m format
  const label = formatElapsed(elapsedMinutes);
  return `${label} on ${appLabel}.`;
}

/**
 * True when the combined 10-minute prompt should be shown instead of two
 * separate prompts (both productiveCheck and milestoneNudges are on, elapsed
 * is exactly 10 m). D10 replaces the individual nudge + check with one dialog.
 */
export function isCombinedPrompt(
  elapsedMinutes: number,
  productiveCheck: boolean,
  milestoneNudges: boolean,
): boolean {
  return elapsedMinutes === 10 && productiveCheck && milestoneNudges;
}

/**
 * The copy shown in the combined 10-minute dialog (both toggles on).
 * Not exposed as a separate function - used by milestoneMessage callers who
 * check isCombinedPrompt first, but provided here for completeness.
 */
export function combinedPromptMessage(appLabel: string): string {
  return `10 minutes on ${appLabel}. Were they productive?`;
}

// ─── P8F-15 Borrow logic ─────────────────────────────────────────────────────

/**
 * Maximum minutes the user can borrow from tomorrow's allowance.
 * Equals 50% of `limitMinutes`, rounded down.
 */
export function maxBorrowMinutes(limitMinutes: number): number {
  return Math.floor(limitMinutes / 2);
}

/**
 * True when the app has hit today's limit and the user still has borrow headroom.
 * `usedMs` is today's foreground milliseconds from the usage report.
 * `limitMinutes` is the app's configured daily limit.
 * `borrowedMinutes` is how many minutes have already been borrowed today.
 */
export function canBorrow(
  usedMs: number,
  limitMinutes: number,
  borrowedMinutes: number,
): boolean {
  const usedMinutes = usedMs / 60000;
  // Must have hit the limit
  if (usedMinutes <= limitMinutes) return false;
  // Must still have borrow headroom
  return borrowedMinutes < maxBorrowMinutes(limitMinutes);
}

/**
 * True when the 50% borrow cap is fully exhausted.
 * D10 hard-locks the app when this is true.
 */
export function isBorrowExhausted(
  limitMinutes: number,
  borrowedMinutes: number,
): boolean {
  return borrowedMinutes >= maxBorrowMinutes(limitMinutes);
}

/** Storage key for today's borrow state, keyed by app id + date string. */
export function borrowStorageKey(appId: string, dateStr: string): string {
  return `odyssey_reclaim_borrow_${appId}_${dateStr}`;
}
