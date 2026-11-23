import { describe, expect, it } from "vitest";
import { navItems } from "./bottom-nav";
import { TAB_KEYS } from "@/lib/hooks/use-keyboard-shortcuts";

/**
 * CONS-3 / C10: every bottom-nav tab is reachable by a number key, in the same
 * order. A fifth tab added without a fifth key (or vice versa) is exactly the
 * reachability drift this guard exists to catch.
 */
describe("nav / shortcut parity", () => {
  it("maps 1..N onto the nav tabs in order", () => {
    const keys = Object.keys(TAB_KEYS).sort();
    expect(keys).toEqual(navItems.map((_, i) => String(i + 1)));
    expect(keys.map((k) => TAB_KEYS[k])).toEqual(navItems.map((item) => item.path));
  });
});
