# Regain-like App — Implementation Specification

**Status:** Build-ready spec derived from reverse engineering of `ai.regainapp` v76.1.2138.
**How to use:** Treat this as the source of truth for *behavior and structure*. Where the original app's internals were unobservable, this spec defines a concrete design and tags it `[A##]` in the Assumptions Register (§16). Do not copy the original brand, copy text, art, or backend endpoints — see §17.

**Companion documents:** `Complete_App_Analysis.md` (behavioral findings), `Technical_Architecture.md` (observed components/data/hosts), `Copy_And_Psychology_Static.md` (verbatim copy evidence), `Screen_Inventory.md` (screen index).

---

## 1. Scope and non-goals

### 1.1 In scope
Google auth + device linking; onboarding variant/personalization; usage tracking and app categorization; per-app limits and feature-level blocking; focus timer (Timer/Stopwatch/Pomodoro) with breaks and session review; schedules + calendar integration; groups/leaderboard/live presence; gamification (badges, streaks, leagues); notification system including guilt-trip retention engine; entitlement/subscription with gated features; widgets; settings/localization; observability and remote flags.

### 1.2 Out of scope / not reproducible from observation
- Actual payment processing internals (use your own provider).
- Original backend contracts (proposed in §10, all marked PROPOSED).
- Original proprietary algorithms (proposed in §9, marked PROPOSED).
- Exact visual assets (create your own).
- Anti-detection tricks intended to evade uninstall or system controls — implement Strict Mode as *transparent, user-controlled* features with clear opt-in and reversible settings (§17).

---

## 2. Terminology

| Term | Meaning |
|---|---|
| **Focus session** | A timed interval in which blocking is active and productive/distracting minutes are attributed |
| **Block target** | A rule: app package, Shorts/Reels surface, website, adult-content category, or other-app notification |
| **Limit** | Daily minutes allowed for one app, with emergency-use allowance |
| **Strict block** | When limit is reached, app is fully blocked instead of merely warned |
| **Ultra focus** | Continuous session with no breaks and stronger blocking |
| **Guilt notification** | Scheduled emotionally-framed reminder from the mascot |
| **League tier** | Badge rank derived from weekly focus minutes |
| **Entitlement** | Server-truth of PRO access |

---

## 3. System architecture

### 3.1 Layers

```
UI (Compose)
 ├─ Feature screens (focus, schedule, groups, blocks, profile, settings, onboarding, paywall)
 └─ Shared components (buttons, cards, dialogs, mascot bubble, progress ring)
Domain (UseCases)
 ├─ StartFocus, EndFocus, EvaluateBlock, ComputeUsage, JoinGroup, CheckEntitlement, ...
Data
 ├─ Repositories (Room DAOs, DataStore, RemoteDataSource)
 ├─ Platform services (UsageStats, AccessibilityService, NotificationListener, DeviceAdmin, Alarm/WorkManager)
 └─ Analytics/Flags client
Remote
 ├─ REST API (auth, user, groups, usage sync, notifications, entitlement)
 └─ Remote config / experiments
```

### 3.2 Modules and dependencies

| Module | Depends on | Notes |
|---|---|---|
| `core:model` | — | Domain entities, enums |
| `core:data` | model | Repositories, Room, DataStore |
| `core:platform` | model | Usage/A11y/notification/admin/service adapters |
| `core:ui` | — | Design system, theme, shared composables |
| `core:analytics` | — | Event sink, flag client |
| `feature:auth` | core:* | Google Sign-In, device link |
| `feature:onboarding` | core:*, auth | Variants, questionnaires, permission rationale |
| `feature:focus` | core:*, platform | Timer, session review, progress |
| `feature:blocking` | core:*, platform | Limits, targets, enforcement |
| `feature:schedule` | core:*, platform | Schedules, calendar, alarms |
| `feature:groups` | core:* | Groups, leaderboard, live presence |
| `feature:gamification` | core:* | Badges, streaks, leagues |
| `feature:notifications` | core:*, platform | Channels, workers, guilt engine |
| `feature:monetization` | core:*, analytics | Paywall, gates, offers |
| `feature:settings` | core:* | 12-item settings hub, languages, privacy |
| `feature:widgets` | core:* | Glance widgets |
| `app` | all | DI graph, navigation, startup |

Build order is given in §13.

### 3.3 Navigation graph (single Activity)

```
AppStart
 ├─ AuthGate → SignInSheet → DeviceLinkSheet → AddNewDeviceConfirm
 ├─ OnboardingFlow (variant-driven)
 │    Intro → RegaDialogue → Q1..Q7 → WidgetUpsell → ScheduleSetup → GroupSuggest
 │    → DemoVideos → Testimonials → OfferReveal → Paywall → ExitDownsell
 │    → PermissionRationale(Usage) → AppSelection → GuidedFocusSession → Review → Home
 └─ Main (bottom nav: Focus / Schedule / Groups / Blocks)
      Focus → FocusSetup → Session → Review → Progress
      Schedule → CreateSchedule(GATED) → Progress → EditGoal
      Groups → CreateGroup(3 steps) → Invite → GroupDetail{Leaderboard|Live}
            → GroupSettings → GroupSettingsSub
      Blocks → AddAppPicker → AppLimitDetail → StrictBlockGate
      Profile → Achievements → AccountSettings → {Subscription,AddWidgets,
            NotificationSound,Language,OurMission,PrivacyCorner,WallOfLove,
            SendFeedback,Share,Rate,Legal,Logout}
```

---

## 4. Data model

All tables use `TEXT` ids (UUID v4) unless noted; timestamps are epoch millis `INTEGER`; booleans are `INTEGER` 0/1. Foreign keys with `ON DELETE CASCADE` where appropriate. `[A01]` exact original schema was only partially recoverable; this is a clean design covering all observed behavior.

### 4.1 SQL schema

