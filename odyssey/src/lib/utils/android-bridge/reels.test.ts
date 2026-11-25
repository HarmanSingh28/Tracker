import { describe, it, expect } from "vitest";
import { parseReelStatus, isCountingUnhealthy } from "./reels";

describe("reels bridge utils", () => {
  it("parses empty status", () => {
    const res = parseReelStatus(null);
    expect(res.enabled).toBe(false);
    expect(res.count).toBeNull();
  });

  it("parses valid status JSON", () => {
    const raw = JSON.stringify({
      enabled: true,
      serviceHealthy: true,
      count: 14,
      today: "2026-11-25",
      activeLimit: 25,
      pendingLimit: -1,
    });
    const res = parseReelStatus(raw);
    expect(res.enabled).toBe(true);
    expect(res.serviceHealthy).toBe(true);
    expect(res.count).toBe(14);
    expect(res.today).toBe("2026-11-25");
    expect(res.activeLimit).toBe(25);
  });

  it("detects unhealthy service", () => {
    expect(isCountingUnhealthy({ enabled: true, serviceHealthy: false, count: 0, today: "", activeLimit: 25, pendingLimit: -1 })).toBe(true);
    expect(isCountingUnhealthy({ enabled: true, serviceHealthy: true, count: 0, today: "", activeLimit: 25, pendingLimit: -1 })).toBe(false);
  });
});
