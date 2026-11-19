# ADR 0011 — Per-habit reminder time (HD6)

Date: 2026-11-19 · Feature: HD6 (`plans/phase-2.md`) · Owner decision: one optional
time per habit in the edit page's advanced settings; empty means no notification.

## Decision

One additive, optional field on `Habit` (`src/lib/db.ts`):

- `reminderTime?: string` — `HH:mm` from a native time input. Absent or `""`
  means **no alarm is armed** for that habit. No migration: existing rows simply
  have no field and keep their current behaviour.

The edit form is the only writer. It reuses `HabitTimeField` (wrapped in the
folded `HabitReminderSection`) so there is one time control, not two. The field
is independent of `timeOfDay`, which plans *when the habit happens*; a reminder
time says when the phone should nudge.

## Native contract

The web computes the rules and sends only membership flags in the schedule
payload (`buildHabitReminderIds` → `scheduledHabitIds` / `completedHabitIds`,
plus `reminderTime` per habit). Kotlin never re-derives weekday, pause, archive
or completion: it checks that the habit is planned today, is not already done,
and that the fired alarm still matches the stored time. Rules live once, in the
testable TypeScript predicate.

## Battery question (main_plan.md §1 step 5)

- **What wakes the device:** one inexact `AlarmManager.setWindow` alarm per
  reminder-enabled habit (10-minute window, like the XX:57 reminder), re-armed
  on schedule sync, on app start and after a reboot. No polling, no timers while
  the app is open.
- **Default when state is unreadable:** no notification. A missing, stale or
  unparseable schedule payload cancels/skips the alarm rather than guessing.
- **What turning it off does:** the existing notifications enable/disable
  switch (`cadence_notifications_enabled`) also cancels every habit alarm.
  Clearing a single habit's time cancels that habit's alarm on the next sync.

HD9 (the "never miss twice" nudge) reuses this single alarm: the payload also
carries a normalized `nudgeTime` (reminder time, else the planned time) and a
`missedYesterday` flag. A habit with no explicit reminder is armed only when it
was planned yesterday and missed; the alert then changes wording instead of
adding a second notification. Unclear or absent times arm nothing.

Skipped: exact alarms, per-habit snooze, repeat intervals, browser notifications
(a closed web page cannot wake a phone), and any change to `timeOfDay`.
