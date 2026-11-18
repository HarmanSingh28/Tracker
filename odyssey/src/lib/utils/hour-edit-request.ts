/**
 * BUG-26. The hourly reminder's "Update Task" tap tells the app which hour to
 * edit, but the notification can arrive while ANY screen is on top -- and on a
 * cold start it arrives while the start page is still redirecting. This is a
 * one-shot hand-off from the phone's signal to the Planner's existing
 * hour-edit window: the request survives until that window opens, then clears.
 *
 * Deliberately a request, not a store: a stored hour that outlives its window
 * would re-open the editor on every later navigation (the BUG-25 class).
 */
import { localDateStr } from "@/lib/utils/local-date";

export interface HourEditRequest {
  hour: number;
  date: string;
}

let pending: HourEditRequest | null = null;
let lastDelivered: { request: HourEditRequest; at: number } | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** The phone app adds `?openHour=N` to the page it loads on a cold start. */
export function parseOpenHourParam(search: string): number | null {
  const raw = new URLSearchParams(search).get("openHour");
  if (raw === null) return null;
  const hour = Number(raw);
  return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : null;
}

export function subscribeHourEdit(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Cached by identity for `useSyncExternalStore` -- never a fresh object. */
export function getHourEditRequest(): HourEditRequest | null {
  return pending;
}

export function requestHourEdit(hour: unknown): void {
  if (typeof hour !== "number" || !Number.isInteger(hour) || hour < 0 || hour > 23) return;
  const now = new Date();
  // At 23:57 the reminder announces MIDNIGHT, which belongs to tomorrow
  // (same date rule the notification worker uses). Every other hour is today.
  const date =
    hour === 0 && now.getHours() === 23
      ? localDateStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))
      : localDateStr(now);
  // A cold start from a notification delivers the SAME hour twice: in the
  // opening URL and again in the event 600ms later. Without this guard the
  // second delivery would re-open the window and overwrite a title already
  // being typed. Two seconds covers that gap; a genuinely new request for the
  // same hour is still accepted after it.
  if (
    lastDelivered &&
    lastDelivered.request.hour === hour &&
    lastDelivered.request.date === date &&
    Date.now() - lastDelivered.at < 2000
  ) {
    return;
  }
  pending = { hour, date };
  emit();
}

export function clearHourEditRequest(): void {
  if (!pending) return;
  lastDelivered = { request: pending, at: Date.now() };
  pending = null;
  emit();
}
