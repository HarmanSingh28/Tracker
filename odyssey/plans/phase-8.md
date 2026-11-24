> **Extracted from main_plan.md -- this file holds the FULL spec and the authoritative
> status lines for PHASE 8 - FOCUS PAGE & SHORT-FORM COUNTING.**
>
> - Edit a feature line HERE (or via `node scripts/plan.js done/status`), then run
>   `node scripts/plan.js reindex` -- the index in `main_plan.md` is generated from this file.
> - The one-line brief in `main_plan.md` is NOT sufficient -- read the whole phase file before coding.

## 10. PHASE 8 — FOCUS PAGE & SHORT-FORM COUNTING

**Owner decisions 2026-11-23** (after the `ai.regainapp` package was committed as
`1edb525f` and the `com.brainrot.android` (BrainPal) package as `f1170265`):

1. **Scope:** focus page + reels counting only. Everything else in either analysed
   app (social pressure, guilt/roast copy, paywalls, locks, device-admin/uninstall
   protection, launcher/split-screen blocking, ads) is **reviewed and declined**
   in §10.5, not scheduled.
2. **Count source:** **native detection only**, modelled on BrainPal's verified
   counting loop (§10.3). No manual tap counter, no `UsageStatsManager` time proxy
   presented as a reel count, no invented zero. The focus page shows an honest
   "counting unavailable" state until the native detector exists.
3. **Navigation:** a **fifth** `/focus` tab in the bottom navigation, registered
   in the shell's keep-alive route table and warm order.
4. **Session output:** plan only; feature 1 is briefed and stops for approval
   before any code.

**Revision 2026-11-23 (BrainPal evidence):** the first draft of this phase was
written from the Regain package plus second-hand BrainPal notes. The BrainPal
package now supplies runtime-verified and decompiled mechanics, so every counting
spec below cites it. Regain remains evidence for the *focus-timer* side only; its
`reelsScrolledCount` is an internal detector signal, not a tally
(`AppReverseEngineering/reports/Reels_Scroll_Counter_Finding.md`).

Source material: `AppReverseEngineering/brainpal/reports/Reverification_Addendum.md`
(read first — it corrects earlier claims), `Complete_App_Analysis.md` §§4–5,
`Implementation_Spec.md` §§4–6, 9, 14, `Runtime_Test_Log.md` Phase 3,
`Decompilation_Findings.md` §§2–4, `logs/accessibility_service_config.xml`,
`logs/room_create_tables.txt`; plus `AppReverseEngineering/reports/Complete_App_Analysis.md`
§§1–3 for the focus-timer side.

### 10.1 The new focus surface

Build in this order: shell wiring → honest focus home → progress → counting.
The page is a **hub over existing features**, not a rewrite of them: `D1` owns the
session modal, `D2` owns the timer layouts, `E7` owns measured focus minutes, and
the schedule cards come from the schedule store. Nothing here writes a second
copy of any of those values. The reels half mirrors BrainPal's **Today** screen
(jar, count, remaining, streak chip) in Odyssey's own tokens — never its amber
palette or pink mascot.

- [x] **P8F-1** — Fifth `/focus` tab: new client-only route, bottom-nav item, keep-alive registration and warm order. `SHIPPED` · Spec: add `/focus` to `src/components/layout/app-routes.tsx` (`routeTable`, `warmOrder` after the four existing tabs), `src/components/layout/bottom-nav.tsx` (fifth `Link`, existing `navItems` shape and tokens), and extend the `C10` numeric shortcut set from 1–4 to 1–5. Reuse existing Odyssey controls from `src/components/ui/` first (rule 27); no Astryx before `DS-2`. The shell's `--app-nav-h` / `--app-content-bottom` tokens already reserve nav space — do not introduce a second nav height. Verify 360/390/430 in light and dark, all five tabs reachable, `RouteView` still bails out on hidden screens, and no listener is left running. · src: `AppReverseEngineering/brainpal/reports/Complete_App_Analysis.md §5.1` (four-tab reference), `src/components/layout/{bottom-nav,app-routes}.tsx` · also: `C10`, `CONS-2` · done 2026-11-23: fifth Focus tab: client-only route, bottom-nav item, keep-alive + warm order, 1-5 shortcut, nav/shortcut parity test; npm run verify green (54 suites/700 tests), browser 360/390/430 light+dark, 0 hidden-screen mutations, 0 console errors

