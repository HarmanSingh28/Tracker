import { describe, it, expect } from "vitest";
import { parseReelStatus, isCountingUnhealthy, topReelApps, hourlyReelBars } from "./reels";

describe("reels bridge utils", () => {
  it("parses empty status", () => {
    const res = parseReelStatus(null);
    expect(res.enabled).toBe(false);
    expect(res.count).toBeNull();
    expect(res.byApp).toEqual({});
    expect(res.byHour).toEqual({});
  });

  it("parses valid status JSON with byApp and byHour splits", () => {
    const raw = JSON.stringify({
      enabled: true,
      serviceHealthy: true,
      count: 14,
      today: "2026-11-25",
      activeLimit: 25,
      pendingLimit: -1,
      byApp: { "com.google.android.youtube": 10, "com.instagram.android": 4 },
      byHour: { "9": 6, "21": 8 },
    });
    const res = parseReelStatus(raw);
    expect(res.enabled).toBe(true);
    expect(res.serviceHealthy).toBe(true);
    expect(res.count).toBe(14);
    expect(res.today).toBe("2026-11-25");
    expect(res.activeLimit).toBe(25);
    expect(res.byApp).toEqual({ "com.google.android.youtube": 10, "com.instagram.android": 4 });
    expect(res.byHour).toEqual({ "9": 6, "21": 8 });
  });

  it("detects unhealthy service", () => {
    expect(isCountingUnhealthy({ enabled: true, serviceHealthy: false, fallbackActive: false, count: 0, today: "", activeLimit: 25, pendingLimit: -1, byApp: {}, byHour: {} })).toBe(true);
    expect(isCountingUnhealthy({ enabled: true, serviceHealthy: true, fallbackActive: false, count: 0, today: "", activeLimit: 25, pendingLimit: -1, byApp: {}, byHour: {} })).toBe(false);
  });

  it("aggregates top apps and 24-hour reel bars", () => {
    const apps = topReelApps({
      "com.zhiliaoapp.musically": 5,
      "com.ss.android.ugc.trill": 3,
      "com.google.android.youtube": 12,
    });
    expect(apps).toEqual([
      { label: "YouTube", count: 12 },
      { label: "TikTok", count: 8 },
    ]);

    const bars = hourlyReelBars({ "0": 2, "14": 7 });
    expect(bars).toHaveLength(24);
    expect(bars[0]).toEqual({ hour: 0, count: 2 });
    expect(bars[14]).toEqual({ hour: 14, count: 7 });
    expect(bars[23]).toEqual({ hour: 23, count: 0 });
  });
});
