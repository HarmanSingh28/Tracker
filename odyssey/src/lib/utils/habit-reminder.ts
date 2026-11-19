/**
 * HD9: one clock-time representation for both the habit reminder field and the
 * older planned-time field. The edit forms write `HH:mm`; habits imported or
 * seeded by earlier builds may still carry `7:30 AM`. Anything unparseable
 * returns "" so an unclear time never arms a phone alarm.
 */
export function normalizeHabitTime(value: string | undefined | null): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";

  const twentyFour = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(raw);
  if (twentyFour) return raw;

  const twelve = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i.exec(raw);
  if (twelve) {
    const hour = Number(twelve[1]) % 12 + (twelve[3].toUpperCase() === "PM" ? 12 : 0);
    return `${String(hour).padStart(2, "0")}:${twelve[2]}`;
  }
  return "";
}
