# BrainPal — Runtime Test Log (emulator `emulator-5554`)

All commands executed from `C:\AppReverseEngineering\brainpal\`. Helpers: `capture.ps1` (screenshot + retrying uiautomator dump), `parse_ui.ps1` (node text extractor).

## Phase 0 — environment preparation

1. `adb devices -l` → `emulator-5554` (Pixel_8, API 36), plus physical phone `96261661` (later disconnected).
2. Per your instruction, removed Regain from emulator: `adb -s emulator-5554 uninstall ai.regainapp` → `Success`; verified absent.
3. Emulator was lagging/unusable → `adb -s emulator-5554 emu kill`, then restarted:
   `emulator -avd Pixel_8 -no-snapshot-load -gpu host -no-boot-anim`
   Reapplied `settings put global window_animation_scale 0`, `transition_animation_scale 0`, `animator_duration_scale 0`.
4. Second restart after a hang: same flags; logs `emulator_run2.log`. Screen woken with `KEYCODE_WAKEUP` + `KEYCODE 82`.
5. Google account `harman2314263103@gmail.com` present on emulator → PairIP license check now passes and BrainPal launches. No license/auth bypass performed.

## Phase 1 — launch and permissions

| Step | Command / action | Result |
|---|---|---|
| 1 | `am start -n com.brainrot.android/.MainActivity` | `Displayed ...MainActivity`; process alive ✅ |
| 2 | capture `21_app_launch`, `22_app_gate` | Home rendered with red health banner: "BrainPal stopped counting / Fix in 1 tap" ✅ |
| 3 | tap (910,200) "Fix in 1 tap" → `23_fix_accessibility_tap` | Android Accessibility settings opened with in-app "1 Open BrainPal / 2 Turn on Use BrainPal / Got It" sheet ✅ |
| 4 | tap Got It → tap BrainPal row → `24_accessibility_service_detail` | "Use BrainPal" switch **checked**, privacy rationale visible ✅ |
| 5 | toggle switch off → confirm "Turn off" → toggle on → `26_accessibility_toggle_on_confirm` | System full-control dialog ✅ |
| 6 | tap Allow → back ×2 → relaunch | Banner gone, home active (`27_home_after_fix.png`) ✅ |

## Phase 2 — tab walkthrough

| Step | Action | Result |
|---|---|---|
| 7 | tap Blocks (408,2260) | `28_blocks_tab` — 5 lock types, all off, Pro header ✅ |
| 8 | tap "At my limit" toggle (927,936) | `29_blocks_pro_gate` — full paywall ✅ |
| 9 | swipe ×2 on paywall; tap Pay Via (200,2100) | `30`, `31`, `32` — benefits, Before/After, UPI QR/link sheet ✅ |
| 10 | close paywall, tap Battle (649,2260) | `33_battle_tab` — You=8, invite placeholders ✅ |
| 11 | tap Friends (876,220) | `34_battle_friends` — Google login gate; **not signed in** ✅ |
| 12 | tap date arrows | no visible change on fresh profile ✅ |
| 13 | tap Progress (907,2260) | `37_progress_tab` — Daily stats, Top apps YouTube ✅ |
| 14 | tap Weekly (650,353) | `38_progress_weekly` — Pro-blurred weekly chart ✅ |
| 15 | tap avatar (84,204) | `39_profile` — settings list, version 24.0.703 ✅ |
| 16 | swipe up, capture `40_profile_scrolled` | Legal, Counter size, version footer ✅ |
| 17 | tap Daily limit (540,1104 on unscrolled list / 540,1500 on profile) | `60_daily_limit_screen` — 10–50 wheel, "Changes start tomorrow"; **Not now** pressed, nothing saved ✅ |
| 18 | tap Widgets | `61_widgets_screen` — Add widget sheet with preview ✅ |
| 19 | tap Language | `62_language_screen` — 8+ languages ✅ |
| 20 | tap Legal | `63_legal_screen` — Terms/Privacy/Refund ✅ |
| 21 | tap Counter size | `64_counter_size` — Small/Large ✅ |
| 22 | tap "Lock reels" | `50_lock_reels_tap` — "Reels open again at 4:38 pm", Pro-only button ✅ |

## Phase 3 — reel counting test (most important)

| Step | Action | Observed count |
|---|---|---|
| 23 | `monkey -p com.google.android.youtube ...` → YouTube home; tap Shorts tab (324,2274) | `53_youtube_shorts.png` — bubble shows **9** (was 8) ✅ |
| 24 | 5 × `input swipe 540 1700 540 500 250` | `54_after_5_swipes.png` — bubble **13** ✅ |
| 25 | 12 × swipe | `55_after_12_more_swipes.png` — bubble **21** ✅ |
| 26 | 6 × swipe | `56_at_limit.png` — bubble **25**, nudge card "25 reels on day one. Your limit starts tomorrow." + `1/3` badge ✅ |
| 27 | tap Got it (540,610) | `57_limit_step2.png` — card dismissed, badge remains, feed still usable ✅ |

**Conclusion:** counting works and is heuristic/throttled (23 swipes → 16 increments), and the daily limit produces a **soft nudge**, not a hard block, when no Pro lock is configured.

## Phase 4 — static/decompiled cross-checks

- `dumpsys accessibility` → service bound with four event types ✅.
- `appops get com.brainrot.android` → `SYSTEM_ALERT_WINDOW: allow`, `BIND_ACCESSIBILITY_SERVICE: allow`, `get_usage_stats` absent ✅.
- `dumpsys notification --noredact` → 10 app channels (`logs/notification_dump.txt`) ✅.
- JADX scoped server on port 8091; decompiled `kc.a` (tracked packages + config keys), `wi.f` (permission health), `PermissionHealthWorker`, `ReelsAccessibilityService.onAccessibilityEvent`, `PermissionStepsOverlayActivity.onCreate`, `BlockReelsOverlayActivity.onCreate`. Saved verbatim in `reports/Decompilation_Findings.md`.

## Phase 5 — constraints honoured

- No purchase / trial / checkout entered; no payment method selected.
- No Google/Facebook sign-in; Battle/Friends login sheet left untouched.
- No license bypass or patching; emulator license fixed only by signing into Google (normal Play flow).
- No personal data entered; no app data cleared/reset; no data deleted.
- Overlay and Accessibility enabled only after your explicit approval; no other powerful permission granted.
