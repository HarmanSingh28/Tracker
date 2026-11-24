# ADR 0014 — Reclaim Usage Access, Launch Friction, and Focus-Session Interception

> **Status:** Accepted
> **Date:** 2026-11-25
> **Decision owner:** the app owner, 2026-11-25
> **Scope:** policy and native design contract for `INT-1`, `P8F-14`, `P8F-15`, `P8F-16`, and `D10`. This document writes no code.

## 1. Decision

Odyssey may use opt-in Android permissions to power the Reclaim screen-time dashboard, app-open counts, launch friction, usage nudges, daily hard limits, and Focus-session app blocking:

1. **Usage Access (`PACKAGE_USAGE_STATS`)** for `INT-1` and `D10`:
   - Reads per-app foreground duration and **app-open counts** across all three categories (`Distracting`, `Need Friction`, `Useful`).
   - Never counts or displays backed-out / resisted open attempts.
   - Exposes usage totals read-only to the web layer via `android-bridge.ts`; the web never owns a second writable copy.
2. **Foreground Interception & Overlay (`SYSTEM_ALERT_WINDOW` or full-screen Activity)** for `D10` / `P8F-14` / `P8F-15` / `P8F-16`:
   - **`Need Friction` launch delay**: 30-second countdown with calm, non-rude copy (*"Close this app as soon as you finish your work"*), respecting the per-app skip-button toggle (`P8F-12`).
   - **10-min productive break & usage milestones (`P8F-14`)**: per-app toggles for `Need Friction` and `Distracting` apps. Milestones fire at `5m`, `10m`, `30m`, `1h`, `1h 30m`, `2h` (and every `30m` after) without a 30s delay; at `10m`, the milestone message and 30s productive break merge into one combined prompt when both are enabled.
   - **`Distracting` hard limit + 50% next-day borrow (`P8F-15`)**: once the daily limit is reached, extra usage is capped at **50% of the next day's daily allowance**, after which the app hard-locks itself for the rest of the day and deducts the borrowed minutes from tomorrow's limit at local midnight.
   - **Focus-session blocking (`P8F-16`)**: during an active Focus session, `Useful` apps are allowed by default; `Need Friction` and `Distracting` apps are blocked unless opted into the Focus allowed-apps list (via the per-app Manage App toggle + Focus setup selection).

## 2. Hard Red Lines (Battery, Privacy, Non-Coercion)

- **No wake loops**: session timers and milestone checks run only while a tracked app is actively in the foreground (or during an active Focus session); nothing polls when the screen is off or on the home screen. Day rollover derives from local midnight.
- **No gesture injection or content scraping**: `canPerformGestures` and node-text/caption reading remain banned (consistent with ADR 0013).
- **No user trapping**: no Device Admin, no uninstall protection, no launcher replacement (`ProxyLauncherActivity`), and no shaming/guilt copy. Every opt-in can be turned off in one tap.
- **Local-first, zero upload**: all usage stats, open counts, and limits remain strictly on device.

## 3. Unblocks

This ADR resolves the policy gate for `D10` (enforcement) and `INT-1` (usage access + open counts), and locks the behavioral rules for `P8F-14`, `P8F-15`, and `P8F-16` before Stage 1 feature briefings and implementation begin.
