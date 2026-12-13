import Dexie, { type Table } from 'dexie';

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  age?: number;
  bio?: string;
  motto?: string;
  dateOfBirth: string;
  createdAt: string;

  /**
   * Native-only since ADR 0005. The web no longer reads these: the app-wide
   * counter is the derived "days done" (`user-store.daysComplied`), and the
   * Kotlin wallpaper payload still consumes `streak`. Kept and still written so
   * the phone does not go blank while its side is migrated.
   */
  streak: number;
  highestStreak: number;
  integrityScore: number;
  lastReviewDate: string;
  lastPlanDate: string;
  unlockedBadges: string[];
  equippedItems?: string[];

  // Customization
  equippedTheme: string;
  equippedMascot: string;
  equippedSound: string;

  notificationsEnabled: boolean;
}

/**
 * Canonical schedule categories.
 *
 * This union used to be declared inline as
 *   'sleep' | 'work' | 'habits' | 'buffer' | 'Work' | 'Study' | 'Health' | 'Sleep' | 'Leisure' | 'Admin'
 * which listed the same idea twice in two spellings ('work' AND 'Work',
 * 'health' AND 'Health', 'sleep' AND 'Sleep'). Any `category === 'work'` check
 * silently failed for rows saved as 'Work', and vice versa.
 *
 * Title Case is canonical -- it is what the habit taxonomy already used.
 * {@link normalizeCategory} maps existing lowercase data onto it.
 */
export const SCHEDULE_CATEGORIES = [
  "Work",
  "Study",
  "Health",
  "Sleep",
  "Leisure",
  "Admin",
  "Habits",
  "Buffer",
] as const;

export type ScheduleCategory = (typeof SCHEDULE_CATEGORIES)[number];

/**
 * Every value `ScheduleBlock.category` can actually hold. `BUG-12`.
 *
 * ## What was wrong
 *
 * The field was typed `ScheduleCategory | (string & {})`. A union with
 * `(string & {})` accepts any string, so it constrained nothing at all --
 * and it *read* like validation, which is worse than having no type, because
 * nothing prompted anyone to check. The reason it existed is that the declared
 * list and the pickers share no spelling at all:
 *
 * - both pickers (`day-schedule` `CATEGORY_OPTIONS`, `edit-hour-modal`
 *   `CATEGORIES`) write 5 lowercase ids: `work`, `vitality`, `sync`,
 *   `renewal`, `sleep`
 * - 4 of the 8 declared values can never be written by any screen, and 3
 *   of the 5 that can be written are undeclared
 *
 * So this list is not a claim about which vocabulary should win -- that is
 * an open product decision needing an ADR. It is the honest union of what the
 * write paths can produce, which is what a type is for.
 *
 * ## The three groups
 *
 * | group | why it is here |
 * |---|---|
 * | `""` | a block with no category; both screens treat empty as "Deep Work" for display (`allocation-bar`) |
 * | the 5 picker ids | every category a user can actually choose, from either picker |
 * | `habits`, `buffer` | legacy rows already in real databases. Written by the now-deleted `journey-day-schedule` / `day-schedule-modal`, and by older builds. Rows stored `habits` fold to `vitality` and `buffer` to `renewal` for *display*, which is how a title edit once recategorised them (`BUG-12`) |
 *
 * `habits` and `buffer` are not offered by any current picker. They are
 * listed because deleting them from the type would be a lie about data already
 * on users' phones, and because narrowing the vocabulary to remove them is the
 * ADR, not this commit.
 *
 * ## IndexedDB is not type-checked
 *
 * A backup file is `bulkAdd`ed verbatim by `profile-settings-sheet`, so a row
 * can hold a value outside even this list -- the same caveat
 * `normalizeHabitCategory` documents for habits. **Every read path already
 * routes through a normaliser**, which is what makes the type safe to narrow:
 * `day-schedule`'s `normalizeCategory`, the planner's `getCategoryType`,
 * `allocation-bar`'s `allocationCategory`, and the wallpaper's `getCatDetails`
 * all accept a plain `string` and fold what they cannot place. Those keep
 * working unchanged.
 */
/**
 * The categories a picker can currently produce -- the five ids shared by
 * `day-schedule`'s `CATEGORY_OPTIONS` and `edit-hour-modal`'s `CATEGORIES`.
 *
 * These are the only values a user can choose, which is the same reasoning
 * `P0-T3` used to make the habit form's four domains canonical.
 */
