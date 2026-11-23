# Regain — Technical Architecture (static, APK-derived blueprint)

Package `ai.regainapp` · version 76.1.2138 (versionCode 2138) · minSdk 24 / targetSdk 36 / compileSdk 36
Source: `extracted/base.apk` (79,517,771 bytes) via aapt2 manifest/XML dumps + DEX string mining + raw-resource extraction.
Application class: **`ai.blox100.MyApplication`** (directly observed in manifest).

> **Evidence convention.** All strings in `quote blocks`/`backticks` are **directly observed** from `logs/dex_strings.txt`, `logs/res_strings.txt`, the aapt2 manifest tree, or raw resources extracted from the APK. Statements prefixed **inferred** are deductions from those observations. Where I could not determine a mechanism I say so explicitly.

> Note on code naming: the app's code lives mainly under `ai.blox100.*` even though the package is `ai.regainapp`. Feature areas are named `feature_<x>` (e.g. `feature_c68`, `feature_focus_timer`, `feature_notification_batching`).

---

## 1. COMPONENT MAP

Counts directly observed from the manifest: **34 activities, 0 activity-aliases, 28 services, 51 receivers, 8 providers**. Every component below lists `exported` and its intent-filter actions/hosts as declared.

### 1.1 Launch / main / app shell

| Component | Type | Exported | Filter / notes |
|---|---|---|---|
| `ai.blox100.HomePageActivity` | Activity | **yes** | `MAIN`/`LAUNCHER`. Also browsable `https://{link,join,gift,invite}.regainapp.ai` and `regainapp://internal`. Direct-boot settingsActivity for the accessibility service. |
| `ai.blox100.ProxyLauncherActivity` | Activity | **yes** | `MAIN` + `CATEGORY_HOME` + `DEFAULT` — **can replace the system launcher**. `android:enabled="false"` in the manifest (inferred: activated at runtime when the user chooses Regain as launcher; see `USER_PROPERTY_HAS_REGAIN_AS_LAUNCHER`, `regainapp://internal/set_launcher_b_s`, `current_default_launcher_package_name`). taskAffinity `:proxyLauncher`, noHistory. |
| `ai.blox100.MyApplication` | Application | — | App class. `allowBackup=false`, `fullBackupContent=@0x7f160003`, `dataExtractionRules=@0x7f160005`, `networkSecurityConfig=@0x7f16000d`, `appComponentFactory=androidx.core.app.CoreComponentFactory`. |
| `ai.regainapp.showcase.MainActivity`, `ai.regainapp.showcase.CustomBrowserActivity` | Activity | no | "Regain Design System" internal showcase. |
| `com.airbnb.android.showkase.ui.ShowkaseBrowserActivity` | Activity | (not set) | Design-system component browser. |
| `androidx.compose.ui.tooling.PreviewActivity` | Activity | yes | Compose previews. |

### 1.2 Blocking / overlay / "productive mode"

| Component | Type | Exported | Filter / notes |
|---|---|---|---|
| `ai.blox100.services.MyMonitorInAppBlockService` | Service | **yes** | `android.permission.BIND_ACCESSIBILITY_SERVICE`; action `android.accessibilityservice.AccessibilityService`; meta-data `android.accessibilityservice=@0x7f160001` (`res/xml/accessibility_service_config.xml`). Foreground type `0x40000000` (specialUse). **Core in-app blocking engine.** |
| `ai.blox100.services.MyMonitorService` | Service | **yes** | Foreground `specialUse`; stopWithTask=false. Property string: *"Regain helps users to reduce social media usage by showing an overlay page with a open/close button to do a reality check. For this, this permission is needed"*. **Usage-monitoring foreground service.** |
| `ai.blox100.OverlayActivity` | Activity | **yes** | browsable `regainapp://overlay` |
| `ai.blox100.OverlayActivitySupportsLandscape` | Activity | **yes** | `regainapp://overlay_supports_landscape` |
| `ai.blox100.PermissionStepsOverlayActivity` | Activity | **yes** | `regainapp://permission_steps_overlay`; PiP supported |
| `ai.blox100.PMTagOverlayActivity` | Activity | **yes** | `regainapp://pm_tag_overlay` (productive-mode tag overlay) |
| `ai.blox100.BlockShortsOverlayActivity` | Activity | **yes** | `regainapp://bl_overlay` — YouTube Shorts blocking overlay |
| `ai.blox100.BlockProtectionActivity` | Activity | **yes** | `regainapp://block_protection` — anti-uninstall protection UX |
| `ai.blox100.BroadcastReceivers.OverlayNotificationReceiver` | Receiver | no | (package `ai.blox100.broadcastReceivers`) — triggered by explicit intent (inferred: rebuilds overlay notification). |
| `ai.blox100.floating_bubble.FTOverlayService` | Service | **yes** | Foreground `specialUse`; *"Regain helps users to focus"* |
| `ai.blox100.floating_bubble.PMFloatingButtonService` | Service | **yes** | Foreground `specialUse`; *"…turn on/off the productive mode when they are using distracting apps by toggling in floating bubble…"* |
| `ai.blox100.floating_bubble.ActiveBlocksFloatingButtonService` | Service | **yes** | Foreground `specialUse`; *"Regain helps users to minimize distraction"* |
| `ai.blox100.NotificationListener` | Service | **yes** | `BIND_NOTIFICATION_LISTENER_SERVICE`; action `android.service.notification.NotificationListenerService`. **Notification blocking / notification access.** |
| `ai.blox100.broadcastReceivers.NavigationReceiver`, `ToastReceiver`, `NotificationAndWidgetUpdateReceiver` | Receivers | no | Explicit-intent internal update/navigation plumbing (inferred from names). |

### 1.3 Focus timer / Zen mode / alarms

| Component | Type | Exported | Filter / notes |
|---|---|---|---|
| `ai.blox100.services.FocusTimerNotificationService` | Service | **yes** | Foreground `specialUse`; stopWithTask=false; same subtype copy as PM bubble service. |
| `ai.blox100.feature_c68.alarm.C68AlarmService` | Service | no | Foreground type `0x00000002` (mediaPlayback). |
| `ai.blox100.feature_c68.alarm.C68AlarmActivity` | Activity | no | `showWhenLocked=true`, `turnScreenOn=true`, `excludeFromRecents`; taskAffinity `ai.regainapp.c68alarm`. Full-screen alarm. |
| `ai.blox100.feature_c68.alarm.C68AlarmReceiver` | Receiver | no | Alarm callback. |
| `ai.blox100.feature_c68.alarm.C68AlarmSnoozeReceiver` | Receiver | no | Snooze. |
| `ai.blox100.feature_c68.alarm.C68AlarmRestoreReceiver` | Receiver | no | `BOOT_COMPLETED`, `TIME_SET`, `TIMEZONE_CHANGED`, `MY_PACKAGE_REPLACED` — restores alarms after reboot/upgrade. |
| `ai.blox100.broadcastReceivers.ZenModeAlarmReceiver` | Receiver | no | `BOOT_COMPLETED` |
| `ai.blox100.broadcastReceivers.TimeChangedReceiver`, `TimeZoneChangedReceiver` | Receivers | no | `TIME_SET` / `TIMEZONE_CHANGED` — reschedule timers. |
| `ai.blox100.broadcastReceivers.FocusGuiltTripNotificationReceiver` | Receiver | no | Sends morning/evening "guilt trip" nudges (see §2). |
| `ai.blox100.services.MediaPlayerService` | Service | **yes** | Foreground `specialUse` subtype **"play media"** — focus sounds/music. |

### 1.4 Permission UX / device admin / uninstall protection

