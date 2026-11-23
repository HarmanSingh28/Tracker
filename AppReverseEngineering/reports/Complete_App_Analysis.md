# Regain — Complete Application Analysis & Rebuild Blueprint

Package `ai.regainapp` · v76.1.2138 (build 2138) · targetSdk 36 · device `emulator-5554`
Analysis date 2026-11-23 · Investigation only; app was not modified, no purchase/trial activated.

> **Document map.** This is the master blueprint. Supporting deep-dives:
> `Onboarding_Analysis.md`, `Screen_Inventory.md`, `Permission_Inventory.md`, `Static_Recon.md`,
> `Technical_Architecture.md` (full component/data/network map), `Copy_And_Psychology_Static.md` (verbatim persuasion/monetization copy).
> Runtime screenshots: `screenshots/` (Phase 1 `01`–`51`, feature exploration `R01`–`R44`).
> Raw dumps: `logs/AndroidManifest.xmltree.txt`, `logs/dex_strings.txt`, `logs/res_strings.txt`, `logs/notification_dump.txt`.

---

## 0. Executive summary — what this app actually is

Regain is an **Android phone-addiction / digital-wellbeing app** aimed primarily at Indian students preparing for competitive exams (JEE/NEET/UPSC/GATE/SSC; globally it substitutes SAT/ACT/AP). It is not a passive tracker. It is an **active intervention system**: it detects distracting apps/screens using Usage Access + an Accessibility service, blocks them with an in-app overlay Activity and floating bubble, runs focus sessions, and applies a layered retention machine built from social comparison, guilt trips, streaks, leaderboards, and a hard paywall.

Three things distinguish it from a generic focus-timer clone:

1. **It is coercive by design.** `Strict Mode` uses Device Admin (`force-lock`) and Accessibility to prevent uninstall, logout, split-screen bypass and floating-window bypass. Static strings include *"Lost motivation? You still can't uninstall us"* and *"Stops you from rage-uninstalling Regain to cheat"*.
2. **It has a dedicated guilt-engine.** A `focus_guilt_trip_notification` channel, Room table, morning/evening Workers, six mascot emotion images, and 40 seeded message variants. It suppresses itself after 7 days of inactivity and resumes on return.
3. **Its community is a live pressure system.** Groups show a real-time "Live (n)" presence grid with each member's current focus minutes and league-tier rings, plus a weekly leaderboard — visible *before* you join.

Monetization is not an afterthought: the paywall appears **inside onboarding**, and almost every advanced blocking control is PRO-gated. Free users get one schedule, app limits without strict enforcement, and no Shorts/website/notification blocking.

---

## 1. Information architecture

### 1.1 Top-level navigation (bottom bar, 4 tabs)

| Tab | Screen file | Contents |
|---|---|---|
| **Focus** (default) | `51_final_home.png` | Focus ring, daily goal, PRO banner, Screen Time card, Upcoming schedule, Start focus timer |
| **Schedule** | `R01_schedule_tab.png` | Active schedules with toggles, "Suggested schedule" 3-card carousel, Create Schedule, Progress |
| **Groups** | `R03_groups_tab.png` | Your groups, Create Group, Suggested groups, View all, Help |
| **Blocks** | `R16_blocks_tab.png` | App Limits, Block Shorts (PRO), Other blocks (PRO), Strict mode protections (PRO), Help |

### 1.2 Secondary surfaces reached from those tabs

| Surface | Entry point | Files |
|---|---|---|
| Focus setup sheet | Start focus timer | `R28`, `R34`, `R35` |
| Duration picker | Focus time row | `R36` |
| Break config | Break row | `R37` |
| PRO carousel (6 slides) | Pomodoro / Ultra focus / Create Schedule | `R02_pro_slide_1..6` |
| App picker (limit) | Add App | `R17` |
| App-limit detail | Tap existing limit | `R18` |
| Strict block upsell | Strict mode row | `R19` |
| Schedule Progress | Progress button | `R41b` |
| Edit daily goal | Edit Goal | `R42` |
| Group creation (3 steps) | Create Group | `R04`–`R06` |
| Group invite | After create / Invite | `R08` |
| Group detail: Leaderboard + Live | Group card | `R09`, `R14`, `R15` |
| Group settings + sub-settings | Gear icon | `R11`, `R13` |
| Profile | Avatar | `R20` |
| Achievements (16 milestones) | View all | `R43b` |
| Account Settings (12 items) | Gear on profile | `R21` |
| Notification sound manager | Settings | `R22` |
| Privacy Corner | Settings | `R23` |
| Our Mission | Settings | `R24` |
| Language selector (9 locales) | Settings | `R25` |
| Add Widgets (3 types) | Settings | `R26`, `R26_2`, `R26_3` |
| Subscription paywall | Settings / banner | `R27` |
| Usage Stats | Screen Time card | `R30` |
| Live notification shade | System | `R38` |

