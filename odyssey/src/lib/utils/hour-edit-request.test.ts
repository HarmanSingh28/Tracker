import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  clearHourEditRequest,
  getHourEditRequest,
  parseOpenHourParam,
  requestHourEdit,
  subscribeHourEdit,
} from "./hour-edit-request";

describe("hour-edit request hand-off", () => {
  beforeEach(() => {
    clearHourEditRequest();
  });

  afterEach(() => {
    clearHourEditRequest();
    vi.useRealTimers();
  });

  it("ignores malformed hours instead of opening a wrong one", () => {
    const notify = vi.fn();
    subscribeHourEdit(notify);
    for (const bad of [undefined, null, "9", -1, 24, 9.5, NaN]) {
      requestHourEdit(bad);
    }
    expect(getHourEditRequest()).toBeNull();
    expect(notify).not.toHaveBeenCalled();
  });

  it("holds the request until it is consumed, and notifies once per change", () => {
    const notify = vi.fn();
    const unsubscribe = subscribeHourEdit(notify);
    requestHourEdit(14);
    expect(getHourEditRequest()).toEqual({ hour: 14, date: expect.any(String) });
    expect(notify).toHaveBeenCalledTimes(1);
    clearHourEditRequest();
    expect(getHourEditRequest()).toBeNull();
    expect(notify).toHaveBeenCalledTimes(2);
    unsubscribe();
    requestHourEdit(15);
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it("targets today, except the midnight hour at 23:57 which is tomorrow", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 17, 9, 30));
    requestHourEdit(9);
    expect(getHourEditRequest()?.date).toBe("2026-11-17");

    vi.setSystemTime(new Date(2026, 10, 17, 23, 57));
    requestHourEdit(0);
    expect(getHourEditRequest()?.date).toBe("2026-11-18");
  });

  it("ignores the duplicate delivery a cold start makes", () => {
    requestHourEdit(8);
    clearHourEditRequest();
    const notify = vi.fn();
    subscribeHourEdit(notify);
    requestHourEdit(8);
    expect(getHourEditRequest()).toBeNull();
    expect(notify).not.toHaveBeenCalled();
  });

  it("parses the cold-start URL parameter with the same bounds", () => {
    expect(parseOpenHourParam("?openHour=13")).toBe(13);
    expect(parseOpenHourParam("?date=2026-11-17&openHour=0")).toBe(0);
    expect(parseOpenHourParam("")).toBeNull();
    expect(parseOpenHourParam("?openHour=24")).toBeNull();
    expect(parseOpenHourParam("?openHour=oops")).toBeNull();
  });
});
