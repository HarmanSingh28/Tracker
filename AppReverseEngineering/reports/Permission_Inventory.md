# Regain — Permission Inventory (Phase 1)

Package: `ai.regainapp` · Version 76.1.2138 · targetSdk 36

Two evidence sources are separated throughout:

- **[OBSERVED]** — seen at runtime on `emulator-5554`
- **[STATIC]** — declared in `extracted/base.apk` (manifest / resources), not yet triggered at runtime

---

## 1. Runtime-observed permission requests

### PERM-01 — `POST_NOTIFICATIONS` — ⚠ REQUESTED, NOT GRANTED

| Field | Value |
|---|---|
| Screen | ONB-02 |
| Screenshot | `screenshots/02_after_get_started.png` |
| Prompt text | "Allow **Regain** to send you notifications?" |
| Trigger | Immediate — first tap of "Get Started" |
| In-app rationale | **None.** Raw OS dialog fired cold, before any onboarding explanation. |
| Status | **GRANTED** — with explicit user approval (2026-11-23). Granted alone; no other permission granted. |

**Why the app appears to request it** [STATIC corroboration]: the manifest declares a large notification subsystem, so this is functionally load-bearing rather than incidental —

- `USE_FULL_SCREEN_INTENT` — alarm-style full-screen focus alerts
- `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`
- ~15 notification receivers: `FocusGuiltTripNotificationReceiver`, `FreeTrialReminderNotificationReceiver`, `OfferExpiryNotificationReceiver`, `EducationAppNotificationReceiver`, `UsageStandingNotificationDismissReceiver`, `GameARProgressNotificationReceiver`, `NotificationAndWidgetUpdateReceiver`, `PassExpiryNotificationReceiver`, etc.
- `FocusTimerNotificationService` — persistent focus-session notification

**Assessment:** legitimate for the product model (focus timers + nudges), but requested without explanation. Low risk; high UX concern.

---

### PERM-03 — `PACKAGE_USAGE_STATS` (Usage Access) — ⛔ REQUESTED, NOT GRANTED

| Field | Value |
|---|---|
| Screen | `42_smash_result.png` |
| Prompt text | "To **find your distracting apps**, we need usage access." |
| Card | "Usage permission" + "Allow" button, green arrow pointing at it |
| In-app rationale | Yes — "Why these permissions?" expander |
| Status | **GRANTED** — with explicit user approval (2026-11-23) |

**Disclosure copy shown in the "Why these permissions?" panel:**

- "Is it safe to give this permission?"
- "We never sell data we get from permissions."
- "We collect & store Installed Application data to help reduce your screen time."
- "We receive analytics data to improve the app for you."

**Assessment:** unlike notifications, this one is preceded by a proper in-app explanation. The stated data uses (installed-app list + analytics) match the manifest (`QUERY_ALL_PACKAGES`, AdServices IDs). Sensitive behavioural data; requires approval.

---

## 2. Powerful permissions the app is capable of requesting [STATIC]

> ⚠ **All of these are on the Phase 1 stop list. If onboarding presents any of them, I will halt and request approval before enabling.**

### PERM-02 — Accessibility Service — ⛔ HIGHEST SENSITIVITY

| Field | Value |
|---|---|
| Permission | `android.permission.BIND_ACCESSIBILITY_SERVICE` |
| Service | `ai.blox100.services.MyMonitorInAppBlockService` |
| Config | `res/xml/accessibility_service_config.xml` |
| Dedicated screen | `ai.blox100.AccessibilityPermissionActivity` (deep link host `accessibility_permission`) |

**Declared capability — this is unusually broad:**

| Attribute | Value | Meaning |
|---|---|---|
| `accessibilityEventTypes` | `0xffffffff` | **Every** accessibility event type |
| `canRetrieveWindowContent` | `true` | Can read text/content of any on-screen window |
| `accessibilityFlags` | `0x53` | `FLAG_RETRIEVE_INTERACTIVE_WINDOWS` + `FLAG_REPORT_VIEW_IDS` + `FLAG_INCLUDE_NOT_IMPORTANT_VIEWS` + `FLAG_DEFAULT` |
| `notificationTimeout` | 500 ms | — |

