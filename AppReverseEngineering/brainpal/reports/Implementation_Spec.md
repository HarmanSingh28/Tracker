# BrainPal-like App — Implementation Specification

Derived from the reverse-engineering of `com.brainrot.android` v`24.0.703`. Everything below is either **verified** (✅ runtime, 🔍 decompiled, 📄 static) or explicitly marked **design choice** / ⚠️ assumption. This is a build specification for a *new* app with the same behaviour; it is not a copy of BrainPal source.

---

## 1. Scope and non-goals

### 1.1 In scope
- Count short-form videos ("reels") watched in six tracked apps via an Accessibility service ✅.
- Persistent floating count bubble over other apps ✅.
- Daily jar counter, remaining count, streak chip, hourly histogram, per-app breakdown ✅.
- Daily-limit configuration (effective next day) and soft nudge at the limit ✅.
- Lock configuration (Night / At my limit / All day / Custom schedule / Strict lock) — **Pro-only**, same gate as the original ✅.
- Pro paywall with 80%-off countdown, yearly/monthly plans, UPI QR/link payment sheet ✅.
- Battle leaderboard + friend invites behind Google login ✅.
- Widgets setup, language selection, counter size, legal pages, feedback, rate-us ✅.
- Permission-health engine (periodic / boot / pre-lock triggers) and "Fix in 1 tap" guidance overlay with PiP ✅/🔍.
- 10 notification channels, daily wrap, permission alerts, limited-offer countdowns ✅.

### 1.2 Out of scope / explicitly excluded
- ❌ **Premium Themes** and ❌ **Science-Backed Music** — absent from BrainPal and excluded per your earlier decision.
- ❌ PairIP/license-check reproduction. Use normal Play licensing/billing; do not build or bypass anti-tamper.
- ❌ Actual payment processing reproduction: integrate RevenueCat + Razorpay/Play Billing as normal SDKs; do not clone checkout internals.
- ❌ No SMS, contacts, call-log, camera, mic, location, device-admin, notification-listener or VPN capabilities.
- ❌ No credential collection in our test flows (Google sign-in left untouched).
- ⚠️ Reel-recall, sealed-guess, pace-nudge, weekly-story and D1-lock features are present as components/copy but were not exercised live; implement them only after the core is stable.

---

## 2. Terminology

| Term | Meaning |
|---|---|
| Reel | One short-form video item in a tracked app (YouTube Shorts, Instagram Reels, TikTok + TikTok variant `com.ss.android.ugc.trill`, Snapchat Spotlight, Facebook) |
| Count | Number of reels watched today, derived from accessibility events |
| Jar | 5×5 circle grid visualising count vs daily limit |
| Bubble | Floating overlay showing brain mascot + current count over other apps |
| Lock | Pro-only mechanism that blocks reels (Night / At my limit / All day / Strict / custom schedule) |
| Soft nudge | Non-blocking message at the daily limit |
| Permission health | Periodic/boot/pre-lock check that the accessibility service is still connected |
| Free | No entitlement; counting + Today + basic settings only |
| Pro | Entitlement (`RC_ENTITLEMENT_ID`, default `plus`) unlocking locks + history + social |

---

## 3. System architecture

### 3.1 Layers

```
UI (Jetpack Compose single Activity in original — NOT Flutter; verified in Reverification_Addendum.md §1-2)
 ├── Today / Blocks / Battle / Progress / Profile
 ├── Paywall + payment sheet
 └── Permission steps overlay (translucent, PiP-capable)
Domain
 ├── Reel counting / session state machine
 ├── Daily limit + nudge engine
 ├── Lock decision engine (Pro)
 ├── Streak / gamification
 ├── Entitlement (RevenueCat)
 └── Permission health
Data
 ├── Room DB (reels_events + daily_reels_app_split + hourly_reels_split + user_blocking_config + more; exact names in Reverification_Addendum.md §5)
 ├── Couchbase Lite + URLEndpoint sync (used by original)
 ├── DataStore prefs (limit, language, counter size, dismiss flags, offer state)
 └── Firebase Remote Config (full defaults map in logs/rc_defaults.xml)
Platform
 ├── ReelsAccessibilityService (4 event types)
 ├── ReelsCounterFloatingService (overlay bubble)
 ├── FallbackReelsCounterService (watch-time estimate)
 ├── Boot receivers, WorkManager workers, notification channels
 └── Widgets (Glance), NFC reader events, Share target
```

