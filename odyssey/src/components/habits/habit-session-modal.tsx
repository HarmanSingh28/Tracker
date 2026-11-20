"use client";

/**
 * The counted-habit session page (2026-10-25).
 *
 * Opens from a press-and-hold on a counted habit card. A time unit renders the
 * countdown timer (start/stop/restart; the day completes automatically at the
 * target through the store's normal write path, and the count-up keeps
 * running past it); any other unit renders the minus/plus counter with
 * tap-to-type.
 *
 * D1/ADR 0009: the modal also opens from a planner block's category icon. In
 * that context `habit` may be null , a pure focus session with no target that
 * banks nothing , and `block` names the block, exposing the connect control so
 * the owner can attach (and later switch) the habit that focus time banks into.
 *
 * The timer snapshot lives HERE, not in the timer view: "Edit habit" stacks
 * the edit sheet on top without unmounting this page, so a running session
 * survives the detour and banking elapsed minutes on close needs no ref.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { X, Pencil, Timer, Focus, Link2 } from "lucide-react";
import { type Habit } from "@/lib/db";
import {
  freshTimer,
  isTimerRunning,
  pauseTimer,
  startTimer,
  timerElapsedMs,
} from "@/lib/utils/session-timer";
import {
  DEFAULT_POMODORO,
  freshPomodoro,
  isPomodoroRunning,
  pausePomodoro,
  startPomodoro,
  pomodoroPhaseElapsedMs,
  pomodoroPhaseDurationMs,
  advancePomodoro,
  PomodoroSettings,
  PomodoroSnapshot,
} from "@/lib/utils/session-timer";
import { timeUnitMinuteFactor } from "@/lib/utils/habit-units";
import { addFocusLog } from "@/lib/utils/focus-time";
import { getHabitColor } from "@/lib/utils/habit-colors";
import { readJson, remove, writeJson } from "@/lib/utils/logger";
import { useSheetDrag, CLOSE_DRAG_PX } from "@/components/common/use-sheet-drag";
import { useEscapeDismiss } from "@/lib/hooks/use-escape-dismiss";
import { HabitSessionTimer } from "./habit-session-timer";
import { HabitSessionCounter } from "./habit-session-counter";
import { HabitSessionPomodoro } from "./habit-session-pomodoro";

export type SessionMode = "simple" | "pomodoro";

interface HabitSessionModalProps {
  /** Owner of the measured focus-time ledger (E7). */
  userId: string;
  /** Local YYYY-MM-DD the session is running for, not necessarily today. */
  sessionDate: string;
  /** Null = the block-entry free session: pure focus timer, banks no value. */
  habit: Habit | null;
  /** Present when opened from a planner block (D1/ADR 0009); names the block. */
  block?: { id: string; title: string } | null;
  currentValue: number;
  isFutureSelectedDate: boolean;
  onSetValue: (value: number) => void;
  showToast: (msg: string) => void;
  /** Opens the edit sheet ABOVE this page. Absent in the block context, which
   * hides the Edit button , habit editing stays on the Habits screen. */
  onRequestEdit?: () => void;
  /** Opens the habit picker (planner entry only, block context only). */
  onOpenConnect?: () => void;
  onClose: () => void;
}

const TICK_MS = 500;

/** localStorage key for persisting the Pomodoro session across page reloads. */
const POMODORO_STORAGE_KEY = "odyssey:pomodoro-session";

/** Downward travel the sheet may draw before it snaps back (px). */
const HANDLE_DOWN_CLAMP = 480;

interface StoredPomodoroSession {
  startedAt: number | null;
  bankedMinutes: number;
  completedCycles: number;
  phase: "focus" | "relax";
  /** Optional: sessions written before pause/resume existed had no clock
   * position, so they restore to the phase start (0 elapsed). */
  phaseElapsedMs?: number;
  settings: PomodoroSettings;
}

function loadPomodoroSession(): StoredPomodoroSession | null {
  return readJson<StoredPomodoroSession | null>(POMODORO_STORAGE_KEY, null);
}