```sql
CREATE TABLE user (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL,
  first_name TEXT,
  avatar_url TEXT,
  region TEXT DEFAULT 'US',
  exam_goal TEXT,
  daily_goal_minutes INTEGER DEFAULT 240,
  onboarding_variant TEXT DEFAULT 'SHORT',
  created_at INTEGER NOT NULL,
  last_active_at INTEGER
);

CREATE TABLE device (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  model TEXT,
  android_id_hash TEXT,
  is_current INTEGER DEFAULT 0,
  linked_at INTEGER NOT NULL,
  last_seen_at INTEGER
);

CREATE TABLE app_info (
  package_name TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('DISTRACTING','PRODUCTIVE','OTHERS')),
  icon_uri TEXT,
  is_study_app INTEGER DEFAULT 0,
  metadata_source TEXT DEFAULT 'LOCAL'
);

CREATE TABLE app_limit (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  package_name TEXT NOT NULL REFERENCES app_info(package_name),
  daily_limit_minutes INTEGER NOT NULL,
  emergency_uses_allowed INTEGER DEFAULT 1,
  emergency_uses_remaining INTEGER DEFAULT 1,
  remind_before_limit INTEGER DEFAULT 1,
  strict_block_enabled INTEGER DEFAULT 0,
  reset_timezone TEXT DEFAULT 'device',
  created_at INTEGER NOT NULL
);

CREATE TABLE block_target (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK(type IN ('APP','SHORTS','REELS','WEBSITE','ADULT','NOTIFICATION')),
  package_name TEXT,
  value TEXT,
  enabled INTEGER DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE usage_event (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  package_name TEXT NOT NULL,
  category TEXT NOT NULL,
  start_ts INTEGER NOT NULL,
  end_ts INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  focus_session_id TEXT
);
CREATE INDEX idx_usage_user_time ON usage_event(user_id, start_ts);
CREATE INDEX idx_usage_pkg ON usage_event(package_name, start_ts);

CREATE TABLE focus_session (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK(mode IN ('TIMER','STOPWATCH','POMODORO')),
  state TEXT NOT NULL,
  planned_minutes INTEGER NOT NULL,
  break_count INTEGER DEFAULT 0,
  break_minutes INTEGER DEFAULT 5,
  ultra_focus INTEGER DEFAULT 0,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  productive_minutes INTEGER DEFAULT 0,
  distracting_minutes INTEGER DEFAULT 0,
  title TEXT,
  notes TEXT,
  tag TEXT DEFAULT 'Untagged',
  abandon_reason TEXT
);

CREATE TABLE session_break (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES focus_session(id) ON DELETE CASCADE,
  index_no INTEGER NOT NULL,
  planned_minutes INTEGER NOT NULL,
  started_at INTEGER,
  ended_at INTEGER
);

CREATE TABLE schedule (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  emoji TEXT,
  start_minute INTEGER NOT NULL,   -- minutes from midnight
  end_minute INTEGER NOT NULL,
  days_mask INTEGER NOT NULL,      -- bit0=Mon ... bit6=Sun
  enabled INTEGER DEFAULT 1,
  region TEXT,
  category TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE study_goal (
  user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  minutes INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE app_group (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT,
  region TEXT,
  visibility TEXT NOT NULL CHECK(visibility IN ('PUBLIC','PRIVATE')),
  image_url TEXT,
  member_count INTEGER DEFAULT 0,
  created_by TEXT REFERENCES user(id),
  created_at INTEGER NOT NULL
);

CREATE TABLE group_member (
  group_id TEXT NOT NULL REFERENCES app_group(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  role TEXT DEFAULT 'MEMBER',
  joined_at INTEGER NOT NULL,
  wake_up_notifications INTEGER DEFAULT 0,
  PRIMARY KEY (group_id, user_id)
);

CREATE TABLE weekly_leaderboard (
  group_id TEXT NOT NULL REFERENCES app_group(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,          -- yyyy-MM-dd (Monday)
  focus_minutes INTEGER DEFAULT 0,
  league_tier TEXT DEFAULT 'BRONZE',
  PRIMARY KEY (group_id, user_id, week_start)
);

CREATE TABLE live_presence (
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES app_group(id) ON DELETE CASCADE,
  state TEXT NOT NULL CHECK(state IN ('FOCUSING','NOT_FOCUSING')),
  current_focus_minutes INTEGER DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, group_id)
);

CREATE TABLE achievement (
  code TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  threshold_hours INTEGER NOT NULL,
  art_key TEXT NOT NULL
);

CREATE TABLE user_achievement (
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  achievement_code TEXT NOT NULL REFERENCES achievement(code),
  progress_hours REAL DEFAULT 0,
  unlocked_at INTEGER,
  PRIMARY KEY (user_id, achievement_code)
);

CREATE TABLE streak (
  user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  current_days INTEGER DEFAULT 0,
  longest_days INTEGER DEFAULT 0,
  last_focus_date TEXT
);

CREATE TABLE notification_meta (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  channel_key TEXT NOT NULL,
  app_id TEXT,
  title TEXT,
  body TEXT,
  group_key TEXT,
  received_at INTEGER NOT NULL,
  is_dismissed INTEGER DEFAULT 0,
  is_read INTEGER DEFAULT 0
);

CREATE TABLE guilt_notification (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  time_of_day TEXT NOT NULL CHECK(time_of_day IN ('MORNING','EVENING')),
  emotion TEXT NOT NULL,
  shown_count INTEGER DEFAULT 0
);

CREATE TABLE guilt_schedule (
  user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  next_morning_at INTEGER,
  next_evening_at INTEGER,
  suppressed_until INTEGER,
  last_click_at INTEGER
);

CREATE TABLE entitlement (
  user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('NONE','TRIAL','ACTIVE','GRACE','EXPIRED')),
  product_id TEXT,
  expires_at INTEGER,
  is_pro INTEGER DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE offer (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                 -- GIFT_BOX | EXIT_DOWNSSELL | SPIN
  discount_percent INTEGER,
  payload_json TEXT,
  shown_at INTEGER,
  expires_at INTEGER,
  accepted INTEGER DEFAULT 0
);

CREATE TABLE experiment_assignment (
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  flag TEXT NOT NULL,
  variant TEXT NOT NULL,
  assigned_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, flag)
);

CREATE TABLE analytics_event (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  name TEXT NOT NULL,
  props_json TEXT,
  ts INTEGER NOT NULL
);
CREATE INDEX idx_evt_ts ON analytics_event(ts);
```