### 3.2 Module dependencies
- UI → Domain → Data. Platform services emit events into Domain via a shared repository/EventBus.
- Entitlement checked at each Pro gate, never only hidden in UI.
- Remote config must have safe local defaults (see §9.3) so the app works offline.

### 3.3 Navigation graph
See `Screen_Inventory.md` §C. Single `MainActivity` hosts all tabs; overlays are separate activities.

---

## 4. Data model

### 4.1 SQL schema — use the REAL names recovered from the APK

Exact table names from DEX strings (`logs/room_create_tables.txt`), 🔍 verified. Some trailing columns are truncated in the dump (marked with …); reconstruct those from the DAO `@Query` strings if needed.

```sql
-- Core counting (primary source of truth: events -> aggregates)
CREATE TABLE reels_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  androidDeviceId TEXT NOT NULL, brUserId TEXT, eventTimestamp INTEGER NOT NULL,
  appId TEXT NOT NULL, hourlyCounted ..., viewDurationMillis ..., ...);
CREATE TABLE daily_reels_app_split (
  androidDeviceId TEXT NOT NULL, statsDate TEXT NOT NULL, appId TEXT NOT NULL,
  displayName TEXT NOT NULL, reelCount INTEGER NOT NULL, viewD…, ...);
CREATE TABLE hourly_reels_split (
  statsDate TEXT NOT NULL, hour INTEGER NOT NULL, appId TEXT NOT NULL,
  reelCount INTEGER NOT NULL, viewDurationMs INTEGER NOT NULL, updatedAt …, ...);
CREATE TABLE app_open_daily_split (
  androidDeviceId TEXT NOT NULL, statsDate TEXT NOT NULL, appId TEXT NOT NULL,
  displayName TEXT NOT NULL, openCount INTEGER NOT NULL, update…, ...);
CREATE TABLE phone_unlock_daily (
  androidDeviceId TEXT NOT NULL, statsDate TEXT NOT NULL,
  unlockCount INTEGER NOT NULL, updatedAt INTEGER NOT NULL, ...);

-- Blocking config (server-synced via /stats/api/v1/user/config/update)
CREATE TABLE user_blocking_config (
  br_user_id TEXT NOT NULL, pinnedFriendBrUserId TEXT,
  isBlockEnabled INTEGER NOT NULL, cooldownTimeInMillis INTEGER NOT NULL,
  hardBlockValidTill INTEGER, reelsAllowedCount INTEGER NOT NULL,
  reelsAllowedValidForMillis INTEGER NOT NULL, blockPauseExpiryTime INTEGER,
  blockStartTimestamp INTEGER, blockStartReelCount INTEGER, updatedAt INTEGER, ...);

-- Support tables
CREATE TABLE cached_response (cache_key TEXT PRIMARY KEY, response_body TEXT,
  response_code INTEGER, content_type TEXT, cached_at_ms INTEGER, ttl_ms INTEGER, extras TEXT);
CREATE TABLE permission_logs (id INTEGER PRIMARY KEY AUTOINCREMENT,
  permission_type TEXT NOT NULL, asked_at INTEGER NOT NULL);
CREATE TABLE pending_invites (...);
CREATE TABLE invite_links (inviteLink TEXT PRIMARY KEY, createdAt INTEGER NOT NULL);
CREATE TABLE migration_status (migration_key TEXT PRIMARY KEY, is_done INTEGER NOT NULL);
CREATE TABLE app_installation_history (...);
CREATE TABLE user_pref_boolean (user_pref_key TEXT PRIMARY KEY, value INTEGER NOT NULL);
CREATE TABLE user_pref_string (user_pref_key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE user_pref_long (user_pref_key TEXT PRIMARY KEY, value INTEGER);
```

If you do not need backend sync, you may simplify, but keep the event→split aggregation model (one row per reel event, per-app/per-day and per-hour rollups) because that is what drives "Top apps" and the hourly histogram.

### 4.2 Enums
- `Trigger = PERIODIC | PRE_LOCK | BOOT` (from `vi.j` 🔍).
- `OemGuide = NONE | ...` (from `uu.b.a` 🔍).
- `LockKind = NIGHT | AT_LIMIT | ALL_DAY | STRICT | CUSTOM`.
- `PermissionKind = OVERLAY | ACCESSIBILITY | BACKGROUND | NOTIFICATION` (translated from the runtime gate).

### 4.3 Key-value preferences (DataStore)
`daily_limit` (default 25 observed, picker 10–50), `language`, `counter_size` (Small|Large), `permission_health_enabled`, `permission_health_last_check`, `offer_*` (countdown anchor, backoff), `rc_entitlement_id`, `promise_reel_limit`, `onboarding_complete`, `widget_pinned`.

