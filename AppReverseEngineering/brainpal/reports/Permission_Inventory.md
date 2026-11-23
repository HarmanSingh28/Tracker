# BrainPal — Permission Inventory

Package `com.brainrot.android` v`24.0.703`.
Evidence: `logs/AndroidManifest.xmltree.txt` (aapt2 manifest tree, 📄), `dumpsys`/`appops`/`dumpsys notification` traces in `logs/` and screenshots in `screenshots/` (✅), JADX 🔍.

## 1. Declared `uses-permission` (exact list, 📄)

| Permission | Protection | Why the app likely needs it | Runtime state on emulator |
|---|---|---|---|
| `android.permission.INTERNET` | normal | Firebase, RevenueCat, Razorpay, remote config, downloads | granted |
| `android.permission.ACCESS_NETWORK_STATE` | normal | connectivity checks | granted |
| `android.permission.SYSTEM_ALERT_WINDOW` | **dangerous / special** | floating reel-count bubble, block overlays | `allow` ✅ |
| `android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | special | keep counting in background | not explicitly granted during test |
| `android.permission.FOREGROUND_SERVICE` | normal | persistent counting service | used ✅ (`START_FOREGROUND: allow`) |
| `android.permission.FOREGROUND_SERVICE_SPECIAL_USE` | normal | FGS subtype declared on fallback counter | used |
| `android.permission.PACKAGE_USAGE_STATS` | special | app-usage / top-apps stats (not needed for observed counts) | **not granted** ✅ |
| `android.permission.POST_NOTIFICATIONS` | dangerous (API 33+) | 10 notification channels created | app importance DEFAULT; channels created ✅ |
| `android.permission.RECEIVE_BOOT_COMPLETED` | normal | restore counters/health after boot | declared |
| `android.permission.VIBRATE` | normal | notification vibration | `allow` ✅ |
| `android.permission.WAKE_LOCK` | normal | keep CPU awake while counting | `allow` ✅ |
| `android.permission.DETECT_SCREEN_CAPTURE` | normal | detect screenshots (likely weekly story share) | declared |
| `android.permission.NFC` | normal | **block-reels NFC reader events** — `BlockReelsOverlayActivity` registers `emitNfcReaderEvent` for `feature_block_reels/nfc` 🔍 | declared |
| `android.permission.ACTIVITY_RECOGNITION` | dangerous | physical activity context | `ignore` (not granted) |
| `android.permission.READ_EXTERNAL_STORAGE` | dangerous (legacy) | legacy media / share | `ignore` |
| `android.permission.WRITE_EXTERNAL_STORAGE` | dangerous (legacy) | legacy media / share | `ignore` |
| `android.permission.READ_BASIC_PHONE_STATE` | normal | telephony state for billing/attribution | declared |
| `com.android.vending.BILLING` | normal | Play/RevenueCat billing | declared |
| `com.android.vending.CHECK_LICENSE` | normal | PairIP / Play license check | **actively enforced** ✅ |
| `com.google.android.c2dm.permission.RECEIVE` | normal | FCM | declared |
| `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE` | normal | install attribution | declared |
| `com.google.android.gms.permission.AD_ID` | normal | ads/attribution | declared |
| `android.permission.ACCESS_ADSERVICES_AD_ID`, `..._ATTRIBUTION`, `..._CUSTOM_AUDIENCE`, `..._TOPICS` | normal | AdServices | declared |
| `com.brainrot.android.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | signature | AndroidX local broadcast | declared |

## 2. Permissions NOT declared (checked against the manifest tree) 📄

- ❌ `BIND_ACCESSIBILITY_SERVICE` as a `uses-permission` — instead it protects the **exported service**, and Android Settings requires the user to explicitly enable it.
- ❌ `BIND_DEVICE_ADMIN`
- ❌ `BIND_NOTIFICATION_LISTENER_SERVICE`
- ❌ `BIND_VPN_SERVICE`
- ❌ `QUERY_ALL_PACKAGES` (uses a narrower `<queries>` list)
- ❌ `READ_SMS`, `READ_CONTACTS`, `CAMERA`, `RECORD_AUDIO`, `ACCESS_FINE_LOCATION`

