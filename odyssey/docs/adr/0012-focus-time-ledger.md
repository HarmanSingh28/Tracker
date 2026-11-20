# ADR 0012 — Measured focus time as a per-session ledger (E7)

Date: 2026-11-20 · Feature: E7 (`plans/phase-2.md`) · Owner decisions: count
**measured** focus time, from **all** focus sessions, with **no target**, no
separate page, and a tappable Stats card that opens a paged bar chart.

## Decision

Add one additive Dexie table, `focusLogs` (version 5):

```
FocusLog { id, userId, date (YYYY-MM-DD local), minutes, habitId?, blockId?, loggedAt }
```

Each row is **one finished portion of a focus session**, written by the focus
timer when it pauses or closes. The day's focus hours are the **sum** of that
day's rows. No existing table or row changes; nothing to migrate.

Why not reuse `HabitLog.value`: it is a counted habit's progress toward a
target, uses the MAX model (best run, not total), and free sessions from a
schedule block deliberately write nothing (ADR 0009). Counting it would silently
mix pages/minutes/glasses and miss most focus time. The MAX model's own comment
names an owner request for additive focus minutes as its upgrade trigger; this
is that request, so it gets a separate ledger instead of changing that model.

## Writing rule

The session modal tracks the cumulative minutes it has already banked in a ref
and writes **only the delta**. Pause, resume, close, restart and a reloaded
Pomodoro snapshot therefore cannot double-count. Restart resets the ref; the
ledger rows it already wrote stay (a new run is new time). Sessions already
banked before this change are not backfilled — the chart starts from zero and
grows with measured sessions.

## Scope and exclusions

All sessions count: habit-linked (time-unit, counted or simple) and free block
sessions. No new notification, no APK change, no target, no habit tag, no
category split, no counting of scheduled-but-unstarted blocks, and no changes to
the existing MAX model for counted habit values.