---

## 2. Focus system — the core mechanic

### 2.1 Three timer modes

| Mode | Configuration | Gate |
|---|---|---|
| **Timer** | Focus time (hours wheel 0/1/2 + minutes wheel 15/20/25/30/35), Break, Blocked apps | Free |
| **Stopwatch** | "Total duration" (0 →), Break, Blocked apps | Free |
| **Pomodoro** | — | **PRO only** — upsell "Study better with Pomodoro sessions", visual shows Focus 25 min ↔ Break 5 min (`R29`, `R34`) |

The selected mode **persists** across sheet openings (a later "Start focus timer" tap reopened straight into the Pomodoro PRO gate — `R32`, `R34`).

### 2.2 Session setup (Timer mode, `R35`)

- **Focus time**: 25 mins default; wheel picker "Set duration for your focus session."
- **Break**: "1 break" default → sub-screen (`R37`): **No. of breaks = 1**, **Break duration = 5 mins**
- **Blocked apps**: "3 apps" — the configured block set from the Blocks tab
- **Ultra focus [PRO]** — "Achieve non stop focus"
- **Continue** → starts session

### 2.3 Live session (`46_block_demo_result.png`, `47_focus_complete.png`)

Activity `ai.blox100.FTOverlayActivity`. UI:
- Header "Create group with friends!" (cross-promo even *during* a session)
- "Untagged" label, "Timer", `Chronometer` counting **down** from 2:00
- "Take a break"
- "Your distracting apps stay blocked, so you stay focused"
- Bottom shortcuts: **Focus setup**, **Strict mode**
- **Pause** button

The session ran 11:18–11:20 (2m) and produced a persistent foreground notification on channel `MonitorServiceChannel` (flags `ONGOING_EVENT|NO_CLEAR|FOREGROUND_SERVICE`).

### 2.4 Session review (`48_onboarding_end.png`)

- "Total focus", time range, **2m Productive / 0m Distracting**
- Editable session title (prefilled "Morning session"), notes field "What did you focus on? Add notes here", "Tag"
- **Save** / **Delete**
- After Save: "Great start / Your focus journey begins here" → **Continue** → home.

**Rebuild note:** the productive/distracting split comes from Usage Stats classification of apps during the session window, not from manual tagging.

### 2.5 Progress screen (`R41b`)

- Tabs **Day / Week / Month**; weekday strip
- Focus ring + daily goal + **Edit Goal** (stepper −/4h/+ / Save)
- "Todays summary" hourly timeline (12am…12am)
- **Tags** breakdown (Untagged 2m)
- **Sessions** list with All / Untagged filters

---

## 3. Blocking system

### 3.1 Blocks tab structure (`R16`, `R44`)

**App Limits** (free)
- Pre-populated: **YouTube — 20m Limit**, **Chrome — 20m Limit** (each with an "Add" action; the card is tappable)
- "Add App" opens a categorized picker (`R17`): **Distracting** (Chrome, YouTube) / **Others** (Play Store, Maps, Messages, Photos, YT Music, Contacts), each showing today's usage ("0 mins") and an Add button. Search field present.

**App-limit detail** (`R18`) — the full rule model:

| Field | Value |
|---|---|
| Limit | 20m |
| No. of emergency use | 1 |
| Show reminders before limit | Yes |
| Strict mode **[PRO]** | "You cannot use the app once the limit is reached" |

Tapping Strict mode opens a **context-specific PRO slide** (`R19`): "Strict block for App Limit — Block Distracting Apps completely once you reach the daily limit."