- [x] **P8F-2** — Focus timer page (owner-redesigned 2026-11-23; replaces the earlier focus-home brief). `SHIPPED` · Spec, approved by owner: the page shows a **ring of today's measured focus total** (from the existing `E7` record), a **Start focus** button and one muted "Reels count unavailable" line. No schedule card, no goal ring, no banners, no mascot. **Start focus** opens a sheet with three tabs: **Timer** (scroll wheel for session length, then break count + break length), **Stopwatch** (break count only), **Pomodoro** (focus duration + break duration). A **daily focus target** is asked once, on first use, and stays editable from the page. On session end a result window animates the ring's centre number from the previous daily total to the new one. A **Connect a time-based habit** row reuses the existing habit picker; banked minutes feed the linked counted habit through the store's existing write path. **Planner's Deep Focus icon opens this page** (`router.push("/focus")`) instead of the old session modal; the old modal is not used here. Timer math reuses the pure `session-timer.ts` helpers and one wall-clock tick, never an interval that accrues time. The reels half stays "counting unavailable". Existing shadcn-style `Button`, sheet and picker primitives on `globals.css` tokens only; no Astryx before `DS-2`; no new colour source; reduced motion honoured. Built in two commits: this visible page first, then `P8F-9` for background running. · src: `AppReverseEngineering/reports/Complete_App_Analysis.md §2`, owner instructions 2026-11-23 · also: `D1`, `D2`, `E7`, `P8F-4`, `P8F-9` · done 2026-11-23: Focus timer page: ring of today's focus total, Start focus with 3-tab setup sheet (Timer wheel + breaks, Stopwatch break count, Pomodoro durations), one-time editable daily target, connect-time-habit row, animated result total, Planner focus icon opens /focus; web half only, background native is P8F-9; npm run verify green 55 suites/705 tests · status 2026-11-23: SHIPPED -- UI rebuilt 2026-11-23 after owner rejection of the 3-row list picker: Stitch reference used properly; centred wheel with selection band + faded neighbours, stepper + chips for breaks; npm run verify green 55 suites/705 tests; browser light+dark 390, all 3 tabs and Continue verified, 0 console errors · status 2026-11-23: PARTIAL -- UI removed 2026-11-23 on owner instruction pending reference images; only the /focus tab shell remains; timer logic and picker deleted · done 2026-11-23: Focus page rebuilt from owner's Stitch project (1793423417107887432): 204px ring + target edit + Start focus + habit card; 3-tab setup sheet with drum wheels/lens/notches, break stepper and chips; target and completion modals; 6 pure timer tests; verify green 55 suites/706 tests, browser light+dark 390 checked against Stitch screens · status 2026-11-23: SHIPPED -- time drum wheel changed from tap-to-select to continuous pointer slide: numbers track the drag pixel-by-pixel and settle on the nearest value; fixed row-origin math so every selected value centres in the lens; browser drag verified 25m -> 15m, verify green 55 suites/706 tests · status 2026-11-23: SHIPPED -- dial fixes: trackpad wheel consumes its own event and snaps to listed values, direction corrected, click-to-select animates, centre value brightest and scales, Pomodoro focus 5-600/break 5-30 wheels side by side at 25/5 defaults with generic Breaks section removed, Timer 0-24 hours, stopwatch counts up from zero, daily target defaults to Not selected, completion modal centre fixed, tab transitions replay; verify green 55 suites/706 tests · status 2026-11-24: SHIPPED -- owner batch: Focus goal copy + first-open prompt + Select button after choosing, centred wheel value brightest, Pause focus then Resume/Stop sequence, shorter connect row without Auto, per-second countdown and ring animation, mode-switch close/reopen animation, Timer minute dial starts at 5 when hour is zero; verify green 55 suites/706 tests · status 2026-11-24: SHIPPED -- completion loop fixed: countdown no longer restarts/fires onComplete every render and finish clears the wall clock plus a one-write guard, so the result modal stops being laggy and today total stops climbing; goal prompt first-visit-only, goal dialog resets on open, timer hour 0 cannot leave a 0m draft, focus-window switch uses the existing sheet animations; verify green 55 suites/706 tests · status 2026-11-24: SHIPPED -- goal window: removed subtitle and chips, 30-minute steps labelled 30 min/1h/1h 30 min, Not selected first and removed only on reopen after a real choice; pause/resume cross-fade now uses one matched 300ms transition; dial ticks share the number rows' transform, scale and timing, centre text no longer dimmed by a translucent band and edges fade so the top of minute/break wheels leaves no trace; verify green 55 suites/708 tests · status 2026-11-24: SHIPPED -- focus window now slides up as Start focus is tapped (was only animated after a mode switch); mode switch still closes down then reopens; verify green 55 suites/708 tests