export const SELECTABLE_SCHEDULE_CATEGORIES = [
  "work",
  "vitality",
  "sync",
  "renewal",
  "sleep",
] as const;

/**
 * Values that can be read from a real database but are no longer offered by
 * any picker. Written by the deleted journey grouping and by older builds, and
 * still `bulkAdd`ed from imported backup JSON.
 */
export const LEGACY_SCHEDULE_CATEGORIES = ["habits", "buffer"] as const;

export const STORED_SCHEDULE_CATEGORIES = [
  "",
  ...SELECTABLE_SCHEDULE_CATEGORIES,
  ...LEGACY_SCHEDULE_CATEGORIES,
] as const;

export type StoredScheduleCategory = (typeof STORED_SCHEDULE_CATEGORIES)[number];

/** True only for a value a picker can currently offer. */
export function isSelectableScheduleCategory(
  value: string
): value is (typeof SELECTABLE_SCHEDULE_CATEGORIES)[number] {
  // Deliberately against SELECTABLE, not STORED. The first version of this
  // checked STORED, which made `habits` and `buffer` -- storable but no longer
  // offered by any picker -- report as selectable. A test caught it; the type
  // predicate now matches its own name.
  return (SELECTABLE_SCHEDULE_CATEGORIES as readonly string[]).includes(value);
}

/** True for a legacy value: storable, but no picker offers it. */
export function isLegacyScheduleCategory(value: string): boolean {
  return (LEGACY_SCHEDULE_CATEGORIES as readonly string[]).includes(value);
}

/**
 * Canonical habit categories , P0-T3.
 *
 * These used to be Health / Mindfulness / Learning / Productivity / Social /
 * Growth, which no screen ever offered. The create and edit habit forms
 * present `DOMAINS` in `create-habit-modal.tsx` , Mindful Focus, Vitality &
 * Fitness, Renewal & Health, Craft & Skill , and the onboarding goal tags write
 * those same four. So every habit the app actually created carried a category
 * the schema did not declare.
 *
 * That mismatch is the entire reason `Habit.category` was typed
 * `HabitCategory | (string & {})`: a union that accepts any string defeats
 * itself, and it had been hiding a genuine disagreement between the schema and
 * the UI rather than papering over sloppiness.
 *
 * The form's four are canonical, because they are the only values a user can
 * actually pick. Everything written now goes through {@link normalizeCategory}.
 */
export const HABIT_CATEGORIES = [
  "Mindful Focus",
  "Vitality & Fitness",
  "Renewal & Health",
  "Craft & Skill",
] as const;

export type HabitCategory = (typeof HABIT_CATEGORIES)[number];

/**
 * Legacy habit categories -> canonical domain.
 *
 * There is no live write path for any of these. `create-habit-modal.tsx`
 * writes `tpl.domainLabel`, never `tpl.category`, and the habit store never
 * touches `category` , so the old six could only reach the database from a build
 * that predates the four-domain form, or not at all. This table is a safety
 * net for rows that already exist, not a conversion the app performs on
 * everyday use.
 *
 * 'Social' and 'Growth' have no honest fourth-domain equivalent; they are
 * mapped to the nearest rather than dropped, because dropping a user's label is
 * worse than approximating it. Recorded here rather than applied silently.
 */
export const LEGACY_HABIT_CATEGORY_MAP: Readonly<Record<string, HabitCategory>> = {
  health: "Vitality & Fitness",
  "vitality": "Vitality & Fitness",
  "vitality & fitness": "Vitality & Fitness",
  fitness: "Vitality & Fitness",
  workout: "Vitality & Fitness",
  wellness: "Vitality & Fitness",
  nutrition: "Vitality & Fitness",
  mindfulness: "Mindful Focus",
  "mindful focus": "Mindful Focus",
  meditation: "Mindful Focus",
  sleep: "Renewal & Health",
  "renewal & health": "Renewal & Health",
  renewal: "Renewal & Health",
  recovery: "Renewal & Health",
  recharge: "Renewal & Health",
  learning: "Craft & Skill",
  "craft & skill": "Craft & Skill",
  study: "Craft & Skill",
  reading: "Craft & Skill",
  // No equivalent; nearest is Mindful Focus. See the note above.
  social: "Mindful Focus",
  growth: "Craft & Skill",
  // "Routine" was displayed by three surfaces as a fallback for a habit with no
  // category, and is still in the retired vocabulary. Mapping it means a legacy
  // row labelled Routine resolves to a real domain instead of falling through
  // to the name hash and being coloured as though it belonged to none.
  routine: "Craft & Skill",
  productivity: "Mindful Focus",
  work: "Mindful Focus",
  focus: "Mindful Focus",
  general: "Craft & Skill",
};