**Block Shorts [PRO]** — YouTube Shorts, IG Reels (each "Add")
**Other blocks [PRO]** — Block Websites
**Strict mode protections [PRO]** — three toggles (`R44`):
1. **Block Regain app uninstall** — "Cannot uninstall or log out of the Regain app"
2. **Block split screen** — "Cannot use blocked apps in split screen"
3. **Block floating window** — "Cannot use blocked apps in floating window"

### 3.2 Enforcement architecture (static + runtime)

- **Usage Access** (`PACKAGE_USAGE_STATS`) → app list + per-app usage minutes.
- **Accessibility service** `ai.blox100.services.MyMonitorInAppBlockService` → detects *which page inside an app* is open (Shorts vs watch page). Config is extremely broad: `accessibilityEventTypes=0xffffffff`, `canRetrieveWindowContent=true`, flags `0x53` (retrieve interactive windows, report view IDs, include not-important views), 500ms timeout. Own description: *"Regain requires access to accessibility data to know whether you open a specific page within an app & block it for you."*
- **In-app blocking Activity** `FTOverlayActivity` / `BlockShortsOverlayActivity` / `OverlayActivity` — the demo at `R45` ran without `SYSTEM_ALERT_WINDOW` granted (`dumpsys` shows `granted=false`), so the in-app blocker is an Activity, not a true system overlay.
- `SYSTEM_ALERT_WINDOW` + floating-bubble services exist for the persistent "productive mode" bubble (probably Pro-only).
- **Device Admin** `RegainDeviceAdminReceiver`, policy file contains **only `force-lock`** — used for uninstall protection / Strict Mode; auto-revoked for non-Pro (static strings: `"Removing device admin permission (hydrated=true, isPro=false)"`).
- **Service persistence**: `CheckServiceWorker` + "Dead Accessibility Service: Turn On" strings, `SERVICE_FIXING_*` config, MIUI/Asus autostart deep links.
- `ProxyLauncherActivity` declares `MAIN` + `CATEGORY_HOME` (disabled by default) — launcher-replacement capability.

---

## 4. Schedule system

- Active schedule card: **🌤 Evening Study**, 06:00 PM – 08:00 PM, "Starts in 6h", on/off toggle.
- **Suggested schedule** carousel (`R01`): Morning Study 06:00–08:00 AM | Mon–Fri; Afternoon Study 02:00–04:00 PM | Mon–Fri; a third card; each has a "+" to create. Pagination dots.
- **Create Schedule** is **PRO-gated** (`R02`): "Add Unlimited Schedules — Keep your study routine organised" → 6-slide benefit carousel → "Upgrade to PRO". Free tier is therefore limited to one schedule.
- The home-screen **hourglass button** launches **Google Calendar** (`R39` foreground `com.google.android.calendar...AllInOneCalendarActivity`) — study schedules are surfaced/written to the system calendar.
- Static side contains `StudyCalendarWidgetReceiver`, `ZenModeAlarmReceiver`, `C68AlarmService/Activity`, `DailyFocusScheduleWorker`.

---

## 5. Community system (detailed)

### 5.1 Structure

- **Your groups** section + **Create Group** button + "Create group with friends!" card
- **Suggested groups** + "View all"; cards show image, name, member count, **Join**
- Observed real suggested groups: **~ Future Engineers** (165 members), **NYC🤝** (403 members) — clearly server-driven and exam/category tagged.

### 5.2 Create-group wizard (3 steps)

1. **Name** — text field "Group name" (`R04`)
2. **Select category** — Grade 11 / Grade 12 / SAT / ACT / Advanced Placement / Others (`R05`)
3. **Who can join?** — **Public** ("Anyone can join") / **Private** ("Only people with invite can join") (`R06`)

After creation → invite screen (`R08`): "Invite your friends to {group} and focus together", **Invite your friends** (share sheet) and **Copy link** (deep link, likely `link.regainapp.ai` — the exact copied URL could not be read because `cmd clipboard get` is unavailable on this build).

### 5.3 Group detail (`R09`, `R14`, `R15`)

Header: emoji/image, name, "N members", visibility (🔑 for Private). Two tabs:

**Leaderboard** — weekly focus ranking. Observed top 7 of "Future Engineers":

| # | User | Weekly |
|---|---|---|
| 1 | Pankaj | 3h 12m |
| 2 | pouria sadeghpour | 2h 19m |
| 3 | Abhiii | 2h 16m |
| 4 | Thiruvanan | 1h 35m |
| 5 | Nada | 1h |
| 6 | Academic nightmare | 33m |
| 7 | Didi (Device 3) | 8m |

