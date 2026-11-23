# Regain — Onboarding Analysis (Phase 1)

| Field | Value |
|---|---|
| Package | `ai.regainapp` |
| App label | Regain |
| Version | 76.1.2138 (versionCode 2138) |
| targetSdk / compileSdk | 36 (Android 16) |
| Launcher activity | `ai.blox100.HomePageActivity` |
| Device | `emulator-5554` (Pixel 8 / `sdk_gphone64_x86_64`) |
| Resolution / density | 1080 × 2400, 420 dpi |
| Session date | 2026-11-23 |
| Scope | Investigation only — no app modification |

---

## Progress checklist

| # | Step | Status |
|---|---|---|
| 0 | Workspace + capture harness prepared | ✅ Done |
| 1 | Capture baseline onboarding screen (ONB-01) | ✅ Done |
| 2 | Enumerate visible elements / interactive components | ✅ Done |
| 3 | Tap **Get Started** | ✅ Done |
| 4 | Observe + capture result (ONB-02) | ✅ Done |
| 5 | Notification permission prompt → **granted with user approval** | ✅ Done |
| 6 | Google login gate (ONB-03) — completed by user | ✅ Done |
| 7 | "Add as new device" + data-not-imported confirmation | ✅ Done |
| 8 | Continue full onboarding flow to home | ✅ Done |
| 9 | Record all questions / toggles / CTAs / paywall / demos | ✅ Done |
| 10 | Enumerate onboarding-introduced features | ✅ Done |
| 11 | Document permissions + rationale | ✅ Done |

> **PHASE 1 COMPLETE.** The flow ended at the home screen (`51_final_home.png`). Login was performed by the user; "Add as new device" was chosen per their instruction. No purchase, trial, or subscription was activated. No personal notes or credentials were entered by me.

> **Final permission state:** `POST_NOTIFICATIONS` = **GRANTED**, `PACKAGE_USAGE_STATS` (Usage Access) = **GRANTED** — both with explicit user approval. `SYSTEM_ALERT_WINDOW` = **not granted**. Accessibility, Notification Listener, and Device Admin were **never requested** during this onboarding variant and remain off.

---

## Screens observed

### ONB-01 — Onboarding intro / welcome

- **Screenshot:** `screenshots/01_onboarding_welcome.png`
- **Hierarchy:** `screenshots/01_onboarding_welcome.xml` (pretty: `.pretty.xml`)
- **Activity:** `ai.blox100.HomePageActivity`
- **Root view id:** `ob_intro_screen_root`
- **Purpose:** Marketing/value-prop splash that introduces the product promise and gates entry into onboarding.

**Visible elements**

| Element | Type | Text / content | Bounds |
|---|---|---|---|
| Headline | TextView | "Block distractions and study better with regain" ("Block distractions" in green) | `[86,339][995,514]` |
| Hero animation | ExoPlayer `TextureView` (`exo_content_frame`) | Animated radar loop showing blocked apps | `[36,696][1044,1704]` |
| Primary CTA | View `short_onboarding_continue` (clickable) | "Get Started" | `[48,1977][1032,2157]` |
| CTA label | TextView | "Get Started" | `[425,2041][656,2094]` |
| Footer carousel | TextView | Rotating trust messages (see below) | `[271,2223][811,2283]` |
| Status bar | System | Clock 10:48, signal, wifi, battery | top |

**Hero animation contents** (observed across frames — it animates, so contents shift):

- Green hourglass (Regain mark) at center on a radar dial
- A green radar sweep line rotating
- App icons appearing/dimming on the ring: **Reels** (YouTube Shorts style), **Shorts**, an **18+** badge (only-adult-content marker), a **notification bell**, a grayed-out **Facebook "f"**, and a disabled/blocked-slashed icon
- Reading: the animation dramatises "we detect and block distracting apps/short-form content"

**Footer carousel — 3+ rotating messages confirmed by repeated sampling:**

1. "Trusted by 5M+ students ❤️"
2. "Your privacy matters to us 💚"
3. "Accelerated by" + logo image (text node is literally just "Accelerated by"; the partner logo is a separate image)

**Interactions available**

- Tap **Get Started** → triggers system notification-permission dialog (ONB-02). This is the only interactive control on the screen.
- No skip, no back, no login, no settings on this screen.

**Navigation destination:** ONB-02 (system `GrantPermissionsActivity` for `POST_NOTIFICATIONS`).

**Observations**

- The hero is a **video**, not a static image — confirmed by `exo_ad_overlay` / `exo_overlay` / `exo_content_frame` / `TextureView` nodes, i.e. ExoPlayer. It loops continuously.
- The CTA id `short_onboarding_continue` and root `ob_intro_screen_root` suggest a *short* onboarding variant exists alongside a longer one.
- The button dims to gray while the permission dialog is up (expected system behaviour).
- Class names in the hierarchy are obfuscated (`xk.h0`, `Zk.A`), indicating R8/ProGuard minification.
- No personal data is requested at this stage.

