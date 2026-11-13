import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getQueryParamSnapshot,
  subscribeQueryParams,
} from "./query-params";

describe("query-params utility", () => {
  let locationSearch = "";
  let popstateListeners: Array<(e: Event) => void> = [];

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

  it("notifies subscriber when history.pushState is called", () => {
    const callback = vi.fn();
    const unsubscribe = subscribeQueryParams(callback);

    window.history.pushState(null, "", "/planner?date=2026-11-14");
    expect(callback).toHaveBeenCalledTimes(1);
    expect(getQueryParamSnapshot("date")).toBe("2026-11-14");

    unsubscribe();
  });

  it("notifies subscriber when history.replaceState is called", () => {
    const callback = vi.fn();
    const unsubscribe = subscribeQueryParams(callback);

    window.history.replaceState(null, "", "/planner?date=2026-11-15");
    expect(callback).toHaveBeenCalledTimes(1);
    expect(getQueryParamSnapshot("date")).toBe("2026-11-15");

    unsubscribe();
  });

  it("notifies subscriber on popstate event", () => {
    const callback = vi.fn();
    const unsubscribe = subscribeQueryParams(callback);

    for (const listener of popstateListeners) {
      listener(new Event("popstate"));
    }
    expect(callback).toHaveBeenCalledTimes(1);

    unsubscribe();
  });

  it("stops notifying after unsubscribing", () => {
    const callback = vi.fn();
    const unsubscribe = subscribeQueryParams(callback);

    unsubscribe();
    window.history.pushState(null, "", "/planner?date=2026-11-16");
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
});
