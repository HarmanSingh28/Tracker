# BrainPal — Complete App Analysis

**Target:** `com.brainrot.android` — BrainPal 🧠
**Version:** `24.0.703` (versionCode `703`), targetSdk `36`
**Analysis environment:** emulator `Pixel_8` (`emulator-5554`, API 36, Google Play signed in), physical phone `96261661` (licensed install, used only for the first launch capture)
**Analysis date:** 2026-11-23
**Evidence base:** all files under `C:\AppReverseEngineering\brainpal\`

## Evidence labels used throughout this folder

| Label | Meaning |
|---|---|
| ✅ **RUNTIME VERIFIED** | Observed directly on the running app (screenshot / XML / logcat / adb) |
| 📄 **STATIC** | Extracted from manifest / resources / DEX strings |
| 🔍 **DECOMPILED** | JADX 0.7.1 method body / class source |
| ⚠️ **UNVERIFIED** | Inferred; not confirmed by runtime or decompiled code |
| ❌ **NOT PRESENT** | Searched for and not found |

---

## 1. Executive summary

BrainPal is a Jetpack Compose single-activity Android app that **counts short-form videos ("reels") watched in six social apps**, displays the count in a jar widget, floating bubble and home-screen widget, and **gates all actual blocking/locking behind a Pro subscription**. It is the closest sibling of Regain: the APK literally contains `ai.regainapp.payments.sharing.PaymentsFileProvider` and its base activity extends `ai.regainapp.payments.ui.CheckoutActivity` 🔍. It can therefore be treated as a rebranded/re-scoped descendant of the Regain codebase with a reel-counting centre instead of a focus-timer centre.

**Core verified loop:**

1. Accessibility service observes window/content/scroll events and package names ✅/🔍.
2. If the package is in the hard-coded tracked list, it calls a counter sink 🔍.
3. A floating brain bubble with the current count is drawn over other apps ✅.
4. Daily count, per-app breakdown, hourly histogram and weekly chart are shown in Today/Progress ✅.
5. Hitting the configured daily limit shows a soft nudge ("25 reels on day one. Your limit starts tomorrow.") but **does not hard-block unless a Pro lock is configured** ✅.
6. All lock types (Night / At my limit / All day / Strict lock), advanced progress history, Lock reels and Battle/friends are Pro-gated ✅.

**What I did NOT do (by instruction):** purchase or activate any subscription/trial, bypass PairIP or any auth gate, enter any credentials, grant any new powerful permission without approval, or delete app data. Accessibility and overlay (both explicitly approved by you) were enabled on the emulator only.

---

## 2. Identity, distribution and startup

| Item | Evidence |
|---|---|
| Package / label | `com.brainrot.android`, label `BrainPal` 📄 |
| Version | `24.0.703` / `703` ✅ (shown in Settings footer, `screenshots/40_profile_scrolled.png`) |
| Launcher | `com.brainrot.android.MainActivity` 📄 |
| UI toolkit | **Jetpack Compose** (not Flutter). Evidence: no `libflutter.so`/`libapp.so` in either APK; `libandroidx.graphics.path.so` in arm64 split; `META-INF/androidx.compose.*.version` entries; `AndroidComposeView` strings in DEX; view hierarchy root `n3.n1/n3.w/n3.x0` is `AndroidComposeView` ✅/📄. The only Flutter strings are a generic `Flutter` token and `flutter_assets/NOTICES.Z` inside an `ob_hammer/scene.html` WebView asset — not the app UI. |
| Native shell | Kotlin/Android; Hilt/Dagger, Room, WorkManager, Firebase, RevenueCat, Razorpay, Facebook/Google login 📄/🔍 |
| Install source used for analysis | Play Store install on phone `96261661`; side-loaded splits on emulator ✅ |
| Anti-tamper | **PairIP license check** (`com.pairip.licensecheck.LicenseActivity`). Side-loaded emulator copy initially died with Play Pass paywall "To continue using BrainPal: See Your Reel Count, get it on Google Play"; after signing into Google in the emulator, the app launched normally ✅ (`screenshots/01_launch.png`, `02_after_play_dialog.png`, `04_emulator_retry.png`) |
| Shared code with Regain | `ai.regainapp.payments.sharing.PaymentsFileProvider` in manifest 📄; `BlockReelsOverlayActivity extends ... ai.regainapp.payments.ui.CheckoutActivity` 🔍 |

---

## 3. Permissions — summary (full inventory in `Permission_Inventory.md`)

Declared 📄: `INTERNET`, `ACCESS_NETWORK_STATE`, `SYSTEM_ALERT_WINDOW`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`, `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_SPECIAL_USE`, `PACKAGE_USAGE_STATS`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `VIBRATE`, `WAKE_LOCK`, `DETECT_SCREEN_CAPTURE`, `NFC`, `ACTIVITY_RECOGNITION`, legacy `READ/WRITE_EXTERNAL_STORAGE`, `READ_BASIC_PHONE_STATE`, `BILLING`, `CHECK_LICENSE`, AdServices/AD_ID, FCM receive, install-referrer.