---

## 5. State machines

### 5.1 Reel counting session ✅/🔍
```
IDLE --(accessibility event from tracked pkg)--> ACTIVE(pkg, ttl)
ACTIVE --(content-change event, same pkg, inside ttl)--> INCREMENT
ACTIVE --(event from systemui/android)--> ACTIVE (ignored)
ACTIVE --(other pkg or ttl expired)--> IDLE (flush session)
```
Tracked packages (exact 🔍): `com.zhiliaoapp.musically`, `com.ss.android.ugc.trill`, `com.google.android.youtube`, `com.instagram.android`, `com.snapchat.android`, `com.facebook.katana`.
Runtime observation: 23 swipes → 16 increments, so classification is throttled/heuristic; do not assume 1 event = 1 reel.

### 5.2 Daily limit / nudge ✅
```
count < limit  -> jar fills, remaining = limit - count
count == limit -> soft nudge once: "25 reels on day one. Your limit starts tomorrow." (+ 1/3 carousel)
count > limit  -> keep counting (no hard block unless a Pro lock is enabled)
day rollover   -> reset count, evaluate streak, apply pending limit change ("Changes start tomorrow")
```

### 5.3 Lock evaluation (Pro) ✅
```
if !isPro:            show paywall on any lock action
else if STRICT:       block immediately while active
else if NIGHT:        block between 23:00 and 07:00
else if AT_LIMIT:     block when count >= limit
else if ALL_DAY:      block after N reels within rolling window
else if CUSTOM:       block by schedule
cooldown/window mins come from remote config (defaults 30 / 5) 🔍
```

### 5.4 Entitlement 🔍
`RC_ENTITLEMENT_ID` default `"plus"`; yearly product id `yearly_offer`; trial-only offers flag; back-offer cooldown default 1440 min; back-press yearly offer buffer 60 min; offer window 180 min. Cache entitlement locally, refresh on resume/purchase.

### 5.5 Permission health ✅/🔍
```
trigger ∈ {PERIODIC, PRE_LOCK, BOOT}
if remote flag PERMISSION_HEALTH enabled -> cancel/skip
else:
  check accessibility bound + overlay grant + notifications
  if unhealthy -> notification id 9061 + red banner
  banner CTA -> PermissionStepsOverlayActivity(extra_permission_type, extra_oem_guide)
```

---

## 6. Module specifications

### 6.1 Auth & device linking
Optional local-only by default. If socialBattle/friends requested, offer **Continue With Google** (original behaviour ✅). Never auto-sign-in. Store account id only, no personal data entry in our flows.

### 6.2 Onboarding engine (📄 strings; live flow not reset)
Questions in order: greeting → "What do you do?" (Homemaker / Studying / Work / College student / School student / Working) → "When do you usually watch reels/shorts?" → "When do you scroll the most?" (pick all) → "What's your average screen time?" → "How much time do you spend on Reels/Shorts daily?" → "Where do you scroll the most?" → "Which app do you scroll the most?" → "What health problems do you face because of reels?" → "After a long scroll, how do you feel?" → "Do you have a dream or interest?" → "Do you get enough time to follow your dream?" → "What's your reel limit?" / "How many reels a day feels okay? (25/50/100/150)" → "Set my goal / Start my plan" → "What do you want that time back for?" → student salary / monthly salary → "When do you sleep and wake?". Reuse exact copy from `Copy_And_Psychology_Static.md` §1.2.

### 6.3 Counting engine
Implement `ReelCounterService` reading accessibility events; maintain TTL/session per §5.1; write `reel_event` + `daily_total`; broadcast count to UI, bubble and widget. Fallback service estimates from watch time when accessibility unavailable (label from manifest 📄: "Estimates reels from watch time when Accessibility is unavailable").

### 6.4 Blocking engine (Pro)
Translucent full-screen activity over the tracked app; portrait; dark nav bar `#0D0D0D`; NFC reader hook optional. Evaluate §5.3 before launching. Provide "Close reels" and "Not now" actions; strict lock has no dismiss.

### 6.5 Daily-limit & nudge
Wheel picker 10/20/30/40/50, "Changes start tomorrow.", Save / Not now. One soft nudge at limit. Day-rollover worker (`DateChangedReceiver`).

