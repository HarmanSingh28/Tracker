import { callNative } from "./core";
import { readString } from "../logger";

const SETTINGS_KEY = "odyssey_reclaim_app_settings";
const FOCUS_ALLOWED_KEY = "odyssey_focus_allowed_apps";

/**
 * D10: mirror the Reclaim choices (stored by the web layer) into native prefs
 * so the Accessibility service can enforce category limits, launch delay,
 * focus blocking, milestone nudges and hide-from-payments. Read-only mirror:
 * the web layer remains the only writer of the choices themselves.
 */
export function syncReclaimEnforcement(): void {
  let apps: unknown = {};
  try {
    const parsed: unknown = JSON.parse(readString(SETTINGS_KEY, "{}"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) apps = parsed;
  } catch {
    /* malformed stored settings sync as empty; enforcement stays inert */
  }
  let focusAllowed: string[] = [];
  try {
    const parsed: unknown = JSON.parse(readString(FOCUS_ALLOWED_KEY, "[]"));
    if (Array.isArray(parsed)) {
      focusAllowed = parsed.filter((id): id is string => typeof id === "string");
    }
  } catch {
    /* ignore malformed stored list */
  }
  callNative<boolean>("syncReclaimEnforcement", JSON.stringify({ apps, focusAllowed }));
}
