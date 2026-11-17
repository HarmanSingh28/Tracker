/**
 * Which keep-alive screen is on screen right now.
 *
 * P0-T10 keeps every screen mounted and hides the inactive ones. That was a
 * performance win, but it removed the one thing a screen used to rely on to
 * refresh: it is never remounted, so its mount effect never runs again.
 * `/planner` and `/day-schedule` both read `scheduleBlocks`, so an edit made on
 * one stayed invisible on the other until the app was reloaded.
 *
 * The shell publishes the current path here; a screen subscribes and refetches
 * its own data when it comes back into view. Deliberately not a global "data
 * changed" event: both screens already read the database directly, so the only
 * missing signal is "the user is looking at me again".
 */

import { useEffect, useRef, useSyncExternalStore } from "react";

let activeRoute: string | null = null;
let listeners: Array<() => void> = [];

/** Called by the app shell on every pathname change (and once on mount). */
export function setActiveRoute(path: string): void {
  if (activeRoute === path) return;
  activeRoute = path;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

/** True only while `path` is the route the user is looking at. */
export function useIsRouteActive(path: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => activeRoute === path,
    () => false
  );
}

/**
 * Runs `onActive` on the hidden -> visible transition.
 *
 * The ref seeds from the CURRENT value, so a screen that mounts already visible
 * does not re-read: its own load effect just ran. A cold load is the exception
 * -- the shell publishes its route one frame late, so the first render reads
 * "hidden" and the screen refetches once more. That read is cheap and the read
 * token discards the loser, so it is left alone rather than special-cased.
 */
export function useOnBecomeActive(path: string, onActive: () => void): void {
  const active = useIsRouteActive(path);
  const wasActive = useRef(active);
  useEffect(() => {
    if (active && !wasActive.current) onActive();
    wasActive.current = active;
  }, [active, onActive]);
}
