import { create } from 'zustand';
import { db, type Habit, type HabitLog } from '../db';
import { v4 as uuidv4 } from 'uuid';
import { getLocalTodayStr, isHabitScheduledOnDate, getHabitColor } from '../utils/habit-colors';
import { addDays, normalizePauseDays, pauseUntil } from '../utils/habit-lifecycle';
import { isHabitComplete } from '../utils/habit-completion';
import { buildDaysDoneMap, countDaysDoneForHabit } from '../utils/compliance';
import { readHabitCache, writeHabitCache, clearHabitCache } from '../habit-cache';
import { triggerStreaksConfetti } from '../utils/confetti';
import { syncCurrentScheduleToNative } from '../utils/android-bridge';

/**
 * HD6: the phone's alarms read completion flags from the synced schedule, so a
 * habit ticked after the last push would otherwise still nag at its reminder
 * time. The bridge debounces, so a burst of edits costs one push.
 */
function refreshNativeReminders(date: string) {
  if (date === getLocalTodayStr()) void syncCurrentScheduleToNative();
}

interface HabitState {
  habits: Habit[];
  todayLogs: Record<string, HabitLog>; // habitId -> HabitLog
  historyLogs: Record<string, Record<string, boolean>>; // habitId -> date -> completed boolean
  historyValues: Record<string, Record<string, number>>; // habitId -> date -> logged value (counted habits)
  /**
   * `habitId` -> ISO timestamp of that habit's most recent COMPLETED log.
   *
   * Built from the database rows, never from `todayLogs`. The store's `todayLogs`
   * cannot be trusted for a time: when that slice is rebuilt from `historyLogs`
   * after a date rollover, `loggedAt` is fabricated as `new Date().toISOString()`,
   * so reading a clock time from it would report "Today at 2:04 AM" for something
   * completed at 8:15 that morning.
   *
   * User-scoped and date-independent -- it describes the habit, not the selected
   * day -- so the early-return paths in `fetchHabits` deliberately leave it alone
   * rather than recomputing it on every date change.
   */
  lastCompletedAt: Record<string, string>;
  /**
   * `habitId` -> days done: the number of days the habit was scheduled for
   * and was completed on. Derived from `historyLogs`/`historyValues` on every
   * write, never incremented (ADR 0005), so it replaces `currentStreak` for
   * every web surface and cannot drift the way `BUG-15` did.
   */
  daysDoneByHabit: Record<string, number>;
  /** Date that `todayLogs` was captured for; '' when unknown. */
  todayLogsDate: string;
  /** User whose data the store currently holds; '' until first successful load. */
  loadedUserId: string;
  loading: boolean;
  hydrateFromCache: (userId: string, date: string) => void;
  fetchHabits: (
    userId: string,
    date: string,
    options?: { force?: boolean },
  ) => Promise<void>;
  addHabit: (habit: Omit<Habit, 'id' | 'createdAt' | 'currentStreak' | 'longestStreak' | 'totalCompletions'>) => Promise<Habit>;
  updateHabit: (id: string, updates: Partial<Habit>) => Promise<void>;
  toggleHabitLog: (userId: string, habitId: string, date: string) => Promise<boolean>;
  setHabitLogValue: (userId: string, habitId: string, date: string, value: number) => Promise<void>;
  /** Record (or clear) a slip for an `avoid` habit on `date`. No-op for other types. */
  markHabitSlip: (userId: string, habitId: string, date: string, slipped: boolean) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;
  /** B13: dated-window pause; `days` is validated (int 1..30) , invalid input is a no-op. */
  pauseHabit: (id: string, days: number) => Promise<void>;
  /** B13: end a pause now; the window is CLAMPED to yesterday so past paused days stay exempt in history (ADR 0006). */
  resumeHabit: (id: string) => Promise<void>;
  /** B13: bring an archived habit back; the caller refetches with force afterwards. */
  restoreHabit: (id: string) => Promise<void>;
  /** B13: true delete , removes the habit AND its logs (the only destructive path). */
  destroyHabit: (id: string) => Promise<void>;
  /** B13: archived rows, newest first. Read-only for the UI; never mutates `habits`. */
  fetchArchivedHabits: (userId: string) => Promise<Habit[]>;
  clearAllHabits: (userId: string) => Promise<void>;
}