function savePomodoroSession(pom: PomodoroSnapshot, settings: PomodoroSettings) {
  writeJson(POMODORO_STORAGE_KEY, {
    startedAt: pom.startedAt,
    bankedMinutes: pom.bankedMinutes,
    completedCycles: pom.completedCycles,
    phase: pom.phase,
    phaseElapsedMs: pom.phaseElapsedMs,
    settings,
  } satisfies StoredPomodoroSession);
}

function clearPomodoroSession() {
  remove(POMODORO_STORAGE_KEY);
}

export function HabitSessionModal({
  userId,
  sessionDate,
  habit,
  block,
  currentValue,
  isFutureSelectedDate,
  onSetValue,
  showToast,
  onRequestEdit,
  onOpenConnect,
  onClose,
}: HabitSessionModalProps) {
  // Free session (block entry, no habit linked): no colour, no unit, no target.
  const isFree = habit === null;
  const habitColor = habit ? getHabitColor(habit) : null;
  const factor = habit ? timeUnitMinuteFactor(habit.unit) : null;
  const target = habit ? (habit.targetValue ?? 0) : 0;
  const focusTitle = habit ? habit.name : (block?.title ?? "Focus session");

  const [timer, setTimer] = useState(freshTimer);
  const [nowMs, setNowMs] = useState(0);
  // Latches the target-reached milestone once per run (cleared by Restart).
  const celebratedRef = useRef(false);
  // E7: cumulative minutes already written to the focus ledger this run. Only
  // the delta is written, so pause/resume/close cannot count the same time twice.
  const recordedMinutesRef = useRef(0);
  const running = isTimerRunning(timer);

  // Pomodoro state (D2, 2026-11-09).
  // A ref keeps the tick callback current without re-running the effect.
  const pomodoroRef = useRef<PomodoroSnapshot>(
    freshPomodoro(DEFAULT_POMODORO.focusMin, DEFAULT_POMODORO.relaxMin)
  );
  const [pomodoro, _setPomodoro] = useState<PomodoroSnapshot>(
    freshPomodoro(DEFAULT_POMODORO.focusMin, DEFAULT_POMODORO.relaxMin)
  );
  const [pomodoroSettings, setPomodoroSettings] = useState<PomodoroSettings>(DEFAULT_POMODORO);
  const pomRunning = isPomodoroRunning(pomodoro);
  const targetMinutes = factor !== null && target > 0 ? target * factor : 0;

  // Session mode (simple timer vs Pomodoro).
  const [sessionMode, setSessionMode] = useState<SessionMode>("simple");

  // D8: bumped by every Start/Resume. It is the ripple's React key, so a second
  // start re-mounts the element and replays the burst from frame 0.
  const [startPulse, setStartPulse] = useState(0);

  // Switching modes mounts the other view, which would mount the ripple with a
  // stale pulse and replay a burst that no Start press asked for.
  const changeMode = (mode: SessionMode) => {
    setSessionMode(mode);
    setStartPulse(0);
  };

  // Load persisted session on mount , survives page reloads and app closes.
  // useLayoutEffect: the session must be restored before paint so the timer
  // resumes at the correct time, not at 00:00 for one frame.
  useLayoutEffect(() => {
    const stored = loadPomodoroSession();
    if (!stored) return;
    const restored: PomodoroSnapshot = {
      startedAt: stored.startedAt,
      bankedMinutes: stored.bankedMinutes,
      completedCycles: stored.completedCycles,
      phase: stored.phase,
      phaseElapsedMs: stored.phaseElapsedMs ?? 0,
    };
    pomodoroRef.current = restored;
    // A snapshot restored after a reload already contains minutes written by
    // the previous mount; start the delta from there so they are not repeated.
    recordedMinutesRef.current = Math.max(
      recordedMinutesRef.current,
      stored.bankedMinutes
    );
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- mount-only init, never re-runs */
    _setPomodoro(restored);
    setPomodoroSettings(stored.settings);
  }, []); // run once on mount

  // Keep the ref in sync with state, so the tick callback always reads fresh values.
  const setPomodoro = (updater: PomodoroSnapshot | ((prev: PomodoroSnapshot) => PomodoroSnapshot)) => {
    _setPomodoro((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      pomodoroRef.current = next;
      return next;
    });
  };

  const elapsed = timerElapsedMs(timer, nowMs);
  const targetMs = factor !== null && target > 0 ? target * factor * 60000 : 0;

  // Display tick , unified for simple timer and Pomodoro. Uses Date.now() at
  // render time so backgrounding the tab has no cost beyond display updates.
  // 500ms is coarse enough to be cheap and fine enough for a session view.
  // The interval does not exist while the tab is hidden (document.hidden):
  // elapsed time derives from Date.now() deltas, so a hidden tab loses
  // nothing except the 2 Hz display updates nobody can see. This only stops
  // the timer waking the WebView in the background. `visibleTick` forces the
  // effect to re-run on visibilitychange so the interval comes back.
  const [visibleTick, setVisibleTick] = useState(0);
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) setVisibleTick((t) => t + 1);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    if (!running && !pomRunning) return;
    if (typeof document !== "undefined" && document.hidden) return;

    const id = setInterval(() => {
      const now = Date.now();
      setNowMs(now);

      if (isFutureSelectedDate) return;

      // ── Simple timer milestone ────────────────────────────────────────────
      if (running && !celebratedRef.current && targetMs > 0) {
        const simpleElapsed = timerElapsedMs(timer, now);
        if (simpleElapsed >= targetMs) {
          celebratedRef.current = true;
          const writeValue = Math.max(currentValue, target);
          if (writeValue > currentValue) {
            onSetValue(writeValue);
            showToast(`Target reached  -  ${target} ${habit?.unit ?? "units"} logged`);
          } else {
            showToast("Target reached  -  earlier logged time already covers today");
          }
        }
      }

      // ── Pomodoro phase advance ──────────────────────────────────────────
      const pom = pomodoroRef.current;
      if (pom.startedAt !== null) {
        setPomodoro((prev) => {
          const phaseElapsed = pomodoroPhaseElapsedMs(prev, now);
          const phaseDuration = pomodoroPhaseDurationMs(prev.phase, pomodoroSettings);
          if (phaseElapsed < phaseDuration) return prev;
          const next = advancePomodoro(prev, pomodoroSettings, now);
          savePomodoroSession(next, pomodoroSettings);
          return next;
        });
      }
    }, TICK_MS);

    return () => clearInterval(id);
    // visibleTick re-arms the interval after the tab is shown again.
  }, [running, pomRunning, visibleTick, targetMs, timer, currentValue, target, isFutureSelectedDate, pomodoroSettings, onSetValue, showToast, habit?.unit]);

  /**
   * Bank the elapsed focused minutes over whatever was already logged.
   *
   * shortcut: the MAX model , timer banking is `max(already-logged, elapsed)`,
   * never additive with other logged values, so minutes below an existing
   * banked total are not recorded. Chosen because the additive model would let
   * any over-write path *regress or inflate* a day the value input already
   * filled (the silent-data-alteration failure this repo has hit most). Upgrade
   * trigger: an owner request for cross-run additive focus minutes, which needs
   * a per-day "banked this day" ledger on the log before it is safe.
   */
  const bankElapsed = useCallback(
    (value?: number) => {
      if (isFutureSelectedDate) return;

      // E7: every session, free or linked, contributes MEASURED minutes. This
      // is separate from the habit's MAX-model value (ADR 0012).
      const minutes = value !== undefined
        ? Math.floor(value / 60000)
        : 0;
      const delta = minutes - recordedMinutesRef.current;
      if (delta > 0 && userId) {
        recordedMinutesRef.current = minutes;
        void addFocusLog({
          userId,
          date: sessionDate,
          minutes: delta,
          habitId: habit?.id,
          blockId: block?.id,
        });
      }

      // A free session (block entry, no habit linked) banks no habit value ,
      // ADR 0009. The focus ledger above still records its measured time.
      if (!habit) return;
      if (factor === null || target <= 0) return; // counter writes land directly

      if (minutes > 0 && minutes > currentValue) {
        onSetValue(Math.max(currentValue, minutes));
      }
      return minutes;
    },
    [habit, factor, target, currentValue, isFutureSelectedDate, onSetValue, userId, sessionDate, block?.id]
  );

  const handleToggle = () => {
    // A future-date warning only matters when something could be written; a
    // free session writes nothing, so it may run on any date it was opened on.
    if (isFutureSelectedDate && habit) {
      showToast("Cannot complete habits for future dates.");
      return;
    }
    if (sessionMode === "pomodoro") {
      if (pomRunning) {
        const now = Date.now();
        // Pause banks the elapsed focus minutes and freezes the countdown at
        // this instant. The snapshot is KEPT (startedAt null, phaseElapsedMs
        // banked), so Resume continues from exactly where Stop was hit.
        const paused = pausePomodoro(pomodoro, pomodoroSettings, now);
        const bankedMs = paused.bankedMinutes * 60000;
        // Save session to localStorage so a paused clock survives app close.
        savePomodoroSession(paused, pomodoroSettings);
        setPomodoro(paused);
        bankElapsed(bankedMs);
      } else {
        const next = startPomodoro(pomodoro, Date.now());
        setPomodoro(next);
        setNowMs(next.startedAt ?? Date.now());
        // D8: the radar burst fires on the moment focus begins, not on phases.
        setStartPulse((n) => n + 1);
        // Immediately persist so the running session survives an app close.
        savePomodoroSession(next, pomodoroSettings);
      }
      return;
    }
    // Simple timer
    if (running) {
      bankElapsed(elapsed);
      setTimer(pauseTimer(timer, Date.now()));
    } else {
      const next = startTimer(timer, Date.now());
      setTimer(next);
      setNowMs(next.startedAt ?? Date.now());
      setStartPulse((n) => n + 1);
    }
  };

  const handleRestart = () => {
    // Restart resets the CLOCK, never the day: a target already banked stays
    // banked (un-completing a logged day would destroy data, not reset a run).
    celebratedRef.current = false;
    recordedMinutesRef.current = 0;
    if (sessionMode === "pomodoro") {
      clearPomodoroSession();
      setPomodoro(freshPomodoro(pomodoroSettings.focusMin, pomodoroSettings.relaxMin));
    } else {
      setTimer(freshTimer());
    }
    setNowMs(Date.now());
  };

  const handleClose = () => {
    // Closing mid-run is not a discard: what ran this session gets logged.
    if (sessionMode === "pomodoro") {
      if (pomRunning) {
        const now = Date.now();
        const paused = pausePomodoro(pomodoro, pomodoroSettings, now);
        const bankedMs = paused.bankedMinutes * 60000;
        bankElapsed(bankedMs);
        setPomodoro(paused);
      }
      clearPomodoroSession();
    } else {
      bankElapsed(elapsed);
    }
    onClose();
  };

  // C10: Escape uses the same close path as the X and the drag - closing a
  // session mid-run banks the time already spent, never discards it.
  useEscapeDismiss(true, handleClose);

  // The sheet gesture (weekly review uses the same hook): drag the top bar
  // down to close. Closing banks the session first, so the drag goes through
  // handleClose. It reaches it through a ref because the drag policy is built
  // during render, and a handler with clock reads must not look render-time.
  const sheetDrag = useSheetDrag();
  const closeRef = useRef(handleClose);
  useEffect(() => {
    closeRef.current = handleClose;
  });
  const endDrag = useCallback((dy: number) => {
    if (dy > CLOSE_DRAG_PX) closeRef.current();
  }, []);

  /**
   * Edit the current phase's duration while the timer is stopped.
   * Validates: focus > relax > 0. If editing focus duration while in relax phase,
   * the new focus value is stored but only takes effect on the next focus cycle.
   * Rejects silently-invalid values with a toast so an ignored tap is never
   * mistaken for a broken editor.
   */
  const handleEditPhaseDuration = (phase: "focus" | "relax", newMin: number) => {
    if (newMin <= 0) return;
    // Decision reads the closure's settings , this handler is recreated on
    // every render, so the read is always fresh. Side effects (toast) stay
    // OUTSIDE the state updater, which React may call more than once.
    if (phase === "focus") {
      if (newMin <= pomodoroSettings.relaxMin) {
        showToast(`Focus must stay longer than relax (${pomodoroSettings.relaxMin} min)`);
        return;
      }
      setPomodoroSettings({ ...pomodoroSettings, focusMin: newMin });
    } else {
      if (newMin >= pomodoroSettings.focusMin) {
        showToast(`Relax must stay shorter than focus (${pomodoroSettings.focusMin} min)`);
        return;
      }
      setPomodoroSettings({ ...pomodoroSettings, relaxMin: newMin });
    }
  };

  useEffect(() => {
    return () => {
      // Save on unmount if a Pomodoro session was running (so progress survives app close).
      if (sessionMode === "pomodoro" && pomodoroRef.current.startedAt !== null) {
        savePomodoroSession(pomodoroRef.current, pomodoroSettings);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally empty: run cleanup on unmount only

  return (
    <div
      onClick={handleClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-surface-container-lowest/85 animate-in fade-in duration-200 cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={sheetDrag.style}
        className={`w-full max-w-lg bg-surface-container rounded-t-[32px] sm:rounded-[32px] border border-outline/15 shadow-2xl p-5 space-y-4 cursor-default ${
          sheetDrag.dragging
            ? "select-none"
            : "animate-in slide-in-from-bottom-6 duration-300"
        }`}
      >
        <div
          {...sheetDrag.dragProps(() => ({
            upClamp: 0,
            downClamp: HANDLE_DOWN_CLAMP,
            end: endDrag,
          }))}
          className="flex flex-col items-center -mb-1 touch-none select-none"
        >
          <div className="w-12 h-1.5 rounded-full bg-outline/20 mb-3" />

          <div className="w-full flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-2xl shrink-0">{habit ? habit.icon : "🎯"}</span>
              <div className="min-w-0">
                <h2 className="text-lg font-bold tracking-tight text-on-surface truncate">
                  {focusTitle}
                </h2>
                <p
                  className="text-[11px] font-mono"
                  style={habitColor ? { color: habitColor } : undefined}
                >
                  {habit
                    ? target > 0
                      ? `${target} ${habit.unit ?? "units"} / day`
                      : "No daily target yet"
                    : "Focus session · from your schedule"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onRequestEdit && (
                <button
                  type="button"
                  onClick={onRequestEdit}
                  className="h-9 px-3 rounded-full bg-surface-container-high flex items-center gap-1.5 text-xs font-bold text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                  title="Edit this habit"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit habit
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* D1/ADR 0009  -  block-entry connect control. The picker sheet itself
            lives with the planner (it owns the habit list); this only hands off. */}
        {block && onOpenConnect && (
          <button
            type="button"
            onClick={onOpenConnect}
            className="w-full rounded-2xl border border-outline/15 bg-surface-container-low px-4 py-2.5 flex items-center gap-2.5 text-left cursor-pointer hover:bg-surface-container-high transition-colors"
            title={isFree ? "Link a habit so this focus time counts toward it" : "Link this block to a different habit"}
          >
            <Link2 className="w-4 h-4 text-primary shrink-0" />
            <span className="text-xs text-on-surface min-w-0 truncate">
              {isFree ? (
                <>Connect to a habit  -  focus time will count toward it</>
              ) : (
                <>Connected: <span className="font-bold">{habit?.name}</span> · change</>
              )}
            </span>
          </button>
        )}

        {/* Mode toggle  -  for free sessions and time-unit habits with a target */}
        {(isFree || (factor !== null && target > 0)) && (
          <div className="flex items-center justify-center">
            <div className="inline-flex rounded-xl bg-surface-container-low border border-outline/10 p-1">
              <button
                type="button"
                onClick={() => changeMode("simple")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  sessionMode === "simple"
                    ? "bg-primary/15 text-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <Timer className="w-3.5 h-3.5" />
                Simple
              </button>
              <button
                type="button"
                onClick={() => changeMode("pomodoro")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  sessionMode === "pomodoro"
                    ? "bg-primary/15 text-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <Focus className="w-3.5 h-3.5" />
                Pomodoro
              </button>
            </div>
          </div>
        )}

        {isFree ? (
          /* Free block session (no habit linked): pure focus time , a count-up
             stopwatch or a Pomodoro. Nothing is written anywhere on stop/close. */
          sessionMode === "pomodoro" ? (
            <HabitSessionPomodoro
              habit={null}
              settings={pomodoroSettings}
              phaseElapsedMs={pomodoroPhaseElapsedMs(pomodoro, nowMs)}
              phase={pomodoro.phase}
              running={pomRunning}
              paused={!pomRunning && pomodoro.phaseElapsedMs > 0}
              bankedMinutes={pomodoro.bankedMinutes}
              targetMinutes={0}
              startPulse={startPulse}
              onToggle={handleToggle}
              onRestart={handleRestart}
              onEditPhaseDuration={handleEditPhaseDuration}
            />
          ) : (
            <HabitSessionTimer
              habit={null}
              targetMs={0}
              elapsedMs={elapsed}
              running={running}
              paused={!running && timer.accumulatedMs > 0}
              loggedValue={0}
              startPulse={startPulse}
              onToggle={handleToggle}
              onRestart={handleRestart}
            />
          )
        ) : habit ? (
          factor === null ? (
            <HabitSessionCounter
              habit={habit}
              target={target}
              value={currentValue}
              disabled={isFutureSelectedDate}
              blockedMessage="Cannot log habits for future dates"
              onSetValue={onSetValue}
            />
          ) : target > 0 ? (
          sessionMode === "pomodoro" ? (
            <HabitSessionPomodoro
              habit={habit}
              settings={pomodoroSettings}
              phaseElapsedMs={pomodoroPhaseElapsedMs(pomodoro, nowMs)}
              phase={pomodoro.phase}
              running={pomRunning}
              paused={!pomRunning && pomodoro.phaseElapsedMs > 0}
              bankedMinutes={pomodoro.bankedMinutes}
              targetMinutes={targetMinutes}
              startPulse={startPulse}
              onToggle={handleToggle}
              onRestart={handleRestart}
              onEditPhaseDuration={handleEditPhaseDuration}
            />
          ) : (
            <HabitSessionTimer
              habit={habit}
              targetMs={targetMs}
              elapsedMs={elapsed}
              running={running}
              paused={!running && timer.accumulatedMs > 0}
              loggedValue={currentValue}
              startPulse={startPulse}
              onToggle={handleToggle}
              onRestart={handleRestart}
            />
          )
        ) : (
          <div className="py-8 flex flex-col items-center gap-3 text-center">
            <p className="text-sm text-on-surface font-semibold">
              This habit has no daily target yet.
            </p>
            {onRequestEdit && (
              <button
                type="button"
                onClick={onRequestEdit}
                className="px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-bold cursor-pointer active:scale-95 transition-transform"
              >
                Set a target
              </button>
            )}
          </div>
        )
        ) : null}

        <p className="text-center text-[10px] font-mono text-on-surface-variant/70">
          {block
            ? "Tap the block's category icon anytime to come back here"
            : "Press and hold the habit card anytime to come back here"}
        </p>
      </div>
    </div>
  );
}
