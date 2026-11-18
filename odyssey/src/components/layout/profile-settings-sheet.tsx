"use client";

import { readString, writeString } from "@/lib/utils/logger";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useUserStore } from "@/lib/stores/user-store";
import { db } from "@/lib/db";
import { clearFloatingBlocks } from "@/lib/utils/floating-blocks";
import { getDaysDoneLabel } from "@/lib/utils/warm-copy";
import { calculateRank, getRankInfo, getNextRank } from "@/lib/utils/gamification";
import { checkForAppUpdate, downloadAndInstallNativeApk, getNativeAppVersion } from "@/lib/utils/android-bridge";
import { HeadsUpAlertsCard } from "@/components/settings/heads-up-alerts-card";
import { localDateStr } from "@/lib/utils/local-date";
import { X, Bell, Moon, Sun, Database, Download, Upload, CheckCircle, ShieldCheck, RefreshCw, Palette, Smartphone } from "lucide-react";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { LocalDataTrustBadge } from "@/components/common/local-data-trust-badge";
import { useEscapeDismiss } from "@/lib/hooks/use-escape-dismiss";

interface ProfileSettingsSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ProfileSettingsSheet({ isOpen, onClose }: ProfileSettingsSheetProps) {
  const { user, fetchUser, daysComplied } = useUserStore();
    const [totalBlocks, setTotalBlocks] = useState(0);
  const [totalHabits, setTotalHabits] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const nativeVersion = getNativeAppVersion();
  useEscapeDismiss(isOpen, onClose);

