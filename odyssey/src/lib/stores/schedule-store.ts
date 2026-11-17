import { create } from 'zustand';
import { db, type ScheduleBlock } from '../db';
import { v4 as uuidv4 } from 'uuid';
import { blockHourSpan } from "@/lib/utils/day-status";
import { setCachedBlocks } from "@/lib/utils/schedule-block-cache";

interface ScheduleState {
  blocks: ScheduleBlock[];
  loading: boolean;
  fetchBlocksForDate: (userId: string, date: string) => Promise<ScheduleBlock[]>;
  addBlock: (block: Omit<ScheduleBlock, 'id' | 'createdAt'>) => Promise<ScheduleBlock>;
  updateBlock: (id: string, updates: Partial<ScheduleBlock>) => Promise<void>;
  deleteBlock: (id: string) => Promise<void>;
  commitSchedule: (userId: string, date: string) => Promise<void>;
  autoFillSleep: (userId: string, date: string) => Promise<void>;
}

const byStart = (a: ScheduleBlock, b: ScheduleBlock) =>
  a.startTime.localeCompare(b.startTime);

/**
 * Newest read wins. The store holds ONE day's rows, so a read that resolves
 * after the user has already flipped to another date must be discarded rather
 * than shown under the new date's header.
 */
let fetchToken = 0;

/** Time-spent cache mirror for the day `rows` belong to (`schedule-block-cache`). */
const mirrorDay = (date: string, rows: ScheduleBlock[]) => {
  setCachedBlocks(
    date,
    rows.filter((row) => row.date === date).sort(byStart)
  );
};

export const useScheduleStore = create<ScheduleState>((set, get) => ({
  blocks: [],
  loading: false,
  fetchBlocksForDate: async (userId, date) => {
    const token = ++fetchToken;
    set({ loading: true });
    const blocks = await db.scheduleBlocks
      .where('[userId+date]')
      .equals([userId, date])
      .toArray();

    // Sort by startTime
    blocks.sort(byStart);
    if (token === fetchToken) {
      set({ blocks, loading: false });
      mirrorDay(date, blocks);
    }
    return blocks;
  },
  addBlock: async (blockData) => {
    const newBlock: ScheduleBlock = {
      ...blockData,
      id: uuidv4(),
      createdAt: new Date().toISOString()
    };
    await db.scheduleBlocks.add(newBlock);
    let next: ScheduleBlock[] = [];
    set((state) => {
      next = [...state.blocks, newBlock].sort(byStart);
      return { blocks: next };
    });
    mirrorDay(newBlock.date, next);
    return newBlock;
  },
  updateBlock: async (id, updates) => {
    const before = get().blocks.find((b) => b.id === id);
    await db.scheduleBlocks.update(id, updates);
    let next: ScheduleBlock[] = [];
    set((state) => {
      next = state.blocks
        .map(b => b.id === id ? { ...b, ...updates } : b)
        .sort(byStart);
      return { blocks: next };
    });
    // A block can be re-dated by a write; both days' mirrors must stay true.
    for (const date of new Set([before?.date, updates.date])) {
      if (date) mirrorDay(date, next);
    }
  },
  deleteBlock: async (id) => {
    const date = get().blocks.find((b) => b.id === id)?.date;
    await db.scheduleBlocks.delete(id);
    let next: ScheduleBlock[] = [];
    set((state) => {
      next = state.blocks.filter(b => b.id !== id);
      return { blocks: next };
    });
    if (date) mirrorDay(date, next);
  },
  commitSchedule: async (userId, date) => {
    const blocks = get().blocks;
    await db.transaction('rw', db.scheduleBlocks, async () => {
      for (const b of blocks) {
        await db.scheduleBlocks.update(b.id, { isCommitted: true });
      }
    });
    set((state) => {
      const next = state.blocks.map(b => ({ ...b, isCommitted: true }));
      return { blocks: next };
    });
    mirrorDay(date, get().blocks);
  },
  autoFillSleep: async (userId, date) => {
    const existing = get().blocks;
    const sleepSlots = [
      { startTime: '00:00', endTime: '01:00' },
      { startTime: '01:00', endTime: '02:00' },
      { startTime: '02:00', endTime: '03:00' },
      { startTime: '03:00', endTime: '04:00' },
      { startTime: '04:00', endTime: '05:00' },
      { startTime: '05:00', endTime: '06:00' },
      { startTime: '06:00', endTime: '07:00' },
      { startTime: '23:00', endTime: '24:00' },
    ];

    for (const slot of sleepSlots) {
      const slotStart = parseInt(slot.startTime.split(":")[0], 10);
      const slotEndRaw = parseInt(slot.endTime.split(":")[0], 10);
      const slotEnd = slotEndRaw === 0 ? 24 : slotEndRaw;
      // BUG-17: the old guard only compared start times, so a sleep slot
      // got added on top of any multi-hour block that happened to start at
      // a different hour (e.g. 00:00-03:00). Counting those extra records
      // is what made "Planned" climb past 24. A slot now lands only where
      // no existing block covers any of its hours.
      //
      // `existing` is filtered to THIS date: the store can briefly hold the
      // day shown before a flip, and another day's rows must never count as
      // occupancy here.
      const alreadyHas = existing
        .filter((b) => b.date === date)
        .some((b) => {
          const [bs, be] = blockHourSpan(b);
          return slotStart < be && bs < slotEnd;
        });
      if (!alreadyHas) {
        const endHourNum = parseInt(slot.endTime.split(':')[0], 10);
        const normEndH = endHourNum === 0 ? 24 : endHourNum;
        const newBlock: ScheduleBlock = {
          id: uuidv4(),
          userId,
          date,
          startTime: slot.startTime,
          endTime: slot.endTime,
          title: 'Sleep',
          description: '',
          category: 'sleep',
          tag: 'Rest',
          status: 'pending',

          isCommitted: true,
          createdAt: new Date().toISOString(),
        };
        await db.scheduleBlocks.add(newBlock);
      }
    }
    await get().fetchBlocksForDate(userId, date);
  }
}));