**Not declared 📄 (re-verified against full manifest tree):** `BIND_ACCESSIBILITY_SERVICE` is declared as a **service permission** (the service itself is exported and bound by the system), but no dangerous Accessibility permission is requested as a `uses-permission`. **No** `BIND_DEVICE_ADMIN`, **no** `BIND_NOTIFICATION_LISTENER_SERVICE`, **no** `BIND_VPN_SERVICE`, **no** `QUERY_ALL_PACKAGES`.

- Overlay: `SYSTEM_ALERT_WINDOW: allow` on emulator ✅.
- Accessibility: `com.brainrot.android/.services.ReelsAccessibilityService` enabled and bound (`dumpsys accessibility`: `Bound services:{Service[label=BrainPal 🧠 ... eventTypes=[TYPE_WINDOW_STATE_CHANGED, TYPE_WINDOW_CONTENT_CHANGED, TYPE_VIEW_SCROLLED, TYPE_WINDOWS_CHANGED], notificationTimeout=500]}`) ✅.
- Usage access: **not granted** on emulator (`appops get` shows no `get_usage_stats` entry) ✅ — yet Today/Progress stats worked, so they come from the accessibility counter, not from UsageStatsManager ⚠️.

### App's own permission rationale (exact copy, shown before grant) ✅

- "We need these permissions to help you end doomscrolling!"
- "Display over other apps: Lets BrainPal show your reel count on top of apps."
- "Background: Lets BrainPal stay active in the background so your reel count keeps updating."
- "Accessibility: Lets BrainPal detect and count the reels you watch."
- "You can remove this permission anytime."
- Service description in Android Settings: "🧠 Keep this ON to count your reels 🧠 BrainPal uses this only to notice when you swipe to the next reel on Instagram, YouTube and Snapchat, so it can count and block them, and to show memes in your language. It never reads your bank apps, passwords or messages. Nothing leaves your phone." ✅
- Android's own warning when enabling: "Allow BrainPal 🧠 to have full control of your device?" — "View and control screen", "View and perform actions" ✅.

The app also has a `PermissionStepsOverlayActivity` that opens Android Accessibility settings and **can enter Picture-in-Picture** (`setPictureInPictureParams(... setAutoEnterEnabled(true))`) to keep guidance visible while the user toggles the service 🔍.

---

## 4. Architecture and main components

### 4.1 Activities / services (manifest 📄 + decompiled 🔍)

