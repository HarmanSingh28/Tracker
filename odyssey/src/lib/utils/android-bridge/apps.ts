import { callNative } from "./core";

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

export function parseInstalledApps(raw: string | undefined | null): InstalledApp[] {
  if (!raw) return DEFAULT_INSTALLED_APPS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_INSTALLED_APPS;
    const apps = parsed
      .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object")
      .map((entry) => ({ id: String(entry.id ?? ""), label: String(entry.label ?? "") }))
      .filter((entry) => entry.id.length > 0 && entry.label.length > 0);
    return apps.length > 0 ? apps.slice(0, 100) : DEFAULT_INSTALLED_APPS;
  } catch {
    return DEFAULT_INSTALLED_APPS;
  }
}

export function readInstalledApps(): InstalledApp[] {
  return parseInstalledApps(callNative<string>("getInstalledApps"));
}