| Component | Type | Exported | Filter / notes |
|---|---|---|---|
| `ai.blox100.AccessibilityPermissionActivity` | Activity | **yes** | browsable `regainapp://accessibility_permission` |
| `ai.blox100.broadcastReceivers.RegainDeviceAdminReceiver` | Receiver | **yes** | `BIND_DEVICE_ADMIN`; actions `DEVICE_ADMIN_ENABLED`, `DEVICE_ADMIN_DISABLE_REQUESTED`, `DEVICE_ADMIN_DISABLED`; meta-data `android.app.device_admin=@0x7f160006` → `res/xml/device_admin_policies.xml` (only policy: **force-lock**). |
| `ai.blox100.feature_creator_mode.presentation.CreatorDemoToggleActivity` | Activity | no | Internal creator-demo toggle. |

### 1.5 Notifications (app's own notification receivers)

All of these are `exported=false` (triggered by explicit intents/alarms/WorkManager, not by external apps):

- `ai.blox100.broadcastReceivers.FTNotificationReceiver`
- `ai.blox100.broadcastReceivers.FreeTrialReminderNotificationReceiver`
- `ai.blox100.broadcastReceivers.OfferExpiryNotificationReceiver`
- `ai.blox100.broadcastReceivers.EducationAppNotificationReceiver`
- `ai.blox100.broadcastReceivers.GameARProgressNotificationReceiver`
- `ai.blox100.broadcastReceivers.GameARProgressNotificationDismissReceiver`
- `ai.blox100.broadcastReceivers.UsageStandingNotificationDismissReceiver`
- `ai.blox100.broadcastReceivers.FocusGuiltTripNotificationReceiver`
- `ai.blox100.broadcastReceivers.OverlayNotificationReceiver`
- `ai.blox100.broadcastReceivers.NotificationAndWidgetUpdateReceiver`
- `ai.blox100.feature_c68.presentation.freepass.PassExpiryNotificationReceiver`

### 1.6 Widgets (Glance)

All widget receivers are `APPWIDGET_UPDATE`, `exported=true`, with `android.appwidget.provider` meta-data:

| Receiver | Widget | Enabled |
|---|---|---|
| `UsageWidgetReceiverV1` | `@0x7f160016` | yes |
| `UsageWidgetReceiverSmallV1` | `@0x7f160017` | yes |
| `FocusWidgetReceiverV1` | `@0x7f160008` | yes |
| `PhoneUnlockCountWidgetReceiverV1` | `@0x7f16000f` | yes |
| `StudyGoalWidgetReceiverV1` | `@0x7f160015` | **no** |
| `RegaGoalWidgetReceiverV1` | `@0x7f160013` | **no** |
| `StudyCalendarWidgetReceiverV1` | `@0x7f160014` | **no** |
| `ProPassWidgetReceiver2x2` / `ProPassWidgetReceiver4x2` | `@0x7f160010` / `@0x7f160011` | **no** |

Supporting: `ProPassWidgetAlarmReceiver` (no), `ProPassWidgetRestoreReceiver` (no, `BOOT_COMPLETED`+`MY_PACKAGE_REPLACED`), `WidgetVisibilityProvider` (provider, authority `ai.regainapp.widget.provider`), Glance trampolines `ActionTrampolineActivity`/`InvisibleActionTrampolineActivity`, `GlanceRemoteViewsService`, `ActionCallbackBroadcastReceiver`, `UnmanagedSessionReceiver`, `MyPackageReplacedReceiver`.

### 1.7 Boot / lifecycle / reschedule receivers

| Receiver | Exported | Actions |
|---|---|---|
| `ai.blox100.broadcastReceivers.BootCompletedReceiver` | no | `BOOT_COMPLETED` |
| `ai.blox100.broadcastReceivers.AppStartReceiver` | **yes** | `MY_PACKAGE_REPLACED` |
| `ai.blox100.feature_c68.alarm.C68AlarmRestoreReceiver` | no | `BOOT_COMPLETED`, `TIME_SET`, `TIMEZONE_CHANGED`, `MY_PACKAGE_REPLACED` |
| `ai.blox100.widget.feature_pro_pass_widget.ProPassWidgetRestoreReceiver` | no | `BOOT_COMPLETED`, `MY_PACKAGE_REPLACED` |
| `androidx.work.impl.background.systemalarm.RescheduleReceiver` | no | `BOOT_COMPLETED`, `TIME_SET`, `TIMEZONE_CHANGED` (disabled by default) |

### 1.8 Sign-in / backup / payments

| Component | Type | Exported | Filter / notes |
|---|---|---|---|
| `ai.blox100.feature_user_signin.service.RestoreBackupService` | Service | no | Foreground `specialUse`; property *"Restores user backup data from cloud storage"* |
| `ai.blox100.SubscriptionActivity` | Activity | **yes** | `https://subscription.regainapp.ai`, `regainapp://subscription` |
| `com.revenuecat.purchases.ui.revenuecatui.activity.PaywallActivity`, `…customercenter.CustomerCenterActivity` | Activity | no | RevenueCat UI |
| `com.android.billingclient.api.ProxyBillingActivity`, `ProxyBillingActivityV2`, `com.revenuecat.purchases.amazon.purchasing.ProxyAmazonBillingActivity`, `com.razorpay.DeeplinkActivity` (`razorpay://ai.regainapp`) | Activity | mostly no / Deeplink yes | Billing bridges |
| `com.facebook.FacebookActivity`, `CustomTabMainActivity`, `CustomTabActivity` (`fbconnect://cct.ai.regainapp`), `FacebookInitProvider` | Activities/Provider | mixed | Meta SDK login |
| `com.google.android.gms.auth.api.signin.internal.SignInHubActivity`, `GoogleApiActivity`, `androidx.credentials.playservices.HiddenActivity`, `CredentialProviderMetadataHolder`, `RevocationBoundService` | Activities/Services | no | Google Sign-In / Credential Manager |

### 1.9 Firebase / messaging / analytics infrastructure

- `ai.blox100.services.MyFirebaseMessagingService` — Service, **exported=true**, action `com.google.firebase.MESSAGING_EVENT` (app FCM handler).
- `com.google.firebase.messaging.FirebaseMessagingService`, `FirebaseInstanceIdReceiver` (`com.google.android.c2dm.intent.RECEIVE`, `SEND` permission), `com.google.firebase.components.ComponentDiscoveryService` with registrars for **Perf, Analytics, Messaging (ktx + legacy), Remote Config (ktx + legacy), Crashlytics (ktx + legacy), Sessions, Installations (ktx), ABT, datatransport** — all directly observed.
- `com.google.firebase.provider.FirebaseInitProvider`, `com.google.android.gms.measurement.AppMeasurementService`/`JobService`/`Receiver`, `SessionLifecycleService`, datatransport `JobInfoSchedulerService`/`AlarmManagerSchedulerBroadcastReceiver`/`TransportBackendDiscovery`.
- `androidx.room.MultiInstanceInvalidationService`, WorkManager services (`SystemForegroundService`, `SystemAlarmService`, `SystemJobService`) and constraint proxy receivers.
- `androidx.startup.InitializationProvider` (×2) initializers: `EmojiCompatInitializer`, `ProcessLifecycleInitializer`, `ProfileInstallerInitializer`, `RiveInitializer`.
- `androidx.core.content.FileProvider` (`ai.regainapp.provider`), `PaymentsFileProvider`, `com.canhub.cropper.CropFileProvider`.
- `com.android.billingclient.api.*`, `androidx.profileinstaller.ProfileInstallReceiver`, `DiagnosticsReceiver`.

---

## 2. NOTIFICATION SYSTEM

### 2.1 Notification channels / categories (directly observed IDs)

