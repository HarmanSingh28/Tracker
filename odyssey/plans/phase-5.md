> **Extracted from main_plan.md -- this file holds the FULL spec and the authoritative
> status lines for PHASE 5 - Wallpaper and widgets.**
>
> - Edit a feature line HERE (or via: node scripts/plan.js done <ID>), then run
>   node scripts/plan.js reindex -- the index in main_plan.md is generated from this file.
> - The one-line brief in main_plan.md is NOT sufficient -- read the cited spec
>   paragraphs in this file before coding.

## 7. PHASE 5 — Wallpaper and widgets

Odyssey's **core differentiator** — the product is defined by it
(`MASTER_TODO_REVISED.md §1 L13, L19`). The engine already ships; this phase deepens it.

### 7.1 Wallpaper catalogue — `§5 G L326–352`

- [x] **G1** — Schedule wallpaper with current hour + done/upcoming blocks. `DECLINED` — live engine + static updater + isolated lock/home photos · also: `G12` · status 2026-11-18: DECLINED -- Wallpaper removed entirely 2026-11-18 (owner decision). Replaced by widgets (XL12, Phase 5). One-time restore of user's own lock/home image shipped in this update.
- [x] **G2** — Current/next priority, incomplete before complete, fraction visible. `DECLINED` — `currentBlock`/`nextBlock` computed · also: `M10`, `S22` · status 2026-11-18: DECLINED -- Wallpapers removed 2026-11-18; cadence/reminders kept decoupled from wallpaper. Schedule data still synced for future widgets.
- [ ] **G3** — Habit-state cue: Prep → Active → Done appearance. `NOT BUILT` · also: `FD15`
- [ ] **G4** — Identity line during the habit's window. `NOT BUILT` · also: `S6`, `FD16`
- [ ] **G5** — Schedule palette / energy gradient (sunrise→midday→sunset). `NOT BUILT` · also: `§12 L633`
- [ ] **G6** — Decay/recharge desaturation, **default off until validated**. `NOT BUILT` · also: `FD17`
- [ ] **G7** — Ghost schedule overlay (planner-first; wallpaper may be too dense). `DECLINED` · also: `FD19` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18.
- [ ] **G8** — Themes/countdown styles with preview before applying. `NOT BUILT`
- [ ] **G9** — Life Week theme (weeks lived/remaining, approximate + dismissible). `NOT BUILT` · also: `FD13`
- [ ] **G10** - Chapter covers (chapter number, top habit, best days-done run). `NOT BUILT` · `best streak` reworded 2026-10-26 per owner note · also: `F4`, `FD3`
- [ ] **G11** — Shareable replay/template export. `NOT BUILT` · also: `E12`, `HD28`
- [ ] **G12** — Duration-weighted spectrum + live countdown. `DECLINED` — spectrum drawn but **not duration-weighted**; contradiction **C2** · also: `G1` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18; no longer applicable.
- [ ] **G13** — Wallpaper-exclusive cues, user-controlled and readable. `DECLINED` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18.

### 7.2 Wallpaper correctness — do these **first** in this phase

These are defects, not features, and there are **two different kinds** here, so read the
intro before assuming one fix covers them:

- **`BUG-1` and `BUG-2` are colour/spectrum drift.** Fix them before adding any new wallpaper
  capability, because every new visual below draws category colours and would inherit the
  drift.
- **`BUG-7` is not drift at all** — it is the master switch refusing to stay off across a
  restart, and a battery bug besides. It is listed **first** because it is the only one of the
  three that is a **confirmed defect in shipped code**, while `BUG-1`'s "4×" claim may itself
  be stale (see its line) and `BUG-6` is still an unconfirmed hypothesis.