Each avatar carries a **league badge** (gold/silver/bronze ring + hourglass token) — `useravatarwithleaguebadge` view id. Rows are clickable (profile drill-down).

**Live (7)** — a real-time presence grid: "Invite a friend" placeholder tile + active members with **live focus minutes** (Pankaj 3h13m, pouria 2h20m, Thiruvanan 1h36m, Didi 8m, Ali 6m, Marco 0m); a "Not focusing" divider; then inactive members, some with **"Pro Member"** badges. Green dot next to "Live (7)".

**Conversion pattern:** for non-members, the Leaderboard + Live data is shown **before** the "Join Group" CTA (`R14`) — social proof is the acquisition hook.

### 5.4 Group settings (`R11`, `R13`)

Bottom sheet: Invite a friend · Members (count) · **Wake up notifications** (checkbox — enable notifies other members to wake up / nudge) · Group settings.
Sub-screen: group image with edit, **Name**, **About**, **Category**, **Who can join?**, **Region** (observed "United States"), **Members**, **Delete group**.

### 5.5 Static community scaffolding

`focusgroupsscreen_*`, `groupcard_clickable_2`, `groupcreatecard_clickable_1`, `small_cta_filled_join`, `activememberitem_*`, `inactivememberitem_*`, `weeklyleaderboarditem_*`, `profileimagewithborder_*`; hosts `api.regainapp.ai`, group images/avatars from `puraa.regainapp.ai`; API groups under `/auth/...` and `/api/...`; `message_channel` notification channel; `group image`, `group themes` assets.

---

## 6. Notification system (runtime + static)

### 6.1 Live runtime evidence (`R38`, `logs/notification_dump.txt`)

A persistent silent notification is posted: **"Distracting Usage: 0m • now / Total Usage: 1h 12m"** under `Focus Timer` channel, grouped `Aggregate_SilentSection`, flags `ONGOING_EVENT|NO_CLEAR|LOCAL_ONLY|GROUP_SUMMARY`. Foreground service notification id 101 on `MonitorServiceChannel`. `dumpsys` reports **65 notifications enqueued, 6 posted, 60 updated** by the app — a high-churn notification program.

### 6.2 Channels actually created on device (from `dumpsys notification`)

| Channel ID | Display name | Importance / notes |
|---|---|---|
| `Focus Timer` | Focus Timer | 2 (silent), user-visible task shown, color `#83D65C` |
| `MonitorServiceChannel` | — | foreground service, ongoing, no-clear |
| `focus_guilt_trip_notification` | **Daily Focus Reminders** | 3, **lights + vibration enabled**, app sound |
| `zen_notification start` | Focus Mode start | 4, custom app sound |
| `zen_notification end` | Focus Mode end | 4, custom app sound |
| `FT_COMPLETED_DEFAULT_SOUND` | Focus Timer Completed (Custom Sound) | 4 |
| `FT_INACTIVITY` | Focus Timer Inactivity | 4 |
| `FloatingBubbleServiceChannel` | Productive Mode Floating Bubble | 2 |
| `offer_countdown` | Limited Time Offers | 4 |
| `coin_reward_channel` | Coin Reward | 4 |
| `free_trial_reminder` | Free Trial Reminder | 4 |
| `subscription_expired` | Subscription Expired | 4 |
| `weekly_report` | Weekly Report | 4 |
| `education_app_notification_channel` | Education App Notification Channel | 4, custom sound |
| `AppReminderServiceCheck` | App Reminder Service Check | 3 |
| `firebase_message` | Firebase Message | 4 |
| `NB_SETUP_COMPLETED_SAMPLE_INSTANT` | NB Setup Completed Sample Instant | 4 |

Additional channel IDs in DEX (not necessarily created yet on this device): `fcm_fallback_notification_channel`, `explore_regain_notification_channel`, `analytics_notification_channel`, `bw_notification_channel` (blocked websites), `message_channel`, `payment_channel`, `restore_backup_channel`, `AIRSHIP_CHANNEL_ID`.

### 6.3 Sound manager (`R22`) — user-facing toggles

Four independent switches, all **on** by default:
- Focus Session Start
- Focus Timer End
- Focus Timer Break Start
- Rega Sound

