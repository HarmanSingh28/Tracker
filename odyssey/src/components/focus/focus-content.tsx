"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link2, ChevronRight, Timer as TimerIcon } from "lucide-react";
import { useHabitStore } from "@/lib/stores/habit-store";
import type { FocusLog } from "@/lib/db";
import { useUserStore } from "@/lib/stores/user-store";
import { addFocusLog, FOCUS_LOGGED_EVENT, focusHoursByDate, getFocusLogs, dateBeforeMidnight, localMidnightAfter } from "@/lib/utils/focus-time";
import { readNumber, writeNumber, readString, writeString } from "@/lib/utils/logger";
import { getLocalTodayStr } from "@/lib/utils/habit-colors";
import { clampCountedValue } from "@/lib/utils/habit-units";
import {
  DEFAULT_DAILY_TARGET_MIN,
  DEFAULT_FOCUS_CONFIG,
  focusMinutesFromElapsed,
  formatCountdown,
  formatGoalOption,
  isValidFocusConfig,
  nextPhaseAfterComplete,
  plannedPhaseMs,
  type FocusConfig,
  type FocusMode,
  type FocusPhase,
} from "@/lib/utils/focus-timer";
import {
  hasNativeFocusSession,
  hasNativeManualBreak,
  hasNativeScheduledSession,
  markNativeBankedThrough,
  pauseNativeFocusSession,
  readNativeFocusSession,
  resumeNativeManualBreak,
  startNativeFocusSession,
  startNativeManualBreak,
  startNativeSessionScheduled,
  startNativeStopwatchSession,
  stopNativeFocusSession,
  syncReclaimEnforcement,
  type NativeFocusMode,
  type NativeFocusSession,
} from "@/lib/utils/android-bridge";
import { useFocusCountdown } from "./focus-countdown";
import { FocusRing } from "./focus-ring";
import { FocusSetupSheet } from "./focus-setup-sheet";
import { DailyTargetModal } from "./daily-target-modal";
import { FocusCompleteModal } from "./focus-complete-modal";
import { FocusProgress } from "./focus-progress";
import { FocusBlockingSetup } from "./focus-blocking-setup";
import { FocusSchedulesSection } from "./focus-schedules";
import { HabitSessionConnectSheet } from "@/components/habits/habit-session-connect";

const TARGET_KEY = "odyssey_focus_daily_target_minutes";
const GOAL_PROMPTED_KEY = "odyssey_focus_goal_prompted";
const LINK_KEY = "odyssey_focus_linked_habit";
const LAST_CONFIG_KEY = "odyssey_focus_last_config";

/** Where the focus clock was frozen when a manual break began. */
interface ManualBreakInfo {
  segmentIndex: number;
  /** Timer: focus time left in the frozen segment. */
  resumeRemainingMs: number;
  /** Stopwatch: elapsed frozen at break start. */
  stopwatchElapsedMs: number;
}

/** A phase whose real planned length differs from the config table (a resumed segment, or a stopwatch break). */
interface PlannedOverride {
  segmentIndex: number;
  plannedMs: number;
}

/**
 * The planned length the page should count down for a native session it
 * just adopted, when that differs from the config table: a manual-break
 * stopwatch (elapsed + break, so one countdown shows the break) or a focus
 * segment resumed after a manual break (only its leftover remains).
 */
function plannedOverrideForNative(n: NativeFocusSession): PlannedOverride | null {
  if (n.manualBreak && n.mode === "stopwatch") {
    return {
      segmentIndex: n.segmentIndex,
      plannedMs: n.stopwatchElapsedMs + n.plannedMs,
    };
  }
  if (n.paused || n.phase !== "focus" || n.mode === "stopwatch") return null;
  const cfg: FocusConfig = {
    mode: n.mode,
    focusMin:
      n.focusMin > 0 ? n.focusMin : Math.max(1, Math.round(n.durationMs / 60_000)),
    breakMin: n.breakMin > 0 ? n.breakMin : DEFAULT_FOCUS_CONFIG.breakMin,
    breakCount:
      n.mode === "timer" ? n.breakCount : DEFAULT_FOCUS_CONFIG.breakCount,
  };
  const expected = plannedPhaseMs(cfg, "focus", n.segmentIndex);
  return n.plannedMs > 0 && n.plannedMs !== expected
    ? { segmentIndex: n.segmentIndex, plannedMs: n.plannedMs }
    : null;
}

function readLastFocusConfig(): FocusConfig | null {
  try {
    const raw = readString(LAST_CONFIG_KEY, "");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FocusConfig>;
    const mode: FocusMode | null =
      parsed.mode === "timer" || parsed.mode === "stopwatch" || parsed.mode === "pomodoro"
        ? parsed.mode
        : null;
    if (!mode) return null;
    const config: FocusConfig = {
      mode,
      focusMin: typeof parsed.focusMin === "number" ? parsed.focusMin : DEFAULT_FOCUS_CONFIG.focusMin,
      breakMin: typeof parsed.breakMin === "number" ? parsed.breakMin : DEFAULT_FOCUS_CONFIG.breakMin,
      breakCount: typeof parsed.breakCount === "number" ? parsed.breakCount : DEFAULT_FOCUS_CONFIG.breakCount,
    };
    return isValidFocusConfig(config) ? config : null;
  } catch {
    return null;
  }
}

function writeLastFocusConfig(config: FocusConfig) {
  writeString(LAST_CONFIG_KEY, JSON.stringify(config));
}

