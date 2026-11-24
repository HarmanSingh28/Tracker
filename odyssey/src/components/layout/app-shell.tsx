"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { Header } from "./header";
import { BottomNav } from "./bottom-nav";
import { FloatingFeedbackButton } from "@/components/feedback/feedback-modal";
import { isAndroidApp, syncCurrentScheduleToNative } from "@/lib/utils/android-bridge";
import { hasNativeChrome, readChromeColors, syncNativeChrome } from "@/lib/utils/native-chrome";
import { useUserStore } from "@/lib/stores/user-store";
import { setActiveRoute } from "@/lib/utils/route-active";
import { parseOpenHourParam, requestHourEdit } from "@/lib/utils/hour-edit-request";
import { isLowEndDevice } from "@/lib/utils/low-end";
import { useKeyboardShortcuts } from "@/lib/hooks/use-keyboard-shortcuts";
import { RouteView, prefetchOrder, routeTable, routes, warmOrder } from "./app-routes";

// PERF-5 -- two modals whose job is to appear while the user is already in the
// app: the evening reminder (which waits for the clock to reach 20:00) and the
// app-update notice (which waits for a version check). Both were statically
// imported by the shell, so their code -- and the database and journey helpers
// they pull in -- was part of every screen's first paint in order to render
// nothing. They are loaded after the first paint now: nothing about when they
// are allowed to appear changes, only whether the screen had to wait for them.
const EveningReminderModal = dynamic(
  () => import("@/components/notifications/evening-reminder-modal").then((m) => m.EveningReminderModal),
  { ssr: false }
);
const AppUpdateModal = dynamic(
  () => import("@/components/common/app-update-modal").then((m) => m.AppUpdateModal),
  { ssr: false }
);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [afterPaint, setAfterPaint] = useState(false);
  // The server has no bridge, so a plain useState initializer would freeze the
  // SSR chrome into the DOM when hydration disagrees. useSyncExternalStore lets
  // React reconcile against the real client snapshot after hydration.
  const nativeChrome = useSyncExternalStore(
    () => () => {},
    () => hasNativeChrome(),
    () => false
  );
  // The native shell confirms it has drawn its bars. Until then the web bars
  // stay put, so a bridge call that never lands cannot leave no chrome at all.
  const [chromeReady, setChromeReady] = useState(false);
  useEffect(() => {
    const onReady = () => setChromeReady(true);
    window.addEventListener("odyssey:chrome-ready", onReady);
    return () => window.removeEventListener("odyssey:chrome-ready", onReady);
  }, []);
  const isNativeApp = useSyncExternalStore(
    () => () => {},
    () => isAndroidApp(),
    () => false
  );
  // Inside the APK, bars that are still drawn by the page must not stretch.
  // Only the confirmed native handoff is allowed to restore the page bounce.
  const needsNoBounce = isNativeApp && !(nativeChrome && chromeReady);
  useEffect(() => {
    const root = document.documentElement;
    if (needsNoBounce) root.dataset.noOverscroll = "1";
    else delete root.dataset.noOverscroll;
    return () => { delete root.dataset.noOverscroll; };
  }, [needsNoBounce]);

  const daysComplied = useUserStore((state) => state.daysComplied);
  useKeyboardShortcuts();

  // P0-T10 means a screen is never remounted, so "I am visible again" is the
  // only signal a screen has to re-read data another screen may have written.
  // Screens subscribe (`useOnBecomeActive`); the shell owns the truth.
  useEffect(() => {
    setActiveRoute(pathname);
  }, [pathname]);

  // PERF-21: hand the native bars their colours and state. The web shell stops
  // drawing its own copies when they exist, so the content can keep its edge
  // stretch without stretching the chrome.
  const bypassChrome = pathname === "/" || pathname === "/day-schedule";
  useEffect(() => {
    if (!nativeChrome) return;
    syncNativeChrome({
      visible: !bypassChrome,
      activeRoute: pathname,
      days: daysComplied,
      ...readChromeColors(),
    });
  }, [nativeChrome, bypassChrome, pathname, daysComplied, afterPaint]);

  // BUG-26: the phone's hourly reminder fires this event when "Update Task"
  // is tapped. The Planner owns the hour-edit window, so hand it the hour and
  // bring that screen forward; the request stays pending until the window
  // opens. Refs keep the listener out of router-identity churn (BUG-25):
  // Next 16's `useRouter()` is a new object on every navigation.
  const router = useRouter();
  const pathnameRef = useRef(pathname);
  const routerRef = useRef(router);
  // Captured on first client render, before the start page's redirect strips
  // the `?openHour=` the APK appends when the app was closed at tap time.
  // A state initializer (not a ref write during render) also keeps the React
  // Compiler happy; the value is never rendered, so hydration cannot disagree.
  const [coldSearch] = useState(() =>
    typeof window !== "undefined" ? window.location.search : ""
  );

  useEffect(() => {
    pathnameRef.current = pathname;
    routerRef.current = router;
  }, [pathname, router]);

  // PERF-21: taps on the native bars arrive as events; forward them to the
  // existing routes. Runs after the refs above are written.
  useEffect(() => {
    if (!nativeChrome) return;
    const onNavigate = (event: Event) => {
      const route = (event as CustomEvent<{ route?: unknown }>).detail?.route;
      if (typeof route === "string" && routes.includes(route) && route !== pathnameRef.current) {
        routerRef.current.push(route);
      }
    };
    const onProfile = () => routerRef.current.push("/profile");
    window.addEventListener("odyssey:navigate", onNavigate);
    window.addEventListener("odyssey:open-profile", onProfile);
    return () => {
      window.removeEventListener("odyssey:navigate", onNavigate);
      window.removeEventListener("odyssey:open-profile", onProfile);
    };
  }, [nativeChrome]);

  useEffect(() => {
    const onOpenHour = (event: Event) => {
      const detail = (event as CustomEvent<{ hour?: unknown }>).detail;
      requestHourEdit(detail?.hour);
      if (pathnameRef.current !== "/planner") routerRef.current.push("/planner");
    };
    const coldHour = parseOpenHourParam(coldSearch);
    if (coldHour !== null) requestHourEdit(coldHour);
    window.addEventListener("odyssey:open-hour-edit", onOpenHour);

    // P8F-9: the focus notification's tap arrives as a URL param on a cold
    // start and again as an event once the page settles. One guard, one push.
    let focusOpened = false;
    const goFocus = () => {
      if (focusOpened) return;
      focusOpened = true;
      if (pathnameRef.current !== "/focus") routerRef.current.push("/focus");
    };
    const onOpenFocus = () => goFocus();
    // On a cold start the root page also redirects to /planner on mount. Let
    // that settle first, then replace it so the notification always lands on
    // Focus instead of racing the redirect and losing.
    let coldTimer: number | undefined;
    if (new URLSearchParams(coldSearch).has("openFocus")) {
      coldTimer = window.setTimeout(() => {
        if (focusOpened) return;
        focusOpened = true;
        if (pathnameRef.current !== "/focus") routerRef.current.replace("/focus");
      }, 1200);
    }
    window.addEventListener("odyssey:open-focus", onOpenFocus);

    return () => {
      window.removeEventListener("odyssey:open-hour-edit", onOpenHour);
      window.removeEventListener("odyssey:open-focus", onOpenFocus);
      if (coldTimer !== undefined) window.clearTimeout(coldTimer);
    };
  }, [coldSearch]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setAfterPaint(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // PERF-7e: one flag, once per document. On devices the plan's heuristics
  // call low-end, CSS (see globals.css) swaps every live backdrop-filter pass
  // for the element's flat translucent background. Never loads anything, never
  // runs a timer, and a failure to detect costs only the blur the device
  // already paid.
  useEffect(() => {
    try {
      if (isLowEndDevice(navigator as Navigator & { deviceMemory?: number })) {
        document.documentElement.dataset.lowend = "1";
      }
    } catch {
      // detection must never block paint
    }
  }, []);

  // Keep native Android widgets & notifications always up-to-date with live schedule
  useEffect(() => {
    syncCurrentScheduleToNative();

    const handleFocusSync = () => {
      if (document.visibilityState === "visible") {
        syncCurrentScheduleToNative();
      }
    };

    window.addEventListener("focus", handleFocusSync);
    document.addEventListener("visibilitychange", handleFocusSync);
    return () => {
      window.removeEventListener("focus", handleFocusSync);
      document.removeEventListener("visibilitychange", handleFocusSync);
    };
  }, []);

  // Staged warm-up (owner instruction 2026-11-13). `mountedRoutes` holds the
  // routes whose screens exist in the DOM; the current route always joins it
  // immediately, the rest follow one at a time in `warmOrder`.
  const [mountedRoutes, setMountedRoutes] = useState<string[]>(() => [pathname]);

  // Warm-up chain. Started once, from the screen the user landed on, and only
  // AFTER that screen has rendered its own content; a route the user navigates
  // to joins through the render below without waiting for the chain.
  const initialPathRef = useRef(pathname);
  const chainFrameRef = useRef<number>(0);
  const fallbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const pending = warmOrder.filter((route) => route !== initialPathRef.current);
    let cancelled = false;

    const mountNext = () => {
      const next = pending.shift();
      if (!next) return false;
      setMountedRoutes((prev) => (prev.includes(next) ? prev : [...prev, next]));
      return true;
    };

    const step = () => {
      if (cancelled) return;
      if (!mountNext()) {
        // Mount chain done -- prefetch the code of the two screens that must
        // not be background-mounted (see warmOrder's comment).
        const prefetch = (index: number) => {
          if (cancelled || index >= prefetchOrder.length) return;
          const [path, load] = prefetchOrder[index];
          if (path !== initialPathRef.current) void load();
          requestAnimationFrame(() => prefetch(index + 1));
        };
        requestAnimationFrame(() => prefetch(0));
        return;
      }
      // Two frames: the first lets the screen just mounted reach the screen,
      // the second gives its chunk fetch/parse a head start before the next
      // screen queues behind it.
      requestAnimationFrame(() => {
        if (cancelled) return;
        requestAnimationFrame(step);
      });
    };

    // P0-T11: the chain used to start on a bare rAF from this effect, and later
    // on requestIdleCallback. Both fire while React is still hydrating and the
    // initial bundles are still executing -- the browser reports "idle" between
    // React's slices -- and the first background screen's chunk fetch + parse +
    // render then stole ~220 ms from the screen the user actually opened
    // (content landed ~760 ms instead of ~540 ms, measured A/B, 3 runs each).
    //
    // The reliable signal is the landing screen itself: the warm-up starts only
    // once the route the user opened has rendered real content (its wrapper has
    // children with actual text, i.e. its lazy chunk has executed and painted).
    // A 4 s fallback covers a landing screen that renders nothing (hard error),
    // so the background warm-up can still proceed.
    const beginChain = () => {
      if (cancelled) return;
      chainFrameRef.current = requestAnimationFrame(step);
    };

    let fallbackTimer: number | null = window.setTimeout(beginChain, 4000);
    fallbackTimerRef.current = fallbackTimer;
    let armed = false;
    const arm = () => {
      if (armed || cancelled) return;
      armed = true;
      if (fallbackTimer !== null) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      // Two frames: let the landing screen's paint settle before the first
      // background mount queues behind it.
      requestAnimationFrame(() => {
        if (cancelled) return;
        requestAnimationFrame(beginChain);
      });
    };

    const observer = new MutationObserver(() => {
      if (cancelled) return;
      const current = document.querySelector(
        `[data-route="${CSS.escape(initialPathRef.current)}"]`
      );
      if (current && current.childElementCount > 0 && (current.textContent || "").length > 80) {
        observer.disconnect();
        arm();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      cancelled = true;
      observer.disconnect();
      cancelAnimationFrame(chainFrameRef.current);
      if (fallbackTimerRef.current !== null) clearTimeout(fallbackTimerRef.current);
    };
    // Runs once: the warm order is a module constant and the chain starts from
    // the landing screen captured at mount.
  }, []);

  // The keep-alive set the DOM shows: everything warmed so far, plus whatever
  // route the user is on right now (mounted the moment they navigate to it).
  const mountedSet = new Set(mountedRoutes);
  mountedSet.add(pathname);

  const routeViews = routes
    .filter((route) => mountedSet.has(route))
    .map((route) => (
      <RouteView
        key={route}
        route={route}
        active={route === pathname}
      >
        {routeTable[route]}
      </RouteView>
    ));

  // A path outside the known route table has no keep-alive entry; render it
  // the plain way rather than showing nothing.
  if (!routes.includes(pathname)) {
    return (
      <>
        {!chromeReady && <Header />}
        <main className="flex-1 pt-14 sm:pt-16 pb-app-content w-full touch-pan-y">
          <div key={pathname} className="page-transition min-h-full">
            {children}
          </div>
        </main>
        <FloatingFeedbackButton />
        {afterPaint && <AppUpdateModal />}
        {!chromeReady && <BottomNav />}
        <EveningReminderModal />
      </>
    );
  }

  return (
    <>
      {!chromeReady && !bypassChrome && <Header />}
      {/* BUG-25: routeViews live in ONE stable tree position. Toggling them in
          and out of <main> on the day-schedule transition unmounted and
          remounted every keep-alive screen (P0-T10 broken) -- including the
          hidden start page, whose mount effect then re-fired its redirect and
          flung the user back to the Planner ~70 ms after Quick Schedule
          opened. The chrome toggles around the screens; the screens do not. */}
      <main
        className={`flex-1 w-full touch-pan-y ${
          bypassChrome ? "" : "pt-14 sm:pt-16 pb-app-content"
        }`}
      >
        {routeViews}
      </main>
      {!nativeChrome && !bypassChrome && <FloatingFeedbackButton />}
      {afterPaint && <AppUpdateModal />}
      {!chromeReady && !bypassChrome && <BottomNav />}
      {!bypassChrome && <EveningReminderModal />}
    </>
  );
}