/**
 * Maps a schedule category onto its canonical Title Case spelling.
 *
 * Case-insensitive, and preserves anything unrecognised rather than discarding
 * it -- a user's data must never be dropped because it did not match a list.
 *
 * Deliberately schedule-only. This used to fall through to the habit list as
 * well, which was wrong once habits moved to the four domains: 'sleep' and
 * 'health' exist in BOTH vocabularies, and the schedule list is checked first,
 * so a habit saved as "sleep" resolved to the schedule's "Sleep" and never
 * reached its domain. Habits use {@link normalizeHabitCategory}.
 */
export function normalizeCategory(value: string): string {
  const lower = String(value ?? "").trim().toLowerCase();
  if (!lower) return value;
  const match = SCHEDULE_CATEGORIES.find((c) => c.toLowerCase() === lower);
  return match ?? value;
}

/**
 * Maps a habit category onto one of the four canonical domains.
 *
 * Same contract as {@link normalizeCategory}: case-insensitive, idempotent, and
 * an unrecognised value is returned unchanged rather than discarded. A habit
 * written by an older build can hold anything, because IndexedDB is not
 * type-checked, and a user's own label is their data.
 */
export function normalizeHabitCategory(value: string): string {
  const raw = String(value ?? "");
  const lower = raw.trim().toLowerCase();
  if (!lower) return value;
  const canonical = HABIT_CATEGORIES.find((c) => c.toLowerCase() === lower);
  if (canonical) return canonical;
  return LEGACY_HABIT_CATEGORY_MAP[lower] ?? value;
}

/**
 * Normalises a habit priority onto the canonical three-level set. Unknown or
 * empty values yield `undefined` rather than a fabricated priority , the honest
 * answer is "none set", matching the `percent: null` convention.
 */
export function normalizeHabitPriority(value: unknown): 'critical' | 'focus' | 'optional' | undefined {
  const lower = String(value ?? "").trim().toLowerCase();
  if (lower === "critical" || lower === "focus" || lower === "optional") {
    return lower as 'critical' | 'focus' | 'optional';
  }
  return undefined;
}

export interface ScheduleBlock {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  title: string;
  description?: string;
  /**
   * `BUG-12`: was `ScheduleCategory | (string & {})`, which accepted any string
   * and therefore validated nothing while looking like it did. Now the honest
   * union of what the write paths can produce -- see `StoredScheduleCategory`.
   * The vocabulary decision (which set should win) is deliberately still open.
   */
  category: StoredScheduleCategory;
  tag?: string;
  energyLevel?: 'high' | 'medium' | 'low';
  status: 'pending' | 'completed' | 'missed' | 'pivoted';
  missReason?: string;
  completedAt?: string;
  isCommitted: boolean;
  createdAt: string;
  /** Evening reflection for the day. Written by the 20:00 shutdown flow,
   * viewable per day on the planner; optional, never required to close the day. */
  reflection?: string;
  /**
   * D1 / ADR 0009: optional link to the habit this block's focus time banks
   * into. Absent = the block runs a pure focus timer that logs nowhere. Set
   * and cleared ONLY from the focus session's connect control; never written
   * by the block editor or any other path. Not indexed: nothing queries
   * blocks-by-habit, and an index would need a schema version bump.
   */
  habitId?: string;
}

/**
 * What kind of habit this is. A closed union on purpose - see ADR 0003.
 *
 * `simple` (or absent) means today's behaviour: a check. `counted` means there is a target
 * and a number gets logged against it. `avoid` is a quit/anti-habit: a day is "complete" when
 * you stayed clean, and a slip is a violation (red state). `timelimit` is NOT built yet.
 *
 * This is deliberately NOT `HabitType | (string & {})`. `BUG-12` exists because that
 * escape hatch accepted any string and therefore constrained nothing.
 */
export type HabitType = 'simple' | 'counted' | 'avoid';