### 4.2 Enums

```kotlin
enum class Category { DISTRACTING, PRODUCTIVE, OTHERS }
enum class FocusMode { TIMER, STOPWATCH, POMODORO }
enum class SessionState { CONFIGURED, RUNNING, PAUSED, BREAK, COMPLETED, REVIEWED, ABANDONED }
enum class BlockType { APP, SHORTS, REELS, WEBSITE, ADULT, NOTIFICATION }
enum class Visibility { PUBLIC, PRIVATE }
enum class EntitlementStatus { NONE, TRIAL, ACTIVE, GRACE, EXPIRED }
enum class LeagueTier { BRONZE, SILVER, GOLD, PLATINUM }
enum class GuiltTime { MORNING, EVENING }
enum class PermissionState { NOT_REQUESTED, RATIONALE, REQUESTED, GRANTED, DENIED, PERMANENTLY_DENIED }
```

### 4.3 Key-value preferences (DataStore)

`onboarding_done`, `onboarding_variant`, `onboarding_secs`, `daily_goal_minutes`, `focus_mode_last_used`, `focus_duration_last_used`, `break_count_last_used`, `notification_sound_focus_start`, `notification_sound_focus_end`, `notification_sound_break_start`, `notification_sound_rega`, `language`, `guilt_enabled`, `guilt_suppressed_until`, `price_variant`, `offer_countdown_ends_at`, `strict_mode_enabled`, `last_device_id`, `secure_prefs` (encrypted; excluded from backup).

---

## 5. State machines

### 5.1 Focus session `[A02]`

```
CONFIGURED --Start--> RUNNING
RUNNING --Pause--> PAUSED
PAUSED --Resume--> RUNNING
RUNNING --BreakStart--> BREAK
BREAK --BreakEnd--> RUNNING
RUNNING --TimerExpiry--> COMPLETED
RUNNING --UserAbandon--> ABANDONED
COMPLETED --Save--> REVIEWED
COMPLETED --Delete--> ABANDONED
```

Rules:
- Exactly one session may be `RUNNING`/`PAUSED`/`BREAK` at a time. Enforce with a DB unique partial index or repository check.
- `ultra_focus=1` disables BREAK transitions.
- `mode=POMODORO` requires entitlement; gate before CONFIGURED.
- On process death, persisted `started_at` + `planned_minutes` reconstruct elapsed time; do not reset timer.
- On device reboot, if session was RUNNING, mark ABANDONED with reason `REBOOT` and notify.

### 5.2 Block evaluation `[A03]`

```
DISABLED --Enable/Schedule--> ACTIVE
ACTIVE --Match rule--> TRIGGERED
TRIGGERED --Show blocker--> SHOWN
SHOWN --User dismiss/cooldown--> COOLDOWN
COOLDOWN --cooldown elapsed--> ACTIVE
ACTIVE --Rule removed--> DISABLED
```

Cooldown default 30 s to avoid blocker loops `[A04]`.

### 5.3 Entitlement

```
NONE --Purchase/Restore--> ACTIVE
NONE --TrialStart--> TRIAL
TRIAL --Expiry--> GRACE (3 days) --> EXPIRED
ACTIVE --Refund/Expiry--> EXPIRED
EXPIRED --Restore--> ACTIVE
```
All gates read `is_pro` from local entitlement cache, refreshed on app foreground and on purchase events. Fail closed on unknown state (treat as non-Pro) `[A05]`.

### 5.4 Permission flow

```
NOT_REQUESTED -> RATIONALE (in-app explanation) -> REQUESTED
REQUESTED -> GRANTED | DENIED
DENIED -> RATIONALE (if !shouldShowRequestPermissionRationale -> PERMANENTLY_DENIED)
PERMANENTLY_DENIED -> Settings deep link only
```
Usage Access is a Settings toggle, not a runtime permission: detect via `AppOpsManager` / `UsageStatsManager` query and route to `Settings.ACTION_USAGE_ACCESS_SETTINGS`.

---

## 6. Module specifications

### 6.1 Auth & device linking

**Behavior:** Google Sign-In only. On success:
1. Send id token to `POST /auth/google_sign_in` (PROPOSED).
2. Receive user profile + device list.
3. If account has a linked device that is not this device → show **DeviceLinkSheet**:
   - Text: "Your account is already linked with **{model}**"
   - "Do you want to switch your account to this device?"
   - Buttons: **Switch to this device** (reassign current device) / **Add as new device**
4. `Add as new device` → confirmation: "Your previous data will not be imported to this device. Are you sure?" → Confirm/Cancel. Confirm creates a new `device` row; local data starts fresh; cloud data is not pulled.
5. No guest mode, no email/password `[observed]`.

**Edge cases:** offline sign-in → cached session if token valid, else blocking error with retry; token refresh failure → logout to sign-in; duplicate device id → treat as this device.

**Acceptance:** A1–A5 in §14.

### 6.2 Onboarding engine

**Variant selection** (server flag `ONBOARDING_FLOW_VARIANT`, fallback `SHORT`) `[A06]`: `SHORT`, `STANDARD`, `C68`.

**SHORT flow screens and data captured:**
| Step | Screen | Captures |
|---|---|---|
| 1 | Intro | — |
| 2 | Rega greeting (2 dialogue lines) | first name from profile |
| 3 | Q1 "Preparing for any exams?" | yes/no |
| 4 | Q2 "Which exam?" | enum |
| 5 | Rega personalized line | derived |
| 6 | "Build consistency first" | — |
| 7 | Q3 daily focus goal | 120/240/360/480 min |
| 8 | Widget upsell | skip/add |
| 9 | Q4 study schedule | time block enum |
| 10 | Schedule confirmation | — |
| 11 | Focus groups intro | — |
| 12 | Q5 group suggestions | join/skip |
| 13 | "Your {exam} routine is set" | — |
| 14 | Ultra focus intro | — |
| 15 | Q6 study source | enum |
| 16 | Q7 problems (multi-select) | set |
| 17–18 | Rega lines + testimonials | — |
| 19–22 | 4 demo videos | — |
| 23 | Permission rationale | — |
| 24 | "You've joined 5M+" proof | — |
| 25 | "Regain blocks reels till {exam}" | — |
| 26–28 | Gift box → offer → paywall | decline/skip |
| 29 | Exit downsell → mini-game | decline |
| 30 | Usage-access rationale + Allow | permission |
| 31 | App selection sheet | block targets |
| 32–34 | Guided 2-min focus → review → home | session |

