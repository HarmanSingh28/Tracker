"use client";

/** Usage Stats list and app detail. The app list comes from the phone when
 * the bridge is present, with a browser fallback. Layout follows the owner's
 * reference images; colours come from Odyssey tokens. */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown, ChevronLeft, ChevronRight, LayoutGrid, Search, Grid2x2,
  Camera, Globe, MessageCircle, BookOpen, PlaySquare, CalendarDays, ShoppingBag, Phone, RotateCcw,
  type LucideIcon,
} from "lucide-react";
import { UsageSummary, type UsageViewData } from "./usage-summary";
import { ReclaimNudgeToggles } from "./reclaim-nudge-section";
import { Switch } from "@/components/ui/switch";
import { useOnBecomeActive } from "@/lib/utils/route-active";
import {
  isReclaimEnabled,
  loadReclaimSettings,
  RECLAIM_CATEGORIES,
  saveReclaimSettings,
  type ReclaimAppSetting as Setting,
  type ReclaimCategory as Category,
} from "@/lib/utils/reclaim-settings";
import {
  readInstalledApps, readUsageReport, formatUsageDuration, usageForApp, syncReclaimEnforcement,
  opensByCategory, todayTotal, dailyTotals, dailyTotalsByCategory,
  type InstalledApp, type UsageReport, type UsageCategory,
} from "@/lib/utils/android-bridge";

const CATEGORIES = RECLAIM_CATEGORIES;
const ICONS: Record<string, LucideIcon> = {
  odyssey: CalendarDays, google: Search, whatsapp: MessageCircle, drive: Globe, regain: RotateCcw,
  youtube: PlaySquare, clock: CalendarDays, eatsure: Camera, brainpal: BookOpen, calculator: BookOpen,
  chrome: Globe, phone: Phone, market: ShoppingBag, play: ShoppingBag,
};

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
  category === "Useful" ? "Productive" : category;

/** P8F-20: per-day limits offered for Distracting apps (0 = no limit). */
const LIMIT_OPTIONS = [0, 10, 15, 30, 45, 60, 90, 120, 180, 240, 300];

function limitLabel(min: number): string {
  if (min <= 0) return "No daily limit";
  if (min < 60) return `${min} min per day`;
  const hours = Math.floor(min / 60);
  const rem = min % 60;
  return rem > 0 ? `${hours}h ${rem}m per day` : `${hours}h per day`;
}

/**
 * Every installed app, used or not, so an app can be categorized before its
 * first use. Tapping a row opens the same manage page (UsageDetail) as the
 * used-apps list.
 */
function AllAppsList({
  apps, settings, query, onQuery, report, selectedDayIndex, onBack, onSelect,
}: {
  apps: InstalledApp[];
  settings: Record<string, Setting>;
  query: string;
  onQuery: (value: string) => void;
  report: UsageReport | null;
  selectedDayIndex?: number | null;
  onBack: () => void;
  onSelect: (id: string) => void;
}) {
  const filtered = useMemo(
    () =>
      apps
        .filter((app) => app.label.toLowerCase().includes(query.toLowerCase()))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [apps, query]
  );

  const msFor = (appId: string): number => {
    if (!report) return 0;
    const row = usageForApp(report, appId);
    return selectedDayIndex !== null && selectedDayIndex !== undefined
      ? (row.dailyMs[selectedDayIndex] ?? 0)
      : row.todayMs;
  };

  return (
    <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to used apps"
          className="w-9 h-9 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-on-surface">All apps</h2>
          <p className="text-[11px] text-on-surface-variant">{filtered.length} apps on this device</p>
        </div>
      </div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
        <input value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Search apps" aria-label="Search apps"
          className="w-full rounded-lg bg-surface-container-lowest border border-outline/10 py-3 pl-10 pr-4 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none" />
      </div>
      <div className="space-y-2">
        {filtered.map((app) => {
          const Icon = ICONS[app.id] ?? Grid2x2;
          const value = settings[app.id];
          const ms = msFor(app.id);
          return (
            <button key={app.id} type="button" onClick={() => onSelect(app.id)} className="w-full flex items-center justify-between gap-3 rounded-lg bg-surface-container-low p-3 cursor-pointer text-left">
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center text-primary"><Icon className="w-4 h-4" /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-on-surface truncate">{app.label}</span>
                  {value && (
                    <span className={`flex items-center gap-1.5 text-[10px] ${categoryColor(value.category)}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${dotColor(value.category)}`} />
                      {chipLabel(value.category)}
                    </span>
                  )}
                </span>
              </span>
              <span className="flex items-center gap-2 shrink-0">
                {ms > 0 && <span className="text-xs font-mono text-on-surface">{formatUsageDuration(ms)}</span>}
                <ChevronRight className="w-4 h-4 text-on-surface-variant" />
              </span>
            </button>
          );
        })}
        {filtered.length === 0 && (
          <p className="py-8 text-center text-xs text-on-surface-variant">
            {apps.length === 0 ? "Could not read the apps on this phone." : "No apps match your search."}
          </p>
        )}
      </div>
    </div>
  );
}