  // The saved Heads-Up Alert preference is read inside
  // `settings/heads-up-alerts-card.tsx`, which owns that storage key.
  const [latestRelease, setLatestRelease] = useState<{ versionCode: number; versionName: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchUser();
      fetch("/api/app-version", { cache: "no-store" })
        .then((res) => res.json())
        .then((data) => {
          if (data?.versionName) {
            setLatestRelease({ versionCode: data.versionCode, versionName: data.versionName });
          }
        })
        .catch(() => {});
      db.scheduleBlocks.count().then(setTotalBlocks);
      db.habits.count().then(setTotalHabits);
    }
  }, [isOpen, fetchUser]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleExportData = async () => {
    try {
      const blocks = await db.scheduleBlocks.toArray();
      const habits = await db.habits.toArray();
      const userData = await db.profiles.toCollection().first();
      const exportBlob = new Blob(
        [JSON.stringify({ blocks, habits, user: userData, exportedAt: new Date().toISOString() }, null, 2)],
        { type: "application/json" }
      );
      const url = URL.createObjectURL(exportBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `odyssey-backup-${localDateStr()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Backup JSON exported successfully.");
    } catch {
      showToast("Error exporting backup.");
    }
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (json.blocks && Array.isArray(json.blocks)) {
          await db.scheduleBlocks.clear();
          await db.scheduleBlocks.bulkAdd(json.blocks);
          // A block held off the timeline belonged to the schedule being replaced.
          await clearFloatingBlocks();
        }
        if (json.habits && Array.isArray(json.habits)) {
          await db.habits.clear();
          await db.habits.bulkAdd(json.habits);
        }
        showToast("Backup restored successfully!");
        setTimeout(() => window.location.reload(), 1000);
      } catch {
        showToast("Invalid JSON backup file.");
      }
    };
    reader.readAsText(file);
  };

  // A7 -- explain BEFORE asking.

  if (!isOpen) return null;

  const rankInfo = getRankInfo(calculateRank(daysComplied));
  const nextRank = getNextRank(rankInfo.name);
  const nextRankTarget = nextRank ? nextRank.streak : rankInfo.streak;
  const progressPct = nextRank
    ? Math.min(100, Math.max(0, Math.round((daysComplied / nextRank.streak) * 100)))
    : 100;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-surface-container-lowest/85 animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-surface-container rounded-t-[32px] sm:rounded-[32px] border border-outline/15 shadow-2xl p-5 space-y-5 animate-in slide-in-from-bottom-6 duration-300"
      >
        {/* Top Drag Handle & Title */}
        <div className="flex flex-col items-center">
          <div className="w-12 h-1.5 rounded-full bg-outline/20 mb-3" />
          <div className="w-full flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-on-surface">Profile & Settings</h2>
              <p className="text-xs text-on-surface-variant">Manage rhythm, notifications, and local data</p>
            </div>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Profile Card with Days Done & Rank */}
        <div className="relative overflow-hidden rounded-2xl bg-surface-container-low p-4 border border-outline/10">
          <div className="flex items-center gap-3.5">
            <div className="relative">
              <div className="w-16 h-16 rounded-full p-0.5 bg-gradient-to-tr from-primary via-primary-container to-secondary shadow-lg shadow-primary/20">
                <img
                  src="/logo.png"
                  alt="Avatar"
                  className="w-full h-full object-cover rounded-full bg-surface-container-lowest"
                />
              </div>
              <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-surface-container-lowest text-primary border border-primary/30 shadow">
                {rankInfo.badge}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-base font-bold text-on-surface truncate">{user?.displayName || user?.username || "Odyssey Pilot"}</h3>
                <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
              </div>
              <p className="text-xs text-on-surface-variant font-mono mt-0.5">
                {rankInfo.name} · {rankInfo.division}
                {getDaysDoneLabel(daysComplied, "long") && ` · ${getDaysDoneLabel(daysComplied, "long")}`}
              </p>
            </div>
          </div>

          {/* Rank Progress Bar */}
          <div className="mt-4 pt-1">
            <div className="flex justify-between items-center text-xs font-mono mb-1.5">
              <span className="text-on-surface-variant">
                {nextRank ? `Next: ${nextRank.name} (${nextRank.division})` : "Max Rank Reached"}
              </span>
              <span className="text-primary font-semibold">
                {daysComplied} / {nextRankTarget} days {nextRank && `(${progressPct}%)`}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all duration-500 shadow-sm shadow-primary/30"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Appearance & Theme System */}
        <div className="rounded-2xl bg-surface-container-low p-4 border border-outline/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                <Palette className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-on-surface">Theme &amp; Appearance</h4>
                <p className="text-xs text-on-surface-variant">Switch light, dark, or sync with OS</p>
              </div>
            </div>
          </div>
          <ThemeSwitcher />
        </div>

        {/* Hourly Notification Settings -- extracted to `settings/heads-up-alerts-card.tsx`.
            That file also owns `A7`'s permission education and the `odyssey_hourly_alerts`
            key, so the whole notification concern sits in one place. */}
        <HeadsUpAlertsCard isOpen={isOpen} onToast={showToast} />



        {/* Circadian Sleep & Rhythm Boundaries */}
        <div className="rounded-2xl bg-surface-container-low p-4 border border-outline/10 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-tertiary/10 flex items-center justify-center text-tertiary shrink-0">
              <Moon className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-on-surface">Circadian Rhythm & Boundaries</h4>
              <p className="text-xs text-on-surface-variant">Natural sleep and waking anchors</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-surface-container flex flex-col justify-between">
              <div className="flex items-center gap-1.5 text-xs text-on-surface-variant mb-1">
                <Sun className="w-3.5 h-3.5 text-tertiary" />
                <span>Start of Day</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-lg font-bold font-mono text-on-surface">06:00</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant">AM</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-surface-container flex flex-col justify-between">
              <div className="flex items-center gap-1.5 text-xs text-on-surface-variant mb-1">
                <Moon className="w-3.5 h-3.5 text-secondary" />
                <span>Obsidian Rest</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-lg font-bold font-mono text-on-surface">23:00</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant">PM</span>
              </div>
            </div>
          </div>
        </div>

        {/* Local Data & Storage */}
        <div className="rounded-2xl bg-surface-container-low p-4 border border-outline/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-secondary/10 flex items-center justify-center text-secondary shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-on-surface">Local Data</h4>
                <p className="text-xs text-on-surface-variant">Zero cloud dependency • 100% private</p>
              </div>
            </div>
          </div>

          {/* M1 - trust badge: the promise this card already makes, stated in full. */}
          <LocalDataTrustBadge variant="inline" />

          <div className="p-2.5 rounded-xl bg-surface-container text-xs text-on-surface-variant font-mono flex items-center justify-between">
            <span>Storage:</span>
            <span className="text-on-surface">{totalBlocks} Hours Planned • {totalHabits} Active Habits</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleExportData}
              className="py-2.5 px-3 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Export JSON</span>
            </button>
            <label className="py-2.5 px-3 rounded-xl bg-surface-container hover:bg-surface-bright text-on-surface text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>Import Backup</span>
              <input type="file" accept=".json" onChange={handleImportData} className="hidden" />
            </label>
          </div>
        </div>

        {/* App Version & APK Updates */}
        <div className="rounded-2xl bg-surface-container-low p-4 border border-outline/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-on-surface">
                  {nativeVersion.isNative ? "Odyssey Android App" : "Odyssey Web App"}
                </h4>
                <p className="text-xs text-on-surface-variant font-mono">
                  {nativeVersion.isNative
                    ? `Installed: v${nativeVersion.versionName} (Build ${nativeVersion.versionCode})`
                    : `v${latestRelease?.versionName || "1.3.3"} (Live Cloud Synced)`}
                </p>
              </div>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 font-semibold">
              Live OTA Ready
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={async () => {
                showToast("Checking for newest release...");
                const res = await checkForAppUpdate();
                if (res && res.hasUpdate) {
                  window.dispatchEvent(new CustomEvent("odyssey:check-update-modal", { detail: res }));
                } else {
                  const currentVer = nativeVersion.isNative
                    ? nativeVersion.versionName
                    : (latestRelease?.versionName || "1.3.3");
                  showToast(`You are on the latest version (v${currentVer})!`);
                }
              }}
              className="py-2.5 px-3 rounded-xl bg-surface-container hover:bg-surface-bright text-on-surface text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-primary" />
              <span>Check Updates</span>
            </button>
            <button
              onClick={() => {
                showToast("Downloading APK directly...");
                downloadAndInstallNativeApk("/downloads/odyssey-latest.apk");
              }}
              className="py-2.5 px-3 rounded-xl bg-primary/15 hover:bg-primary/25 text-primary text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors border border-primary/20"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download APK</span>
            </button>
          </div>
        </div>

        {/* Toast */}
        {toastMessage && (
          <div className="p-3 rounded-xl bg-primary-container text-on-primary-container text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-200">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Close Button */}
        <button
          onClick={onClose}
          className="w-full py-3.5 rounded-2xl bg-primary text-on-primary font-bold text-sm shadow-lg shadow-primary/20 hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
        >
          <CheckCircle className="w-4 h-4" />
          <span>Save & Close</span>
        </button>
      </div>
    </div>
  );
}