| ID (exact string) | Where found | Likely purpose (inferred unless noted) |
|---|---|---|
| `fcm_fallback_notification_channel` | dex | FCM fallback channel; companion label string `fcm_fallback_notification_channel_label` and error string *"jString resource \"fcm_fallback_notification_channel_label\" is not found. Using default string channel name."* |
| `com.google.firebase.messaging.default_notification_channel_id` | dex | manifest-metadata key for FCM default channel |
| `education_app_notification_channel` | dex | Education-app notifications (`EducationAppNotificationReceiver`) |
| `explore_regain_notification_channel` | dex | "Explore Regain" promos (`"Explore Regain: Notification Shown"`) |
| `analytics_notification_channel` | dex | Analytics opt-in / analytics notification (`String #5880 : Analytics notification`) |
| `bw_notification_channel` | dex | Blocked-website (`BW Notification: Shown`) |
| `coin_reward_channel` | dex | Coin/reward notifications |
| `message_channel` | dex | Chat/group messages |
| `payment_channel` | dex | Payment/subscription |
| `restore_backup_channel` | dex | Backup restore progress — *"Notifications for backup restore progress"* |
| `AIRSHIP_CHANNEL_ID` | dex | Airship push-notifications SDK channel (SDK presence inferred from key; only this constant observed) |
| `common_google_play_services_notification_channel_name` | dex | Google Play Services default channel |
| `notification_id`, `KEY_NOTIFICATION_ID` | dex | Intent extra keys |

`res/raw/notification_channel_meta.json` (1,742,245 bytes, extracted) is a **server-provided channel metadata catalog** for the notification-blocking feature, with records shaped like:
`"app_id": "com.google.android.gm"`, `"channel_id": ""`, `"tag": "instant"`, `"show_in_setup": true`, `"whitelist": true`, `"importance": 0`, `"bypass_dnd": false`, `"group_id": null`. It is synced into Room (see §3) via API `/notification/get_all_notification_channel_meta_post`.

### 2.2 Notification triggers / receivers

- **WorkManager workers that schedule/send notifications** (exact class names from dex): `ai.blox100.workers.SendFocusGuiltTripNotificationWorker` (log *"Focus Guilt Trip Notification Worker: Scheduled"*), `ScheduleFocusGuiltTripNotificationWorker`, `DailyNotificationSendWorker`, `WeeklyNotificationSendWorker`, `ZenNotificationScheduleWorker` (*"ZenNotificationScheduleWorker.doWork started"*), `CancelNotificationWorker`, `DailyFocusScheduleWorker`, `PreloadInHouseAdVideoWorker`.
- **Service-fixing loop**: `ai.blox100.workers.CheckServiceWorker` with logs *"CheckServiceWorker: restarted, serviceConfirmed="*, *"CheckServiceWorker: error checking service"*, and config keys `SERVICE_FIXING_CHECK_INTERVAL_IN_MINUTES`, `NB_SERVICE_FIXING_CHECK_INTERVAL_IN_MINUTES`, `SERVICE_FIXING_NOTIFICATION_FREQUENCY_IN_HRS`, plus analytics *"Service Fixing: Notification Shown"* and `SERVICE_FIXING_ENABLED`, `CHECK_SERVICE_FIXING_WORKER`, `CHECK_NB_SERVICE_FIXING_WORKER`.
- **Alarms**: `C68AlarmReceiver`/`C68AlarmSnoozeReceiver`, `ZenModeAlarmReceiver`; dex shows *"GiveUpBug - Using AlarmManager for short delay ("* and *"GiveUpBug - Using WorkManager for longer delay ("* — **inferred**: short delays use `AlarmManager`, long delays use WorkManager.
- **Dismiss/update flow**: `UsageStandingNotificationDismissReceiver`, `GameARProgressNotificationDismissReceiver`; DB/log evidence *"UPDATE notification_meta_data SET is_dismissed = 0"*, `n.is_dismissed = 0`, `markNotificationAsDismissed`, `markListOfNotificationAsDismissed`, `OnNotificationAsDismissed`, `OnGroupedNotificationAsDismissed`. Dismiss actions include `markListOfNotificationAsDismissed=`, `OnNotificationAsDismissed(notificationMetaDataWithTag=`.

### 2.3 Notification copy found (exact quotes)

**Focus guilt-trip notifications** — `res/raw/focus_guilt_trip_notifications.json` contains 40 records (20 `"time": "Morning"`, ids 1–20; 20 `"time": "Evening"`, ids 21–40) each with `title`, `subtitle`, `rega_emotion`. Examples (direct):
- *"Rise and Regain! ☀️"* / *"A new day is here. Let's make it your most productive one yet."* (`rega_emotion: Excited`)
- *"Today's Potential: 100%"* / *"Tap to unlock it with your first 30 minutes of deep work."*
- *"Swap Scrolling for Success"* / *"Trade 25 minutes of social media for 25 minutes of focus."*
- Evening: *"Your To-Do List is Staring... 👀"* / *"Let's give it one less thing to stare at."*
- *"I'm Not Mad, Just Disappointed..."* / *"...that we didn't get to focus together! Still time to fix that."*
- *"You vs. The Day: Final Round 🥊"* / *"Land a knockout punch. Just 1 focus session today."*
- Emotions observed: `Excited`, `Point finger`, `Folded hands`, `Staring`, `Request`, `Begging`.

**Other user-facing notification strings (res_strings, exact):**
- `String #7022 : Focus session ended`
- `String #7023 : Focus session ended abruptly due to missing permission`
- `String #9756 : Your weekly report is ready!`
- `String #6410 : Oops! This special offer has expired.`
- `String #8311 : Your focus wizard offer`
- `String #6513 : Congratulations! This is a big win for the day. LetΓÇÖs keep the streak going!`
- `String #4023 : %d new notification` / `#4024 : %d new notifications`
- `String #5849 : All notifications are allowed till %1$s`
- `String #5880 : Analytics notification`
- `String #6065 : This is blocked because you turned on Uninstall Protection`
- `String #6067 : Reels are Blocked!`, `#6075 : Shorts are Blocked!`, `#6078 : Snaps are Blocked!`
- `String #6094 : Blocked Notification Example`
- Layouts dedicated to notification UI: `res/layout/ft_notification_collapsed.xml`, `ft_notification_expanded.xml`, `free_trial_reminder_notification_collapsed.xml`, `free_trial_reminder_notification_expanded.xml`, `offer_notification_collapsed.xml`, `offer_notification_expanded.xml`.

**Notification analytics events (dex):** `BL: Permission Notification Shown`, `BW Notification: Shown`, `Service Fixing: Notification Shown`, `Explore Regain: Notification Shown`, `Invite Accepted: Notification Shown`, `Offer Countdown: Notification Shown`, `Pro Pass: Expiry Notification Shown`, `Education App FT Notification: Shown`, `Free Trial Reminder: Notification Shown`, `Weekly Report: Nudge Notification Shown`, `FT: Session Completed Notification Shown`, `Subscription: Expired Notification Shown`, `Group Invite Accepted: Notification Shown`, `Notification for Weekly Impact Card: Shown`, `Evening Focus Guilt Trip Notification: Shown`, `Morning Focus Guilt Trip Notification: Shown`, `FT: Notification Shown`, `Add Reminder Notification: Shown`.

### 2.4 Full-screen intent usage

- Manifest permission: `android.permission.USE_FULL_SCREEN_INTENT`.
- Settings deep-link observed: `android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT`.
- Candidate full-screen targets (inferred from flags): `C68AlarmActivity` (`showWhenLocked`/`turnScreenOn`), `FTOverlayActivity` (launchMode 1), `OverlayActivity*` family; analytics events `FULL_SCREEN_AD_SHOWN`, `FULL_SCREEN_AD_IMPRESSION`, `FULL_SCREEN_AD_CLICKED`, `FULL_SCREEN_AD_CLOSED`, `FULL_SCREEN_AD_PAID`, `FULL_SCREEN_AD_LOAD_FAILED`, `FULL_SCREEN_AD_PRELOAD_STARTED/STOPPED/SUCCESS/EXHAUSTED` — these last ones are **in-house full-screen ads**, not necessarily full-screen-intent notifications. I could not confirm a literal `setFullScreenIntent(...)` call from strings alone.

