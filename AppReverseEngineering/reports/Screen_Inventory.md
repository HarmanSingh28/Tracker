# Regain — Screen Inventory (Phase 1)

Package: `ai.regainapp` · Version 76.1.2138 · Device `emulator-5554` · 1080×2400 @ 420dpi

Screens are numbered in the order encountered. Screen IDs are stable references for later phases.

| ID | Screen | Screenshot | Activity / Owner | Purpose | Status |
|---|---|---|---|---|---|
| ONB-01 | Onboarding intro | `01_onboarding_welcome.png` | `ai.blox100.HomePageActivity` | Value-prop splash, entry CTA | ✅ Captured |
| ONB-02 | Notification permission | `02_after_get_started.png` | System `GrantPermissionsActivity` | Request `POST_NOTIFICATIONS` | ✅ Captured (not granted) |
| — | Post-permission onboarding | — | — | Unknown | ⏸ Blocked pending approval |

---

## ONB-01 — Onboarding intro

| Field | Value |
|---|---|
| **Screen ID** | `ONB-01` |
| **Screenshot** | `screenshots/01_onboarding_welcome.png` |
| **Hierarchy** | `screenshots/01_onboarding_welcome.xml` |
| **Activity** | `ai.blox100.HomePageActivity` |
| **Root id** | `ob_intro_screen_root` |
| **Title** | "Block distractions and study better with regain" |
| **Purpose** | Introduce product promise; gate entry to onboarding |

**Visible UI elements**

- Headline TextView — two-tone: green "Block distractions" + white "and study better with regain" — `[86,339][995,514]`
- Hero **video** (ExoPlayer TextureView) — animated radar/dial with green hourglass, rotating sweep, app icons (Reels, Shorts, 18+, bell, faded Facebook, blocked icon) — `[36,696][1044,1704]`
- Primary CTA button `short_onboarding_continue` — white pill, "Get Started" — `[48,1977][1032,2157]`
- Footer carousel TextView — rotates 3+ messages — `[271,2223][811,2283]`
  - "Trusted by 5M+ students ❤️"
  - "Your privacy matters to us 💚"
  - "Accelerated by" + logo image
- System status bar (clock, signal, wifi, battery)

**Available interactions**

- Tap "Get Started" (only control on screen)

**Navigation destination** → `ONB-02`

**Observations**

- Hero is a looping ExoPlayer video, not a static illustration.
- No skip / login / settings / back affordance.
- Button id prefix `short_onboarding_*` implies a shorter onboarding variant exists.
- Obfuscated view classes (`xk.h0`, `Zk.A`) → R8 minified.
- Footer carousel is a marketing trust-badge rotator, not a control.

---

## ONB-02 — Notification permission prompt

| Field | Value |
|---|---|
| **Screen ID** | `ONB-02` |
| **Screenshot** | `screenshots/02_after_get_started.png` |
| **Hierarchy** | `screenshots/02_after_get_started.xml` |
| **Owner** | `com.google.android.permissioncontroller` (system) |
| **Permission** | `android.permission.POST_NOTIFICATIONS` |
| **Title** | "Allow Regain to send you notifications?" |
| **Purpose** | Obtain consent to post notifications |

**Visible UI elements**

- Bell icon ImageView — `[498,929][582,1013]`
- Message TextView — "Allow **Regain** to send you notifications?" — `[133,1045][947,1214]`
- "Allow" Button (`permission_allow_button`) — `[133,1277][947,1403]`
- "Don't allow" Button (`permission_deny_button`) — `[133,1424][947,1550]`
- Background: ONB-01, dimmed, Get Started greyed out

**Available interactions**

- Allow → grants notification permission
- Don't allow → denies

**Navigation destination** — unknown (halted)

**Observations**

- Appears instantly on Get Started — **no in-app pre-permission rationale** shown first.
- Standard Android 13+ runtime permission dialog; app cannot bypass.
- Repeated-dismissal behaviour not yet tested (would require interaction).
- Underlying ONB-01 remains visible but inert behind the dialog.

---

## Screenshot file manifest

| File | Size | Notes |
|---|---|---|
| `screenshots/01_onboarding_welcome.png` | ~634 KB | ONB-01, PNG validated |
| `screenshots/01_onboarding_welcome.xml` | 10,362 chars | 29 nodes |
| `screenshots/01_onboarding_welcome.pretty.xml` | — | indented copy for reading |
| `screenshots/02_after_get_started.png` | ~242 KB | ONB-02, PNG validated |
| `screenshots/02_after_get_started.xml` | 5,434 chars | 13 nodes |
| `screenshots/test.png` | 627 KB | Phase 0 connectivity test |
| `screenshots/window_dump.xml` | 10,356 chars | Phase 0 hierarchy |

## Non-onboarding activities present in the APK (for future phases)

Recorded from the manifest so later phases can target them. **Not visited.**

`BlockProtectionActivity`, `AccessibilityPermissionActivity` (deep link `accessibility_permission`), `PermissionStepsOverlayActivity`, `OverlayActivity`, `OverlayActivitySupportsLandscape`, `BlockShortsOverlayActivity`, `FTOverlayActivity`, `PMTagOverlayActivity`, `SubscriptionActivity`, `C68AlarmActivity`, `CreatorDemoToggleActivity`, `AnalyticsScreenshotPreviewActivity`, `ProxyLauncherActivity` (declares `CATEGORY_HOME`), `ai.blox100.core_analytics...`

---

## Session 2 — Full onboarding walkthrough (post-login)

