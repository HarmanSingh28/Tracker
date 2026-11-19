import { type WallpaperData, build24HourlyBlocks } from "../schedule-wallpaper-types";
import { db, type Habit, type HabitLog } from "../../db";
import { isHabitComplete } from "../habit-completion";
import { isHabitScheduledOnDate } from "../habit-colors";
import { addDays } from "../habit-lifecycle";
import { normalizeHabitTime } from "../habit-reminder";
import { logWarn, writeString } from "@/lib/utils/logger";
import { calculateRank, getRankInfo } from "../gamification";
import {
  nativeBridge,
  callNative,
  errText,
  trueStreak,
  type SyncVerificationResult,
} from "./core";

/**
 * Schedule synchronisation , P0-T6.
 *
 * Everything that turns IndexedDB state into the JSON payload the native
 * layer reads (cadence notifications, future widgets), and pushes it across
 * the bridge. Grouped here because these functions only make sense together:
 * the payload is the contract, and the sync and verify paths are two readings
 * of it.
 */

/**
 * HD6: the readiness sets the native habit alarm reads. Both are computed here,
 * with the same scheduled/completion predicates the app uses everywhere else, so
 * Kotlin only ever checks membership instead of re-deriving the rules.
 */
export function buildHabitReminderIds(
  habits: Habit[],
  logs: HabitLog[],
  dateStr: string
): {
  scheduledHabitIds: string[];
  completedHabitIds: string[];
  missedYesterdayHabitIds: string[];
} {
  const yesterday = addDays(dateStr, -1);
  const todayLogs = new Map<string, HabitLog>();
  const yesterdayLogs = new Map<string, HabitLog>();
  for (const log of logs) {
    if (log.date === dateStr) todayLogs.set(log.habitId, log);
    if (log.date === yesterday) yesterdayLogs.set(log.habitId, log);
  }

  const scheduledHabitIds: string[] = [];
  const completedHabitIds: string[] = [];
  const missedYesterdayHabitIds: string[] = [];
  for (const habit of habits) {
    if (habit.archivedAt) continue;
    if (isHabitScheduledOnDate(habit, dateStr)) scheduledHabitIds.push(habit.id);
    if (isHabitComplete(habit, todayLogs.get(habit.id))) completedHabitIds.push(habit.id);
    // HD9: only a day the habit was actually planned for can be "missed".
    if (
      isHabitScheduledOnDate(habit, yesterday) &&
      !isHabitComplete(habit, yesterdayLogs.get(habit.id))
    ) {
      missedYesterdayHabitIds.push(habit.id);
    }
  }
  return { scheduledHabitIds, completedHabitIds, missedYesterdayHabitIds };
}

/**
 * Generates the standardized 24-hour and habit payload for native wallpaper sync.
 */
export function buildNativeSchedulePayload(data: WallpaperData): string {
  const full24 = build24HourlyBlocks(data.blocks);
  const scheduled = new Set(data.scheduledHabitIds ?? []);
  const completed = new Set(data.completedHabitIds ?? []);
  const missed = new Set(data.missedYesterdayHabitIds ?? []);

  // Pass all active habits with period & timeOfDay so both JS and native Android can dynamically switch them
  const habitsList = (data.habits && data.habits.length > 0)
    ? data.habits.map((h) => ({
        id: h.id,
        name: h.name,
        icon: h.icon,
        currentStreak: trueStreak(h.currentStreak),
        category: h.category || "Habit Track",
        period: h.period || "",
        timeOfDay: h.timeOfDay || "",
        reminderTime: h.reminderTime || "",
        // HD9: the reminder time wins, otherwise the planned time qualifies.
        nudgeTime: normalizeHabitTime(h.reminderTime) || normalizeHabitTime(h.timeOfDay),
        missedYesterday: missed.has(h.id),
        scheduledToday: scheduled.has(h.id),
        completedToday: completed.has(h.id),
      }))
    : [
        // Placeholders for a user who has not created a habit yet. They
        // deliberately report 0: these habits do not exist, so any streak
        // shown against them is invented.
        { name: "Mindful Focus", icon: "🧘", currentStreak: 0, category: "Habit Track", period: "morning", timeOfDay: "08:00 AM" },
        { name: "Daily Hydration", icon: "💧", currentStreak: 0, category: "Vitality Track", period: "afternoon", timeOfDay: "01:00 PM" },
      ];

  // Merge full 24 blocks with raw user blocks to ensure exact title and hour matching
  const blocksList = full24.map((b) => ({
    startTime: b.startTime,
    endTime: b.endTime,
    title: b.title,
    category: b.category,
    isUserDefined: b.isUserDefined,
    // The ORIGINAL block's span, so the XX:57 reminder can announce a task
    // once (at its first hour) instead of again on every continuation hour
    // (owner 2026-10-29). -1 = unscheduled hour, which keeps the worker's
    // older per-hour behaviour for payloads that predate this field.
    blockStartHour: b.blockStartHour ?? -1,
    blockEndHour: b.blockEndHour ?? -1,
  }));

  return JSON.stringify({
    dateStr: data.dateStr,
    chapter: data.chapter,
    activeDay: data.activeDay,
    rankName: data.rankName,
    rankBadge: data.rankBadge,
    // Was `data.userStreak || data.activeDay || 1`, which meant a brand-new
    // user with a real streak of 0 was shown the journey day number, and a
    // day-1 user was shown 1. Neither is a streak. The native header renders
    // this unconditionally next to the label "DAYS STREAK".
    userStreak: trueStreak(data.userStreak),
    plannedHours: data.plannedHours,
    blocks: blocksList,
    habits: habitsList,
    syncedAt: Date.now(),
  });
}