---

## 3. DATA LAYER

### 3.1 Room databases (exact `*_Impl` class names from dex)

```
Lai/blox100/data/database/AppUsageStatsDatabase_Impl
Lai/blox100/core/data/data_source/FileDownloadDatabase_Impl
Lai/blox100/core/data/data_source/FeatureStatusDatabase_Impl
Lai/regainapp/cache/data/data_source/ResponseCacheDatabase_Impl
Lai/blox100/core_analytics/data/data_source/AnalyticsDatabase_Impl
Lai/blox100/feature_zen_mode/data/data_source/ZenModeDatabase_Impl
Lai/blox100/data/database/userPreference/UserPreferenceDatabase_Impl
Lai/blox100/feature_app_limit/data/data_source/AppLimitDatabase_Impl
Lai/blox100/feature_focus_timer/data/data_source/FocusTimerDatabase_Impl
Lai/blox100/feature_invite_flow/data/data_source/InviteFlowDatabase_Impl
Lai/blox100/feature_app_usage_stats/data/data_source/AppUsageDatabase_Impl
Lai/blox100/feature_network_logs/data/data_source/NetworkLogsDatabase_Impl
Lai/blox100/feature_block_website/data/data_source/BlockWebsiteDatabase_Impl
Lai/blox100/feature_distracting_apps/data/data_source/DistractingAppsDatabase_Impl
Lai/blox100/feature_notification_batching/data/data_source/NotificationBatchingDatabase_Impl
Lai/blox100/feature_phone_lock_unlock_counter/data/data_source/PhoneLockUnlockEventDatabase_Impl
androidx/work/impl/WorkDatabase_Impl
```

**inferred** DB filenames follow the class name (e.g. `app_usage_database`, `focus_timer_database`) — one string `pm_database_to_app_usage_database` confirms at least a `pm_database` → `app_usage_database` migration.

### 3.2 Tables (exact `CREATE TABLE` statements from dex, abridged to names + columns)

- `focus_timer_session` (`session_id`, `duration_in_millis`, `start_time`, `is_locked_in`, `zen_mode_config_id`, `tag_id`, `is_launcher_blocked`, …), `focus_timer_session_stats` (`session_id`, `focus_date`, `focus_time_in_millis`, `start_time`, `end_time`), `focus_timer_session_app_usage`, `focus_timer_session_distracting_app_usage`, `focus_timer_config` (`id`, `last_timer_duration_in_millis`, `last_selected_music`, `last_selected_mode`, `default_tag_id`, `is_launcher_blocked`), `focus_timer_allowed_apps`, `focus_timer_app_restrictions`, `focus_timer_events`, plus `_new`/`_temp` variants used in migrations.
- `zen_mode_config` (`id`, `name`, `color_hex_value`, `emoji_string`, `start_time_in_mins`), `zen_mode_day_wise`.
- `notification_channel_meta_data` (`id`, `app_id`, `channel_id`, `channel_name`, `tag`, `show_in_setup`, `whitelist`, `importance`, `bypass_dnd`, `deleted`, `group_id`), unique index `index_notification_channel_meta_data_app_id_channel_id`.
- `notification_meta_data` / `notification_meta_data_new` (`key`, `id`, `ranking`, `title`, `text`, `expanded_text`, `category`, `large_icon`, `package_name`, `post_time`, `channel_id`, `tag`, `uid`, `user`, `group_id`, `group_key`, `sub_text`, `is_dismissed`).
- `notification_history_data` (`app_id`, `channel_id`, `key`, `title`, `post_time`), `notification_current_tag_data`, `notification_user_tag_data`, `focus_guilt_trip_notification` (`id`, `title`, `subtitle`, `time`, `rega_emotion`, `shown_count`).
- Productive mode: `productive_mode_events`, `productive_mode_app_usage`, `productive_mode_allowed_key_words`, `productive_mode_channel_meta_data`, `pm_allowed_websites`, `pm_whitelisted_keywords`, `pm_channel_event_data`, `pm_yt_decider_data`.
- Usage/stats: `installed_apps_meta`, `new_installed_apps_meta` (`uninstalled_at`, `is_installed`), `app_usage` family, `user_total_usage` (`total_usage_date`, `phone_total_usage_in_mins`, `phone_total_distracting_usage_in_mins`), `phone_lock_unlock_event` (`event_timestamp`, `event_type`, `event_date`), `website_meta_data`.
- Social/groups: `group_category`, `group_meta`, `group_meta_new`, `group_member_preferences`, `group_nudge`, `group_reaction`, `pending_invites`, `suggested_groups`, `user_joined_groups`.
- Preferences KV store: `user_pref_boolean`(`user_pref_key`,`value`), `user_pref_long`, `user_pref_string` — with queries `SELECT * FROM user_pref_boolean WHERE user_pref_key = ?` etc.; model classes `ai.blox100.core.domain.model.UserPrefBoolean/Long/String`.
- Other: `game_reward`, `ft_user_tag`, `study_stamp`, `music_file_last_played`, `network_logs`, `permission_logs` (`permission_type`, `asked_at`), `user_properties`, `migration_status`, `user_selected_launcher` (`package_name`, `activity_class_name`), `restoreBeforeRegainUsageTable`, `restoreFTAppRestrictionsTable`, `restoreBlockedDomainDetailsTable`, `restoreBlockedWebsiteConfigTable`, `restoreAppInstallationHistoryTable`, `restoreFocusTimerSessionStatsTable`, `restoreProductiveModeEventDataTable`, `restoreFocusScheduleDeleteEntryTable`.
- SDK-owned: WorkManager (`WorkerSpec`, `WorkSpec`, etc.), Firebase Measurement (`apps`, `events`, `user_attributes`, `audience_filter_values`, …), datatransport (`transport_contexts`, `events`, `event_payloads`), Google Play billing.

### 3.3 DAOs (exact field names from dex)

`aiCoachDao`, `analyticsEventDao`, `appUsageDao`, `blockWebsiteDao`, `focusTimerDao`, `focusTimerZenModeDao`, `groupInviteCountDao`, `groupInviteRewardsDao`, `groupInviteSuccessfulMappingDao`, `groupMemberPreferenceDao`, `inviteLinkDao`, `inviteSuccessfulMappingDao`, `notificationBatchingDao`, `pendingInviteDao`, `permissionLogsDao`, `productiveModeDao`.

Observed DAO/query method names (exact): `getAllNotificationChannelData`, `getNotificationChannelNameList`, `syncNotificationChannelMetaFromServerToDb`, `updateAdminNotificationChannelTagInServer`, `updateNotificationChannelChannelNameInServer`, `markNotificationAsDismissed`, `markListOfNotificationAsDismissed`, `restoreBeforeRegainUsageTable`, `restoreFTAppRestrictionsTable`, `restoreDistractingAppUsageTable`, `restoreBlockedDomainDetailsTable`, `restoreBlockedWebsiteConfigTable`, `restoreAppInstallationHistoryTable`, `restoreFocusTimerSessionStatsTable`, `restoreProductiveModeEventDataTable`, `restoreFocusScheduleDeleteEntryTable`, `updateFTConfigIsUninstallBlocked`, `updateFTSessionIsUninstallBlocked`, `startBackupWorker`.

### 3.4 SharedPreferences / DataStore keys

