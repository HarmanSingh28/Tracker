"use client";

import { logWarn, readString, writeString, readJson, writeJson } from "@/lib/utils/logger";
import { Suspense, useEffect, useState, useMemo, useCallback, useRef, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useQueryParam, getQueryParamSnapshot, setQueryParam } from "@/lib/utils/query-params";
import { useUserStore } from "@/lib/stores/user-store";
import { useHabitStore } from "@/lib/stores/habit-store";
import { db, type ScheduleBlock, type StoredScheduleCategory } from "@/lib/db";
import { getCachedBlocks, setCachedBlocks } from "@/lib/utils/schedule-block-cache";
import { useOnBecomeActive, useIsRouteActive } from "@/lib/utils/route-active";
import { useEscapeDismiss } from "@/lib/hooks/use-escape-dismiss";
import { subscribeHourEdit, getHourEditRequest, clearHourEditRequest } from "@/lib/utils/hour-edit-request";
import {
  holdFloatingBlock,
  releaseFloatingBlock,
  listFloatingBlocks,
} from "@/lib/utils/floating-blocks";
import { getJourneyDayNumber, getDateForJourneyDay, getJourneyDayNumberForDate } from "@/lib/utils/journey";
import { syncCurrentScheduleToNative } from "@/lib/utils/android-bridge";
import { EditHourModal } from "@/components/planner/edit-hour-modal";
import { DistributionModal } from "@/components/planner/distribution-modal";
import { HabitSessionModal } from "@/components/habits/habit-session-modal";
import { HabitSessionConnectSheet } from "@/components/habits/habit-session-connect";
import { getCompletionRecord } from "@/lib/utils/habit-completion";
import { clampCountedValue } from "@/lib/utils/habit-units";
import { InfiniteDateStrip } from "@/components/planner/infinite-date-strip";
import { CompletionFractionHeader } from "@/components/planner/completion-fraction-header";
import { PlannerEmptyState } from "@/components/planner/planner-empty-state";
import { triggerStreaksConfetti } from "@/lib/utils/confetti";
import { shouldShowPlannerEmptyState } from "@/lib/utils/planner-empty-state";
import {
  findMerge,
  findOccupantAtHour,
  isBlockEntirelyPast,
  startHourLabel,
  endHourLabel,
  minuteOfLabel,
  blockDurationMinutes,
  calculateBlockHeight,
} from "@/lib/utils/planner-block-time";
import { useSharedClock, localDateStr } from "@/lib/utils/shared-clock";
import { TimelineHourSlot } from "@/components/planner/timeline-hour-slot";
import { FloatingBlock } from "@/components/planner/floating-block";
import { FlyingToCorner, type CornerFlight } from "@/components/planner/flying-to-corner";
import { AnimatedBlockGroup } from "@/components/planner/animated-block-group";
import { getPlannerCatStyle } from "@/lib/utils/planner-category-style";
import { groupPlannerHours } from "@/lib/utils/planner-hour-groups";
import type { PlannerHourSlotLike } from "@/lib/utils/planner-hour-groups";
import { effectiveCategoryKey } from "@/lib/utils/schedule-category-key";
import {
  Clock,
  Brain,
  Heart,
  MessageSquare,
  Coffee,
  Moon,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  Flame,
  Sparkles,
  Check,
  XCircle,
  Circle,
  Radio,
  Zap,
} from "lucide-react";

// D5 , Focus Guard nudge: opt-in, remembers choice; dismissals are per-block per-day.
type FocusGuardPref = "unset" | "on" | "off";
const FOCUS_GUARD_PREF_KEY = "odyssey_focus_guard_pref";
const focusGuardDismissedKey = (date: string) => `odyssey_focus_guard_dismissed_${date}`;

// Hour arithmetic for the drag/swap. Hours are whole (`HH:00`), so only the hour
// part matters; `hourLabel` wraps midnight back to `00:00` the way the seed data does.
const hourOf = (t: string) => parseInt(t.split(":")[0], 10);
const hourLabel = (h: number) => `${String(((h % 24) + 24) % 24).padStart(2, "0")}:00`;
const durationOf = (startTime: string, endTime: string) =>
  (((hourOf(endTime) - hourOf(startTime)) % 24) + 24) % 24 || 1;

