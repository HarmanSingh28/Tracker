import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getQueryParamSnapshot,
  setQueryParam,
  subscribeQueryParams,
} from "./query-params";

describe("query-params utility", () => {
  let locationSearch = "";
  let popstateListeners: Array<(e: Event) => void> = [];

  // The notification is deferred to a microtask (see the insertion-effect
  // guard in query-params.ts), so tests flush one microtask round to observe
  // it. The flush is queued AFTER the pending notify, so one await is enough.
  const flushNotification = () => new Promise<void>((resolve) => queueMicrotask(resolve));

  beforeEach(() => {
    locationSearch = "";
    popstateListeners = [];

    const mockHistory = {
      pushState: vi.fn((_state: unknown, _title: string, url?: string | URL | null) => {
        if (typeof url === "string") {
          const qIndex = url.indexOf("?");
          locationSearch = qIndex !== -1 ? url.slice(qIndex) : "";
        }
      }),
      replaceState: vi.fn((_state: unknown, _title: string, url?: string | URL | null) => {
        if (typeof url === "string") {
          const qIndex = url.indexOf("?");
          locationSearch = qIndex !== -1 ? url.slice(qIndex) : "";
        }
      }),
    };

    const mockWindow = {
      get location() {
        return {
          get search() {
            return locationSearch;
          },
          pathname: "/planner",
        };
      },
      history: mockHistory,
      addEventListener: vi.fn((event: string, cb: (e: Event) => void) => {
        if (event === "popstate") popstateListeners.push(cb);
      }),
      removeEventListener: vi.fn((event: string, cb: (e: Event) => void) => {
        if (event === "popstate") {
          popstateListeners = popstateListeners.filter((l) => l !== cb);
        }
      }),
    };

    vi.stubGlobal("window", mockWindow);
  });

  it("returns null when the parameter is not present in the URL", () => {
    expect(getQueryParamSnapshot("date")).toBeNull();
  });

  it("returns the parameter value when present in the URL", () => {
    locationSearch = "?date=2026-11-13";
    expect(getQueryParamSnapshot("date")).toBe("2026-11-13");
  });

  it("does NOT notify synchronously inside pushState (React insertion-effect guard)", async () => {
    // Next.js applies navigations from a useInsertionEffect; a synchronous
    // listener there calls setState mid-effect and React throws
    // "useInsertionEffect must not schedule updates". Pin the deferral.
    const callback = vi.fn();
    const unsubscribe = subscribeQueryParams(callback);

    window.history.pushState(null, "", "/planner?date=2026-11-17");
    expect(callback).not.toHaveBeenCalled();

    await flushNotification();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(getQueryParamSnapshot("date")).toBe("2026-11-17");

    unsubscribe();
  });

  it("coalesces several navigations in one task into one notification", async () => {
    const callback = vi.fn();
    const unsubscribe = subscribeQueryParams(callback);

    window.history.pushState(null, "", "/planner?date=2026-11-17");
    window.history.pushState(null, "", "/planner?date=2026-11-18");

    await flushNotification();
    expect(callback).toHaveBeenCalledTimes(1);
    // The listeners read the CURRENT snapshot, so the last navigation wins.
    expect(getQueryParamSnapshot("date")).toBe("2026-11-18");

    unsubscribe();
  });

  it("notifies subscriber when history.pushState is called", async () => {
    const callback = vi.fn();
    const unsubscribe = subscribeQueryParams(callback);

    window.history.pushState(null, "", "/planner?date=2026-11-14");
    await flushNotification();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(getQueryParamSnapshot("date")).toBe("2026-11-14");

    unsubscribe();
  });

  it("notifies subscriber when history.replaceState is called", async () => {
    const callback = vi.fn();
    const unsubscribe = subscribeQueryParams(callback);

    window.history.replaceState(null, "", "/planner?date=2026-11-15");
    await flushNotification();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(getQueryParamSnapshot("date")).toBe("2026-11-15");

    unsubscribe();
  });

  it("notifies subscriber on popstate event", async () => {
    const callback = vi.fn();
    const unsubscribe = subscribeQueryParams(callback);

    for (const listener of popstateListeners) {
      listener(new Event("popstate"));
    }
    await flushNotification();
    expect(callback).toHaveBeenCalledTimes(1);

    unsubscribe();
  });

  it("stops notifying after unsubscribing", async () => {
    const callback = vi.fn();
    const unsubscribe = subscribeQueryParams(callback);

    unsubscribe();
    window.history.pushState(null, "", "/planner?date=2026-11-16");
    await flushNotification();
    expect(callback).not.toHaveBeenCalled();
  });

  it("preserves stable scalar equality for unchanged parameter across navigations", () => {
    locationSearch = "?date=2026-11-13&tab=1";
    const first = getQueryParamSnapshot("date");

    locationSearch = "?date=2026-11-13&tab=2";
    const second = getQueryParamSnapshot("date");

    expect(first).toBe("2026-11-13");
    expect(second).toBe("2026-11-13");
    expect(first === second).toBe(true);
  });

  describe("setQueryParam", () => {
    it("replaces one value and keeps every other key", () => {
      locationSearch = "?date=2026-11-13&day=11&import=abc";
      setQueryParam("date", "2026-11-14");

      expect(getQueryParamSnapshot("date")).toBe("2026-11-14");
      expect(getQueryParamSnapshot("day")).toBe("11");
      expect(getQueryParamSnapshot("import")).toBe("abc");
    });

    it("removes only the named key when the value is null", () => {
      locationSearch = "?date=2026-11-13&import=abc";
      setQueryParam("import", null);

      // The date the schedule screens were opened with must survive: this is
      // the exact regression that made both pages fall back to today.
      expect(getQueryParamSnapshot("date")).toBe("2026-11-13");
      expect(getQueryParamSnapshot("import")).toBeNull();
    });

    it("does not touch history when the value is already correct", () => {
      locationSearch = "?date=2026-11-13";
      const spy = vi.spyOn(window.history, "replaceState");
      setQueryParam("date", "2026-11-13");
      expect(spy).not.toHaveBeenCalled();
    });

    it("notifies subscribers once", async () => {
      locationSearch = "?date=2026-11-13";
      const callback = vi.fn();
      const unsubscribe = subscribeQueryParams(callback);

      setQueryParam("date", "2026-11-15");
      await flushNotification();

      expect(callback).toHaveBeenCalledTimes(1);
      expect(getQueryParamSnapshot("date")).toBe("2026-11-15");
      unsubscribe();
    });
  });
});