- **Encrypted prefs**: `secure_prefs`, `secure_prefs.xml`, `secure_prefs.xml.bak`, `secure_prefs_fallback`, `encryptedSharedPreferencesHelper`; keyset `__androidx_security_crypto_encrypted_prefs_key_keyset__`. `secure_prefs.xml` is explicitly **excluded from backup** in both `res/xml/backup_rules.xml` and `res/xml/data_extraction_rules.xml` (`domain="sharedpref"`, `path="secure_prefs.xml"`).
- **DataStore**: `dataStore`, `appManagerDataStore`, `getAppManagerDataStore(Landroid/content/Context;)Landroidx/datastore/core/DataStore;`, `getDataStore(...)`, `preferences_pb` (extension check: *"does not match required extension for Preferences file: preferences_pb"*).
- **Onboarding / app keys (from Static_Recon + confirmed here)**: `onboarding_done_key`, `onboarding_paywall_seen`, `onboarding_variant`, `onboarding_schedule`, `onboarding_schedule_step`, `ONBOARDING_PERMISSIONS`, `ONBOARDING_DONE`, `ONBOARDING_SKIPPED`, `ONBOARDING_FLOW_VARIANT`, `onboardingReviewInfoCache`, `firebaseRemoteConfigLastFetchTimestampMs`.
- **Other observed keys**: `com.revenuecat.purchases.app_user_id`, `mixpanelDistinctId`, `posthogUserId`, `vivo_uninstall_protection_reset_at`, `current_default_launcher_class_name`, `current_default_launcher_package_name`, `KEY_NOTIFICATION_ID`, `KEY_LAUNCH_INTENT`, `KEY_FOREGROUND_SERVICE_TYPE`, `CHECK_APP_INTERVAL_IN_MS`, `AIRSHIP_CHANNEL_ID`.
- **SDK prefs**: RevenueCat `SharedPreferencesManager`, Facebook `AccessTokenManager.SharedPreferences`, `com.facebook.appevents.UserDataStore.userData`/`internalUserData`, `RevenueCatBackupAgent`.

### 3.5 Backup / restore mechanism

- Foreground service `ai.blox100.feature_user_signin.service.RestoreBackupService` (*"Restores user backup data from cloud storage"*).
- API endpoints (exact): `/auth/backup/save`, `/auth/backup/restore`, `/auth/backup/migrate`, `/auth/backup/delete`, `/auth/backup/get_linked_device_ids_meta`, `/auth/get_protected_user_data`.
- Workers: `BackupDBUseCases(startBackupWorker=...)`, `BackupDBWorker`, `DailyUserSettingsBackupWorker` (*"Daily User Settings Backup Worker: Execution"*), `startOnDemandBackupWorker`. Logs: *"BackupDBWorker Failed to upload backup file"*, *"RevenueCatBackupAgent: Initiating backup"*, *"Starting deletion of user and backup data"*.
- Restore UI/data classes: `BackupAvailabilityResponse(backupExists=`, `RestoreAccountData(backupRestoreArgs=`, `UseCurrentSettings(backupRestoreArgs=`, `migrate_and_restore_backup_screen`, *"Exception during restore process: "*, *"to backup file "*.
- **inferred**: full backup/restore is account-bound (Google sign-in), stored in the app's own cloud backend, with Room tables restored table-by-table; RevenueCat purchase entitlement has a separate `RevenueCatBackupAgent`.

---

## 4. NETWORK / ANALYTICS

### 4.1 Hosts (exact, from dex URL extraction)

Own backend: `api.regainapp.ai`, `staging.regainapp.ai`, `puraa.regainapp.ai` (assets: group images, alarm videos, group themes, pro-benefit lotties), `link.regainapp.ai` (deep-link host used throughout), `join.regainapp.ai`, `invite.regainapp.ai`, `feedback.regainapp.ai`, `staging-feedback.regainapp.xyz`, `otel.regainapp.ai/v1/traces` (OpenTelemetry traces).

Third-party: `api.revenuecat.com`, `api-paywalls.revenuecat.com`, `api-diagnostics.revenuecat.com`, `api.razorpay.com`, `cdn.razorpay.com`, `butler.razorpay.com`, `lumberjack.razorpay.com`, `lumberjack-metrics.razorpay.com`, `api-production.8-lives-cat.io` (AIRSHIP push), `firebaseremoteconfig.googleapis.com`, `firebaseremoteconfigrealtime.googleapis.com`, `firebaseinstallations.googleapis.com`, `firebase-settings.crashlytics.com`, `app-measurement.com`, `pagead2.googlesyndication.com`, `www.googleadservices.com`, `approvals-api.getsimpl.com`, `www.youtube.com`, `graph.`/`graph-video.` (Facebook), `accounts.google.com`, `www.googleapis.com`.

### 4.2 API paths (exact)

Auth/backend: `/auth/user/upload-profile-picture`, `/auth/auth/get_user_first_seen_time`, `/auth/auth/get_user_first_seen_app_version_with_auth`, `/auth/user/get_user_available_themes_without_auth_v1`, `/auth/check_and_migrate_google_account`, `/auth/user/get-google-info-preferences`, `/auth/user/update-google-info-preferences`, `/auth/google_sign_in`, `/auth/refresh_token`, `/auth/get_protected_user_data`, `/auth/auth/experiment/enroll`, `/auth/backup/{save,restore,migrate,delete,get_linked_device_ids_meta}`, `/api/feedback/rating_intent`, `/notification/insert_user_notification_tag`, `/notification/get_all_notification_channel_meta_post`, `/api/feedback/rating_intent`, `event_screenshots` (upload path).
RevenueCat: `/v1/subscribers/%s`, `/v1/subscribers/identify`, `/v1/subscribers/%s/{virtual_currencies,offerings,attributes,alias}`, `/v1/subscribers/redeem_purchase`, `/v1/receipts`, `/v1/receipts/amazon/%s/%s`, `/v1/checkout/build/`, `/v1/checkout/public`, `/v1/customercenter/%s`, `/v1/events`, `/v1/diagnostics`, `/v1/preferences?key_id=`, `/v1/product_entitlement_mapping`, `/rcbilling/v1/subscribers/%s/products?id=%s`.
Razorpay: `/v1/payments/`, `/v1/payments/create/ajax`, `/v1/gateway/wallet_amazonpay/callback/ajax`, `/v1/settings`, `/v2/settings/sdk`, `/v1/track`, `/butler/v1/settings`.

### 4.3 SDKs present (direct evidence)

| SDK | Evidence |
|---|---|
| Firebase Analytics, Perf, Crashlytics, Remote Config (+Realtime), Cloud Messaging, Installations, Sessions, ABT | ComponentDiscoveryService registrars (listed §1.9), `com.google.firebase.*` classes, hosts above |
| Google Ads / AdMob | `com.google.android.gms.permission.AD_ID`, `ACCESS_ADSERVICES_*` permissions, `pagead2.googlesyndication.com`, ad events `FULL_SCREEN_AD_*`, `IN_HOUSE_ADS_CONFIG`, in-house ad videos |
| PostHog | `com/posthog/internal/FeatureFlag`, `PostHogDecideResponse`, `PostHogRemoteConfigResponse`, `posthogUserId`, session-replay classes `RR*` (RREvent, RRFullSnapshotEvent, RRMutatedNode, …) |
| Mixpanel | `mixpanelDistinctId`, `MIXPANEL_OPT_IN_CUTOFF_VERSION_CODE`, `opt_in_mixpanel_for_existing_users_v1`, `is_eligible_for_mixpanel_tracking_decided` |
| Segment | `com/segment/analytics/kotlin/core/{TrackEvent,ScreenEvent,IdentifyEvent,AliasEvent,GroupEvent,Settings,HTTPException,RemoteMetric}`, `SegmentStartupQueue queueing event`, `autoAddSegmentDestination=` |
| OpenTelemetry | `otel.regainapp.ai/v1/traces`, `io/opentelemetry/api/incubator/trace/ExtendedTracer`, `OTEL_CLIENT_EXPORT_ENABLED` |
| RevenueCat | Activities, endpoints, `RevenueCatBackupAgent`, `com.revenuecat.purchases.*` |
| Razorpay | Deeplink activity, endpoints, `rzp_config_customui.json`, `otpelf.js` |
| Google Billing + Amazon IAP (via RevenueCat) | `ProxyBillingActivity*`, `com/amazon/device/iap/model/*` |
| Meta/Facebook SDK | Activities/providers/receivers, `fbconnect://cct.ai.regainapp` |
| Airship | `AIRSHIP_CHANNEL_ID`, `api-production.8-lives-cat.io` (**inferred** push SDK) |
| Google Play Games / Sign-In / Credential Manager | `com.google.android.gms.auth.*`, `www.googleapis.com/auth/games[_lite]`, `HiddenActivity`, play-services classes |
| Rive, Glance, WorkManager, Room, Coil/Cropper, Lottie | startup initializers / activities / raw assets |

