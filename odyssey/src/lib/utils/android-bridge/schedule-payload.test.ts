import { describe, it, expect } from "vitest";
import { buildHabitReminderIds, buildNativeSchedulePayload } from "./schedule";
import type { WallpaperData } from "../schedule-wallpaper-types";
import type { Habit, HabitLog, ScheduleBlock } from "@/lib/db";

/**
 * The XX:57 reminder (native) reads this payload. Owner 2026-10-29: one
 * notification per upcoming hour , a task longer than one hour must NOT ping
 * again on its continuation hour. The native worker can only know that if the
 * payload carries the ORIGINAL block's span (`blockStartHour`/`blockEndHour`)
 * next to the hourly slice it already gets from `startTime`/`endTime`.
 *
 * These assertions are the JS half of that contract; the native half is
 * `OdysseyCadenceNotificationWorker.kt` (skips a continuation hour).
 */

const block = (
  startTime: string,
  endTime: string,
  overrides: Partial<ScheduleBlock> = {}
): ScheduleBlock => ({
  id: `${startTime}-${endTime}`,
  userId: "u1",
  date: "2026-10-29",
  startTime,
  endTime,
  title: "Block",
  category: "work",
  status: "pending",
  isCommitted: false,
  createdAt: "2026-10-29T00:00:00.000Z",
  ...overrides,
});

const data = (blocks: ScheduleBlock[]): WallpaperData => ({
  chapter: 1,
  activeDay: 1,
  rankBadge: "",
  rankName: "",
  userStreak: 0,
  plannedHours: blocks.length,
  dateStr: "2026-10-29",
  formattedDate: "Thu, Oct 29",
  blocks,
  habits: [],
  showClockGuide: false,
  includeHobbies: false,
});

const parsedBlocks = (blocks: ScheduleBlock[]) =>
  JSON.parse(buildNativeSchedulePayload(data(blocks))).blocks as Array<{
    startTime: string;
    blockStartHour: number;
    blockEndHour: number;
  }>;

describe("buildNativeSchedulePayload  -  the XX:57 reminder's block spans", () => {
  it("gives both hours of a 2-hour task the same original span", () => {
    const blocks = parsedBlocks([block("14:00", "16:00", { title: "Deep Work" })]);
    const at14 = blocks.find((b) => b.startTime === "14:00")!;
    const at15 = blocks.find((b) => b.startTime === "15:00")!;
    expect(at14).toMatchObject({ blockStartHour: 14, blockEndHour: 16 });
    expect(at15).toMatchObject({ blockStartHour: 14, blockEndHour: 16 });
  });

  it("sends -1 for an unscheduled hour so the worker keeps its old behaviour", () => {
    const blocks = parsedBlocks([block("09:00", "10:00")]);
    const at8 = blocks.find((b) => b.startTime === "08:00")!;
    expect(at8).toMatchObject({ blockStartHour: -1, blockEndHour: -1 });
  });
});

const habit = (id: string, overrides: Partial<Habit> = {}): Habit => ({
  id,
  userId: "u1",
  name: id,
  icon: "*",
  frequency: "daily",
  currentStreak: 0,
  longestStreak: 0,
  totalCompletions: 0,
  createdAt: "2026-10-29T00:00:00.000Z",
  ...overrides,
});

const log = (habitId: string, overrides: Partial<HabitLog> = {}): HabitLog => ({
  id: `log-${habitId}`,
  habitId,
  userId: "u1",
  date: "2026-10-29",
  completed: true,
  loggedAt: "2026-10-29T08:00:00.000Z",
  ...overrides,
});

describe("HD6  -  the habit reminder contract", () => {
  it("only marks habits planned on that date, and not paused or archived", () => {
    const flags = buildHabitReminderIds(
      [
        habit("daily"),
        habit("mon", { targetDays: [1] }),
        habit("paused", { pausedFrom: "2026-10-28", pausedUntil: "2026-10-30" }),
        habit("archived", { archivedAt: "2026-10-20T00:00:00.000Z" }),
      ],
      [],
      "2026-10-29"
    );
    expect(flags.scheduledHabitIds).toEqual(["daily"]);
    expect(flags.completedHabitIds).toEqual([]);
  });

  it("uses the shared completion rule, including counted habits", () => {
    const flags = buildHabitReminderIds(
      [
        habit("simple"),
        habit("counted", { type: "counted", targetValue: 3 }),
      ],
      [log("simple"), log("counted", { completed: false, value: 2 })],
      "2026-10-29"
    );
    expect(flags.completedHabitIds).toEqual(["simple"]);
  });

  it("puts the reminder time and readiness flags in the native payload", () => {
    const payload = JSON.parse(
      buildNativeSchedulePayload({
        ...data([]),
        habits: [habit("reading", { reminderTime: "07:30" })],
        scheduledHabitIds: ["reading"],
        completedHabitIds: [],
      })
    ) as { habits: Array<Record<string, unknown>> };
    expect(payload.habits[0]).toMatchObject({
      reminderTime: "07:30",
      scheduledToday: true,
      completedToday: false,
    });
  });

  it("arms nothing by default when the readiness sets are absent", () => {
    const payload = JSON.parse(
      buildNativeSchedulePayload({ ...data([]), habits: [habit("reading", { reminderTime: "07:30" })] })
    ) as { habits: Array<Record<string, unknown>> };
    expect(payload.habits[0]).toMatchObject({ scheduledToday: false, completedToday: false });
  });
});

describe("HD9  -  the never-miss-twice gate", () => {
  const yesterday = "2026-10-28";

  it("counts only habits planned yesterday and left uncompleted", () => {
    const flags = buildHabitReminderIds(
      [
        habit("missed"),
        habit("done-yesterday"),
        habit("rest-day", { targetDays: [4] }),
        habit("paused", { pausedFrom: yesterday, pausedUntil: "2026-10-30" }),
      ],
      [log("done-yesterday", { date: yesterday })],
      "2026-10-29"
    );
    expect(flags.missedYesterdayHabitIds).toEqual(["missed"]);
  });

  it("takes the reminder time first, then the planned time, then nothing", () => {
    const payload = JSON.parse(
      buildNativeSchedulePayload({
        ...data([]),
        habits: [
          habit("both", { reminderTime: "07:30", timeOfDay: "08:00" }),
          habit("planned", { timeOfDay: "7:30 AM" }),
          habit("anytime"),
        ],
        scheduledHabitIds: ["both", "planned", "anytime"],
        completedHabitIds: [],
        missedYesterdayHabitIds: ["planned"],
      })
    ) as { habits: Array<Record<string, unknown>> };
    expect(payload.habits.map((h) => h.nudgeTime)).toEqual(["07:30", "07:30", ""]);
    expect(payload.habits.map((h) => h.missedYesterday)).toEqual([false, true, false]);
  });
});