**App's own stated rationale** (string `accessibility_service_description`):
> "Regain requires access to accessibility data to know whether you open a specific page within an app & block it for you."

**Assessment:** This grants visibility into *all* apps' screen content, including other apps' UI, messages, and any text rendered on screen — far beyond "detect a specific page". The declared rationale is narrower than the technical grant. Legitimate use is plausible (blocking Reels/Shorts inside YouTube), but this is the single highest-risk capability in the app. **Requires explicit approval.**

---

### PERM-03 — Usage Access — ⛔ HIGH SENSITIVITY

| Field | Value |
|---|---|
| Permission | `android.permission.PACKAGE_USAGE_STATS` |
| Type | Special app-ops permission (not a runtime dialog; granted via Settings) |

**Why it appears to be requested** [STATIC]: core to the product — screen-time tracking, usage widgets (`UsageWidgetReceiverV1`, `UsageWidgetReceiverSmallV1`), usage-standing notifications, `QUERY_ALL_PACKAGES` (to enumerate installed apps for blocking lists).

**Assessment:** Grants the ability to see which apps are used and for how long. Reasonable for a digital-wellbeing app; still sensitive behavioural data. **Requires explicit approval.**

---

### PERM-04 — Notification Listener — ⛔ HIGH SENSITIVITY

| Field | Value |
|---|---|
| Permission | `android.permission.BIND_NOTIFICATION_LISTENER_SERVICE` |
| Service | `ai.blox100.NotificationListener` |
| Action | `android.service.notification.NotificationListenerService` |

**Why it appears to be requested** [STATIC]: reading notifications to detect distracting content (e.g. social-media notifications) and/or to support blocking. Note this is *distinct* from `POST_NOTIFICATIONS` — it is read access to **all** notifications from **all** apps.

**Assessment:** High sensitivity — full visibility of every notification's content. **Requires explicit approval.**

---

### PERM-05 — Overlay / Draw over other apps — ⛔ HIGH SENSITIVITY

| Field | Value |
|---|---|
| Permission | `android.permission.SYSTEM_ALERT_WINDOW` |
| Related components | `OverlayActivity`, `OverlayActivitySupportsLandscape`, `BlockShortsOverlayActivity`, `FTOverlayActivity`, `PermissionStepsOverlayActivity`, `FTOverlayService`, `ActiveBlocksFloatingButtonService`, `PMFloatingButtonService` |

**Why it appears to be requested** [STATIC]: draws the "blocked" screen over distracting apps and the floating focus bubble.

**Assessment:** Enables drawing over other apps — a classic tapjacking/obscuration vector if misused. Core to the blocking UX here. **Requires explicit approval.**

---

### PERM-06 — Device Administrator — ⛔ HIGH SENSITIVITY (but narrow policy)

| Field | Value |
|---|---|
| Permission | `android.permission.BIND_DEVICE_ADMIN` |
| Receiver | `ai.blox100.broadcastReceivers.RegainDeviceAdminReceiver` |
| Policy file | `res/xml/device_admin_policies.xml` |

**Declared policy: `force-lock` only.**

**Assessment:** Notably **does not** request wipe-data, reset-password, or lock-task-mode. Scope is limited to locking the device screen — likely used to enforce a focus session ("can't escape without locking"). Far less dangerous than a typical admin, but still a powerful, sticky permission. **Requires explicit approval.**

---

## 3. Other declared permissions [STATIC]

