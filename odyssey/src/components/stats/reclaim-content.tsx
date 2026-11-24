"use client";

/** Usage Stats list and app detail. The app list comes from the phone when
 * the bridge is present, with a browser fallback. Layout follows the owner's
 * reference images; colours come from Odyssey tokens. */

import { useMemo, useState } from "react";
import {
  ChevronDown, ChevronLeft, ChevronRight, Search, Minus, Plus, Grid2x2,
  Camera, Globe, MessageCircle, BookOpen, PlaySquare, CalendarDays, ShoppingBag, Phone, RotateCcw,
  type LucideIcon,
} from "lucide-react";
import { readString, writeString } from "@/lib/utils/logger";
import { readInstalledApps, type InstalledApp } from "@/lib/utils/android-bridge";

type Category = "Distracting" | "Need Friction" | "Useful";
type Setting = { category: Category; limit: number };
const CATEGORIES: Category[] = ["Distracting", "Need Friction", "Useful"];
const SETTINGS_KEY = "odyssey_reclaim_app_settings";
const DAYS = ["M", "T", "W", "T", "F", "S", "S"];
const INITIAL: Record<string, Category> = { whatsapp: "Need Friction", youtube: "Distracting", chrome: "Need Friction" };
const ICONS: Record<string, LucideIcon> = {
  odyssey: CalendarDays, google: Search, whatsapp: MessageCircle, drive: Globe, regain: RotateCcw,
  youtube: PlaySquare, clock: CalendarDays, eatsure: Camera, brainpal: BookOpen, calculator: BookOpen,
  chrome: Globe, phone: Phone, market: ShoppingBag, play: ShoppingBag,
};

function loadSettings(apps: InstalledApp[]): Record<string, Setting> {
  const defaults: Record<string, Setting> = {};
  for (const app of apps) defaults[app.id] = { category: INITIAL[app.id] ?? "Useful", limit: 30 };
  try {
    const stored: unknown = JSON.parse(readString(SETTINGS_KEY, "{}"));
    if (!stored || typeof stored !== "object") return defaults;
    for (const [id, value] of Object.entries(stored as Record<string, unknown>)) {
      if (!defaults[id] || !value || typeof value !== "object") continue;
      const entry = value as Partial<Setting>;
      if (CATEGORIES.includes(entry.category as Category)) defaults[id].category = entry.category as Category;
      if (typeof entry.limit === "number" && entry.limit >= 5 && entry.limit <= 120) defaults[id].limit = entry.limit;
    }
  } catch { /* stored settings are optional */ }
  return defaults;
}

const dotColor = (category: Category) =>
  category === "Distracting"
    ? "bg-[var(--category-distracting)]"
    : category === "Need Friction"
    ? "bg-[var(--category-friction)]"
    : "bg-[var(--category-useful)]";
const categoryColor = (category: Category) =>
  category === "Distracting"
    ? "text-[var(--category-distracting)]"
    : category === "Need Friction"
    ? "text-[var(--category-friction)]"
    : "text-[var(--category-useful)]";
const chipLabel = (category: Category) =>
  category === "Need Friction" ? "Others" : category === "Useful" ? "Productive" : category;

