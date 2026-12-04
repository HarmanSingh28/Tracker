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
  readNativeFocusSession,
  startNativeFocusSession,
  stopNativeFocusSession,
  type NativeFocusMode,
} from "@/lib/utils/android-bridge";
import { useFocusCountdown } from "./focus-countdown";
import { FocusRing } from "./focus-ring";
import { FocusSetupSheet } from "./focus-setup-sheet";
import { DailyTargetModal } from "./daily-target-modal";
import { FocusCompleteModal } from "./focus-complete-modal";
import { FocusProgress } from "./focus-progress";
import { ReelsCountSection } from "./reels-count-section";
import { HabitSessionConnectSheet } from "@/components/habits/habit-session-connect";

const TARGET_KEY = "odyssey_focus_daily_target_minutes";
const GOAL_PROMPTED_KEY = "odyssey_focus_goal_prompted";
const LINK_KEY = "odyssey_focus_linked_habit";
const LAST_CONFIG_KEY = "odyssey_focus_last_config";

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
      return { ...DEFAULT_FOCUS_CONFIG, mode: restoredMode, focusMin: restoredFocusMin };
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
  const [startAt, setStartAt] = useState<number | null>(
    () => restored ? sessionAtMount.endAt - sessionAtMount.durationMs : null
  );
  const [bankedMs, setBankedMs] = useState(0);
  const [running, setRunning] = useState(restored);
  const [phase, setPhase] = useState<FocusPhase>("focus");
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [sessionBankedMin, setSessionBankedMin] = useState(0);
  const sessionBaseTotalRef = useRef<number | null>(null);
  const [complete, setComplete] = useState<{ from: number; to: number; minutes: number } | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [sessionControlsOpen, setSessionControlsOpen] = useState(false);
  const [rolloverMessage, setRolloverMessage] = useState<string | null>(null);
  const [linkedHabitId, setLinkedHabitId] = useState(() => readString(LINK_KEY, "") || null);
  // One write per session: a double Stop, or a countdown tick racing the stop,
  // must not append the same session to the ledger twice.
  const finishing = useRef(false);
  // True only while the phone owns a live session. A restored session counts
  // too, so finishing it clears the notification as well.
  const nativeRunning = useRef(restored);
  const rolloverBusy = useRef(false);

  const userId = useUserStore((state) => state.user?.id ?? "");
  const fetchUser = useUserStore((state) => state.fetchUser);
  const habits = useHabitStore((state) => state.habits);
  const todayLogs = useHabitStore((state) => state.todayLogs);
  const fetchHabits = useHabitStore((state) => state.fetchHabits);
  const setHabitLogValue = useHabitStore((state) => state.setHabitLogValue);

  // Cold-starting straight onto /focus (e.g. from notification tap) must still
  // load userId and habits without waiting for /planner or /habits to warm up.
  useEffect(() => {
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
      if (active) setFocusLogs(logs);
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

  // Reconcile if the user tapped Stop on the Android notification while backgrounded.
  useEffect(() => {
    const syncNotificationStop = () => {
      if (document.visibilityState !== "visible") return;
      if (!running || config.mode === "stopwatch" || !nativeRunning.current || finishing.current) return;
      if (!hasNativeFocusSession()) return;
      if (!readNativeFocusSession().running) {
        nativeRunning.current = false;
        setRunning(false);
        setStartAt(null);
        setBankedMs(0);
        setPhase("focus");
        setSegmentIndex(0);
        setSessionBankedMin(0);
        sessionBaseTotalRef.current = null;
        setSessionControlsOpen(false);
      }
    };
    document.addEventListener("visibilitychange", syncNotificationStop);
    return () => document.removeEventListener("visibilitychange", syncNotificationStop);
  }, [running, config.mode]);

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

  const finish = useCallback(async (elapsed: number, id: string, forceEnd = false) => {
    if (finishing.current) return;
    finishing.current = true;
    const currentPhaseMs = plannedPhaseMs(config, phase, segmentIndex);
    const segmentMinutes = phase === "focus"
      ? (config.mode === "stopwatch"
        ? focusMinutesFromElapsed(config, elapsed)
        : Math.floor(Math.min(elapsed, currentPhaseMs) / 60_000))
      : 0;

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
        setSessionControlsOpen(false);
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
    setStartAt(null);
    setBankedMs(0);
    setSessionControlsOpen(false);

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
  }, [config, phase, segmentIndex, todayMinutes, sessionBankedMin, bankFocusSegment]);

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
    setSessionControlsOpen(false);
    if (config.mode === "stopwatch") {
      setBankedMs(0);
      setRolloverMessage(`Day changed. Saved ${minutes}m for ${previousDate}. Stopwatch restarted from zero.`);
    } else {
      const remaining = Math.max(0, config.focusMin * 60_000 - elapsedBefore);
      // Bank the minutes already spent before midnight so the mirrored clock
      // shows the same remaining time as the message and the phone timer.
      setBankedMs(elapsedBefore);
      if (remaining > 0 && hasNativeFocusSession()) {
        nativeRunning.current = startNativeFocusSession(restartAt + remaining, remaining, config.mode);
      }
      setRolloverMessage(`Day changed. Saved ${minutes}m for ${previousDate}. Restarted with ${formatCountdown(remaining)} left.`);
    }
    finishing.current = false;
    rolloverBusy.current = false;
    window.setTimeout(() => setRolloverMessage(null), 5000);
  }, [running, startAt, bankedMs, config, userId, habits, todayLogs, linkedHabitId, setHabitLogValue, refresh]);

  useEffect(() => {
    if (!running || startAt === null) return;
    // One timeout to the next local midnight, never a polling interval.
    const delay = Math.max(1000, localMidnightAfter(Date.now()) - Date.now() + 1000);
    const timer = window.setTimeout(() => { void handleRollover(); }, delay);
    return () => window.clearTimeout(timer);
  }, [running, startAt, handleRollover]);

  const currentPhaseMs = plannedPhaseMs(config, phase, segmentIndex);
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
    setBankedMs(0);
    setPhase("focus");
    setSegmentIndex(0);
    setSessionBankedMin(0);
    sessionBaseTotalRef.current = todayMinutes;
    setStartAt(now);
    setRunning(true);
    setSessionControlsOpen(false);
    finishing.current = false;
    nativeRunning.current = false;
    // Only countdown modes have an end time. A stopwatch stays web-only.
    if (next.mode !== "stopwatch" && hasNativeFocusSession()) {
      const durationMs = plannedPhaseMs(next, "focus", 0);
      nativeRunning.current = startNativeFocusSession(now + durationMs, durationMs, next.mode);
    }
  };

  const stop = () => {
    void finish(bankedMs + (startAt === null ? 0 : Math.max(0, Date.now() - startAt)), userId, true);
  };

  const pause = () => {
    if (startAt === null) return;
    setBankedMs(bankedMs + Math.max(0, Date.now() - startAt));
    setStartAt(null);
    // Paused means no background work at all: give up the phone session.
    if (nativeRunning.current) {
      stopNativeFocusSession();
      nativeRunning.current = false;
    }
  };

  const resume = () => {
    const now = Date.now();
    const remaining = Math.max(0, currentPhaseMs - bankedMs);
    if (config.mode !== "stopwatch" && phase === "focus" && remaining > 0 && hasNativeFocusSession()) {
      nativeRunning.current = startNativeFocusSession(now + remaining, remaining, config.mode);
    }
    setStartAt(now);
    setSessionControlsOpen(false);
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
            running && config.mode !== "stopwatch"
              ? 1 - countdown.remaining / Math.max(1, currentPhaseMs)
              : targetMin > 0 ? Math.min(1, todayMinutes / targetMin) : 0
          }
          label={running ? (config.mode === "stopwatch" ? countdown.elapsedText : countdown.text) : String(todayMinutes)}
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
      ) : (
        // Both states stay mounted so pausing fades the two-button row in while
        // the single Pause button fades out; resuming reverses the same motion.
        <div className="relative h-12">
          <button
            type="button"
            tabIndex={sessionControlsOpen ? -1 : 0}
            onClick={() => { pause(); setSessionControlsOpen(true); }}
            style={{
              translate: sessionControlsOpen ? "0 -4px" : "0 0",
              transition: "opacity 300ms ease-out, translate 300ms ease-out",
            }}
            className={`absolute inset-0 w-full h-12 rounded-lg bg-surface-container text-on-surface font-bold text-sm cursor-pointer ${
              sessionControlsOpen ? "opacity-0 pointer-events-none" : "opacity-100"
            }`}
          >
            Pause focus
          </button>
          <div
            inert={!sessionControlsOpen}
            style={{
              translate: sessionControlsOpen ? "0 0" : "0 4px",
              transition: "opacity 300ms ease-out, translate 300ms ease-out",
            }}
            className={`absolute inset-0 flex gap-2 ${
              sessionControlsOpen ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          >
            <button
              type="button"
              onClick={startAt === null ? resume : pause}
              className="flex-1 h-12 rounded-lg bg-surface-container text-on-surface font-bold text-sm cursor-pointer"
            >
              {startAt === null ? "Resume focus" : "Pause focus"}
            </button>
            <button type="button" onClick={stop} className="flex-1 h-12 rounded-lg bg-surface-container text-on-surface font-bold text-sm cursor-pointer">
              Stop session
            </button>
          </div>
        </div>
      )}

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

      <FocusProgress
        logs={focusLogs}
        targetMin={targetMin}
        onEditGoal={() => setTargetOpen(true)}
      />

      {!running && <ReelsCountSection />}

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
