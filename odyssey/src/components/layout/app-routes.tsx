"use client";

import dynamic from "next/dynamic";
import { memo, type ReactNode } from "react";

/**
 * P0-T10 -- the shell's route table, kept out of `app-shell.tsx` so the shell
 * stays readable (and under the 250-line component limit).
 *
 * Every screen is a lazy `dynamic({ ssr: false })` import: the routes read
 * localStorage / the store on frame 0, so they were already client-only in
 * practice, and lazy imports keep a screen's code out of the first paint of the
 * screen the user actually opened.
 */
const LazyHome = dynamic(() => import("@/app/page"), { ssr: false });
const LazyPlanner = dynamic(() => import("@/app/planner/page"), { ssr: false });
const LazyHabits = dynamic(() => import("@/app/habits/page"), { ssr: false });
const LazyJourney = dynamic(() => import("@/app/journey/page"), { ssr: false });
const LazyStats = dynamic(() => import("@/app/stats/page"), { ssr: false });
const LazyFocus = dynamic(() => import("@/app/focus/page"), { ssr: false });
const LazyStatsHabits = dynamic(() => import("@/app/stats/habits/page"), { ssr: false });
const LazyProfile = dynamic(() => import("@/app/profile/page"), { ssr: false });
const LazyDaySchedule = dynamic(() => import("@/app/day-schedule/page"), { ssr: false });

export const routeTable: Record<string, ReactNode> = {
  "/": <LazyHome />,
  "/planner": <LazyPlanner />,
  "/habits": <LazyHabits />,
  "/journey": <LazyJourney />,
  "/stats": <LazyStats />,
  "/focus": <LazyFocus />,
  "/stats/habits": <LazyStatsHabits />,
  "/profile": <LazyProfile />,
  "/day-schedule": <LazyDaySchedule />,
};

/**
 * P0-T10 -- the order screens warm in, owner instruction 2026-11-13. The
 * screen the user opens renders immediately and is never kept waiting by the
 * others; the rest then load one at a time, in the order the owner named:
 * planner, habits, journey, stats, focus (P8F-1), then the sub-screens.
 *
 * "one at a time" is the load-bearing part. Mounting every screen at once put
 * all ten screens' chunk fetches and first data reads on the same frames as
 * the screen the user is actually looking at. A screen is loaded, mounted and
 * rendered once before the next one starts, so the visible screen always gets
 * the device first.
 *
 * `/` is deliberately NOT in this list: it navigates on mount when onboarding
 * is not done (redirects to planner), so mounting it in the background would
 * drag the user off the screen they are reading. It mounts on the user's first
 * real visit -- and stays alive after that -- with only its code prefetched
 * in the background.
 */
export const warmOrder = [
  "/planner",
  "/habits",
  "/journey",
  "/stats",
  // P8F-1: the fifth main tab (owner 2026-11-23), warmed with the other four.
  "/focus",
  // Sub-screens: after the main tabs, so they never compete with a
  // screen the user may open first.
  "/stats/habits",
  "/profile",
  "/day-schedule",
];

export const prefetchOrder: Array<[string, () => Promise<unknown>]> = [
  // The onboarding flow runs on "/" and is last -- it is only ever the first
  // screen, and once onboarding is done it immediately redirects to planner.
  ["/", () => import("@/app/page")],
];

/** Every path the shell keeps alive, in warm-then-prefetch order. */
export const routes = [...warmOrder, ...prefetchOrder.map(([path]) => path)];

export interface RouteViewProps {
  route: string;
  active: boolean;
  children: ReactNode;
}

/**
 * P0-T12 -- strictly memoized screen container.
 *
 * When navigating between tabs, only the leaving tab (active: true -> false)
 * and entering tab (active: false -> true) re-render to toggle `.hidden`.
 * The other keep-alive tabs have active: false -> false, so React bails out
 * without inspecting, diffing, or running any component effects within them.
 */
export const RouteView = memo(
  function RouteView({ route, active, children }: RouteViewProps) {
    return (
      <div
        data-route={route}
        className={`page-transition min-h-full ${active ? "" : "hidden"}`}
        aria-hidden={!active}
      >
        {children}
      </div>
    );
  },
  (prev, next) => prev.active === next.active && prev.route === next.route
);

