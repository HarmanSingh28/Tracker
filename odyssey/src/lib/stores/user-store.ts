import { create } from 'zustand';
import { getOrCreateUser, updateUserProfile, resetAllDataToZero, type Profile } from '../user';
import { db } from '../db';
import { countScheduleCompliedDays } from '../utils/compliance';

interface UserState {
  user: Profile | null;
  loading: boolean;
  /**
   * The app-wide days done counter: days whose schedule was fully written
   * (>=18h) and fully reviewed (ADR 0005). Derived from `scheduleBlocks` on every
   * `fetchUser` and never stored, so it cannot drift or need a migration.
   */
  daysComplied: number;
  fetchUser: () => Promise<Profile>;
  updateUser: (updates: Partial<Profile>) => Promise<void>;
  resetToZero: () => Promise<void>;
}

/**
 * Counts the complied schedule days from the blocks on disk.
 *
 * This is a full read of `scheduleBlocks`, which is why it lives in `fetchUser`
 * (once per screen mount) and not in a render path. A complied day is a *past*
 * day, so the number is stable within a session except when the user reviews the
 * last pending hour, which calls `fetchUser` again.
 */
async function countDaysDone(userId: string): Promise<number> {
  const blocks = (await db.scheduleBlocks.toArray()).filter((b) => b.userId === userId);
  return countScheduleCompliedDays(blocks);
}

export const useUserStore = create<UserState>((set, get) => ({
  user: null,
  loading: true,
  daysComplied: 0,
  fetchUser: async () => {
    const user = await getOrCreateUser();
    const daysComplied = await countDaysDone(user.id);
    set({ user, loading: false, daysComplied });
    return user;
  },
  updateUser: async (updates) => {
    const updated = await updateUserProfile(updates);
    set({ user: updated });
  },
  resetToZero: async () => {
    const user = await resetAllDataToZero();
    // The reset clears `scheduleBlocks`, so the app-wide count really is zero.
    set({ user, daysComplied: 0 });
  }
}));
