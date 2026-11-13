/**
 * Whether the Planner should show its empty-state card (M3) instead of the
 * 24-hour timeline.
 *
 * The planner reads `db` directly rather than through the schedule store
 * (debt D5), so `blocks` seeds from the synchronous local mirror rather than
 * from a read that has already resolved. A day with no cached blocks and a
 * database read still in flight is therefore indistinguishable, at this level,
 * from a genuinely blank day. The card is rendered in BOTH cases; the honesty
 * lives in the card, which takes `isLoading` and switches to a waiting heading
 * so an unresolved read never renders as "Your day is a clean slate". That is
 * the same confident-false-zero class as the habit readout printing `0/0 (0%)`
 * with no habits, and the reason `percent` is `null` rather than `0` in
 * `habit-progress.ts`.
 *
 * P0-T11: this used to gate the card behind a resolved read, which held the
 * whole screen back for the database round-trip. Now the card IS the first
 * paint, and real content always wins over it.
 */
export function shouldShowPlannerEmptyState(
  blocks: readonly unknown[] | null | undefined
): boolean {
  return (blocks?.length ?? 0) === 0;
}
