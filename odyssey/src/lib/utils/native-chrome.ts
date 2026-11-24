import { callNative, hasNative } from "./android-bridge";

/**
 * PERF-21: when the APK draws the header and bottom tabs as native views, the
 * web shell hands them their colours and current state and stops drawing its
 * own copies. Values come from the same CSS tokens as the web chrome, so the
 * two layers share one colour source and follow the theme together.
 */
export interface NativeChromeState {
  visible: boolean;
  activeRoute: string;
  days: number;
  surface: string;
  surfaceLowest: string;
  onSurface: string;
  onSurfaceVariant: string;
  primary: string;
  onPrimary: string;
}

export function hasNativeChrome(): boolean {
  return hasNative("updateNativeChrome");
}

export function syncNativeChrome(state: NativeChromeState): void {
  callNative("updateNativeChrome", [JSON.stringify(state)]);
}

/** Read the live theme tokens; never introduce a second colour source. */
export function readChromeColors(): Omit<NativeChromeState, "visible" | "activeRoute" | "days"> {
  if (typeof document === "undefined") {
    return { surface: "", surfaceLowest: "", onSurface: "", onSurfaceVariant: "", primary: "", onPrimary: "" };
  }
  const style = getComputedStyle(document.documentElement);
  const token = (name: string) => style.getPropertyValue(name).trim();
  return {
    surface: token("--surface"),
    surfaceLowest: token("--surface-container-lowest"),
    onSurface: token("--on-surface"),
    onSurfaceVariant: token("--on-surface-variant"),
    primary: token("--primary"),
    onPrimary: token("--on-primary"),
  };
}
