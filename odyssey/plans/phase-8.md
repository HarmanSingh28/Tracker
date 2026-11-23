> **Extracted from main_plan.md -- this file holds the FULL spec and the authoritative
> status lines for PHASE 8 - FOCUS PAGE & SHORT-FORM COUNTING.**
>
> - Edit a feature line HERE (or via `node scripts/plan.js done/status`), then run
>   `node scripts/plan.js reindex` -- the index in `main_plan.md` is generated from this file.
> - The one-line brief in `main_plan.md` is NOT sufficient -- read the whole phase file before coding.

## 10. PHASE 8 — FOCUS PAGE & SHORT-FORM COUNTING

**Owner decisions 2026-11-23** (recorded after the `ai.regainapp` v76.1.2138
reverse-engineering package was committed as `1edb525f`):

1. **Scope:** focus page + reels counting only. Everything else in the analysed
   app (social pressure, guilt notifications, paywalls, device-admin/uninstall
   protection, launcher/split-screen blocking, ads) is **reviewed and declined**
   in the table below, not scheduled.
2. **Count source:** **native detection only**. No manual tap counter, no
   `UsageStatsManager` time proxy, no invented zero. The focus page shows an
   honest "counting unavailable" state until the native detector exists.
3. **Navigation:** a **fifth** `/focus` tab in the bottom navigation, registered
   in the shell's keep-alive route table and warm order.
4. **Session output:** plan only for this session; feature 1 is briefed and stops
   for approval before any code.

Source material: `AppReverseEngineering/reports/Complete_App_Analysis.md` §§1–3,
`Implementation_Spec.md` §§6.5, 7.2, 18–19, `Technical_Architecture.md` §1.2,
and the new static finding `AppReverseEngineering/reports/Reels_Scroll_Counter_Finding.md`.

### 10.1 The new focus surface

Build in this order: shell wiring → honest focus home → progress → counting.
The page is a **hub over existing features**, not a rewrite of them: `D1` owns the
session modal, `D2` owns the timer layouts, `E7` owns measured focus minutes, and
the schedule cards come from the schedule store. Nothing here writes a second
copy of any of those values.

- [ ] **P8F-1** — Fifth `/focus` tab: new client-only route, bottom-nav item, keep-alive registration and warm order. `NOT BUILT` · Spec: add `/focus` to `src/components/layout/app-routes.tsx` (`routeTable`, `warmOrder` after the four existing tabs), `src/components/layout/bottom-nav.tsx` (fifth `Link`, existing `navItems` shape and tokens), and extend the `C10` numeric shortcut set from 1–4 to 1–5. Reuse existing Odyssey controls from `src/components/ui/` first (rule 27); no Astryx before `DS-2`. The shell's `--app-nav-h` / `--app-content-bottom` tokens already reserve nav space — do not introduce a second nav height. Verify 360/390/430 in light and dark, all five tabs reachable, `RouteView` still bails out on hidden screens, and no listener is left running. · src: `AppReverseEngineering/reports/Complete_App_Analysis.md §1.1`, `src/components/layout/{bottom-nav,app-routes}.tsx` · also: `C10`, `CONS-2`

- [ ] **P8F-2** — Focus home: an honest at-a-glance page. `NOT BUILT` · Spec: a focus ring showing **today's measured focus minutes against the daily goal** (read the existing `E7` derivation; never a stored counter), a **Start focus** action opening the existing `D1` session, an **Upcoming schedule** card reading the schedule store, and a screen-time card that renders "not measured on this device" until a native usage source exists — no fabricated minutes. Every number comes from one existing source; the page is a reader, never a second writer. Reuse existing cards/ring styling and CSS-var Tailwind tokens; the page must work in light and dark and honour reduced motion. · src: `AppReverseEngineering/reports/Complete_App_Analysis.md §2`, `Implementation_Spec.md §7.2` · also: `D1`, `E7`, `INT-1`