Variant = **Short** (`short_onboarding_*`) · exam = **SAT** · region = **IN** (₹ pricing)

| # | Screenshot | Screen | Action |
|---|---|---|---|
| 06 | `06_after_login.png` | "Your account is already linked with OPPO CPH2729" | Add as new device |
| 07 | `07_after_add_new_device.png` | "Your previous data will not be imported to this device. Are you sure?" | Confirm |
| 08 | `08_onboarding_step_2.png` | "Hi, HARMAN! I'm Rega. Your focus coach!" | Continue |
| 09 | `09_onboarding_step_3.png` | "Let's answer a few questions before we focus!" | Continue |
| 10 | `10_onboarding_questions_start.png` | **Q1** "Are you preparing for any exams?" Yes/No | Yes |
| 12 | `12_q2.png` | **Q2** "Which exam?" Grade 11/12, SAT, ACT, Advanced Placement, Others | SAT |
| 13 | `13_q3.png` | "Cracking SAT takes two things: studying consistently and avoiding distractions." | Continue |
| 14 | `14_q4.png` | "Let's build your consistency first" → CTA "Start Focus" | Start Focus |
| 15 | `15_after_start_focus.png` | **Q3** "What's your daily focus goal?" 2/4/6/8 hr | 4 hr |
| 16 | `16_q5.png` | Widget upsell "Keep track of your goal on your home screen" | Skip |
| 17 | `17_after_widget_skip.png` | **Q4** "Set up your first study schedule" Morning/Afternoon/Evening/Night | Evening 6–8 PM |
| 18 | `18_after_schedule.png` | "Evening Study set up! 6PM - 8PM" | Continue |
| 19 | `19_permission_intro.png` | "Join a focus group and compete on the leaderboard" | Continue |
| 20 | `20_next_feature_intro.png` | **Q5** "Join any of these SAT groups" (Future Engineers 165, NYC🤝 403) | Skip |
| 21 | `21_after_group_skip.png` | "Your SAT routine is set" | Continue |
| 22 | `22_permission_flow.png` | "Now let's cut down distractions with Ultra Focus" | Start Focus |
| 23 | `23_ultra_focus_intro.png` | **Q6** "Where do you usually study from?" YouTube/Study apps/Coaching/College/Self-study | YouTube |
| 25 | `25_q7_multi_selected.png` | **Q7** "What problems are you facing?" — multi-select | shorts + notifications |
| 26 | `26_next.png` | "We've seen the same problems in 50 lakh students" | Continue |
| 27 | `27_app_selection.png` | Testimonials "Regain fixes all your distractions" | Continue |
| 28–31 | `28_next2.png`–`31_next5.png` | 4 ExoPlayer demos: Shorts/Reels, Notifications, Strict Mode, YouTube channels | Continue |
| 32 | `32_next6.png` | "We need a few permissions… crack SAT" → "Complete the last step" | Continue |
| 33 | `33_permissions_screen.png` | "You've joined 5M+ Students who focus without distractions" | Continue |
| 35 | `35_settled.png` | "Regain blocks reels **till SAT**" (Rega reading biology textbook) | Block my reels |
| 37 | `37_gift_reveal.png` | 3 gift boxes ("Let's choose one") | Box 1 |
| 39 | `39_paywall_offer.png` | **PAYWALL** PRO 70% OFF, 2:59:47 countdown, ₹128/mo annual, ₹199/mo, "Ask Parent to Pay" | Closed — no purchase |
| 40 | `40_after_paywall_close.png` | Downsell "Before you go" — 1,460 h vs ₹333, "Under ₹11 a day" | Not now |
| 41 | `41_after_decline.png` | Mini-game "Hit for your offer / Hold, then let go to smash" | hold-release |
| 42 | `42_smash_result.png` | **USAGE ACCESS REQUEST** "To find your distracting apps, we need usage access" + "Why these permissions?" | ⛔ **STOPPED — awaiting approval** |

**Observations:** Q7 is the only multi-select; progress bar from Q1 (~10 steps); CTAs change contextually. Social proof and demo videos are interleaved before the paywall, which sits *inside* onboarding. Region INR but US exam list and "lakh" copy — mixed localisation.

### Final steps (43–51)

| # | Screenshot | Screen | Action |
|---|---|---|---|
| 43 | `43_usage_permission_result.png` | "Let's start your 2 min focus timer" | Start Focus |
| 44 | `44_focus_start.png` | "Select Apps to Block" sheet — YouTube ON, Browser apps ON, Others Settings ON | Continue (defaults unchanged) |
| 45 | `45_after_app_selection.png` | `FTOverlayActivity`: "Try opening YouTube / We've blocked it for you!" | Open YouTube |
| 46–47 | `46_block_demo_result.png`, `47_focus_complete.png` | Live focus timer, 2:00 → 0:00, "Your distracting apps stay blocked" | waited |
| 48 | `48_onboarding_end.png` | Session review: "Total focus", 11:18–11:20, 2m Productive / 0m Distracting, notes + tag, Save/Delete | Save |
| 49–50 | `49_post_onboarding_home.png`, `50_home_after_onboarding.png` | "Great start / Your focus journey begins here" | Continue |
| 51 | `51_final_home.png` | **HOME** — profile H, focus ring 2m / goal 4h, PRO banner "Claim 70% off", Screen Time 38m, "Evening Study 06:00–08:00 PM (Starts in 6h)", "Start focus timer", bottom nav Focus/Schedule/Groups/Blocks | — |

**End state:** onboarding complete. No remaining permission prompts in this flow.