- [ ] **BUG-7** — Turning the wallpaper master switch off did not survive an app restart; the switch showed ON again while the wallpaper itself was untouched. `DECLINED` 2026-10-29 — **status corrected from `SHIPPED` by the BUG-20 session (rule 8 + Definition of Done), because the line contradicted itself:** it claimed `SHIPPED` while stating "behavioral verification still pending — needs device test", and the DoD requires acceptance criteria to be **manually verified**. It also contradicted `BUG-19`, which at that point sat `PARTIAL` for the same kind of reason (native fix compiled and packaged, device confirmation outstanding); `BUG-19` was later closed `SHIPPED` by owner decision 2026-11-17 without that device test, disclosed there. This line keeps its own four device checks as the remaining work. **The code fix is real and IS in the shipped 1.3.7 APK** — verified 2026-10-29: `2f9cf5f` (the fix) is an ancestor of release commit `e3d08f9`, the APK on disk was built from that tree (versionCode 12 / 1.3.7, built 11:42 against an 11:50 release commit), and `git diff e3d08f9 HEAD -- android/` is empty. Root cause: the unconditional `putBoolean("wallpaper_enabled", true)` is removed from both `syncSchedule()` and `syncScheduleWithResult()`; the flag is now written only where the user actually asks for a wallpaper (`setWallpaperMasterEnabled(true)`, the live-wallpaper picker, `enableHourlyAutoUpdate()`). **Update 2026-10-29 (same day, owner report: "the wallpaper turns on without me turning it on in the profile page, and it happened many times"):** the restart path itself was still wide open — the hourly/boot worker (`BOOT_COMPLETED` in the manifest) applied the schedule wallpaper with **no master-switch check at all**, so every phone restart re-stamped lock + home; opening the live-wallpaper picker flipped the switch ON before anything was applied; the sync paths gated the static refresh on the **stale** `isScheduled()` preference rather than the master switch; and the XX:57 cadence alarm was re-armed on every app open regardless of the switch (hourly doze-busting wakeups even with the wallpaper off — the battery half of the owner report). **Five gates shipped and compiled (`BUILD SUCCESSFUL`, JDK 17 + Gradle 8.4, APK v1.3.8 / versionCode 13 in `public/downloads/odyssey-latest.apk`):** (1) the hourly/boot receiver refuses a trigger while the flag is off, checked again inside the apply so direct callers cannot bypass it; (2) `launchLiveWallpaperPicker()` no longer writes the flag — `OdysseyLiveWallpaperService.onVisibilityChanged` flips it **when the engine actually becomes the applied wallpaper** (the service only runs once applied), the honest ON moment, and it only ever writes false → true; (3) both sync paths gate the static refresh on `wallpaper_enabled` itself; (4) `scheduleNextCadenceNotification` refuses to arm while the flag is off and its receiver drops an already-armed trigger; (5) master-off also cancels the cadence alarm. A 9-assertion static guard (`verify-bug7-master-off.js`, run at 9 FAIL → 9 PASS against these files) pins the gates because Kotlin has no test harness in this repo. **Verifier-pass edge closed same feature:** clearLockscreenWallpaper() returned an unconditional 	rue — "did not crash", not "restored" — so a switch-off with no alternate wallpaper and no backup reported clean success while the live wallpaper remained the applied system wallpaper and the engine's honest ON-flip would then re-arm the switch on the next unlock; it now returns lockApplied || homeApplied || backupRestored so the off reports failure honestly and the flip agrees with reality. The guard is 10 assertions (erify-bug7-master-off.js, 10 FAIL → 10 PASS). **Remaining: one device test session —** (a) switch off → close → reopen → switch stays OFF; (b) switch off → **restart the phone** → wallpaper and switch both stay off (previously this is where the wallpaper re-appeared); (c) with the switch off the XX:57 heads-up stops; (d) apply the live wallpaper → the switch turns ON by itself, and switching it OFF after that restores the user's own wallpapers and silences the alarm. src: `android/app/src/main/java/com/odyssey/tracker/OdysseyWallpaperBridge.kt`, `OdysseyHourlyWallpaperWorker.kt`, `OdysseyCadenceNotificationWorker.kt`, `OdysseyLiveWallpaperService.kt` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18; master wallpaper switch no longer exists.