function UsageList({
  apps, settings, filter, onFilter, query, onQuery, onSelect, onWeekChange, onDayChange, selectedDayIndex, usage, report,
}: {
  apps: InstalledApp[];
  settings: Record<string, Setting>;
  filter: string;
  onFilter: (value: string) => void;
  query: string;
  onQuery: (value: string) => void;
  onSelect: (id: string) => void;
  onWeekChange: (offset: number) => void;
  onDayChange?: (dayIndex: number | null) => void;
  selectedDayIndex?: number | null;
  usage: UsageViewData;
  report: UsageReport | null;
}) {
  const [showAllApps, setShowAllApps] = useState(false);
  const appMsForDisplay = (appId: string): number => {
    if (!report) return 0;
    const row = usageForApp(report, appId);
    if (selectedDayIndex !== null && selectedDayIndex !== undefined) {
      return row.dailyMs[selectedDayIndex] ?? 0;
    }
    return row.todayMs;
  };

  const appOpensForDisplay = (appId: string): number => {
    if (!report) return 0;
    const row = usageForApp(report, appId);
    if (selectedDayIndex !== null && selectedDayIndex !== undefined) {
      return row.opensDaily[selectedDayIndex] ?? 0;
    }
    return row.opens;
  };

  const visible = useMemo(() => {
    const filtered = apps.filter((app) => {
      const value = settings[app.id];
      if (!value) return false;
      if (filter !== "All apps" && filter !== chipLabel(value.category)) return false;
      if (app.label.toLowerCase().includes(query.toLowerCase()) === false) return false;
      if (report) {
        const row = usageForApp(report, app.id);
        const ms = selectedDayIndex !== null && selectedDayIndex !== undefined
          ? (row.dailyMs[selectedDayIndex] ?? 0)
          : row.todayMs;
        if (ms <= 0) return false;
      }
      return true;
    });
    return filtered.sort((a, b) => {
      if (!report) return 0;
      const aRow = usageForApp(report, a.id);
      const bRow = usageForApp(report, b.id);
      const aMs = selectedDayIndex !== null && selectedDayIndex !== undefined ? (aRow.dailyMs[selectedDayIndex] ?? 0) : aRow.todayMs;
      const bMs = selectedDayIndex !== null && selectedDayIndex !== undefined ? (bRow.dailyMs[selectedDayIndex] ?? 0) : bRow.todayMs;
      return bMs - aMs;
    });
  }, [apps, settings, filter, query, report, selectedDayIndex]);

  if (showAllApps) {
    return (
      <AllAppsList
        apps={apps} settings={settings} query={query} onQuery={onQuery} report={report}
        selectedDayIndex={selectedDayIndex} onBack={() => setShowAllApps(false)} onSelect={onSelect}
      />
    );
  }

  return (
    <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-4">
      <div className="flex gap-2 overflow-x-auto [&::-webkit-scrollbar]:hidden">
        {["All apps", "Distracting", "Productive", "Need Friction"].map((item) => (
          <button key={item} type="button" onClick={() => onFilter(item)} aria-pressed={filter === item}
            className={`shrink-0 px-3 py-1.5 rounded-md text-xs cursor-pointer ${filter === item ? "bg-primary text-on-primary" : "bg-surface-container text-on-surface-variant"}`}>
            {item}
          </button>
        ))}
      </div>
      <UsageSummary usage={usage} variant="list" onWeekChange={onWeekChange} onDayChange={onDayChange} selectedDayIndex={selectedDayIndex} dailyTotals={usage.dailyTotals ?? []} />
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
        <input value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Search apps" aria-label="Search apps"
          className="w-full rounded-lg bg-surface-container-lowest border border-outline/10 py-3 pl-10 pr-4 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none" />
      </div>
      <div className="space-y-2">
        {visible.map((app) => {
          const Icon = ICONS[app.id] ?? Grid2x2;
          const value = settings[app.id];
          return (
            <button key={app.id} type="button" onClick={() => onSelect(app.id)} className="w-full flex items-center justify-between gap-3 rounded-lg bg-surface-container-low p-3 cursor-pointer text-left">
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center text-primary"><Icon className="w-4 h-4" /></span>
                <span className="min-w-0"><span className="block text-sm font-semibold text-on-surface truncate">{app.label}</span><span className={`flex items-center gap-1.5 text-[10px] ${categoryColor(value.category)}`}><span className={`w-1.5 h-1.5 rounded-full ${dotColor(value.category)}`} />{chipLabel(value.category)}</span></span>
              </span>
              <span className="flex items-center gap-2 shrink-0"><span className="text-xs font-mono text-on-surface">{formatUsageDuration(report ? appMsForDisplay(app.id) : null)}</span><span className="text-[10px] text-on-surface-variant">{report ? appOpensForDisplay(app.id) : 0} opens</span><ChevronRight className="w-4 h-4 text-on-surface-variant" /></span>
            </button>
          );
        })}
        {visible.length === 0 && (
          <p className="py-8 text-center text-xs text-on-surface-variant">
            {apps.length === 0 ? "Could not read the apps on this phone." : "No matching apps found."}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => setShowAllApps(true)}
        aria-label="Show all apps on this device"
        className="w-full flex items-center gap-3 rounded-2xl bg-surface-container-low border border-outline/10 p-4 cursor-pointer text-left"
      >
        <span className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
          <LayoutGrid className="w-5 h-5" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-on-surface">All apps</span>
          <span className="block text-[11px] text-on-surface-variant mt-0.5">Every app on this device, used or not</span>
        </span>
        <ChevronRight className="w-4 h-4 text-on-surface-variant shrink-0" />
      </button>
    </div>
  );
}

function UsageDetail({
  app, setting, usage, report, onWeekChange, onCategory, onSetting, onDayChange, selectedDayIndex,
}: {
  app: InstalledApp;
  setting: Setting;
  usage: UsageViewData;
  report: UsageReport | null;
  onWeekChange?: (offset: number) => void;
  onCategory: (category: Category) => void;
  onSetting: (patch: Partial<Setting>) => void;
  onDayChange?: (dayIndex: number | null) => void;
  selectedDayIndex?: number | null;
}) {
  const [showCategories, setShowCategories] = useState(false);
  const [showLimits, setShowLimits] = useState(false);
  const isNeedFriction = setting.category === "Need Friction";
  const isDistracting = setting.category === "Distracting";
  const showNudgeToggles = isNeedFriction || isDistracting;

  return (
    <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-5">
      <UsageSummary usage={usage} variant="detail" onWeekChange={onWeekChange} onDayChange={onDayChange} selectedDayIndex={selectedDayIndex} dailyTotals={usage.dailyTotals ?? []} />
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
        {isDistracting && (
          <p className="mt-2 rounded-2xl bg-surface-container-low px-4 py-3 text-xs text-on-surface-variant">
            Blocked during focus (unless allowed for that session); 10-second wait outside focus. Daily limit applies outside focus.
          </p>
        )}
        {isDistracting && (
          <div className="mt-2 space-y-2">
            <div className="relative">
              <button type="button" onClick={() => setShowLimits((open) => !open)} aria-expanded={showLimits} aria-label={`Daily limit for ${app.label}, currently ${limitLabel(setting.limit)}`} className="w-full flex items-center justify-between rounded-2xl bg-surface-container-low px-4 py-3 cursor-pointer">
                <span className="text-sm text-on-surface">{limitLabel(setting.limit)}</span>
                <ChevronDown className={`w-4 h-4 text-on-surface-variant transition-transform ${showLimits ? "rotate-180" : ""}`} />
              </button>
              {showLimits && (
                <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-2xl bg-surface-container-high p-1 shadow-xl" role="listbox" aria-label="Daily limits">
                  {LIMIT_OPTIONS.map((min) => (
                    <button
                      key={min}
                      type="button"
                      role="option"
                      aria-selected={setting.limit === min}
                      onClick={() => { onSetting({ limit: min }); setShowLimits(false); }}
                      className="w-full rounded-xl px-3 py-2.5 text-left text-sm text-on-surface hover:bg-surface-container-highest cursor-pointer"
                    >
                      {limitLabel(min)}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="text-xs text-on-surface-variant">
              At the limit you can borrow up to half of tomorrow&apos;s limit for today.
            </p>
          </div>
        )}
        {isNeedFriction && (
          <div className="mt-2 rounded-2xl bg-surface-container-low px-4 py-3 space-y-3">
            <div className="space-y-1">
              <p className="text-xs text-on-surface-variant">10 second wait during focus sessions</p>
              <p className="text-xs italic text-on-surface-variant/70">
                Close this app as soon as you finish your work
              </p>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-outline/10">
              <span className="text-xs text-on-surface">Allow skip button after delay starts</span>
              <Switch
                checked={setting.allowSkipDelay}
                onCheckedChange={(value) => onSetting({ allowSkipDelay: value })}
                aria-label={`Allow skip button for ${app.label}`}
              />
            </div>
          </div>
        )}
      </section>
      {showNudgeToggles && (
        <ReclaimNudgeToggles
          nudge={{ allowFocusSession: setting.allowFocusSession }}
          onAllowFocusSession={(value) => onSetting({ allowFocusSession: value })}
        />
      )}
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
  const [reclaimOn] = useState(() => isReclaimEnabled());
  const [apps] = useState(() => readInstalledApps());
  const [settings, setSettings] = useState(() => loadReclaimSettings(apps));
  const [filter, setFilter] = useState("All apps");
  const [query, setQuery] = useState("");
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDayIndex, setSelectedDayIndex] = useState<number | null>(null);
  const [report, setReport] = useState<UsageReport | null>(() => readUsageReport(0));

  const reloadReport = useCallback(() => {
    setReport(readUsageReport(weekOffset));
  }, [weekOffset]);

  useOnBecomeActive("/stats", reloadReport);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") reloadReport();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [reloadReport]);

  // D10: mirror the stored Reclaim choices into native prefs for enforcement.
  useEffect(() => {
    syncReclaimEnforcement();
  }, []);

  const save = (next: Record<string, Setting>) => {
    setSettings(next);
    saveReclaimSettings(next);
  };

  if (!reclaimOn) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center w-full max-w-xl mx-auto px-6 py-16 text-center space-y-2">
        <p className="text-sm font-semibold text-on-surface">Reclaim is turned off</p>
        <p className="text-xs text-on-surface-variant">
          Enable Reclaim in Profile settings to view screen time and app limits.
        </p>
      </div>
    );
  }

  /** Refresh the report when week navigation changes. */
  const refreshReport = (offset: number) => {
    setReport(readUsageReport(offset));
    setWeekOffset(offset);
    setSelectedDayIndex(null);
  };

  /** Handle day selection from chart */
  const handleDayChange = (dayIndex: number | null) => {
    setSelectedDayIndex(dayIndex);
  };

  const data = report?.granted === true ? report : null;
  const ids = apps.map((item) => item.id);
  const categories: Record<string, string> = Object.fromEntries(
    ids.map((id) => [id, settings[id]?.category ?? "Useful"])
  );
  const byCategory = data ? opensByCategory(data, categories) : null;
  const allBreakdown = data ? dailyTotalsByCategory(data, ids, categories) : null;

  /** Filter the ids to only those matching the given category label, or all if "All apps". */
  const filterIds = (categoryLabel: string): string[] => {
    if (categoryLabel === "All apps") return ids;
    const target = categoryLabel === "Productive" ? "Useful" : categoryLabel;
    return ids.filter((id) => categories[id] === target);
  };

  const visibleIds = filterIds(filter);
  const breakdown = data ? dailyTotalsByCategory(data, visibleIds, categories) : null;
  const allDailyTotals = data ? dailyTotals(data, visibleIds) : [];
  const shared = {
    opens: byCategory
      ? byCategory.Distracting + byCategory["Need Friction"] + byCategory.Useful
      : null,
    today: report?.today ?? "",
    days: report?.days ?? [],
    breakdown: (breakdown ?? { Distracting: [], "Need Friction": [], Useful: [] }) as Record<UsageCategory, number[]>,
    weekOffset,
    accessNeeded: report?.granted === false,
    dailyTotals: allDailyTotals,
  };
  const app = apps.find((item) => item.id === selected);
  const setting = selected ? settings[selected] : null;
  const list = (
    <UsageList apps={apps} settings={settings} filter={filter} onFilter={setFilter}
      query={query} onQuery={setQuery} onSelect={onSelect} onWeekChange={refreshReport} onDayChange={handleDayChange} selectedDayIndex={selectedDayIndex} report={data}
      usage={{ ...shared, totalMs: data ? todayTotal(data, visibleIds) : null, values: dailyTotals(data, visibleIds) }} />
  );

  if (app && setting) {
    const setCategory = (category: Category) => {
      save({ ...settings, [app.id]: { ...setting, category } });
    };
    const row = data ? usageForApp(data, app.id) : null;
    // Build per-app breakdown: only this app's usage in its category, zeros elsewhere
    const appBreakdown = data && row
      ? {
          Distracting: row.dailyMs.map((ms, i) => setting.category === "Distracting" && ids.includes(app.id) ? ms : 0),
          "Need Friction": row.dailyMs.map((ms, i) => setting.category === "Need Friction" && ids.includes(app.id) ? ms : 0),
          Useful: row.dailyMs.map((ms, i) => setting.category === "Useful" && ids.includes(app.id) ? ms : 0),
        }
      : { Distracting: [], "Need Friction": [], Useful: [] };
    const detail = (
      <UsageDetail app={app} setting={setting}
        usage={{
          totalMs: data && row ? row.todayMs : null,
          opens: data && row ? row.opens : null,
          today: report?.today ?? "",
          days: report?.days ?? [],
          values: row?.dailyMs ?? [],
          breakdown: appBreakdown as Record<UsageCategory, number[]>,
          weekOffset,
          accessNeeded: report?.granted === false,
          dailyTotals: row?.dailyMs ?? [],
        }}
        report={data}
        onWeekChange={refreshReport}
        onDayChange={handleDayChange}
        selectedDayIndex={selectedDayIndex}
        onCategory={setCategory}
        onSetting={(patch) => save({ ...settings, [app.id]: { ...setting, ...patch } })} />
    );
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