/** Compute the previous or next date string (YYYY-MM-DD) relative to a given date. */
const shiftDate = (dateStr: string, days: number): string => {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export function PlannerContent() {
  const router = useRouter();
  const queryDate = useQueryParam("date");
  const { user, fetchUser } = useUserStore();
  const { habits, todayLogs, historyLogs, historyValues, fetchHabits, setHabitLogValue, loading: habitsLoading } = useHabitStore();

  const getLocalDateStr = (d = new Date()) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  // Frame-0 correctness: these three must be right on the FIRST paint, not
  // after effects run. currentHour used to start at 0, so the rail briefly
  // highlighted midnight before snapping to the real hour. blocks now seeds
  // from the synchronous local cache, so a returning user sees their real
  // schedule immediately instead of an empty timeline that fills in later.
  const now = useSharedClock();
  const currentHour = now.getHours();
  const todayStr = localDateStr(now);
  // The day the planner opens on: the URL's `date` when this screen was opened
  // from the date strip / stats, otherwise today. Read synchronously because
  // the whole screen is client-only, and because a `?date=` deep link must not
  // flash today's plan first.
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const fromUrl = getQueryParamSnapshot("date");
    return fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl) ? fromUrl : getLocalDateStr();
  });
  const [blocks, setBlocks] = useState<ScheduleBlock[]>(() =>
    getCachedBlocks(getQueryParamSnapshot("date") ?? getLocalDateStr())
  );

  // The planner reads `db` directly rather than going through the schedule store
  // (debt D5), so it has no store-provided `loading` flag to borrow. Without one,
  // the M3 clean-slate state would flash "Your day is a clean slate" at a full
  // schedule before the read resolves. That is the same confident-false-zero
  // class the habit-progress null percent and the M2 readout both avoid.
  //
  // Derived from the date the loaded rows belong to, not toggled by the load
  // effect: a synchronous setState inside an effect cascades a second render.
  const [loadedDate, setLoadedDate] = useState<string | null>(null);
  const blocksLoading = loadedDate !== selectedDate;

  // Only rows that belong to the day on screen. Until this day's read lands the
  // screen shows that day's own cached snapshot; a date flip therefore never
  // paints the previous day's rows under the new date's header, and a stale
  // read is harmless by construction.
  const dayBlocks = useMemo(() => {
    const rows = loadedDate === selectedDate ? blocks : getCachedBlocks(selectedDate);
    return rows.filter((b) => b.date === selectedDate);
  }, [blocks, loadedDate, selectedDate]);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDistributionModalOpen, setIsDistributionModalOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState<ScheduleBlock | null>(null);
  const [editingHour, setEditingHour] = useState<number>(9);
  const [editingEndHour, setEditingEndHour] = useState<number>(10);
  // D1/ADR 0009 , focus session opened from a Deep Focus block's category icon.
  const [focusBlock, setFocusBlock] = useState<ScheduleBlock | null>(null);
  const [focusConnectOpen, setFocusConnectOpen] = useState(false);
  // Post-session "Mark done?" prompt; never writes without the owner's tap.
  const [markDonePrompt, setMarkDonePrompt] = useState<ScheduleBlock | null>(null);
  useEscapeDismiss(!!markDonePrompt, () => setMarkDonePrompt(null));
  // D5 , Focus Guard nudge (opt-in). "unset" = show one-time enable prompt when eligible.
  const [focusGuardPref, setFocusGuardPref] = useState<FocusGuardPref>(() => {
    if (typeof window === "undefined") return "unset";
    const v = readString(FOCUS_GUARD_PREF_KEY, "unset");
    return v === "on" || v === "off" ? v : "unset";
  });
  // Bumped after writing a dismissal so the derived set re-reads storage for today.
  const [focusGuardDismissVersion, setFocusGuardDismissVersion] = useState(0);
  const [recentlySavedHour, setRecentlySavedHour] = useState<number | null>(null);
  const [floatingBlocks, setFloatingBlocks] = useState<ScheduleBlock[]>([]);
  const [saveToast, setSaveToast] = useState<{ title: string; time: string } | null>(null);
  const [hintToast, setHintToast] = useState<string | null>(null);
  // The block dropped on the cross, kept only for as long as its Undo is offered.
  const [removedToast, setRemovedToast] = useState<ScheduleBlock | null>(null);
  // The hand-off the owner asked to see: the block that just lost its hour,
  // travelling to the corner. Decoration over the real state, never it.
  const [cornerFlight, setCornerFlight] = useState<{
    block: ScheduleBlock;
    flight: CornerFlight;
  } | null>(null);

  // Evening reflection flow (20:00 shutdown). Reflection is stored on the day's
  // ScheduleBlock rows, keyed by date: a user edits the text box below and the
  // last row of the day is updated with the saved string; loading reads the most
  // recent row for the selected date. Optional , never required to close a day.
  const [reflection, setReflection] = useState<string>("");

  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressTriggeredRef = useRef(false);
  const removedTimerRef = useRef<NodeJS.Timeout | null>(null);
  const flightTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Day-swipe gesture state (S15 - horizontal day navigation on empty areas)
  const daySwipeRef = useRef<{ startX: number; startY: number; moved: boolean; isHorizontal: boolean } | null>(null);
  const DAY_SWIPE_THRESHOLD = 60; // min pixels to trigger day change

  const showHint = (msg: string) => {
    setHintToast(msg);
    setTimeout(() => {
      setHintToast((curr) => (curr === msg ? null : curr));
    }, 2000);
  };

  /** Save the reflection for the selected date , written to every block of the
   * day so it survives even if a single row is later deleted; the reader takes
   * the newest block's value. Auto-saved on blur , no button needed. */
  const handleSaveReflection = useCallback(async () => {
    if (!dayBlocks.length) return;
    try {
      await Promise.all(
        dayBlocks.map((b) =>
          db.scheduleBlocks.update(b.id, { reflection: reflection.trim() || undefined })
        )
      );
    } catch (e) {
      logWarn("planner", "could not save reflection", e);
    }
  }, [dayBlocks, reflection]);

  // Load reflection for the selected date. Runs whenever the date changes.
  // Reflection is stored on every block of the day; the reader takes the newest
  // block's value. Auto-saved on every blur , no button needed.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const dayRows = await db.scheduleBlocks.where("date").equals(selectedDate).toArray();
        if (cancelled) return;
        if (dayRows.length === 0) {
          setReflection("");
          return;
        }
        const latest = [...dayRows].sort(
          (a, b) => (new Date(b.createdAt).getTime() ?? 0) - (new Date(a.createdAt).getTime() ?? 0)
        )[0];
        setReflection(latest.reflection ?? "");
      } catch (e) {
        logWarn("planner", "could not load reflection", e);
        if (!cancelled) setReflection("");
      }
    })();
    return () => { cancelled = true; };
  }, [selectedDate]);

  const handleToggleBlockStatus = async (
    e: React.MouseEvent,
    slotHour: number,
    block: ScheduleBlock | null,
    currentStatus?: string
  ) => {
    e.stopPropagation();

    const canReview = block
      ? isBlockEntirelyPast({
          selectedDate,
          todayDate: todayStr,
          startTime: block.startTime,
          endTime: block.endTime,
          nowMinutes: now.getHours() * 60 + now.getMinutes(),
        })
      : selectedDate < todayStr ||
        (selectedDate === todayStr && slotHour < currentHour);

    if (!canReview) {
      showHint(
        selectedDate > todayStr
          ? "Future days cannot be reviewed yet"
          : "A block can be reviewed only after it ends"
      );
      return;
    }

    const current = (currentStatus || block?.status || "pending") as "pending" | "completed" | "missed";
    
    // 3-state toggle cycle: unreviewed (pending) -> completed (tick) -> missed (cross) -> unreviewed (pending)
    let nextStatus: "pending" | "completed" | "missed" = "completed";
    if (current === "completed") {
      nextStatus = "missed";
    } else if (current === "missed") {
      nextStatus = "pending";
    } else {
      nextStatus = "completed";
    }

    if (nextStatus === "completed") {
      triggerStreaksConfetti(e.clientX, e.clientY);
    }

    if (block && block.id) {
      await db.scheduleBlocks.update(block.id, {
        status: nextStatus,
        completedAt: nextStatus === "completed" ? new Date().toISOString() : undefined,
        missReason: nextStatus === "missed" ? "Did not follow" : undefined,
      });
    } else {
      // Create block if reviewing an unscheduled slot in past/current hour
      const startStr = `${String(slotHour).padStart(2, "0")}:00`;
      const endStr = `${String((slotHour + 1) % 24 === 0 ? 24 : slotHour + 1).padStart(2, "0")}:00`;
      const cat = (slotHour >= 23 || slotHour < 7) ? "sleep" : (slotHour >= 9 && slotHour < 18) ? "work" : "buffer";
      await db.scheduleBlocks.add({
        id: crypto.randomUUID(),
        userId: user?.id || "default",
        date: selectedDate,
        startTime: startStr,
        endTime: endStr,
        title: cat === "sleep" ? "Sleep" : cat === "work" ? "Deep Work" : "Buffer",
        category: cat,
        status: nextStatus,
        completedAt: nextStatus === "completed" ? new Date().toISOString() : undefined,
        missReason: nextStatus === "missed" ? "Did not follow" : undefined,
        tag: cat === "sleep" ? "Rest" : cat === "work" ? "Deep Work" : "Break",
        isCommitted: true,
        createdAt: new Date().toISOString(),
      });
    }

    await loadBlocks(selectedDate);
    syncCurrentScheduleToNative(selectedDate);
    // Reviewing hours can complete the day, which is what the app-wide "days
    // done" counter is derived from (ADR 0005). Re-read it here so the header and
    // the journey banner move on the same tick as the review.
    await fetchUser();
  };

  // D5: dismissed/addressed Focus Guard nudges are per-block, per-day (keyed by today).
  const focusGuardDismissed = useMemo(() => {
    void focusGuardDismissVersion; // bump forces re-read after a local dismissal write
    const ids = readJson<string[]>(focusGuardDismissedKey(todayStr), []);
    return new Set(Array.isArray(ids) ? ids : []);
  }, [todayStr, focusGuardDismissVersion]);

  const markFocusGuardAddressed = useCallback((blockId: string) => {
    const key = focusGuardDismissedKey(todayStr);
    const ids = readJson<string[]>(key, []);
    const arr = Array.isArray(ids) ? ids : [];
    if (arr.includes(blockId)) return;
    arr.push(blockId);
    writeJson(key, arr);
    setFocusGuardDismissVersion((v) => v + 1);
  }, [todayStr]);

  // P8F-2 (owner 2026-11-23): the Deep Focus icon now opens the dedicated
  // Focus page. The old in-modal session still exists for other callers, but
  // this entry point no longer mounts it.
  const handleOpenFocus = useCallback((block: ScheduleBlock) => {
    markFocusGuardAddressed(block.id);
    router.push("/focus");
  }, [markFocusGuardAddressed, router]);

  // A missing/deleted/archived habit resolves to "no habit" (ADR 0009): the
  // stored id is left alone , no silent cleanup mutation , and the session
  // simply runs unlinked until the owner reconnects one.
  const focusLinkedHabit = useMemo(() => {
    if (!focusBlock?.habitId) return null;
    return habits.find((h) => h.id === focusBlock.habitId && !h.archivedAt) ?? null;
  }, [focusBlock, habits]);

  const focusValue = useMemo(() => {
    if (!focusLinkedHabit) return 0;
    const log = getCompletionRecord(focusLinkedHabit, selectedDate, todayStr, {
      todayLogs,
      historyLogs,
      historyValues,
    });
    return typeof log?.value === "number" ? log.value : 0;
  }, [focusLinkedHabit, selectedDate, todayStr, todayLogs, historyLogs, historyValues]);

  // Today's value per counted habit, for the connect sheet's progress lines.
  const connectValues = useMemo(() => {
    const vals: Record<string, number> = {};
    for (const h of habits) {
      if (h.archivedAt || h.type !== "counted") continue;
      const log = getCompletionRecord(h, selectedDate, todayStr, {
        todayLogs,
        historyLogs,
        historyValues,
      });
      vals[h.id] = typeof log?.value === "number" ? log.value : 0;
    }
    return vals;
  }, [habits, selectedDate, todayStr, todayLogs, historyLogs, historyValues]);

  // D5 , the active Deep Focus block eligible for a Focus Guard nudge (today only).
  const focusGuardTarget = useMemo(() => {
    if (selectedDate !== todayStr) return null;
    if (focusBlock) return null; // already in a focus session
    const nowMin = now.getHours() * 60 + now.getMinutes();
    for (const b of dayBlocks) {
      if (b.status && b.status !== "pending") continue;
      if (focusGuardDismissed.has(b.id)) continue;
      if (getPlannerCatStyle(b.category || "", true).key !== "work") continue;
      const start = minuteOfLabel(b.startTime);
      const end = minuteOfLabel(b.endTime);
      if (start == null || end == null) continue;
      // Active now: within [start, end). Handles same-day blocks.
      if (nowMin >= start && nowMin < end) return b;
    }
    return null;
  }, [selectedDate, todayStr, focusBlock, dayBlocks, focusGuardDismissed, now]);

  const enableFocusGuard = useCallback(() => {
    setFocusGuardPref("on");
    writeString(FOCUS_GUARD_PREF_KEY, "on");
  }, []);

  const declineFocusGuard = useCallback(() => {
    setFocusGuardPref("off");
    writeString(FOCUS_GUARD_PREF_KEY, "off");
  }, []);

  const dismissFocusGuard = useCallback(() => {
    if (focusGuardTarget) markFocusGuardAddressed(focusGuardTarget.id);
  }, [focusGuardTarget, markFocusGuardAddressed]);

  const startFocusGuard = useCallback(() => {
    if (focusGuardTarget) handleOpenFocus(focusGuardTarget);
  }, [focusGuardTarget, handleOpenFocus]);

  const handleConnectHabit = async (habitId: string) => {
    if (!focusBlock) return;
    await db.scheduleBlocks.update(focusBlock.id, { habitId });
    // Update the local copy too: the open session re-renders linked on the
    // same tick, so connecting mid-session keeps the running snapshot.
    setFocusBlock({ ...focusBlock, habitId });
    setFocusConnectOpen(false);
    await loadBlocks(selectedDate);
    syncCurrentScheduleToNative(selectedDate);
    showHint("Connected  -  focus time now counts toward this habit");
  };

  const handleFocusClose = () => {
    const block = focusBlock;
    setFocusBlock(null);
    // A still-pending block asks ONCE, and the owner's tap does the write
    // (rule 19: never a silent status change). Deliberately NOT gated on the
    // block having ended , the status pills' canReview rule stays untouched;
    // this prompt only appears after a focus session actually ran (ADR 0009).
    if (block && block.status === "pending") {
      setMarkDonePrompt(block);
    }
  };

  const handleMarkFocusDone = async () => {
    const block = markDonePrompt;
    setMarkDonePrompt(null);
    if (!block) return;
    triggerStreaksConfetti();
    await db.scheduleBlocks.update(block.id, {
      status: "completed",
      completedAt: new Date().toISOString(),
    });
    await loadBlocks(selectedDate);
    syncCurrentScheduleToNative(selectedDate);
    // Completing a block can complete the day (ADR 0005) , the same re-read
    // the review toggle does, so the header and banner move on the same tick.
    await fetchUser();
  };

  // The React setters ARE listed, though they are stable by contract and the old
  // `[]` was safe at runtime. Listing them is what React Compiler needs to be able
  // to optimise this component at all -- without them it bails out of the WHOLE
  // planner screen, not just these two functions. `db`, `getCachedBlocks`,
  // `setCachedBlocks` and `writeString` are module bindings and stay out of the
  // array: including them would be noise, and they cannot change.
  //
  // Newest read wins: `/planner` and `/day-schedule` are both mounted, both
  // read the same table, and a date flip starts a second read while the first
  // is still in flight. Without the token the older day's rows landed last and
  // painted under the newer date's header.
  const loadTokenRef = useRef(0);
  const loadBlocks = useCallback(async (dateStr: string) => {
    const token = ++loadTokenRef.current;
    try {
      const cached = getCachedBlocks(dateStr);
      if (token === loadTokenRef.current && cached.length > 0) {
        setBlocks((prev) => (prev.length === 0 ? cached : prev));
      }
      const dayBlocks = await db.scheduleBlocks.where("date").equals(dateStr).toArray();
      // Blocks pushed off their hour by a drag are held in their own store, so they
      // are already absent here -- and they come back as draggable icons until the
      // user drops them somewhere. Anything that is on the timeline wins over a held
      // copy of the same id, so a half-finished drop can never render a block twice.
      const onTimeline = new Set(dayBlocks.map((b) => b.id));
      const held = (await listFloatingBlocks(dateStr)).filter((b) => !onTimeline.has(b.id));
      if (token !== loadTokenRef.current) return;
      setFloatingBlocks(held);
      setBlocks(dayBlocks);
      setLoadedDate(dateStr);
      setCachedBlocks(dateStr, dayBlocks);
    } catch (err) {
      if (token === loadTokenRef.current) console.error("Failed to load blocks:", err);
    } finally {
      // Runs on the failure path too: a failed read means "we could not find
      // out", not "this day is empty", and the empty state must not claim it.
      if (token === loadTokenRef.current) setLoadedDate(dateStr);
    }
  }, [setBlocks, setLoadedDate]);

  // Adopt the URL's date when it changes (date strip, stats, journey). Done
  // during render so React Compiler doesn't flag a synchronous setState in an
  // effect. The reset to `null` matters: without it, leaving `/planner` (URL
  // cleared) and later opening the same day again was ignored, and the screen
  // kept showing the day the user had picked in the planner instead.
  const [prevQueryDate, setPrevQueryDate] = useState<string | null>(null);
  const validQueryDate =
    queryDate && /^\d{4}-\d{2}-\d{2}$/.test(queryDate) ? queryDate : null;
  if (validQueryDate !== prevQueryDate) {
    setPrevQueryDate(validQueryDate);
    if (validQueryDate && validQueryDate !== selectedDate) {
      setSelectedDate(validQueryDate);
    }
  }

  // Keep selectedDate ref updated
  const selectedDateRef = useRef(selectedDate);
  useEffect(() => {
    selectedDateRef.current = selectedDate;
  }, [selectedDate]);

  // When app is reopened/resumed from background, ensure today's live date is updated and synced
  //
  // It no longer writes `currentHour` / `todayStr`. Those come from the shared
  // clock, which already refreshes on `visibilitychange` -- exactly what this
  // handler was duplicating. `latestToday` is still computed because the
  // selectedDate advance below needs it.
  useEffect(() => {
    const handleReopen = () => {
      if (document.visibilityState !== "visible") return;
      const latestToday = getLocalDateStr();
      const current = selectedDateRef.current;

      // A deep link always wins; otherwise a stale past day advances to today.
      const fromUrl = getQueryParamSnapshot("date");
      const target =
        fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl)
          ? fromUrl
          : !current || current < latestToday
            ? latestToday
            : current;

      if (target !== current) {
        // The date effect below loads it, exactly once.
        setSelectedDate(target);
      } else {
        void loadBlocks(target);
        syncCurrentScheduleToNative(target);
      }
    };

    document.addEventListener("visibilitychange", handleReopen);
    window.addEventListener("focus", handleReopen);

    return () => {
      document.removeEventListener("visibilitychange", handleReopen);
      window.removeEventListener("focus", handleReopen);
    };
  }, [loadBlocks]);

  // Live timer for current hour and date change.
  //
  // Replaced by the shared clock (`PERF-4b`). This was a private 15-second
  // `setInterval` for two values that only change at a boundary -- the hour
  // turning, the date rolling over -- so a minute-boundary tick catches both
  // within 60s. What it really cost was a wake every 15 seconds, forever, for the
  // life of the screen.
  //
  // `currentHour` and `todayStr` are now derived from that clock at the top of the
  // component, so there is nothing left to write here.

  // Fetch user once on mount
  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  // Blocks are keyed by date only, so they can load as soon as the date is
  // known -- no reason to make the schedule wait on the profile.
  //
  // ONE source of truth: `selectedDate`. This used to have a second effect
  // reading the URL and falling back to today, so a URL that lost its `date`
  // (any background screen rewriting the search string) replaced the day on
  // screen with today's rows while the header still said the other day. The
  // day's cached rows seed the frame-0 paint, and `blocksLoading` keeps the
  // empty state from claiming a day that has not been read yet.
  useEffect(() => {
    void loadBlocks(selectedDate);
    syncCurrentScheduleToNative(selectedDate);
  }, [selectedDate, loadBlocks]);

  // Keep the planner's frame-0 mirror true after every write made on it, so
  // the next cold paint of this day starts from the last state the user saw
  // rather than from before their edit.
  useEffect(() => {
    if (loadedDate !== selectedDate) return;
    setCachedBlocks(selectedDate, blocks);
  }, [blocks, loadedDate, selectedDate]);

  // Keep-alive meant this screen never remounted, so edits made in the Quick
  // Schedule (`/day-schedule`) were invisible here until a reload. Re-read the
  // day the user returns to, without touching the date they chose.
  useOnBecomeActive(
    "/planner",
    useCallback(() => {
      void loadBlocks(selectedDateRef.current);
      syncCurrentScheduleToNative(selectedDateRef.current);
    }, [loadBlocks])
  );

  // Habits are keyed by userId, so this must WAIT for the real profile id.
  //
  // This used to run `fetchHabits(user?.id || "default", selectedDate)` with
  // `user` deliberately absent from the dependency list. On a cold load `user`
  // is still null, so the query ran against the literal string "default",
  // which matches no rows -- and fetchHabits then falls back to loading EVERY
  // unarchived habit while finding none of the user's logs. The date strip
  // rendered that as a real denominator against an empty numerator: "0/19"
  // on every day, which persisted until some later event refetched.
  useEffect(() => {
    if (!user?.id) return;
    fetchHabits(user.id, selectedDate);
  }, [user?.id, selectedDate, fetchHabits]);

  // Same reasoning as `loadBlocks`: the setters are listed so React Compiler can
  // optimise this component rather than skipping the entire screen. `writeString`
  // and `getCachedBlocks` are module bindings and stay out.
  const handleSelectDate = useCallback((dateStr: string) => {
    setSelectedDate(dateStr);
    try {
      writeString("odyssey_planner_selected_date", dateStr);
      // The URL's `date` is the app's current-day signal: `/day-schedule` reads
      // it too, so it is kept in step with the day just chosen. This used to
      // wipe the whole search string, which took the day away from every other
      // mounted screen; only this screen is changing it now.
      setQueryParam("date", dateStr);
      setQueryParam("day", null);
    } catch (e) { logWarn("storage call failed: localStorage.setItem", "storage call failed: localStorage.setItem", e); }
    // The date effect seeds the cache and reads the day; nothing to do here.
  }, [setSelectedDate]);

  // Build full 24 hours array (Unscheduled hours remain EMPTY - no fake titles)
  const full24Hours = useMemo<PlannerHourSlotLike[]>(() => {
    return Array.from({ length: 24 }, (_, h) => {
      const sTime = `${String(h).padStart(2, "0")}:00`;
      const eTime = `${String((h + 1) % 24 === 0 ? 24 : h + 1).padStart(2, "0")}:00`;
      const slotStartMin = h * 60;
      const slotEndMin = (h + 1) * 60;
      // Find block that overlaps this slot at minute precision (not just integer-hour).
      // Overlap test (half-open intervals): block starts before slot ends AND ends
      // after slot starts. A wrap past midnight (22:00 → 06:00) covers two
      // segments: [start → 1440) and [0 → end).
      const matching = dayBlocks.find((b) => {
        const bStart = minuteOfLabel(b.startTime);
        const bEnd = minuteOfLabel(b.endTime);
        if (bStart === null || bEnd === null) return false;
        if (bEnd <= bStart) {
          // Wraps midnight: covers [bStart..1440) plus [0..bEnd)
          return (bStart < slotEndMin && 1440 > slotStartMin) ||
            (0 < slotEndMin && bEnd > slotStartMin);
        }
        return bStart < slotEndMin && bEnd > slotStartMin;
      });

      return {
        hour: h,
        // Preserve actual block times if present; slot-boundary times are fallback
        startTime: matching ? matching.startTime : sTime,
        endTime: matching ? matching.endTime : eTime,
        block: matching || null,
        title: matching ? matching.title : "", // KEEP EMPTY IF NOT WRITTEN BY USER!
        // A saved block with no stored category is painted as its HOUR default , 
        // the same table `/day-schedule` paints it with. Without this fold the
        // planner fell through to the "Open Slot" clock badge, so every block
        // the user typed without picking a category showed a clock instead of
        // its category icon. Empty (unwritten) hours still pass "".
        category: matching ? effectiveCategoryKey(matching.category, h) : "",
        isCustom: !!matching,
        status: matching?.status || "pending",
      };
    });
  }, [dayBlocks]);

  const isSelectedToday = selectedDate === todayStr;
  const isSelectedPastDay = selectedDate < todayStr;

  // M12 ("Now / Up next in ...") was removed from this header on owner
  // instruction; its module and tests went with it. See the comment where the
  // line used to render.

  // Category summary counts - strictly from user scheduled blocks!
  // `isCustom` (a saved block) is the test, and it is named because the
  // allocation bar below is the SAME fact about the SAME day: two derivations
  // of "how much of this day is planned" is how a bar and its own caption
  // start disagreeing. A typed-but-unsaved title deliberately does NOT count
  // here, unlike the Day Schedule screen.
  const isPlannedHour = useCallback((h: (typeof full24Hours)[number]) => !!h.isCustom, []);

  const categoryStats = useMemo(() => {
    let focusH = 0;
    let vitalityH = 0;
    let syncH = 0;
    let renewalH = 0;
    let restH = 0;

    full24Hours.forEach((h) => {
      if (!isPlannedHour(h)) return; // Do NOT count unwritten hours!
      const c = (h.category || "").toLowerCase();
      if (c.includes("sleep") || c.includes("rest")) restH++;
      else if (c.includes("vitality") || c.includes("habit")) vitalityH++;
      else if (c.includes("sync") || c.includes("meeting")) syncH++;
      else if (c.includes("renewal") || c.includes("buffer")) renewalH++;
      else focusH++;
    });

    const plannedTotal = focusH + vitalityH + syncH + renewalH + restH;

    return { focusH, vitalityH, syncH, renewalH, restH, plannedTotal };
  }, [full24Hours, isPlannedHour]);

  // Group adjacent hours into the cards the rail draws.
  //
  // Two hours join only when they are the same written entry in the same
  // category family (`groupPlannerHours`). Grouping on category alone merged
  // unrelated tasks into one card, and a day planned in one category collapsed
  // into a single 00:00 → 24:00 card.
  const hourGroups = useMemo(
    () => groupPlannerHours(full24Hours),
    [full24Hours]
  );

  const handleOpenHour = useCallback((hour: number, block?: ScheduleBlock | null, endHour?: number) => {
    setEditingHour(hour);
    setEditingEndHour(endHour !== undefined ? endHour : (hour + 1) % 24 === 0 ? 24 : hour + 1);
    setEditingBlock(block || null);
    setIsEditModalOpen(true);
  }, []);

  // BUG-26: a reminder tap asks for an hour while ANY screen is on top. Wait
  // until this screen is actually visible and the requested day is loaded,
  // then open the SAME window the three-dot menu uses, pre-filled with the
  // block already on that hour (if any). Consuming the request is what keeps
  // it from reopening on the next navigation.
  const pendingHourEdit = useSyncExternalStore(
    subscribeHourEdit,
    getHourEditRequest,
    () => null
  );
  const plannerActive = useIsRouteActive("/planner");
  useEffect(() => {
    if (!pendingHourEdit || !plannerActive) return;
    if (pendingHourEdit.date !== selectedDate) {
      setQueryParam("date", pendingHourEdit.date);
      return;
    }
    if (loadedDate !== selectedDate) return;
    // Deferred one microtask: opening the window sets state in four places,
    // and doing that inside the effect would cascade a synchronous render.
    queueMicrotask(() => {
      handleOpenHour(pendingHourEdit.hour, findOccupantAtHour(dayBlocks, pendingHourEdit.hour));
      clearHourEditRequest();
    });
  }, [pendingHourEdit, plannerActive, selectedDate, loadedDate, dayBlocks, handleOpenHour]);

  // Read the two boxes the hand-off travels between, before the state update that
  // takes the card off its hour. Nothing here writes data: if either box is
  // missing, the move still happens and simply does not animate.
  const startCornerFlight = useCallback(
    (block: ScheduleBlock, fromHour: number) => {
      if (typeof window === "undefined") return;
      // Reduced motion: a travelling element that does not travel is a second
      // copy of the block sitting on an hour for half a second, so skip it.
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const originEl = document.querySelector(`[data-hour="${fromHour}"]`);
      const cornerEl = document.querySelector("[data-floating-container]");
      if (!originEl || !cornerEl) return;
      const origin = originEl.getBoundingClientRect();
      const iconEl = cornerEl.querySelector("[data-floating-icon]");
      const corner = (iconEl ?? cornerEl).getBoundingClientRect();
      // shortcut: with no held icon yet the corner has no box of its own, so the
      // target is a nominal 132x40 icon hung off its bottom-right anchor -- the
      // container grows upwards from a fixed bottom edge. Upgrade if the icon's
      // size changes.
      const to = iconEl
        ? { x: corner.left + corner.width / 2, y: corner.top + corner.height / 2 }
        : { x: corner.right - 66, y: corner.bottom - 20 };
      setCornerFlight({
        block,
        flight: {
          from: { x: origin.left, y: origin.top, width: origin.width, height: origin.height },
          to,
        },
      });
      if (flightTimerRef.current) clearTimeout(flightTimerRef.current);
      // Cleared by a timer rather than by `animationend`: under reduced motion the
      // animation does not run, so that event would never arrive and the flying
      // copy would stay on screen.
      flightTimerRef.current = setTimeout(() => setCornerFlight(null), 460);
    },
    [setCornerFlight]
  );

  const handleMoveBlock = useCallback(async (block: ScheduleBlock, toHour: number) => {
    if (!block?.id) return;
    const fromHour = hourOf(block.startTime);
    if (fromHour === toHour) return;
    const floatingIds = new Set(floatingBlocks.map((f) => f.id));
    // Only a block actually on the timeline can be displaced -- never one that is
    // already floating, or the same id would be pushed into the floating list twice.
    // Any hour the target spans counts as occupied, not just its first hour
    // (`C2`): a multi-hour plan is one plan, and dropping into its middle used
    // to look free and silently overlap it.
    const occupant =
      findOccupantAtHour(dayBlocks, toHour, new Set([block.id, ...floatingIds])) ?? null;
    const delta = toHour - fromHour;
    const shift = (t: string) => hourLabel(hourOf(t) + delta);
    const mover: ScheduleBlock = {
      ...block,
      startTime: shift(block.startTime),
      endTime: shift(block.endTime),
    };
    await db.scheduleBlocks.update(block.id, {
      startTime: mover.startTime,
      endTime: mover.endTime,
    });
    let heldOccupant = false;
    if (occupant) {
      // The displaced block is taken OFF the timeline and held, keeping its own
      // start and end time -- its length is not rewritten to the slot it was pushed
      // out of, so nothing about it is silently altered. Held first: if that write
      // fails the block must stay where it is, because a displaced block that is
      // held nowhere is a lost block.
      try {
        await holdFloatingBlock(occupant);
        await db.scheduleBlocks.delete(occupant.id);
        heldOccupant = true;
      } catch (e) {
        logWarn("planner", "could not hold the displaced block", e);
      }
      // Read the boxes now, while the card is still on its hour, so the block can
      // be seen leaving it.
      if (heldOccupant) startCornerFlight(occupant, hourOf(occupant.startTime));
    }
    setBlocks((prev) => {
      const without = heldOccupant && occupant ? prev.filter((b) => b.id !== occupant.id) : prev;
      return without.map((b) => (b.id === block.id ? mover : b));
    });
    if (heldOccupant && occupant) {
      setFloatingBlocks((prev) => (prev.some((f) => f.id === occupant.id) ? prev : [...prev, occupant]));
    }
    // Where the user's block landed, in the same highlight a save gets.
    setRecentlySavedHour(toHour);
    setTimeout(() => setRecentlySavedHour((curr) => (curr === toHour ? null : curr)), 2800);
    syncCurrentScheduleToNative(selectedDate);
  }, [dayBlocks, floatingBlocks, selectedDate, setBlocks, setFloatingBlocks, startCornerFlight, setRecentlySavedHour]);

  const handleDropFloating = useCallback(async (block: ScheduleBlock, toHour: number) => {
    if (!block?.id) return;
    const floatingIds = new Set(floatingBlocks.map((f) => f.id));
    // Same occupancy rule as a rail drag: an hour inside a multi-hour plan is
    // occupied, so the drop displaces instead of overlapping.
    const occupant =
      findOccupantAtHour(dayBlocks, toHour, new Set([block.id, ...floatingIds])) ?? null;
    const placed: ScheduleBlock = {
      ...block,
      startTime: hourLabel(toHour),
      endTime: hourLabel(toHour + durationOf(block.startTime, block.endTime)),
    };
    // Back onto the timeline before it stops being held: the worst case is then a
    // block that is on the day and still has a held copy (which the read path
    // de-duplicates), never a block that is held nowhere.
    await db.scheduleBlocks.put(placed);
    await releaseFloatingBlock(block.id);
    let heldOccupant = false;
    if (occupant) {
      // Dropping onto an occupied hour pushes that block off the timeline too, and
      // it takes a turn as a floating icon -- the same chain as a rail drag.
      try {
        await holdFloatingBlock(occupant);
        await db.scheduleBlocks.delete(occupant.id);
        heldOccupant = true;
      } catch (e) {
        logWarn("planner", "could not hold the displaced block", e);
      }
      if (heldOccupant) startCornerFlight(occupant, hourOf(occupant.startTime));
    }
    setBlocks((prev) => {
      const without = heldOccupant && occupant ? prev.filter((b) => b.id !== occupant.id) : prev;
      return [...without.filter((b) => b.id !== block.id), placed];
    });
    setFloatingBlocks((prev) => {
      const next = prev.filter((f) => f.id !== block.id);
      if (heldOccupant && occupant && !next.some((f) => f.id === occupant.id)) next.push(occupant);
      return next;
    });
    setRecentlySavedHour(toHour);
    setTimeout(() => setRecentlySavedHour((curr) => (curr === toHour ? null : curr)), 2800);
    syncCurrentScheduleToNative(selectedDate);
  }, [dayBlocks, floatingBlocks, selectedDate, setBlocks, setFloatingBlocks, startCornerFlight, setRecentlySavedHour]);

  const handleDeleteFloating = useCallback(
    async (block: ScheduleBlock) => {
      // A displaced block is already off the day; dropping it on the cross is what
      // makes it gone. The held copy goes first -- if that write fails the icon
      // stays on screen, because the held copy is the only copy left.
      try {
        await releaseFloatingBlock(block.id);
      } catch (e) {
        logWarn("planner", "could not drop the deleted block", e);
        return;
      }
      setFloatingBlocks((prev) => prev.filter((f) => f.id !== block.id));
      setRemovedToast(block);
      if (removedTimerRef.current) clearTimeout(removedTimerRef.current);
      removedTimerRef.current = setTimeout(() => setRemovedToast(null), 5000);
    },
    [setFloatingBlocks, setRemovedToast]
  );

  // Undo puts it back exactly as it was: still off the timeline, still holding its
  // own start and end time. A delete that gets taken back must not have altered
  // anything on the way out.
  const handleUndoDelete = useCallback(async () => {
    const block = removedToast;
    if (!block) return;
    if (removedTimerRef.current) clearTimeout(removedTimerRef.current);
    removedTimerRef.current = null;
    setRemovedToast(null);
    try {
      await holdFloatingBlock(block);
      setFloatingBlocks((prev) =>
        prev.some((f) => f.id === block.id) ? prev : [...prev, block]
      );
    } catch (e) {
      logWarn("planner", "could not restore the deleted block", e);
    }
  }, [removedToast, setRemovedToast, setFloatingBlocks]);

  // The Undo window is a timer, so it is cleared when the screen goes away.
  useEffect(() => {
    return () => {
      if (removedTimerRef.current) clearTimeout(removedTimerRef.current);
    };
  }, []);
  const handleSaveBlock = async (data: {
    id?: string;
    title: string;
    /**
     * `BUG-14`. This was `string`, which made it **the widest hole in the
     * schedule's category field** -- every other write path was narrower, so
     * closing `db.ts`'s escape hatch without touching this would have left a
     * parameter that still accepted anything and passed it straight through.
     * It is constrained in practice by `edit-hour-modal`'s `CATEGORIES` ids;
     * now the type says so instead of the comment merely implying it.
     */
    category: StoredScheduleCategory;
    startTime: string;
    endTime: string;
    date: string;
    status?: "planned" | "completed" | "skipped";
    habitId?: string;
  }) => {
    const blockStatus = data.status === "completed" ? "completed" : data.status === "skipped" ? "missed" : "pending";
    let displayStart = data.startTime;
    let displayEnd = data.endTime;
    // `C2`: the same plan written across adjacent hours is ONE plan. Absorbing
    // here keeps every reader of the day seeing contiguous rows grouped as one
    // card, and the drag machinery gets a single source of truth for a plan
    // instead of two same-titled rows it must treat separately.
    const savedId = data.id ?? crypto.randomUUID();
    if (data.id) {
      await db.scheduleBlocks.update(data.id, {
        title: data.title,
        category: data.category,
        startTime: data.startTime,
        endTime: data.endTime,
        status: blockStatus,
        tag: data.habitId,
      });
    } else {
      await db.scheduleBlocks.add({
        id: savedId,
        userId: user?.id || "default",
        title: data.title,
        category: data.category,
        startTime: data.startTime,
        endTime: data.endTime,
        date: data.date,
        status: blockStatus,
        tag: data.habitId,
        isCommitted: true,
        createdAt: new Date().toISOString(),
      });
    }
    let savedStartHour = parseInt(data.startTime.split(":")[0], 10) || 0;
    try {
      const dayRows = await db.scheduleBlocks.where("date").equals(data.date).toArray();
      const savedEndHour = parseInt(data.endTime.split(":")[0], 10) || 0;
      const mergeResult = findMerge({
        title: data.title,
        category: data.category,
        startHour: savedStartHour,
        endHour: data.endTime === "24:00" ? 24 : savedEndHour,
        candidates: dayRows.filter((r) => r.id !== savedId),
      });
      if (mergeResult) {
        // The survivor is the row just saved, so the user's latest edit always
        // wins title, category, status and habit link; only its range widens
        // to cover what it absorbed. Nothing else is rewritten.
        await db.scheduleBlocks.update(savedId, {
          startTime: startHourLabel(mergeResult.startHour),
          endTime: endHourLabel(mergeResult.endHour),
        });
        savedStartHour = mergeResult.startHour;
        displayStart = startHourLabel(mergeResult.startHour);
        displayEnd = endHourLabel(mergeResult.endHour);
        for (const absorbedId of mergeResult.absorbedIds) {
          // Release a lingering held copy first: a floating icon whose row is
          // gone must never resurrect on the next read.
          try {
            await releaseFloatingBlock(absorbedId);
          } catch (e) {
            logWarn("planner", "could not release a held copy of an absorbed block", e);
          }
          await db.scheduleBlocks.delete(absorbedId);
        }
      }
    } catch (e) {
      // A failed merge must not lose the save itself: the plan already exists,
      // it just stays un-merged this round.
      logWarn("planner", "could not merge adjacent same-title blocks", e);
    }
    const startH = savedStartHour;
    const catLower = (data.category || "").toLowerCase();
    const isSleep = catLower.includes("sleep") || catLower.includes("rest");

    setRecentlySavedHour(startH);
    setSaveToast({
      title: data.title || (isSleep ? "Rest & Sleep" : "Scheduled Block"),
      time: `${displayStart} → ${displayEnd}`,
    });

    setTimeout(() => {
      setRecentlySavedHour((curr) => (curr === startH ? null : curr));
    }, 2800);

    setTimeout(() => {
      setSaveToast(null);
    }, 3200);

    await loadBlocks(selectedDate);
    syncCurrentScheduleToNative();
    // An hour can be added, retitled, or re-statused here -- all three can change
    // whether the day is fully written and reviewed, i.e. whether it is a "day
    // done" (ADR 0005).
    await fetchUser();
  };

  const handleDeleteBlock = async (id: string) => {
    await db.scheduleBlocks.delete(id);
    await loadBlocks(selectedDate);
    syncCurrentScheduleToNative();
    // Removing an hour can break a complied day: recompute the app-wide counter.
    await fetchUser();
  };

  const renderHourSlot = (slot: (typeof full24Hours)[0]) => {
    const isPastHour =
      selectedDate < todayStr ||
      (selectedDate === todayStr && slot.hour < currentHour);
    const isCurrent = isSelectedToday && currentHour === slot.hour;
    const isFutureHour =
      selectedDate > todayStr ||
      (selectedDate === todayStr && slot.hour > currentHour);
    const canReview = slot.block
      ? isBlockEntirelyPast({
          selectedDate,
          todayDate: todayStr,
          startTime: slot.block.startTime,
          endTime: slot.block.endTime,
          nowMinutes: now.getHours() * 60 + now.getMinutes(),
        })
      : !isFutureHour;
    const isRecentlySaved = recentlySavedHour === slot.hour;
    // Proportional height from the block's REAL minute span on the owner-chosen
    // log curve (45px floor at 5min, 60px at 1h, 90px cap at 24h). Midnight
    // wraps count as two segments, never a negative duration. Empty hours
    // keep the content-sized card.
    const heightPx = slot.block
      ? calculateBlockHeight(
          blockDurationMinutes(
            slot.block.startTime,
            slot.block.endTime,
            slot.hour * 60,
            (slot.hour + 1) * 60
          )
        )
      : undefined;

    return (
      <TimelineHourSlot
        key={`slot-${slot.hour}`}
        slot={slot}
        isPastHour={isPastHour}
        isCurrent={isCurrent}
        canReview={canReview}
        isRecentlySaved={isRecentlySaved}
        selectedDate={selectedDate}
        todayStr={todayStr}
        onOpenHour={handleOpenHour}
        onToggleStatus={handleToggleBlockStatus}
        onShowHint={showHint}
        onMoveBlock={handleMoveBlock}
        onOpenFocus={handleOpenFocus}
        heightPx={heightPx}
      />
    );
  };

  // Open the quick scheduling window (day-schedule page) when user clicks empty slate
  const handleOpenQuickSchedule = useCallback(() => {
    if (!selectedDate || !user?.createdAt) return;
    const dayNum = getJourneyDayNumberForDate(selectedDate, user.createdAt);
    const dateStr = getDateForJourneyDay(dayNum, user.createdAt);
    router.push(`/day-schedule?date=${dateStr}&day=${dayNum}`);
  }, [selectedDate, user, router]);

  const currentBlockTitle =
    selectedDate === todayStr
      ? dayBlocks.find((b) => {
          const start = parseInt(b.startTime.split(":")[0], 10);
          let end = parseInt(b.endTime.split(":")[0], 10);
          if (Number.isNaN(end)) end = start + 1;
          if (end <= start) end = start + 1;
          return !Number.isNaN(start) && currentHour >= start && currentHour < end;
        })?.title
      : undefined;

  const scrollToCurrent = useCallback(() => {
    if (typeof window === "undefined") return;
    const el = document.querySelector(`[data-hour="${currentHour}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [currentHour]);

  // Render floating displaced blocks as draggable icons.
  const floatingElements = floatingBlocks.map((b) => (
    <FloatingBlock key={b.id} block={b} onDrop={handleDropFloating} onDelete={handleDeleteFloating} />
  ));

  return (
    <>
    <div 
      className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-4"
      onPointerDown={(e) => {
        // Only start day-swipe if pointer is NOT on an hour slot
        const target = e.target as Element | null;
        if (target?.closest?.("[data-hour]")) return;
        if (target?.closest?.("button, a, input, select, textarea")) return;
        
        daySwipeRef.current = { 
          startX: e.clientX, 
          startY: e.clientY, 
          moved: false, 
          isHorizontal: false 
        };
      }}
      onPointerMove={(e) => {
        const ds = daySwipeRef.current;
        if (!ds) return;
        
        const dx = e.clientX - ds.startX;
        const dy = e.clientY - ds.startY;
        const dist = Math.hypot(dx, dy);
        
        // Axis detection at 8px threshold
        if (!ds.moved && dist < 8) return;
        
        if (!ds.moved) {
          ds.isHorizontal = Math.abs(dx) > Math.abs(dy);
          ds.moved = true;
        }
        
        // Only horizontal swipes trigger day navigation
        if (!ds.isHorizontal) {
          daySwipeRef.current = null;
          return;
        }
      }}
      onPointerUp={(e) => {
        const ds = daySwipeRef.current;
        if (!ds || !ds.isHorizontal) {
          daySwipeRef.current = null;
          return;
        }
        
        const dx = e.clientX - ds.startX;
        
        if (Math.abs(dx) > DAY_SWIPE_THRESHOLD) {
          // Swipe left: go to tomorrow (next day)
          // Swipe right: go to yesterday (previous day)
          const nextDate = dx < 0 
            ? shiftDate(selectedDate, 1)  // tomorrow
            : shiftDate(selectedDate, -1); // yesterday
          handleSelectDate(nextDate);
        }
        
        daySwipeRef.current = null;
      }}
      onPointerCancel={() => {
        daySwipeRef.current = null;
      }}
    >

      {/* M9 - Completion fraction ("3/5 Habits Done · 60%"). Sits above the
          date strip so the day's standing is read first; animated and built
          from swappable slots so further readouts can be added later. Scrolls
          with the page rather than pinning (see C4). */}
      <CompletionFractionHeader
        selectedDate={selectedDate}
        todayStr={todayStr}
        habits={habits}
        todayLogs={todayLogs}
        historyLogs={historyLogs}
        loading={habitsLoading || !user?.id}
        currentBlockTitle={currentBlockTitle}
        onNowClick={scrollToCurrent}
      />

      {/* The M12 "Now / Up next in 35 min · <title> (1h)" line was removed here
          on owner instruction, along with its module `lib/utils/up-next.ts` and
          its 26 tests -- the planner was its only consumer, so all three would
          otherwise have become unreachable code that still reads as coverage.

          Do NOT reinstate it by restoring these lines: the counting logic was
          written to answer three questions the rest of the header does not
          (a running block reads "Now" rather than "in -15 min"; a block starting
          in 20 seconds rounds UP to "1 min" rather than claiming "0 min"; and a
          midnight-crossing block is 3h, not minus 21h). Reinstating the line means
          reinstating that module, not writing a countdown inline here. */}

      {/* Infinite Horizontal Date Selector Strip with Sticky Today & HabitDriven Colored Rings.
          A NEW date is a plain selection: it opens that day's schedule. Tapping
          the date that is ALREADY open opens the Distribution pop-up for it --
          that is the rail bar this replaces, and it stays about the day you
          are actually looking at. (See M22: "clicks on the date that is
          opened".) The strip owns the already-open test so the rule cannot be
          forgotten at this call site. */}
      <InfiniteDateStrip
        selectedDate={selectedDate}
        onSelectDate={handleSelectDate}
        onDateSelected={() => setIsDistributionModalOpen(true)}
        todayStr={todayStr}
        habits={habits}
        todayLogs={todayLogs}
        historyLogs={historyLogs}
        loading={habitsLoading || !user?.id}
      />

      {/* The "Daily Schedule Rail" bar card was removed on owner instruction:
          the day's shape is reached by tapping the OPENED date in the date
          strip, which opens the Distribution pop-up for that day instead of
          the bar duplicating it here. Tapping a different date selects it and
          shows its schedule  -  it does not open a breakdown. */}

      {/* D5  -  Focus Guard nudge (opt-in, planner-only). Shows only for an active
          Deep Focus block happening now that hasn't been started or dismissed. */}
      {focusGuardPref !== "off" && focusGuardTarget && (
        focusGuardPref === "unset" ? (
          <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 space-y-3">
            <div>
              <p className="text-sm font-semibold text-on-surface">Turn on Focus Guard?</p>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Get a gentle nudge to start Deep Focus blocks when you&apos;re in one.
              </p>
            </div>
            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={declineFocusGuard}
                className="px-4 py-2 rounded-full bg-surface-container-high text-on-surface text-xs font-bold cursor-pointer active:scale-95 transition-transform"
              >
                No thanks
              </button>
              <button
                type="button"
                onClick={enableFocusGuard}
                className="px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-bold shadow-lg shadow-primary/30 cursor-pointer active:scale-95 transition-transform"
              >
                Turn on
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-on-surface truncate">
                Deep Focus now: {focusGuardTarget.title || "Focus session"}
              </p>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Ready to start a focus session?
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={dismissFocusGuard}
                className="px-3 py-2 rounded-full bg-surface-container-high text-on-surface text-xs font-bold cursor-pointer active:scale-95 transition-transform"
              >
                Not now
              </button>
              <button
                type="button"
                onClick={startFocusGuard}
                className="px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-bold shadow-lg shadow-primary/30 cursor-pointer active:scale-95 transition-transform"
              >
                Start focus
              </button>
            </div>
          </div>
        )
      )}

      {/* M3 - Zero-block state for the selected day.
          Only shown when there are NO blocks - hides the 24-hour timeline.
          Click opens the quick scheduling window (same behavior as journey page).
          P0-T11: shown immediately with isLoading set while the read is in
          flight, so the screen has real content on the first paint instead of
          waiting out the database round-trip. The card switches to the waiting
          heading and cannot claim the day is a clean slate until the read
          resolves. */}
      {shouldShowPlannerEmptyState(dayBlocks) ? (
        <PlannerEmptyState
          isPastDay={isSelectedPastDay}
          isLoading={blocksLoading}
          onClick={blocksLoading ? undefined : handleOpenQuickSchedule}
        />
      ) : (
        /* 24-Hour Chrono Stream Timeline
           Only shown when there ARE blocks */
        <div className="relative flex flex-col space-y-1 pl-2 sm:pl-3">
          {hourGroups.map((group) => {
          const isRecentlySaved =
            recentlySavedHour !== null &&
            (group.hours.includes(recentlySavedHour) || group.startHour === recentlySavedHour);

          // Sleep is not special any more: the folding/collapse mechanism was
          // scrapped on owner instruction, so a run of sleep hours renders and
          // merges exactly like every other category.
          //
          // 1. Multi-hour same-entry group: one proportionally-sized animated card
          if (group.isCustom && group.hours.length > 1) {
            const canReview = group.slots.every((slot) =>
              !slot.block || isBlockEntirelyPast({
                selectedDate,
                todayDate: todayStr,
                startTime: slot.block.startTime,
                endTime: slot.block.endTime,
                nowMinutes: now.getHours() * 60 + now.getMinutes(),
              })
            );
            return (
              <AnimatedBlockGroup
                key={group.id}
                group={group}
                isRecentlySaved={isRecentlySaved}
                onOpenHour={handleOpenHour}
                onToggleStatus={handleToggleBlockStatus}
                selectedDate={selectedDate}
                todayStr={todayStr}
                currentHour={currentHour}
                canReview={canReview}
                onOpenFocus={handleOpenFocus}
              />
            );
          }

          // 2. Single Hour Slot
          return renderHourSlot(group.slots[0]);
        })}
        </div>
      )}

      {/* Evening reflection  -  optional write-up at the bottom of the day.
          Hidden before 12:00 local time and for future days (the owner asked for it
          to appear only from midday onward, and never on a day that hasn't happened). */}
      {selectedDate <= todayStr && now.getHours() >= 12 && (
        <div className="mt-2 space-y-3">
          <textarea
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            onBlur={() => {
              void handleSaveReflection();
            }}
            placeholder="How would you make tomorrow better?"
            rows={3}
            className="w-full resize-none rounded-2xl border border-outline/30 bg-surface-container-low p-3 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
      )}

      {/* Edit Hour Modal Sheet */}
      <EditHourModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSave={handleSaveBlock}
        onDelete={handleDeleteBlock}
        initialHour={editingHour}
        initialEndHour={editingEndHour}
        initialDate={selectedDate}
        existingBlock={editingBlock}
      />

      {/* Distribution Detail Pop-up */}
      <DistributionModal
        isOpen={isDistributionModalOpen}
        onClose={() => setIsDistributionModalOpen(false)}
        dateStr={selectedDate}
        categoryStats={categoryStats}
        blocks={dayBlocks}
      />

      {/* D1/ADR 0009  -  the focus session opened from a Deep Focus block's
          category icon. Free (unlinked) when the block has no resolvable
          habit; the connect sheet attaches one without restarting a run. */}
      {focusBlock && (
        <HabitSessionModal
          key={focusBlock.id}
          userId={user?.id ?? ""}
          sessionDate={selectedDate}
          habit={focusLinkedHabit}
          block={{ id: focusBlock.id, title: focusBlock.title || "Focus session" }}
          currentValue={focusValue}
          isFutureSelectedDate={selectedDate > todayStr}
          onSetValue={(value) => {
            if (!user || !focusLinkedHabit) return;
            void setHabitLogValue(user.id, focusLinkedHabit.id, selectedDate, clampCountedValue(value));
          }}
          showToast={showHint}
          onClose={handleFocusClose}
          onOpenConnect={() => setFocusConnectOpen(true)}
        />
      )}

      {/* D1/ADR 0009  -  the habit picker behind the connect control. */}
      <HabitSessionConnectSheet
        open={focusConnectOpen && focusBlock !== null}
        habits={habits}
        todayValues={connectValues}
        linkedHabitId={focusBlock?.habitId ?? null}
        onPick={handleConnectHabit}
        onClose={() => setFocusConnectOpen(false)}
      />

      {/* D1/ADR 0009  -  the once-only "mark done?" prompt after a session. */}
      {markDonePrompt && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-4 bg-surface-container-lowest/85 animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-surface-container rounded-[24px] border border-outline/15 shadow-2xl p-5 space-y-4 animate-in slide-in-from-bottom-6 duration-300">
            <div>
              <h3 className="text-base font-bold tracking-tight text-on-surface">
                Focus session closed
              </h3>
              <p className="text-xs text-on-surface-variant mt-1">
                Mark{" "}
                <span className="font-bold text-on-surface">
                  {markDonePrompt.title || "this block"}
                </span>{" "}
                ({markDonePrompt.startTime}–{markDonePrompt.endTime}) as done?
              </p>
            </div>
            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={() => setMarkDonePrompt(null)}
                className="px-4 py-2.5 rounded-full bg-surface-container-high text-on-surface text-xs font-bold cursor-pointer active:scale-95 transition-transform"
              >
                Not now
              </button>
              <button
                type="button"
                onClick={handleMarkFocusDone}
                className="px-5 py-2.5 rounded-full bg-primary text-on-primary text-xs font-bold shadow-lg shadow-primary/30 cursor-pointer active:scale-95 transition-transform"
              >
                Mark done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scheduled Confirmation Toast Feedback */}
      {saveToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-all duration-300 animate-in fade-in slide-in-from-top-4">
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-surface-container-low/95 border border-primary/50 text-on-surface shadow-[0_8px_32px_rgba(0,0,0,0.6)]">
            <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-primary shrink-0 animate-pulse">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div className="text-xs font-mono">
              <span className="font-bold text-primary">Scheduled: </span>
              <span className="text-on-surface font-semibold">{saveToast.title}</span>
              <span className="text-on-surface-variant/80 ml-1.5 text-[11px]">({saveToast.time})</span>
            </div>
          </div>
        </div>
      )}

      {/* Past Hour Tap & Hold Hint Toast */}
      {hintToast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-all duration-300 animate-in fade-in slide-in-from-bottom-2">
          <div className="px-4 py-2 rounded-full bg-surface-container-highest/95 border border-outline/25 text-on-surface text-xs font-mono font-medium shadow-xl flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-primary" />
            <span>{hintToast}</span>
          </div>
        </div>
      )}

      {/* Dropped-on-the-cross confirmation. The only toast that takes pointer
          events, because it is the only one with something to press. It sits
          above the cross so a drag started while it is up cannot cover it. */}
      {removedToast && (
        <div className="fixed bottom-44 left-1/2 -translate-x-1/2 z-[60] transition-all duration-300 animate-in fade-in slide-in-from-bottom-2">
          <div className="flex items-center gap-3 rounded-2xl border border-error/40 bg-surface-container-low/95 px-4 py-2 shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
            <span className="text-xs font-mono">
              <span className="font-semibold text-on-surface">{removedToast.title}</span>
              <span className="ml-1.5 text-[11px] text-on-surface-variant/80">removed</span>
            </span>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="rounded-full bg-error/15 px-3 py-1 text-[11px] font-mono font-bold text-error transition-colors hover:bg-error/25"
            >
              Undo
            </button>
          </div>
        </div>
      )}

      {/* The hand-off: the block that lost its hour, crossing to the corner. */}
      {cornerFlight && (
        <FlyingToCorner block={cornerFlight.block} flight={cornerFlight.flight} />
      )}

      {/* Always rendered, even with nothing held: it is the box the hand-off flies
          to, so it has to exist before the first held block does. */}
      <div
        data-floating-container
        className="fixed bottom-28 right-4 z-50 flex flex-col items-end gap-2"
      >
        {floatingElements}
      </div>
    </div>
    </>
  );
}