| Component | Role |
|---|---|
| `MainActivity` | Single Compose host for the whole UI |
| `PermissionStepsOverlayActivity` | Translucent overlay that guides the user through a permission; supports PiP |
| `BlockReelsOverlayActivity` | Translucent full-screen block overlay; extends Regain's `CheckoutActivity`; registers `emitNfcReaderEvent` for `feature_block_reels/nfc` 🔍 |
| `RatingPromptOverlayActivity` | Play-store rating prompt overlay |
| `feature_reel_recall.presentation.ReelRecallOverlayActivity` | "Reel recall" overlay (memory-test nudge) |
| `feature_d1_lock.presentation.locks.D1LocksActivity`, `.overlay.D1LockOverlayActivity` | Day-1 lock feature (alarm + overlay) |
| `feature_sealed_guess.presentation.SealedGuessActivity` | Guess/challenge feature |
| `feature_weekly_story.presentation.share.WeeklyStoryShareTargetReceiver` | Weekly story sharing |
| `services.ReelsAccessibilityService` | Core reel detection/counting |
| `feature_fallback_counter.FallbackReelsCounterService` | Foreground fallback counter when Accessibility unavailable; FGS subtype: "Estimates reels from watch time when Accessibility is unavailable" 📄 |
| `floating_bubble.ReelsCounterFloatingService` | Draws the on-screen brain/count bubble |
| `core.receiver.DateChangedReceiver`, `feature_permission_health.PermissionHealthBootReceiver`, `feature_fallback_counter.TierBootReceiver` | Day rollover / health / boot |
| Workers | `PermissionHealthWorker`, `PermissionMonitorWorker`, `DailyWrapNotificationWorker`, `PaceNudgeWorker`, `ReelsSyncWorker`, `RestoreWorker`, `SubscriptionOffer*` (DEX strings 📄) |

### 4.2 Reel detection (decompiled evidence)

`ReelsAccessibilityService.onAccessibilityEvent(AccessibilityEvent)` 🔍:

- Early-returns unless the service is active, a feature flag (`S.getValue()`) is true, and the event has a package name.
- Records `f8676o0 = package`, `f8677p0 = System.currentTimeMillis()` (last-seen tracking).
- Maintains a TTL / foreground-session state (`f8668g0`, `f8669h0`, `f8671j0`, `f8673l0`) and distinguishes same-app / system-ui / other-app transitions.
- On `TYPE_WINDOW_CONTENT_CHANGED` (event type 32) calls `this.R.n(y.f27346a)`.
- **If the package is in `kc.a.f20257b`, calls `this.Q.n(package)`** — the counting sink.

Tracked package list (exact, decompiled `kc.a`) 🔍:

```
com.zhiliaoapp.musically   (TikTok)
com.ss.android.ugc.trill   (TikTok variant — DEX analytics key `tiktok_trill`; NOT Triller)
com.google.android.youtube (YouTube)
com.instagram.android      (Instagram)
com.snapchat.android       (Snapchat)
com.facebook.katana        (Facebook)
```

A separate set `kc.a.f20256a = {TikTok, TikTok variant}` likely drives a special path. Manifest `<queries>` is broader (adds Instagram Lite, Facebook Lite, Kwai, Like, Moj/Josh/ShareChat, WhatsApp, payment apps) 📄.

Config keys read through `xs.b.e()` in `kc.a` 🔍 (remote config / feature flags):
`BACK_OFFER_V2_COOLDOWN_MINUTES_V1` (default 1440 min), `BACK_PRESS_YEARLY_OFFER_BUFFER_MINUTES` (60), `BLOCK_REELS_MIN_COOLDOWN_MINS` (30), `BLOCK_REELS_MIN_WINDOW_MINS` (5), `CHECKOUT_OPTIMIZATION_TTL_IN_MILLIS`, `OFFER_WINDOW_MINUTES_V1` (180), `PLUS_SUBSCRIPTION_WELCOME_EXPIRY_MINUTES` (180), `RC_ENTITLEMENT_ID` (default `plus`), `RC_YEARLY_OFFER_PRODUCT_ID` (default `yearly_offer`), `TRIAL_ONLY_OFFERS_ENABLED_V1`, `CRASH_TELEMETRY_ENABLED_V1`, `MEME_LANG_DETECT_ENABLED_V1`.

`PermissionHealthWorker.doWork()` → `wi.f.a(trigger, continuation)` 🔍; `wi.f` cancels work when a `PERMISSION_HEALTH` remote flag is set, otherwise clears work tags `permission_health_periodic`, `permission_health_pre_lock`, `permission_health_boot` and schedules notification id `9061`. This explains the "BrainPal stopped counting / Fix in 1 tap" banner seen after the service is disabled or after a reboot ✅.