/** Local calendar date (yyyy-MM-dd) for a timestamp, for ledger banking. */
function localDateStr(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** P8F-2: the Focus page, built from the owner's Stitch project HTML. */
export function FocusContent() {
  // A session that was running when the app closed is read ONCE, before the
  // first paint. The phone owns the end time; the page only mirrors it.
  const [sessionAtMount] = useState(() => readNativeFocusSession());
  const restored = sessionAtMount.running;
  const restoredMode: NativeFocusMode = sessionAtMount.mode;
  const restoredFocusMin = Math.max(1, Math.round(sessionAtMount.durationMs / 60_000));
  const [config, setConfig] = useState<FocusConfig>(() => {
    if (restored) {
      return {
        ...DEFAULT_FOCUS_CONFIG,
        mode: restoredMode,
        focusMin: sessionAtMount.focusMin > 0 ? sessionAtMount.focusMin : restoredFocusMin,
        breakMin: sessionAtMount.breakMin > 0 ? sessionAtMount.breakMin : DEFAULT_FOCUS_CONFIG.breakMin,
        breakCount: restoredMode === "timer"
          ? sessionAtMount.breakCount
          : DEFAULT_FOCUS_CONFIG.breakCount,
      };
    }
    return readLastFocusConfig() ?? DEFAULT_FOCUS_CONFIG;
  });
  const [setupOpen, setSetupOpen] = useState(false);
  // First visit with no focus goal opens the dialog immediately. The "prompted"
  // flag makes it first-visit-only: picking "Not selected" is a real answer and
  // must not re-open the dialog on every later visit.
  const [targetOpen, setTargetOpen] = useState(
    () => readString(GOAL_PROMPTED_KEY, "") !== "1" && readNumber(TARGET_KEY, 0) <= 0
  );
  const [targetMin, setTargetMin] = useState(() => readNumber(TARGET_KEY, 0) || DEFAULT_DAILY_TARGET_MIN);
  const [focusLogs, setFocusLogs] = useState<FocusLog[]>([]);
  const todayMinutes = useMemo(
    () => Math.round((focusHoursByDate(focusLogs)[getLocalTodayStr()] ?? 0) * 60),
    [focusLogs]
  );
  // The native schedule owns phase timing: this start instant is the current
  // phase's start (stopwatch: the session start). Falls back to end minus the
  // planned duration for sessions stored by older builds.
  const [startAt, setStartAt] = useState<number | null>(
    () => restored
      ? (sessionAtMount.paused
          ? null
          : (sessionAtMount.startAt > 0 ? sessionAtMount.startAt : sessionAtMount.endAt - sessionAtMount.durationMs))
      : null
  );
  const [bankedMs, setBankedMs] = useState<number>(() =>
    restored && sessionAtMount.manualBreak && sessionAtMount.mode === "stopwatch"
      ? sessionAtMount.stopwatchElapsedMs
      : restored && sessionAtMount.paused
        ? sessionAtMount.pausedElapsedMs
        : 0
  );
  const [running, setRunning] = useState(restored);
  const [phase, setPhase] = useState<FocusPhase>(() =>
    restored && sessionAtMount.phase === "break" ? "break" : "focus"
  );
  const [segmentIndex, setSegmentIndex] = useState(() => (restored ? sessionAtMount.segmentIndex : 0));
  // Manual-break freeze point and any adopted planned-length override.
  // Refs mirror the state because finish() reads them inside callbacks.
  const [breakInfo, setBreakInfoState] = useState<ManualBreakInfo | null>(() =>
    restored && sessionAtMount.manualBreak
      ? {
          segmentIndex: sessionAtMount.segmentIndex,
          resumeRemainingMs: sessionAtMount.resumeRemainingMs,
          stopwatchElapsedMs: sessionAtMount.stopwatchElapsedMs,
        }
      : null
  );
  const breakInfoRef = useRef<ManualBreakInfo | null>(breakInfo);
  const updateBreakInfo = (next: ManualBreakInfo | null) => {
    breakInfoRef.current = next;
    setBreakInfoState(next);
  };
  const [plannedOverride, setPlannedOverrideState] = useState<PlannedOverride | null>(() =>
    restored ? plannedOverrideForNative(sessionAtMount) : null
  );
  const plannedOverrideRef = useRef<PlannedOverride | null>(plannedOverride);
  const updatePlannedOverride = (next: PlannedOverride | null) => {
    plannedOverrideRef.current = next;
    setPlannedOverrideState(next);
  };
  const [breaksTaken, setBreaksTaken] = useState(() =>
    restored ? sessionAtMount.manualBreaksTaken : 0
  );
  const [sessionBankedMin, setSessionBankedMin] = useState(0);
  const sessionBaseTotalRef = useRef<number | null>(null);
  const [complete, setComplete] = useState<{ from: number; to: number; minutes: number } | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [rolloverMessage, setRolloverMessage] = useState<string | null>(null);
  const [linkedHabitId, setLinkedHabitId] = useState(() => readString(LINK_KEY, "") || null);
  // One write per session: a double Stop, or a countdown tick racing the stop,
  // must not append the same session to the ledger twice.
  const finishing = useRef(false);
  // True only while the phone owns a live session. A restored session counts
  // too, so finishing it clears the notification as well.
  const nativeRunning = useRef(restored);
  // Native-schedule banking cursor: focus time ending at/before
  // bankedThroughRef is already in the ledger (segment = last banked focus).
  const bankedThroughRef = useRef(restored ? sessionAtMount.bankedThrough : 0);
  const bankedSegmentRef = useRef(restored ? sessionAtMount.bankedSegment : -1);
  const nativeScheduledRef = useRef(hasNativeScheduledSession());
  const catchupDoneRef = useRef(false);
  const logsLoadedRef = useRef(false);
  const rolloverBusy = useRef(false);

  const userId = useUserStore((state) => state.user?.id ?? "");
  const fetchUser = useUserStore((state) => state.fetchUser);
  const habits = useHabitStore((state) => state.habits);
  const todayLogs = useHabitStore((state) => state.todayLogs);
  const fetchHabits = useHabitStore((state) => state.fetchHabits);
  const setHabitLogValue = useHabitStore((state) => state.setHabitLogValue);

  // Cold-starting straight onto /focus (e.g. from notification tap) must still
  // load userId and habits without waiting for /planner or /habits to warm up.
  // Re-syncing enforcement here also guarantees the phone never blocks from a
  // stale allow-list synced by an older build.
  useEffect(() => {
    syncReclaimEnforcement();
    void fetchUser();
  }, [fetchUser]);

  useEffect(() => {
    if (userId) void fetchHabits(userId, getLocalTodayStr());
  }, [userId, fetchHabits]);

  const refresh = useCallback(async (id: string) => {
    if (!id) return;
    const logs = await getFocusLogs(id);
    setFocusLogs(logs);
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!userId) return;
      const logs = await getFocusLogs(userId);
      if (active) {
        setFocusLogs(logs);
        logsLoadedRef.current = true;
      }
    };
    void load();
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    const onLogged = () => void refresh(userId);
    window.addEventListener(FOCUS_LOGGED_EVENT, onLogged);
    return () => window.removeEventListener(FOCUS_LOGGED_EVENT, onLogged);
  }, [refresh, userId]);

  // Remember that the first-visit prompt has been shown.
  useEffect(() => {
    if (readString(GOAL_PROMPTED_KEY, "") !== "1") writeString(GOAL_PROMPTED_KEY, "1");
  }, []);

  // Reconcile with the phone when this page returns to the foreground: a
  // Stop tapped on the Android notification clears a running session, and a
  // Block Schedule notification tap starts one while this page sits mounted.
  useEffect(() => {
    const syncExternalSession = () => {
      if (document.visibilityState !== "visible") return;
      if (finishing.current) return;
      if (!hasNativeFocusSession()) return;
      const native = readNativeFocusSession();
      if (!running) {
        if (!native.running || nativeRunning.current) return;
        nativeRunning.current = true;
        nativeScheduledRef.current = hasNativeScheduledSession();
        bankedThroughRef.current = native.bankedThrough;
        bankedSegmentRef.current = native.bankedSegment;
        setConfig({
          mode: native.mode,
          focusMin:
            native.focusMin > 0
              ? native.focusMin
              : Math.max(1, Math.round(native.durationMs / 60_000)),
          breakMin: native.breakMin > 0 ? native.breakMin : DEFAULT_FOCUS_CONFIG.breakMin,
          breakCount:
            native.mode === "timer" ? native.breakCount : DEFAULT_FOCUS_CONFIG.breakCount,
        });
        setPhase(native.phase === "break" ? "break" : "focus");
        setSegmentIndex(native.segmentIndex);
        setStartAt(
          native.paused
            ? null
            : native.startAt > 0
              ? native.startAt
              : native.endAt > 0
                ? native.endAt - native.durationMs
                : Date.now()
        );
        setBankedMs(
          native.manualBreak && native.mode === "stopwatch"
            ? native.stopwatchElapsedMs
            : native.paused
              ? native.pausedElapsedMs
              : 0
        );
        updateBreakInfo(
          native.manualBreak
            ? {
                segmentIndex: native.segmentIndex,
                resumeRemainingMs: native.resumeRemainingMs,
                stopwatchElapsedMs: native.stopwatchElapsedMs,
              }
            : null
        );
        updatePlannedOverride(plannedOverrideForNative(native));
        setBreaksTaken(native.manualBreaksTaken);
        setSessionBankedMin(0);
        sessionBaseTotalRef.current = null;
        setComplete(null);
        setRunning(true);
        return;
      }
      if (!nativeRunning.current) return;
      if (!native.running) {
        nativeRunning.current = false;
        setRunning(false);
        updateBreakInfo(null);
        updatePlannedOverride(null);
        setStartAt(null);
        setBankedMs(0);
        setPhase("focus");
        setSegmentIndex(0);
        setSessionBankedMin(0);
        sessionBaseTotalRef.current = null;
      }
    };
    document.addEventListener("visibilitychange", syncExternalSession);
    window.addEventListener("focus", syncExternalSession);
    return () => {
      document.removeEventListener("visibilitychange", syncExternalSession);
      window.removeEventListener("focus", syncExternalSession);
    };
  }, [running]);

  const bankFocusSegment = useCallback(async (minutes: number, dateStr: string, id: string) => {
    if (minutes <= 0 || !id) return;
    await addFocusLog({ userId: id, date: dateStr, minutes });
    const habit = habits.find((h) => h.id === linkedHabitId && h.type === "counted");
    if (habit && linkedHabitId) {
      const existing = typeof todayLogs[linkedHabitId]?.value === "number" ? todayLogs[linkedHabitId].value : 0;
      await setHabitLogValue(id, linkedHabitId, dateStr, clampCountedValue(existing + minutes));
    }
    await refresh(id);
  }, [habits, linkedHabitId, todayLogs, setHabitLogValue, refresh]);

  /**
   * Banks every focus phase completed before [targetStart] (the current
   * native phase's start) that has not been banked yet, walking the same
   * schedule the native timer owns. Returns minutes banked by this call.
   * The cursor persists in refs and natively, so reopening the app never
   * double-banks phases that finished while it was closed.
   */
  const bankCompletedThrough = useCallback(async (targetStart: number): Promise<number> => {
    if (!userId) return 0;
    let cursor = bankedThroughRef.current;
    if (cursor <= 0) {
      bankedThroughRef.current = targetStart;
      markNativeBankedThrough(targetStart, bankedSegmentRef.current);
      return 0;
    }
    if (cursor >= targetStart) return 0;
    let walkPhase: FocusPhase = bankedSegmentRef.current < 0 ? "focus" : "break";
    let walkSeg = bankedSegmentRef.current < 0 ? 0 : bankedSegmentRef.current;
    let bankedNow = 0;
    while (cursor < targetStart) {
      const planned = plannedPhaseMs(config, walkPhase, walkSeg);
      if (planned <= 0) break;
      if (walkPhase === "focus") {
        const minutes = Math.floor(planned / 60_000);
        if (minutes > 0) {
          await bankFocusSegment(minutes, localDateStr(cursor + planned - 1), userId);
          bankedNow += minutes;
        }
        bankedSegmentRef.current = walkSeg;
      }
      const next = nextPhaseAfterComplete(config, walkPhase, walkSeg);
      cursor += planned;
      if (!next) break;
      walkPhase = next.phase;
      walkSeg = next.segmentIndex;
    }
    bankedThroughRef.current = targetStart;
    markNativeBankedThrough(targetStart, bankedSegmentRef.current);
    return bankedNow;
  }, [config, bankFocusSegment, userId]);

  // A restored session may have cycled phases while the app was closed:
  // bank everything completed up to the current phase start, once.
  useEffect(() => {
    if (!restored || catchupDoneRef.current || !userId || !logsLoadedRef.current) return;
    catchupDoneRef.current = true;
    void (async () => {
      if (sessionBaseTotalRef.current === null) {
        sessionBaseTotalRef.current = Math.round(
          (focusHoursByDate(focusLogs)[getLocalTodayStr()] ?? 0) * 60
        );
      }
      const bankedNow = await bankCompletedThrough(sessionAtMount.startAt);
      if (bankedNow > 0) setSessionBankedMin((m) => m + bankedNow);
    })();
  }, [restored, userId, focusLogs, sessionAtMount.startAt, bankCompletedThrough]);

  const finish = useCallback(async (elapsed: number, id: string, forceEnd = false) => {
    if (finishing.current) return;
    finishing.current = true;
    const fullSegmentMs = plannedPhaseMs(config, phase, segmentIndex);
    const activeOverride =
      plannedOverrideRef.current?.segmentIndex === segmentIndex
        ? plannedOverrideRef.current.plannedMs
        : null;
    const currentPhaseMs = activeOverride ?? fullSegmentMs;
    // A manual break froze the focus segment: stopping during it banks the
    // part of the segment already spent before the break. A resumed segment
    // (override) counts its deficit toward the full segment.
    const segmentMinutes = (() => {
      if (phase === "break" && breakInfoRef.current) {
        const info = breakInfoRef.current;
        return config.mode === "stopwatch"
          ? Math.floor(info.stopwatchElapsedMs / 60_000)
          : Math.floor(
              Math.max(
                0,
                plannedPhaseMs(config, "focus", info.segmentIndex) - info.resumeRemainingMs
              ) / 60_000
            );
      }
      if (phase !== "focus") return 0;
      if (config.mode === "stopwatch") return focusMinutesFromElapsed(config, elapsed);
      return Math.floor(
        Math.min(elapsed + (fullSegmentMs - currentPhaseMs), fullSegmentMs) / 60_000
      );
    })();

    // Manual break over (countdown finished, or Resume tapped early).
    // Stopwatch: restart its clock from the preserved elapsed. Timer with
    // no native session: restart the frozen segment's remainder here.
    // Timer with a native session falls through to adoption below, which
    // syncs from the focus phase the native timer already restored.
    if (phase === "break" && breakInfoRef.current && !forceEnd) {
      const info = breakInfoRef.current;
      if (config.mode === "stopwatch") {
        updateBreakInfo(null);
        updatePlannedOverride(null);
        setPhase("focus");
        setSegmentIndex(0);
        setStartAt(Date.now());
        finishing.current = false;
        return;
      }
      if (!nativeRunning.current) {
        updateBreakInfo(null);
        updatePlannedOverride({
          segmentIndex: info.segmentIndex,
          plannedMs: info.resumeRemainingMs,
        });
        setPhase("focus");
        setSegmentIndex(info.segmentIndex);
        setBankedMs(0);
        setStartAt(Date.now());
        finishing.current = false;
        return;
      }
    }

    // Scheduled sessions: the native timer owns phase cycling, so adopt its
    // current phase instead of driving the transition from here. This keeps
    // focus/break advancing (and enforcement matching) while the app is
    // closed; banking catches up through the native phase start.
    if (!forceEnd && nativeScheduledRef.current && nativeRunning.current && config.mode !== "stopwatch") {
      const native = readNativeFocusSession();
      if (native.running && native.mode === config.mode) {
        let current = native;
        if (current.endAt > 0 && current.endAt <= Date.now()) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          current = readNativeFocusSession();
          const unchanged = current.running && current.startAt === native.startAt && current.endAt === native.endAt;
          if (unchanged) {
            // Native schedule truly finished (Timer final segment).
            if (sessionBaseTotalRef.current === null) sessionBaseTotalRef.current = todayMinutes;
            const bankedNow = await bankCompletedThrough(current.startAt);
            let finalMinutes = 0;
            if (current.phase === "focus") {
              finalMinutes = Math.floor(plannedPhaseMs(config, current.phase, current.segmentIndex) / 60_000);
              await bankFocusSegment(finalMinutes, localDateStr(Math.max(current.startAt, current.endAt - 1)), id);
            }
            const total = sessionBankedMin + bankedNow + finalMinutes;
            if (nativeRunning.current) {
              stopNativeFocusSession();
              nativeRunning.current = false;
            }
            setRunning(false);
            updateBreakInfo(null);
            updatePlannedOverride(null);
            setStartAt(null);
            setBankedMs(0);
            const fromBase = sessionBaseTotalRef.current ?? todayMinutes;
            setPhase("focus");
            setSegmentIndex(0);
            setSessionBankedMin(0);
            sessionBaseTotalRef.current = null;
            setComplete({ from: fromBase, to: fromBase + total, minutes: total });
            finishing.current = false;
            return;
          }
          if (!current.running || current.mode !== config.mode) {
            // Native session vanished mid-transition: complete like a stop.
            if (sessionBaseTotalRef.current === null) sessionBaseTotalRef.current = todayMinutes;
            const bankedNow = await bankCompletedThrough(native.startAt);
            const total = sessionBankedMin + bankedNow;
            nativeRunning.current = false;
            setRunning(false);
            updateBreakInfo(null);
            updatePlannedOverride(null);
            setStartAt(null);
            setBankedMs(0);
            const fromBase = sessionBaseTotalRef.current ?? todayMinutes;
            setPhase("focus");
            setSegmentIndex(0);
            setSessionBankedMin(0);
            sessionBaseTotalRef.current = null;
            setComplete({ from: fromBase, to: fromBase + total, minutes: total });
            finishing.current = false;
            return;
          }
        }
        if (sessionBaseTotalRef.current === null) sessionBaseTotalRef.current = todayMinutes;
        const bankedNow = await bankCompletedThrough(current.startAt);
        if (bankedNow > 0) setSessionBankedMin((m) => m + bankedNow);
        setPhase(current.phase);
        setSegmentIndex(current.segmentIndex);
        setBankedMs(0);
        setStartAt(current.startAt);
        // Landing back in focus after a manual break: count down only the
        // frozen remainder the native timer restored, not the full segment.
        if (breakInfoRef.current && current.phase === "focus") {
          updatePlannedOverride({
            segmentIndex: current.segmentIndex,
            plannedMs: current.plannedMs,
          });
          updateBreakInfo(null);
        } else if (
          plannedOverrideRef.current &&
          (current.phase !== "focus" ||
            current.segmentIndex !== plannedOverrideRef.current.segmentIndex)
        ) {
          updatePlannedOverride(null);
        }
        finishing.current = false;
        return;
      }
    }

    if (!forceEnd) {
      const next = nextPhaseAfterComplete(config, phase, segmentIndex);
      if (next !== null) {
        if (segmentMinutes > 0 && id) {
          if (sessionBaseTotalRef.current === null) sessionBaseTotalRef.current = todayMinutes;
          await bankFocusSegment(segmentMinutes, getLocalTodayStr(), id);
        }
        const totalSoFar = sessionBankedMin + segmentMinutes;
        setSessionBankedMin(totalSoFar);
        setPhase(next.phase);
        setSegmentIndex(next.segmentIndex);
        const now = Date.now();
        const nextMs = plannedPhaseMs(config, next.phase, next.segmentIndex);
        setBankedMs(0);
        setStartAt(now);
        if (nativeRunning.current) stopNativeFocusSession();
        if (next.phase === "focus" && hasNativeFocusSession()) {
          nativeRunning.current = startNativeFocusSession(now + nextMs, nextMs, config.mode === "pomodoro" ? "pomodoro" : "timer");
        } else {
          nativeRunning.current = false;
        }
        finishing.current = false;
        return;
      }
    }

    // Clear the phone timer notification before the ledger write; a finished
    // session must never keep looking live in the status bar.
    if (nativeRunning.current) {
      stopNativeFocusSession();
      nativeRunning.current = false;
    }
    setRunning(false);
    updateBreakInfo(null);
    updatePlannedOverride(null);
    setStartAt(null);
    setBankedMs(0);

    if (segmentMinutes > 0 && id) {
      await bankFocusSegment(segmentMinutes, getLocalTodayStr(), id);
    }
    const totalSessionMinutes = sessionBankedMin + segmentMinutes;
    const from = sessionBaseTotalRef.current ?? todayMinutes;
    setPhase("focus");
    setSegmentIndex(0);
    setSessionBankedMin(0);
    sessionBaseTotalRef.current = null;
    setComplete({ from, to: from + totalSessionMinutes, minutes: totalSessionMinutes });
  }, [config, phase, segmentIndex, todayMinutes, sessionBankedMin, bankFocusSegment, bankCompletedThrough]);

  /** Crossing local midnight banks the part of the session already done to
   * the day that just ended, then restarts the same mode for the new day. */
  const handleRollover = useCallback(async () => {
    if (!running || startAt === null || rolloverBusy.current) return;
    const now = Date.now();
    const sessionStart = startAt - bankedMs;
    const midnight = localMidnightAfter(sessionStart);
    if (midnight > now) return;
    rolloverBusy.current = true;
    finishing.current = true;
    if (nativeRunning.current) {
      stopNativeFocusSession();
      nativeRunning.current = false;
    }
    setRolloverMessage("Day changed. Auto stopping session and restarting for the next day.");

    const elapsedBefore = Math.max(0, Math.min(midnight, now) - sessionStart);
    const minutes = focusMinutesFromElapsed(config, elapsedBefore);
    const previousDate = dateBeforeMidnight(midnight);
    await new Promise((resolve) => setTimeout(resolve, 1200));

    if (minutes > 0 && userId) {
      await addFocusLog({ userId, date: previousDate, minutes });
      const habit = habits.find((h) => h.id === linkedHabitId && h.type === "counted");
      if (habit && linkedHabitId) {
        const existing = typeof todayLogs[linkedHabitId]?.value === "number" ? todayLogs[linkedHabitId].value : 0;
        await setHabitLogValue(userId, linkedHabitId, previousDate, clampCountedValue(existing + minutes));
      }
      await refresh(userId);
    }

    const restartAt = Date.now();
    setStartAt(restartAt);
    if (config.mode === "stopwatch") {
      setBankedMs(0);
      // The new day's stopwatch is a fresh native session too, so blocking
      // continues across midnight instead of stopping with the old day.
      if (hasNativeFocusSession()) {
        nativeRunning.current = startNativeStopwatchSession(restartAt);
      }
      setRolloverMessage(`Day changed. Saved ${minutes}m for ${previousDate}. Stopwatch restarted from zero.`);
    } else {
      const remaining = Math.max(0, config.focusMin * 60_000 - elapsedBefore);
      // Bank the minutes already spent before midnight so the mirrored clock
      // shows the same remaining time as the message and the phone timer.
      setBankedMs(elapsedBefore);
      if (remaining > 0 && hasNativeFocusSession()) {
        if (nativeScheduledRef.current) {
          // Rollover already banked the pre-midnight part directly; restart
          // the schedule at the adjusted phase start with the walk cursor
          // reset to match (previous segment treated as banked through).
          const adjustedStart = restartAt - elapsedBefore;
          bankedThroughRef.current = adjustedStart;
          bankedSegmentRef.current = segmentIndex > 0 ? segmentIndex - 1 : -1;
          nativeRunning.current = startNativeSessionScheduled({
            endAt: restartAt + remaining,
            durationMs: remaining,
            mode: config.mode,
            phase: "focus",
            segmentIndex,
            focusMin: config.focusMin,
            breakMin: config.breakMin,
            breakCount: config.breakCount,
            plannedMs: plannedPhaseMs(config, "focus", segmentIndex),
            startAtMs: Math.max(1, adjustedStart),
            bankedThrough: adjustedStart,
            bankedSegment: bankedSegmentRef.current,
          });
        } else {
          nativeRunning.current = startNativeFocusSession(restartAt + remaining, remaining, config.mode);
        }
      }
      setRolloverMessage(`Day changed. Saved ${minutes}m for ${previousDate}. Restarted with ${formatCountdown(remaining)} left.`);
    }
    finishing.current = false;
    rolloverBusy.current = false;
    window.setTimeout(() => setRolloverMessage(null), 5000);
  }, [running, startAt, bankedMs, config, userId, habits, todayLogs, linkedHabitId, setHabitLogValue, refresh, segmentIndex]);

  useEffect(() => {
    if (!running || startAt === null) return;
    // One timeout to the next local midnight, never a polling interval.
    const delay = Math.max(1000, localMidnightAfter(Date.now()) - Date.now() + 1000);
    const timer = window.setTimeout(() => { void handleRollover(); }, delay);
    return () => window.clearTimeout(timer);
  }, [running, startAt, handleRollover]);

  const currentPhaseMs =
    plannedOverride?.segmentIndex === segmentIndex
      ? plannedOverride.plannedMs
      : plannedPhaseMs(config, phase, segmentIndex);
  const countdown = useFocusCountdown({
    // Stopwatch has no planned end: only the user's Stop button ends it.
    plannedMs: currentPhaseMs,
    startedAt: startAt,
    accumulatedMs: bankedMs,
    onElapsed: () => {},
    onComplete: () => { if (startAt !== null) void finish(Date.now() - startAt + bankedMs, userId); },
  });

  const start = (next: FocusConfig) => {
    const now = Date.now();
    setConfig(next);
    writeLastFocusConfig(next);
    setSetupOpen(false);
    setBreaksTaken(0);
    setBankedMs(0);
    setPhase("focus");
    setSegmentIndex(0);
    setSessionBankedMin(0);
    sessionBaseTotalRef.current = todayMinutes;
    setStartAt(now);
    setRunning(true);
    finishing.current = false;
    nativeRunning.current = false;
    // D10: every session mode gets a native session so blocking runs while
    // the app is closed. Countdown modes carry an end time; a stopwatch is
    // open-ended and ends only on Stop.
    if (next.mode === "stopwatch") {
      nativeScheduledRef.current = false;
      if (hasNativeFocusSession()) {
        nativeRunning.current = startNativeStopwatchSession(now);
      }
    } else if (hasNativeFocusSession()) {
      const durationMs = plannedPhaseMs(next, "focus", 0);
      bankedThroughRef.current = now;
      bankedSegmentRef.current = -1;
      nativeScheduledRef.current = hasNativeScheduledSession();
      nativeRunning.current = startNativeSessionScheduled({
        endAt: now + durationMs,
        durationMs,
        mode: next.mode === "pomodoro" ? "pomodoro" : "timer",
        phase: "focus",
        segmentIndex: 0,
        focusMin: next.focusMin,
        breakMin: next.breakMin,
        breakCount: next.breakCount,
        plannedMs: durationMs,
        startAtMs: now,
        bankedThrough: now,
        bankedSegment: -1,
      });
    }
  };

  const stop = () => {
    void finish(bankedMs + (startAt === null ? 0 : Math.max(0, Date.now() - startAt)), userId, true);
  };

  const pause = () => {
    if (startAt === null) return;
    // Pause freezes the clock but keeps the session: the native timer stops
    // advancing while its stored phase stays, so focus restrictions remain
    // in place. (Take a break is the opposite: restrictions lift.)
    if (nativeRunning.current && hasNativeFocusSession()) {
      pauseNativeFocusSession();
    }
    setBankedMs(bankedMs + Math.max(0, Date.now() - startAt));
    setStartAt(null);
  };

  const canTakeBreak =
    running &&
    startAt !== null &&
    phase === "focus" &&
    config.mode !== "pomodoro" &&
    config.breakCount > 0 &&
    breaksTaken < config.breakCount;
  const isManualBreak = phase === "break" && breakInfo !== null;

  const takeBreak = () => {
    if (!canTakeBreak || startAt === null) return;
    const now = Date.now();
    const isStopwatch = config.mode === "stopwatch";
    const fullPlannedMs = plannedPhaseMs(config, "focus", segmentIndex);
    // After an earlier break, this stint runs on a shortened planned length;
    // the deficit is focus time already spent before that break.
    const deficitMs =
      !isStopwatch && plannedOverride?.segmentIndex === segmentIndex
        ? Math.max(0, fullPlannedMs - plannedOverride.plannedMs)
        : 0;
    const elapsedInPhase =
      bankedMs + Math.max(0, now - startAt) + deficitMs;
    const resumeRemainingMs = isStopwatch
      ? 0
      : Math.max(0, fullPlannedMs - elapsedInPhase);
    if (!isStopwatch && resumeRemainingMs <= 0) return;
    const breakMs = Math.max(1, config.breakMin) * 60_000;
    if (hasNativeFocusSession()) {
      // Older builds have no manual-break bridge: leave the session
      // untouched instead of faking a break the phone cannot time.
      if (!hasNativeManualBreak()) return;
      const started = startNativeManualBreak({
        breakMs,
        segmentIndex,
        focusMin: config.focusMin,
        breakMin: config.breakMin,
        breakCount: config.breakCount,
        resumeRemainingMs,
        stopwatchElapsedMs: isStopwatch ? elapsedInPhase : 0,
        originalMode: config.mode === "stopwatch" ? "stopwatch" : "timer",
      });
      if (!started) return;
      nativeRunning.current = true;
    }
    setBreaksTaken(breaksTaken + 1);
    updateBreakInfo({
      segmentIndex,
      resumeRemainingMs,
      stopwatchElapsedMs: isStopwatch ? elapsedInPhase : 0,
    });
    if (isStopwatch) {
      // One countdown shows the break: planned = already-elapsed + break.
      setBankedMs(elapsedInPhase);
      updatePlannedOverride({
        segmentIndex,
        plannedMs: elapsedInPhase + breakMs,
      });
    } else {
      setBankedMs(0);
      updatePlannedOverride(null);
    }
    setPhase("break");
    setStartAt(now);
  };

  const resumeFromBreak = () => {
    if (hasNativeFocusSession() && hasNativeManualBreak()) {
      resumeNativeManualBreak();
    }
    // The native transition lands async; adoption (or the stopwatch resume
    // in finish) picks the restored focus phase up right after.
    window.setTimeout(() => {
      void finish(
        bankedMs + Math.max(0, Date.now() - (startAt ?? Date.now())),
        userId
      );
    }, 350);
  };

  const resume = () => {
    const now = Date.now();
    const remaining = Math.max(0, currentPhaseMs - bankedMs);
    if (config.mode === "stopwatch") {
      // Reopen the native session at the web clock's own start instant
      // (now minus everything banked while paused), so blocking resumes
      // exactly where the pause left it.
      if (hasNativeFocusSession()) {
        nativeRunning.current = startNativeStopwatchSession(Math.max(1, now - bankedMs));
      }
    } else if (remaining > 0 && hasNativeFocusSession()) {
      if (nativeScheduledRef.current) {
        // Restart the native schedule for the rest of this phase (any
        // phase, breaks included: enforcement follows the phase).
        nativeRunning.current = startNativeSessionScheduled({
          endAt: now + remaining,
          durationMs: remaining,
          mode: config.mode,
          phase,
          segmentIndex,
          focusMin: config.focusMin,
          breakMin: config.breakMin,
          breakCount: config.breakCount,
          plannedMs: currentPhaseMs,
          startAtMs: Math.max(1, now - bankedMs),
          bankedThrough: bankedThroughRef.current,
          bankedSegment: bankedSegmentRef.current,
        });
      } else if (phase === "focus") {
        nativeRunning.current = startNativeFocusSession(now + remaining, remaining, config.mode);
      }
    }
    setStartAt(now);
  };

  const saveTarget = (minutes: number) => {
    setTargetMin(minutes);
    writeNumber(TARGET_KEY, minutes);
    setTargetOpen(false);
  };

  const connectValues = Object.fromEntries(
    Object.entries(todayLogs).filter(([, log]) => typeof log?.value === "number").map(([id, log]) => [id, log.value as number])
  );

  return (
    <div className="w-full max-w-xl sm:max-w-2xl mx-auto px-4 py-5 flex flex-col gap-4">
      <section className="px-1">
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">Focus</h1>
      </section>

      {rolloverMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 top-20 z-[80] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-2xl border border-primary/40 bg-surface-container-lowest px-4 py-3 text-center text-xs font-semibold text-on-surface shadow-2xl animate-in fade-in slide-in-from-top-2 duration-200"
        >
          {rolloverMessage}
        </div>
      )}

      <section className="flex flex-col items-center my-4">
        <FocusRing
          progress={
            running && (config.mode !== "stopwatch" || phase === "break")
              ? 1 - countdown.remaining / Math.max(1, currentPhaseMs)
              : targetMin > 0 ? Math.min(1, todayMinutes / targetMin) : 0
          }
          label={running ? (config.mode === "stopwatch" && phase !== "break" ? countdown.elapsedText : countdown.text) : String(todayMinutes)}
          unit={running ? undefined : "m"}
          caption={
            running
              ? (phase === "break" ? `${config.mode} break` : `${config.mode} session`)
              : targetMin > 0 ? `of ${formatGoalOption(targetMin)} goal` : "no focus goal set"
          }
        />
      </section>

      {!running ? (
        <button
          type="button"
          onClick={() => setSetupOpen(true)}
          className="w-full h-12 rounded-lg bg-primary text-on-primary font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <TimerIcon className="w-5 h-5" /> Start focus
        </button>
      ) : isManualBreak && breakInfo ? (
        // Manual break: the focus clock is frozen where it was left and the
        // restrictions are lifted until the break ends. Resume ends the
        // break early; Stop ends the whole session.
        <div className="flex flex-col gap-2">
          <div className="rounded-2xl bg-surface-container-low px-4 py-3 text-center">
            <p className="text-sm font-semibold text-on-surface">
              {config.mode === "stopwatch"
                ? `Stopped at ${formatCountdown(breakInfo.stopwatchElapsedMs)}`
                : `Focus left off with ${formatCountdown(breakInfo.resumeRemainingMs)} left in this block`}
            </p>
            <p className="text-xs text-on-surface-variant mt-0.5">
              On a break. Focus restrictions lift until it ends.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={resumeFromBreak}
              className="flex-1 h-12 rounded-lg bg-surface-container text-on-surface font-bold text-sm cursor-pointer"
            >
              Resume focus
            </button>
            <button
              type="button"
              onClick={stop}
              className="flex-1 h-12 rounded-lg bg-surface-container text-on-surface font-bold text-sm cursor-pointer"
            >
              Stop session
            </button>
          </div>
        </div>
      ) : startAt === null ? (
        // Paused: clock frozen, restrictions still on (native session kept).
        <div className="flex gap-2">
          <button
            type="button"
            onClick={resume}
            className="flex-1 h-12 rounded-lg bg-surface-container text-on-surface font-bold text-sm cursor-pointer"
          >
            Resume focus
          </button>
          <button
            type="button"
            onClick={stop}
            className="flex-1 h-12 rounded-lg bg-surface-container text-on-surface font-bold text-sm cursor-pointer"
          >
            Stop session
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={pause}
            className="flex-1 h-12 rounded-lg bg-surface-container text-on-surface font-bold text-sm cursor-pointer"
          >
            Pause focus
          </button>
          {canTakeBreak && (
            <button
              type="button"
              onClick={takeBreak}
              className="flex-1 h-12 rounded-lg bg-surface-container text-on-surface font-bold text-sm cursor-pointer"
            >
              Take a break
            </button>
          )}
        </div>
      )}

      <FocusBlockingSetup />

      <section className="mt-3">
        <button
          type="button"
          onClick={() => setConnectOpen(true)}
          className="w-full bg-surface-container-lowest rounded-lg px-4 py-2.5 shadow-sm flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <Link2 className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold text-on-surface truncate">Connect a time-based habit</h2>
          </div>
          <ChevronRight className="w-5 h-5 text-on-surface-variant shrink-0" />
        </button>
      </section>

      <FocusSchedulesSection />

      <FocusProgress
        logs={focusLogs}
        targetMin={targetMin}
        onEditGoal={() => setTargetOpen(true)}
      />

      <FocusSetupSheet
        open={setupOpen}
        config={config}
        onStart={start}
        onClose={() => setSetupOpen(false)}
        onConfigChange={(next) => {
          setConfig(next);
          writeLastFocusConfig(next);
        }}
      />
      <DailyTargetModal open={targetOpen} value={targetMin} onSave={saveTarget} onClose={() => setTargetOpen(false)} />
      {complete ? (
        <FocusCompleteModal open from={complete.from} to={complete.to} target={targetMin} minutes={complete.minutes} onClose={() => setComplete(null)} />
      ) : null}
      <HabitSessionConnectSheet
        open={connectOpen}
        habits={habits}
        todayValues={connectValues}
        linkedHabitId={linkedHabitId}
        onPick={(id) => { writeString(LINK_KEY, id); setLinkedHabitId(id); setConnectOpen(false); }}
        onClose={() => setConnectOpen(false)}
      />
    </div>
  );
}
