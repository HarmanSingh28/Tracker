# BrainPal — Technical Architecture (Static Analysis)

**Target:** BrainPal (`com.brainrot.android`)  
**Version:** `24.0.703` (versionCode `703`, targetSdk `36`, compileSdk `36`)  
**Evidence base:** `brainpal/logs/AndroidManifest.xmltree.txt`, `brainpal/logs/dex_strings.txt` (83,908 strings), `brainpal/logs/res_strings.txt` (27,066 strings), `brainpal/scratch/*`, APKs in `brainpal/apk/`.  
**Method:** manifest component/permission extraction, DEX string pattern scans (`Worker|Service|Receiver|Provider|ViewModel|Repository|Dao|Database|DataStore|RevenueCat|Razorpay|Firebase|Couchbase|Room|Compose|Hilt|Retrofit|OkHttp` classes/patterns), URL/endpoint scans, and scratch summaries.  
**Labeling:** `[INFERENCE]` = interpretation from static evidence; `[NOT VERIFIED]` = expected but not runtime-confirmed. No PNGs were visually inspected by this agent.

---

## 1. App Identity & Build

| Field | Value | Evidence |
|---|---|---|
| Package | `com.brainrot.android` | manifest `package`, aapt badging |
| Version | `24.0.703` / `703` | manifest |
| Target/compile SDK | 36 / 36 (Android 16 build) | manifest |
| Launcher | `com.brainrot.android.MainActivity` | manifest/activity, dumpsys on phone |
| APK format | Split APKs (base + `split_config.arm64_v8a.apk` + `split_config.xxhdpi.apk`) | `brainpal/apk/` |
| DEX | `classes.dex` (12,067,336 B), `classes2.dex` (4,532,060 B) | `brainpal/extracted/` |
| Protection | PairIP/license check observed at runtime | emulator logcat: `com.pairip.licensecheck.LicenseActivity`, Play paywall, process death on sideload/unlicensed emulator; phone install licensed |

**PairIP/licensing implication:** Emulator sideload fails license verification; runtime behavior must be validated on licensed device (`96261661`) or Play-licensed emulator. Do not bypass.

---

## 2. High-Level Architecture

`[INFERENCE]` BrainPal is a modern Android app with a single-activity Compose-style shell and feature-packaged presentation/domain/data layers.

| Layer | Evidence |
|---|---|
| UI shell/navigation | `MainActivity`; navigation route strings `com.brainrot.android.navigation.Home/Intro/Setup/Paywall/Legal/RateUs/MyStats/WebView/Duel/...` in DEX |
| UI toolkit | Heavy Compose/runtime/lifecycle/viewmodel class strings in DEX; `ActivityRetainedComponentViewModel`, `VIEW_MODEL_KEY must always be provided by ViewModelProvider` suggest ViewModel/Compose integration |
| DI | `viewModelComponentBuilderProvider` string appears in DEX (`[INFERENCE]` Hilt/Dagger component builder pattern; not fully confirmed without decompiling classes) |
| Async/work | AndroidX Work (`SystemJobService`, `SystemForegroundService`, workers listed below); coroutines/Flow likely `[INFERENCE]` |
| Local persistence | Room (`androidx.room.MultiInstanceInvalidationService` in manifest), DataStore/preferences protobuf strings (`androidx.datastore.preferences.protobuf.*`, `sessionDataStore.data`), Couchbase Lite strings (`Lcom/couchbase/lite/LimitRouter;` and related in DEX) |
| Remote/config/sync | Firebase, RevenueCat, custom regain/brainpal endpoints, Razorpay, GIPHY/Tenor/media hosts |
| Monetization | RevenueCat offerings/paywalls/purchases; Razorpay/UPI/checkout strings; Play Billing bindings in manifest queries |
| Protection/anti-tamper | PairIP license activity/runtime kill on unlicensed install |

---

## 3. Manifest Components

### 3.1 Activities

| Activity | Role (evidence/inference) |
|---|---|
| `com.brainrot.android.MainActivity` | Launcher/main app shell. |
| `com.brainrot.android.PermissionStepsOverlayActivity` | Overlay/permission onboarding steps (`resizeableActivity=true`). |
| `com.brainrot.android.BlockReelsOverlayActivity` | Block/overlay shown when reel limit/block triggers. |
| `com.brainrot.android.feature_d1_lock.presentation.overlay.D1LockOverlayActivity` | D1 lock overlay. |
| `com.brainrot.android.feature_d1_lock.presentation.locks.D1LocksActivity` | Locks management UI. |
| `com.brainrot.android.feature_sealed_guess.presentation.SealedGuessActivity` | Sealed guess/prediction feature. |
| `androidx.credentials.playservices.HiddenActivity` | Credential Manager Play Services. |
| Facebook/Play/Billing/Google internal activities | SDK activities (not app-owned UX). |

