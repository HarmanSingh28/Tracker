# Regain — Static Recon (APK-derived)

Package `ai.regainapp` v76.1.2138 · source: `extracted/base.apk` (aapt2 + DEX string extraction)
Purpose: predict the onboarding flow before walking it, and explain observed behaviour.

---

## 1. Onboarding variants (from analytics event names)

The app ships **three** onboarding flows, selected at runtime (`ONBOARDING_FLOW_VARIANT`, `onboardingFlowVariant`, `ONBOARDING_FLOW_VARIANT` remote-config).

### A. "Short" onboarding — **this is the one running** (`short_onboarding_*` ids)

| Step | Event pair | Asset |
|---|---|---|
| 1 | `OB Short 1: Intro Screen` CTA/Shown | `short_onboarding_radar.mp4` ← the hero video |
| 2 | `OB Short 2: Rega Greeting` | `short_onboarding_rega_greeting.webp` |
| 3 | `OB Short 3: Setup Intro` | — |
| (4–5) | no CTA events — likely the permission steps | `short_onboarding_rega_permission.webp`, `short_onboarding_usage_arrow.webp` |
| 6 | `OB Short 6: Reward Screen` | `short_onboarding_rega_reward.webp`, `short_onboarding_surprise_glow.png` |
| 7 | `OB Short 7: Offer Reveal` | `short_onboarding_offer_hero_dynamic.png`, `short_onboarding_discount.gif`, `short_onboarding_india_flag.png` |

### B. "Standard" onboarding

`OB 2: Intro` → `OB 2.1: Rega Intro` → `OB 3: Question Screen` → `OB 4: Open Privacy Policy` → `OB 6: All App Usage Screen` → `OB 8: Years saved with Regain` → `OB 9: App reminder screen` ("Select at least one app to continue") → `OB 11: Permission Screen` (Overlay Permission, AutoStart Permission).

### C. "C68" variant (exam-prep / class 6–8 style)

`Intro → Greeting → Setup Intro → Permissions Intro → Notifications Demo → Shorts Demo → YouTube Demo → Strict Mode Demo → Ultra Focus → Study Problems → Shared Problems → Study Sources → Routine Set → Exam Aim → Exam Motivation → Fixes → Build Consistency → Usage Disclosure`

Also present: `OB Intro: Skip Clicked` (skip path exists in some variant), `ONBOARDING_SKIPPED`, `ONBOARDING_DONE`.

---

## 2. Permission rationale copy (user-facing strings)

| Permission | Copy |
|---|---|
| Usage access | *"to find your distracting apps we need usage access"* |
| Accessibility | *"Enable Accessibility Permission"* (service desc: *"Regain requires access to accessibility data to know whether you open a specific page within an app & block it for you."*) |
| Background / battery | *"to keep the focus timer running we need background access"* |
| Permission intro (dynamic) | *"we need a few permissions to help you block distractions"* |
| Same, personalised by goal | *"…to help you block distractions and crack JEE / NEET / UPSC / GATE / CA / SSC"*, *"…clear class 6…"* |
| Rank target variant | *"we need a few permissions to help you reach your target of 100 / 150 / 200 / 250 / 550 / 600 / 650 / 700"*, *"…rank in the top 100 / 200 / 500 / 1 000"* |

**Implication:** permission copy is templated per exam goal and target rank → onboarding collects an exam/study goal and a numeric target before/around the permission step.

---

## 3. Device admin — actual purpose

DEX strings show device admin is used for **uninstall protection** and **strict focus**, and is auto-revoked for non-Pro users:

- `UninstallProtectionController device admin permission removed`
- `"Strict Focus session active - keeping device admin permission for now"`
- `"Removing device admin permission (hydrated=true, isPro=false)"`
- `"Device admin is not active, nothing to remove"`

So: device admin prevents uninstalling the app during a strict focus session, and is dropped when the user is not Pro. Matches the manifest's `force-lock`-only policy.

---

## 4. OEM-specific autostart handling

Explicit MIUI/Xiaomi support (autostart permission is a Chinese-OEM-only concept):

- Activities targeted: `com.miui.permcenter.autostart.AutoStartManagementActivity`, `com.asus.mobilemanager.autostart.AutoStartActivity`
- Tutorial videos: `redmi-autostart-permission-tutorial.mp4`, `redmi-autostart-permission-pip.mp4`
- Events: `OB 11: AutoStart Permission CTA`, `OB_AUTOSTART_PERMISSION_DIALOG_SHOWN`, `MIUI_AUTOSTART_PERMISSION_ALLOW_CLICKED`, `miui_autostart_permission_given`

---

## 5. Monetisation hooks inside onboarding

- `OB Short 7: Offer Reveal`, `OB Offer Spin` (gamble-style discount wheel), `OB Onboarding Join Subscription CTA Clicked`, `ONBOARDING_JOIN_SUBSCRIPTION_CTA_CLICKED`
- `OB paywall gate expired (ageMs=…)` — paywall timing is time-gated
- `short_onboarding_discount.gif`, `short_onboarding_india_flag.png` — geo-targeted (India) discount
- `FT` = free trial: `FreeTrialReminderNotificationReceiver`, `FT-Onboarding` locale flags, `FTNotificationReceiver`
- **Not to be exercised** per safety rules (no purchases / trials).

---

## 6. Notable internal components (from manifest, for later phases)

| Area | Components |
|---|---|
| Blocking | `MyMonitorInAppBlockService` (a11y), `MyMonitorService`, `BlockProtectionActivity`, `BlockShortsOverlayActivity` |
| Overlays | `OverlayActivity`, `OverlayActivitySupportsLandscape`, `FTOverlayActivity`, `PMTagOverlayActivity`, `PermissionStepsOverlayActivity`, `FTOverlayService`, `ActiveBlocksFloatingButtonService`, `PMFloatingButtonService` |
| Permissions UX | `AccessibilityPermissionActivity` (deep link `accessibility_permission`) |
| Focus | `FocusTimerNotificationService`, `C68AlarmService`, `C68AlarmActivity`, `ZenModeAlarmReceiver` |
| Gamification | `GameARProgressNotificationReceiver`, `RegaGoalWidgetReceiverV1` |
| Widgets | Usage (2), Study Goal, Study Calendar, Focus, ProPass (2×2, 4×2), Phone Unlock Count |
| Analytics | `AnalyticsScreenshotPreviewActivity` (screenshot capture of UI) |
| Launcher | `ProxyLauncherActivity` declares `CATEGORY_HOME` (can act as home app) |
| Storage | Room DB (`OB NOT NULL, initial_delay INTEGER…` = WorkManager schema) |

## 7. Storage keys observed in DEX

`onboarding_done_key`, `onboarding_paywall_seen`, `onboarding_variant`, `onboarding_schedule`, `onboarding_schedule_step`, `ONBOARDING_PERMISSIONS`, `ONBOARDING_DONE`, `ONBOARDING_SKIPPED`, `ONBOARDING_FLOW_VARIANT`, `onboardingReviewInfoCache`

Useful for later phases (e.g. reading DataStore/SharedPreferences to confirm completion state).