- [ ] **P8F-3** — Focus progress on the page: Day / Week / Month views with focus minutes, a session list and the daily-goal editor. `NOT BUILT` · Spec: mirror the reference's Progress screen (`R41b`, `R42`) using existing `E7` data and the existing goal-edit path; no new table and no new timer. Derived values only — an uncompleted/cleared session must lower the number on every view. Empty states say "no focus time recorded yet", not 0% of an invented target. · src: `AppReverseEngineering/screenshots/R41b_schedule_progress.png`, `Complete_App_Analysis.md §2.5` · also: `E7`, `D1`

- [ ] **P8F-4** — Shorts/Reels count state on the focus page. `BLOCKED` · Blocked on `BP-1`'s policy decision + native bridge contract, per the owner's "native detection only" choice. Spec: while no detector exists, render an explicit "counting unavailable" state with no numeric value; when a native count exists, read it **read-only** through `src/lib/utils/android-bridge.ts`, reset "today" by derived local-midnight arithmetic (no alarm), freeze the last known total behind "counting off" when the user disables counting, and label a time-based source as **minutes**, never "reels". No per-app names, captions, screenshots, interests or upload; no wake loop; no manual counter. The APK's `reelsScrolledCount` is a detector signal, not this display value (see the static finding). · src: `AppReverseEngineering/reports/Reels_Scroll_Counter_Finding.md`, `plans/phase-8.md §10.3` · also: `BP-1`, `XL16`, `XL5`

- [ ] **P8F-5** — Accessibility policy decision and ADR for short-form counting. `GATED` · Spec: before any native code, decide whether a narrow, opt-in, count-only Accessibility service is acceptable for this app; record event types actually used, why content access is unnecessary, default-off storage, one-tap off switch, local-midnight derivation, and the Play Accessibility-policy position. Resolve the inherited assumptions `[A10]`/`[A13]` from `Implementation_Spec.md` in that ADR. No code until the decision is written. · src: `AppReverseEngineering/reports/Implementation_Spec.md §§6.4, 8, 16`, `AppReverseEngineering/reports/Reels_Scroll_Counter_Finding.md` · also: `BP-1`, `XL5`

### 10.2 Counting features moved into this phase

Moved here by owner decision 2026-11-23 so the data half, the gate and the display
half of short-form counting are planned together. Statuses are unchanged.

- [ ] **BP-1** — Short-form reels & Shorts counter, live across other apps. `GATED` — this is the mechanic the analysed app ships: an Android **Accessibility Service** observes scroll events inside named apps (Instagram, YouTube, Facebook, Snapchat) and a floating overlay (`SYSTEM_ALERT_WINDOW`) ticks the count **live while the user is still in the other app**; the tally is stored on the device. **Deciding constraints:** the web layer cannot see other apps, so this is native-Android only; it needs the Accessibility Service plus overlay permission; and it falls under Google Play's Accessibility API policy, so code cannot start until an explicit policy decision + ADR (odyssey previously declined Accessibility for app blocking, `XL5` — this is a narrower, opt-in, count-only use). Local and content-free: no titles, captions, screenshots or interests are read, and nothing is uploaded. Honest fallback if Accessibility is refused: `UsageStatsManager` per-app foreground **time** (coarser, permission-lighter, not a literal reel count). **New static evidence 2026-11-23:** the APK's `reelsScrolledCount` is an internal scroll-detector signal in `MyMonitorInAppBlockService.checkIfScrolled`, not a user-facing tally; any rebuild must define its own display contract. **Moved from Phase 2 §4.7 to Phase 8 by owner decision 2026-11-23.** · also: `XL5`, `XL14`, `XL16`, `P8F-4`, `P8F-5`