### 6.6 Streak / gamification
🔥 streak chip; jar fill; day-1 nudge ("25 reels on day one"); Battle leaderboard with placeholder invite rows; friend invites require login; weekly story share; roast/meme copy from static report §2 (use with restraint and provide a way to disable).

### 6.7 Social / Battle
`Today` leaderboard, `< date >` switcher, placeholders "Invite your Roommate 🛏️", "Invite your Bestie 🤝", "Invite your Sibling 👊", "Invite the Night Owl 🦉"; Friends → login sheet with privacy link ✅.

### 6.8 Notification & retention engine
Create these channels on first run (exact ids/names from `dumpsys notification` ✅):

| id | name | importance |
|---|---|---|
| reels_counter_bubble | Reels Counter | 2 |
| foreground_service | Foreground Service | 2 |
| firebase_message | Firebase Messages | 4 |
| analytics_events | Analytics Events | 2 |
| general | General | 3 |
| permission_health | Setup alerts | 4 |
| permission_alert | Permission Alerts | 4 |
| offer_countdown | Limited Time Offers | 4 |
| battle_result | Leaderboard | 4 |
| daily_wrap | Reels Wrapped | 2 |

Also handle the system overlay channel "BrainPal displaying over other apps". Schedule daily wrap, offer countdown, battle result, pace nudge, permission alert.

### 6.9 Monetization & entitlements
- Paywall copy exactly as in `Complete_App_Analysis.md` §5.4.
- Plans: Yearly ₹199 (₹999 struck through, shown as ₹17/month, 80% OFF) and Monthly ₹99.
- Payment sheet: UPI → QR code [New] / Pay using link (Razorpay). Also wire Play Billing/RevenueCat for store-compliant purchases; never simulate a successful purchase in the clone.
- Remote-config keys from §9.3 control offer windows; defaults must be safe.
- Back-press offer, checkout-abandon reminder, offer-expiry receivers exist in original 📄 — implement only after entitlements work.

### 6.10 Widgets
Glance-style widget "N reels today" with brain mascot; setup sheet with preview and "Add Widget" button ✅.

### 6.11 Settings
Profile row list exactly as observed (Widgets, Daily limit, Friends, Send Feedback, Language, Rate us on playstore, Legal, Counter size) + version footer. Language list at least: English, Arabic, French, German, Indonesian, Italian, Korean, Polish ✅.

### 6.12 Observability
Original has Firebase Analytics, Crashlytics/telemetry flag, DataTransport, FCM ✅/📄. In the clone, use privacy-preserving events (no screen content), and expose a local debug toggle.

---

## 7. Screen specifications

Detailed in `Screen_Inventory.md`. Design rules:
- Dark theme near-black `#0D0D0D`; warm amber/orange accents; pink brain mascot.
- Jar: 5×5 circles, filled = counted, mascot sits on the jar.
- Bottom nav with four tabs; active tab amber.
- Pro gates are visible (Pro chip / lock icon), not silent.
- Permission overlay is translucent, portrait, PiP-capable.

---

## 8. Platform integration checklist

- [ ] Accessibility service exported with `BIND_ACCESSIBILITY_SERVICE`. Use the exact config in `logs/accessibility_service_config.xml`: event types `WINDOWS_CHANGED | VIEW_SCROLLED | WINDOW_CONTENT_CHANGED | WINDOW_STATE_CHANGED`, feedback generic, `notificationTimeout=500`, flags `flagRetrieveInteractiveWindows|flagReportViewIds|flagIncludeNotImportantViews|flagDefault`, `canRetrieveWindowContent=true`, `canPerformGestures=true`, `settingsActivity=MainActivity`, `stopWithTask=false` ✅.
- [ ] Overlay permission flow + floating bubble service ✅.
- [ ] Foreground service with specialUse subtype for counter/fallback ✅.
- [ ] Boot receivers: permission health, fallback counter, date changed ✅.
- [ ] WorkManager workers: permission health, daily wrap, pace nudge, sync, restore ✅.
- [ ] 10 notification channels ✅.
- [ ] Widgets + share target ✅.
- [ ] PairIP/license: **do not reproduce**; use Play licensing normally.
- [ ] NFC reader hook only if you implement the NFC block variant 📄.

---

## 9. Algorithms

### 9.1 Counting (design choice consistent with evidence)
Debounce content-change events per package; increment only when a new reel is considered visible (e.g. after a scroll settles and package stays in foreground for ≥ N ms). Tune N against the observed 16/23 ratio. Keep a rolling session TTL; flush on foreground change.