### 6.4 The Focus Guilt Trip engine (static, verified in APK)

This is a first-class subsystem, not ad-hoc copy:

- Seed file **`res/raw/focus_guilt_trip_notifications.json`** — 40 records: ids 1–20 `"time": "Morning"`, ids 21–40 `"time": "Evening"`, each with `title`, `subtitle`, `rega_emotion`.
- Room table `focus_guilt_trip_notification` with columns `id,title,subtitle,time,rega_emotion,shown_count`.
- Workers: `SendFocusGuiltTripNotificationWorker` (with morning/evening variants), `ScheduleFocusGuiltTripNotificationWorker`; `CheckServiceWorker` keeps services alive.
- Six mascot emotion images: `rega_emotion_begging`, `_excited`, `_folded_hands`, `_point_finger`, `_request`, `_staring`.
- Analytics: `EVENING_FOCUS_GUILT_TRIP_NOTIFICATION_SHOWN`, `MORNING_..._SHOWN`, click events.
- **Inactivity logic**: suppressed after 7 days idle (`..._SUPPRESSED_INACTIVITY`), resumed on return (`..._RESUMED`), and last-click timestamp is stored (`LAST_FOCUS_GUILT_TRIP_NOTIFICATION_CLICK_TIMESTAMP`).
- Example titles (verbatim): *"I'm Not Mad, Just Disappointed..."*, *"Don't let today end with regret"*.

**Notification copy families** (full verbatim catalogue in `Copy_And_Psychology_Static.md` §4): guilt trip, streak loss, exam-countdown anxiety, weekly report, offer expiry, free-trial reminder, "Explore Regain" re-engagement, education-app nudges.

### 6.5 Notification-blocking feature

`res/raw/notification_channel_meta.json` (~1.7 MB) is a server-synced catalog of other apps' notification channels (`app_id`, `channel_id`, `tag`, `show_in_setup`, `whitelist`, `importance`, `bypass_dnd`, `group_id`), fetched via `/notification/get_all_notification_channel_meta_post`. Combined with `NotificationListener` (declared but not requested in this onboarding), this powers "Regain blocks them while you study" (demo video `R29`).

---

## 7. Psychology & persuasion design (how it pushes engagement)

This is deliberate, multi-layered, and worth studying carefully if rebuilding.

### 7.1 Onboarding as a commitment funnel

Sequence: aspiration ("Block distractions and study better") → mascot friendship ("Hi {name}! I'm Rega. Your focus coach!") → **7 personalization questions** → chosen exam rewrites all later copy ("crack SAT", "till SAT") → widget upsell → schedule commitment → group selection → **4 demo videos** demonstrating losses it prevents → testimonials → "You've joined 5M+ students" → "Block my reels" → **gift-box gamble** → paywall → exit downsell → hold-to-smash mini-game → permission request → app selection → **live 2-minute focus session** → review → home.

By the time the user reaches home they have: made 7 choices, set a goal, set a schedule, seen social proof multiple times, declined a discount, granted a permission, configured blocks, and **completed a focus session**. That is an unusually deep commitment sequence before first use.

### 7.2 Lever catalogue

| Lever | Concrete evidence |
|---|---|
| **Social proof at scale** | "Trusted by 5M+ students ❤️", "We've seen the same problems in 50 lakh students", "500,000+ students increased their YouTube study time by 2x", 3+ testimonial carousels, "Wall of Love" |
| **Identity framing** | "I'm Rega, your focus coach", personalized "crack {exam}", "Future Engineers" group, "Pro Member" badge |
| **Social comparison / status anxiety** | "Most students are on reels", "This is where most students stop", "You fall behind your competition", "You're already **{hours} hours** behind", "At this rate, you could lose {…} before your exam" |
| **Guilt** | Dedicated subsystem (§6.4), six mascot emotions, morning/evening scheduling |
| **Loss aversion** | Streak-loss string family ("You'll lose your streak if you…"), uninstall protection, "don't let today end with regret" |
| **Scarcity / urgency** | 70% OFF, live countdown (2:59:47 → 02:46:38 observed), "one-time offer", "Limited Time Offers" channel, offer expiry |
| **Gamification** | 16 focus badges (1H…250H), weekly league badges, live presence grid, gift-box spin, "smash" mini-game, coin rewards channel |
| **Coercion** | Strict Mode prevents uninstall/logout, split-screen and floating-window bypass; device-admin `force-lock` |
| **Personalization** | Name, exam, goal, study source, problems, region, install campaign (Meta ads) all feed copy/price experiments |