- [ ] **XL16** — Reels/Shorts tally on the home-screen widget — today's count from `BP-1`, drawn by `XL12`. `DECLINED` — neither dependency exists, and the data half is itself `GATED`: **`BP-1`** (now Phase 8 §10.2) owns the count and cannot start until the Play Accessibility-policy decision + ADR, and **`XL12`** owns the widget surface. Deciding constraints, fixed now so neither half has to be re-derived: **(1) the widget cannot read IndexedDB.** A Glance widget is native and the web layer is a WebView of the deployed site, so the tally must live in native storage written by `BP-1`'s counter service and read by the widget; the web screens mirror it **read-only** through `android-bridge.ts`, never a second writable copy. **(2) No wake loop.** The widget refreshes on Glance's own bounded `updatePeriodMillis` (Android floors it at 30 minutes) and when the counter service ticks — never a 1 Hz timer — and "today" resets by **derived local-midnight** arithmetic, not a scheduled alarm. **(3) Default off and stoppable** (battery gate): it shows nothing until `BP-1`'s opt-in is on, and turning that off freezes the last known total behind a "counting off" label rather than leaving a live-looking stale number. **(4) The number must not lie.** If `BP-1` ships the `UsageStatsManager` fallback, the widget says **minutes**, not "reels" — a count label over foreground time is the false-value class this repo audits for (`BUG-5`, `M13`). Local and content-free: no app names, captions, screenshots or interests, nothing uploaded. **Deliberately not in scope (rule 23):** per-app breakdown, a weekly trend chart, a block/pause action on the widget, and the `XL13` shade HUD — the tally ships on the `XL12` widget only · src: `MASTER_TODO_REVISED.md §15.12 L877` · also: `BP-1`, `XL12`, `XL13`, `INT-1` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18; widget surface (XL12) is the new home-screen path; this item no longer applies in current form. **Moved from Phase 5 §7.4 to Phase 8 by owner decision 2026-11-23; status stays DECLINED.**

### 10.3 Counting contract (decided, not re-derived)

- **Source of truth:** native storage written by an opt-in detector. The web focus page and any future widget are read-only mirrors via `android-bridge.ts`.
- **Default:** off. No detector, no permission request and no count on first use. Turning it off freezes the last total behind a "counting off" label.
- **Time boundary:** "today" is derived from local midnight; no scheduled reset alarm, no wake loop.
- **Honesty:** a detector that measures time reports minutes; only an actual scroll detector may report reels/shorts. Unknown or unreadable state renders "counting unavailable", never `0` and never a stale live-looking number.
- **Privacy:** no titles, captions, app names from content, screenshots, interests, network calls or analytics. Battery question answered: nothing wakes the device for this feature; the default when native state is unreadable is "counting unavailable"; turning it off is one tap and stops all reads.
- **Scope boundary:** counting is not blocking. App limits, Shorts blocking and anti-bypass protections stay out of this phase (see the declined table).

### 10.4 Reviewed and deliberately not in Phase 8 (owner decision 2026-11-23)

| Analysed behaviour | Decision | Reason |
|---|---|---|
| Guilt-trip notification engine (40 seeded messages, six mascot emotions) | Declined | Emotional pressure on missed days conflicts with Odyssey's "recover kindly" promise; no new notification program. |
| Social groups, live presence, weekly leaderboards, wake-up nudges | Declined | Needs accounts, UGC moderation and Play policy; Phase 4 owns social, and this phase is local-first. |
| Paywall, 70% countdown, gift-box gamble, exit downsell, price experiments | Declined | Odyssey has no payments or accounts (ADR 0010); no countdown or manufactured scarcity. |
| Strict Mode, uninstall protection, launcher/split-screen/floating-window blocking | Declined | Coercive and user-trapping; the handoff spec forbids it. |
| Block Shorts/Reels, websites, adult content, notifications (enforcement) | Declined here | Counting is not blocking; `D6`/`XL5`/`INT-1` own any future blocking, already gated. |
| Premium Themes, Science-Backed Music | Declined | Explicit owner exclusion in the handoff spec §19; HD14/HD15 stay in Phase 7. |
| Observe/session replay, Firebase/Mixpanel/Segment/OpenTelemetry, in-house ads | Declined | Zero analytics or telemetry is a Definition-of-Done requirement. |
| Screen-time dashboard and app limits from the Blocks tab | Deferred, not in this phase | Native usage access is a separate surface (`INT-1`); the focus card degrades honestly until then. |

**Phase 8 exit gate:** all five tabs reachable and themed in light/dark at 360/390/430;
focus numbers come from existing derived sources only; no false or placeholder
shorts count; native counting remains behind a written policy ADR; `npm run verify`
green; no listener left running.
