import { callNative, hasNative } from "./core";

/** P8F-13: launcher apps from the phone, with an honest browser fallback. */
export interface InstalledApp {
  id: string;
  label: string;
}

export const DEFAULT_INSTALLED_APPS: InstalledApp[] = [
  { id: "odyssey", label: "Odyssey" },
  { id: "google", label: "Google" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "drive", label: "Drive" },
  { id: "regain", label: "Regain" },
  { id: "youtube", label: "YouTube" },
  { id: "clock", label: "Clock" },
  { id: "eatsure", label: "EatSure" },
  { id: "brainpal", label: "BrainPal" },
  { id: "calculator", label: "Calculator" },
  { id: "chrome", label: "Chrome" },
  { id: "phone", label: "Phone" },
  { id: "market", label: "App Market" },
  { id: "play", label: "Play Store" },
];

/**
 * Parse the phone's launcher-app JSON. `fallback` is returned when the payload is
 * missing, malformed or empty, so a caller can choose an honest answer.
 * BUG-28: the empty-on-a-real-phone case used to fall back to the invented list
 * below, which read as "these are your apps" when the read had actually failed.
 */
export function parseInstalledApps(
  raw: string | undefined | null,
  fallback: InstalledApp[] = DEFAULT_INSTALLED_APPS
): InstalledApp[] {
  if (!raw) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return fallback;
    const apps = parsed
      .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object")
      .map((entry) => ({ id: String(entry.id ?? ""), label: String(entry.label ?? "") }))
      .filter((entry) => entry.id.length > 0 && entry.label.length > 0);
    return apps.length > 0 ? apps.slice(0, 300) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Launcher apps from the phone. The fixed list is a browser preview only: when a
 * bridge exists, an empty answer means the phone could not read the list, and
 * showing invented apps would be a lie.
 */
export function readInstalledApps(): InstalledApp[] {
  if (!hasNative("getInstalledApps")) return DEFAULT_INSTALLED_APPS;
  return parseInstalledApps(callNative<string>("getInstalledApps"), []);
}