### 9.2 Streak
A day counts when `daily_total.count >= effectiveLimit` OR a "goal met" flag is set; consecutive days produce the 🔥 chip. Show 7-day circles in Weekly.

### 9.3 Remote config defaults (from `kc.a` 🔍)
```
BACK_OFFER_V2_COOLDOWN_MINUTES_V1      = 1440
BACK_PRESS_YEARLY_OFFER_BUFFER_MINUTES = 60
BLOCK_REELS_MIN_COOLDOWN_MINS          = 30
BLOCK_REELS_MIN_WINDOW_MINS            = 5
OFFER_WINDOW_MINUTES_V1                = 180
PLUS_SUBSCRIPTION_WELCOME_EXPIRY_MINUTES = 180
RC_ENTITLEMENT_ID                      = "plus"
RC_YEARLY_OFFER_PRODUCT_ID             = "yearly_offer"
TRIAL_ONLY_OFFERS_ENABLED_V1           = false
CRASH_TELEMETRY_ENABLED_V1             = true
MEME_LANG_DETECT_ENABLED_V1            = true
```

---

## 10. API contracts (decompiled from the original — see Reverification_Addendum.md §4)

Base URL: `https://api.brainpalapp.ai`.

```
BrainRotApi:
  POST /auth/experiment/enroll?experiment_key=...
  POST /auth/save_fcm_token?fcm_token=...&firebase_app_instance_id=...

BrainRotStatsApiService:
  GET  /stats/api/v1/duel/count?friend_br_user_id=&stats_date=      (cache 30s swr)
  GET  /stats/api/v1/duel/friends?stats_date=  (header X-Skip-SWR, cache 10s swr)
  GET  /stats/api/v1/duel/friends_history?stats_date= (cache 86400s standard)
  GET  /stats/api/v1/user/config                -> BlockReelsState
  POST /stats/register_sync_user                -> SyncUserResponse
  GET  /stats/api/v1/user/restore               -> UserRestoreResponse
  POST /stats/api/v1/user/config/update?android_device_id=  body BlockReelsState
  POST /stats/api/v1/user/scroll/update   body ScrollUpdateRequest
```

`ScrollUpdateRequest = {android_device_id, stats_date, splits:[{app_package, display_name, reel_count, view_duration_ms}]}`.
Also in DEX: `/stats/api/v1/friend/reaction`.

**Privacy decision:** for a clone, keep counting entirely local unless you deliberately build accounts/cross-device sync. The original does send per-app reel counts and view durations to its backend; the app's "nothing leaves your phone" claim refers only to accessibility *content*, not aggregate stats.

---

## 11. Failure modes and edge cases

1. Accessibility service disabled after reboot → health banner + PiP guidance; counting degrades to fallback estimate.
2. Overlay permission revoked → bubble disappears; locks cannot display; gate re-prompts.
3. Notifications denied → still count; use in-app banner for health/offers.
4. Remote config unavailable → use §9.3 defaults.
5. Day rollover while app in background → `DateChangedReceiver` resets count and applies pending limit.
6. Count > limit with no Pro lock → keep counting, show nudge only once.
7. Multiple tracked apps in quick succession → TTL/session state prevents double counting.
8. Emulator side-load without Play license → original dies at PairIP; clone should not hard-die, just run normally (no anti-tamper reproduction).

---

## 12. Android manifest essentials

```xml
<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW"/>
<uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
<uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE"/>
<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED"/>
<uses-permission android:name="android.permission.INTERNET"/>
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>
<uses-permission android:name="android.permission.PACKAGE_USAGE_STATS"/> <!-- optional -->
<uses-permission android:name="android.permission.NFC"/> <!-- optional, NFC block variant -->

<service android:name=".ReelsAccessibilityService" android:exported="true"
  android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"
  android:stopWithTask="false"
  android:foregroundServiceType="specialUse">
  <intent-filter><action android:name="android.accessibilityservice.AccessibilityService"/></intent-filter>
  <meta-data android:name="android.accessibilityservice" android:resource="@xml/accessibility_service_config"/>
</service>
```
Full declared list in `Permission_Inventory.md`.

---

## 13. Build order and dependency graph

1. Skeleton + Room + DataStore + dark theme.
2. Accessibility service + counter repository (verify with Shorts) ← **highest risk, do first**.
3. Bubble overlay service + notification.
4. Today screen (jar, count, remaining, streak).
5. Daily limit + nudge + day rollover.
6. Permission health + guidance overlay (PiP).
7. Blocks UI + Pro gate + paywall UI.
8. Progress Daily/Weekly + widget.
9. Battle/login + settings pages.
10. Notifications, remote config, polish, acceptance tests.