| Permission | Inferred purpose | Risk |
|---|---|---|
| `CAMERA` | Likely profile photo / study-proof capture (`CropImageActivity` present) | Medium |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | Keep blocking service alive | Low-Medium |
| `QUERY_ALL_PACKAGES` | Enumerate installed apps for blocking targets | Medium (privacy — full app inventory) |
| `RECEIVE_BOOT_COMPLETED` | Restart protection after reboot (`BootCompletedReceiver`) | Low |
| `USE_EXACT_ALARM` / `SCHEDULE_EXACT_ALARM` (≤32) | Focus alarms (`C68AlarmService`, `ZenModeAlarmReceiver`) | Low |
| `USE_FULL_SCREEN_INTENT` | Full-screen focus alarms | Low |
| `FOREGROUND_SERVICE*` (3 variants) | Persistent blocking/focus services | Low |
| `INTERNET`, `ACCESS_NETWORK_STATE` | Networking | Low |
| `VIBRATE`, `WAKE_LOCK` | Haptics, keep-awake during focus | Low |
| `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` (≤28) | Backup/restore files | Low |
| `com.android.vending.BILLING` | Subscriptions (`SubscriptionActivity`) | — (not exercised) |
| `com.google.android.gms.permission.AD_ID` + `ACCESS_ADSERVICES_*` (4) | Advertising / attribution SDKs | Medium (tracking) |
| `com.google.android.c2dm.permission.RECEIVE` | Firebase push | Low |
| `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE` | Install attribution | Low |
| `READ_BASIC_PHONE_STATE` | Device identification for analytics/anti-abuse | Low-Medium |
| `ai.regainapp.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | App-internal receiver protection | None |

**Notably absent:** no `READ_SMS`, `READ_CONTACTS`, `ACCESS_FINE_LOCATION`, `RECORD_AUDIO`, `READ_CALL_LOG`, `READ_PHONE_NUMBERS`. The app does not appear to request location, contacts, microphone, or SMS — a positive signal.

---

## 4. Summary risk table

| # | Permission | Source | Risk | Status |
|---|---|---|---|---|
| PERM-01 | POST_NOTIFICATIONS | Observed | Low | **Granted** (user-approved) |
| PERM-03 | Usage Access | Observed | High | **Granted** (user-approved) |
| PERM-05 | SYSTEM_ALERT_WINDOW | Static | High | **Not granted** (`granted=false`) |
| PERM-02 | Accessibility (all events, window content) | Static | **Critical** | Not requested in this flow |
| PERM-04 | Notification Listener | Static | High | Not requested in this flow |
| PERM-06 | Device Admin (force-lock) | Static | High | Not requested in this flow |
| — | Camera, billing, ads, 15+ low-risk | Static | Low–Medium | Not yet requested |

## 5. Runtime outcome (Phase 1 complete)

Verified with `dumpsys package ai.regainapp` / `cmd appops` on `emulator-5554`:

| Permission | Runtime state |
|---|---|
| `POST_NOTIFICATIONS` | `granted=true` (user-approved) |
| `PACKAGE_USAGE_STATS` | Granted via in-app flow (user-approved) |
| `SYSTEM_ALERT_WINDOW` | `granted=false` — never requested |

**Only two permissions were requested during the entire Short onboarding flow**, in this order:

1. `POST_NOTIFICATIONS` — raw OS dialog, no in-app rationale (ONB-02)
2. `PACKAGE_USAGE_STATS` — in-app rationale page with "Why these permissions?" disclosure, then in-app "Allow" card (ONB-17)

**Not requested:** Accessibility, Notification Listener, Overlay, Device Admin, Camera, battery-optimization exemption. They are declared in the manifest but belong to features outside this onboarding path.

**Resolved open question:** the Short variant does **not** ask for the powerful permissions; it relies on Usage Access plus an in-app `FTOverlayActivity` for the blocking demo. The `AccessibilityPermissionActivity` deep link exists but was not exercised.

**Still open for Phase 2:** what triggers the Accessibility / Overlay / Notification Listener / Device Admin prompts in normal use (likely enabling Strict Mode, Study Mode per-app blocking, and uninstall protection).