This is a materially smaller dangerous-permission surface than many "focus" apps: no SMS, contacts, call log, camera, mic, location, device admin, or notification-listener access.

## 3. The three permissions the app asks the user for (runtime ✅)

Screen `screenshots/05_permission_explanation.png` / XML:

> "We need these permissions to help you end doomscrolling!"
> - "Display over other apps: Lets BrainPal show your reel count on top of apps."
> - "Background: Lets BrainPal stay active in the background so your reel count keeps updating."
> - "Accessibility: Lets BrainPal detect and count the reels you watch."
>
> "You can remove this permission anytime." / "Still got concerns? Read our policy"

Android Settings service description (screen `24_accessibility_service_detail.xml`):

> "🧠 Keep this ON to count your reels 🧠 BrainPal uses this only to notice when you swipe to the next reel on Instagram, YouTube and Snapchat, so it can count and block them, and to show memes in your language. It never reads your bank apps, passwords or messages. Nothing leaves your phone."

System confirmation dialog (screen `26_accessibility_toggle_on_confirm.xml`):

> "Allow BrainPal 🧠 to have full control of your device?"
> "View and control screen — It can read all content on the screen and display content over other apps."
> "View and perform actions — It can track your interactions with an app or a hardware sensor, and interact with apps on your behalf."

**You explicitly approved enabling overlay + Accessibility on the emulator**; both were then granted. No other powerful permission was enabled.

## 4. Accessibility service technical detail ✅/🔍

`dumpsys accessibility`:

```
Bound services:{Service[label=BrainPal 🧠, feedbackType[FEEDBACK_GENERIC], capabilities=33,
  eventTypes=[TYPE_WINDOW_STATE_CHANGED, TYPE_WINDOW_CONTENT_CHANGED, TYPE_VIEW_SCROLLED, TYPE_WINDOWS_CHANGED],
  notificationTimeout=500, requestA11yBtn=false]}
Enabled services:{{com.brainrot.android/com.brainrot.android.services.ReelsAccessibilityService}}
```

- Manifest: exported, `android:permission=BIND_ACCESSIBILITY_SERVICE`, `stopWithTask=false`, `foregroundServiceType=0x40000000` (specialUse), config `res/xml/accessibility_service_config` 📄.
- `onAccessibilityEvent` 🔍 records package and timestamp, tracks TTL/foreground changes, and forwards tracked packages to a counter sink (see `Complete_App_Analysis.md` §4.2).
- `PermissionHealthWorker` + `wi.f` 🔍 re-check health periodically, at boot and before locks; when unhealthy it shows the red "stopped counting / Fix in 1 tap" banner ✅.

## 5. Special note about `PACKAGE_USAGE_STATS`

Declared but **not granted** in the test environment. Today/Progress still showed `Top apps → YouTube 8 / 1m` and hourly bars ✅, so those stats are derived from the accessibility counter (⚠️ inference, but consistent with decompiled detection). A reimplementation does not need Usage Access for the core reel counter; include it only if you implement a genuine usage-minutes feature.

## 6. Implementation recommendation

Minimum permission set for a faithful clone:

1. `SYSTEM_ALERT_WINDOW` — floating bubble + block overlay.
2. Accessibility service with the four event types above — counting.
3. `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_SPECIAL_USE` and a persistent notification — keep the counter alive.
4. `POST_NOTIFICATIONS` — 10 channels listed in `Complete_App_Analysis.md` §5.9.
5. `RECEIVE_BOOT_COMPLETED` + battery-optimization exemption request — restore after reboot.
6. `INTERNET` / `ACCESS_NETWORK_STATE` — remote config, billing, analytics.

Treat NFC, AdServices, `READ_BASIC_PHONE_STATE`, legacy storage and `ACTIVITY_RECOGNITION` as optional/SDK-driven, not core to the observed behaviour.
