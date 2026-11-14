# ADR 0010 — Unlock-only progression (no diamonds, no XP)

> **Status:** Accepted
> **Date:** 2026-11-13
> **Supersedes in effect:** ADR 0001 (reward economy), ADR 0002 (reward vault), ADR 0006/0006-keystone habit decisions tied to XP bonuses
> **Scope:** Removes the currency economy from the app. **No code change in this document.**

## 1. Decision

Odyssey will not use diamonds, XP, levels-as-currency, a temporary/reward vault, or any purchasable/claimable in-app currency. Progression items unlock when the user reaches day-count thresholds: completed days of any habit, a specific habit, or days of following the schedule (using the app's existing derived day counters).

Ranks and streaks remain as days-based progress signals. Keystone and frog mechanics (which existed to grant XP bonuses) are removed.

## 2. Data

On first launch after this change, stored currency balances and settlement/claim history are wiped (XP, level, diamonds, freeze counters, and the reward-settlements ledger). This is irreversible but intentional: balances would otherwise imply a currency system that no longer exists. Habit logs, schedule blocks, and other user content are not deleted.

## 3. Rationale

- Owner direction: "there is no diamonds and xp thing in the app, the user can just unlock the items if he completed specific number of days of any habit or following schedule etc."
- Simplifies the mental model (do the day → earn the unlock) and removes a parallel economy that duplicated progress signals already expressed as days done.

## 4. Follow-up

Phase 3 defines the unlock catalog and conditions (thresholds per item, visible locked/unlocked state, unlock celebrations). The Armory/shop surface is removed until replaced by that unlock experience.