### 3.2 Services

| Service | Type/Role |
|---|---|
| `com.brainrot.android.services.ReelsAccessibilityService` | `BIND_ACCESSIBILITY_SERVICE`; core reel detection/count/block signal source. |
| `com.brainrot.android.feature_fallback_counter.FallbackReelsCounterService` | Fallback counter path (`[INFERENCE]` when accessibility/data path degraded). |
| `com.brainrot.android.floating_bubble.ReelsCounterFloatingService` | Overlay/floating bubble counter UI. |
| `com.brainrot.android.services.BrainRotFirebaseMessagingService` | FCM message handling. |
| `androidx.work.impl.background.systemjob.SystemJobService` | WorkManager job scheduling. |
| `androidx.work.impl.foreground.SystemForegroundService` | WorkManager foreground work. |
| `androidx.appcompat.app.AppLocalesMetadataHolderService` | App locales metadata. |
| `com.google.firebase.components.ComponentDiscoveryService` | Firebase component init. |
| `com.google.firebase.messaging.FirebaseMessagingService` | Firebase base messaging. |
| `com.google.firebase.sessions.SessionLifecycleService` | Firebase sessions. |
| `androidx.glance.appwidget.GlanceRemoteViewsService` | Glance widget rendering. |
| `androidx.room.MultiInstanceInvalidationService` | Room invalidation. |
| `androidx.core.widget.RemoteViewsCompatService` | RemoteViews compat. |
| Credential/Auth/Measurement/Play services | SDK support services. |

### 3.3 Broadcast Receivers

| Receiver | Role |
|---|---|
| `...feature_sealed_guess.data.SealedGuessPushReceiver` | Sealed guess push/action handling. |
| `...feature_d1_lock.notification.D1LockAlarmReceiver` | D1 lock alarms/scheduling. |
| `...feature_weekly_story.presentation.share.WeeklyStoryShareTargetReceiver` | Weekly story share target. |
| `...feature_widget.presentation.widget.ReelsCounterWidgetReceiver` | Reels counter widget. |
| `...feature_widget.presentation.widget.ReelsCounterWidgetExpandedReceiver` | Expanded reels counter widget. |
| `...feature_widget.presentation.buddy.BuddyWidgetReceiver` | BrainPal Buddy widget. |
| `...feature_widget.presentation.widget.WidgetPinResultReceiver` | Widget pin result callback. |
| `...feature_fallback_counter.TierBootReceiver` | Boot recovery for fallback counter. |
| `...feature_permission_health.PermissionHealthBootReceiver` | Boot permission-health checks. |
| `...feature_widget.presentation.widget.AppUpdateReceiver` | App update widget refresh. |
| `...core.receiver.DateChangedReceiver` | Date rollover/day boundary handling. |
| `...feature_subscription.domain.receiver.BackPressOfferExpiryNotificationReceiver` | Back-press offer expiry notification. |
| `...feature_subscription.domain.receiver.OfferExpiryPushReceiver` | Offer expiry push/notification. |
| `...feature_pace_nudge.PaceNudgeDismissReceiver` | Pace nudge dismiss action. |
| `...feature_subscription.domain.receiver.CheckoutAbandonReminderReceiver` | Checkout abandonment reminder. |
| Firebase/Measurement/Glance/ProfileInstaller/Facebook receivers | SDK receivers. |

### 3.4 Content Providers / File Providers

| Provider | Role |
|---|---|
| `androidx.startup.InitializationProvider` | App startup initialization. |
| `androidx.core.content.FileProvider` | App file sharing. |
| `ai.regainapp.payments.sharing.PaymentsFileProvider` | Payments/share file provider (Regain payments SDK reuse signal). |
| `com.brainrot.android.feature_widget.presentation.widget.WidgetVisibilityProvider` | Widget visibility/state exposure. |
| `com.google.firebase.provider.FirebaseInitProvider` | Firebase init. |
| `com.facebook.internal.FacebookInitProvider` | Facebook SDK init. |

---

## 4. Permissions & Capability Map

