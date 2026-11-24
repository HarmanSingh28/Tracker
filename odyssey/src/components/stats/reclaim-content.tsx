"use client";

/** P8F-11/P8F-12: Usage Stats list and app detail, from the owner's reference
 * images. Layout follows the references; only the theme colours are ours. */

import { useMemo, useState } from "react";
import {
  ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, Search, Minus, Plus,
  Camera, Globe, MessageCircle, BookOpen, PlaySquare, CalendarDays, ShoppingBag, Phone, RotateCcw,
} from "lucide-react";
import { readString, writeString } from "@/lib/utils/logger";

type Category = "Distracting" | "Need Friction" | "Useful";
const CATEGORIES: Category[] = ["Distracting", "Need Friction", "Useful"];
const SETTINGS_KEY = "odyssey_reclaim_app_settings";
const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

const APPS = [
  { id: "odyssey", label: "Odyssey", Icon: CalendarDays, category: "Useful" as Category },
  { id: "google", label: "Google", Icon: Search, category: "Useful" as Category },
  { id: "whatsapp", label: "WhatsApp", Icon: MessageCircle, category: "Need Friction" as Category },
  { id: "drive", label: "Drive", Icon: Globe, category: "Useful" as Category },
  { id: "regain", label: "Regain", Icon: RotateCcw, category: "Useful" as Category },
  { id: "youtube", label: "YouTube", Icon: PlaySquare, category: "Distracting" as Category },
  { id: "clock", label: "Clock", Icon: CalendarDays, category: "Useful" as Category },
  { id: "eatsure", label: "EatSure", Icon: Camera, category: "Useful" as Category },
  { id: "brainpal", label: "BrainPal", Icon: BookOpen, category: "Useful" as Category },
  { id: "calculator", label: "Calculator", Icon: BookOpen, category: "Useful" as Category },
  { id: "chrome", label: "Chrome", Icon: Globe, category: "Need Friction" as Category },
  { id: "phone", label: "Phone", Icon: Phone, category: "Useful" as Category },
  { id: "market", label: "App Market", Icon: ShoppingBag, category: "Useful" as Category },
  { id: "play", label: "Play Store", Icon: ShoppingBag, category: "Useful" as Category },
];