export interface Habit {
  id: string;
  userId: string;
  name: string;
  icon: string;
  // P0-T3: was `HabitCategory | (string & {})`. The escape hatch accepted any
  // string, so the union constrained nothing -- and it existed only because the
  // schema listed six categories the form never offered. Now that the form's
  // four ARE the schema, a value outside them is a compile error rather than a
  // runtime surprise. Legacy rows still read fine: IndexedDB is not
  // type-checked, and `getHabitColor` falls back deterministically.
  //
  // Optional since 2026-11-04 (owner instruction): the habit forms no longer
  // offer a domain picker, so a plain custom habit carries NO domain and its
  // colour comes from the name hash. Templates and goal tags still write one.
  // Nothing queries the `category` index, so an unindexed row is harmless.
  category?: HabitCategory;
  /**
   * Absent means `simple`. Optional so every existing habit keeps reading correctly
   * with no migration -- see ADR 0003.
   */
  type?: HabitType;
  /** What one step counts, e.g. 'pages', 'cups', 'reps'. `counted` only. */
  unit?: string;
  /** The number that makes a day complete. `counted` only. */
  targetValue?: number;
  period?: 'morning' | 'afternoon' | 'evening';
  priority?: 'critical' | 'focus' | 'optional';
  cue?: string; // e.g. "After I pour my morning coffee"
  reward?: string; // e.g. "5 minutes of music"
  color?: string; // optional override for habit color
  emergencyVersion?: string; // minimal fall-back, e.g. "Read 1 page"
  timeOfDay?: string; // e.g. "06:30 AM"
  /** HD6: HH:MM from a time input. Empty/absent means no reminder is armed. */
  reminderTime?: string;
  frequency: 'daily' | 'weekly';
  targetDaysPerWeek?: number;
  targetDays?: number[]; // [1..7] where 1=Mon, 2=Tue, ..., 7=Sun
  /**
   * Native-only since ADR 0005, like `Profile.streak`: the web reads the derived
   * `habit-store.daysDoneByHabit` instead, while the Kotlin wallpaper payload
   * still takes `currentStreak`. Kept and still written for the phone.
   */
  currentStreak: number;
  longestStreak: number;
  /**
   * Cumulative completions, including days the habit was not scheduled for -- so
   * it is deliberately NOT the same number as "days done" (ADR 0005). Shown in
   * the habit history tab as "Completed".
   */
  totalCompletions: number;
  createdAt: string;
  archivedAt?: string;
  /**
   * B13 pause, as a DATED WINDOW of local `YYYY-MM-DD` strings (`pauseUntil` is
   * derived, never typed). Every expectation check derives the pause from the
   * date it asks about via `isPauseWindowOn` , no timer, nothing runs while the
   * app is closed, and resume clamps the window to the day before today so
   * deliberately-exempted past days stay exempt in every report. ADR 0006.
   */
  pausedFrom?: string;
  pausedUntil?: string;
  /**
   * B7: set only on habits created by starting a challenge. All three are
   * optional, so every habit the user created themselves reads exactly as
   * before with no migration (ADR 0007). `challengeStartedAt` is the local
   * `YYYY-MM-DD` of day one; `challengeDurationDays` is the length the user
   * agreed to in the preview. When the challenge ends nothing is written , 
   * the habits simply stop being labelled as part of it, because archiving or
   * deleting a habit someone still wants would be a silent data loss.
   */
  challengeId?: string;
  challengeStartedAt?: string;
  challengeDurationDays?: number;
}

export interface HabitLog {
  id: string;
  habitId: string;
  userId: string;
  date: string; // YYYY-MM-DD
  /**
   * For a `simple` habit this IS the answer. For a `counted` habit it is a cache for
   * display only -- the authority is `value` against the habit's `targetValue`, via
   * `isHabitComplete` in `lib/utils/habit-completion.ts`. A counted habit can be
   * `completed: true` with `value: 0`, and that day is NOT complete.
   */
  completed: boolean;
  /**
   * What was actually logged. For a `counted` habit it is the number toward the target.
   * For an `avoid` (quit) habit it is the number of slips that day: `0` (or absent) means
   * the day is clean, `>= 1` means the user slipped. Unused by `simple`.
   *
   * A slip is stored as `value: 1` rather than a separate boolean so it rides the
   * existing `historyValues` map and every per-date reader already carries it.
   */
  value?: number;
  notes?: string;
  loggedAt: string;
}

/**
 * E7: measured focus time, banked by the focus session timer. One row per
 * session; the day's hours are the SUM of its rows. Additive by design, unlike
 * the counted habit's "best run" value - this is a ledger, not a high-water mark.
 */
export interface FocusLog {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD local date the session was opened on
  minutes: number;
  /** Absent for a free session started from a schedule block. */
  habitId?: string;
  blockId?: string;
  loggedAt: string;
}

