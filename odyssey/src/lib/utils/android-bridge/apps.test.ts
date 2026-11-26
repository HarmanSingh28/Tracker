import { describe, it, expect } from "vitest";
import { parseInstalledApps, DEFAULT_INSTALLED_APPS } from "./apps";

describe("parseInstalledApps", () => {
  it("uses the browser preview list when there is no payload", () => {
    expect(parseInstalledApps(undefined)).toEqual(DEFAULT_INSTALLED_APPS);
  });

  it("honours an empty fallback when the phone answered with nothing", () => {
    expect(parseInstalledApps("[]", [])).toEqual([]);
  });

  it("keeps real launcher apps in the order the phone sent them", () => {
    const raw = JSON.stringify([
      { id: "com.google.android.youtube", label: "YouTube" },
      { id: "com.whatsapp", label: "WhatsApp" },
    ]);
    expect(parseInstalledApps(raw, [])).toEqual([
      { id: "com.google.android.youtube", label: "YouTube" },
      { id: "com.whatsapp", label: "WhatsApp" },
    ]);
  });

  it("drops entries without an id or a label", () => {
    const raw = JSON.stringify([
      { id: "a", label: "A" },
      { id: "", label: "B" },
      { id: "c", label: "" },
    ]);
    expect(parseInstalledApps(raw, [])).toEqual([{ id: "a", label: "A" }]);
  });

  it("falls back on malformed JSON", () => {
    expect(parseInstalledApps("{not json", [])).toEqual([]);
  });
});