---

## 5. Runtime findings — screens and flows (all ✅)

Screenshots/XML: `screenshots/21_app_launch.png` … `64_counter_size.png`; UI text dumps referenced where useful.

### 5.1 Home / Today (`21`, `27`, `48`, `56`)

- Top bar: profile/avatar (left), streak chip with 🔥 (right; showed `1`).
- Big counter: `8 reels today` initially; after Shorts testing reached `25`.
- Jar visualization: 5×5 grid of circles; filled circles = reels watched, pink brain mascot sits in the jar; day label `8 Day ☀`.
- Under jar: `17 left` (daily remaining).
- Brown discount banner: `PRO  Claim 80% Off  02:xx:xx  >` — persistent live countdown.
- Large CTA: `Lock reels [Pro]`.
- Bottom nav: **Today / Blocks / Battle / Progress**.

### 5.2 Reel counting and floating bubble (`53`–`56`)

- Opening YouTube Shorts from the Shorts tab immediately incremented `8 → 9` and showed a **floating brain bubble with the count** at the top centre of the Shorts player ✅.
- Swiping 5 Shorts: `9 → 13` (4 increments, so counting is heuristic/throttled, not exactly 1 per swipe) ✅.
- 12 more swipes: `13 → 21`; 6 more: `21 → 25` ✅.
- At 25, a dark nudge card appeared over the Shorts feed:
  > **25 reels on day one.**
  > **Your limit starts tomorrow.**
  > [Got it]
  and a `1/3` carousel badge at the right ✅.
- Because no Pro lock is enabled, **the feed remained usable** — this is a soft nudge, not a hard block ✅.
- A translucent brain bubble also appears at the right edge of the Shorts screen (same floating service) ✅.

### 5.3 Blocks (`28`, `29`)

Header: `Blocks` — `Locks are Pro. Your 80% gift opens them. [Pro]` + a `Your day` timeline with `Now` marker and ticks `12 pm / 6 pm / 12 am / 6 am`.

Configured (all toggles **off/checked=false** for free user):

| Lock | Subtitle |
|---|---|
| Night | `Night lock ready · 11 pm to 7 am` |
| At my limit | `At 25 reels` |
| All day | `20 reels · every 2 hours` |
| + Add schedule | — |
| Strict lock | — |

Tapping `At my limit` opened the full paywall ✅.

### 5.4 Paywall (`29`–`32`)

- Headline: **"Block doom scrolling. Get back to what matters."**
- Ticket: `80% Discount`, `Ends in 02:22:37` (live countdown).
- Testimonial: "Aryan Muk… ★★★★★ — Amazing app. I used to watch 500 reels a day. Within just **two weeks, it dropped to 45 reels a day**. A really useful app for quitting doomscrolling."
- Before/After AI image: teen scrolling in bed vs. teen building a model at a desk, captions `Before` / `After`.
- Benefit card: **"One scroll turns into hours. — we stop it"**, bullets `Block doom scrolling with smart limits`, `Build calmness, patience, and self-control`, `Reels Blocked from` icons for TikTok / YouTube / Instagram / Snapchat / Facebook (all with lock badges).
- Plans: **Yearly ₹17/month** (₹999 → ₹199/year, `80% OFF` badge, selected) vs **Monthly ₹99/month**.
- Payment sheet "Pay by / UPI / Choose payment method": `Pay via QR code [New]`, `Pay using link` ✅.
- Footer: `Billed Annually · Cancel Anytime`; top-right `Need Help?`.
- **No purchase attempted.**

### 5.5 Battle (`33`–`36`)

- Header `SCROLL BATTLE` with `[Friends]` button and date switcher `< Today >`.
- Leaderboard: `🥇 You — 8`, then placeholder rows `2 Invite your Roommate 🛏️ [Invite]`, `3 Invite your Bestie 🤝`, `4 Invite your Sibling 👊`, `5 Invite the Night Owl 🦉`.
- `[Friends]` opens a sheet: **"Login or Create an account to invite a friend"**, `[Continue With Google]`, "By continuing, you have read and agree to our Privacy Policy" ✅. **Not signed in** (no credentials entered).
- Date arrows did not change the board on this fresh profile ⚠️.

