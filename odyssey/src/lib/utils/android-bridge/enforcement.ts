import { callNative } from "./core";
import { readString } from "../logger";

const SETTINGS_KEY = "odyssey_reclaim_app_settings";
const ENABLED_KEY = "odyssey_reclaim_enabled";

/** P8F-18: Block Notifications choices (owned here, read by reclaim-settings). */
export const BLOCK_NOTIFICATIONS_ENABLED_KEY = "odyssey_block_notifications_enabled";
export const BLOCK_NOTIFICATIONS_INCLUDE_FRICTION_KEY =
  "odyssey_block_notifications_include_friction";

/**
 * D10: mirror the Reclaim choices (stored by the web layer) into native prefs
 * so the focus watcher can block Distracting apps and add launch friction to
 * Need Friction apps while a session runs. Read-only mirror: the web layer
 * remains the only writer of the choices themselves.
 *
 * Which apps are allowed during a session is decided only by those choices
 * (category + the per-app "Allow in Focus session" toggle in Reclaim): the
 * old setup-sheet allow-list picker was removed 2026-12-09, so `focusAllowed`
 * is always empty and any list stored by older builds is ignored.
 */
export function syncReclaimEnforcement(): void {
  let apps: unknown = {};
  try {
    const parsed: unknown = JSON.parse(readString(SETTINGS_KEY, "{}"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) apps = parsed;
  } catch {
    /* malformed stored settings sync as empty; enforcement stays inert */
  }
  const enabled = readString(ENABLED_KEY, "1") !== "0";
  callNative<boolean>(
    "syncReclaimEnforcement",
    JSON.stringify({
      apps,
      focusAllowed: [],
      enabled,
      blockNotificationsEnabled: readString(BLOCK_NOTIFICATIONS_ENABLED_KEY, "0") === "1",
      blockNotificationsIncludeFriction:
        readString(BLOCK_NOTIFICATIONS_INCLUDE_FRICTION_KEY, "0") === "1",
    })
  );
}
