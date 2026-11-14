import { db, type Profile } from './db';
import { v4 as uuidv4 } from 'uuid';
import { RANKS, calculateRank } from './utils/gamification';
import { resetAllDataToZero } from './seed';

export type { Profile };
export { RANKS, calculateRank, resetAllDataToZero };

export async function getOrCreateUser(): Promise<Profile> {
  // Use first() instead of toArray()[0] for deterministic profile selection.
  // toArray() order is not guaranteed by Dexie; first() reads the primary-key
  // order which is stable and what we actually want.
  const user = await db.profiles.toCollection().first();

  if (user) {
    // Legacy demo-profile reset (pre-ADR-0010 seeded profile signature).
    const legacy = user as unknown as Record<string, unknown>;
    if (user.streak === 14 && legacy.militaryRank === 'Scholar') {
      return await resetAllDataToZero();
    }
    return user;
  }

  const newUser: Profile = {
    id: uuidv4(),
    username: 'explorer',
    displayName: 'Traveler',
    dateOfBirth: '',
    createdAt: new Date().toISOString(),
    streak: 0,
    highestStreak: 0,
    integrityScore: 100,
    lastReviewDate: '',
    lastPlanDate: '',
    unlockedBadges: ['Newbie Scribe'],
    equippedItems: [],
    equippedTheme: 'default',
    equippedMascot: 'owl',
    equippedSound: 'default',
    notificationsEnabled: true
  };

  await db.profiles.add(newUser);
  return newUser;
}

export async function updateUserProfile(updates: Partial<Profile>): Promise<Profile> {
  const user = await getOrCreateUser();
  const updated = { ...user, ...updates };
  await db.profiles.update(user.id, updates);
  return updated;
}
