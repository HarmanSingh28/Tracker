"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Link2, Play, Square, Pause } from "lucide-react";
import { useHabitStore } from "@/lib/stores/habit-store";
import { useUserStore } from "@/lib/stores/user-store";
import { addFocusLog, FOCUS_LOGGED_EVENT, focusHoursByDate, getFocusLogs } from "@/lib/utils/focus-time";
import { readNumber, writeNumber, readString, writeString } from "@/lib/utils/logger";
import { getLocalTodayStr } from "@/lib/utils/habit-colors";
import { clampCountedValue } from "@/lib/utils/habit-units";
import {
  DEFAULT_FOCUS_CONFIG,
  focusMinutesFromElapsed,
  isValidFocusConfig,
  plannedTotalMs,
  type FocusConfig,
} from "@/lib/utils/focus-timer";
import { useFocusCountdown, FocusRing } from "./focus-countdown";
import { FocusSetupSheet } from "./focus-setup-sheet";
import { HabitSessionConnectSheet } from "@/components/habits/habit-session-connect";

const TARGET_KEY = "odyssey_focus_daily_target_minutes";
const LINK_KEY = "odyssey_focus_linked_habit";

/** P8F-2: the Focus page. One ring, one start control, one honest reels line. */
export function FocusContent() {
  const [config, setConfig] = useState<FocusConfig>(DEFAULT_FOCUS_CONFIG);
  const [setupOpen, setSetupOpen] = useState(false);
  const [targetOpen, setTargetOpen] = useState(false);
  // Frame-0 reads of device storage are safe in useState initialisers here:
  // the page mounts client-side only (next/dynamic ssr:false in page.tsx).
  const [targetMin, setTargetMin] = useState(() => readNumber(TARGET_KEY, 0));
  const [linkedHabitId, setLinkedHabitId] = useState(() => readString(LINK_KEY, "") || null);
  const [todayHours, setTodayHours] = useState(0);
  const [startAt, setStartAt] = useState<number | null>(null);
  const [bankedMs, setBankedMs] = useState(0);
  const [running, setRunning] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [previousTotal, setPreviousTotal] = useState(0);
  const [newTotal, setNewTotal] = useState(0);
  const linkedRef = useRef(linkedHabitId);

  // Scalar subscriptions only: the compiler cannot preserve a callback whose
  // declared deps are narrower than the object it actually reads (BUG-24 class).
  const userId = useUserStore((state) => state.user?.id ?? "");
  const habits = useHabitStore((state) => state.habits);
  const todayLogs = useHabitStore((state) => state.todayLogs);
  const setHabitLogValue = useHabitStore((state) => state.setHabitLogValue);
  const [connectOpen, setConnectOpen] = useState(false);

  const refreshToday = useCallback(async (id: string) => {
    if (!id) return;
    const logs = await getFocusLogs(id);
    setTodayHours(focusHoursByDate(logs)[getLocalTodayStr()] ?? 0);
  }, []);

  // The async read resolves after the commit task, so its setState is not a
  // synchronous effect write; the guard keeps an early resolve off frame 0.
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!userId) return;
      const logs = await getFocusLogs(userId);
      if (active) setTodayHours(focusHoursByDate(logs)[getLocalTodayStr()] ?? 0);
    };
    void load();
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    const onLogged = () => void refreshToday(userId);
    window.addEventListener(FOCUS_LOGGED_EVENT, onLogged);
    return () => window.removeEventListener(FOCUS_LOGGED_EVENT, onLogged);
  }, [refreshToday, userId]);

  const handleFinish = useCallback(async (elapsed: number, id: string) => {
    if (!id || elapsed <= 0) return;
    setPreviousTotal(todayHours);
    const minutes = focusMinutesFromElapsed(config, elapsed);
    if (minutes > 0) {
      await addFocusLog({ userId: id, date: getLocalTodayStr(), minutes });
      const habitId = linkedRef.current;
      const habit = habits.find((h) => h.id === habitId && h.type === "counted");
      if (habit && habitId) {
        const existing = typeof todayLogs[habitId]?.value === "number" ? todayLogs[habitId].value : 0;
        await setHabitLogValue(id, habitId, getLocalTodayStr(), clampCountedValue(existing + minutes));
      }
      await refreshToday(id);
    }
    setNewTotal(todayHours + minutes / 60);
    setRunning(false);
    setResultOpen(true);
  }, [habits, todayLogs, setHabitLogValue, refreshToday, config, todayHours]);

  const countdown = useFocusCountdown({
    plannedMs: plannedTotalMs(config),
    startedAt: startAt,
    accumulatedMs: bankedMs,
    onElapsed: () => {},
    onComplete: () => { if (startAt !== null) void handleFinish(Date.now() - startAt + bankedMs, userId); },
  });

  const start = (next: FocusConfig) => {
    if (!isValidFocusConfig(next)) return;
    setConfig(next);
    setSetupOpen(false);
    setBankedMs(0);
    setStartAt(Date.now());
    setRunning(true);
    if (targetMin <= 0) setTargetOpen(true);
  };

  const stop = () => {
    void handleFinish(bankedMs + (startAt === null ? 0 : Math.max(0, Date.now() - startAt)), userId);
  };

  const pause = () => {
    if (startAt === null) return;
    setBankedMs(bankedMs + Math.max(0, Date.now() - startAt));
    setStartAt(null);
  };

  const resume = () => { setStartAt(Date.now()); };

  const connectValues = useMemo(() => {
    const values: Record<string, number> = {};
    for (const [id, log] of Object.entries(todayLogs)) {
      if (typeof log?.value === "number") values[id] = log.value;
    }
    return values;
  }, [todayLogs]);

  return (
    <div className="w-full max-w-xl sm:max-w-2xl mx-auto px-4 py-6 flex flex-col gap-5">
      <header>
        <h1 className="text-xl font-bold tracking-tight text-on-surface">Focus</h1>
        <p className="text-sm text-on-surface-variant">Your focus day, in one place.</p>
      </header>

      <FocusRing
        progress={targetMin > 0 ? Math.min(1, todayHours * 60 / targetMin) : 0}
        label={running ? countdown.text : `${Math.floor(todayHours * 60)}m`}
        caption={running ? `${config.mode} session` : targetMin > 0 ? `of ${targetMin}m target` : "today's focus"}
      />

      {targetMin > 0 ? (
        <button
          type="button"
          onClick={() => setTargetOpen(true)}
          className="text-center text-xs text-on-surface-variant hover:text-primary cursor-pointer"
        >
          Daily target {targetMin}m · tap to edit
        </button>
      ) : null}

      {!running ? (
        <button
          type="button"
          onClick={() => setSetupOpen(true)}
          className="w-full h-12 rounded-full bg-primary text-on-primary font-bold text-sm flex items-center justify-center gap-2 cursor-pointer hover:bg-primary/90 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Play className="w-4 h-4" /> Start focus
        </button>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={startAt === null ? resume : pause}
            className="flex-1 h-12 rounded-full bg-surface-container text-on-surface font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {startAt === null ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            {startAt === null ? "Resume" : "Pause"}
          </button>
          <button
            type="button"
            onClick={stop}
            className="flex-1 h-12 rounded-full bg-surface-container text-on-surface font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Square className="w-4 h-4" /> Stop
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => setConnectOpen(true)}
        className="w-full rounded-2xl bg-surface-container-low border border-outline/10 px-4 py-3 flex items-center gap-3 text-left cursor-pointer hover:bg-surface-container"
      >
        <Link2 className="w-4 h-4 text-primary shrink-0" />
        <span className="flex-1 text-sm text-on-surface">
          {linkedHabitId ? "Connected to a time habit" : "Connect a time-based habit"}
        </span>
        <ChevronRight className="w-4 h-4 text-on-surface-variant" />
      </button>

      <p className="text-center text-xs text-on-surface-variant">Reels count unavailable</p>

      <FocusSetupSheet open={setupOpen} config={config} onStart={start} onClose={() => setSetupOpen(false)} />

      <HabitSessionConnectSheet
        open={connectOpen}
        habits={habits}
        todayValues={connectValues}
        linkedHabitId={linkedHabitId}
        onPick={(id) => {
          linkedRef.current = id;
          writeString(LINK_KEY, id);
          setLinkedHabitId(id);
          setConnectOpen(false);
        }}
        onClose={() => setConnectOpen(false)}
      />

      {targetOpen ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-surface-container-lowest/85 p-4">
          <div role="dialog" aria-modal="true" aria-label="Daily focus target" className="w-full max-w-sm rounded-3xl bg-surface-container border border-outline/15 p-5 space-y-4">
            <h3 className="text-base font-bold text-on-surface">Daily focus target</h3>
            <p className="text-xs text-on-surface-variant">How much focus time do you want in a day?</p>
            <div className="grid grid-cols-4 gap-2">
              {[30, 60, 120, 240].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setTargetMin(value);
                    writeNumber(TARGET_KEY, value);
                    setTargetOpen(false);
                  }}
                  className={`py-2 rounded-xl text-xs cursor-pointer ${targetMin === value ? "bg-primary text-on-primary font-bold" : "bg-surface-container-low text-on-surface"}`}
                >
                  {value < 60 ? `${value}m` : `${value / 60}h`}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {resultOpen ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-surface-container-lowest/85 p-4">
          <div role="dialog" aria-modal="true" aria-label="Focus session complete" className="w-full max-w-sm rounded-3xl bg-surface-container border border-outline/15 p-6 text-center space-y-4">
            <h3 className="text-base font-bold text-on-surface">Focus session complete</h3>
            <AnimatedTotal from={previousTotal} to={newTotal} />
            <button
              type="button"
              onClick={() => setResultOpen(false)}
              className="w-full h-11 rounded-full bg-primary text-on-primary font-bold text-sm cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Counts the ring's centre value from the old daily total to the new one. */
function AnimatedTotal({ from, to }: { from: number; to: number }) {
  const [value, setValue] = useState(() =>
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? to : from
  );
  useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / 800);
      setValue(from + (to - from) * progress);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [from, to]);
  return <p className="text-3xl font-bold tabular-nums text-primary">{Math.round(value * 60)}m</p>;
}
