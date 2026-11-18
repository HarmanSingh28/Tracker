import { describe, it, expect, vi } from "vitest";
import {
  dismissTopEscape,
  hasOpenDismissible,
  registerEscapeDismiss,
} from "./escape-dismiss";

describe("escape dismiss stack", () => {
  it("closes only the newest panel", () => {
    const first = vi.fn();
    const second = vi.fn();
    const offFirst = registerEscapeDismiss("first", first);
    const offSecond = registerEscapeDismiss("second", second);
    expect(hasOpenDismissible()).toBe(true);

    expect(dismissTopEscape()).toBe(true);
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();

    offSecond();
    dismissTopEscape();
    expect(first).toHaveBeenCalledTimes(1);
    offFirst();
  });

  it("is inert when nothing is open or after listeners unregister", () => {
    const off = registerEscapeDismiss("one", vi.fn());
    off();
    expect(hasOpenDismissible()).toBe(false);
    expect(dismissTopEscape()).toBe(false);
  });
});