### 4.4 Analytics event taxonomy (grouped, representative exact names)

The DEX contains ~1,100 uppercase event-like tokens. Grouped by feature (all direct strings):

- **Onboarding/AB variants**: `USER_PROPERTY_ONBOARDING_VARIANT`, `USER_PROPERTY_OB_FLOW_VARIANT`, `USER_PROPERTY_SHORT_ONBOARDING_VARIANT_V1`, `USER_PROPERTY_C68_ONBOARDING_VARIANT_V1`, `USER_PROPERTY_OB_EXAM_STORY_VARIANT_V1..V4`, `USER_PROPERTY_OB_OFFER_SPIN_VARIANT_V1..V6`, `USER_PROPERTY_OB_PAYWALL_HERO_VARIANT_V1/V2`, `USER_PROPERTY_OB_PERMISSION_FLOW_VARIANT_V1`, `USER_PROPERTY_OB_SKIP_COMMITMENT_VARIANT_V1`, `ONBOARDING_SKIPPED`, `ONBOARDING_DONE`, `USER_PROPERTY_EXPERIMENT_VARIANT`.
- **Focus timer**: `FOCUS_MODE_TURN_OFF_SCHEDULE_CTA`, `FOCUS_MODE_TURNED_OFF_SCHEDULE`, `FT_BLOCK_UNINSTALL_TURN_OFF_TRIED`, `FT_DISABLE_END_BUTTON_DIALOG_SHOWN`, `FT_END_TIMER_DISABLE_END_BUTTON_CLICKED`, `FT_BLOCK_LAUNCHER_*`, `FOCUS_SESSION_*`, `Build Consistency`, `Ultra Focus` family.
- **Blocking**: `BLOCK_SHORTS_TURN_OFF_DIALOG_SHOWN`, `BLOCK_FEATURE_PERMISSION_MISSING`, `BW_TURN_OFF_BOTTOM_SHEET_SHOWN`, `BLOCK_WEBSITE_STRICT_MODE_ENABLED`, `BLOCK_SHORTS_STRICT_MODE_ENABLED`, `WR_BLOCK_NOTIFICATION_NUDGE_CLICKED`.
- **Paywall/subscription/pricing**: `SUBSCRIPTION_PAYWALL_*` (OPENED/RETURNED/CLOSE_REVEALED/NAVIGATE_TO_SIGNIN), `PAYWALL_*`, `OFFER_*`, `USER_PROPERTY_PRICE_HALF_VARIANT_V1`, `USER_PROPERTY_PRICE_2X_VARIANT_V1`, `USER_PROPERTY_C73_PRICING_VARIANT_V1`, `PAY_ONCE_FALLBACK_*`, `GIFT_LUCK`/`MONEY_BACK_GUARANTEE` variants.
- **Groups/social**: `GROUP_INVITE_*`, `INVITE_ACCEPTED*`, `USER_REACTIONS*`, `CREATOR_REWARDS_*`, `C68_FOCUS_EXPERIENCE_X_PRO_FEATURES_ON_PAYWALL`.
- **Permissions**: `ACCESSIBILITY_PERMISSION_GRANTED`, `MIUI_AUTOSTART_PERMISSION_ALLOW_CLICKED`, `OB_AUTOSTART_PERMISSION_DIALOG_SHOWN`, permission_logs table.
- **Notifications**: events listed in §2.3.
- **Screenshot analytics**: `event-screenshot-upload-periodic`, `event-screenshot-upload-immediate`, `event_screenshots`, class `AnalyticsScreenshotPreviewActivity` (*"Failed to capture or queue screenshot"*, *"Failed to persist screenshot preview"*).

---

## 5. FEATURE FLAGS / REMOTE CONFIG

Two systems observed: **Firebase Remote Config** (`firebaseRemoteConfig`, `getRemoteConfigValue`, `getRemoteConfigValueOrDefault`, `REMOTE_CONFIG_FETCH_INTERVAL_IN_SECS`, `APP_INIT_REMOTE_CONFIG_INITIALIZED`, `REMOTE_CONFIG_FETCH`, `firebaseRemoteConfigLastFetchTimestampMs`) and **PostHog FeatureFlags** (`com/posthog/internal/FeatureFlag`, `featureFlags`, `featureFlagPayloads`, `getFeatureFlags`, `getHasFeatureFlags`). Experiment enrollment endpoint: `/auth/auth/experiment/enroll`.

> The `res_strings.txt` dump contains **no** feature-flag definitions/descriptions — every "flag" occurrence there is a country-flag drawable (`res/drawable/flag_*.png`) or a translated "try/experiment" string. Flag *names* below are from DEX strings; **descriptions are inferred from the names** and are labelled as such. I did not find a description block, so I cannot quote one.

### 5.1 Onboarding / experiment variant overrides
`ONBOARDING_FLOW_VARIANT`, `SHORT_ONBOARDING_OVERRIDE_V1`, `C68_ONBOARDING_OVERRIDE_V1`, `OB_PERMISSION_FLOW_OVERRIDE_V1`, `OB_PERMISSION_TRUST_OVERRIDE_V1`, `OB_EXAM_SEARCH_OVERRIDE_V1`, `OB_EXAM_STORY_OVERRIDE_V1..V4`, `OB_EXAM_STORY_ENABLED_V1`/`V3_ENABLED`, `OB_EXAM_STORY_VOICE_ENABLED_V1`, `OB_BOOK_STORY_ENABLED_V1`, `OB_EXIT_VOICE_OVERRIDE_V1`, `OB_REGA_VOICE_OVERRIDE_V1`, `OB_REGA_WIDGET_OVERRIDE_V1`, `OB_AFTER_FOCUS_NUDGE_OVERRIDE_V1`, `OB_PAYWALL_HERO_OVERRIDE_V1/V2`, `OB_SKIP_COMMITMENT_OVERRIDE_V1`, `OB_SCHEDULE_AND_NUDGE_ENABLED_V1`, `REINSTALL_ONBOARDING_ENABLED_V1`, `REINSTALL_WELCOME_BACK_FORCE_V1`, `SKIP_PERMISSION_ENABLED`, `FORCE_FT_ONBOARDING`, `FORCE_TEST_AS_NEW_USER`, `USER_PROPERTY_OB_FLOW_VARIANT`, `USER_PROPERTY_INTRO_VARIANT`.