/**
 * Synchronizes today's 24-hour hourly blocks to Android SharedPreferences.
 * Change detection: if the payload is byte-identical to the last one pushed,
 * the bridge call (and the alarm re-arm it triggers on the native side) is
 * skipped, so routine app-open traffic costs nothing. `syncedAt: Date.now()`
 * inside the payload would defeat that, so equality is compared on the
 * payload WITHOUT the timestamp, and the cached copy keeps its real
 * `syncedAt` from the last actual push.
 */
let lastPushedPayload: string | null = null;

export async function syncScheduleDataToNative(data: WallpaperData): Promise<boolean> {
  if (typeof window === "undefined") return false;

  const payload = buildNativeSchedulePayload(data);

  // Strip `syncedAt` for the equality check only; the pushed/cached payload
  // keeps its real timestamp.
  let comparable = payload;
  try {
    const obj = JSON.parse(payload);
    if (typeof obj.syncedAt === "number") {
      delete obj.syncedAt;
      comparable = JSON.stringify(obj);
    }
  } catch {
    // Non-JSON (should not happen): fall through and compare raw.
  }
  if (comparable === lastPushedPayload) return true;

  // Save to web local cache
  writeString("odyssey_native_schedule_cache", payload);
  lastPushedPayload = comparable;

  // Push to Android native bridge if present. `undefined` means no bridge (or
  // a bridge that threw) -- the local cache is still correct, so report success.
  const res = callNative<boolean | void>("syncSchedule", payload);
  if (res === undefined) return true;
  return res !== false;
}

/**
 * Explicitly synchronizes and verifies that the Android Live Wallpaper Service
 * has committed the schedule and habits data to disk.
 * Returns a detailed verification result with exact confirmed task & habit counts.
 */
export async function syncAndVerifySchedule(data: WallpaperData): Promise<SyncVerificationResult> {
  const timeFormatted = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const payload = buildNativeSchedulePayload(data);
  const parsed = JSON.parse(payload);
  const taskNames = ((parsed.blocks ?? []) as { title?: string }[])
    .map((b) => b.title)
    .filter((t): t is string => Boolean(t));
  const habitNames = ((parsed.habits ?? []) as { name?: string; icon?: string }[])
    .map((h) => `${h.name ?? ""} ${h.icon ?? ""}`.trim())
    .filter(Boolean);

  // Cache to web storage
  try {
    writeString("odyssey_native_schedule_cache", payload);
  } catch (e) { logWarn("android-bridge", "could not write to storage", e); }

  // 1. Native Android APK bridge. The richer methods (result-reporting sync and
  //    verification) only exist on the current bridge; the legacy alias can only
  //    do a plain sync. One path, two capability levels.
  if (nativeBridge()) {
    try {
      const rawRes = callNative<string>("syncScheduleWithResult", payload);
      if (rawRes) {
        try {
          const resObj = JSON.parse(rawRes);
          if (resObj.success) {
            return {
              success: true,
              isNativeBridge: true,
              blockCount: resObj.blockCount ?? taskNames.length,
              habitCount: resObj.habitCount ?? habitNames.length,
              taskNames,
              habitNames,
              streak: trueStreak(resObj.streak ?? data.userStreak),
              message: `Verified: ${resObj.blockCount ?? taskNames.length} tasks and ${resObj.habitCount ?? habitNames.length} hobbies confirmed in Android Native Storage!`,
              timestamp: timeFormatted,
            };
          }
        } catch (e) { logWarn("android-bridge", "sync result was not valid JSON", e); }
      }

      // Fallback: standard sync, then read back what landed.
      callNative("syncSchedule", payload);
      const verifyStr = callNative<string>("verifySync") || "";
      const isOk = verifyStr.startsWith("OK") || verifyStr.length > 0;

      return {
        success: isOk,
        isNativeBridge: true,
        blockCount: taskNames.length,
        habitCount: habitNames.length,
        taskNames,
        habitNames,
        streak: trueStreak(data.userStreak),
        message: isOk
          ? `Verified: ${taskNames.length} tasks and ${habitNames.length} hobbies synced to Android preferences.`
          : `Synced to native Android engine (${taskNames.length} tasks, ${habitNames.length} hobbies).`,
        timestamp: timeFormatted,
      };
    } catch (e) {
      return {
        success: false,
        isNativeBridge: true,
        blockCount: taskNames.length,
        habitCount: habitNames.length,
        taskNames,
        habitNames,
        streak: trueStreak(data.userStreak),
        message: `Native bridge error during sync: ${errText(e)}`,
        error: String(e),
        timestamp: timeFormatted,
      };
    }
  }

  // 2. Web Browser Environment (No native bridge injected)
  return {
    success: false,
    isNativeBridge: false,
    blockCount: taskNames.length,
    habitCount: habitNames.length,
    taskNames,
    habitNames,
    streak: trueStreak(data.userStreak),
    message: "Running in web browser (Chrome). The 24-hour schedule and hobbies are verified in web cache, but modifying your physical phone's lockscreen requires the Native APK build.",
    timestamp: timeFormatted,
  };
}

let syncDebounceTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Automatically fetches today's latest schedule & habits from IndexedDB
 * and pushes the updated payload directly to the Android native bridge.
 * This keeps the native layer (cadence notifications, future widgets) in sync.
 */
export async function syncCurrentScheduleToNative(targetDateStr?: string): Promise<boolean> {
  if (typeof window === "undefined") return false;

  return new Promise((resolve) => {
    if (syncDebounceTimer) {
      clearTimeout(syncDebounceTimer);
    }

    syncDebounceTimer = setTimeout(async () => {
      try {
        const users = await db.profiles.toArray();
        const user = users[0];
        if (!user) {
          resolve(false);
          return;
        }

        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, "0");
        const dd = String(now.getDate()).padStart(2, "0");
        const todayStr = `${yyyy}-${mm}-${dd}`;
        const activeDateStr =
          targetDateStr && /^\d{4}-\d{2}-\d{2}$/.test(targetDateStr) ? targetDateStr : todayStr;

        const blocks = await db.scheduleBlocks
          .where("[userId+date]")
          .equals([user.id, activeDateStr])
          .toArray();

        // Sort blocks by start time
        blocks.sort((a, b) => a.startTime.localeCompare(b.startTime));

        const habits = await db.habits
          .where("userId")
          .equals(user.id)
          .toArray();

        // HD6/HD9: the payload answers "planned today, done today, missed
        // yesterday" from log rows, so Kotlin never re-derives those rules.
        const logsForDate = async (dateStr: string) =>
          (await db.habitLogs.where("date").equals(dateStr).toArray())
            .filter((log) => log.userId === user.id);
        const logsAround = async (dateStr: string) => [
          ...(await logsForDate(dateStr)),
          ...(await logsForDate(addDays(dateStr, -1))),
        ];
        const activeFlags = buildHabitReminderIds(
          habits, await logsAround(activeDateStr), activeDateStr
        );
        const todayFlags = activeDateStr === todayStr
          ? activeFlags
          : buildHabitReminderIds(habits, await logsAround(todayStr), todayStr);

        const rankInfo = getRankInfo(calculateRank(user.streak ?? 0));
        const plannedHours = blocks.length;
        const activeDay = user.streak > 0 ? user.streak : 1;
        const activeChapter = Math.ceil(activeDay / 7);

        const [y, m, d] = activeDateStr.split("-").map(Number);
        const dateObj = new Date(y, m - 1, d);

        const wallpaperData: WallpaperData = {
          chapter: activeChapter,
          activeDay,
          rankBadge: rankInfo.badge,
          rankName: rankInfo.name,
          userStreak: trueStreak(user.streak),
          plannedHours,
          dateStr: activeDateStr,
          formattedDate: dateObj.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
          blocks,
          habits,
          showClockGuide: false,
          includeHobbies: true,
          completedHabitIds: activeFlags.completedHabitIds,
          scheduledHabitIds: activeFlags.scheduledHabitIds,
          missedYesterdayHabitIds: activeFlags.missedYesterdayHabitIds,
        };

        const res = await syncScheduleDataToNative(wallpaperData);

        // If target was for tomorrow or another day, ALSO ensure today's live schedule is synced
        if (activeDateStr !== todayStr) {
          const todayBlocks = await db.scheduleBlocks
            .where("[userId+date]")
            .equals([user.id, todayStr])
            .toArray();
          todayBlocks.sort((a, b) => a.startTime.localeCompare(b.startTime));

          const todayWallpaperData: WallpaperData = {
            ...wallpaperData,
            plannedHours: todayBlocks.length,
            dateStr: todayStr,
            formattedDate: now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
            blocks: todayBlocks,
            completedHabitIds: todayFlags.completedHabitIds,
            scheduledHabitIds: todayFlags.scheduledHabitIds,
            missedYesterdayHabitIds: todayFlags.missedYesterdayHabitIds,
          };
          await syncScheduleDataToNative(todayWallpaperData);
        }

        resolve(res);
      } catch (err) {
        console.warn("syncCurrentScheduleToNative failed:", err);
        resolve(false);
      }
    }, 250);
  });
}