function Chart({ tall }: { tall: boolean }) {
  return (
    <div className={`relative ${tall ? "h-36" : "h-28"}`} aria-hidden="true">
      <div className="absolute inset-0 flex flex-col justify-between pb-6">
        {(tall ? ["2h", "1h", "0h"] : ["6h", "3h", "0h"]).map((label) => (
          <div key={label} className="flex items-center gap-2">
            <span className="w-6 text-right text-[10px] font-mono text-on-surface-variant/70">{label}</span>
            <span className="flex-1 h-px bg-outline/20" />
          </div>
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between pl-8 pr-1">
        {DAYS.map((day, index) => (
          <div key={`${day}-${index}`} className="flex flex-col items-center gap-1.5">
            <span className={`w-2.5 rounded-full bg-surface-container-highest ${index === 1 ? "h-10 bg-secondary" : "h-3"}`} />
            <span className="text-[10px] font-mono text-on-surface-variant">{day}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function UsageList({
  apps, settings, filter, onFilter, query, onQuery, onSelect,
}: {
  apps: InstalledApp[];
  settings: Record<string, Setting>;
  filter: string;
  onFilter: (value: string) => void;
  query: string;
  onQuery: (value: string) => void;
  onSelect: (id: string) => void;
}) {
  const visible = useMemo(() => apps.filter((app) => {
    const value = settings[app.id];
    return value && (filter === "All apps" || filter === chipLabel(value.category)) &&
      app.label.toLowerCase().includes(query.toLowerCase());
  }), [apps, settings, filter, query]);

  return (
    <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-4">
      <div className="flex gap-2 overflow-x-auto [&::-webkit-scrollbar]:hidden">
        {["All apps", "Distracting", "Productive", "Others"].map((item) => (
          <button key={item} type="button" onClick={() => onFilter(item)} aria-pressed={filter === item}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs cursor-pointer ${filter === item ? "bg-primary text-on-primary" : "bg-surface-container text-on-surface-variant"}`}>
            {item}
          </button>
        ))}
      </div>
      <section className="rounded-2xl bg-surface-container-low p-4 space-y-2">
        <div className="flex items-center justify-between">
          <ChevronLeft className="w-4 h-4 text-on-surface-variant" /><p className="text-3xl font-extrabold tabular-nums text-on-surface">-- h -- m</p><ChevronRight className="w-4 h-4 text-on-surface-variant" />
        </div>
        <p className="text-center text-xs text-on-surface-variant">Today, 24 Nov</p>
        <Chart tall={false} />
        <div className="flex items-center justify-center gap-4 pt-1">
          {[["Distracting", "bg-[var(--category-distracting)]"], ["Productive", "bg-[var(--category-useful)]"], ["Others", "bg-[var(--category-friction)]"]].map(([label, color]) => (
            <span key={label} className="flex items-center gap-1.5 text-[10px] text-on-surface-variant"><span className={`w-2 h-2 rounded-full ${color}`} />{label}</span>
          ))}
        </div>
      </section>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
        <input value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Search apps" aria-label="Search apps"
          className="w-full rounded-xl bg-surface-container-lowest border border-outline/10 py-3 pl-10 pr-4 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none" />
      </div>
      <div className="space-y-2">
        {visible.map((app) => {
          const Icon = ICONS[app.id] ?? Grid2x2;
          const value = settings[app.id];
          return (
            <button key={app.id} type="button" onClick={() => onSelect(app.id)} className="w-full flex items-center justify-between gap-3 rounded-2xl bg-surface-container-low p-3 cursor-pointer text-left">
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center text-primary"><Icon className="w-4 h-4" /></span>
                <span className="min-w-0"><span className="block text-sm font-semibold text-on-surface truncate">{app.label}</span><span className={`flex items-center gap-1.5 text-[10px] ${categoryColor(value.category)}`}><span className={`w-1.5 h-1.5 rounded-full ${dotColor(value.category)}`} />{chipLabel(value.category)}</span></span>
              </span>
              <span className="flex items-center gap-2 shrink-0"><span className="text-xs font-mono text-on-surface">-- h -- m</span><ChevronRight className="w-4 h-4 text-on-surface-variant" /></span>
            </button>
          );
        })}
        {visible.length === 0 && <p className="py-8 text-center text-xs text-on-surface-variant">No matching apps found.</p>}
      </div>
    </div>
  );
}

function UsageDetail({
  app, setting, onCategory, onStep,
}: {
  app: InstalledApp;
  setting: Setting;
  onCategory: (category: Category) => void;
  onStep: (delta: number) => void;
}) {
  const [showCategories, setShowCategories] = useState(false);
  return (
    <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-5">
      <div className="text-center space-y-1">
        <p className="text-4xl font-extrabold tabular-nums text-on-surface">-- h -- m</p>
        <div className="flex items-center justify-center gap-4 text-xs text-on-surface-variant">
          <ChevronLeft className="w-4 h-4" /><span>Today, 24 Nov</span><ChevronRight className="w-4 h-4" />
        </div>
      </div>
      <section className="rounded-2xl bg-surface-container-low p-4"><Chart tall /></section>
      <section className="space-y-2">
        <h3 className="text-sm font-bold text-on-surface">Usage category</h3>
        <div className="relative">
          <button type="button" onClick={() => setShowCategories((open) => !open)} aria-expanded={showCategories} aria-label={`Category for ${app.label}, currently ${setting.category}`} className="w-full flex items-center justify-between rounded-2xl bg-surface-container-low px-4 py-3 cursor-pointer">
            <span className={`flex items-center gap-3 text-sm ${categoryColor(setting.category)}`}><span className={`w-2 h-2 rounded-full ${dotColor(setting.category)}`} />{setting.category}</span>
            <ChevronDown className={`w-4 h-4 text-on-surface-variant transition-transform ${showCategories ? "rotate-180" : ""}`} />
          </button>
          {showCategories && (
            <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-2xl bg-surface-container-high p-1 shadow-xl" role="listbox" aria-label="App categories">
              {CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  role="option"
                  aria-selected={category === setting.category}
                  onClick={() => { onCategory(category); setShowCategories(false); }}
                  className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-on-surface hover:bg-surface-container-highest cursor-pointer"
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${dotColor(category)}`} />
                  <span className={categoryColor(category)}>{category}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {setting.category === "Distracting" && (
          <div className="flex items-center justify-between rounded-xl bg-surface-container-low px-3 py-2">
            <span className="text-xs text-on-surface-variant">{setting.limit}m daily limit</span>
            <div className="flex items-center gap-1">
              <button type="button" aria-label={`Decrease ${app.label} limit`} onClick={() => onStep(-5)} className="w-7 h-7 rounded-full bg-surface-container cursor-pointer"><Minus className="w-3.5 h-3.5 mx-auto" /></button>
              <span className="w-9 text-center text-xs font-mono text-on-surface">{setting.limit}m</span>
              <button type="button" aria-label={`Increase ${app.label} limit`} onClick={() => onStep(5)} className="w-7 h-7 rounded-full bg-surface-container cursor-pointer"><Plus className="w-3.5 h-3.5 mx-auto" /></button>
            </div>
          </div>
        )}
        {setting.category === "Need Friction" && <p className="text-xs text-on-surface-variant">30 second wait before launch</p>}
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-bold text-on-surface">Manage Blocks</h3>
        <div className="flex items-center justify-between rounded-2xl bg-surface-container-low p-4">
          <div className="flex items-center gap-3"><span className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary text-xs">O</span><div><p className="text-sm text-on-surface">Odyssey limit</p><p className="text-xs text-secondary">Add block</p></div></div>
        </div>
      </section>
    </div>
  );
}

export function ReclaimContent({
  selected,
  phase,
  onSelect,
}: {
  selected: string | null;
  phase: "idle" | "open" | "close";
  onSelect: (app: string) => void;
}) {
  const [apps] = useState(() => readInstalledApps());
  const [settings, setSettings] = useState(() => loadSettings(apps));
  const [filter, setFilter] = useState("All apps");
  const [query, setQuery] = useState("");

  const save = (next: Record<string, Setting>) => {
    setSettings(next);
    writeString(SETTINGS_KEY, JSON.stringify(next));
  };
  const app = apps.find((item) => item.id === selected);
  const setting = selected ? settings[selected] : null;
  const list = (
    <UsageList apps={apps} settings={settings} filter={filter} onFilter={setFilter}
      query={query} onQuery={setQuery} onSelect={onSelect} />
  );

  if (app && setting) {
    const setCategory = (category: Category) => {
      save({ ...settings, [app.id]: { ...setting, category } });
    };
    const step = (delta: number) => {
      const limit = Math.min(120, Math.max(5, setting.limit + delta));
      save({ ...settings, [app.id]: { ...setting, limit } });
    };
    const detail = <UsageDetail app={app} setting={setting} onCategory={setCategory} onStep={step} />;
    if (phase !== "idle") {
      return (
        <div className="relative flex flex-col overflow-hidden">
          {phase === "open" ? (
            <>
              <div className="absolute inset-x-0 top-0 z-10 pointer-events-none nav-slide-out-left">{list}</div>
              <div className="nav-slide-in-right">{detail}</div>
            </>
          ) : (
            <>
              <div className="absolute inset-x-0 top-0 z-10 pointer-events-none nav-slide-out-right">{detail}</div>
              <div className="nav-slide-in-left">{list}</div>
            </>
          )}
        </div>
      );
    }
    return detail;
  }
  return list;
}