- [x] **P8F-3** — Focus progress on the page: Day / Week / Month views with focus minutes, a session list, the daily-goal editor, and the reels histogram. `SHIPPED` · Spec: mirror BrainPal's Progress screen (`37`, `38`) using existing `E7` data and the existing goal-edit path: an hourly bar chart, total reels, time spent and a top-apps list once counting exists; the weekly view is **free and unblurred** (BrainPal blurs it behind Pro; Odyssey has no Pro). No new table and no new timer for the focus half. Derived values only — an uncompleted/cleared session must lower the number on every view. Empty states say "no focus time recorded yet" / "counting unavailable", not 0% of an invented target. · src: `AppReverseEngineering/brainpal/reports/Complete_App_Analysis.md §5.6`, `screenshots/37_progress_tab.png`, `Implementation_Spec.md §6.5` · also: `E7`, `D1`, `P8F-4` · status 2026-11-23: NOT BUILT -- revised 2026-11-23: adds hourly reels histogram, time spent and top apps; weekly view free and unblurred · done 2026-11-24: focus-only progress shipped: Day/Week/Month views, hourly bar chart for today, session list and goal editor reuse, all derived from measured focus logs with no new table/timer; empty state and live updates verified; verify green 56 suites/714 tests · status 2026-11-24: SHIPPED -- changed to daily totals only: one row per user and date, no individual session length recorded or listed; weekly/monthly chart has right-side dynamic values, a theme-coloured target line at 80 percent height, and tap/drag detail cards; verify green 56 suites/715 tests · status 2026-11-24: SHIPPED -- chart axis refined: integer values on the left scaled so the target line starts at 80 percent height, axis grows and line moves when a bar exceeds the target, dashed themed line with a bordered target label; verify green 56 suites/716 tests · status 2026-11-24: SHIPPED -- chart line clamped inside the plot when a bar dwarfs the goal (never falls into the date labels); removed the Day tab and the daily goal pill from the Focus page, goal editing stays in the progress card; verify green 56 suites/716 tests

- [ ] **P8F-4** — Shorts/Reels count state on the focus page. `BLOCKED` · Blocked on `BP-1`'s policy decision + native bridge contract, per the owner's "native detection only" choice. Spec: while no detector exists, render an explicit "counting unavailable" state with no numeric value; when a native count exists, read it **read-only** through `src/lib/utils/android-bridge.ts` from the event→split store (§10.3), reset "today" by derived local-midnight arithmetic (no alarm), freeze the last known total behind "counting off" when the user disables counting, and label a time-based source as **minutes**, never "reels". No per-app names from screen content, captions, screenshots, interests or upload; no wake loop; no manual counter. · src: `AppReverseEngineering/brainpal/reports/Implementation_Spec.md §§4.1, 5.1, 6.3`, `Reverification_Addendum.md §5` · also: `BP-1`, `XL16`, `XL5`, `P8F-6` · status 2026-11-23: BLOCKED -- revised 2026-11-23: reads the event-to-split store read-only; estimate labelling per BrainPal throttle evidence