### 5.6 Progress (`37`, `38`)

- **Daily**: `< Today >`, hourly bar chart with axis `12am 6am 12pm 6pm 12am`, stats `8 Total Reels`, `1m Time spent`, `PRO — Open your 80% gift`, `Top apps → YouTube 8 / 1m` ✅.
- **Weekly**: `Streak 0 days` with M–S circles, week `Nov 23 - 29`. Under a blur: **"Unlock your full progress — Look back at any day or week to see exactly when the scrolling happens. [Unlock with Pro]"** ✅.

### 5.7 Profile / Settings (`39`, `40`, `59`–`64`)

- `Login/Create An Account` + `[Login]`; persistent PRO banner.
- Rows: `Widgets — See brain state in homepage`, `Daily limit`, `Friends`, `Send Feedback`, `Language`, `Rate us on playstore`, `Legal`, `Counter size`, footer `Version 24.0.703` ✅.
- **Daily limit** (`60`): wheel picker `10 / 20 / 30 / 40 / 50 reels a day`, copy `Changes start tomorrow.`, `[Save]` / `[Not now]`. Not saved.
- **Widgets** (`61`): `Add widget — See your reel count instantly from your home screen.` with a teal preview card showing `12 reels today` and a brain mascot, `[Add Widget]`.
- **Language** (`62`): English, العربية/Arabic, Français/French, Deutsch/German, Bahasa Indonesia, Italiano/Italian, 한국어/Korean, Polski/Polish, … (list continues) ✅.
- **Legal** (`63`): `Terms of Use`, `Privacy Policy`, `Refund Policy`.
- **Counter size** (`64`): `Small` / `Large` sheet.
- ❌ No Premium Themes and ❌ no Science-Backed Music screens/strings in this app (those are Regain features, explicitly out of scope per your earlier decision).

### 5.8 "Lock reels" sheet (`50`)

`Lock reels` → `Reels open again at 4:38 pm` → single button **`Lock with Pro · 80% off`** + `[Not now]`. Confirms free users cannot activate even a temporary lock ✅.

### 5.9 Notifications (adb `dumpsys notification`, `logs/notification_dump.txt`) ✅

Channels created by the app:

| Channel id | Name | Importance |
|---|---|---|
| `reels_counter_bubble` | Reels Counter | 2 |
| `foreground_service` | Foreground Service | 2 |
| `firebase_message` | Firebase Messages | 4 |
| `analytics_events` | Analytics Events | 2 |
| `general` | General | 3 |
| `permission_health` | Setup alerts | 4 |
| `permission_alert` | Permission Alerts | 4 |
| `offer_countdown` | Limited Time Offers | 4 |
| `battle_result` | Leaderboard | 4 |
| `daily_wrap` | Reels Wrapped | 2 |

Also a system channel `AlertWindowNotification - com.brainrot.android` ("BrainPal displaying over other apps") ✅. No active BrainPal notification was posted at capture time.

---

## 6. Monetization and psychology (runtime confirmation of the static report)

- Permanent 80%-off countdown banner on Home, Profile and Progress; full paywall on any lock attempt.
- Anchoring: ₹999 struck through → ₹199/year; monthly ₹99 as decoy; "80% OFF" badge.
- Urgency: live `Ends in HH:MM:SS` countdown on banner and paywall; `Limited Time Offers` notification channel.
- Social proof: 5-star testimonial with concrete before/after numbers, "4.4★ · 65k+ reviews", "1.5M+ downloads" 📄.
- Transformation framing: "Before/After" image, "Own your time", "Scroll on your terms, not the algorithm's" 📄.
- Guilt/shame/brain-rot copy is extensive in resources (see `Copy_And_Psychology_Static.md` §2): roast ladder IDs 33–163, "brain dead" achievements, streak/loss-aversion and "promises break" onboarding.
- Gamification: jar fill, 🔥 streak, Battle leaderboard, friend invites, weekly story, "Reel recall".
- Friction to free usage: every lock, advanced progress history and social feature is Pro-gated; free user keeps only counting +Today/day limit + basic stats.