| Permission | Manifest | Purpose (app copy/evidence) | Risk/approval |
|---|---:|---|---|
| `INTERNET`, `ACCESS_NETWORK_STATE` | yes | API/sync/ads/content. | normal |
| `SYSTEM_ALERT_WINDOW` | yes | Overlay counter/block UI (`Display over other apps`). | **Powerful** - explicit approval before enabling |
| `BIND_ACCESSIBILITY_SERVICE` (service) | yes | Detect/count reels, block, show memes/language content. | **Powerful** - explicit approval before enabling |
| `PACKAGE_USAGE_STATS` | yes | `[INFERENCE]` app usage/screen-time/foreground detection support; also common in blockers. | sensitive/special access |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE` | yes | Persistent counter/block/overlay services. | sensitive runtime behavior |
| `POST_NOTIFICATIONS` | yes | Nudges, reminders, streak/battle/offer notifications. | runtime prompt (Android 13+) |
| `RECEIVE_BOOT_COMPLETED` | yes | Re-arm alarms/workers/widgets after boot. | normal but behaviorally important |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | yes | Keep background counting active. | **Powerful/sensitive** |
| `VIBRATE` | yes | Haptics/alerts. | normal |
| `NFC` | yes | NFC unlock/challenge flow (`DEBUG_NFC_*`, NFC challenge strings). | normal/sensitive feature |
| `ACTIVITY_RECOGNITION` | yes | Physical challenge/walk/jump signals `[INFERENCE]`. | runtime sensitive |
| `DETECT_SCREEN_CAPTURE` | yes | `[INFERENCE]` detect capture/sensitive overlay behavior. | notable |
| `WAKE_LOCK` | yes | Background/work reliability. | normal |
| `READ/WRITE_EXTERNAL_STORAGE` | yes (legacy) | Legacy media/file access; may be limited by targetSdk behavior. | sensitive/legacy |
| `AD_ID`, `AD_SERVICES_*` | yes | Ads/attribution/topics/custom audience. | privacy |
| `BILLING`/Play billing queries | queries | Subscription/purchase flow. | monetization |
| `com.google.android.gms.permission.AD_ID` | yes | Ad ID access. | privacy |

**Observed onboarding permission rationale (runtime, emulator):** "Display over other apps: Lets BrainPal show your reel count on top of apps. Background: Lets BrainPal stay active in the background so your reel count keeps updating. Accessibility: Lets BrainPal detect and count the reels you watch." (`04/05/06` screenshots/XML).

---

## 5. Feature/Package Map (from DEX strings)

| Feature package/signal | Evidence | Notes |
|---|---|---|
| `feature_d1_lock` | receivers/activities/workers/strings | Night lock / D1 lock overlays, alarms, locks screen. |
| `feature_sealed_guess` | activity, receiver, strings | Prediction/sealed guess flow. |
| `feature_weekly_story` | receiver, share strings | Weekly story/shareable recap. |
| `feature_widget` | widget receivers/providers, BuddyWidget | Counter/buddy widgets, pin result, visibility provider. |
| `feature_fallback_counter` | service, boot receiver | Counter fallback when primary path unavailable. |
| `feature_permission_health` | boot receiver | Permission health monitoring/re-prompts `[INFERENCE]`. |
| `feature_pace_nudge` | receiver, worker | Pace nudges / "Take a break?" |
| `feature_subscription` | receivers, paywall strings | Offers, checkout abandon, expiry reminders. |
| `feature_nudges.push` | `PeakHourPushWorker`, `FinishSetupPushWorker` | Push nudges. |
| `feature_block_reels` (strings/routes) | many block-reels strings/events | Core blocking config/overlay/turn-off challenges. |
| `payments` (ai.regainapp.payments) | FileProvider, strings | Shared Regain payments infrastructure `[INFERENCE]`. |

---

## 6. Background Work & Scheduling

| Worker / scheduler | Evidence | Likely role |
|---|---|---|
| `com.brainrot.android.workers.PaceNudgeWorker` | DEX | Pace nudges. |
| `com.brainrot.android.workers.SaveProPushWorker` | DEX | Pro/push related scheduling. |
| `com.brainrot.android.workers.FileDownloadWorker` | DEX | Asset/content download. |
| `com.brainrot.android.workers.TrialReminderWorker` | DEX | Trial reminders. |
| `com.brainrot.android.core.worker.RestoreWorker` | DEX | Restore/sync recovery `[INFERENCE]`. |
| `com.brainrot.android.core.worker.ReelsSyncWorker` | DEX | Sync reel stats to backend. |
| `com.brainrot.android.core.worker.D1RetentionWorker` | DEX | D1 retention/nudge. |
| `com.brainrot.android.feature_nudges.push.PeakHourPushWorker` | DEX | Peak hour push. |
| `com.brainrot.android.feature_nudges.push.FinishSetupPushWorker` | DEX | Setup completion push. |
| `brainrot_config_sync_worker_daily/onetime` | DEX strings | Config sync workers. |
| `brainrot_scroll_sync_worker_daily/onetime` | DEX strings | Scroll/reel count sync workers. |
| `daily_device_impact_analytics_worker` | DEX string | Device impact analytics. |
| `scheduleDailyDeviceImpactAnalyticsWorker` | DEX string | Schedules above worker. |
| `AntiCancelReminderWorker` (from Copy report) | DEX string | Subscription anti-cancel reminder `[INFERENCE]`. |
| AlarmReceivers (`D1LockAlarmReceiver`, offer expiry/checkout) | manifest | Time-based local triggers. |

---

## 7. Data, Storage, and State

| Mechanism | Evidence | Use |
|---|---|---|
| Room | `androidx.room.MultiInstanceInvalidationService`; Room strings | Structured local DB `[INFERENCE]`. |
| DataStore Preferences / protobuf | many `androidx.datastore.preferences.protobuf.*`, `sessionDataStore.data`, direct boot warning strings | Key/value settings, session/config flags `[INFERENCE]`. |
| Couchbase Lite | `Lcom/couchbase/lite/LimitRouter;` and Couchbase classes in DEX | Local document/sync-capable storage `[INFERENCE]`. |
| SharedPreferences/keys | `com.revenuecat.purchases...preferences`, purchase keys | SDK/local state. |
| FileProvider paths | manifest providers | Share/export/payment files/widget assets. |

**Sign-out/data behavior signal:** `[SignOutUseCase] Purging local Room database` appears in DEX - account/logout likely clears local Room data `[NOT VERIFIED]`.

---

## 8. Networking, APIs, and SDKs

### 8.1 Observed Endpoints/Hosts (static)

| Endpoint/host | Evidence | Purpose |
|---|---|---|
| `https://api-paywalls.revenuecat.com/` | DEX | RevenueCat paywalls. |
| `https://api-production.8-lives-cat.io/` | DEX | RevenueCat backend `[INFERENCE]`. |
| `https://api-diagnostics.revenuecat.com/` | DEX | RevenueCat diagnostics. |
| `https://puraa.regainapp.ai/brainrot-permission-videos/` | Copy report/DEX | OEM permission tutorial videos. |
| `/stats/api/v1/user/config/update` | DEX | Config sync. |
| `/stats/api/v1/user/scroll/update` | DEX | Scroll/reel count sync. |
| `/stats/api/v1/duel/friends_history` | DEX | Duel/friends history. |
| `https://invite.brainrotapp.ai/vote/` | Copy report | Invite/vote flow. |
| `https://api.razorpay.com/v1/payments/`, `https://api.razorpay.com/v2/settings/sdk` | DEX | Razorpay payments/config. |
| `https://lumberjack.razorpay.com/v1/track` | DEX | Razorpay telemetry. |
| Firebase endpoints/domains | DEX/manifest | Analytics, Crashlytics, Messaging, Performance, Remote Config. |
| `brainpal.app`, `brainpalapp.ai` | Copy report/strings | Product domains `[NOT VERIFIED exact usage]`. |