- [x] **P8F-5** — Accessibility policy decision and ADR for short-form counting. `SHIPPED` · Spec: before any native code, decide whether a narrow, opt-in, count-only Accessibility service is acceptable for this app. The ADR must state the event types actually used (BrainPal's verified set is `typeWindowsChanged|typeViewScrolled|typeWindowContentChanged|typeWindowStateChanged`, timeout 500 ms), **drop `canPerformGestures`** (BrainPal can inject taps/swipes; Odyssey must not), keep `canRetrieveWindowContent` only if the chosen heuristic needs node text and say so, default-off storage, one-tap off switch, local-midnight derivation, and the Play Accessibility-policy position. Resolve the inherited assumptions `[A10]`/`[A13]` (Regain spec) and BrainPal `A03`/`A13`/`A14` in that ADR. No code until the decision is written. · src: `AppReverseEngineering/brainpal/logs/accessibility_service_config.xml`, `Reverification_Addendum.md §3`, `Implementation_Spec.md §8` · also: `BP-1`, `XL5` · status 2026-11-23: GATED -- revised 2026-11-23: ADR must drop canPerformGestures and state the exact event types from BrainPal config · done 2026-11-24: owner approved count-only Accessibility opt-in; ADR 0013 records exact four event types, 500ms timeout, no gestures, no node text, default-off one-tap stop, local-midnight and local-only data, honest minutes fallback, Play review risk accepted, inherited assumptions resolved

### 10.2 Counting features moved into this phase

Moved here by owner decision 2026-11-23 so the data half, the gate and the display
half of short-form counting are planned together. Statuses are unchanged.

- [ ] **BP-1** — Short-form reels & Shorts counter, live across other apps. `GATED` — **now specified from BrainPal's verified loop, not from second-hand notes.** An Android Accessibility service watches six hard-coded packages (`com.zhiliaoapp.musically`, `com.ss.android.ugc.trill` (a TikTok variant, not Triller), `com.google.android.youtube`, `com.instagram.android`, `com.snapchat.android`, `com.facebook.katana`); window-content/scroll events inside a foreground TTL session feed a counting sink; the count is heuristic/throttled (runtime: 23 swipes → 16 increments), so **one event is not one reel**. Data model is events first (`reels_events`) aggregated into per-app/per-day and per-hour splits — that is what drives "Top apps" and the hourly histogram. A floating bubble shows the live count over other apps (separate opt-in, `P8F-8`); a foreground fallback service estimates reels from watch time when Accessibility is unavailable and **must be labelled an estimate**. **Deciding constraints:** native-Android only; needs the Accessibility service (overlay only for the bubble); falls under Google Play's Accessibility API policy, so code cannot start until an explicit policy decision + ADR (`P8F-5`; odyssey previously declined Accessibility for app blocking, `XL5` — this is a narrower, opt-in, count-only use). Local and content-free: no titles, captions, screenshots or interests are read, and nothing is uploaded — BrainPal itself POSTs per-app counts and view durations to `api.brainpalapp.ai`, so its "nothing leaves your phone" claim is **not** a model to copy. Honest fallback if Accessibility is refused: `UsageStatsManager` per-app foreground **time**, labelled minutes. **Moved from Phase 2 §4.7 to Phase 8 by owner decision 2026-11-23.** · src: `AppReverseEngineering/brainpal/reports/Decompilation_Findings.md §§2–3`, `Runtime_Test_Log.md` Phase 3, `Implementation_Spec.md §§4.1, 5.1, 6.3`, `Reverification_Addendum.md §§4–5` · also: `XL5`, `XL14`, `XL16`, `P8F-4`, `P8F-5`, `P8F-8` · status 2026-11-23: GATED -- respecified 2026-11-23 from BrainPal verified loop: six tracked packages, TTL session, throttled increments, events-to-splits, watch-time fallback labelled estimate; no upload

- [ ] **XL16** — Reels/Shorts tally on the home-screen widget — today's count from `BP-1`, drawn by `XL12`. `NOT BUILT` — neither dependency exists, and the data half is itself `GATED`: **`BP-1`** (now Phase 8 §10.2) owns the count and cannot start until the Play Accessibility-policy decision + ADR, and **`XL12`** owns the widget surface. Deciding constraints, fixed now so neither half has to be re-derived: **(1) the widget cannot read IndexedDB.** A Glance widget is native and the web layer is a WebView of the deployed site, so the tally must live in native storage written by `BP-1`'s counter service and read by the widget; the web screens mirror it **read-only** through `android-bridge.ts`, never a second writable copy. **(2) No wake loop.** The widget refreshes on Glance's own bounded `updatePeriodMillis` (Android floors it at 30 minutes) and when the counter service ticks — never a 1 Hz timer — and "today" resets by **derived local-midnight** arithmetic, not a scheduled alarm. BrainPal's own widgets use `updatePeriodMillis=0` and Glance-driven updates, which is the same shape. **(3) Default off and stoppable** (battery gate): it shows nothing until `BP-1`'s opt-in is on, and turning that off freezes the last known total behind a "counting off" label rather than leaving a live-looking stale number. **(4) The number must not lie.** If `BP-1` ships the `UsageStatsManager` fallback, the widget says **minutes**, not "reels" — a count label over foreground time is the false-value class this repo audits for (`BUG-5`, `M13`). Local and content-free: no app names, captions, screenshots or interests, nothing uploaded. **Deliberately not in scope (rule 23):** per-app breakdown, a weekly trend chart, a block/pause action on the widget, and the `XL13` shade HUD — the tally ships on the `XL12` widget only · src: `MASTER_TODO_REVISED.md §15.12 L877`, `AppReverseEngineering/brainpal/reports/Reverification_Addendum.md §7` · also: `BP-1`, `XL12`, `XL13`, `INT-1` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18; widget surface (XL12) is the new home-screen path; this item no longer applies in current form. **Moved from Phase 5 §7.4 to Phase 8 by owner decision 2026-11-23; status stays DECLINED.** · status 2026-11-24: NOT BUILT -- owner 2026-11-24: status changed from DECLINED to NOT BUILT; still depends on BP-1 count plus the XL12 widget surface, neither shipped

### 10.3 The counting contract (BrainPal-verified behaviour, Odyssey deviations)

Verified in BrainPal (✅ runtime / 🔍 decompiled) and adopted as the behaviour spec:

- **Session state machine:** IDLE → ACTIVE(package, TTL) on an event from a tracked
  package; content-change events inside the TTL increment; system-ui/android
  events are ignored; another package or TTL expiry flushes the session to IDLE.
  Rapid app switching must not double-count.
- **Throttled counting:** increments are heuristic (16 per 23 swipes observed).
  The displayed number is an estimate of reels watched, and the UI must not claim
  per-swipe exactness.
- **Events → splits:** one row per reel event, rolled up per app per day and per
  hour. The focus page and progress read the rolls, never a single mutable counter.
- **Daily limit:** picker 10–50 (BrainPal default 25), **effective next day**
  ("Changes start tomorrow"); at the limit exactly one soft nudge; above the limit
  counting continues and nothing is blocked (Odyssey has no locks at all).
- **Day rollover:** local-midnight derivation resets the day and applies a pending
  limit change; no scheduled reset alarm.
- **Permission health:** when the service is unbound (e.g. after reboot) the app
  shows a "stopped counting — fix" banner with a one-tap path to the system
  setting; BrainPal checks periodically, at boot and pre-lock. Odyssey keeps the
  banner but drops the periodic wake loop: check on app foreground and on boot
  only (`P8F-7`).
- **Fallback:** a watch-time estimate when Accessibility is unavailable, always
  labelled as an estimate/minutes, never as reels.

Odyssey deviations (deliberate, recorded so nobody "fixes" them back):

- **No upload.** BrainPal syncs splits to its backend and carries Couchbase Lite,
  Mixpanel and Firebase; Odyssey keeps everything on device, zero telemetry.
- **No gesture injection.** `canPerformGestures` is dropped from the service config.
- **No locks, no paywall, no Pro blur.** Counting, limit, nudge and full history are
  free; the soft nudge is the only intervention.
- **No roast/guilt copy.** The nudge and empty states use Odyssey's warm voice.
- **Own visual language.** Jar/count/remaining layout is borrowed; colours, mascot
  and type come from `globals.css` tokens, not BrainPal's amber/pink.

### 10.4 Behaviour features on the focus page (BrainPal-derived, in scope)

- [ ] **P8F-6** — Daily reel limit with next-day effect and one soft nudge. `NOT BUILT` · Spec: a 10–50 wheel/stepper on the focus page ("Changes start tomorrow"), stored as a pending value applied at local midnight; at the limit show exactly one dismissible nudge card in Odyssey's warm voice; above the limit keep counting and never block. No lock types, no paywall. The nudge must not re-fire after dismissal on the same day. · src: `AppReverseEngineering/brainpal/reports/Complete_App_Analysis.md §§5.2, 5.7`, `Runtime_Test_Log.md` steps 17, 26–27, `Implementation_Spec.md §§5.2, 6.5` · also: `P8F-2`, `P8F-4`, `BP-1`

- [ ] **P8F-7** — Counting-health banner with a one-tap fix path. `NOT BUILT` · Spec: when the native counter is enabled but its Accessibility service is unbound or the overlay grant is missing, the focus page shows a calm "counting paused — fix" banner linking to the system setting; checked on app foreground and boot only (no periodic worker, no wake loop). When counting is off by choice, show "counting off", not an error. Depends on `BP-1` existing; until then the banner never renders. · src: `AppReverseEngineering/brainpal/reports/Decompilation_Findings.md §4`, `Complete_App_Analysis.md §8`, `screenshots/22_app_gate.png` · also: `BP-1`, `P8F-4`

- [ ] **P8F-8** — Floating live-count bubble over other apps (opt-in). `GATED` · Spec: BrainPal draws a small brain+count bubble over the tracked apps via `SYSTEM_ALERT_WINDOW`; Odyssey's equivalent is a separate, default-off opt-in that requires the overlay grant **and** the `P8F-5` policy decision. The bubble must not swallow taps outside its own small hit area, must disappear when counting is off, and must never render screen content from the observed app. No bubble until both gates clear. · src: `AppReverseEngineering/brainpal/reports/Complete_App_Analysis.md §5.2`, `Implementation_Spec.md §§6.3, 15`, `Runtime_Test_Log.md` steps 23–26 · also: `BP-1`, `P8F-5`, `XL5`

### 10.4b Background running (second commit of the timer, owner decision 2026-11-23)

- [x] **P8F-9** — Background focus timer: native foreground service + quiet notification. `SHIPPED` · Spec: the countdown continues when the user leaves the Focus page or closes the app. Battery answer (binding rule 10): **nothing wakes the device** (no alarm, no wake-lock); remaining time derives from a persisted absolute end timestamp; an unreadable state renders "no session running", never a stale number; **Stop** ends the session, clears the notification and stops all background work, so it can never run on without the user. Native work adds a foreground service and notification channel in `android/`, a bridge method pair (start/stop/read), web mirror through `src/lib/utils/android-bridge.ts`, a `version.json` bump and an APK rebuild (REL-1 coupling). Kotlin must compile (`JAVA_HOME` JBR 17 + Gradle 8.4 offline) before this line can ship. Reuses the existing notification/bridge patterns; no new dependency. · src: owner instruction 2026-11-23, `src/lib/utils/session-timer.ts`, `src/lib/utils/android-bridge.ts`, `android/app/src/main/java/com/odyssey/tracker/` · also: `P8F-2`, `REL-1`, `POL-1` · done 2026-11-24: background focus timer shipped: native foreground service + quiet countdown notification, Stop action, bridge start/stop/read with persisted absolute end time, web restore and completion logging, notification tap opens Focus, version 1.4.0 APK rebuilt; verify green 56 suites/712 tests, Kotlin Gradle offline build successful

- [x] **P8F-10** — Midnight rollover during an active focus session. `SHIPPED` — Owner 2026-11-24: when a session crosses local midnight, show a message, end the session, bank only the minutes completed before midnight into the previous day, then restart the same mode for the new day. Timer and Pomodoro restart with the remaining duration; Stopwatch saves recorded time and restarts from zero. One timeout to local midnight, no polling; the phone timer is stopped and restarted; a linked counted habit uses the previous day's date. · src: `src/components/focus/focus-content.tsx`, `src/lib/utils/focus-time.ts` · done 2026-11-24: midnight rollover shipped: message first, banks only minutes done before midnight to the previous day, then restarts timer or pomodoro with remaining time and stopwatch from zero; phone timer stopped and restarted, linked habit uses previous date; verify green 56 suites/717 tests

### 10.5 Reviewed and deliberately not in Phase 8 (owner decision 2026-11-23)

| Analysed behaviour | Source | Decision | Reason |
|---|---|---|---|
| Night / At-my-limit / All-day / Custom / Strict locks, "Lock reels" | BrainPal ✅ | Declined | Blocking is coercive and Pro-gated in the original; Odyssey's nudge is the only intervention. `D6`/`XL5` own any future blocking. |
| Paywall, 80% countdown, UPI QR/link, back-press & anti-cancel offers | BrainPal ✅ | Declined | No payments or accounts (ADR 0010); no manufactured scarcity. |
| Battle leaderboard, friend invites, Google login | BrainPal ✅ | Declined | Needs accounts + UGC moderation; Phase 4 owns social. |
| Weekly history behind a Pro blur | BrainPal ✅ | Declined as a gate | History ships free and unblurred (`P8F-3`); the blur itself is not copied. |
| Roast ladder, "brain dead" achievements, guilt/shame copy | BrainPal 📄 | Declined | Conflicts with "recover kindly"; no shame copy. |
| Reel recall, sealed guess, pace nudge, weekly story, D1 lock, NFC challenges | BrainPal ⚠️ | Declined | Present but never exercised; unverified mechanics are not a build spec. |
| Backend sync (`/scroll/update`), Couchbase Lite, Mixpanel/Firebase tokens | BrainPal 🔍 | Declined | Zero upload/telemetry is a Definition-of-Done requirement; do not copy tokens. |
| PairIP license check | BrainPal ✅ | Declined | Anti-tamper is not reproduced. |
| Guilt-trip notification engine (40 messages, six emotions) | Regain 📄 | Declined | Emotional pressure on missed days conflicts with the product promise. |
| Regain social groups, live presence, wake-up nudges | Regain ✅ | Declined | Accounts + moderation; Phase 4 owns social. |
| Regain Strict Mode, uninstall/launcher/split-screen protection | Regain 📄 | Declined | User-trapping; the handoff spec forbids it. |
| Premium Themes, Science-Backed Music | Regain 📄 | Declined | Explicit owner exclusion; absent from BrainPal too. |
| Screen-time dashboard / app limits from Regain's Blocks tab | Regain ✅ | Deferred | Native usage access is a separate surface (`INT-1`); the focus card degrades honestly until then. |

**Phase 8 exit gate:** all five tabs reachable and themed in light/dark at 360/390/430;
focus numbers come from existing derived sources only; no false or placeholder
shorts count; the reels number is an honestly-labelled estimate from the verified
session/throttle model; native counting and the bubble remain behind a written
policy ADR; `npm run verify` green; no listener left running.
