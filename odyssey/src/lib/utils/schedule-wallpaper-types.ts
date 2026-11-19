import type { Habit, ScheduleBlock } from "@/lib/db";

export interface WallpaperData {
  chapter: number;
  activeDay: number;
  rankBadge: string;
  rankName: string;
  plannedHours: number;
  dateStr: string;
  formattedDate: string;
  blocks: ScheduleBlock[];
  habits: Habit[];
  showClockGuide?: boolean;
  includeHobbies?: boolean;
  activeHour?: number;
  topClockOffset?: number;
  userStreak?: number;
  completedHabitIds?: string[];
  /** HD6: ids planned on `dateStr`. Absent means no habit reminders are armed. */
  scheduledHabitIds?: string[];
  /** HD9: ids that were planned yesterday but not completed. */
  missedYesterdayHabitIds?: string[];
}

export interface HourlyBlock {
  hour: number;
  startTime: string;
  endTime: string;
  title: string;
  category: string;
  tag: string;
  isUserDefined: boolean;
  blockStartHour?: number;
  blockEndHour?: number;
}

function blockHourSpan(b: ScheduleBlock): [number, number] {
  const sH = parseInt(b.startTime.split(":")[0], 10);
  let eH = parseInt(b.endTime.split(":")[0], 10);
  if (b.endTime === "24:00" || (eH === 0 && sH > 0)) eH = 24;
  return [sH, eH];
}

export function build24HourlyBlocks(userBlocks: ScheduleBlock[] = []): HourlyBlock[] {
  const result: HourlyBlock[] = [];
  const spans = userBlocks.map((b) => ({ block: b, span: blockHourSpan(b) }));

  for (let h = 0; h < 24; h++) {
    const sTime = `${String(h).padStart(2, "0")}:00`;
    const eTime = `${String((h + 1) % 24 === 0 ? 24 : (h + 1) % 24).padStart(2, "0")}:00`;
    const matching = spans.find(({ span }) => h >= span[0] && h < span[1]);

    if (matching) {
      result.push({
        hour: h,
        startTime: sTime,
        endTime: eTime,
        title: matching.block.title,
        category: matching.block.category || "work",
        tag: matching.block.category || "Focus",
        isUserDefined: true,
        blockStartHour: matching.span[0],
        blockEndHour: matching.span[1],
      });
    } else {
      result.push({
        hour: h,
        startTime: sTime,
        endTime: eTime,
        title: "",
        category: "",
        tag: "",
        isUserDefined: false,
      });
    }
  }

  return result;
}
