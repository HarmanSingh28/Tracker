# BrainPal — Re-verification Addendum (final pass)

This addendum supersedes earlier claims where they conflict. Read it together with `Complete_App_Analysis.md` and `Implementation_Spec.md`. All facts below were re-checked against the APK/manifest/JADX on 2026-11-23. Evidence labels: ✅ runtime, 📄 static, 🔍 decompiled.

## 1. CORRECTIONS TO EARLIER REPORTS (important — do not carry the old versions forward)

| Earlier claim | Corrected fact | Evidence |
|---|---|---|
| "UI is Flutter" | **UI is Jetpack Compose.** No `libflutter.so` / `libapp.so` anywhere in base or arm64 split; `libandroidx.graphics.path.so` present; `META-INF/androidx.compose.*.version` entries; `AndroidComposeView` in DEX; view hierarchy is an `AndroidComposeView` under `DecorView`. The strings `Flutter` / `flutter_assets/NOTICES.Z` come from `assets/ob_hammer/scene.html`, an embedded WebView scene (likely the animated "hammer"/onboarding visual), not the UI framework. | ✅/📄/🔍 |
| "Triller" for `com.ss.android.ugc.trill` | **TikTok variant**, not Triller. DEX contains the analytics key `tiktok_trill` next to that package. | 📄 |
| "Room schema is inferred/brand new tables" | Real schema is recoverable: core tables `reels_events`, `daily_reels_app_split`, `hourly_reels_split`, `app_open_daily_split`, `phone_unlock_daily`, `user_blocking_config`, `cached_response`, `permission_logs`, `pending_invites`, `invite_links`, `migration_status`, `app_installation_history`, plus `user_pref_boolean/string/long`. See §5. | 📄/🔍 |
| "No backend endpoints observed" | Full Retrofit API is decompiled; base URL is `https://api.brainpalapp.ai`. See §4. | 🔍 |
| "Remote-config keys only from kc.a" | Complete Firebase Remote Config defaults map is in `res/xml/rc_defaults.xml` (~90 keys). See §6. | 🔍 |
| "App does not send reels data off device" (app's claim) | App has `/stats/api/v1/user/scroll/update` POST and Couchbase Lite plus Mixpanel tokens. Data leaves the device; the claim "accessibility data never leaves your phone" was **not verified and is likely false for aggregate stats**. | 🔍 |

## 2. UI / NATIVE ARCHITECTURE (verified)

- Jetpack Compose Material3; Hilt/Dagger DI; Room (3 databases: `BrainRotRoomDatabase`, `UserPrefDatabase`, `InviteDatabase`); Couchbase Lite (`libLiteCore.so`, `URLEndpoint` sync classes); Retrofit + Gson; WorkManager; Firebase (Analytics, Crashlytics, FCM, Remote Config, Installations); RevenueCat; Razorpay; Facebook + Google credentials; Mixpanel; AndroidX Glance widgets; OkHttp; SLF4J/logback (config `assets/logback.xml`); Coil/ExoPlayer 📄/🔍.
- Embedded WebView asset `assets/ob_hammer/scene.html` (932 KB) and `assets/roast_gifs.json` (131 KB) — visual gag/roast content 📄.
- Native libs in arm64 split: `libLiteCore.so`, `libLiteCoreJNI.so`, `libandroidx.graphics.path.so` 📄.
- `uiautomator` intermittent idle failures are due to Compose animations, not Flutter.

## 3. ACCESSIBILITY SERVICE EXACT CONFIG (from `res/xml/accessibility_service_config.xml`, 🔍)

```xml
android:description="@string/accessibility_service_description"
android:summary="@string/accessibility_service_summary"
android:settingsActivity="com.brainrot.android.MainActivity"
android:accessibilityEventTypes="typeWindowsChanged|typeViewScrolled|typeWindowContentChanged|typeWindowStateChanged"
android:accessibilityFeedbackType="feedbackGeneric"
android:notificationTimeout="500"
android:accessibilityFlags="flagRetrieveInteractiveWindows|flagReportViewIds|flagIncludeNotImportantViews|flagDefault"
android:canRetrieveWindowContent="true"
android:canPerformGestures="true"
```

This is more capable than the earlier summary: **canPerformGestures** means the app can inject taps/swipes back into the observed app (relevant to blocking/challenges). The service also has `flagRetrieveInteractiveWindows`, `flagReportViewIds`, `flagIncludeNotImportantViews`.

## 4. NETWORK / API (decompiled 🔍)

Base URL, from runtime log string: `SERVER_URL=https://api.brainpalapp.ai`.
Secondary domains: `brainrotapp.ai` (invites `https://invite.brainrotapp.ai/vote/?invited_by_br_user_id=`, support `help@brainrotapp.ai`), `api-production.8-lives-cat.io`, Razorpay/RevenueCat endpoints 📄.

`com.brainrot.android.network.BrainRotStatsApiService` (exact Retrofit declarations):

| Method | Endpoint | Query/Body |
|---|---|---|
| GET | `/stats/api/v1/duel/count` | `friend_br_user_id`, `stats_date`; cache TTL 30 swr |
| GET | `/stats/api/v1/duel/friends` | `stats_date`, header `X-Skip-SWR`; TTL 10 swr |
| GET | `/stats/api/v1/duel/friends_history` | `stats_date`, `X-Skip-SWR`; TTL 86400 standard |
| GET | `/stats/api/v1/user/config` | → `BlockReelsState` |
| POST | `/stats/register_sync_user` | → `SyncUserResponse` |
| GET | `/stats/api/v1/user/restore` | → `UserRestoreResponse` |
| POST | `/stats/api/v1/user/config/update` | body `BlockReelsState`, query `android_device_id` |
| POST | `/stats/api/v1/user/scroll/update` | body `ScrollUpdateRequest` |

`com.brainrot.android.core.data.remote.BrainRotApi`:
- POST `/auth/experiment/enroll?experiment_key=...`
- POST `/auth/save_fcm_token?fcm_token=...&firebase_app_instance_id=...`

DTOs (decompiled field names):
- `ScrollUpdateRequest`: `android_device_id`, `stats_date`, `splits: List<AppSplitItem>`
- `AppSplitItem`: `app_package`, `display_name`, `reel_count`, `view_duration_ms`
- `SyncRequest`: `device_id`, `since_friends_stats`, `since_my_splits`, `since_friends_list`, `app_splits`, `since_config`, `config`
- `BlockReelsState`: `pinned_friend_br_user_id`, `is_block_enabled`, `cooldown_time_in_millis`, `hard_block_valid_till`, `reels_allowed_count`, `reels_allowed_valid_for_millis`, `block_pause_expiry_time`, `block_start_timestamp`, `block_start_reel_count`, `updated_at`

Also seen in DEX strings: `/stats/api/v1/friend/reaction`, `/stats/api/v1/user/config/update`, `/stats/api/v1/user/scroll/update` 📄.

## 5. ROOM SCHEMA (real table names from DEX strings 📄)

```
app_installation_history(install_time, created_at, modified_at)
app_open_daily_split(androidDeviceId, statsDate, appId, displayName, openCount, update…)
daily_reels_app_split(androidDeviceId, statsDate, appId, displayName, reelCount, viewD…)
hourly_reels_split(statsDate, hour, appId, reelCount, viewDurationMs, updatedAt…)
reels_events(id, androidDeviceId, brUserId?, eventTimestamp, appId, hourlyCounted, viewDurationMillis, …)
phone_unlock_daily(androidDeviceId, statsDate, unlockCount, updatedAt)
user_blocking_config(br_user_id, pinnedFriendBrUserId?, isBlockEnabled, cooldownTimeInMillis, hardBlockValidTill, reelsAllowedCount, reelsAllowedValidForMillis, blockPauseExpiryTime, blockStartTimestamp, blockStartReelCount, updatedAt)
cached_response(cache_key, response_body, response_code, content_type, cached_at_ms, ttl_ms, extras)
permission_logs(id, permission_type, asked_at)
pending_invites(id, invited_by_br_user_id, utm_source, utm_campaign, created_at, …)
invite_links(inviteLink, createdAt)
migration_status(migration_key, is_done)
user_pref_boolean(user_pref_key, value)
user_pref_string(user_pref_key, value)
user_pref_long(user_pref_key, value)
```
Some `CREATE TABLE` strings are truncated in the DEX dump (columns after the shown prefix end with `…`); reconstruct exact trailing columns from the DAO `@Query` strings if needed (e.g. `SELECT SUM(reelCount) FROM daily_reels_app_split`, `UPDATE reels_events SET hourlyCounted = 1 WHERE id IN (...)`, `UPDATE reels_events SET viewDurationMillis = ? WHERE id = ?`).
Extracted raw statements: `logs/room_create_tables.txt`.

**Implication for implementation:** the primary data model is per-app per-day/hour splits with view duration, not a single counter row. Store events first (`reels_events`), aggregate into `*_split` tables, sync via `/scroll/update`.

## 6. FIREBASE REMOTE CONFIG DEFAULTS (full map, 🔍 from `res/xml/rc_defaults.xml`)

Recovered to `logs/rc_defaults.xml` (verbatim). Important keys/values:

- `REMOTE_CONFIG_FETCH_INTERVAL_IN_SECS=3600`
- URLs: `PRIVACY_POLICY_URL=https://brainpalapp.ai/legal/privacy-policy`, `TERMS_OF_SERVICE_URL=.../legal/terms-of-use`, refund `.../legal/refund-policy`
- Block config: min/max allowed 1/50, min/max cooldown 30/300 min, min/max window 5/240 min, defaults: allowed 20, cooldown 120 min, window 30 min
- `RC_ENTITLEMENT_ID=plus`, `RC_MONTHLY_PRODUCT_ID=monthly`, `RC_YEARLY_PRODUCT_ID=yearly`, `RC_YEARLY_OFFER_PRODUCT_ID=yearly_offer`
- `PLUS_SUBSCRIPTION_WELCOME_EXPIRY_MINUTES=180`
- Back-press offer: enabled true, expiry 60, buffer 60, cooldown 4320 min; `SHOULD_SHOW_BACK_PRESS_YEARLY_OFFER=true`
- `BRAINPAL_UPFRONT_OFFER_PERCENT_V1=70` (note: runtime showed an 80% banner — remote config can override the default)
- `CHECKOUT_OPTIMIZATION_TTL_IN_MILLIS=600000`
- Offers/flags: `GIFT_BOX_V2_ENABLED_V1=true`, `TRIAL_GIFT_OFFER_ENABLED_V1=true`, `BACK_OFFER_V2_ENABLED_V1=true`, `TRIAL_ONLY_OFFERS_ENABLED_V1=true`, `OFFER_WINDOW_MINUTES_V1=180`, `BACK_OFFER_V2_COOLDOWN_MINUTES_V1=1440`, `ANTI_CANCEL_REMINDER_ENABLED_V1=true`, `ANTI_CANCEL_FINAL_NUDGE_ENABLED_V1=true`, `SAVE_PRO_ASK_ENABLED_V1=true`, `REPEAT_TRIAL_BLOCK_ENABLED_V1=false`
- Features: `REEL_RECALL_V1_ENABLED=true`, `SEALED_GUESS_V1_ENABLED=true`, `STORY_V5_ENABLED=true`, `WRAP_SHARE_ENABLED_V1` (present), `BUDDY_WIDGET_ENABLED_V1=true`, `WIDGET_CLEANUP_ENABLED_V1=true`, `OEM_PERMISSION_GUIDE_V1_ENABLED=false`, `INVITE_2X_V1_ENABLED=false`, `STUDENT_STORY_V1_ENABLED=false`, `PAYWALL_HERO_V1_ENABLED=false`, `DOTS_THEME_V1_ENABLED=false`, `ABROAD_PAY_V1_ENABLED=false`, `FAMPAY_AUTOPAY_V1_ENABLED=false`
- Flow: `PLAN_FLOW_TYPICAL_REELS_V1=50`, `PLAN_FLOW_PERMISSIONS_LAST_ENABLED_V1=true`, `PLAN_FLOW_WHEEL_ENABLED_V1=true`, `SETUP_ANIMATED_REVEAL=true`, `SETUP_RESCUE_ENABLED_V1=true`, `SETUP_ACCESSIBILITY_ASSURANCE_ON_BACK_V1=false`, `SETUP_ACCESSIBILITY_FIRST_PERMISSION_ORDER_V1=false`
- NFC/challenge: `nfc_unlock_challenge_options=thumb_detox,nfc,forehead_scan,phone_jail,walk_steps,jump_count,scroll` — explains NFC, ACTIVITY_RECOGNITION and the elaborate "unlock challenge" system.
- Experiments: `PART_OF_GATEWAY_EXPERIMENT=DEFAULT_LOCAL`, `PART_OF_FREE_TRIAL_EXP=DEFAULT_LOCAL`, `PART_OF_FREE_TRIAL_PRICING_EXP=DEFAULT_LOCAL`
- Analytics identifiers: `MIXPANEL_TOKEN_DEBUG=2026236c6c9672d98b4e98e74a957d17`, `MIXPANEL_TOKEN_PRODUCTION=c4c8b156b8f0d978ea5db4270dd27dfb`, `CREATOR_BUBBLE_EMAIL_ALLOWLIST` and `ALLOWED_DEBUG_USER_IDS` (do not copy these into a clone).

## 7. WIDGETS / BACKUP (verified)

- `res/xml/reels_counter_widget_info.xml` — 110dp min, 2×2 cells, `widgetFeatures=hide_from_picker`, preview `buddy_widget_preview`, **description reuses `@string/buddy_widget_description`**.
- `reels_counter_widget_expanded_info.xml` — 250dp min, 4×2 cells, description `@string/battle_widget_description` (expanded widget is a **Battle/leaderboard** widget).
- `buddy_widget_info.xml` — 2×2 buddy widget; `updatePeriodMillis=0` for all (updated via Glance, not periodic broadcast).
- `backup_rules.xml` and `data_extraction_rules.xml` **exclude every domain** (root/file/database/sharedpref/external) — app data is deliberately not backed up 📄. Good privacy practice; mirror it.

## 8. NETWORK SECURITY (verified)

`res/xml/network_security_config.xml`: cleartext disabled globally; trusted domains `brainrotapp.ai` and `brainpalapp.ai` (includeSubdomains) additionally trust `@raw/lets_encrypt_roots` and **user CAs**. Because the API domain is `api.brainpalapp.ai`, it falls under the domain-config (user CAs trusted there) — relevant if you test with a proxy.

## 9. ASSETS (verified)

`assets/permission_videos/` contains 6 tutorial videos: `bp-android-usage-access-pip.mp4`, `-pip-audio.mp4`, `-tutorial.mp4`, and the same 3 for Xiaomi (`bp-xiaomi-*`) — the permission guidance overlay plays these videos, which explains `PACKAGE_USAGE_STATS` and the PiP support 🔍/📄. `assets/roast_gifs.json` and `assets/ob_hammer/scene.html` drive the roast/humour layer 📄.

## 10. THINGS TO FIX IN A CLONE (derived from the above)

1. Declare Compose, not Flutter; expect `uiautomator` idle flakiness and rely on screenshots.
2. Use the **exact accessibility config** from §3; `canPerformGestures` is a significant capability.
3. Build the data model around per-app/day/hour splits + `reels_events`, not a single counter; wire `/scroll/update` if you want cross-device stats (or keep it local for privacy).
4. Ship the full RC defaults map with safe values; runtime 80% banner differs from the 70% default → remote-config-dependent.
5. Three widgets: small counter, expanded battle, buddy — all `hide_from_picker` for one of them; use Glance with `updatePeriodMillis=0`.
6. Exclude all backup domains.
7. Do not copy Mixpanel tokens / creator allowlist / debug IDs; generate your own.
8. If implementing the NFC unlock challenge, the seven options in §6 are the exact configuration vocabulary.

## 11. BRIEF LIST OF EVERYTHING NOTICED (master index)

**Identity/build:** package `com.brainrot.android`, label BrainPal 🧠, v24.0.703/703, targetSdk 36, Play-distributed, PairIP license check, shared Regain payment code (`ai.regainapp.*`).

**UX/screens:** Home/Today jar (5×5, brain mascot, count, remaining, streak chip), Blocks (Night 11pm–7am, At my limit 25, All day 20/2h, Add schedule, Strict lock), Battle (date switcher, leaderboard, invite placeholders, Friends→Google login), Progress Daily (hourly bars, total reels, time spent, Top apps) and Weekly (Pro blur), Profile (Login, Widgets, Daily limit, Friends, Feedback, Language, Rate us, Legal, Counter size, version footer), Paywall (80% ticket, countdown, testimonials, Before/After, ₹199/yr vs ₹99/mo, UPI QR/link), Lock reels sheet, permission gates, permission health banner, system Accessibility/Settings screens.

**Core mechanics:** six tracked packages; accessibility events → session/TTL → counter sink; floating bubble over other apps; fallback watch-time counter; daily limit 10–50 effective next day; soft nudge at limit; hard locks Pro-only; per-app/hour stats; streak; 10 notification channels; permission health (periodic/boot/pre-lock) with PiP guidance overlay; OEM guides for Xiaomi/Vivo assets.

**Backend/data:** `https://api.brainpalapp.ai`, 10 REST endpoints, Retrofit/Gson DTOs, Couchbase Lite sync, Room split tables, cached_response, permission_logs, invites, RC defaults, Mixpanel, Firebase, RevenueCat `plus/monthly/yearly/yearly_offer`, Razorpay UPI.

**Psychology/copy:** guilt/shame/brain-rot roast ladder, "promises break" onboarding, dream/health questions, social proof numbers (1.5M+ downloads, 4.4★/65k reviews), urgency countdowns, before/after transformation, streak/loss aversion, gamified jar/battle/weekly story, anti-cancel and back-press offers.

**Constraints noted:** Premium Themes and Science-Backed Music are Regain features, absent here; no purchases/auth bypass/personal data during analysis; overlay+Accessibility enabled only with approval.

**Unverified:** live onboarding sequence, D1 lock, reel recall, sealed guess, pace nudge, weekly story, actual purchase/post-purchase behaviour, exact per-reel heuristic, and whether all accessibility-derived data is sent to the backend.