**Rules:** every answer must be persisted immediately (crash-safe); back navigation must return to previous question with selection preserved; no step may be skipped except where an explicit Skip exists; progress bar reflects step index.

**Personalization:** store `exam_goal`; every copy template takes `{exam}`, `{first_name}`, `{goal_hours}`. Provide fallback when null.

### 6.3 Usage engine

**Platform:** `UsageStatsManager.queryUsageStats(INTERVAL_DAILY, ...)` plus foreground-service sampling for sub-minute precision `[A07]`.

**Categorization algorithm** (PROPOSED — `[A08]`):
1. Load bundled category map (package → category) + server-synced overrides.
2. If package in study-app list → PRODUCTIVE.
3. Else if package in social/short-form/game list → DISTRACTING.
4. Else OTHERS.
5. User may override per app; override wins.
6. Recompute daily aggregates at midnight and on app foreground.

**Outputs:** per-app minutes, category totals, weekday bars, hourly timeline, persistent notification "Distracting Usage: Xm • now / Total Usage: Ym".

### 6.4 Blocking engine

**Rule evaluation order** `[A09]`:
1. If no active focus session and no always-on limit → skip.
2. For each enabled `block_target`, check current foreground package/surface.
3. For `SHORTS`/`REELS`, use AccessibilityService to inspect `window State → root node → child view IDs` and match configured resource-id patterns `[A10]`.
4. For `WEBSITE`/`ADULT`, match browser URL via Accessibility text or browser intent extras `[A11]`.
5. For `NOTIFICATION`, use NotificationListenerService to suppress matching notifications.
6. If limit exceeded: `strict_block_enabled=1` → full blocker Activity; else warning + optional emergency-use grant (decrement counter) `[A12]`.

**Blocker Activity:** `singleTask`, `excludeFromRecents=true`, full-screen, shows "blocked" content and an exit path that respects cooldown. Do not use system overlay unless the user explicitly enables the floating bubble and grants `SYSTEM_ALERT_WINDOW`.

**Accessibility service config** (own service, own XML):
```xml
<accessibility-service
  android:accessibilityEventTypes="typeWindowStateChanged|typeWindowContentChanged"
  android:accessibilityFeedbackType="feedbackGeneric"
  android:accessibilityFlags="flagReportViewIds|flagRetrieveInteractiveWindows"
  android:canRetrieveWindowContent="true"
  android:notificationTimeout="300"
  android:settingsActivity="...SettingsActivity" />
```
Narrower than the observed original (`0xffffffff`) by design `[A13]`.

**Device Admin policy** (only if user opts into Strict Mode):
```xml
<device-admin>
  <uses-policies>
    <force-lock />
  </uses-policies>
</device-admin>
```
Must be revocable from UI at any time; revoke automatically if entitlement lapses `[A14]`.

### 6.5 Focus engine

See state machine §5.1. Screen specs in §7. Key rules:
- Countdown uses absolute `endAt` timestamp, not tick counting, so background suspension is safe.
- Pause stores remaining ms.
- Break count/duration configurable; Ultra focus removes breaks.
- Completion computes productive/distracting minutes from `usage_event` rows whose interval overlaps the session.
- Session review Save writes title/notes/tag and updates streak.

### 6.6 Schedule engine

- CRUD for `schedule`; days bitmask; enabled toggle.
- Local alarms via `AlarmManager.setExactAndAllowWhileIdle` for schedule start/end `[A15]`; reschedule on boot, timezone change, app update.
- Suggested templates shipped locally: Morning 06:00–08:00 Mon–Fri, Afternoon 14:00–16:00 Mon–Fri, Evening 18:00–20:00, Night 20:00–22:00.
- Free tier allows **1** active schedule; second create → PRO gate.
- "Add to calendar" launches system calendar intent with event details; optionally write via CalendarContract if permission granted `[A16]`.

### 6.7 Community engine

- Suggested groups from API; fields: id, name, emoji/image, member_count, category, region.
- Join → `group_member` row → detail screen.
- Leaderboard: weekly sum of `focus_session` minutes per member, ordered desc; league tier thresholds `[A17]`: GOLD ≥ 15h/wk, SILVER ≥ 8h, BRONZE < 8h.
- Live presence: client heartbeat every 30 s while session active with `current_focus_minutes`; mark NOT_FOCUSING after 2 min no heartbeat `[A18]`.
- Group settings: rename, about, category, visibility, region, members, wake-up-notifications toggle, delete group (owner only).
- Invite: share intent + copy deep link `https://<your-domain>/group/{id}`.
- Leaderboard and Live visible to non-members (conversion pattern) `[observed]`.

### 6.8 Gamification

- 16 achievements at 1, 3, 5, 10, 15, 25, 50, 75, 100, 150, 200, 250 h plus four custom ones you define `[A19]`; original only revealed 12 names.
- Progress bar per badge; unlock on cumulative focus hours.
- Streak: increment when a session completes on a new local date; reset if >1 day gap; freeze via "streak freeze" item if implemented.
- League badges on leaderboard avatars.

### 6.9 Notification & retention engine

**Channels** — create all with stable IDs:
`focus_timer`, `monitor_service`, `focus_guilt_trip`, `focus_mode_start`, `focus_mode_end`, `focus_completed`, `focus_inactivity`, `floating_bubble`, `offer_countdown`, `coin_reward`, `free_trial_reminder`, `subscription_expired`, `weekly_report`, `education_app`, `app_reminder_check`, `fcm_default`, `blocked_website`, `group_message`, `payment`, `backup_restore`.

