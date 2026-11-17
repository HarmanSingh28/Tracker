/**
 * Query params without the re-render storm.
 *
 * `useSearchParams()` hands back a NEW object identity on every navigation of
 * the app shell -- even when no query value changed -- so any screen holding
 * it re-renders on every tab switch. Under keep-alive (P0-T10) that means a
 * hidden screen silently re-renders on every navigation while the user is
 * looking at another one (measured: the quick-schedule screen re-rendered and
 * re-autosized all 24 of its textareas on EVERY tab switch, ~400 ms CPU on a
 * 6x-throttled CPU).
 *
 * This hook reads query values directly via `useSyncExternalStore` from
 * `window.location.search`, subscribing to browser `popstate` and patched
 * `pushState`/`replaceState` events. It returns the NAMED value as a stable
 * primitive (string | null). When unrelated navigations happen, the primitive
 * value does not change (`===`), so React bails out of re-rendering entirely.
 *
 * The notification is deferred to a coalesced microtask. Next.js applies App
 * Router navigations by calling `window.history.pushState` from inside a
 * `useInsertionEffect`, and a synchronous listener would call `setState`
 * during that effect. React throws "useInsertionEffect must not schedule
 * updates". A microtask runs after the commit task unwinds, and listeners
 * only ever read the CURRENT snapshot, so coalescing loses nothing.
 *
 * Returns `null` on the server or when the router has not mounted.
 */

import { useSyncExternalStore } from "react";

let listeners: Array<() => void> = [];

let notifyScheduled = false;
function notify() {
  if (notifyScheduled) return;
  notifyScheduled = true;
  queueMicrotask(() => {
    notifyScheduled = false;
    for (const listener of listeners) {
      listener();
    }
  });
}

let lastPatchedWindow: unknown = null;
function ensureHistoryPatched() {
  if (typeof window === "undefined") return;
  if (lastPatchedWindow === window) return;
  lastPatchedWindow = window;

  const originalPush = window.history.pushState;
  const originalReplace = window.history.replaceState;

  window.history.pushState = function (...args) {
    const res = originalPush.apply(this, args);
    notify();
    return res;
  };

  window.history.replaceState = function (...args) {
    const res = originalReplace.apply(this, args);
    notify();
    return res;
  };

  window.addEventListener("popstate", notify);
}

export function subscribeQueryParams(onStoreChange: () => void): () => void {
  ensureHistoryPatched();
  listeners.push(onStoreChange);
  return () => {
    listeners = listeners.filter((l) => l !== onStoreChange);
  };
}

export function getQueryParamSnapshot(name: string): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(name);
}

/**
 * One query value, as a stable primitive. Re-renders only when THIS value
 * actually changes -- not when an unrelated navigation happens.
 */
export function useQueryParam(name: string): string | null {
  return useSyncExternalStore(
    subscribeQueryParams,
    () => getQueryParamSnapshot(name),
    () => null
  );
}

/**
 * Replace ONE query value, keeping every other key, and notify the screens
 * that read it. `null` removes the key.
 *
 * This exists so no screen ever rewrites the whole search string on a shared
 * URL. Under keep-alive the URL belongs to every mounted screen at once: a
 * blind `replaceState(pathname)` on `/habits` (to consume its share link) was
 * wiping the `date` that `/planner` and `/day-schedule` had just been opened
 * with, and both pages silently fell back to today.
 */
export function setQueryParam(name: string, value: string | null): void {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  if (value === null) {
    if (!params.has(name)) return;
    params.delete(name);
  } else {
    if (params.get(name) === value) return;
    params.set(name, value);
  }
  const search = params.toString();
  window.history.replaceState(
    null,
    "",
    window.location.pathname + (search ? `?${search}` : "")
  );
}
