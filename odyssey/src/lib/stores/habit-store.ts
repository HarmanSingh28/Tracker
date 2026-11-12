import { create } from 'zustand';
import { db, type Habit, type HabitLog } from '../db';
import { v4 as uuidv4 } from 'uuid';
import { getLocalTodayStr, isHabitScheduledOnDate, getHabitColor } from '../utils/habit-colors';
import { addDays, normalizePauseDays, pauseUntil } from '../utils/habit-lifecycle';
import { isHabitComplete } from '../utils/habit-completion';
import { buildDaysDoneMap, countDaysDoneForHabit } from '../utils/compliance';
import { readHabitCache, writeHabitCache, clearHabitCache } from '../habit-cache';
import { triggerStreaksConfetti } from '../utils/confetti';
import {
  DIAMONDS_PER_COMPLETION,
  XP_PER_COMPLETION,
  advanceStreakForSettlement,
  computeDayReward,
  frogBonusXp,
  isPerfectDay,
  keystoneBonusXp,
} from '../utils/reward-rules';
import { isFrogBonusWindow, todaysFrogHabit } from '../utils/frog';

/**
 * Reward rates live in `lib/utils/reward-rules.ts` and are re-exported here so
 * existing importers keep working. Named constants per ADR 0001 section 7 -- the
 * values are not a settled product decision and must never be inlined at a call
 * site.
 */
export { XP_PER_COMPLETION, DIAMONDS_PER_COMPLETION };

/**
 * The bonuses a completion earns right now (S19/S21).
 *
 * Captured on the log because the reward is paid when the day ends: by then the
 * clock has moved and the keystone may have changed. Returns zeros when the
 * habit did not just become complete.
 */
async function earnedCompletionBonuses(
  userId: string,
  habitId: string,
  date: string,
  becameCompleted: boolean
): Promise<{ keystone: number; frog: number }> {
  if (!becameCompleted) return { keystone: 0, frog: 0 };

  const profile = await db.profiles.get(userId);
  const keystone = profile?.keystoneHabitId === habitId ? keystoneBonusXp() : 0;

  let frog = 0;
  if (date === getLocalTodayStr() && isFrogBonusWindow(new Date())) {
    const habits = await db.habits.where('userId').equals(userId).toArray();
    if (todaysFrogHabit(habits, date)?.id === habitId) frog = frogBonusXp();
  }

  return { keystone, frog };
}

/**
 * Which captured fields to write. Re-completing recaptures, un-completing
 * clears (the bonus was for a completion that no longer exists), and any other
 * write leaves what was already captured untouched.
 */
function bonusFields(
  becameCompleted: boolean,
  isCompleted: boolean,
  keystone: number,
  frog: number,
  hasExistingLog: boolean
): Partial<Pick<HabitLog, 'keystoneBonusXp' | 'frogBonusXp'>> {
  if (becameCompleted) return { keystoneBonusXp: keystone, frogBonusXp: frog };
  if (!isCompleted && hasExistingLog) return { keystoneBonusXp: 0, frogBonusXp: 0 };
  return {};
}

export interface TemporaryWallet {
  /**
   * Days that have ended, carry at least one earned completion, and have not
   * been settled yet. Normally empty: settlement runs automatically on rollover.
   * It is non-empty only when the app was closed across a day boundary and the
   * settlement has not run yet.
   */
  unclaimedDays: Array<{
    date: string;
    completedCount: number;
    xp: number;
    diamonds: number;
    perfectBonusXp: number;
    /** Captured keystone + frog XP included in `xp` (S19/S21). */
    bonusXp: number;
  }>;
  totalXp: number;
  totalDiamonds: number;
  todayAccruedXp: number;
  todayAccruedDiamonds: number;
  /** The perfect-day bonus included in `todayAccruedXp`, for labelling it. */
  todayPerfectBonusXp: number;
  /** True when today has at least one due habit and all of them are done. */
  todayPerfect: boolean;
}