---

### ONB-02 — Notification permission prompt (system dialog)

- **Screenshot:** `screenshots/02_after_get_started.png`
- **Hierarchy:** `screenshots/02_after_get_started.xml`
- **Foreground:** `com.google.android.permissioncontroller/...GrantPermissionsActivity`
- **Permission:** `android.permission.POST_NOTIFICATIONS`

**Visible elements**

| Element | Type | Text | Bounds |
|---|---|---|---|
| Icon | ImageView | notification bell glyph | `[498,929][582,1013]` |
| Message | TextView | "Allow **Regain** to send you notifications?" | `[133,1045][947,1214]` |
| Allow | Button | "Allow" | `[133,1277][947,1403]` |
| Deny | Button | "Don't allow" | `[133,1424][947,1550]` |

**Interactions available:** Allow (grants `POST_NOTIFICATIONS`) / Don't allow (denies). Both are system-level; the app cannot bypass them.

**Observations**

- Fires **immediately** on Get Started, before any onboarding question, before any explanation of what notifications are used for. There is **no in-app pre-permission rationale screen** — the raw OS dialog is shown cold. This is a notable UX/trust observation: the user is asked to consent to notifications before the app has explained the product.
- Manifest evidence (`USE_FULL_SCREEN_INTENT`, `FOREGROUND_SERVICE*`, and ~15 notification-related receivers) indicates notifications are load-bearing for the product: focus timers, usage-standing reminders, "guilt trip" nudges, free-trial reminders, offer expiry. So the request is functionally justified even though unexplained in-app.

**Navigation destination:** ONB-03 (login sheet) — after Allow was granted.

---

### ONB-03 — Mandatory sign-in bottom sheet

- **Screenshot:** `screenshots/03_after_notification_allow.png` (also `04_after_close_login_sheet.png`, `05_get_started_again.png`)
- **Hierarchy:** `screenshots/03_after_notification_allow.xml`
- **Activity:** `ai.blox100.HomePageActivity` (sheet overlaid on ONB-01)
- **Sheet id:** `login_sign_in_sheet`
- **Purpose:** Authentication gate — no path forward without an account

**Visible elements**

| Element | Type | Text / content | Bounds |
|---|---|---|---|
| Scrim / close | View `Close sheet` (clickable) | content-desc "Close sheet" | `[0,0][1080,1637]` |
| Sheet container | View | — | `[0,1637][1080,2337]` |
| Drag handle | System | grey pill | ~`[500,1615]` |
| Title | TextView | "Welcome to Regain!" | `[241,1795][840,1879]` |
| Google button | View `login_continue_with_google_button` (clickable) | "Continue with Google" + Google "G" logo | `[63,1963][1017,2121]` |
| Legal text | TextView | "By continuing, you have read and agree to our Privacy Policy" ("Privacy Policy" underlined) | `[63,2184][1017,2274]` |

**Interactions available**

| Action | Result (observed) |
|---|---|
| Tap scrim at (540,800) | Sheet **remained** — scrim tap did not dismiss |
| Press **BACK** | Sheet dismissed → returns to ONB-01 |
| Tap **Get Started** again | Sheet **reappears** — login is mandatory, not dismissible-permanently |
| Tap "Continue with Google" | Not exercised — requires real Google credentials |

**Navigation destination:** none reachable without auth.

**Observations**

- **No guest mode, no "skip", no email/password, no Apple sign-in.** Google is the only identity provider.
- The sheet is a *blocking* gate: dismissing it (BACK) returns to the intro, and Get Started re-opens it. There is no way past it.
- The emulator has **0 registered accounts** (`dumpsys account` → `Accounts: 0`), so the Google flow would demand a live sign-in with real credentials.
- Legal consent is bundled into the button tap ("By continuing… you agree to our Privacy Policy") — no separate consent checkbox.
- Sheet id `login_sign_in_sheet` and button id `login_continue_with_google_button` confirm this is a dedicated login module, consistent with `ai.blox100.feature_user_signin` package seen in the manifest (which also contains `RestoreBackupService` — i.e. cloud backup is tied to the account).

---

## Features introduced during onboarding

Confirmed at runtime so far:

1. **Distraction blocking** — core promise, dramatised by the hero animation (blocking Reels/Shorts/adult content).
2. **Study focus** — headline frames the product as study/productivity tooling.
3. **Notifications** — first permission requested; supports reminders and focus alerts.

Identified from static APK analysis as part of the product (not yet seen at runtime, listed for roadmap context only):