type Setting = { category: Category; limit: number };
function loadSettings(): Record<string, Setting> {
  const defaults: Record<string, Setting> = {};
  for (const app of APPS) defaults[app.id] = { category: app.category, limit: 30 };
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
  category === "Distracting" ? "bg-primary" : category === "Need Friction" ? "bg-on-surface-variant" : "bg-secondary";
const chipLabel = (category: string) =>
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

function PeriodPill({ period, onChange }: { period: "daily" | "weekly"; onChange: (value: "daily" | "weekly") => void }) {
  return (
    <div className="flex rounded-full bg-surface-container-low p-1">
      {(["daily", "weekly"] as const).map((id) => (
        <button key={id} type="button" onClick={() => onChange(id)} aria-pressed={period === id}
          className={`flex-1 py-2 rounded-full text-xs font-semibold capitalize cursor-pointer ${period === id ? "bg-primary text-on-primary shadow-sm" : "text-on-surface-variant"}`}>
          {id}
        </button>
      ))}
    </div>
  );
}

export function ReclaimContent() {
  const [settings, setSettings] = useState(loadSettings);
  const [period, setPeriod] = useState<"daily" | "weekly">("daily");
  const [filter, setFilter] = useState("All apps");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  const save = (next: Record<string, Setting>) => {
    setSettings(next);
    writeString(SETTINGS_KEY, JSON.stringify(next));
  };
  const visible = useMemo(() => APPS.filter((app) => {
    const label = chipLabel(settings[app.id].category);
    return (filter === "All apps" || filter === label) && app.label.toLowerCase().includes(query.toLowerCase());
  }), [filter, query, settings]);

  const app = APPS.find((item) => item.id === selected);
  const setting = selected ? settings[selected] : null;

  if (app && setting) {
    const Icon = app.Icon;
    const cycle = () => {
      const next = CATEGORIES[(CATEGORIES.indexOf(setting.category) + 1) % CATEGORIES.length];
      save({ ...settings, [app.id]: { ...setting, category: next } });
    };
    const step = (delta: number) => {
      const limit = Math.min(120, Math.max(5, setting.limit + delta));
      save({ ...settings, [app.id]: { ...setting, limit } });
    };
    return (
      <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={() => setSelected(null)} aria-label="Back to usage list" className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center cursor-pointer">
            <ArrowLeft className="w-5 h-5 text-on-surface" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-surface-container-high flex items-center justify-center text-primary"><Icon className="w-4 h-4" /></span>
            <span className="text-base font-bold text-on-surface truncate">{app.label}</span>
          </div>
          <button type="button" onClick={() => setShowHelp((open) => !open)} aria-label="Help" className="px-3 py-1.5 rounded-full bg-surface-container text-on-surface-variant text-xs cursor-pointer">Help</button>
        </div>
        {showHelp && <p className="text-xs text-on-surface-variant rounded-xl bg-surface-container-low p-3">Usage figures appear here when native tracking is available.</p>}

        <div className="flex justify-center"><div className="inline-flex rounded-2xl bg-surface-container-low p-1">
          <button type="button" onClick={() => setPeriod("daily")} aria-pressed={period === "daily"} className={`px-5 py-2 rounded-xl text-sm ${period === "daily" ? "bg-surface-container-highest text-on-surface" : "text-on-surface-variant"}`}>Daily</button>
        </div></div>

        <div className="text-center space-y-1">
          <p className="text-4xl font-extrabold tabular-nums text-on-surface">-- h -- m</p>
          <div className="flex items-center justify-center gap-4 text-xs text-on-surface-variant">
            <ChevronLeft className="w-4 h-4" /><span>Today, 24 Nov</span><ChevronRight className="w-4 h-4" />
          </div>
        </div>

        <section className="rounded-2xl bg-surface-container-low p-4"><Chart tall /></section>

        <section className="space-y-2">
          <h3 className="text-sm font-bold text-on-surface">Usage category</h3>
          <button type="button" onClick={cycle} aria-label={`Change category for ${app.label}, currently ${setting.category}`} className="w-full flex items-center justify-between rounded-2xl bg-surface-container-low px-4 py-3 cursor-pointer">
            <span className="flex items-center gap-3 text-sm text-on-surface"><span className={`w-2 h-2 rounded-full ${dotColor(setting.category)}`} />{setting.category}</span>
            <ChevronDown className="w-4 h-4 text-on-surface-variant" />
          </button>
          {setting.category === "Distracting" && (
            <div className="flex items-center justify-between rounded-xl bg-surface-container-low px-3 py-2">
              <span className="text-xs text-on-surface-variant">{setting.limit}m daily limit</span>
              <div className="flex items-center gap-1">
                <button type="button" aria-label={`Decrease ${app.label} limit`} onClick={() => step(-5)} className="w-7 h-7 rounded-full bg-surface-container cursor-pointer"><Minus className="w-3.5 h-3.5 mx-auto" /></button>
                <span className="w-9 text-center text-xs font-mono text-on-surface">{setting.limit}m</span>
                <button type="button" aria-label={`Increase ${app.label} limit`} onClick={() => step(5)} className="w-7 h-7 rounded-full bg-surface-container cursor-pointer"><Plus className="w-3.5 h-3.5 mx-auto" /></button>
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

  return (
    <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-on-surface">Usage Stats</h2>
        <span className="px-3 py-1.5 rounded-full bg-surface-container text-on-surface-variant text-xs">Help</span>
      </div>
      <PeriodPill period={period} onChange={setPeriod} />
      <div className="flex gap-2 overflow-x-auto [&::-webkit-scrollbar]:hidden">
        {["All apps", "Distracting", "Productive", "Others"].map((item) => (
          <button key={item} type="button" onClick={() => setFilter(item)} aria-pressed={filter === item}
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
          {[["Distracting", "bg-primary"], ["Productive", "bg-secondary"], ["Others", "bg-on-surface-variant"]].map(([label, color]) => (
            <span key={label} className="flex items-center gap-1.5 text-[10px] text-on-surface-variant"><span className={`w-2 h-2 rounded-full ${color}`} />{label}</span>
          ))}
        </div>
      </section>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search apps" aria-label="Search apps"
          className="w-full rounded-xl bg-surface-container-lowest border border-outline/10 py-3 pl-10 pr-4 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none" />
      </div>

      <div className="space-y-2">
        {visible.map((item) => {
          const Icon = item.Icon;
          const value = settings[item.id];
          return (
            <button key={item.id} type="button" onClick={() => setSelected(item.id)} className="w-full flex items-center justify-between gap-3 rounded-2xl bg-surface-container-low p-3 cursor-pointer text-left">
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center text-primary"><Icon className="w-4 h-4" /></span>
                <span className="min-w-0"><span className="block text-sm font-semibold text-on-surface truncate">{item.label}</span><span className="flex items-center gap-1.5 text-[10px] text-on-surface-variant"><span className={`w-1.5 h-1.5 rounded-full ${dotColor(value.category)}`} />{chipLabel(value.category)}</span></span>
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
