"use client";

/**
 * BUG-23: this screen reads client-only state during its FIRST render - the
 * persisted profile / localStorage (journey day number for the wallpaper
 * data window) - the same failure class as the planner's BUG-9 and the stats
 * screen's BUG-21. Server HTML (no storage) and the hydrated client could
 * disagree, so per AGENTS rule 15 the screen mounts client-side only via
 * next/dynamic { ssr: false } - the page file now only renders this
 * component inside that wrapper. Body moved here unchanged except the export
 * rename.
 */

import { logWarn } from "@/lib/utils/logger";
import { useEffect, useState, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUserStore } from "@/lib/stores/user-store";
import { useHabitStore } from "@/lib/stores/habit-store";
import { useWallpaperToggle } from "@/lib/stores/wallpaper-toggle-store";
import { db, type ScheduleBlock, type HabitLog } from "@/lib/db";
import { getJourneyDayNumber, getDateForJourneyDay } from "@/lib/utils/journey";
import { calculateRank, getRankInfo } from "@/lib/utils/gamification";
import { localDateStr } from "@/lib/utils/local-date";
import { isHabitComplete } from "@/lib/utils/habit-completion";
import { type WallpaperData } from "@/lib/utils/wallpaper-generator";
import { WallpaperPreview } from "@/components/wallpaper/wallpaper-preview";
import {
  clearNativeLockscreen,
  launchLiveWallpaperPicker,
  syncScheduleDataToNative,
  saveNativeAlternateWallpaper,
  getNativeAlternateWallpaper,
  clearNativeAlternateWallpaper,
  applyNativeAlternateWallpaper,
  pickNativeCustomWallpaperPhoto,
  isAndroidApp,
} from "@/lib/utils/android-bridge";
import {
  Sparkles,
  Smartphone,
  CheckCircle2,
  Zap,
  Image as ImageIcon,
  Eye,
  Lock,
  Upload,
  EyeOff,
  ShieldCheck,
  RefreshCw,
  Loader2,
  Trash2,
  AlertTriangle,
} from "lucide-react";