export const useHabitStore = create<HabitState>((set, get) => ({
  habits: [],
  todayLogs: {},
  historyLogs: {},
  historyValues: {},
  lastCompletedAt: {},
  daysDoneByHabit: {},
  todayLogsDate: "",
  loadedUserId: "",
  // Starts LOADING, not idle. Before the first fetch resolves there are no
  // habits and no logs, and a date strip rendering that empty store would
  // paint a confidently wrong "0/0" (and a "Rest Day" dot) that flips a moment
  // later. Consumers treat `loading` as "nothing is known yet" and show a
  // neutral placeholder instead. No consumer existed for this flag before.
  loading: true,

  /**
   * Seeds the store from the synchronous localStorage mirror, so the very first
   * render already has real values instead of an empty store. `loading` is left
   * TRUE: the mirror is last-known-good, not current, so consumers must keep
   * showing their "unknown yet" treatment until fetchHabits (the authoritative
   * IndexedDB read) lands and clears the flag.
   */
  hydrateFromCache: (userId: string, date: string) => {
    if (get().habits.length > 0) return; // real data already present
    const cached = readHabitCache(userId);
    if (!cached) return;
    // `todayLogs` belongs to the day it was captured on. Habits and history are
    // date-independent and always safe to reuse; the day-scoped slice is only
    // reused when it is the day actually being asked for, otherwise reusing it
    // would attribute yesterday's completions to today.
    const todayLogsUsable = cached.capturedDate === date;
    const historyValues =
      cached.historyValues && typeof cached.historyValues === "object" ? cached.historyValues : {};
    set({
      habits: cached.habits,
      historyLogs: cached.historyLogs,
      historyValues,
      daysDoneByHabit: buildDaysDoneMap(cached.habits, cached.historyLogs, historyValues),
      todayLogs: todayLogsUsable ? cached.todayLogs : {},
      todayLogsDate: todayLogsUsable ? cached.capturedDate : "",
    });
  },

  /**
   * Reads habits + logs from IndexedDB and refreshes the store.
   *
   * By DEFAULT this is a no-op when the store already holds this user's data,
   * because the store is a module-level singleton that outlives route changes:
   * the data is already correct and re-reading it only costs a flash. Callers
   * that just MUTATED the database pass `force: true` to demand a re-read.
   *
   * This is what makes a page switch instant. Previously every mount of the
   * planner and the habits page ran a fresh IndexedDB query, so moving between
   * them visibly emptied and refilled the data.
   *
   * `date` is only the day whose logs land in `todayLogs`; `historyLogs` always
   * carries every day, so a different `date` alone does not require a re-read
   * unless `todayLogs` is actually consulted for that day.
   */
  fetchHabits: async (userId, date, options) => {
    const force = options?.force === true;

    if (!force) {
      const state = get();
      const alreadyHaveThisUser = state.loadedUserId === userId;
      const todayLogsUsable = state.todayLogsDate === date;
      // Habits and history are date-independent. todayLogs is the only
      // date-scoped slice, so it must match before we can call this satisfied.
      if (alreadyHaveThisUser && todayLogsUsable) return;
      // Same user, but todayLogs belongs to another day. Rebuild just that
      // slice from historyLogs, which already holds every day -- no database
      // read needed, because historyLogs is the complete record.
      if (alreadyHaveThisUser) {
        const rebuilt: Record<string, HabitLog> = {};
        for (const habit of get().habits) {
          const done = get().historyLogs[habit.id]?.[date];
          if (done === undefined) continue;
          rebuilt[habit.id] = {
            id: `${habit.id}:${date}`,
            habitId: habit.id,
            userId,
            date,
            completed: done,
            loggedAt: new Date().toISOString(),
          };
        }
        set({ todayLogs: rebuilt, todayLogsDate: date });
        return;
      }
    }

    // Seed from the mirror first so a fast synchronous paint is possible even
    // though IndexedDB reads are async. IndexedDB below remains authoritative.
    get().hydrateFromCache(userId, date);
    set({ loading: true });
    const habits = await db.habits
      .where('userId')
      .equals(userId)
      .filter(h => !h.archivedAt)
      .toArray();

    // No fallback: a user with no habits should see an empty list, not another
    // user's (or stale) habits. The previous fallback leaked habits across
    // profiles whenever the current user's list was empty.

    const allUserLogs = await db.habitLogs
      .where('userId')
      .equals(userId)
      .toArray();

const logsMap: Record<string, HabitLog> = {};
const historyMap: Record<string, Record<string, boolean>> = {};
const valuesMap: Record<string, Record<string, number>> = {};

    // M7: the most recent real completion per habit, folded in here because
    // `allUserLogs` is already in hand -- this costs no extra query.
    //
    // String comparison is safe here because `loggedAt` is an ISO-8601 UTC
    // timestamp from `toISOString()`, and that format sorts lexicographically in
    // chronological order. Comparing as Date objects 500 rows at a time would be
    // correct too, but strictly more work for an identical result.
    const lastCompleted: Record<string, string> = {};

    allUserLogs.forEach(l => {
      if (!l.completed) return;
      const previous = lastCompleted[l.habitId];
      if (previous === undefined || l.loggedAt > previous) {
        lastCompleted[l.habitId] = l.loggedAt;
      }
    });

    allUserLogs.forEach(l => {
      if (l.date === date) {
        logsMap[l.habitId] = l;
      }
      if (!historyMap[l.habitId]) {
        historyMap[l.habitId] = {};
      }
      historyMap[l.habitId][l.date] = l.completed;
      if (typeof l.value === "number") {
        if (!valuesMap[l.habitId]) valuesMap[l.habitId] = {};
        valuesMap[l.habitId][l.date] = l.value;
      }
    });

    set({ habits, todayLogs: logsMap, historyLogs: historyMap, historyValues: valuesMap, daysDoneByHabit: buildDaysDoneMap(habits, historyMap, valuesMap), lastCompletedAt: lastCompleted, todayLogsDate: date, loadedUserId: userId, loading: false });

    // Mirror the authoritative read so the next cold load can paint instantly.
    // `logsMap` is by construction the logs for `date`, and it is stored under
    // `capturedDate`, so hydrateFromCache can tell whether it applies.
    writeHabitCache(userId, {
      capturedDate: date,
      habits,
      todayLogs: logsMap,
      historyLogs: historyMap,
      historyValues: valuesMap,
    });
  },

  addHabit: async (habitData) => {
    const newHabit: Habit = {
      ...habitData,
      id: uuidv4(),
      currentStreak: 0,
      longestStreak: 0,
      totalCompletions: 0,
      createdAt: new Date().toISOString()
    };
    await db.habits.add(newHabit);
    set((state) => ({ habits: [...state.habits, newHabit] }));
    return newHabit;
  },

  updateHabit: async (id, updates) => {
    await db.habits.update(id, updates);
    set((state) => ({
      habits: state.habits.map((h) => (h.id === id ? { ...h, ...updates } : h)),
    }));
    refreshNativeReminders(getLocalTodayStr());
  },

  toggleHabitLog: async (userId, habitId, date) => {
    const existingLogs = await db.habitLogs
      .where('[habitId+date]')
      .equals([habitId, date])
      .toArray();
    const existingLog = existingLogs[0];
    const habit = await db.habits.get(habitId);

    // A counted habit logs a number toward its target; completed is derived
    // from value >= target via isHabitComplete, never toggled directly.
    const type = habit?.type ?? "simple";
    const counted = type === "counted";
    const isAvoid = type === "avoid";
    const target = counted ? habit?.targetValue : undefined;
    const currentValue = counted ? (typeof existingLog?.value === "number" ? existingLog.value : 0) : 0;
    const subject = counted && habit ? { type: "counted" as const, targetValue: target } : { type: "simple" as const };
    const wasCompleted = counted && habit ? isHabitComplete(subject, existingLog) : Boolean(existingLog?.completed);

    let isCompleted: boolean;
    let value: number | undefined;
    if (counted) {
      // Tap moves toward completion: increment unless already done (then undo one).
      const next = wasCompleted ? Math.max(0, currentValue - 1) : currentValue + 1;
      value = next;
      isCompleted = typeof target === "number" && Number.isFinite(target) && target > 0 ? next >= target : false;
    } else {
      isCompleted = !wasCompleted;
      // A hand-toggled `avoid` day is CLEAN (value 0), never a slip: a slip is only
      // ever recorded through `markHabitSlip`, so the ring can always undo one.
      if (isAvoid) value = 0;
    }

    const becameCompleted = isCompleted && !wasCompleted;

    if (existingLog) {
      await db.habitLogs.update(existingLog.id, {
        completed: isCompleted,
        ...(counted || isAvoid ? { value } : {}),
        loggedAt: new Date().toISOString()
      });
    } else {
      const newLog: HabitLog = {
        id: uuidv4(),
        habitId,
        userId,
        date,
        completed: isCompleted,
        ...(counted || isAvoid ? { value } : {}),
        loggedAt: new Date().toISOString()
      };
      await db.habitLogs.add(newLog);
    }

    const todayStr = getLocalTodayStr();

    set((state) => {
      const updatedToday = { ...state.todayLogs };
      if (date === todayStr) {
        if (existingLog) {
          updatedToday[habitId] = { ...existingLog, completed: isCompleted, ...(counted || isAvoid ? { value } : {}) };
        } else {
          updatedToday[habitId] = {
            id: uuidv4(),
            habitId,
            userId,
            date,
            completed: isCompleted,
            ...(counted || isAvoid ? { value } : {}),
            loggedAt: new Date().toISOString()
          };
        }
      }

      const updatedHistory = { ...state.historyLogs };
      if (!updatedHistory[habitId]) {
        updatedHistory[habitId] = {};
      }
      updatedHistory[habitId] = {
        ...updatedHistory[habitId],
        [date]: isCompleted,
      };

      const updatedValues = { ...state.historyValues };
      if (counted || isAvoid) {
        if (!updatedValues[habitId]) updatedValues[habitId] = {};
        updatedValues[habitId] = { ...updatedValues[habitId], [date]: value ?? 0 };
      }

      return {
        todayLogs: updatedToday,
        historyLogs: updatedHistory,
        historyValues: updatedValues,
        daysDoneByHabit: {
          ...state.daysDoneByHabit,
          ...(habit
            ? { [habitId]: countDaysDoneForHabit(habit, updatedHistory[habitId] ?? {}, updatedValues[habitId] ?? {}) }
            : {}),
        },
      };
    });

    // Retained for the native wallpaper payload only (ADR 0005): every web
    // surface reads the derived `daysDoneByHabit` instead. The arithmetic is kept
    // because the Kotlin side still consumes `currentStreak`; removing it is part
    // of the pending native move, not this change.
    //
    // A day counts toward the streak only when it is genuinely complete (value
    // >= target for counted), so a counted habit at 3 of 20 never inflates the
    // streak -- that is the BUG-5 class of defect. Streaks only move on TODAY's
    // toggle: completing or un-completing a past day must not bump or drop the
    // streak (BUG-15). That rule still matters while the phone reads this field.
    if (habit) {
      const becameIncomplete = !isCompleted && wasCompleted;
      const newTotal = becameCompleted ? habit.totalCompletions + 1 : becameIncomplete ? Math.max(0, habit.totalCompletions - 1) : habit.totalCompletions;
      const isToday = date === getLocalTodayStr();
      const newStreak = isToday
        ? (becameCompleted ? habit.currentStreak + 1 : becameIncomplete ? Math.max(0, habit.currentStreak - 1) : habit.currentStreak)
        : habit.currentStreak;
      const newLongest = Math.max(habit.longestStreak, newStreak);
      
      await db.habits.update(habitId, {
        totalCompletions: newTotal,
        currentStreak: newStreak,
        longestStreak: newLongest
      });

      set((state) => ({
        habits: state.habits.map(h => h.id === habitId ? {
          ...h,
          totalCompletions: newTotal,
          currentStreak: newStreak,
          longestStreak: newLongest
        } : h)
      }));
    }

    refreshNativeReminders(date);
    return isCompleted;
  },

  setHabitLogValue: async (userId, habitId, date, value) => {
    const habit = await db.habits.get(habitId);
    if (!habit) return;

    const existingLogs = await db.habitLogs
      .where('[habitId+date]')
      .equals([habitId, date])
      .toArray();
    const existingLog = existingLogs[0];

    const counted = (habit.type ?? "simple") === "counted";
    const target = counted ? habit.targetValue : undefined;
    const wasCompleted = counted ? isHabitComplete({ type: "counted", targetValue: target }, existingLog) : Boolean(existingLog?.completed);
    const isCompleted = counted
      ? (typeof target === "number" && Number.isFinite(target) && target > 0 ? value >= target : false)
      : value > 0;

    const becameCompleted = isCompleted && !wasCompleted;

    if (existingLog) {
      await db.habitLogs.update(existingLog.id, {
        completed: isCompleted,
        ...(counted ? { value } : {}),
        loggedAt: new Date().toISOString()
      });
    } else if (value > 0 || !counted) {
      const newLog: HabitLog = {
        id: uuidv4(),
        habitId,
        userId,
        date,
        completed: isCompleted,
        ...(counted ? { value } : {}),
        loggedAt: new Date().toISOString()
      };
      await db.habitLogs.add(newLog);
    }

    const todayStr = getLocalTodayStr();

    set((state) => {
      const updatedToday = { ...state.todayLogs };
      if (date === todayStr) {
        if (existingLog) {
          updatedToday[habitId] = { ...existingLog, completed: isCompleted, ...(counted ? { value } : {}) };
        } else if (value > 0 || !counted) {
          updatedToday[habitId] = {
            id: uuidv4(),
            habitId,
            userId,
            date,
            completed: isCompleted,
            ...(counted ? { value } : {}),
            loggedAt: new Date().toISOString()
          };
        }
      }

      const updatedHistory = { ...state.historyLogs };
      if (!updatedHistory[habitId]) {
        updatedHistory[habitId] = {};
      }
      updatedHistory[habitId] = {
        ...updatedHistory[habitId],
        [date]: isCompleted,
      };

      const updatedValues = { ...state.historyValues };
      if (counted) {
        if (!updatedValues[habitId]) updatedValues[habitId] = {};
        updatedValues[habitId] = { ...updatedValues[habitId], [date]: value ?? 0 };
      }

      return {
        todayLogs: updatedToday,
        historyLogs: updatedHistory,
        historyValues: updatedValues,
        daysDoneByHabit: {
          ...state.daysDoneByHabit,
          ...(habit
            ? { [habitId]: countDaysDoneForHabit(habit, updatedHistory[habitId] ?? {}, updatedValues[habitId] ?? {}) }
            : {}),
        },
      };
    });

    // Update streak based on isCompleted transition. Only TODAY's transition
    // moves the streak; past-day changes leave it alone (BUG-15).
    if (habit) {
      const becameIncomplete = !isCompleted && wasCompleted;
      const newTotal = becameCompleted ? habit.totalCompletions + 1 : becameIncomplete ? Math.max(0, habit.totalCompletions - 1) : habit.totalCompletions;
      const isToday = date === todayStr;
      const newStreak = isToday
        ? (becameCompleted ? habit.currentStreak + 1 : becameIncomplete ? Math.max(0, habit.currentStreak - 1) : habit.currentStreak)
        : habit.currentStreak;
      const newLongest = Math.max(habit.longestStreak, newStreak);
      
      await db.habits.update(habitId, {
        totalCompletions: newTotal,
        currentStreak: newStreak,
        longestStreak: newLongest
      });

      if (becameCompleted) {
        triggerStreaksConfetti(undefined, undefined, getHabitColor(habit));
      }

      set((state) => ({
        habits: state.habits.map(h => h.id === habitId ? {
          ...h,
          totalCompletions: newTotal,
          currentStreak: newStreak,
          longestStreak: newLongest
        } : h)
      }));
    }
    refreshNativeReminders(date);
  },

  markHabitSlip: async (userId, habitId, date, slipped) => {
    const habit = await db.habits.get(habitId);
    // Only a quit habit has a slip state. Anything else is a caller bug, not a write.
    if (!habit || (habit.type ?? "simple") !== "avoid") return;

    const existingLogs = await db.habitLogs
      .where('[habitId+date]')
      .equals([habitId, date])
      .toArray();
    const existingLog = existingLogs[0];

    // A slip is `completed: false` with `value: 1`; clean is `completed: true`,
    // `value: 0`. Keeping the slip in `value` puts it on the same `historyValues`
    // map every per-date reader already uses -- see `HabitLog.value` in db.ts.
    const wasSlipped = typeof existingLog?.value === "number" && existingLog.value >= 1;
    const wasClean = Boolean(existingLog?.completed) && !wasSlipped;
    const completed = !slipped;
    const value = slipped ? 1 : 0;
    const loggedAt = new Date().toISOString();

    const becameClean = !slipped && !wasClean;

    if (existingLog) {
      await db.habitLogs.update(existingLog.id, { completed, value, loggedAt });
    } else {
      await db.habitLogs.add({ id: uuidv4(), habitId, userId, date, completed, value, loggedAt });
    }

    const todayStr = getLocalTodayStr();

    set((state) => {
      const updatedToday = { ...state.todayLogs };
      if (date === todayStr) {
        updatedToday[habitId] = existingLog
          ? { ...existingLog, completed, value, loggedAt }
          : { id: uuidv4(), habitId, userId, date, completed, value, loggedAt };
      }

      const updatedHistory = { ...state.historyLogs };
      if (!updatedHistory[habitId]) updatedHistory[habitId] = {};
      updatedHistory[habitId] = { ...updatedHistory[habitId], [date]: completed };

      const updatedValues = { ...state.historyValues };
      if (!updatedValues[habitId]) updatedValues[habitId] = {};
      updatedValues[habitId] = { ...updatedValues[habitId], [date]: value };

      return { todayLogs: updatedToday, historyLogs: updatedHistory, historyValues: updatedValues, daysDoneByHabit: { ...state.daysDoneByHabit, ...(habit ? { [habitId]: countDaysDoneForHabit(habit, updatedHistory[habitId] ?? {}, updatedValues[habitId] ?? {}) } : {}) } };
    });

    // Only today moves the clean-day run, the rule the rest of the store follows
    // (BUG-15). A slip ends the run; clearing one starts a fresh single clean day.
    if (date === todayStr) {
      const becameSlipped = slipped && wasClean;
      const totalCompletions = becameClean
        ? habit.totalCompletions + 1
        : becameSlipped
        ? Math.max(0, habit.totalCompletions - 1)
        : habit.totalCompletions;
      const currentStreak = becameClean
        ? habit.currentStreak + 1
        : becameSlipped
        ? 0
        : habit.currentStreak;
      if (totalCompletions !== habit.totalCompletions || currentStreak !== habit.currentStreak) {
        const longestStreak = Math.max(habit.longestStreak, currentStreak);
        await db.habits.update(habitId, { totalCompletions, currentStreak, longestStreak });
        set((state) => ({
          habits: state.habits.map((h) =>
            h.id === habitId ? { ...h, totalCompletions, currentStreak, longestStreak } : h
          ),
        }));
      }
    }
    refreshNativeReminders(date);
  },

  deleteHabit: async (id) => {
    await db.habits.update(id, { archivedAt: new Date().toISOString() });
    set((state) => ({
      habits: state.habits.filter(h => h.id !== id)
    }));
    refreshNativeReminders(getLocalTodayStr());
  },

  pauseHabit: async (id, days) => {
    const length = normalizePauseDays(days);
    if (length === null) return; // trust boundary: only valid windows are written
    const today = getLocalTodayStr();
    // `days` counts today itself: a 3-day pause exempts today..today+2, so the
    // stored window ENDS at today + (days - 1) and the "Paused · N days left"
    // chip reads the number the user chose (pauseDaysLeft is inclusive).
    const updates: Partial<Habit> = {
      pausedFrom: today,
      pausedUntil: pauseUntil(today, length - 1),
    };
    await db.habits.update(id, updates);
    set((state) => ({
      habits: state.habits.map((h) => (h.id === id ? { ...h, ...updates } : h)),
    }));
    refreshNativeReminders(getLocalTodayStr());
  },

  resumeHabit: async (id) => {
    const today = getLocalTodayStr();
    const yesterday = addDays(today, -1);
    const habit = get().habits.find((h) => h.id === id);
    // Preserve the window it actually paused within, clamped to yesterday: past
    // paused days stay exempt in every derived report instead of reading as
    // "missed" (ADR 0006). A window that never covered yesterday is erased.
    if (habit?.pausedFrom && habit.pausedFrom <= yesterday) {
      await db.habits.update(id, { pausedUntil: yesterday });
      set((state) => ({
        habits: state.habits.map((h) =>
          h.id === id ? { ...h, pausedUntil: yesterday } : h
        ),
      }));
    } else {
      await db.habits.update(id, { pausedFrom: undefined, pausedUntil: undefined });
      set((state) => ({
        habits: state.habits.map((h) =>
          h.id === id ? { ...h, pausedFrom: undefined, pausedUntil: undefined } : h
        ),
      }));
    }
    refreshNativeReminders(today);
  },

  restoreHabit: async (id) => {
    const row = await db.habits.get(id);
    await db.habits.update(id, { archivedAt: undefined });
    // No in-memory insert: the caller refetches with force so the store, the
    // order and the logs come back from the db in one authoritative read.
    // The mirror is dropped too , restore now happens OFF the habits page
    // (profile), so on top of it the next cold load could paint the habit as
    // still archived (the cache is not date-validated for the habits list).
    if (row?.userId) clearHabitCache(row.userId);
  },

  destroyHabit: async (id) => {
    const row = await db.habits.get(id);
    await db.habitLogs.where('habitId').equals(id).delete();
    await db.habits.delete(id);
    if (row?.userId) clearHabitCache(row.userId); // a destroyed habit must never paint from the mirror
    set((state) => ({
      habits: state.habits.filter(h => h.id !== id),
    }));
  },

  fetchArchivedHabits: async (userId) => {
    const all = await db.habits.where('userId').equals(userId).toArray();
    return all
      .filter((h) => Boolean(h.archivedAt))
      .sort((a, b) => (b.archivedAt ?? "").localeCompare(a.archivedAt ?? ""));
  },

  clearAllHabits: async (userId) => {
    const habits = await db.habits.where('userId').equals(userId).toArray();
    for (const h of habits) {
      await db.habits.update(h.id, { archivedAt: new Date().toISOString() });
    }
    // The mirror must go too, otherwise the next cold load restores the habits
    // that were just archived.
    clearHabitCache(userId);
    set({ habits: [], historyLogs: {}, historyValues: {}, daysDoneByHabit: {}, todayLogs: {}, todayLogsDate: "", loadedUserId: "" });
  }
}));