export interface WeeklyReport {
  id: string;
  userId: string;
  weekStart: string; // YYYY-MM-DD
  weekEnd: string; // YYYY-MM-DD
  totalScheduledHours: number;
  totalCompletedHours: number;
  completionRate: number;
  topCategory: string;
  mostProductiveHour: number;
  /** Declared but never written anywhere (dead field). Left in place, not relied on. */
  streakAtWeekEnd: number;
  categoryBreakdown: Record<string, number>;
  createdAt: string;
}

/**
 * E8 Goals: standalone checklist goals per week/month/year period, kept
 * completely separate from habits (owner 2026-12-13). Weekly goals are
 * ticked by hand; monthly/yearly goals complete by upward inheritance
 * from connected lower-horizon goals (see goals.ts). Their stored `done`
 * stays false; completion is derived at read time.
 */
export interface Goal {
  id: string;
  userId: string;
  title: string;
  horizon: 'week' | 'month' | 'year';
  /** week: Monday YYYY-MM-DD; month: YYYY-MM; year: YYYY */
  periodKey: string;
  /** Upward connection: weekly -> monthly/yearly, monthly -> yearly. */
  parentId: string | null;
  done: boolean;
  createdAt: string;
}

export interface InboxItem {
  id: string;
  userId: string;
  title: string;
  timeHorizon: 'today' | 'this_week' | 'someday';
  estimatedMinutes?: number;
  priority?: 'urgent' | 'high' | 'normal' | 'low';
  category?: string;
  createdAt: string;
}

class OdysseyDB extends Dexie {
  profiles!: Table<Profile>;
  scheduleBlocks!: Table<ScheduleBlock>;
  habits!: Table<Habit>;
  habitLogs!: Table<HabitLog>;
  weeklyReports!: Table<WeeklyReport>;
  // The quick-capture inbox UI (B14) was declined and removed 2026-11-17. The
  // table stays (schema is additive-only, rule 19): existing rows are never
  // destroyed by removing a reader, and a future capture surface may reuse it.
  inboxItems!: Table<InboxItem>;
  focusLogs!: Table<FocusLog>;
  goals!: Table<Goal>;

  constructor() {
    super('OdysseyDB');

    this.version(1).stores({
      profiles: 'id, username',
      scheduleBlocks: 'id, userId, date, [userId+date]',
      habits: 'id, userId, category, archivedAt',
      habitLogs: 'id, habitId, userId, date, [habitId+date], [userId+date]',
      weeklyReports: 'id, userId, weekStart, [userId+weekStart]',
      inboxItems: 'id, userId, timeHorizon, createdAt'
    });

    // Historical: reward settlement ledger (ADR 0002). Retired with the
    // currency economy (ADR 0010) and removed in v3 below.
    this.version(2).stores({
      rewardSettlements: 'id, userId, date, [userId+date]'
    });

    // P0-T3: rewrite habit categories onto the four canonical domains.
    this.version(2).upgrade(async (tx) => {
      await tx.table('habits').toCollection().modify((habit: Record<string, unknown>) => {
        const next = normalizeHabitCategory(String(habit.category ?? ''));
        if (next !== habit.category) habit.category = next;
      });
    });

    // ADR 0010 (2026-11-13): no diamonds/XP/vault. Wipe stored currency balances
    // and settlement history on first launch after update (irreversible, owner-
    // approved). Habit/schedule content is untouched.
    this.version(3).stores({
      rewardSettlements: null,
    }).upgrade(async (tx) => {
      await tx.table('profiles').toCollection().modify((profile: Record<string, unknown>) => {
        delete profile.xp;
        delete profile.level;
        delete profile.diamonds;
        delete profile.streakFreezeActive;
        delete profile.streakFreezeCount;
        delete profile.keystoneHabitId;
        delete profile.militaryRank;
      });
    });

    // S25 (daily energy log) removed 2026-10-25. Drop so a browser that opened
    // that build keeps working.
    this.version(4).stores({
      energyLogs: null,
    });

    // E7 (ADR 0012): measured focus time. Additive table only - no existing
    // table or row is modified, so there is nothing to migrate back.
    this.version(5).stores({
      focusLogs: 'id, userId, date, [userId+date]',
    });

    // E8 Goals (2026-12-13): additive table only, same rule as v5.
    this.version(6).stores({
      goals: 'id, userId, horizon, periodKey, [userId+horizon], [userId+periodKey]',
    });
  }
}

export const db = new OdysseyDB();