**Guilt engine** `[A20]` (mirrors observed):
- Seed 40 notifications: 20 MORNING, 20 EVENING, each `{title, subtitle, emotion}` with six emotion art keys.
- On installation, seed table once.
- On each focus completion or daily timer, schedule morning and evening workers within windows 08:00–11:00 and 18:00–22:00 local `[A21]`.
- Pick least-recently-shown entry for that time slot; increment `shown_count`.
- Suppress if no completed focus session in last 7 days; resume when one occurs.
- Channels: importance default/high, lights + vibration, app-specific sound.
- Offer opt-out in settings (`guilt_enabled`).

**Other notifications:** focus start/end, break start, weekly report, offer expiry, free trial reminder, group wake-up, education-app nudge, blocked-website warning, FCM push.

**Sound manager:** four toggles — Focus Session Start, Focus Timer End, Focus Timer Break Start, mascot sound — all default ON.

### 6.10 Monetization & entitlements

**Gates** (all require `is_pro`): Pomodoro, Ultra focus, unlimited schedules, Block Shorts, YouTube Study Mode, Block Adult Content, Browser Study Mode, Block Notifications, strict app-limit block, three Strict Mode protections.

**Paywall:** 70% style discount display, live countdown stored in prefs, two plans (annual pre-selected + monthly), testimonial card, payment method selector (QR/UPI), "Ask parent/guardian", restore purchases, legal line. Do **not** hardcode a real countdown that expires permanently — reset per offer instance `[A22]`.

**Exit flow:** close → downsell with goal-vs-cost framing → decline → gamified offer interaction → then permission rationale. Keep permission request independent of purchase outcome.

**Price experiments:** flag-driven variants; always log assignment; never show a price that differs from the store product without clear disclosure.

### 6.11 Widgets

Three Glance widgets: Daily focus goal (ring + "Keep going!"), Usage, Phone Unlock count. Each reads repository, has a tap action deep-linking to the relevant screen. Update via WorkManager every 30 min `[A23]`.

### 6.12 Settings

12 rows: Subscription, Add Widgets (NEW badge), Notification sound, Language, Our Mission, Privacy Corner, Wall of Love, Send Feedback, Share, Rate, Legal, Logout.
Send Feedback / Help both open a category chooser (Report an issue / Share an idea / Appreciate the team) with Continue → text form → submit.
Privacy Corner explains data use and offers "Delete your data" with a two-step confirmation.

### 6.13 Observability

Emit events named `<Feature>: <Action>` (e.g. `OB Short 2: Rega Greeting Shown`, `Focus: Session Completed`, `Guilt Notification: Shown`, `Paywall: Plan Selected`). Log screen views, gate exposures, permission results, errors. Use remote flags for variants, prices, guilt timing, ad frequency, service checks. Never log PII or email.

---

## 7. Screen specifications

For each screen: **Elements / States / Actions / Error cases**.

### 7.1 Onboarding screens
- **Intro** — headline, hero video (ExoPlayer loop), primary button `short_onboarding_continue`, rotating footer carousel (3+ messages). States: video loading/playing/error (show static fallback). Errors: video decode fail → poster image.
- **Rega dialogue** — mascot, speech bubble with 1..n lines, Continue/Start Focus button. Tap bubble optionally advances line.
- **Question screens (single-select)** — question bubble, 2–6 option cards, Continue disabled until selected, progress bar. Selected state shows check icon. Errors: none.
- **Q7 multi-select** — same but multiple checks; Continue requires ≥1.
- **Widget upsell** — 3-card carousel, Add Widget / Skip.
- **Schedule setup** — 4 fixed time blocks with emoji + "You can edit the time later", Continue.
- **Group suggestions** — group cards with Join, Continue, Skip.
- **Demo videos** — ExoPlayer full-bleed, title, Continue. Skip video on tap.
- **Testimonials** — carousel of cards, Continue.
- **Gift box** — intro → 3 boxes → select → reveal → paywall.
- **Paywall** — as §6.10. Errors: billing unavailable → show restore/manual path, never crash.
- **Permission rationale** — title, 3 disclosure bullets, Allow card, "Why these permissions?" expander.
- **App selection** — categorized app list with toggles, search, per-app sub-options, Continue. Requires ≥1 app `[observed validation]`.

### 7.2 Main screens
- **Focus home** — profile avatar → profile; hourglass → calendar; ring with today's minutes + goal; PRO banner with countdown; Screen Time card → Usage Stats; Upcoming schedule card → Schedule; Start focus timer → setup; bottom nav. Loading: show zeros then hydrate.
- **Focus setup** — mode tabs, focus time row, break row, blocked apps count, Ultra focus gate, Continue. State: last mode persisted.
- **Duration picker** — two wheels (hours 0–2, minutes 15–35 step 5), Confirm.
- **Break config** — number of breaks (stepper), break duration (picker).
- **Session** — chronometer, pause, break, shortcuts, cross-promo header.
- **Review** — totals, productive/distracting, editable title/notes/tag, Save/Delete.
- **Progress** — Day/Week/Month, ring, Edit Goal stepper, hourly summary, tags, sessions.
- **Schedule** — active schedule cards with toggle, suggested carousel, Create Schedule (gated), Progress.
- **Groups** — Your groups, Create Group, Suggested groups + View all.
- **Group detail** — header, Leaderboard/Live tabs, Join Group CTA for non-members, invite card.
- **Group settings** — 4 rows; sub-screen with editable fields + Delete group.
- **Blocks** — App Limits, Block Shorts (PRO), Other blocks (PRO), Strict protections (PRO), Help.
- **App picker** — categorized list, search, usage values, Add.
- **App-limit detail** — limit, emergency uses, reminders, strict gate, Save.
- **Profile** — identity, PRO card, Total Time Focused, achievements preview.
- **Achievements** — featured badge, "Focus milestones 0/16", grid of badges with progress.
- **Account Settings** — 12 rows.
- **Usage Stats** — Daily/Weekly, category chips, bar chart, category totals, app list, Add Widget.
- **Help/Feedback** — three radio categories, Continue.

---

## 8. Platform integration checklist