### 5.2 Paywall / pricing / offers
`FORCE_THREE_CARD_PAYWALL_VARIANT`, `FORCE_WELCOME_OFFER_FLOW_VARIANT`, `FORCE_BACK_OFFER_FLOW_VARIANT`, `FORCE_MONTHLY_BACK_PRESS_OFFER`, `FORCE_BACK_PRESS_OFFER`, `FORCE_MAKE_SCHEDULES_PRO_VARIANT`, `FORCE_POMODORO_FIRST_VARIANT`, `FORCE_PRICE_2X_VARIANT`, `FORCE_PRICE_HALF_VARIANT`, `FORCE_NEW_PRICING_UI`, `FORCE_PAY_WITH_PLAYSTORE`, `FORCE_OFFERINGS_FETCHING_NETWORK`, `FORCE_SUBSCRIPTION_INFO_SCREEN`, `FORCE_ASK_PARENT_TO_PAY_VARIANT`, `FORCE_FOCUS_OFFER_FLOW_VARIANT`, `FORCE_LUCKY_DRAW`, `FORCE_C40`, `PAYWALL_HERO_V2_ENABLED_V1`, `PAYWALL_IMAGE_TOP_ENABLED_V1`, `PAY_ONCE_FALLBACK_ENABLED_V1`, `PRO_SHEET_COPY_TOP_ENABLED_V1`, `OFFER_POLICY_ENABLED_V1`, `OFFER_YEARLY_ONLY_ENABLED_V1`, `SHOW_PRICING_UI_EXPERIMENT_V4`, `C73_PRICING_ENABLED_V1`, `C66_PRICING_OVERRIDE`, `CHECKOUT_WEBVIEW_URL_OVERRIDE`, `CUSTOM_UI_WEBVIEW_URL_OVERRIDE`, `PART_OF_OFFER_PRICE_EXPERIMENT`, `PART_OF_PROVIDER_EXPERIMENT`, `PART_OF_UPI_INTENT_EXPERIMENT`, `PRICING_EXPERIMENT_ENROLLED`, `COHORT_THREE_CARD_X_BLOCKED_APPS`, `USER_TIER_VARIANT`, `USER_PROPERTY_USER_TIER_VARIANT`.

### 5.3 Feature enable/disable & gating
`SERVICE_FIXING_ENABLED`, `NOTIFICATION_BATCHING_ENABLED`, `ANALYTICS_NOTIFICATION_ENABLED`, `APP_LIMIT_OVERLAY_WINDOW_ENABLED`, `BLOCKED_APPS_EXPERIMENT_OVERRIDE`, `BLOCK_SHORTS_STRICT_MODE_ENABLED`, `BLOCK_WEBSITES_LIMIT_ENABLED_V1`, `STUDY_CHANNELS_LIMIT_ENABLED_V1`, `FT_BLOCK_LAUNCHER_ENABLED`, `FT_BLOCK_NOTIFICATIONS_ENABLED`, `FT_BUBBLE_ENABLED`, `FREE_TRIAL_EXPERIMENT`, `FOCUS_TIMER_REVENUE_EXPERIMENT`, `GIFT_FLOW_EXPERIMENT`, `REFERRAL_EXPERIMENT`, `PG_EXPERIMENT`, `CONTROL_AA_EXPERIMENT(_V1)`, `C68_EXPERIMENT_EXPOSURE`, `C69_GIFT_LOTTERY_EXPERIMENT(_V1)`, `IN_HOUSE_ADS_CONFIG`, `NB_KEY_LEVEL_TAGGING_CONFIG`, `PAUSE_ENABLED`, `REGA_SOUND_ENABLED`, `IS_MAGIC_ENABLED`, `IS_LR_WAIT_TIME_ENABLED`, `IS_VIBRATION_ENABLED_ON_OVERLAY`, `OTEL_CLIENT_EXPORT_ENABLED`, `RATING_INTENT_SHEET_ENABLED_V1`, `RATING_ASK_ONBOARDING_ENABLED_V1`, `RATING_INTENT_FORCE_NEXT`, `MIXPANEL_OPT_IN_CUTOFF_VERSION_CODE`, `PREMIUM_ASSETS_CUTOFF_VERSION_CODE`, `FOCUS_SCHEDULE_PRO_CUTOFF_VERSION_CODE`, `BLOCK_LAUNCHER_AS_PRO_CUTOFF_VERSION_CODE`, `USER_FIRST_SEEN_APP_VERSION_CODE`, `FIRST_SEEN_APP_VERSION_CODE_MIGRATION`, `REGA_SOUND_ENABLED`, `SKIP_PERMISSION_ENABLED`.

### 5.4 Timing / threshold / remote-config tuning
`REMOTE_CONFIG_FETCH_INTERVAL_IN_SECS`, `SERVICE_FIXING_CHECK_INTERVAL_IN_MINUTES`, `NB_SERVICE_FIXING_CHECK_INTERVAL_IN_MINUTES`, `SERVICE_FIXING_NOTIFICATION_FREQUENCY_IN_HRS`, `CHECK_APP_INTERVAL_IN_MS`, `FT_INACTIVITY_THRESHOLD_HOURS`, `LAUNCHER_PERMISSION_THRESHOLD_COUNT`, `LAUNCHER_PERMISSION_TIME_THRESHOLD_IN_MILLIS`, `DOOM_SCROLL_THRESHOLD`, `EVENT_THRESHOLD`, `MASK_INCREASE_THRESHOLD`, `MASK_DECREASE_THRESHOLD`, `AI_COACH_USAGE_BUCKET_HIGH/LOW`, `COUNTRY_CODE_OVERRIDE_TEST`, `OVERRIDE`/`MASTER_OVERRIDE`/`ALWAYS_OVERRIDE`/`EVENT_OVERRIDE`/`CONTROL_SETTINGS_OVERRIDE`, `FALLBACK_CONFIG_URL`, `PRIMARY_CONFIG_URL`, `DEFAULT_CONFIG_ID`, `CAPTURE_CONFIG_ID_KEY`, `READ_DEVICE_CONFIG`, `DEBUG_ENABLED`, `feature_flags.verbose_logging.enabled`.

---

## 6. PERMISSION-DRIVEN BEHAVIOUR

Declared permissions (direct from manifest): `PACKAGE_USAGE_STATS`, `USE_EXACT_ALARM`, `SCHEDULE_EXACT_ALARM` (maxSdk 32), `SYSTEM_ALERT_WINDOW`, `CAMERA` (+ optional features), `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`, `QUERY_ALL_PACKAGES`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `USE_FULL_SCREEN_INTENT`, `FOREGROUND_SERVICE{,_MEDIA_PLAYBACK,_SPECIAL_USE}`, `INTERNET`, `ACCESS_NETWORK_STATE`, `VIBRATE`, `WAKE_LOCK`, AD_ID/ADSERVICES_*, `WRITE/READ_EXTERNAL_STORAGE`, `com.android.vending.BILLING`, GMS c2dm/install-referrer, `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`, `READ_BASIC_PHONE_STATE`.

| Permission | Code-side component(s) | Observed evidence |
|---|---|---|
| **Accessibility** | `ai.blox100.services.MyMonitorInAppBlockService` (`BIND_ACCESSIBILITY_SERVICE`, meta `@0x7f160001`) | config: `description=@0x7f13002c`, `settingsActivity=ai.blox100.HomePageActivity`, `accessibilityEventTypes=0xffffffff` (all events), `feedbackType=0x1`, `notificationTimeout=500`, `accessibilityFlags=0x53`, `canRetrieveWindowContent=true`. UX: `AccessibilityPermissionActivity` (`regainapp://accessibility_permission`); copy *"Enable Accessibility Permission"*, service desc *"Regain requires access to accessibility data to know whether you open a specific page within an app & block it for you."*; OEM animations `accessibility_permission_{redmi,samsung}.lottie`, `xiaomi_display_over_other_apps.lottie`. |
| **Usage Stats** | `MyMonitorService` + usage DB/workers | *"To find your distracting apps, we need usage access."*; `AppUsageStatsDatabase`, `DailyUsageSaveToDbWorker`, `usage access` rationale. |
| **Overlay** | `OverlayActivity*`, `PMTagOverlayActivity`, `FTOverlayService`, `PMFloatingButtonService`, `ActiveBlocksFloatingButtonService` | *"Blocking distracting apps requires permission to display over other apps."*; `SYSTEM_ALERT_WINDOW`; events `FLOATING_WINDOW_PROTECTION_BLOCKED`, *"Floating window for this app is blocked"*, `OB 11: MIUI Overlay Permission CTA`. |
| **Device Admin** | `RegainDeviceAdminReceiver` (`BIND_DEVICE_ADMIN`, policy = **force-lock** only) | *"To turn on uninstall protection, we need device admin access."*; *"UninstallProtectionController device admin permission removed"*, *"Strict Focus session active - keeping device admin permission for now"*, *"Removing device admin permission (hydrated=true, isPro=false)"*, *"Device admin is not active, nothing to remove"*; `NavigateToDeviceAdminPermissionBS`, `android.app.action.ADD_DEVICE_ADMIN`. |
| **Notification Listener** | `ai.blox100.NotificationListener` (`BIND_NOTIFICATION_LISTENER_SERVICE`) | *"Allow notification access to block your notifications"*, *"Block Distracting Notifications"*, `notification_channel_meta.json`, `notification_meta_data` tables, `NB_KEY_LEVEL_TAGGING_CONFIG`. |
| **Battery / background** | `MyMonitorService`, `CheckServiceWorker`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | *"To keep the focus timer running, we need background access."*; OpenAutoStart/DontKillMyApp flows. |
| **Boot / exact alarms** | `BootCompletedReceiver`, `C68AlarmRestoreReceiver`, `ZenModeAlarmReceiver`, `ProPassWidgetRestoreReceiver`, `AppStartReceiver` | actions in §1.7; `USE_EXACT_ALARM`/`SCHEDULE_EXACT_ALARM`; AlarmManager/WorkManager split logs. |
| **Camera / storage / phone state** | Cropper, FileProviders, `READ_BASIC_PHONE_STATE` (phone lock/unlock counter) | `CropImageActivity`, `PhoneUnlockCountWidgetReceiverV1`, `phone_lock_unlock_event` table. |
| **Post notifications / full-screen intent** | all notification receivers, `USE_FULL_SCREEN_INTENT` | §2. |