### 7.3 Founder narrative

"Our Mission" (`R24`) is a long personal story: founder **Nizam**, previously founded *Where is my Train*, acquired by Google in 2018, 10 crore monthly users; quit Google in 2021 to fight phone addiction; anti-addiction framing ("platforms are designed to keep us hooked"). This builds authority and mission-identity, and links to X/Twitter.

---

## 8. PRO features & monetization (complete gate map)

### 8.1 Every observed PRO gate

| Feature | Gate location | Upsell copy |
|---|---|---|
| Pomodoro timer | Focus setup | "Study better with Pomodoro sessions" |
| Ultra focus | Focus setup | "Achieve non stop focus" |
| Unlimited schedules | Schedule → Create Schedule | "Add Unlimited Schedules / Keep your study routine organised" |
| Block Shorts | Blocks tab | "No more endless scrolling" |
| YouTube Study Mode | 6-slide carousel | "Watch only study channels" |
| Block Adult Content | 6-slide carousel | "Stay away from adult websites" |
| Browser Study Mode | 6-slide carousel | "View only sites you study from" |
| Block Notifications | 6-slide carousel | "Silence distracting notifications…" |
| Strict block for App Limit | App-limit detail | "Block Distracting Apps completely once you reach the daily limit" |
| Strict Mode protections (3) | Blocks tab | uninstall/logout, split-screen, floating-window locking |

The 6-slide generic carousel (`R02_pro_slide_1..6`): Block Notifications → Block Shorts → YouTube Study Mode → Block Adult Content → Browser Study Mode → Add Unlimited Schedules. Context-specific slides are substituted when the gate is triggered from a particular feature.

### 8.2 Paywall (`39_paywall_offer.png`, `R27`)

- "Regain **PRO**", **70% OFF**, live countdown "Ends in 02:59:47"
- Testimonial card (Sri Chaitanya, 5 stars)
- **Yearly** — ₹128/month, ~~₹1,111~~ → ₹333/year, "70% off" badge, **pre-selected**
- **Monthly** — ₹199/month
- "Pay Via: **QR Code Image**" (India UPI-style QR payment), **Continue**
- **Ask Parent to Pay** — targets student users
- "Billed annually. Cancel anytime."
- "Need help?" top-right; X top-left closes

### 8.3 Exit sequence (all declined during analysis)

1. Close paywall → **"Before you go"** downsell (`40`): "1,460 h / Your goal this year" vs "₹333 / Regain this year", "Under ₹11 a day", "Keep my 70% off" / "Not now"
2. "Not now" → **mini-game** (`41`): "Hit for your offer / Hold, then let go to smash"
3. Hold-and-release → **Usage Access permission request** (`42`) — i.e. the permission gate is *after* the monetization funnel, not before.

### 8.4 Pricing experimentation (static)

- `Try for ₹1`, `Try Regain Pro for ₹1`, `Under ₹1 a day` — low-friction entry price
- A/A verification and control cells: `Yearly ₹299 + Monthly ₹99 (A/A verification)`, `(Control)`, `Yearly ₹399 + Monthly ₹199`, `Monthly ₹199 + Weekly ₹99`
- Internal experiment note: *"B: ₹499/yr + ₹199/mo against ₹999/yr on every paywall. A: current prices. Real: this phone's actual assignment, as a Meta campaign install gets it."* — price is personalized by install campaign
- RevenueCat + Razorpay + Amazon Pay integrations; `PRO Pass` widget; creator reward tiers ₹500–₹20,000

---

## 9. Data, analytics & technical stack (condensed)

Full detail in `reports/Technical_Architecture.md`.

