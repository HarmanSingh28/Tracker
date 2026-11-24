"use client";

/** P8F-11/P8F-12: the single Reclaim usage screen, adapted from the Stitch
 * reference screens. No Controls tab, no invented usage figures. */

import { useMemo, useState } from "react";
import {
  Camera, Globe, MessageCircle, BookOpen, Map, PlaySquare, Search, ChevronDown, Minus, Plus,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { readString, writeString } from "@/lib/utils/logger";

type Category = "Distracting" | "Need Friction" | "Useful";
type AppSetting = { category: Category; limit: number };
const SETTINGS_KEY = "odyssey_reclaim_app_settings";
const LIMIT_KEY = "odyssey_reclaim_master_limit";
const CATEGORIES: Category[] = ["Distracting", "Need Friction", "Useful"];
const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

const APPS = [
  { id: "instagram", label: "Instagram", Icon: Camera },
  { id: "chrome", label: "Chrome", Icon: Globe },
  { id: "messages", label: "Messages", Icon: MessageCircle },
  { id: "books", label: "Books", Icon: BookOpen },
  { id: "maps", label: "Maps", Icon: Map },
  { id: "youtube", label: "YouTube", Icon: PlaySquare },
];

const DEFAULT_SETTINGS: Record<string, AppSetting> = {
  instagram: { category: "Distracting", limit: 30 },
  chrome: { category: "Need Friction", limit: 30 },
  messages: { category: "Useful", limit: 30 },
  books: { category: "Useful", limit: 30 },
  maps: { category: "Useful", limit: 30 },
  youtube: { category: "Distracting", limit: 30 },
};

function loadSettings(): Record<string, AppSetting> {
  try {
    const stored: unknown = JSON.parse(readString(SETTINGS_KEY, "{}"));
    if (!stored || typeof stored !== "object") return DEFAULT_SETTINGS;
    const result = { ...DEFAULT_SETTINGS };
    for (const [id, value] of Object.entries(stored as Record<string, unknown>)) {
      if (!result[id] || !value || typeof value !== "object") continue;
      const entry = value as Partial<AppSetting>;
      if (CATEGORIES.includes(entry.category as Category)) result[id].category = entry.category as Category;
      if (typeof entry.limit === "number" && entry.limit >= 5 && entry.limit <= 120) result[id].limit = entry.limit;
    }
    return result;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const badgeColor = (category: Category) =>
  category === "Distracting"
    ? "bg-primary/15 text-primary"
    : category === "Need Friction"
    ? "bg-surface-container-highest text-on-surface-variant"
    : "bg-secondary/15 text-secondary";

export function ReclaimContent() {
  const [period, setPeriod] = useState<"daily" | "weekly">("daily");
  const [filter, setFilter] = useState<"All" | Category>("All");
  const [showFilters, setShowFilters] = useState(false);
  const [query, setQuery] = useState("");
  const [settings, setSettings] = useState(loadSettings);
  const [masterOn, setMasterOn] = useState(() => readString(LIMIT_KEY, "off") === "on");

  const saveSettings = (next: Record<string, AppSetting>) => {
    setSettings(next);
    writeString(SETTINGS_KEY, JSON.stringify(next));
  };
  const changeCategory = (id: string) => {
    const current = settings[id].category;
    const nextCategory = CATEGORIES[(CATEGORIES.indexOf(current) + 1) % CATEGORIES.length];
    saveSettings({ ...settings, [id]: { ...settings[id], category: nextCategory } });
  };
  const stepLimit = (id: string, delta: number) => {
    const limit = Math.min(120, Math.max(5, settings[id].limit + delta));
    saveSettings({ ...settings, [id]: { ...settings[id], limit } });
  };

  const visible = useMemo(
    () => APPS.filter((app) =>
      (filter === "All" || settings[app.id].category === filter) &&
      app.label.toLowerCase().includes(query.trim().toLowerCase())
    ),
    [filter, query, settings]
  );

  return (
    <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-4">
      <div className="flex justify-center">
        <div className="inline-flex p-1 rounded-full bg-surface-container-low">
          {(["daily", "weekly"] as const).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setPeriod(id)}
              aria-pressed={period === id}
              className={`px-5 py-1.5 rounded-full text-xs font-semibold capitalize cursor-pointer transition-colors ${
                period === id ? "bg-surface-container-highest text-primary shadow-sm" : "text-on-surface-variant"
              }`}
            >
              {id}
            </button>
          ))}
        </div>
      </div>

      <div className="text-center space-y-1">
        <p className="text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">Screen agency</p>
        <p className="text-4xl font-extrabold tabular-nums text-on-surface">-- hrs -- min</p>
        <p className="text-xs text-on-surface-variant">
          {period === "daily" ? "Today" : "This week"} · no usage recorded yet
        </p>
      </div>

      <section className="rounded-2xl bg-surface-container-low p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-on-surface">Time distribution</h3>
          <span className="text-[10px] font-mono text-on-surface-variant">No data yet</span>
        </div>
        <div className="relative h-36">
          <div className="absolute inset-0 flex flex-col justify-between pb-6">
            {["2h", "1h", "0h"].map((label) => (
              <div key={label} className="flex items-center gap-2">
                <span className="w-6 text-right text-[9px] font-mono text-on-surface-variant/60">{label}</span>
                <span className="flex-1 h-px bg-surface-container-highest" />
              </div>
            ))}
          </div>
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between pl-8">
            {DAYS.map((day, index) => (
              <div key={`${day}-${index}`} className="flex flex-col items-center gap-2">
                <span className="w-2.5 h-1.5 rounded-full bg-surface-container-highest" />
                <span className="text-[10px] font-mono text-on-surface-variant">{day}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-bold text-on-surface">Usage category</h3>
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowFilters((open) => !open)}
            aria-expanded={showFilters}
            className="w-full flex items-center justify-between rounded-2xl bg-surface-container-low px-4 py-3 text-left cursor-pointer"
          >
            <span className="text-sm text-on-surface">{filter === "All" ? "All categories" : filter}</span>
            <ChevronDown className="w-4 h-4 text-on-surface-variant" />
          </button>
          {showFilters && (
            <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-2xl bg-surface-container-high p-1 shadow-xl">
              {(["All", ...CATEGORIES] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => { setFilter(option); setShowFilters(false); }}
                  className="w-full px-3 py-2 rounded-xl text-left text-sm text-on-surface hover:bg-surface-container-highest cursor-pointer"
                >
                  {option === "All" ? "All categories" : option}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search apps"
            aria-label="Search apps"
            className="w-full rounded-2xl bg-surface-container-lowest border border-outline/10 py-3 pl-10 pr-4 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none"
          />
        </div>
        {visible.length === 0 ? (
          <p className="py-8 text-center text-xs text-on-surface-variant">No matching apps found.</p>
        ) : (
          <div className="space-y-2">
            {visible.map(({ id, label, Icon }) => {
              const setting = settings[id];
              return (
                <div key={id} className="rounded-2xl bg-surface-container-low p-4 shadow-sm space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary shrink-0">
                        <Icon className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-on-surface truncate">{label}</p>
                        <button
                          type="button"
                          onClick={() => changeCategory(id)}
                          aria-label={`Change category for ${label}, currently ${setting.category}`}
                          className={`mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${badgeColor(setting.category)}`}
                        >
                          {setting.category}
                        </button>
                      </div>
                    </div>
                    <span className="text-sm font-bold tabular-nums text-on-surface">-- min</span>
                  </div>
                  {setting.category === "Distracting" && (
                    <div className="flex items-center justify-between border-t border-outline/10 pt-2">
                      <span className="text-[11px] text-on-surface-variant">{setting.limit}m daily limit</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Decrease ${label} limit`}
                          onClick={() => stepLimit(id, -5)}
                          className="w-7 h-7 rounded-full bg-surface-container flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-[11px] font-mono text-on-surface">{setting.limit}m</span>
                        <button
                          type="button"
                          aria-label={`Increase ${label} limit`}
                          onClick={() => stepLimit(id, 5)}
                          className="w-7 h-7 rounded-full bg-surface-container flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                  {setting.category === "Need Friction" && (
                    <p className="text-[11px] text-on-surface-variant border-t border-outline/10 pt-2">30 second wait before launch</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-bold text-on-surface">Manage Blocks</h3>
        <div className="rounded-2xl bg-surface-container-low p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-on-surface">Odyssey limit</p>
            <p className="text-xs text-on-surface-variant">Remember chosen settings</p>
          </div>
          <Switch
            checked={masterOn}
            onCheckedChange={(checked) => {
              setMasterOn(checked);
              writeString(LIMIT_KEY, checked ? "on" : "off");
            }}
            aria-label="Remember Reclaim settings"
          />
        </div>
        <button type="button" className="w-full py-3 rounded-2xl bg-surface-container text-sm text-on-surface cursor-pointer">
          Add block schedule
        </button>
      </section>
    </div>
  );
}