---

## 7. ANTI-DETECTION / PERSISTENCE

1. **Boot & package-replace restarts** (manifest, direct): `BootCompletedReceiver` (`BOOT_COMPLETED`), `C68AlarmRestoreReceiver` (`BOOT_COMPLETED`, `TIME_SET`, `TIMEZONE_CHANGED`, `MY_PACKAGE_REPLACED`), `ZenModeAlarmReceiver` (`BOOT_COMPLETED`), `ProPassWidgetRestoreReceiver` (`BOOT_COMPLETED`,`MY_PACKAGE_REPLACED`), `AppStartReceiver` (`MY_PACKAGE_REPLACED`, **exported=true**), Glance `MyPackageReplacedReceiver`, WorkManager `RescheduleReceiver`.
   - WorkManager FGS rationale string (exact): *"Regain uses a short-lived WorkManager foreground worker at boot/app-upgrade to safely bring back the usage-monitoring service without violating Android's foreground-service start restrictions."*

2. **Foreground services with `stopWithTask=false`**: `MyMonitorService`, `FTOverlayService`, `PMFloatingButtonService`, `ActiveBlocksFloatingButtonService`, `FocusTimerNotificationService`, `MediaPlayerService` — all declared with `android:stopWithTask="false"` and `foregroundServiceType=0x40000000` (specialUse). **inferred**: survives task swipe / keeps monitoring alive.

3. **Service-fixing watchdog**: `ai.blox100.workers.CheckServiceWorker`; strings *"CheckServiceWorker: restarted, serviceConfirmed="*, *"CheckServiceWorker: error checking service"*, `SERVICE_FIXING_ENABLED`, `SERVICE_FIXING_CHECK_INTERVAL_IN_MINUTES`, `SERVICE_FIXING_NOTIFICATION_FREQUENCY_IN_HRS`, `Service Fixing: Notification Shown`, `SERVICE_FIXING_OPEN_DONT_KILL_MYAPP`, `CHECK_SERVICE_FIXING_WORKER`, `CHECK_NB_SERVICE_FIXING_WORKER`. **inferred**: periodically checks whether the monitoring/accessibility services are alive and relaunches them; "DONT_KILL_MYAPP" points users to OEM battery settings.

4. **"Dead Accessibility Service" handling** (exact strings): `Dead Accessibility Service: Turn On`, `Dead Accessibility Service: Turn On Failed`. **inferred**: detects the accessibility service being killed by the OS/OEM and prompts the user to re-enable it; failure is tracked as an event.

5. **Launcher replacement / block-launcher**: `ProxyLauncherActivity` (`MAIN`+`HOME`, disabled by default) plus `FT_BLOCK_LAUNCHER_*` events, `LAUNCHER_PERMISSION_THRESHOLD_COUNT`, `LAUNCHER_PERMISSION_TIME_THRESHOLD_IN_MILLIS`, `Should show launcher suggestion check: count=`, `Has Regain as launcher: `, `Current system launcher: `, `SET_LAUNCHER_BS_MAYBE_LATER_CLICKED`, `regainapp://internal/set_launcher_b_s`, `current_default_launcher_{package_name,class_name}`, Room table `user_selected_launcher`, `Failed to start launcher: `. **inferred**: after a usage threshold, app suggests making Regain the default launcher so it can intercept home presses and block distracting apps at the launcher level.

6. **Uninstall protection**: device-admin `force-lock` policy + `RegainDeviceAdminReceiver`; `UninstallProtectionController`; strings `ConfirmTurnOffUninstallProtection`, `DismissTurnOffUninstallProtectionDialog`, `FT_BLOCK_UNINSTALL_TURN_OFF_TRIED`, `BL: Vivo Uninstall Protection Reset`, `vivo_uninstall_protection_reset_at`, `ResetVivoUninstallProtectionCooldown`, `checkUninstallDialogDuringChallenge`, `ft_start_deep_focus_block_uninstall`, `This is blocked because you turned on Uninstall Protection`, `MONITOR_BLOCK_SERVICE_HEART_BEAT`, `OB Uninstall Explainer: Exposure`, `uninstall_protection_promo_shown`, `get_uninstall_reason_b_s_as_text_b_s`. **inferred**: OEM-specific (Vivo) cooldown resets and an uninstall-explainer nag flow; device admin is auto-removed for non-Pro users.

7. **OEM autostart handling**: explicit activities `com.miui.permcenter.autostart.AutoStartManagementActivity`, `com.asus.mobilemanager.autostart.AutoStartActivity`; intents `miui.intent.action.APP_PERM_EDITOR`, `miui.intent.action.HIDDEN_APPS_CONFIG_ACTIVITY`; tutorials `redmi-autostart-permission-tutorial.mp4`, `redmi-autostart-permission-pip.mp4`, `xiaomi_display_over_other_apps.lottie`; events `OB 11: AutoStart Permission CTA`, `OB_AUTOSTART_PERMISSION_DIALOG_SHOWN`, `MIUI_AUTOSTART_PERMISSION_ALLOW_CLICKED`, `miui_autostart_permission_given`, `miuiautostartpermissiondialog_selectable_1`, `hasAutoStartPermission=`, `isAutoStartPermissionNeeded=`, `OpenAutoStartOBPermissionSettings(returnLink=`, `OpenBackgroundAutoStartPermissionSettings(returnLink=`.

8. **Strict mode / launcher/overlay blocking during focus**: `c68_strict_mode`, `c68_block_launcher`, `c68_uninstall_protection`, `c68_block_notifications` columns (insert statement observed), `BLOCK_SHORTS_STRICT_MODE_ENABLED`, `Strict Focus session active - keeping device admin permission for now`, `Cannot use blocked apps in floating window`, `Cannot use blocked apps in split screen`, `DismissTurnOffSplitScreenProtectionDialog`.

9. **Alarm persistence**: `USE_EXACT_ALARM` (all SDKs) + `SCHEDULE_EXACT_ALARM` (≤32); `AndroidManifest` boot receivers above; `C68AlarmRestoreReceiver` re-arms C68 alarms across reboot/time change.

**Limits of this analysis:** DEX strings do not reveal Control Flow, so exact scheduling order, conditional logic, and encryption details are inferred. The behaviour on device (what actually triggers each receiver) was not exercised — this is static analysis only.
