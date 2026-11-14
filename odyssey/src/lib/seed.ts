import { db, type Profile } from './db';
import { remove } from "@/lib/utils/logger";
import { clearFloatingBlocks } from './utils/floating-blocks';
import { v4 as uuidv4 } from 'uuid';

export async function resetAllDataToZero(): Promise<Profile> {
  await db.transaction('rw', [db.profiles, db.habits, db.habitLogs, db.scheduleBlocks, db.weeklyReports], async () => {
    await db.profiles.clear();
    await db.habits.clear();
    await db.habitLogs.clear();
    await db.scheduleBlocks.clear();
    await db.weeklyReports.clear();
  });

  // Different database, so it cannot join the transaction above. Without it a
  // reset user is handed floating icons for blocks they just cleared.
  await clearFloatingBlocks();

  if (typeof window !== 'undefined') {
    remove('odyssey_journey_start_date');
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
    notificationsEnabled: true,
  };

  await db.profiles.add(newUser);
  return newUser;
}