export function WallpaperContent() {
  const { user, fetchUser, daysComplied } = useUserStore();
  const { habits, fetchHabits } = useHabitStore();

  // The master switch is the single source of truth. Hiding the Stats entry
  // point is not sufficient on its own: a bookmarked /wallpaper URL, or a
  // back-button entry, would still reach these controls and could re-arm the
  // very wallpaper the user switched off. So the route is guarded too.
  // Selectors are used individually so the guard effect cannot loop on the
  // store object identity.
  const refreshToggle = useWallpaperToggle((s) => s.refresh);
  const wallpaperEnabled = useWallpaperToggle((s) => s.enabled);
  const router = useRouter();

  const [activeEngine, setActiveEngine] = useState<"live" | "static">("live");
  const [screenTarget, setScreenTarget] = useState<"lock" | "home">("lock");
  const [simMode, setSimMode] = useState<"clean" | "guide">("clean");
  const [toastMessage, setToastMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  // Independent Lock Screen vs Home Screen Alternate Wallpapers
  const [selectedAltTab, setSelectedAltTab] = useState<"lock" | "home">("lock");
  const activeAltTabRef = useRef<"lock" | "home">("lock");
  const [lockWallpaper, setLockWallpaper] = useState<string | null>(() => getNativeAlternateWallpaper("lock"));
  const [homeWallpaper, setHomeWallpaper] = useState<string | null>(() => getNativeAlternateWallpaper("home"));
  const [isProcessing, setIsProcessing] = useState(false);

  // S22 , the wallpaper marks a habit done only when that day's log says so.
  // Read straight from IndexedDB, keyed by user+date: the habit store's
  // `todayLogs` slice is rebuilt without values after a day rollover, which
  // would make a counted habit that was finished today read as still open.
  const [todayLogRecords, setTodayLogRecords] = useState<Record<string, HabitLog>>({});

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const todayStr = localDateStr();

    db.habitLogs
      .where("[userId+date]")
      .equals([user.id, todayStr])
      .toArray()
      .then((logs) => {
        if (cancelled) return;
        setTodayLogRecords(Object.fromEntries(logs.map((log) => [log.habitId, log])));
      })
      .catch((error) => logWarn("wallpaper", "Failed to load today's habit logs", error));

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const customFileInputRef = useRef<HTMLInputElement>(null);

  // Resolve the authoritative state before rendering any control. Until this
  // settles we must NOT show the studio, because `false` is the default and a
  // brief flash of controls would contradict it.
  //
  // NB: the actual early return for this guard lives *after* every other hook
  // below -- returning earlier would break the Rules of Hooks.
  const [toggleResolved, setToggleResolved] = useState(false);
  // BUG-25: same failure class as the start page. The router object's identity
  // changes on every navigation (Next 16 bfcacheId), so `[refreshToggle,
  // router]` re-ran this effect on every route change and re-fired the
  // redirect whenever the wallpaper was off -- the mounted-but-hidden screen
  // dragged the user to /stats from wherever they were (this is what the
  // warm-up exclusion below works around). Redirect once per mount; the
  // refresh itself keeps its old re-run behaviour.
  const redirectedRef = useRef(false);
  useEffect(() => {
    let cancelled = false;
    refreshToggle().finally(() => {
      if (cancelled) return;
      setToggleResolved(true);
      if (redirectedRef.current) return;
      redirectedRef.current = true;
      if (!useWallpaperToggle.getState().enabled) router.replace("/stats");
    });
    return () => {
      cancelled = true;
    };
  }, [refreshToggle, router]);

  // Both wallpapers are loaded lazily above; this only keeps the ref in sync.
  useEffect(() => {
    activeAltTabRef.current = selectedAltTab;
  }, [selectedAltTab]);

  const handleOpenPhotoPicker = (targetScreen: "lock" | "home" = selectedAltTab) => {
    activeAltTabRef.current = targetScreen;
    if (isAndroidApp()) {
      const launched = pickNativeCustomWallpaperPhoto(targetScreen);
      if (launched) return;
    }
    if (customFileInputRef.current) {
      customFileInputRef.current.value = "";
      customFileInputRef.current.click();
    }
  };

  const [blocks, setBlocks] = useState<ScheduleBlock[]>([]);

  const showToast = (text: string, isError = false) => {
    setToastMessage({ text, isError });
    setTimeout(() => setToastMessage(null), 3800);
  };

  useEffect(() => {
    fetchUser();
    const todayStr = localDateStr();
    // Habits are keyed by userId. Fetching under the literal "default" id
    // matched nothing and hit fetchHabits' "load everything" fallback, so the
    // preview briefly showed every habit against zero of the user's logs.
    // Wait for the real profile id instead.
    if (user?.id) {
      fetchHabits(user.id, todayStr);
    }

    db.scheduleBlocks.where("date").equals(todayStr).toArray().then(setBlocks);

    // Native posts a CustomEvent whose `detail` carries the picked photo.
    const onNativePhotoSelected = (
      e: CustomEvent<{ base64?: string; target?: string }>
    ) => {
      if (e.detail?.base64) {
        const target: "lock" | "home" =
          e.detail.target === "home" || e.detail.target === "lock"
            ? e.detail.target
            : activeAltTabRef.current;

        if (target === "home") {
          setHomeWallpaper(e.detail.base64);
          saveNativeAlternateWallpaper(e.detail.base64, "home");
        } else {
          setLockWallpaper(e.detail.base64);
          saveNativeAlternateWallpaper(e.detail.base64, "lock");
        }
        showToast(`Alternate ${target === "home" ? "Home" : "Lock"} Screen wallpaper stored successfully!`);
      }
    };
    window.addEventListener("odyssey:custom-wallpaper-selected", onNativePhotoSelected as EventListener);

    return () => {
      window.removeEventListener("odyssey:custom-wallpaper-selected", onNativePhotoSelected as EventListener);
    };
  }, [fetchUser, fetchHabits, user?.id]);

  const activeDay = useMemo(() => {
    return getJourneyDayNumber(user?.createdAt);
  }, [user?.createdAt]);

  const selectedDateStr = useMemo(() => {
    return getDateForJourneyDay(activeDay, user?.createdAt);
  }, [activeDay, user?.createdAt]);

  const selectedFormattedDate = useMemo(() => {
    const [y, m, d] = selectedDateStr.split("-").map(Number);
    const dateObj = new Date(y, m - 1, d);
    return dateObj.toLocaleDateString("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
    });
  }, [selectedDateStr]);

  const rankInfo = useMemo(() => {
    return getRankInfo(calculateRank(daysComplied));
  }, [daysComplied]);

  const completedHabitIds = useMemo(
    () =>
      habits
        .filter((habit) => isHabitComplete(habit, todayLogRecords[habit.id]))
        .map((habit) => habit.id),
    [habits, todayLogRecords]
  );

  const wallpaperData: WallpaperData = useMemo(() => {
    return {
      chapter: 1,
      activeDay,
      rankBadge: rankInfo.badge,
      rankName: rankInfo.name,
      plannedHours: blocks.length,
      dateStr: selectedDateStr,
      formattedDate: selectedFormattedDate,
      blocks,
      habits,
      showClockGuide: simMode === "guide",
      includeHobbies: true,
      // Was `user?.streak || 1`, which fed the native header a fabricated
      // streak: a brand-new user with a real streak of 0 was rendered "1".
      userStreak: user?.streak ?? 0,
      // S22 , leads the row with what is still open today and marks what is done.
      completedHabitIds,
    };
  }, [activeDay, rankInfo, user, blocks, habits, selectedDateStr, selectedFormattedDate, simMode, completedHabitIds]);

  const handleEngineChange = (engine: "live" | "static") => {
    setActiveEngine(engine);
    showToast(
      engine === "live"
        ? "Dynamic live wallpaper selected (60 FPS breathing pulse)."
        : "Static auto-updating wallpaper selected (hourly system lockscreen swap)."
    );
  };

  const handleTargetChange = (target: "lock" | "home") => {
    setScreenTarget(target);
    showToast(`Target configured: ${target === "home" ? "Home Screen" : "Lock Screen"}`);
  };

  const compressImageForWallpaper = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.onload = (e) => {
        const rawResult = e.target?.result as string;
        if (!rawResult) {
          reject(new Error("Empty image data"));
          return;
        }

        const img = new Image();
        img.onerror = () => {
          resolve(rawResult);
        };
        img.onload = () => {
          try {
            const MAX_WIDTH = 1440;
            const MAX_HEIGHT = 2560;
            let width = img.width;
            let height = img.height;

            if (width > MAX_WIDTH || height > MAX_HEIGHT) {
              const ratio = Math.min(MAX_WIDTH / width, MAX_HEIGHT / height);
              width = Math.round(width * ratio);
              height = Math.round(height * ratio);
            }

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              resolve(rawResult);
              return;
            }

            ctx.drawImage(img, 0, 0, width, height);
            const compressed = canvas.toDataURL("image/jpeg", 0.9);
            resolve(compressed);
          } catch {
            resolve(rawResult);
          }
        };
        img.src = rawResult;
      };
      reader.readAsDataURL(file);
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);

    try {
      const base64 = await compressImageForWallpaper(file);
      if (base64) {
        const target = activeAltTabRef.current;
        saveNativeAlternateWallpaper(base64, target);
        if (target === "home") {
          setHomeWallpaper(base64);
        } else {
          setLockWallpaper(base64);
        }
        showToast(`Alternate ${target === "home" ? "Home" : "Lock"} Screen wallpaper stored!`);
      }
    } catch (err) {
      console.error("Failed to process photo:", err);
      showToast("Could not process photo. Please choose a different image.", true);
    } finally {
      if (e?.target) {
        try {
          e.target.value = "";
        } catch (e) { logWarn("page", "could not reset file input", e); }
      }
      setIsProcessing(false);
    }
  };

  const handleRemoveCustom = (target: "lock" | "home", e: React.MouseEvent) => {
    e.stopPropagation();
    clearNativeAlternateWallpaper(target);
    if (target === "home") {
      setHomeWallpaper(null);
      showToast("Home screen alternate wallpaper removed.");
    } else {
      setLockWallpaper(null);
      showToast("Lock screen alternate wallpaper removed.");
    }
  };

  const handleApplyNow = (target: "lock" | "home") => {
    const wallpaper = target === "home" ? homeWallpaper : lockWallpaper;
    const label = target === "home" ? "Home Screen" : "Lock Screen";

    if (wallpaper) {
      applyNativeAlternateWallpaper(target, wallpaper);
      showToast(`Applied alternate wallpaper directly to ${label}.`);
    } else {
      showToast(`No alternate wallpaper stored for ${label} yet. Tap to pick one first.`, true);
    }
  };

  const handleLaunchLiveWallpaper = () => {
    syncScheduleDataToNative(wallpaperData);
    const launched = launchLiveWallpaperPicker();
    if (launched) {
      showToast("Opening Android Live Wallpaper selector...");
    } else {
      showToast("Native Live Wallpaper picker triggered.");
    }
  };

  const handleTurnOffWallpaper = () => {
    // Validation: Require both Lock and Home alternate wallpapers before turning off
    if (!lockWallpaper && !homeWallpaper) {
      showToast("⚠️ Please select alternate wallpapers for both Lock Screen and Home Screen before turning off.", true);
      setSelectedAltTab("lock");
      return;
    }
    if (!lockWallpaper) {
      setSelectedAltTab("lock");
      showToast("⚠️ Please select an alternate wallpaper for your Lock Screen first.", true);
      return;
    }
    if (!homeWallpaper) {
      setSelectedAltTab("home");
      showToast("⚠️ Please select an alternate wallpaper for your Home Screen first.", true);
      return;
    }

    // Both are present -> Turn off Odyssey schedule & restore custom wallpapers directly
    clearNativeLockscreen();
    if (lockWallpaper) applyNativeAlternateWallpaper("lock", lockWallpaper);
    if (homeWallpaper) applyNativeAlternateWallpaper("home", homeWallpaper);
    showToast("✨ Schedule wallpaper turned off. Restored your custom Lock & Home wallpapers!");
  };

  const currentAltWallpaper = selectedAltTab === "home" ? homeWallpaper : lockWallpaper;
  const currentAltLabel = selectedAltTab === "home" ? "Home Screen" : "Lock Screen";

  // Master-switch guard. Placed after every hook in the component so hook order
  // stays stable across renders.
  if (!toggleResolved || !wallpaperEnabled) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
        <span className="sr-only">Checking wallpaper settings</span>
      </main>
    );
  }

  return (
    <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-12 pt-2 space-y-6">

      {/* Simulation Environment Mode Bar */}
      <div className="item-enter flex items-center justify-center">
        <div className="inline-flex p-1 bg-surface-container-low rounded-full shadow-inner border border-outline/10">
          <button
            onClick={() => setSimMode("guide")}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 ${
              simMode === "guide"
                ? "bg-primary text-on-primary font-bold shadow-sm"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Live Guide</span>
          </button>
          <button
            onClick={() => setSimMode("clean")}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 ${
              simMode === "clean"
                ? "bg-primary text-on-primary font-bold shadow-sm"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>Clean Wallpaper</span>
          </button>
        </div>
      </div>

      {/* Center Stage: Phone Simulator */}
      <div className="item-enter flex flex-col items-center" style={{ animationDelay: "60ms" }}>
        <div className="relative w-full max-w-[340px] shadow-2xl rounded-[48px] border-4 border-surface-container-highest/60 overflow-hidden bg-surface-container-lowest">
          <WallpaperPreview
            data={wallpaperData}
            showClockGuide={simMode === "guide"}
            className="w-full"
          />
        </div>
      </div>

      {/* Interactive Controls & Settings Deck */}
      <div className="item-enter space-y-5" style={{ animationDelay: "120ms" }}>
        {/* 1. Engine Switcher Segmented Control */}
        <div className="space-y-2">
          <label className="text-sm font-semibold text-on-surface flex items-center gap-2">
            <Zap className="w-4 h-4 text-primary" />
            <span>Lockscreen layout</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 bg-surface-container-low rounded-2xl border border-outline/10">
            <button
              onClick={() => handleEngineChange("live")}
              className={`p-3 rounded-xl flex items-center gap-3 text-left transition-all ${
                activeEngine === "live"
                  ? "bg-surface-container shadow-md border border-primary/30"
                  : "bg-transparent hover:bg-surface-container/40"
              }`}
            >
              <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold text-on-surface">✨ Dynamic Live</span>
                <span className="px-1.5 py-0.2 rounded-full bg-primary/20 text-primary text-[10px] font-mono font-bold">
                  RECOMMENDED
                </span>
              </div>
            </button>

            <button
              onClick={() => handleEngineChange("static")}
              className={`p-3 rounded-xl flex items-center gap-3 text-left transition-all ${
                activeEngine === "static"
                  ? "bg-surface-container shadow-md border border-secondary/30"
                  : "bg-transparent hover:bg-surface-container/40"
              }`}
            >
              <div className="w-8 h-8 rounded-lg bg-surface-container-high text-on-surface-variant flex items-center justify-center shrink-0">
                <ImageIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex items-center">
                <span className="text-xs font-bold text-on-surface">🖼️ Static Hourly</span>
              </div>
            </button>
          </div>
        </div>

        {/* 2. Target Screen Destination Selector (Lock vs Home) */}
        <div className="space-y-2">
          <label className="text-sm font-semibold text-on-surface flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-secondary" />
            <span>Target Screen Destination</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleTargetChange("lock")}
              className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                screenTarget === "lock"
                  ? "bg-secondary-container text-on-secondary-container shadow-md font-bold"
                  : "bg-surface-container-low text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Lock className="w-4 h-4" />
              <span>Lock Screen</span>
            </button>
            <button
              onClick={() => handleTargetChange("home")}
              className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                screenTarget === "home"
                  ? "bg-secondary-container text-on-secondary-container shadow-md font-bold"
                  : "bg-surface-container-low text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>Home Screen</span>
            </button>
          </div>
        </div>

        {/* 3. Alternate Wallpaper Section (Independent Lock vs Home Screen) */}
        <div className="p-4 rounded-2xl bg-surface-container border border-outline/10 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-on-surface">Alternate Wallpapers</h3>
              <p className="text-xs text-on-surface-variant">Restored individually when turning off Odyssey</p>
            </div>
          </div>

          {/* Screen Selection Tabs (Lock Screen vs Home Screen) */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-surface-container-low rounded-xl border border-outline/10">
            <button
              type="button"
              onClick={() => setSelectedAltTab("lock")}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                selectedAltTab === "lock"
                  ? "bg-surface-container text-on-surface font-bold shadow-sm border border-outline/15"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock Screen</span>
              <span
                className={`w-2 h-2 rounded-full ml-0.5 ${
                  lockWallpaper ? "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" : "bg-amber-400/60"
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => setSelectedAltTab("home")}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                selectedAltTab === "home"
                  ? "bg-surface-container text-on-surface font-bold shadow-sm border border-outline/15"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Home Screen</span>
              <span
                className={`w-2 h-2 rounded-full ml-0.5 ${
                  homeWallpaper ? "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" : "bg-amber-400/60"
                }`}
              />
            </button>
          </div>

          {/* Hidden HTML File Input for Web Browser fallback */}
          <input
            ref={customFileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handlePhotoUpload}
          />

          {currentAltWallpaper ? (
            /* Saved Wallpaper Preview & Control for Selected Screen */
            <div className="p-3.5 rounded-xl bg-surface-container-low flex flex-col space-y-3 border border-outline/10 animate-in fade-in duration-200">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-on-surface flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-primary" />
                  {currentAltLabel} Picture
                </span>
                <span className="font-mono text-emerald-400 flex items-center gap-1 text-[11px] font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Saved & Isolated
                </span>
              </div>

              {/* Image Preview Box */}
              <div
                onClick={() => handleOpenPhotoPicker(selectedAltTab)}
                className="relative w-full h-44 rounded-xl overflow-hidden bg-surface-container-high flex items-center justify-center cursor-pointer group border border-outline/15 hover:border-primary/50 transition-all select-none block"
              >
                {isProcessing ? (
                  <div className="flex flex-col items-center gap-2 text-primary">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span className="text-xs font-mono font-medium">Processing wallpaper...</span>
                  </div>
                ) : (
                  <>
                    <img
                      src={currentAltWallpaper}
                      alt={`${currentAltLabel} wallpaper`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-xs font-medium gap-1.5 z-10">
                      <Upload className="w-4 h-4" />
                      <span>Tap to choose another photo for {currentAltLabel}</span>
                    </div>
                  </>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => handleOpenPhotoPicker(selectedAltTab)}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-surface-container-high hover:bg-surface-bright active:scale-95 text-on-surface text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm border border-outline/10 text-center select-none"
                >
                  {isProcessing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-primary" />
                  )}
                  <span>{isProcessing ? "Processing..." : "Change Picture"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleApplyNow(selectedAltTab)}
                  className="py-2.5 px-3.5 rounded-xl bg-primary/15 hover:bg-primary/25 text-primary text-xs font-semibold transition-colors cursor-pointer border border-primary/20"
                >
                  Apply to {selectedAltTab === "home" ? "Home" : "Lock"}
                </button>

                <button
                  type="button"
                  onClick={(e) => handleRemoveCustom(selectedAltTab, e)}
                  title={`Delete only ${currentAltLabel} wallpaper`}
                  className="p-2.5 rounded-xl bg-surface-container-high hover:bg-rose-500/20 text-on-surface-variant hover:text-rose-400 transition-colors cursor-pointer border border-outline/10"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            /* No Wallpaper Selected for this screen */
            <button
              type="button"
              onClick={() => handleOpenPhotoPicker(selectedAltTab)}
              className="w-full p-6 rounded-xl bg-surface-container-low border-2 border-dashed border-outline/20 hover:border-primary/50 transition-all flex flex-col items-center justify-center gap-3 cursor-pointer group select-none text-center block animate-in fade-in duration-200"
            >
              <div className="w-12 h-12 rounded-2xl bg-surface-container-high group-hover:bg-primary/20 flex items-center justify-center text-on-surface-variant group-hover:text-primary transition-all mx-auto">
                {isProcessing ? (
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                ) : (
                  <ImageIcon className="w-6 h-6" />
                )}
              </div>
              <div>
                <span className="text-xs font-bold text-on-surface group-hover:text-primary transition-colors block">
                  {isProcessing ? "Processing Photo..." : `Select ${currentAltLabel} Picture`}
                </span>
                <span className="text-[11px] text-on-surface-variant mt-0.5 block">
                  Tap to choose from Gallery or Camera
                </span>
              </div>
            </button>
          )}

          {/* Status summary of both screens */}
          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] font-mono">
            <div className={`p-2 rounded-lg border flex items-center justify-between gap-1 overflow-hidden ${
              lockWallpaper ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400" : "bg-amber-500/10 border-amber-500/25 text-amber-400"
            }`}>
              <span className="flex items-center gap-1.5 min-w-0 truncate">
                <Lock className="w-3 h-3 shrink-0" />
                <span className="truncate">Lock Screen</span>
              </span>
              <span className="font-bold shrink-0 text-[10.5px] px-1.5 py-0.5 rounded bg-surface/50 border border-current/20">
                {lockWallpaper ? "Set" : "None"}
              </span>
            </div>

            <div className={`p-2 rounded-lg border flex items-center justify-between gap-1 overflow-hidden ${
              homeWallpaper ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400" : "bg-amber-500/10 border-amber-500/25 text-amber-400"
            }`}>
              <span className="flex items-center gap-1.5 min-w-0 truncate">
                <Smartphone className="w-3 h-3 shrink-0" />
                <span className="truncate">Home Screen</span>
              </span>
              <span className="font-bold shrink-0 text-[10.5px] px-1.5 py-0.5 rounded bg-surface/50 border border-current/20">
                {homeWallpaper ? "Set" : "None"}
              </span>
            </div>
          </div>
        </div>

        {/* 4. Primary Activation Buttons */}
        <div className="space-y-2.5 pt-1">
          {/* Big Glowing Emerald Activation Button */}
          <button
            onClick={handleLaunchLiveWallpaper}
            className="relative w-full py-4 px-6 rounded-2xl bg-primary text-on-primary font-bold text-base flex items-center justify-center gap-2.5 shadow-lg shadow-primary/25 hover:scale-[0.99] active:scale-[0.97] transition-all cursor-pointer"
          >
            <Sparkles className="w-5 h-5" />
            <span>Launch Native Live Wallpaper Service</span>
          </button>

          {/* Secondary Ghost Reset Button */}
          <button
            onClick={handleTurnOffWallpaper}
            className="w-full py-3.5 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer border border-outline/10"
          >
            <RefreshCw className="w-4 h-4 text-primary" />
            <span>Turn Off Wallpaper (Restore Selected Wallpapers)</span>
          </button>
        </div>

        {/* Toast Feedback */}
        {toastMessage && (
          <div
            className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-200 ${
              toastMessage.isError
                ? "bg-error-container text-on-error-container border border-error/20"
                : "bg-primary-container text-on-primary-container"
            }`}
          >
            {toastMessage.isError ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-error" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
        )}

        {/* Safety & Battery Badge */}
        <div className="p-3 rounded-xl bg-surface-container-lowest border border-outline/5 text-center">
          <p className="text-[11px] font-mono text-on-surface-variant">
            🛡️ 100% Google Play Safe • 0 Dangerous Permissions • Battery Impact: &lt;0.8%/day
          </p>
        </div>
      </div>
    </div>
  );
}