export interface SettlementResult {
  settledDays: number;
  xp: number;
  diamonds: number;
  /** True when work was actually done -- lets a caller avoid a spurious toast. */
  didSettle: boolean;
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
  temporaryWallet: TemporaryWallet;
  hydrateFromCache: (userId: string, date: string) => void;
  fetchHabits: (
    userId: string,
    date: string,
    options?: { force?: boolean },
  ) => Promise<void>;
  fetchTemporaryWallet: (userId: string) => Promise<void>;
  claimTemporaryWallet: (userId: string) => Promise<{ claimedXp: number; claimedDiamonds: number }>;
  /**
   * Pays every unsettled day that has ended into the profile, then empties the
   * wallet. Safe to call repeatedly -- the settlement ledger is keyed by
   * `userId:date`, so a day can only ever be paid once (ADR 0002).
   */
  settleElapsedRewards: (userId: string) => Promise<SettlementResult>;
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

const initialWallet: TemporaryWallet = {
  unclaimedDays: [],
  totalXp: 0,
  totalDiamonds: 0,
  todayAccruedXp: 0,
  todayAccruedDiamonds: 0,
  todayPerfectBonusXp: 0,
  todayPerfect: false,
};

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
  temporaryWallet: initialWallet,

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

    await get().fetchTemporaryWallet(userId);
  },

  /**
   * Recomputes the Temporary Wallet from habit logs.
   *
   * IMPORTANT: `today` is resolved internally via getLocalTodayStr() and is
   * deliberately NOT a parameter. The wallet is anchored to the real current
   * date, so switching the date being viewed in the UI can never move it.
   *
   * A day earns a reward only when every one of these holds:
   *   - the habit was completed that day (l.completed)
   *   - the habit was SCHEDULED for that day (ADR 0001 section 6.2)
   *   - the day has ended (d < today), so today's figure is shown separately
   *     as an accrual and is not yet claimable
   *
   * Unscheduled completions are worth nothing -- otherwise a once-a-week habit
   * marked done on all seven days would earn seven days of rewards.
   *
   * Settlement is read from the `rewardSettlements` table, not localStorage:
   * browser storage is not a system of record (ADR 0001 section 4, defect 7.1).
   */
  fetchTemporaryWallet: async (userId) => {
    const today = getLocalTodayStr();

    const allLogs = await db.habitLogs
      .where('userId')
      .equals(userId)
      .filter(l => l.completed)
      .toArray();

    // Count only completions of habits that were actually due that day.
    // Read habits from the database rather than store state: the wallet is
    // called from several places (including settlement) and must not silently
    // drop rewards when it runs before fetchHabits has populated `habits`.
    const allHabits = await db.habits.toArray();
    const habitsById = new Map(allHabits.map(h => [h.id, h]));
    const countsByDate: Record<string, number> = {};
    const completedIdsByDate: Record<string, Set<string>> = {};
    // S19/S21: bonuses were captured on the log at completion time, so summing
    // them here cannot be moved by a later edit or a changed keystone.
    const bonusXpByDate: Record<string, number> = {};
    allLogs.forEach(l => {
      const habit = habitsById.get(l.habitId);
      if (!habit) return; // habit hard-deleted -> cannot verify it was due
      if (!isHabitScheduledOnDate(habit, l.date)) return; // ADR 0001 section 6.2
      countsByDate[l.date] = (countsByDate[l.date] || 0) + 1;
      if (!completedIdsByDate[l.date]) completedIdsByDate[l.date] = new Set();
      completedIdsByDate[l.date].add(l.habitId);
      bonusXpByDate[l.date] =
        (bonusXpByDate[l.date] || 0) + (l.keystoneBonusXp ?? 0) + (l.frogBonusXp ?? 0);
    });

    const settledRows = await db.rewardSettlements.where('userId').equals(userId).toArray();
    const settledDates = new Set(settledRows.map(r => r.date));

    const unclaimedDays: TemporaryWallet['unclaimedDays'] = [];
    Object.keys(countsByDate).forEach(d => {
      if (d < today && !settledDates.has(d)) {
        const count = countsByDate[d];
        if (count > 0) {
          const perfect = isPerfectDay(allHabits, d, completedIdsByDate[d]);
          unclaimedDays.push({
            date: d,
            completedCount: count,
            ...computeDayReward(count, perfect, bonusXpByDate[d] || 0),
          });
        }
      }
    });

    // Sort so the wallet reads chronologically and the streak rule sees a stable
    // order. Object key order on a YYYY-MM-DD record happens to be sorted, but
    // relying on that is a JS detail, not a guarantee.
    unclaimedDays.sort((a, b) => a.date.localeCompare(b.date));

    const todayCount = countsByDate[today] || 0;
    const todayPerfect = isPerfectDay(allHabits, today, completedIdsByDate[today] || new Set());
    const todayReward = computeDayReward(todayCount, todayPerfect, bonusXpByDate[today] || 0);

    const totalXp = unclaimedDays.reduce((sum, d) => sum + d.xp, 0);
    const totalDiamonds = unclaimedDays.reduce((sum, d) => sum + d.diamonds, 0);

    set({
      temporaryWallet: {
        unclaimedDays,
        totalXp,
        totalDiamonds,
        todayAccruedXp: todayReward.xp,
        todayAccruedDiamonds: todayReward.diamonds,
        todayPerfectBonusXp: todayReward.perfectBonusXp,
        todayPerfect,
      }
    });
  },

  /**
   * Pays every ended-but-unsettled day into the profile, then empties the vault.
   *
   * Runs on rollover (see the habits screen's date-change detector) and on app
   * resume. It is NOT a manual claim and has no button: the old explicit claim
   * existed only because the wallet had no automatic trigger, and it is what
   * ADR 0001 section 4 was written about.
   *
   * Idempotent. `rewardSettlements.id` is `${userId}:${date}`, so a second run
   * hits a constraint error and skips that day rather than paying twice
   * (defect 7.2). A crash mid-transaction rolls the whole batch back, because
   * the ledger write and the profile write share one Dexie transaction.
   */
  settleElapsedRewards: async (userId) => {
    // No local `today` here: the day boundary is resolved inside
    // fetchTemporaryWallet (which anchors on getLocalTodayStr() and takes no date
    // parameter, so no caller can move it -- ADR 0001 section 7.3). Deriving the
    // list there means settlement cannot disagree with the wallet about which days
    // have ended.

    // Read the wallet first: it is the derived, schedule-aware view of what is
    // owed. Recomputing here instead of trusting stored state keeps one source of
    // truth (rule 5.3 #1).
    await get().fetchTemporaryWallet(userId);
    const { unclaimedDays } = get().temporaryWallet;

    if (unclaimedDays.length === 0) {
      return { settledDays: 0, xp: 0, diamonds: 0, didSettle: false };
    }

    const { useUserStore } = await import('./user-store');
    const uStore = useUserStore.getState();
    const profile = await db.profiles.get(userId);

    let xp = 0;
    let diamonds = 0;
    const settledDates: string[] = [];
    const now = new Date().toISOString();

    // One transaction across both tables: either the payout and its record both
    // land, or neither does. This is the fix for defect 7.2, where the balance
    // was written before the claim record and a crash between them paid twice.
    await db.transaction('rw', [db.rewardSettlements, db.profiles], async () => {
      for (const day of unclaimedDays) {
        // `add` on a deterministic primary key throws if the day is already
        // recorded. Treat that as "already settled", not as an error.
        try {
          await db.rewardSettlements.add({
            id: `${userId}:${day.date}`,
            userId,
            date: day.date,
            completedCount: day.completedCount,
            xp: day.xp,
            diamonds: day.diamonds,
            perfectBonusXp: day.perfectBonusXp,
            bonusXp: day.bonusXp,
            settledAt: now,
          });
        } catch (e) {
          if (e instanceof Error && e.name === 'ConstraintError') continue;
          throw e;
        }
        xp += day.xp;
        diamonds += day.diamonds;
        settledDates.push(day.date);
      }

      if ((xp > 0 || diamonds > 0) && profile) {
        const currentXp = typeof profile.xp === 'number' ? profile.xp : 0;
        const newXp = currentXp + xp;

        // ADR 0001 section 5: streak advances by an explicit consecutive-day
        // rule, never by the number of days settled.
        //
        // Retained for the native wallpaper payload only (ADR 0005). No web
        // surface reads this any more -- the app-wide "days done" counter is
        // derived from `scheduleBlocks` in the user store. Removing the streak
        // from settlement belongs to the pending native move.
        const newStreak = advanceStreakForSettlement(settledDates, profile.streak || 0);

        await db.profiles.update(userId, {
          xp: newXp,
          // Same flat curve the rest of the app uses; see ADR 0001 section 2.7.
          level: Math.floor(newXp / 500) + 1,
          diamonds: (typeof profile.diamonds === 'number' ? profile.diamonds : 0) + diamonds,
          streak: newStreak,
          highestStreak: Math.max(newStreak, profile.highestStreak || 0),
          militaryRank: (await import('../utils/gamification')).calculateRank(newStreak),
        });
      }
    });

    // Push the authoritative profile back into the store so every screen reading
    // XP sees the settlement without needing its own refresh.
    await uStore.fetchUser();
    await get().fetchTemporaryWallet(userId);

    return {
      settledDays: settledDates.length,
      xp,
      diamonds,
      didSettle: settledDates.length > 0,
    };
  },

  /**
   * Retained for callers that want an explicit payout, but it is now just a thin
   * wrapper over settlement -- there is no separate localStorage claim list and
   * no separate code path, so the two cannot drift.
   */
  claimTemporaryWallet: async (userId) => {
    const result = await get().settleElapsedRewards(userId);
    return { claimedXp: result.xp, claimedDiamonds: result.diamonds };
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
    const { keystone, frog } = await earnedCompletionBonuses(userId, habitId, date, becameCompleted);
    const bonusPatch = bonusFields(becameCompleted, isCompleted, keystone, frog, Boolean(existingLog));

    if (existingLog) {
      await db.habitLogs.update(existingLog.id, {
        completed: isCompleted,
        ...(counted || isAvoid ? { value } : {}),
        ...bonusPatch,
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
        ...bonusPatch,
        loggedAt: new Date().toISOString()
      };
      await db.habitLogs.add(newLog);
    }

    const todayStr = getLocalTodayStr();

    set((state) => {
      const updatedToday = { ...state.todayLogs };
      if (date === todayStr) {
        if (existingLog) {
          updatedToday[habitId] = { ...existingLog, completed: isCompleted, ...(counted || isAvoid ? { value } : {}), ...bonusPatch };
        } else {
          updatedToday[habitId] = {
            id: uuidv4(),
            habitId,
            userId,
            date,
            completed: isCompleted,
            ...(counted || isAvoid ? { value } : {}),
            ...bonusPatch,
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

    // Recompute the wallet from the real today. `date` here is the day the user
    // toggled, which may be any past day -- it must not influence the wallet,
    // so it is deliberately not passed (ADR 0001 section 6).
    await get().fetchTemporaryWallet(userId);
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
    const { keystone, frog } = await earnedCompletionBonuses(userId, habitId, date, becameCompleted);
    const bonusPatch = bonusFields(becameCompleted, isCompleted, keystone, frog, Boolean(existingLog));

    if (existingLog) {
      await db.habitLogs.update(existingLog.id, {
        completed: isCompleted,
        ...(counted ? { value } : {}),
        ...bonusPatch,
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
        ...bonusPatch,
        loggedAt: new Date().toISOString()
      };
      await db.habitLogs.add(newLog);
    }

    const todayStr = getLocalTodayStr();

    set((state) => {
      const updatedToday = { ...state.todayLogs };
      if (date === todayStr) {
        if (existingLog) {
          updatedToday[habitId] = { ...existingLog, completed: isCompleted, ...(counted ? { value } : {}), ...bonusPatch };
        } else if (value > 0 || !counted) {
          updatedToday[habitId] = {
            id: uuidv4(),
            habitId,
            userId,
            date,
            completed: isCompleted,
            ...(counted ? { value } : {}),
            ...bonusPatch,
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

    await get().fetchTemporaryWallet(userId);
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

    // Clearing a slip is a completion transition like any other, so it can earn
    // the keystone bonus. It can never earn the frog: quit habits are excluded
    // from `todaysFrogHabit`.
    const becameClean = !slipped && !wasClean;
    const { keystone, frog } = await earnedCompletionBonuses(userId, habitId, date, becameClean);
    const bonusPatch = bonusFields(becameClean, completed, keystone, frog, Boolean(existingLog));

    if (existingLog) {
      await db.habitLogs.update(existingLog.id, { completed, value, ...bonusPatch, loggedAt });
    } else {
      await db.habitLogs.add({ id: uuidv4(), habitId, userId, date, completed, value, ...bonusPatch, loggedAt });
    }

    const todayStr = getLocalTodayStr();

    set((state) => {
      const updatedToday = { ...state.todayLogs };
      if (date === todayStr) {
        updatedToday[habitId] = existingLog
          ? { ...existingLog, completed, value, ...bonusPatch, loggedAt }
          : { id: uuidv4(), habitId, userId, date, completed, value, ...bonusPatch, loggedAt };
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
  },

  deleteHabit: async (id) => {
    await db.habits.update(id, { archivedAt: new Date().toISOString() });
    set((state) => ({
      habits: state.habits.filter(h => h.id !== id)
    }));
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