- Usage-access-driven app/screen-time tracking (`PACKAGE_USAGE_STATS`, usage widgets)
- Floating bubble / overlay controls (`SYSTEM_ALERT_WINDOW`, `FTOverlayService`, `ActiveBlocksFloatingButtonService`)
- Accessibility-based in-app blocking (`MyMonitorInAppBlockService`)
- Focus timer + focus widgets, study calendar/goal widgets
- Subscription / billing (`SubscriptionActivity`, `com.android.vending.BILLING`)
- Account sign-in + cloud backup restore (`RestoreBackupService`)
- "Creator mode" demo toggle, gamification ("GameARProgress"), education-app notifications

> These static items are **inferred from the manifest and are not yet confirmed by runtime observation.** They are flagged so the roadmap is clear, not reported as observed onboarding steps.

---

## Notes on methodology

- Screenshots captured with `adb exec-out screencap -p` redirected through `cmd` to avoid PowerShell UTF-16 corruption of binary output; PNG magic bytes verified each time.
- UI hierarchy captured with `uiautomator dump` and pulled per screen; text/content-desc/resource-id/clickable/bounds extracted programmatically.
- Manifest facts taken from `aapt2 dump xmltree` / `dump permissions` / `dump badging` against `extracted/base.apk`.
- Foreground app identified via `dumpsys window mCurrentFocus`.

## Session 2 — Flow actually walked (Short variant, SAT, IN region)

**Sequence:** login → add-as-new-device → Rega greeting (2 dialogue lines) → 7 questions → widget/skip → schedule → group/skip → 4 demo videos → social proof → "Block my reels" → gift box → paywall (declined) → exit downsell (declined) → smash mini-game → usage-access request → app-selection sheet → live 2-min focus session → session review → home.

**Questions and answers recorded**

| # | Question | Answer type | Options | Chosen |
|---|---|---|---|---|
| Q1 | Are you preparing for any exams? | single | Yes / No | Yes |
| Q2 | Which exam are you preparing for? | single | Grade 11, Grade 12, SAT, ACT, Advanced Placement, Others | SAT |
| Q3 | What's your daily focus goal? | single | 2 hr / 4 hr / 6 hr / 8 hr | 4 hr |
| Q4 | Set up your first study schedule | single | Morning 6–8, Afternoon 2–4, Evening 6–8, Night 8–10 | Evening |
| Q5 | Join any of these SAT groups | multi-card | Future Engineers (165), NYC🤝 (403) + Join/Continue/Skip | Skipped |
| Q6 | Where do you usually study from? | single | YouTube, Study apps (PW, Unacademy), Coaching, College/school, Self-study | YouTube |
| Q7 | What problems are you facing while studying? | **multi** | YouTube entertainment channels, Scrolling shorts or reels, Notifications, Can't start studying, Other | Shorts + Notifications |

**Toggles / switches** — only one real toggle surface: the "Select Apps to Block" sheet:
- YouTube — **ON** ("Blocked completely"); sub-toggles Block Shorts, Block homepage, Study Mode all off
- Browser apps — **ON** ("Blocked completely"); sub-toggles Block adult content, Study Mode off
- Others — off, but contains **Settings = ON** (notable: blocking access to Android Settings by default)
- Search field, app icons, Continue

**Paywall (declined, no purchase)**
- "Regain PRO — 70% OFF", 2:59:47 countdown, testimonial from Sri Chaitanya
- Yearly ₹128/month (₹1,111 → ₹333/year, pre-selected), Monthly ₹199/month
- "Pay Via: QR Code Image", "Continue", "Ask Parent to Pay", "Billed annually. Cancel anytime."
- Exit downsell "Before you go": "1,460 h / Your goal this year" vs "₹333 / Regain this year", "Under ₹11 a day"
- Mini-game "Hit for your offer — Hold, then let go to smash"

**Features introduced during onboarding (observed)**
1. Exam-goal personalisation (exam selection rewrites all later copy)
2. Daily focus goal + home-screen widget
3. Study schedule with fixed time blocks
4. Focus groups / leaderboard (server-driven)
5. Blocking: per-app, per-feature (Shorts, homepage, adult content), Study Mode
6. Strict Mode (anti-quit)
7. Adult-content filtering
8. Focus timer (2-min trial) + session review with notes/tags and productive vs distracting minutes
9. Screen-time tracking
10. PRO subscription / gamified discount (declined)

**Answer to earlier open question:** the Short variant asks for **only Usage Access**, and it *does* show an in-app rationale page first. Accessibility, Overlay, Notification Listener and Device Admin were never requested — they belong to deeper features, not this onboarding path. There is no skip on the permission step itself; the app-selection sheet and focus demo follow it.