- **~17 Room databases**, including focus timer, productive mode, notification batching, `focus_guilt_trip_notification`, analytics. **Encrypted `secure_prefs` excluded from backup.**
- **Cloud backup/restore** tied to Google account: `/auth/backup/{save,restore,migrate,delete,get_linked_device_ids_meta}`; `RestoreBackupService` pulls cloud data. This explains the onboarding "account already linked with OPPO CPH2729 / Add as new device / previous data will not be imported" flow.
- **Backend** `api.regainapp.ai`, staging/puraa variants; assets on `puraa.regainapp.ai`; deep links `link.regainapp.ai`, `join.regainapp.ai`, `invite.regainapp.ai`, `feedback.regainapp.ai`.
- **SDKs**: Firebase (Analytics, Remote Config + Realtime, Crashlytics, Perf, FCM, Installations, ABT), PostHog (feature flags, session replay), Mixpanel, Segment, OpenTelemetry (`otel.regainapp.ai/v1/traces`), RevenueCat, Razorpay, Airship, Google Ads/AdMob, Facebook Graph SDK, Google Sign-In.
- **160+ Remote Config / PostHog flags** covering onboarding variants, paywall prices, ad frequency, service fixing, exam personalization.
- **Component scale**: 34 activities, 28 services, 51 receivers, 8 providers. Foreground services justified by "reality check overlay" / focus timer / floating bubble.
- **Obfuscation**: R8/ProGuard (view classes like `xk.h0`, `Zk.A`).

---

## 10. Privacy, permissions & safety posture

### 10.1 Observed grants on this device

| Permission | State |
|---|---|
| `POST_NOTIFICATIONS` | **Granted** (explicit user approval during analysis) |
| `PACKAGE_USAGE_STATS` | **Granted** (explicit user approval) |
| `SYSTEM_ALERT_WINDOW` | `granted=false` — never requested |
| Accessibility / Notification Listener / Device Admin / Camera | Never requested in this flow; not granted |

### 10.2 Disclosure copy shown

- Onboarding Permission Corner: *"We never sell data we get from permissions."*, *"We collect & store Installed Application data to help reduce your screen time."*, *"We receive analytics data to improve the app for you."*
- Privacy Corner (`R23`): *"Your privacy matters to us!"*, *"We never sell data we get from permissions."*, *"We receive anonymous analytics data to improve the app for you."*, *"You can remove permissions or delete your data anytime"*, plus **"Delete your data"** action (not exercised).
- Accessibility service description: *"Regain requires access to accessibility data to know whether you open a specific page within an app & block it for you."* — note the mismatch between this narrow claim and `eventTypes=0xffffffff` + full window-content retrieval.

### 10.3 Rebuild guidance on permissions

Request **Usage Access with an in-app rationale** (the app does this well) and only ask for Accessibility/Overlay/Device Admin at the moment the user enables a feature that truly needs them. The current app front-loads notifications with no explanation and defers the powerful ones — largely because the Short onboarding doesn't use them.

---

## 11. Localization

Nine in-app locales observed in the language selector (`R25`): **English, Français (French), Deutsch (German), Bahasa Indonesia, Italiano, 한국어 (Korean), Polski (Polish), Português (Brazilian)** — plus Tamil (`ta-IN`) in resources. 100 resource configs total.

**Localization quirk:** Indian framing (₹, "lakh", JEE/NEET/UPSC, India flag in onboarding assets) ships globally, while the exam taxonomy on this en-US device is US-centric (SAT/ACT/AP). Group "Region" field exists (observed "United States").

---

## 12. Rebuild checklist — what you actually need to implement

If the goal is a functionally similar product, the minimum coherent feature set is:

1. **Auth**: Google Sign-In; device-linking service (multi-device per account, "add as new device" with explicit no-data-import warning); cloud backup/restore.
2. **Onboarding**: variant system (short/long/exam-specific) driven by remote flags; 7-question personalization; mascot dialogue engine; schedule setup; group suggestions; demo videos; paywall; permission flow with rationale screens.
3. **Usage engine**: Usage Access → app categorization (Distracting / Productive / Others), per-app daily minutes, weekday bar charts, hourly timeline, live "Distracting Usage / Total Usage" notification.
4. **Blocking engine**: per-app limits + emergency-use allowance + pre-limit reminders; feature-level blocking (Shorts, Reels, websites, adult content, notifications) via Accessibility page detection; in-app blocker Activity; floating bubble; Strict Mode protections via Device Admin + Accessibility.
5. **Focus engine**: Timer/Stopwatch/Pomodoro, duration and break config, countdown Chronometer, pause, session review with productive/distracting split, tags/notes, persistent foreground notification.
6. **Schedule engine**: active schedules with toggles, suggested templates, daily focus goal stepper, Google Calendar integration, alarms/WorkManager rescheduling, boot persistence.
7. **Community engine**: server-driven groups, 3-step creation (name/category/visibility), region field, deep-link invites, weekly leaderboard with league tiers, **live presence with current focus minutes**, Wake-up notifications, Pro Member badges.
8. **Gamification**: 16 focus milestones, streaks, league badges, coin rewards.
9. **Retention**: guilt-trip notification system with 40 seeded messages, morning/evening workers, six mascot emotions, inactivity suppression/resume; weekly reports; offer countdowns.
10. **Monetization**: entitlement service (RevenueCat), 6-slide benefits carousel, context-specific gates, QR/UPI payment path, "Ask Parent to Pay", exit-intent downsell, gamified offer reveal, server-driven price experiments.
11. **Observability**: event taxonomy per feature, remote config/flags, OTel traces, crash/perf analytics, screenshot upload (`event_screenshots`).