### 8.2 SDKs / Libraries

| SDK/Lib | Evidence | Role |
|---|---|---|
| RevenueCat | extensive `com.revenuecat.purchases.*` strings | Subscriptions, offerings, paywalls, restore, entitlement. |
| Google Play Billing | billing queries, purchase strings | Android IAP. |
| Razorpay | `com/razorpay`, API endpoints | India payment/UPI checkout `[INFERENCE]`. |
| Firebase (Analytics, Crashlytics, Messaging, Performance, Sessions, Remote Config/Auth-related components) | manifest components + DEX strings | Telemetry, crashes, push, perf, config. |
| Google Mobile Ads / AdServices | AD_ID/AD_SERVICES permissions, ad strings | Ads/attribution `[INFERENCE]`. |
| Facebook SDK | providers/receivers/strings | Attribution/share/login/integration `[INFERENCE]`. |
| GIPHY/Tenor | Copy report strings (`Powered by GIPHY`) | Meme/roast media. |
| AndroidX Compose/Glance/Work/Room/DataStore/Credentials/AppCompat | manifest/services/classes | App framework/UI/background/storage/auth. |
| Couchbase Lite | DEX class strings | Local DB/sync. |
| OkHttp/Retrofit/protobuf/gRPC-like internals may exist `[INFERENCE]` | common in DEX; not fully enumerated here | Networking/serialization. |

---

## 9. Core Behavioral Flows (Static)