| Capability | Android API | Manifest / config | Fallback if denied |
|---|---|---|---|
| Notifications | `POST_NOTIFICATIONS` (13+) | — | In-app banner explaining; no crash |
| Usage data | `PACKAGE_USAGE_STATS` | Settings intent | Manual app selection still works |
| Page-level detection | `BIND_ACCESSIBILITY_SERVICE` | Service + config XML | Disable Shorts/Reels blocking, show explanation |
| Floating bubble | `SYSTEM_ALERT_WINDOW` | Settings intent | Blocker Activity only |
| Device admin | `BIND_DEVICE_ADMIN` | Receiver + policy | Disable Strict Mode protections |
| Notification reading | `BIND_NOTIFICATION_LISTENER_SERVICE` | Settings intent | Disable notification blocking |
| Exact alarms | `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM` | permission | Inexact alarms |
| Boot persistence | `RECEIVE_BOOT_COMPLETED` | receiver | Reschedule on next launch |
| Foreground service | `FOREGROUND_SERVICE` + type | service declaration | Session runs in-process only |
| Camera | `CAMERA` | optional | Disable profile photo |

Minimum SDK 26 `[A24]`. Use WorkManager for delays > 60 s, AlarmManager for short exact alarms `[A25]`.

---

## 9. Algorithms (proposed where unobservable)

1. **Categorize app(package)** — see §6.3.
2. **Compute session split** — sum `usage_event.duration_ms` overlapping session, grouped by category, convert to minutes; `productive + distracting + others = actual`.
3. **Detect Shorts surface** — Accessibility node match: package in {youtube, instagram} AND (viewId contains `shorts`/`reel` OR text contains `Shorts`/`Reels`) AND node is scrollable/fullscreen `[A10]`.
4. **Pick guilt notification** — from table filtered by time slot, order by `shown_count ASC, id ASC`, limit 1.
5. **Assign experiment variant** — `hash(userId + flag) % 100` into configured buckets; persist assignment; never re-roll.
6. **Evaluate limit** — `used_today >= daily_limit_minutes`; if emergency remaining > 0 offer "Use emergency" (decrement); else strict → block, warn → notify.
7. **League tier** — thresholds in §6.7.
8. **Streak update** — on session completion: if `last_focus_date == today` no change; if yesterday → +1; else reset to 1.

---

## 10. Proposed API contracts (NOT observed — design your own backend)

All payloads JSON, bearer token auth. These are sketches `[A26]`.

```
POST /auth/google_sign_in        { idToken } -> { token, user, devices[] }
POST /auth/refresh_token         { refreshToken } -> { token }
GET  /auth/backup/meta           -> { linkedDeviceIds[] }
POST /auth/backup/save           { payload } -> { version }
POST /auth/backup/restore        { version } -> { payload }
POST /auth/backup/delete         {} -> { ok }

GET  /groups/suggested?category=&region= -> Group[]
POST /groups/create              { name, description, category, visibility, region } -> Group
POST /groups/{id}/join           {} -> GroupDetail
GET  /groups/{id}/leaderboard?week= -> LeaderboardEntry[]
GET  /groups/{id}/live           -> LivePresence[]
POST /groups/{id}/wake           { userIds[] } -> { ok }

POST /usage/sync                 { events[] } -> { accepted }
POST /guilt/feedback             { notificationId, action } -> { ok }
GET  /config/flags               -> { flags: {...} }
POST /events                     { name, props, ts } -> { ok }

GET  /entitlement                -> { status, productId, expiresAt, isPro }
POST /entitlement/restore        { receipt } -> Entitlement
POST /entitlement/validate       { receipt } -> Entitlement
```

Error envelope: `{ "error": { "code": "...", "message": "...", "retryable": bool } }`. All clients must handle 401 (refresh then retry once), 429 (backoff), 5xx (offline queue), and timeout.

---

## 11. Failure modes and edge cases

| Scenario | Required behavior |
|---|---|
| No network at launch | Cached user/entitlement used; offline queue for events; UI shows non-blocking banner |
| Accessibility service killed | Show "service inactive" banner with one-tap re-enable; do not pretend blocking works |
| Usage access revoked mid-session | Stop blocking, mark session `ABANDONED` reason `PERMISSION_LOST`, prompt rationale |
| Notification permission denied | All session notifications disabled; session still functional |
| Battery optimization kills service | Foreground service with visible notification; guide user to exempt |
| Device reboot during session | Mark abandoned, reschedule alarms, restore schedules |
| Timezone change | Recompute daily resets and schedule times |
| Two schedules overlapping | Both allowed; union of block windows |
| Payment success but entitlement not synced | Poll entitlement up to 24 h with exponential backoff; show "restoring" state |
| Duplicate guilt notifications | Dedupe by `(user, date, time_of_day)` unique constraint |
| Group deleted by owner | Remove membership locally; show toast; navigate back |
| Deep link to deleted group | Show not-found screen with suggested groups |
| Video asset fails to load | Static poster + Continue still works |
| Language change mid-onboarding | Re-render without losing answers |
| Data deletion requested | Two-step confirm; delete local DB + call backend delete; sign out |

---

## 12. Android manifest essentials

```xml
<uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
<uses-permission android:name="android.permission.PACKAGE_USAGE_STATS"/>
<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW"/>
<uses-permission android:name="android.permission.BIND_ACCESSIBILITY_SERVICE" android:protectionLevel="signature"/>
<uses-permission android:name="android.permission.BIND_DEVICE_ADMIN" android:protectionLevel="signature"/>
<uses-permission android:name="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE" android:protectionLevel="signature"/>
<uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE"/>
<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED"/>
<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM"/>
<uses-permission android:name="android.permission.INTERNET"/>
<uses-permission android:name="android.permission.VIBRATE"/>
<uses-permission android:name="android.permission.WAKE_LOCK"/>
```
Activities/services/receivers with correct `exported` flags; blocker Activity `exported=false` unless deep-linked; widget receivers require `android:exported="true"` with permission.

---

## 13. Build order and dependency graph