- [ ] **BUG-1** — Category colour defined **4× independently**, and the four disagree. `DECLINED` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18; category color discrepancy on wallpaper is moot.
  The wallpaper imports `habit-colors.ts` **zero** times, so the same category shows a
  different colour in-app vs on the lockscreen. `PARTIAL` — **the in-app half shipped
  2026-10-28 with `B5`:** the planner and day-schedule palettes are merged into
  `planner-category-style.ts` (the day-schedule's private copy deleted, drift reconciled)
  and pinned by `planner-category-style.test.ts` — BUG-1's DoD below is now satisfied for
  planner + day-schedule; the **wallpaper leg is the remaining half** and stays with the
  Phase 5 wallpaper work. · also: `P0-T3`, `B5`
  - `wallpaper-generator.ts:506` `getCatDetails()` — hex, own taxonomy (Rest/Vitality/Sync/Renewal/Focus) — **the one remaining independent copy**
  - ~~`planner/page.tsx:552` `getCatStyle()` — Tailwind classes, private local copy~~ — extracted to `planner-category-style.ts` before this fix; now the shared source
  - ~~`day-schedule/page.tsx:99` `getCatStyle()` — Tailwind classes, exported near-duplicate of the planner's~~ — deleted 2026-10-28; delegates to the shared module (fs-guarded)
  - `habit-colors.ts` — canonical hex map for HABIT colours (~50 alias strings) — a different vocabulary from schedule categories; not merged, by design
  - **Confirmed drift (in-app half now fixed):** `admin` blocks painted Work/violet on the planner but Sync/sky on the day-schedule; the work label split "Deep Focus" vs "Deep Work". The wallpaper drifts below remain open.
  - **Note:** the canvas needs hex, the UI needs Tailwind classes — so the fix is one colour
    map plus one *derived* class map, not one file serving both blindly.
  - **DoD:** a test asserts planner, day-schedule and wallpaper resolve the same category
    to the same colour, so this cannot silently regress. *(planner + day-schedule legs done
    2026-10-28; the wallpaper leg completes the DoD.)*
- [ ] **BUG-2** — 24-hour spectrum contradiction: generator draws it (`wallpaper-generator.ts:386`), `PARTIAL`
  preview says removed (`wallpaper-preview.tsx:253`). `PARTIAL` · see **C2** · tracked as **`G12`**

### 7.3 Wallpaper state items (relocated from the gamification phase)

src: `MASTER_TODO_REVISED.md §19 Tier 4 L1061–1065` — these sat under "Behavioral
Systems" but are wallpaper features.

- [ ] **FD15** — Wallpaper dynamic state transitions (Pre-Warning → Active Glow → Completed Dim). `DECLINED` · also: `G3` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18.
- [ ] **FD16** — Live identity statement on lock screen. `DECLINED` · also: `G4` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18.
- [ ] **FD17** — Wallpaper neglect decay mode (3-day desaturation). `DECLINED` · also: `G6` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18.
- [ ] **FD18** — Circadian sky gradient background. `DECLINED` · also: `G5` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18.
- [ ] **FD19** — Ghost schedule overlay. `DECLINED` · also: `G7` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18.

### 7.4 Widgets & ambient surfaces

`XL16` (Reels/Shorts tally on the widget) moved back here from Phase 8 §10.2
by owner decision 2026-12-13, beside `XL12`. Status unchanged.

- [ ] **XL12** — Android Glance home-screen widgets (2×2 and 4×1). `NOT BUILT` · src: `§12 L606` · status 2026-12-10: NOT BUILT -- Expanded 2026-12-10 (owner, Regain parity): include Regain-style faces - today focus progress, goal/streak, unlock reminder - alongside the 2x2 and 4x1 widgets
- [ ] **XL16** — Reels/Shorts tally on the home-screen widget — today's count from `BP-1`, drawn by `XL12`. `NOT BUILT` — neither dependency exists, and the data half is itself `GATED`: **`BP-1`** (now Phase 8 §10.2) owns the count and cannot start until the Play Accessibility-policy decision + ADR, and **`XL12`** owns the widget surface. Deciding constraints, fixed now so neither half has to be re-derived: **(1) the widget cannot read IndexedDB.** A Glance widget is native and the web layer is a WebView of the deployed site, so the tally must live in native storage written by `BP-1`'s counter service and read by the widget; the web screens mirror it **read-only** through `android-bridge.ts`, never a second writable copy. **(2) No wake loop.** The widget refreshes on Glance's own bounded `updatePeriodMillis` (Android floors it at 30 minutes) and when the counter service ticks — never a 1 Hz timer — and "today" resets by **derived local-midnight** arithmetic, not a scheduled alarm. BrainPal's own widgets use `updatePeriodMillis=0` and Glance-driven updates, which is the same shape. **(3) Default off and stoppable** (battery gate): it shows nothing until `BP-1`'s opt-in is on, and turning that off freezes the last known total behind a "counting off" label rather than leaving a live-looking stale number. **(4) The number must not lie.** If `BP-1` ships the `UsageStatsManager` fallback, the widget says **minutes**, not "reels" — a count label over foreground time is the false-value class this repo audits for (`BUG-5`, `M13`). Local and content-free: no app names, captions, screenshots or interests, nothing uploaded. **Deliberately not in scope (rule 23):** per-app breakdown, a weekly trend chart, a block/pause action on the widget, and the `XL13` shade HUD — the tally ships on the `XL12` widget only · src: `MASTER_TODO_REVISED.md §15.12 L877`, `AppReverseEngineering/brainpal/reports/Reverification_Addendum.md §7` · also: `BP-1`, `XL12`, `XL13`, `INT-1` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18; widget surface (XL12) is the new home-screen path; this item no longer applies in current form. **Moved from Phase 5 §7.4 to Phase 8 by owner decision 2026-11-23; status stays DECLINED.** · status 2026-11-24: NOT BUILT -- owner 2026-11-24: status changed from DECLINED to NOT BUILT; still depends on BP-1 count plus the XL12 widget surface, neither shipped
- [ ] **XL13** — Persistent notification-shade progress HUD. `NOT BUILT` · src: `§12 L607`
- [ ] **XL15** — Daily schedule replay video generator. `NOT BUILT` · → shared with Phase 2 · also: `E12`, `G11`
- [ ] **HD28** — Shareable timetable image exporter. `NOT BUILT` · → **Phase 5 widgets** by owner decision 2026-11-19 (image export lives beside the widget/ambient surfaces, not in Phase 2) · also: `C9` (share half declined, not re-opened), `G11` (replay export, still Phase 5)

⚠️ **Battery gate.** Wallpaper, widgets and shade HUD all run while the app is
closed. Step 5 of the workflow applies in full: each needs a documented wake
source, a **default-off** flag, a route guard as well as hidden UI, and a defined
"what happens when the user turns it off". The existing wallpaper master switch
(`P8-E1`) is the reference pattern.

### 7.5 Wallpaper items relocated from Phases 1–2

Both were tagged `→ Phase 5` but sat in earlier phases. Neither is a background
service, so the battery gate above does not apply.

- [ ] **M10** — Wallpaper completion gauge: render the completion percentage and fraction directly on the wallpaper. `DECLINED` · status 2026-11-18: DECLINED -- Wallpaper removed 2026-11-18; gauge was to render on wallpaper.
  `G2` ships the fraction in the data layer, but nothing renders the gauge · src: `MASTER_TODO_REVISED.md §19 L982` · also: `G2`
- [ ] **E12** — Schedule replay + cue latency. `NOT BUILT` — **same feature as `G11`
  and `XL15`**, do not build three times · src: `MASTER_TODO_REVISED.md §19 L1095` · also: `XL15`, `G11`

**Phase 5 exit gate:** spectrum contradiction resolved (**C2**); widgets default-off with route guards; decay/decoration features behind explicit opt-in.

---
