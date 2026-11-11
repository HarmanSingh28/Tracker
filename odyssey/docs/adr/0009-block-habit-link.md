# ADR 0009: Optional block→habit link (`ScheduleBlock.habitId`)

Date: 2026-11-11 · Status: Accepted · Decided by: owner instruction (D1 remainder)

## Context

`D1`'s last unbuilt piece is starting a focus session **from a planner block**: tap a
Deep Focus block's category icon on the planner rail and the focus session opens
full-screen. The focus session, however, is per-habit — its countdown target and
the minutes it banks both come from a habit's daily log — while a `ScheduleBlock`
carries no habit reference at all (title, category, status only).

The owner's decisions, 2026-11-11:

- The **category icon** is the entry, on the **planner only** (Quick Schedule's icon
  keeps its type-switching job). Only **Deep Focus (`work`) blocks** open focus;
  other categories behave exactly as today.
- No "Start focus" button in the block editor.
- The **habit connection is optional**: tapping the icon opens the session without
  checking any link; inside the session a **Connect to habit** control lets the user
  attach a habit. A block with no habit runs a pure focus timer that **logs nothing**.
- On session close, a still-pending block asks **once** — "Mark done?" — never
  automatic (rule 19: no silent status change).

## Decision

`ScheduleBlock` gains an **optional `habitId?: string`**.

- **Additive, not indexed.** Nothing queries blocks-by-habit; the only read is
  "resolve this block's habit", which is a store lookup by id. An index would force
  a Dexie version bump for zero benefit.
- **Written from exactly one place:** the focus session's connect/disconnect
  control (`db.scheduleBlocks.update`). The block editor never touches it.
- **A missing/deleted/archived habit resolves to "no habit"** at read time. The
  stored id is left alone (no silent cleanup mutation — rule 19); the session simply
  runs unlinked until reconnected.
- **Banking model unchanged** (ADR 0001 max model): connecting mid-session means the
  stop/close bank writes `max(already-logged, floor(elapsed))` for the newly linked
  habit — the same single formula every session path already uses.

## Consequences

- An unlinked focus session has **no target countdown and banks nothing**; the
  session page shows the block title with neutral theming instead of a habit colour.
- Block completion via the post-session prompt is allowed **before the block's end
  time** — a deliberate exception to the status-pill review rule (`canReview`
  requires the block to have ended): the prompt only appears after a real focus
  session the user ran, so the evidence of work already exists. The status pills
  keep their rule untouched.
- Focus time still never feeds XP/rewards beyond the existing `XP_PER_BLOCK_COMPLETED`
  block-completion credit (separate pool, ADR 0002) — the "bank decision" remains
  declined.