```
1 core:model + core:data + core:ui (2-3 days)
2 feature:auth + device link
3 feature:onboarding (questionnaire engine first, then screens)
4 core:platform (usage, notifications, permissions)
5 feature:focus (timer + session + review)  <-- first end-to-end vertical slice
6 feature:blocking (limits → targets → a11y detection)
7 feature:schedule + alarms + calendar
8 feature:notifications + guilt engine
9 feature:groups + leaderboard + live
10 feature:gamification
11 feature:monetization + gates
12 feature:widgets + settings + localization
13 analytics/flags polish
14 hardening: failure modes §11, acceptance tests §14
```
Rationale: get a working focus→review→home loop before adding blocking, because every other feature depends on session data.

---

## 14. Acceptance tests

| ID | Test | Pass condition |
|---|---|---|
| A1 | Sign in with Google, no linked device | Lands on onboarding intro |
| A2 | Sign in with account linked to another device | Device link sheet shows that model; both choices work |
| A3 | Add as new device → Confirm | Data-not-imported warning shown; fresh local data |
| A4 | Offline launch with cached token | Home loads with banner, no crash |
| A5 | Token refresh failure | Returns to sign-in cleanly |
| O1 | Complete SHORT onboarding | All 7 answers persisted; reaches home |
| O2 | Change answer via Back | Previous selection restored |
| O3 | Kill app mid-onboarding | Resumes at same step |
| U1 | Use app 30 min, open Usage Stats | Correct per-app and category minutes |
| U2 | Change app category manually | Totals update within 1 min |
| B1 | Set limit 20m, use emergency | Counter decrements; warning shown |
| B2 | Strict block enabled, limit reached | Blocker Activity shown; app cannot be opened until reset |
| B3 | Accessibility service killed | Banner shown; blocking disabled safely |
| B4 | Shorts detection | Blocker triggers only on Shorts surface, not watch page |
| F1 | Start 25m timer, background app 10m, return | Remaining time correct (absolute clock) |
| F2 | Pause/resume | Remaining ms preserved |
| F3 | Complete session | Productive/distracting split matches usage events |
| F4 | Reboot during session | Session ABANDONED reason REBOOT |
| F5 | Pomodoro without PRO | PRO gate shown, timer not started |
| S1 | Create second schedule without PRO | PRO gate shown |
| S2 | Reboot | Schedules and alarms restored |
| G1 | Create private group | Invite screen appears; copy link works |
| G2 | Open public group before joining | Leaderboard + Live visible; Join CTA present |
| G3 | Live presence | Updates within 30 s; NOT_FOCUSING after 2 min idle |
| N1 | Guilt notifications | Morning/evening delivered once; shown_count increments |
| N2 | 7 days inactive | Suppressed; resumes after next focus |
| N3 | Four sound toggles | Each independently persists |
| M1 | Every gate | Non-Pro sees gate; Pro sees feature |
| M2 | Payment success, entitlement lag | "Restoring" state, no duplicate charge |
| W1 | Widgets | Render current values; tap deep-links correctly |
| E1 | Delete data | Two-step confirm; local + remote deleted; signed out |
| E2 | Language switch | All visible strings update; answers preserved |

---

## 15. QA checklist for "no problems in final program"

- [ ] No screen crashes on null/empty data (empty groups, zero usage, missing exam goal).
- [ ] Every button has a disabled state and an error path.
- [ ] Every network call has timeout + retry + offline behavior.
- [ ] All persisted state survives process death and reboot.
- [ ] Entitlement checked server-side for gated content, not only client-side.
- [ ] Permission-denied paths never dead-end.
- [ ] Blocker never traps the user permanently: always an exit + cooldown.
- [ ] Notifications are grouped and dismissible where appropriate.
- [ ] WorkManager jobs are idempotent.
- [ ] Analytics never contains email/name/tokens.
- [ ] Remote flags have safe local defaults.
- [ ] Accessibility service requests only the event types it uses.
- [ ] Device admin can be removed from UI in one tap.
- [ ] All dates/times respect device timezone and 12/24h setting.

---

## 16. Assumptions register

| ID | Assumption |
|---|---|
| A01 | Room schema is newly designed to cover observed fields; original schema only partially recovered |
| A02 | Focus session state machine inferred from observed UI transitions |
| A03 | Block rule lifecycle proposed |
| A04 | 30 s cooldown proposed |
| A05 | Fail-closed entitlement proposed |
| A06 | Variant names from analytics events; values inferred |
| A07 | Sub-minute precision requires sampling; original method unknown |
| A08 | Categorization algorithm not observable; proposed |
| A09 | Rule order not observable; proposed |
| A10 | Shorts/Reels detection via view-id patterns proposed |
| A11 | Website matching via a11y text/intent proposed |
| A12 | Emergency-use semantics inferred from field name |
| A13 | Narrower a11y config chosen deliberately for privacy |
| A14 | Auto-revoke admin on lapse observed in strings; UI proposed |
| A15 | Exact alarms for schedules proposed |
| A16 | Calendar write permission model proposed; original may only use intent |
| A17 | League thresholds proposed (observed tiers, not cutoffs) |
| A18 | Heartbeat/presence timing proposed |
| A19 | Four of 16 achievement names unknown; invent your own |
| A20 | Guilt engine structure strongly evidenced; timing windows proposed |
| A21 | 08–11 / 18–22 windows proposed |
| A22 | Countdown resets per offer proposed |
| A23 | Widget refresh interval proposed |
| A24 | minSdk 26 proposed |
| A25 | Alarm vs WorkManager split observed in strings |
| A26 | All API contracts are proposed, never observed |
| A27 | Price values observed for IN region only |
| A28 | Deep-link domain proposed; original likely `link.regainapp.ai` |
| A29 | Group region semantics inferred from one observed value |
| A30 | Post-purchase Pro behavior inferred from gates, not observed |

---

## 17. Legal and ethical note

Do not reuse the original app's name, logo, mascot artwork, voice/copy strings, videos, or backend endpoints. The reports document behavior for learning; copy text appears verbatim only as evidence. Build your own assets, write your own copy, and use your own backend and payment account. Implement coercive features (Strict Mode, guilt notifications) with explicit, informed, revocable opt-in — do not implement hidden persistence or anti-uninstall tricks that trap users. Respect platform policy and app-store review guidelines.