---

## 7. Behaviour of "available vs unavailable"

| Capability | Status |
|---|---|
| Install / launch on licensed device | ✅ available |
| Install / launch on emulator after Google sign-in | ✅ available (PairIP passes) |
| Side-load without Google account | ❌ blocked by PairIP license check |
| Reel counting on YouTube Shorts | ✅ available and verified |
| Floating count bubble over other apps | ✅ available and verified |
| Daily count / jar / remaining | ✅ available |
| Daily-limit configuration (next-day effect) | ✅ available (not saved during test) |
| Soft nudge at limit | ✅ available |
| Hard blocking / locks / schedules / strict lock | 🔒 Pro only — not activated |
| Lock reels temporary button | 🔒 Pro only |
| Weekly progress history | 🔒 Pro only |
| Battle/Friends invites | 🔒 requires login (Google) — not signed in |
| Widgets | ✅ setup screen available; widget not added |
| Language / counter size / legal / feedback | ✅ available |
| Premium themes / science-backed music | ❌ not present in this app |
| PairIP bypass / subscription bypass | ❌ intentionally not attempted |

---

## 8. Stability observations

- Emulator needed a cold boot with `-gpu host -no-snapshot-load` and animation scales set to 0 to be interactive (`logs/emulator_restart*`). A later hang required a second restart (`logs/emulator_run2*`).
- After each emulator restart the Accessibility service often needed an off/on toggle in Android Settings before the app considered it healthy; otherwise a red "BrainPal stopped counting — Turn BrainPal off and on in Accessibility / Fix in 1 tap" banner appeared ✅ (`screenshots/22_app_gate.png`, `23_fix_accessibility_tap.png`, `27_home_after_fix.png`).
- The **Compose** UI has continuous animations that often prevent `uiautomator` from reaching idle state; the helper `capture.ps1` retries and falls back to screenshots. Screenshots are the primary evidence for Compose screens. Of 44+ captures, roughly half produced XML and half needed the screenshot-only path.
- No app crash was attributable to a specific feature during the tested flows; two ANRs occurred during the pre-fix emulator instability window and were saved (`screenshots/10b_brainpal_anr.*`, `19_after_system_anr.xml`).

---

## 9. Open questions / unverified

1. Exact counting heuristic (TTL thresholds, debounce, scroll-event classification) — decompiled `onAccessibilityEvent` shows structure but the sink `vi.f.n(String)` was not fully traced ⚠️.
2. Whether the fallback counter actually starts when Accessibility is unavailable — declared and named, not triggered in test ⚠️.
3. Per-app selectors for Instagram/Snapchat/TikTok/Facebook — only YouTube was tested live ⚠️.
4. D1 lock, Reel recall, Sealed guess, Pace nudge, Weekly story — present as components/copy but not triggered ⚠️.
5. Actual purchase flow and post-purchase Pro behaviour — intentionally not exercised ⚠️.
6. Whether accessibility data truly never leaves the device — app claims it; no network capture was performed ⚠️.
7. Onboarding flow itself — profile already onboarded on both installs; copy is captured statically but the live sequence was not reset (would delete app data) ⚠️.

---

## 10. Where to look next in this folder

- `reports/Implementation_Spec.md` — build-ready specification for a BrainPal-like app.
- `reports/Screen_Inventory.md` — every observed/static screen with evidence IDs.
- `reports/Permission_Inventory.md` — permission-by-permission analysis.
- `reports/Runtime_Test_Log.md` — chronological test log with exact taps/results.
- `reports/Decompilation_Findings.md` — JADX setup and decompiled evidence.
- `reports/Technical_Architecture.md`, `reports/Copy_And_Psychology_Static.md` — deeper static analyses.
- `screenshots/`, `logs/`, `apk/`, `extracted/`, `scratch/` — raw evidence.