---

## 13. Unverified / deliberately not exercised

- Actual payment, trial activation, subscription unlock — **not done** (safety rule). Consequently the *post-purchase* Pro experience (real Shorts blocking, floating bubble, Pomodoro running, unlimited schedules) was not observed; its existence is inferred from gates + manifest + strings.
- Accessibility, Notification Listener, Overlay, Device Admin prompts — never triggered in this onboarding path; their runtime UI and exact explanation copy remain unobserved.
- Group "Copy link" value — clipboard API unavailable; deep-link host inferred as `link.regainapp.ai`.
- Post-purchase removal of Device Admin (static strings indicate auto-revocation for non-Pro).
- Actual notification *content* of guilt trips/weekly reports — catalogue extracted from `focus_guilt_trip_notifications.json` and strings, but not triggered live.

---

## 14. Final state of the test device

Home screen, onboarding complete, two focus sessions' worth of state, one private test group (`RETestGroup`, created via the wizard) and no joined public group. No purchase, no trial, no powerful permission beyond Usage Access, no personal notes or credentials entered by me, no data deleted.

---

## 16. Additional PRO features (from the app's own comparison screen)

Project owner supplied two screenshots of the app's PRO comparison matrix. **This is additive: nothing from §8.1 is removed.** Only **Premium Themes** and **Science-Backed Music** are excluded by owner instruction.

1. **Pomodoro Timer** — fixed 25/5 cycles; tab gate.
2. **YouTube Study Mode** — study-channel whitelist via page detection.
3. **Block Shorts & Reels** — combined Shorts/Reels surface blocking.
4. **Stricter Focus Sessions** — no-break Ultra Focus + strict enforcement + bypass blocking.
5. **Block Phone home screen** — launcher/interception of Home during a strict session (manifest had `ProxyLauncherActivity` with `CATEGORY_HOME`, disabled by default). Runtime-unverified.
6. **Prevent Regain App Uninstall** — device-admin `force-lock` protection, revocable.
7. **Block Notifications** — NotificationListener-based suppression during focus.
8. **Block Split Screen & Floating Window** — blocks target apps in multi-window/floating modes.

Runtime-observed gates not shown as separate matrix rows: unlimited schedules, strict block for app limit, adult-content/browser-study blocking. Full implementation guidance is in `Implementation_Spec.md` §19.

---

## 15. Additional surfaces found at the end

- **Help / Send Feedback** (`R45_wall_of_love.png`, `R46_help_hub.png`) — both the "Help" buttons on tab bars and the "Send Feedback" settings row route to the same screen: **"Hey, How can we help you?"** with three radio choices — **Report an issue**, **Share an idea**, **Appreciate the team** — and a **Continue** button. A `feedbackcategoryselectioncontent` view id; static backend path `/api/feedback/rating_intent`, plus `feedback.regainapp.ai` host and `staging-feedback.regainapp.xyz`.
- Attempted to open **Wall of Love** from Account Settings but the tap landed on Send Feedback instead (the settings list scroll offset shifted); its content remains unobserved. Static evidence includes `Wall of Love` string and testimonial assets.
- Total runtime screenshots captured: **~100** (Phase 1 `01`–`51`, exploration `R01`–`R46`, plus six validated PRO carousel PNGs). All PNGs checked for correct `89 50 4E 47` magic where captured via the helper; the five initially captured through PowerShell redirection were detected as UTF-16 (`FF FE`) and re-captured correctly.