---

## 18. PRO-only feature reference (complete list)

| # | Feature | How it works / why gated |
|---|---|---|
| 1 | **Pomodoro timer** | Alternative timer mode with fixed Focus 25 min ↔ Break 5 min cycles. Gate shown on selecting the tab: "Study better with Pomodoro sessions". |
| 2 | **Ultra focus** | Toggle in focus setup: "Achieve non stop focus" — removes breaks and applies stronger blocking. Gate shown on tap. |
| 3 | **Unlimited schedules** | Free tier allows one active schedule. Creating another opens a 6-slide carousel ending "Add Unlimited Schedules — Keep your study routine organised". |
| 4 | **Block Notifications** | Suppresses notifications from other apps during study; requires NotificationListener. Carousel: "Silence distracting notifications so you can focus without interruptions". |
| 5 | **Block Shorts** | Detects and blocks YouTube Shorts surface via Accessibility page detection. Carousel: "No more endless scrolling". Also a dedicated row in Blocks. |
| 6 | **YouTube Study Mode** | Whitelist: only study channels allowed; other YouTube pages blocked. Carousel: "Watch only study channels". |
| 7 | **Block Adult Content** | Blocks adult websites in browser. Carousel: "Stay away from adult websites". |
| 8 | **Browser Study Mode** | Whitelist of study sites; other browsing blocked. Carousel: "View only sites you study from". |
| 9 | **Strict block for App Limit** | When daily limit reached, app is fully blocked instead of just warned. Upsell: "Block Distracting Apps completely once you reach the daily limit". |
| 10 | **Block Regain app uninstall** | Device-admin-based protection preventing uninstall/logout. Blocks tab: "Cannot uninstall or log out of the Regain app". |
| 11 | **Block split screen** | Prevents using blocked apps in split-screen mode. "Cannot use blocked apps in split screen". |
| 12 | **Block floating window** | Prevents using blocked apps in pop-up/floating windows. "Cannot use blocked apps in floating window". |

Additional PRO-adjacent observations: "Pro Member" badge in group Live tab; PRO banner with countdown on home; PRO card in profile ("Unlock 2x focus with strict mode and more features"); cloud backup/restore tied to account appears to favor Pro (`isPro=false` triggers admin revocation). These are not separately gated screens but reinforce the entitlement layer.

---

## 19. Additions to the PRO list (from the app's own comparison screen)

Source: the app's own PRO comparison matrix, supplied as two screenshots by the project owner.

**This section is ADDITIVE — nothing from §18 is removed.** Keep every feature documented in §18 (Pomodoro, Ultra focus, unlimited schedules, Block Notifications, Block Shorts, YouTube Study Mode, Block Adult Content, Browser Study Mode, strict app-limit block, uninstall protection, split-screen protection, floating-window protection). The screenshots add one genuinely new feature, confirm several others, and supply exact labels.

The owner explicitly excluded **Premium Themes** and **Science-Backed Music** from implementation — those two remain the only exclusions.

| # | Exact label from screenshot | How it works / implementation |
|---|---|---|
| 1 | **Pomodoro Timer** | Third timer mode with fixed Focus 25 min ↔ Break 5 min cycles. Gate on selecting the tab: "Study better with Pomodoro sessions". Check entitlement before entering `CONFIGURED` state. |
| 2 | **YouTube Study Mode** | Whitelist: only study channels/pages allowed on YouTube; other pages blocked. Implement via Accessibility page detection + channel allowlist. |
| 3 | **Block Shorts & Reels** | Combined YouTube Shorts + Instagram Reels detection via Accessibility node/view-id matching → blocker Activity. Earlier separate labels "Block Shorts"/"IG Reels" are this one feature. |
| 4 | **Stricter Focus Sessions** | Umbrella for the coercive layer: Ultra Focus (no breaks) + strict app-limit enforcement + bypass-route blocking. Implement as `ultra_focus=1` plus protections #6 and #8. |
| 5 | **Block Phone home screen** | **NEW — from screenshot, not implemented in the APK we inspected.** Decompilation showed the original's `ProxyLauncherActivity` merely forwards to the real launcher, so this needs new design: declare `ACTION_MAIN`+`CATEGORY_HOME`, request default-launcher role via `RoleManager.createRequestRoleIntent(RoleManager.ROLE_HOME)`, and during a strict session redirect Home to an in-app "focus active" screen that exits only via Pause/End. Must be opt-in, explained, releasable in one tap. `[A31]` |
| 6 | **Prevent Regain App Uninstall** | Device-admin protection against uninstall/logout. Policy only needs `force-lock`. Auto-revoke when entitlement lapses; always removable from UI. |
| 7 | **Block Notifications** | Suppresses other apps' notifications during focus via `NotificationListenerService`, requiring explicit Settings grant. Original ships a ~1.7 MB server-synced channel metadata catalogue. |
| 8 | **Block Split Screen & Floating Window** | Combined protections. Detect `isInMultiWindowMode()` / `isInPictureInPictureMode()` plus Accessibility window type and trigger blocker. |

**Excluded:** Premium Themes, Science-Backed Music — no implementation, no gate, no mention in paywall copy.

**Keep from earlier sections (observed at runtime, not rows in the comparison matrix):** unlimited schedules (free tier = 1), strict block for app limit, Block Adult Content and Browser Study Mode as part of the blocking engine, PRO banner/countdown, "Pro Member" badge, profile PRO card.

| ID | Assumption |
|---|---|
| A31 | **Corrected after decompilation.** `ai.blox100.ProxyLauncherActivity` was decompiled: `onCreate()` calls `forwardToRealLauncher()` then `finish()`; `getRealLauncher()` resolves the user's actual launcher via a `GetUserSelectedLauncher` use case and returns its `ComponentName`. It is a **pass-through proxy, not a blocker**. The original version inspected does NOT implement Home blocking in code despite the PRO matrix advertising it. Implementing "Block Phone home screen" therefore requires **new design**: default-launcher role + redirect during a strict session. Treat as a feature to build, not behavior to copy. |
