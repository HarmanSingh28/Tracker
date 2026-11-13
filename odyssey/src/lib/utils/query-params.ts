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
 * Returns `null` on the server or when the router has not mounted.
 */

import { useSyncExternalStore } from "react";

let listeners: Array<() => void> = [];

function notify() {
  for (const listener of listeners) {
    listener();
  }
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