---

## 14. Acceptance tests

| ID | Test | Expected |
|---|---|---|
| T1 | Enable accessibility, open YouTube Shorts, swipe 5 | count increases; bubble updates |
| T2 | Reach configured limit | soft nudge appears once; feed remains usable without Pro |
| T3 | Toggle Accessibility off | red "stopped counting / Fix in 1 tap" banner within health interval |
| T4 | Fix via guidance overlay | banner clears, counting resumes |
| T5 | Tap any lock as free user | paywall with ₹199/₹99 and countdown |
| T6 | Progress → Weekly as free user | blurred chart + "Unlock with Pro" |
| T7 | Reboot device | count restored, health checked, no double count |
| T8 | Daily-limit change | "Changes start tomorrow.", not applied same day |
| T9 | Revoke overlay | bubble gone, health gate prompts |
| T10 | Offline launch | app works with config defaults |

---

## 15. QA checklist for "no problems in final program"

- [ ] No ANRs during 50 consecutive Shorts swipes.
- [ ] No duplicate counts when switching apps rapidly.
- [ ] Bubble does not block taps outside its small hit area.
- [ ] Overlay activities finish on `FINISH_ACTIVITY` / `FINISH_ACTIVITY_IN_PIP`.
- [ ] All Pro gates enforce server-side/local entitlement, not just UI hiding.
- [ ] No personal data in analytics payloads.
- [ ] Countdown timers use absolute expiry timestamps, not decrementing counters.
- [ ] Localisation falls back to English for missing keys.
- [ ] Day rollover uses device local timezone.
- [ ] Permission guidance works on at least one OEM guide path or defaults to NONE gracefully.

---

## 16. Assumptions register

| ID | Statement | Status |
|---|---|---|
| A01 | Reel count comes from accessibility events, not UsageStats | ✅ verified (no usage access granted, count worked) |
| A02 | Tracked app list is the six packages in `kc.a` | 🔍 decompiled |
| A03 | Counting is heuristic/throttled | ✅ 16 increments / 23 swipes |
| A04 | Daily limit default 25; picker 10–50 | ✅ |
| A05 | Hard blocking is entirely Pro | ✅ |
| A06 | Soft nudge at limit does not block free users | ✅ |
| A07 | Permission health triggers: periodic/boot/pre-lock | 🔍 |
| A08 | Permission overlay supports PiP | 🔍 |
| A09 | Partner/checkout code shared with Regain | 🔍 (`ai.regainapp...`) |
| A10 | Remote config keys/defaults | 🔍 full map in `logs/rc_defaults.xml` |
| A17 | UI framework is Compose, not Flutter | 🔍/📄 verified in Reverification_Addendum.md §1 |
| A18 | `com.ss.android.ugc.trill` is a TikTok variant, not Triller | 📄 DEX key `tiktok_trill` |
| A19 | Backend API and DTOs | 🔍 decompiled; §10 above |
| A20 | Real Room schema table names | 📄 DEX strings; §4.1 above |
| A11 | Room schema | ⚠️ inferred from behaviour |
| A12 | Onboarding lives flow order | 📄 strings only; live flow not reset |
| A13 | Fallback counter uses watch time | 📄 manifest subtype; 🔍 class exists; not triggered |
| A14 | Accessibility data never leaves device | ⚠️ app claim only; no network capture |
| A15 | D1 lock / reel recall / sealed guess / pace nudge | ⚠️ components present, not exercised |
| A16 | Weekly chart values behind Pro blur are sample data | ⚠️ likely; not unlocked |

---

## 17. Legal and ethical note

- This app's copy leans heavily on guilt, shame, "brain rot" roasting and social comparison. If cloning, keep an opt-out, avoid manipulative countdown pressure, and provide transparent pricing.
- Accessibility is a powerful permission: explain it plainly, collect no screen text, and never use it for advertising.
- Do not reproduce PairIP or any license enforcement; respect store billing rules.
- All analysis was performed on an owned/installed app with no credentials, purchases, or destructive actions.

---

## 18. PRO-only feature reference (complete observed set)

1. Night lock
2. At-my-limit lock
3. All-day lock
4. Custom schedule
5. Strict lock
6. Lock reels (immediate temporary lock)
7. Weekly progress history ("Unlock your full progress")
8. Battle/Friends invites (also requires login)
9. Any advanced offer/cooldown customization implied by remote config

Not present: premium themes, science-backed music.