### 9.1 Reel counting / blocking
- **Primary signal:** `ReelsAccessibilityService` (accessibility service). Onboarding copy says it detects/counts reels, blocks them, shows memes.
- **Fallback:** `FallbackReelsCounterService` + boot receiver.
- **Overlay:** `ReelsCounterFloatingService`, `BlockReelsOverlayActivity`, `PermissionStepsOverlayActivity`.
- **Block logic:** extensive `BlockReels*` strings/events (config, turn off, NFC challenge, cooldown, overlay, strict lock, exhausted, allow reels toast).
- **Tracked apps:** Instagram/Facebook/YouTube/Snapchat/TikTok family/Moj/Josh/ShareChat indicated by strings and manifest queries.

### 9.2 Permissions & health
- Permission onboarding and missing-permission screens (`MissingPermissionsBottomSheet/FullScreen`, `PermissionHealthBootReceiver`).
- OEM-specific video URLs under `puraa.regainapp.ai/brainrot-permission-videos/` suggest guided OEM permission flows.

### 9.3 Monetization
- RevenueCat paywalls/offerings/subscription status, trial/checkout/restore flows.
- Razorpay and UPI/GPay/PhonePe strings indicate India payment rail support.
- Offer expiry, back-press offer, checkout abandon reminders via receivers/workers.
- "No refunds" and anti-cancel reminder strings present (see Copy report).

### 9.4 Retention/gamification
- Streaks, repairs, battles/duels, leaderboard, weekly wrap/wrapped, sealed guess, pace nudges, widgets, physical challenges.

---

## 10. Security / Privacy / Compliance Observations

| Observation | Evidence | Assessment |
|---|---|---|
| Accessibility service can observe app/window/content interactions | manifest service + rationale strings | High-sensitivity capability; app claims data stays on phone and only sees app/swipe/reel context. **[NOT VERIFIED]** by network/runtime audit. |
| Overlay can draw over other apps | SYSTEM_ALERT_WINDOW + overlay activities/services | Powerful permission; can be used for blocking UX. |
| Usage stats/battery optimization/background | manifest permissions | Potentially invasive/sensitive; needed for reliable blocking/counting. |
| Analytics/ads/attribution SDKs present | Firebase, FB, AdMob/AdServices, RevenueCat diagnostics | Data sharing likely; verify in privacy policy/runtime traffic. |
| Payment SDKs | Razorpay, RevenueCat, Play Billing | Handle purchase flows; sensitive. |
| PairIP protection | runtime license activity | Anti-tamper/licensing; complicates emulator/dynamic analysis. |
| Sign-out purges local Room DB | DEX string | Positive privacy signal `[NOT VERIFIED]`. |

---

## 11. Decompilation / Analysis Notes

- **JADX MCP jar available:** `C:\AppReverseEngineering\tools\jadx-headless-mcp-0.7.1-all.jar` (user env `REA_JADX_MCP_JAR` set; running REA may need reconnect).
- **Recommended command (scoped):** `java -jar tools\jadx-headless-mcp-0.7.1-all.jar --transport http --port 8090 --apk brainpal\apk\base.apk --include-packages com.brainrot.android --resources lite --decompile-timeout-ms 25000`
- **High-value decompile targets:** `ReelsAccessibilityService`, `FallbackReelsCounterService`, `ReelsCounterFloatingService`, `BlockReelsOverlayActivity`, `D1Lock*`, `PaceNudgeWorker`, `ReelsSyncWorker`, `RestoreWorker`, subscription receivers, `MainActivity`/navigation, permission health/boot receivers.
- **Do not claim decompiled behavior without artifact citation.**

---

## 12. Open Questions / Runtime Verification Needed

1. **Actual reel detection mechanism:** Accessibility node parsing vs window/content heuristics; per-app selectors for Instagram/YouTube/Snapchat/TikTok. `[NOT VERIFIED]`
2. **Counting semantics:** what counts as a reel/short/spotlight; dedupe; cooldown; session boundaries.
3. **Blocking enforcement:** overlay only vs accessibility action/back/home; strict lock behavior; challenge bypass conditions.
4. **Background reliability:** exact foreground service type/notification, OEM auto-start flows, battery exemption prompts.
5. **Data egress:** what scroll/config data is sent to `/stats/api/v1/*`, Firebase, RevenueCat, Razorpay, ad SDKs.
6. **Account/auth model:** login required? Google/Apple/email? anonymous ID? restore behavior.
7. **Paywall/pricing:** RevenueCat offerings are runtime-fetched; no authoritative prices in static binary.
8. **PairIP behavior on licensed emulator:** should work if Play-installed with owning account; sideload blocked.

*End of report.*