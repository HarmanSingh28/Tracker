# Regain — Copy, Psychology & Monetization (Static Content Analysis)

Package `ai.regainapp` v76.1.2138 · sources: `logs/dex_strings.txt` (152k strings from `classes*.dex`), `logs/res_strings.txt` (57,079-entry UTF-8 aapt string pool), plus raw JSON assets read directly out of `extracted/base.apk` with Python `zipfile` (read-only). Investigation only — no adb, no device interaction, no modification.

> **Inference labels.** `[EVIDENCE]` = verbatim string from the dump/asset. `[INFERENCE]` = my reading of intent. All quoted strings are exact; where the dump contained CP437 mojibake it was repaired (UTF-8 bytes originally decoded as CP437) and the curly quotes/accents below are the repaired form. Emoji fragments such as `φá╝φ╛ë` are *double*-mojibaked in the string pool and are quoted exactly as they appear there; the raw JSON assets contain the true emoji (☀️ 🏆 🚀 🥊 …).

**Method / search patterns.** Searches used `search_helper.py` (case-insensitive regex over both dumps), printing `String #N` / line hits to `search_out.txt`. Patterns used are quoted in each section, e.g. `/guilt/i`, `/streak/i`, `/₹/`, `/What (JEE|UPSC)/i`, etc. Raw assets were read with pattern `zipfile → res/raw/focus_guilt_trip_notifications.json`, `res/raw/user_reviews.json`, `assets/onboarding/exam_story_reviews.json`.

---

## 1. PSYCHOLOGICAL PERSUASION COPY

### 1.1 The "Focus Guilt Trip" notification system  — pattern `/GuiltTrip|guilt/i`

The app has a purpose-built guilt-trip notification subsystem, with its own DB table, workers, broadcast receiver, analytics events and a 40-entry JSON seed file. `[EVIDENCE]`

| Type | Exact strings (DEX) |
|---|---|
| Model / receiver | `"FocusGuiltTripNotificationReceiver` · `FocusGuiltTripNotification(id=` · `SendFocusGuiltTripNotification` · `SeedFocusGuiltTripNotification$JsonNotification` |
| Workers | `$SendFocusGuiltTripNotificationWorker` · `SendFocusGuiltTripNotificationWorkevening` · `SendFocusGuiltTripNotificationWorkmorning` · `ScheduleFocusGuiltTripNotificationWorker` · `ai.blox100.workers.SendFocusGuiltTripNotificationWorker` |
| Scheduling | `ScheduleFocusGuiltTripNotificationWork` · `FOCUS_GUILT_TRIP_NOTIFICATION_WORKER_SCHEDULED` · `Focus Guilt Trip Notification Worker: Scheduled` · `getStartTimesForGuiltTripNotification` · `A_COACH_EVENING_HOUR_LIST` / `AI_COACH_MORNING_HOUR_LIST` |
| Analytics (morning/evening) | `EVENING_FOCUS_GUILT_TRIP_NOTIFICATION_SHOWN` · `MORNING_FOCUS_GUILT_TRIP_NOTIFICATION_SHOWN` · `Evening Focus Guilt Trip Notification: Shown` · `Evening Focus Guilt Trip Notification: Clicked` · `morning_focus_guilt_trip_notif_clicked` · `evening_focus_guilt_trip_notif_clicked` |
| Suppression / resume | `FOCUS_GUILT_TRIP_NOTIFICATION_SUPPRESSED_INACTIVITY` · `Focus Guilt Trip Notification: Suppressed Due To 7-Day Inactivity` · `Focus Guilt Trip Notification: Resumed After Inactivity` · `FOCUS_GUILT_TRIP_NOTIFICATION_RESUMED` · `LAST_FOCUS_GUILT_TRIP_NOTIFICATION_CLICK_TIMESTAMP` |
| Storage | `CREATE TABLE IF NOT EXISTS focus_guilt_trip_notification (` … `` `id`,`title`,`subtitle`,`time`,`rega_emotion`,`shown_count` `` · `res/raw/focus_guilt_trip_notifications.json` (RES #5040) |
| Emotion variants (RES drawables) | `rega_emotion_begging.webp` · `rega_emotion_excited.webp` · `rega_emotion_folded_hands.webp` · `rega_emotion_point_finger.webp` · `rega_emotion_request.webp` · `rega_emotion_staring.webp` |

`[INFERENCE]` The mascot "Rega" is rendered in one of six emotional faces to match the guilt-trip tone (begging, staring, disappointed, etc.); notifications are scheduled morning and evening and suppressed after 7 days of inactivity, then resumed on return.

### 1.2 Social proof, authority & scale — patterns `/lakh|5M|million students|\bstudents\b/i`, `/testimonial|Wall of Love|AIR 443/i`

| Exact quoted string | Source |
|---|---|
| `We've seen the same problems in 50 lakh students` (DEX) / `We’ve seen the same problems in 50 lakh students` (RES #6292) | Both |
| `has helped **50 lakh** students` | RES |
| `Trusted by 5M+ students` (#8395) · `Trusted by 5M+ students ❤️` (#8933) · `Trusted by %1$s+ students ❤️` (#9428) · `5M+` (#9298) | RES |
| `500,000+ students increased their YouTube study time by 2x` (#8460) | RES |
| `among **{students}** students` · `of **{students}** students` · `{lakh} lakh` | RES |
| `Most students are on reels` (#5765) · `This is where most students stop` (#5783) | RES |
| `Regain helps students stay focused on their studies` (#8041) | RES |
| `Anyone who wants to fight phone addiction and help students to focus better!` (#6926) | RES |
| `Students who focus` (#9297) · `Students' favorite feature` (#6308) | RES |
| `I previously founded an app named Where is my Train which was acquired by Google in 2018. Today, more than 10 crore people use the app every month in India. In 2021, I quit my job at Google and started working on the Regain app to fight phone addiction.` | RES (founder credibility copy) |
| `For the first 2 years, we funded the development of Regain ourselves to keep the app 100%% free. As Regain grew to millions of downloads and students across the world began relying on it everyday, we needed a sustainable way to keep building the app without compromising on our mission to help people kill phone addiction and focus better.` | RES (monetization justification) |
| `Regain’s free plan already helps millions stay focused, while the paid version gives you more control and powerful tools to boost productivity.` (#6915) | RES |

**Testimonial "Wall of Love"** (RES #9602 `Wall of Love`; assets `res/raw/user_reviews.json`, `assets/onboarding/exam_story_reviews.json`, `testimonial_v2_0…10.webp`). Verbatim examples:

- `My screen time reduced from {9 hrs to 5hrs in just one day} with Regain` — Maira Inamdar
- `I went from {8 hours to 3 hours} in just a day of using Regain!` — Anushka Sharma
- `Before Regain my average screen time was 16h and {after Regain it's just 2h!}` — Gargi Prasad
- `No other application offers so many features for free. {A life-changing app!}` — Prajwal Ramesh
- `This app is a {lifesaver for students} struggling to stay off their phones!` — Tech Gamerz
- `I swear once you {start using it, you will literally get zero distractions.} I didn't even study 20 minutes and now straight 2hrs just two days after installing 🤯` — Surya Kumar
- `It's only been three days since I downloaded it, and normally I can't study for more than an hour—but yesterday I managed to stay focused for 5 hours!` — Mahak Jamliya
- `I cleared my JEE exam with AIR 443 rank because of Regain. Best app for students who are struggling to focus` (RES #8389)
- `I'm a JEE aspirant who struggled to study for more than 2 hrs a day. Now I study for at least 6 hrs with Regain.` (RES #8368)
- `{Speechless! This app is just too good for studying.} ✨✍🏻 I completed 3-hour study session, and now I regret not downloading it early. It's truly amazing!` (asset / RES #8358)
- `OMG! I'm loving this app. {It has been a huge support during my exams.} The focus timer is very effective and help me build consistent study sessions.` (RES #8352)
- `{BRO WHO EVER MADE TS APP MWAHHHH} cuss… thank you! It helped me study consistently after a very long time 🩷!!!!!!!!!` (RES #8354)

`[INFERENCE]` Braces `{…}` mark the app's own "highlight" span in rendered testimonials (confirmed by the asset header: `verbatim; {x} = the app's own highlight`).

### 1.3 Social comparison, status anxiety, FOMO & scarcity of time — pattern `/ahead|behind|pulling ahead|is behind you|At this rate|only .*% of today|Just .*% left|More done than left/i`

| Exact quoted string | Psychological lever |
|---|---|
| `You are pulling ahead` (#348) | upward status |
| `Ahead of yesterday.` · `Already ahead.` · `Whole day still ahead.` · `You make it look easy.` · `Hard not to be proud.` (#348–354 block) | affirmation / identity |
| `Ranks are built on days like this` (#5756) | identity framing / long-game |
| `%1$d%% is behind you` (#5775) | downward comparison |
| `More done than left` (#5776) | progress framing |
| `Only %1$d%% of today is left` (#5785) | time scarcity |
| `Just %1$d%% left` (#5787) | time scarcity |
| `This is where most students stop` (#5783) | social proof / drop-off shaming |
| `At this rate, you could lose {%1$s} before your exam.` (#5954) | **fear/loss aversion** |
| `You fall behind your competition` (#7957) | competitive fear |
| `You’re already **{hours} hours** behind` (#8010) | competitive fear, quantified |
| `rega_story_behind_2h.mp3` … `rega_story_behind_12h.mp3` (RES #5236–5240) | voice-over variants of "you're behind by N hours" |
| `No more just five minutes after time's up.` (#6859) | strictness / meta-awareness |
| `Ends by Oct 31` · `Ends in 1 day` · `Ends in %d days` · `Ends in 1 hr` · `Ends in %d hrs` · `Ends in 1 min` · `Ends in %d mins` · `Ends in 0 mins` (#6724–6732) | countdown / urgency |

### 1.4 Streaks, loss aversion & gamification — pattern `/streak/i` (278 DEX + 81 RES hits)

Loss-framed streak warnings (all verbatim RES):

- `You will lose your schedule streak.` (#6294)
- `You will lose your streak if you delete %1$s` (#6630) / `You will lose your streak if you delete %1$s Limit` (#9066)
- `You'll lose your streak if you skip session` (#7120)
- `You'll lose your streak if you stop focusing` (#7159) / `You'll lose your streak if you end session` (#8549)
- `You'll lose your %1$s streak if you choose to use more` (#9064) · `You'll lose your {%1$s} streak if you choose to use more` (#9065)
- `You'll lose your streak if you increase your %1$s limit to %2$s` (#9067)
- `You'll lose your streak if you turn off %1$s Limit` (#9068)
- `You will lose your streak if you turn off %1$s` (#9458)
- `You might lose your streaks. Do you still want to turn off all blocks?` (#9733)
- `Streak lost! Stay within your limit tomorrow to restart.` (DEX)
- `Give up streaks to use more` (DEX)
- DEX events: `APP_LIMIT_STREAK_LOSE_CLOSE`, `APP_LIMIT_STREAK_LOSE_AND_PAUSE_REMINDER`, `APP_LIMIT_STREAK_LOSE_AND_INCREASED_LIMIT`, `APP_LIMIT_OPEN_STREAK_LOSE_SCREEN`, `zen_turn_off_schedule_streak_loose_b_s`, `FM: Ended Session Streak Loose BS Shown`

Positive / reward-framed streak copy:

- `Stay under your limit and I'll reward you with a streak.` (#9040)
- `Stay under your %1$s usage limit to keep earning streaks!` (#9062) / `…to start earning streaks!` (#9063)
- `Continue completing your %1$s schedule to keep earning streaks!` (#9764) / `Complete your %1$s schedule to start earning streaks!` (#9765)
- `Check out your streak now!` (#6401) · `Current Streak` (#6586) · `%1$d-day streak` (#9103) · `Tap to increase streak` (DEX)
- `Congratulations! This is a big win for the day. Let's keep the streak going!` (#6513)
- `Added 1 day streak for testing` / `You will lose your streak if you delete %1$s` — debug strings confirm the mechanic
- `USER_PROPERTY_HIGHEST_STREAK_POINTS` (DEX) — growth-metric instrumentation

Other gamification: `Achievement Unlocked!` (#5716) · `Congrats, you've unlocked an achievement!` (#6510) · `Yay! You have unlocked an achievement φá╝φ╛ë` (#7301) · `Yay! You have unlocked %1$s of pro φá╝φ╛ë` (#7302) · `Level up your focus` (#7441) · `My Stamps` / `Stamp Book` (#9009/#9020) · `%d stamp collected` / `%d stamps collected` (#4037/4038) · `Finish a focus session and stamp it to start your collection.` (#9102) · `Stamped before breakfast.` · `Stamped with the day young.` · `A fresh page, a fresh stamp.` · `Opening stamp, no excuses.` · `Another stamp lands.` · `Spend %1$s coins to give up` (#8997) · `Coins often lead to excessive usage` / `We're removing Coins - here's why:` / `We're replacing coins with emergency uses for app reminders` (#6434/#8754/#8757).

### 1.5 Strict Mode: coercion, shame & "can't escape" framing — pattern `/strict|cheat|cheat|uninstall|can't quit/i`

| Exact quoted string | Notes |
|---|---|
| `Quitting before study time? Strict Mode won't allow it` (#6224) | coercion |
| `Lost motivation? You still can't uninstall us` (#6225) | coercion / uninstall lock |
| `lost motivation you still cant uninstall us` (DEX) | same, internal |
| `No cheating till timer ends.` (#7104) | anti-gaming |
| `We'll throw this in your face when you try to cheat.` (#7245) | shaming |
| `Stops you from rage-uninstalling Regain to cheat` (#7253) | explicit product purpose |
| `You cannot quit till timer ends` (#6307) / `You cannot quit until the focus timer ends` (#8537) | lock-in |
| `You cannot unblock 'Stop focusing' until this session ends` (#6721) | lock-in |
| `You cannot unblock home screen until this session ends` (#7493) | lock-in |
| `You asked me to be strict with you. Let's focus now` (#6718) | identity/commitment callback |
| `Do you commit to focus strictly?` · `Do you commit to focus strictly for your %1$s exam?` (#9086/#9087) | commitment device |
| `We made this session strict to complete it. Let's focus together!` (#9557) | commitment device |
| `Don't get distracted! Make the session more strict by disabling give up button` (#6688) | escalation |
| `You've enabled Strict mode. After using all emergency uses, the app will be locked until tomorrow.` (#7446) | lock-in |
| `Can't turn off while Strict Mode is active.` (#6378) | lock-in |
| `Strict mode turned off!` (#9089) / `Strict mode is on!` (#9081) / `Strict mode is on till %1$s` (#9074) | state copy |
| `Strict mode protections: REMOVED` / `Strict mode protections: SHOWN` (#9082/#9083) | — |
| `This app cannot be used during focus session!` (#5896) | blocking copy |
| `Cette fois, réinstaller est IMPOSSIBLE. Aucune faille. Aucune excuse.` (#45430, FR) | "This time reinstalling is IMPOSSIBLE. No loophole. No excuse." |
| `Uninstall protection` / `To turn on uninstall protection, we need device admin access.` (RES #1) / `Regain needs device admin permission to prevent accidental uninstallation and help you stay focused on your goals.` (#6646) | uninstall protection rationale |

### 1.6 Exam-goal personalization & identity framing — patterns `/crack (jee|neet|upsc|gate|ssc|ca)|clear class|consisten|lakh|top 100/i`

Templated "two things" persuasion line (DEX; one per goal) — `[EVIDENCE]`:

`cracking ca takes two things studying consistently and avoiding distractions` · `cracking ssc takes two things studying consistently and avoiding distractions` · `cracking gate takes two things studying consistently and avoiding distractions` · `cracking neet takes two things studying consistently and avoiding distractions` · `cracking upsc takes two things studying consistently and avoiding distractions` · `cracking iit jee takes two things studying consistently and avoiding distractions` · `clearing class 6 takes two things studying consistently and avoiding distractions` … `clearing class 12 takes two things studying consistently and avoiding distractions` · `cracking neet pg takes two things studying consistently and avoiding distractions` · `cracking board exams takes two things studying consistently and avoiding distractions` · `cracking civil services exams takes two things studying consistently and avoiding distractions` · `cracking government job exams takes two things studying consistently and avoiding distractions`.

RES templated versions: `{Cracking %1$s} takes two things: studying consistently and avoiding distractions.` (#6218) · `{Clearing %1$s} takes two things: studying consistently and avoiding distractions.` (#6219) · `{Cracking your exam} takes two things: studying consistently and avoiding distractions.` (#6220).

Other identity/motivation strings:

- `we need a few permissions to help you block distractions and crack jee / neet / upsc / gate / ca / ssc` and `…clear class 6…class 12` (DEX, per-goal voice-over lines)
- `we need a few permissions to help you rank in the top 100 / top 200 / top 500 / top 1 000` (DEX) · `help you {rank in the top %1$,d}` (RES)
- `what upsc rank are you aiming for` · `what neet score are you aiming for` · `what jee main score are you aiming for` (DEX) → RES: `What UPSC rank are you aiming for?` (#6217) · `What NEET score are you aiming for?` (#6207) · `What JEE Main score are you aiming for?` (#6202)
- `Top 100` (#6213) · `Top 200` (#6215) · `Top 500` (#6216) · `Top 1000` (#34589)
- `lets build your consistency first` · `Are you consistent with your studies ?` (#8056) · `Schedule study sessions to stay consistent` (#8065) · `Schedule focus sessions to beat procrastination and stay consistent` (#8812)
- `Hi, I'm Rega. I'll help you stay focused on your studies!` (#6274) · `You focus, I'll motivate. Let's study!` (#7002) · `I'll cheer you when you're low on motivation! φá╜φ▒Å` (#7111) · `I'm ready when you are—let's focus!` (#7002) · `We're stronger together—let's focus!` (#7004) · `I'll help you to stay focused by blocking distracting apps…` (#7109)
- `I have planned a surprise for you when you finish the session!` (#8867) — reward hold
- `You finished your first focus session. You are amazing!` (#7106) · `Keep going` / `Keep Going` / `Keep going!` (#5760/#6162/#8689) · `Hard not to be proud.`
- `MOTIVATIONAL_QUOTES` / `motivational_quotes_home_screen` (DEX) + 40+ `rega_vo_motivation_*.mp3` voice clips keyed to every exam/career goal (`motivation_iit_jee`, `motivation_neet`, `motivation_upsc`, `motivation_gate`, `motivation_banking`, `motivation_railway`, `motivation_teaching`, `motivation_defence`, `motivation_class_6…12`, etc.)

---

## 2. PRICING / PAYWALL COPY

### 2.1 Price strings with currency — pattern `/₹/i` (113 RES hits)

| Exact quoted string | Note |
|---|---|
| `Try for ₹1` (#6149) · `Try Regain Pro for ₹1` (#9439) | ₹1 entry offer |
| `Full access to the pro experience for ₹1.` (#8394) | — |
| `Under ₹1 a day` (#8038) | price-per-day framing |
| `Monthly ₹199 + Weekly ₹99` (#6140) | A/B test cell |
| `Yearly ₹299 + Monthly ₹99 (A/A verification)` (#6142) | A/A cell |
| `Yearly ₹299 + Monthly ₹99 (Control)` (#6143) | control cell |
| `Yearly ₹299 + Weekly ₹99` (#6144) | — |
| `Yearly ₹399 + Monthly ₹199` (#6145) | — |
| `₹ 500` · `₹ 1,000` · `₹ 5,000` · `₹ 10,000` · `₹ 15,000` · `₹ 20,000` (#8784–8789) | creator reward tiers |
| `%1$s ₹%2$d/%3$d/%4$d` (#9320) | formatted price template |
| **Internal experiment note (not user-facing):** `B: ₹499/yr + ₹199/mo against ₹999/yr on every paywall. A: current prices. Real: this phone's actual assignment, as a Meta campaign install gets it. Read when the paywall opens` (#9301) | price experiment + Meta campaign targeting |

`[INFERENCE]` The app runs server/remote-config price experiments (A/A verification, control, B arm at ₹499/yr+₹199/mo vs ₹999/yr anchor), personalized by install campaign, with a ₹1 trial/entry price and "under ₹1 a day" framing.

### 2.2 Discount percentages & urgency — pattern `/[0-9]+%% off|%% off|expire|countdown/i`

- `One-time %1$d%% offer` (#5976) · `%1$d%% Offer` (#5978) · `%1$d%% off` (#6233) · `%1$d%% OFF` (#6355) · `Claim %1$d%% off` (#6414)
- `Keep my %1$d%% off` (#8029) — retention framing
- `Your free Pro pass is over. Here's %1$d%% off, just for you. Hurry, it won't last.` (#8186) — personalization + scarcity
- `Get %1$d%% off` · `One-time %1$d%% off` · `Unlock %1$d%% off` · `Unlock %1$d%% off on Yearly plan` (#8187/#8188/#8550/#8294)
- `Open the %1$d%% off yearly offer` · `Open the %1$d%% off one-year offer` (#8916/#8917)
- `Allow these permissions to complete setup and {unlock %1$d%% off!}` (#9500) — discount as permission bribe
- `Are you sure you want to lose the Offer?` · `Are you sure you want to lose this One-time Offer?` (#7514/#7515) — loss aversion
- `Oops! This special offer has expired.` (#6410) · `Pass expired` (#6232)
- Countdowns: `One time offer expires in` (#8308) · `Early believer offer expires in` (#8310) · `Focus wizard offer expires in` (#8312) · `One-time offer expires in` (#8315) · `Special offer expires in` (#8317) · `Welcome offer expires in` (#8320) · `Expires in` (#6869) · `Expires on %1$s` (#9208) · `This QR is valid till` (#8274) · `Ends by Oct 31` (#6724)
- `One time yearly offer just for you,` (#8996) · `Your welcome offer` (#8319) · `Welcome Offer!` (#9645)
- `DE flattening`: internal keys `special_offer_unlocked_expiry_v0`, `welcome_offer_unlocked_expiry_v5`, `early_believer_offer_unlocked_expiry_v5`, `focus_wizard_offer_unlocked_expiry_v0`, `FOCUS_WIZARD_OFFER_UNLOCKED_EXPIRY`, `AFTER_SETUP_UNLOCK_WELCOME_OFFER`, `unlockOfferDiscountPercentage`, `SUBSCRIPTION_UNLOCK_OFFER_CLICKED`, `UNLOCK_OFFER_REWARD_SCREEN_SHOWN`, `SUBSCRIPTION_PAYWALL_CLOSE_REVEALED`, `STUDY_GOAL_X_DELAYED_PAYWALL_CLOSE`, `FORCE_DELAYED_PAYWALL_CLOSE_VARIANT`, `OB paywall close: INSTANT` / `OB paywall close: DELAYED 5s` (#6619/#6620).

### 2.3 "Ask Parent to Pay", spin-to-win & plan names — patterns `/Ask Parent|spin|plan|Pro Pass/i`

| Exact quoted string | Source |
|---|---|
| `Ask Parent to Pay` (#8293) · `Ask Parent to Scan & Pay` (#8231) | RES |
| `OB paywall: ASK PARENT BUTTON` / `OB paywall: NO ASK PARENT BUTTON` (#5952/#5953) | A/B flags |
| `Ask Parent Payment: Setup Failed` (DEX) | internal |
| `Spin now` (#8031) · `One last spin` (#8034) | gamified discount wheel |
| `OB offer spin (paywall after story)` (#9314) · `OB Offer Spin` (DEX recon) | onboarding spin |
| `1 Pro pass` (#6234) · `Your Pro pass` (#8190) · `Regain Pro Pass` (#8601) · `Claim your free 24h Regain Pro Pass.` (#8600) | free pass funnel |
| `Unlock all Pro features for free with your Regain Pro Pass φá╝φ╛ü` (#8602) | — |
| `Your free Pro pass is over. Here's %1$d%% off, just for you. Hurry, it won't last.` (#8186) | pass→discount bridge |
| `All plans` (#5852) · `Choose a plan` (#8318) · `One time yearly offer just for you,` (#8996) | — |
| `Get one time monthly plan at %1$s` (#7138) · `Get one time yearly plan at %1$s` (#7139) | — |
| `1 Year Plan` (#8397) · `Yearly` (#8398) · `Monthly` (#7661) · `Monthly Subscription` (#7662) · `Yearly Subscription` (#9690) · `Lifetime` (#7442/#9391) | plan names |
| `Billed monthly. Cancel anytime.` (#8298) · `One time Payment • No auto-renewal` (#8327) | billing reassurance |
| `Yes, you can cancel your plan at any point of time, and you won't be charged again.` (#6907) · `If you purchase a plan now, your prices will not increase. That's our promise.` (#6911) · `Will the price of the Pro Plan increase in the future?` (#6912) | objection handling |
| `Upgrade to Yearly` (#9521) · `Unlock %1$d%% off on Yearly plan` (#8294) · `Claim {free month} with monthly plan` (#6411) | — |
| `Commit to plan` (#6465) · `Plan and finish my daily study goals` (#6471) | commitment language |
| `Unlock 2x focus now` (#9389) · `Unlock 2x focus with` (#9492) · `Unlock 2x Focus` (#8494) · `Unlock deeper focus` (#9496) | value framing |

### 2.4 Free trial ("FT") — patterns `/FreeTrial|free trial|trial|FT-/i`

| Exact quoted string | Source |
|---|---|
| `Enjoy a 7 day trial` (DEX) | — |
| `Free Trial` (#7076) · `%1$d-day free trial` (#7077) · `Start %1$d-day free trial` (#7078) · `Start trial` (#9029) · `Start your Free Trial` (DEX) | RES/DEX |
| `Start your {{ sub_offer_duration }} trial, then {{ total_price_and_per_month }}.` (#6616) · `Includes {{ sub_offer_duration }} **free** trial` (DEX) | templated |
| `Your Regain Pro trial ends in %1$d days` (#7083) · `We'll remind you 2 days before trial ends!` (#9426) · `Remind me before trial ends` (#8741) · `When should we remind you before your trial ends?` (#7086) | expiry funnel |
| `How your trial works` (#8313) · `You've already used your free trial.` (#5875) | — |
| `7 day trial, then $3.99/mo` (DEX) | **USD price string** |
| `FREE_TRIAL_DISCOUNTED_THEN_PRICE`, `FREE_TRIAL_SINGLE_PAYMENT_THEN_PRICE`, `free_trial_discounted_recurring_payment_then_price`, `pricing_aa_free_trial_variant_v1`, `FREE_TRIAL_REMINDER_NOTIFICATION_SHOWN`, `FreeTrialReminderNotificationReceiver`, `FreeTrialReminderState(selectedDaysBefore=`, `FreeTrialReminder: Notification Scheduled`, `FT-Onboarding: AUS` / `FT-Onboarding: AN` (#31848/#31849) | internal A/B + receiver |
| `We'll send you reminders at these times. You can always view your blocked notifications anytime in the app.` (#8747) | reminder rationale |

### 2.5 Scholarship search — pattern `/scholarship/i`

**Negative finding:** zero hits in both dumps. There is no "scholarship" wording; the closest is `Invite friends and get Regain Pro free for 3 months!` (#7295) and the free `Regain Pro Pass` funnel. `[INFERENCE]` Free access is framed as referral reward / invite milestone, not as scholarship.

---

## 3. SOCIAL / COMMUNITY COPY

### 3.1 Groups & leaderboards — patterns `/leaderboard|league|compete|challenge/i`, `/group|community/i`, `/Townhall|PW Champions/i`

| Exact quoted string | Source |
|---|---|
| `'Regain Townhall', 'A friendly hub where students push one another, stay focused, and turn their big dreams into reality.', 7, 'IN', 0, 1, 'https://puraa.regainapp.ai/group-images/groups/1_townhall` (DEX seed row) | auto-joined default group |
| `Welcome to our UPSC Focus Community ` · `Regain Townhall` (DEX) | seed data |
| `a space dedicated to aspirants like you who are striving to crack one of India's most prestigious examinations.` · `a space dedicated to aspirants like you.` (DEX) | group description templates |
| `join any of these iit jee groups` / `neet` / `neet pg` / `upsc` / `ssc` / `gate` / `ca` / `class 6…12` / `banking` / `railway` / `defence` / `law exams` / `mba exams` / `medical` / `nursing` / `engineering` / `professional` / `study abroad` / `civil services` / `government job` / `state govt exams` / `entrance` / `teaching` / `placement` / `board exams` / `school exams` / `design exams` / `college exams` / `others` (DEX) + RES `Join any of these %1$s groups` (#7350) | exam-specific group picker |
| `PW Champions` (#8386) | branded group name |
| `Focus groups` (#6497) · `Focus Groups` (#6985) · `Explore focus groups` (#6870) · `Focus groups tab` (#6987) | — |
| `Double your focus by joining focus groups!` (#6685) · `Study with your friends. Double your focus.` (#9193) | value prop |
| `Join a {%1$s Focus Group} to study together and stay accountable` (#7352) · `Join a {Focus Group} to study together and stay accountable` (#7353) · `Join a focus group on Regain and Study smarter, together.` (#7354) | accountability framing |
| `Compete in leaderboard` (#6502) · `Compete together on weekly leaderboards` (#6503) · `Join a {focus group} and compete on the leaderboard` (#8068) | competition |
| `Leaderboard` (#7391) · `Weekly Leaderboard` (#9634) · `View last week's leaderboard` (#9567) · `Check out last week's leaderboard results` (#9635) | — |
| `You finished %1$s in the %2$s leaderboard with %3$s of focus time last week.` (#7392) · `You finished top %1$s in the %2$s leaderboard` (#7393) · `You finished #%1$d in the %2$s leaderboard` (#7394) | result copy |
| `Great job, You finished in Bronze league!` · `…in Gold league!` · `…in Silver league!` · `Great job, You finished #1!` / `#2!` / `#3!` / `1st!` / `2nd!` / `3rd!` (#7395–7403) | rank celebration |
| `Congrats, you're in Gold league!` (#7421) · `Focus {%1$s} more to reach %2$s league` (#7422) | league progression |
| `Bronze league` / `Silver league` / `Gold league` / `No league` / `You weren't part of a league` (#7404–7417) | — |
| `You're not part of this week's leaderboard` (#9705) · `No rank progress available` (#7770) | — |
| `Focus time will be removed from stats & all leaderboards` (#6632) | cheating penalty |
| `IG Challenge: LOCKED IN` (#7283) · `21-Day No Instagram Challenge` (#7284) | challenge feature |
| `Motivate each other` (#7674) | group norm |

**Karma / points:** pattern `/karma|Karma|points|Points/i` — **no user-facing "karma" string found**; the equivalents are `streak_points` (DEX), `%1$d coins available` (#7764), `VirtualCurrencyBalancesScreen` (DEX) and invite badges. `[INFERENCE]` Reputation is expressed as streaks/coins/league rank rather than "karma".

### 3.2 Friends, invites & referral rewards — pattern `/friend|Invite|invite|referral/i`

- `Invite %d more friend to unlock an achievement!` / `Invite %d more friends to unlock an achievement!` (#4015/#4016)
- `Unlocked for inviting %d friend!` / `Unlocked for inviting %d friends!` (#4031/#4032)
- `You helped %d friends kill their phone addiction!` (#4005) · `You helped %d friends save time` (#4008) · `I helped %d friends kill their phone addiction!` (#4012) · `You helped %d friends kill their phone addiction, Huge win!` (#4014)
- `You just helped a friend focus better φá╝φ╛ë` (#7181) · `You just helped a friend kill their phone addiction φá╝φ╛ë` (#7300) · `%1$s has joined %2$s from your invite φá╝φ╛ë` (#7182)
- `Invite friends and get Regain Pro free for 3 months!` (#7295) · `left to unlock free month` (#8090)
- `Invite friends to focus` (#7290) · `Focus with friends` (#7065) · `Focus live with your friends` (#6988) · `Invite your friends to focus together and compete` (#7318)
- `%1$s has invited you to join this focus group!` (#7320) · `Invite via WhatsApp` (#7315) · `Share to iPhone friends` (#7338) · `Help your iPhone friends study better` (#7341)
- `I just helped %1$d friends kill their phone addiction. Want to join us? Download now: %2$s` (#7306) — viral share copy
- `I just helped a friend kill their phone addiction. Want to join us? Download now: %1$s` (#7308)
- `Only new users who are using Regain for the first time is counted as invite.` (#7310)
- `You can create your own group and invite friends.` (#7312) · `Only people with invite can join` (#8579)
- `5 friends` / `10 friends` / `1 friend` / `0 friends invited` (#6966/#9282/#8110/#4006) · `Invite milestones` (#7298)
- Internal invite analytics: `INVITE_FRIENDS_REWARD_CARD_CLICKED`, `INVITE_MILESTONE_CELEBRATION_CLOSED`, `INVITE_REWARDS_CREATE_GROUP_CTA_CLICKED`, `ClaimInviteReward`, `GroupInviteRewardItemUIModel(rewardId=`, `INVITE_FRIENDS_LINK_GENERATION_FAILED`

---

## 4. NOTIFICATION COPY

### 4.1 The 40 seeded "Focus Guilt Trip" notifications — `zipfile → res/raw/focus_guilt_trip_notifications.json`

These are the exact title/subtitle pairs stored in the JSON that seeds the `focus_guilt_trip_notification` table. Fields `time` = Morning/Evening, `rega_emotion` per row.

**Morning (ids 1–20):**

| # | Title | Subtitle | Emotion |
|---|---|---|---|
| 1 | `Rise and Regain! ☀️` | `A new day is here. Let's make it your most productive one yet.` | Excited |
| 2 | `Today's Potential: 100%` | `Tap to unlock it with your first 30 minutes of deep work.` | Excited |
| 3 | `That #1 Task?` | `Let's get it done before lunch. You've got this.` | Point finger |
| 4 | `Start With a Win 🏆` | `Crush one task in 25 minutes. Tap to begin.` | Excited |
| 5 | `Good Morning! Let's Go 🚀` | `Your goals aren't going to achieve themselves. Let's get started.` | Excited |
| 6 | `That Exam is Coming...` | `Let's get ahead of it. Start a study session now.` | Point finger |
| 7 | `Swap Scrolling for Success` | `Trade 25 minutes of social media for 25 minutes of focus.` | Folded hands |
| 8 | `Big Goals? Small Steps.` | `Let's take the next small, focused step right now.` | Folded hands |
| 9 | `Ready, Set, FOCUS!` | `The timer is set. Your brain is fresh. Let's do this.` | Excited |
| 10 | `Find Your Calm in the Chaos` | `A single focus session can quiet the noise and clear your mind.` | Folded hands |
| 11 | `Start the Day With Intention` | `Swap the morning anxiety for a feeling of accomplishment.` | Folded hands |
| 12 | `Imagine the Relief...` | `...of getting your hardest task done first. Let's start your focus.` | Point finger |
| 13 | `Your Goals Are Worth It` | `And so are you. Let's dedicate some focus time to them.` | Point finger |
| 14 | `One Thing at a Time` | `That's all it takes. Let's focus on just one thing, together.` | Folded hands |
| 15 | `That Big Task...` | `It's scariest before you start. Let's take the first focused step.` | Point finger |
| 16 | `The Power of a Fresh Start` | `Your mind is ready. Let's channel that energy into focus.` | Excited |
| 17 | `Before the Day Runs Away...` | `...let's focus on what truly matters.` | Excited |
| 18 | `You Can Do This` | `We know you can. Let's start with 25 minutes of focus.` | Excited |
| 19 | `Build Momentum Now` | `One good focus session makes the next one easier.` | Point finger |
| 20 | `What If Today Was Different?` | `What if you started with a calm focus session?` | Excited |

**Evening (ids 21–40) — noticeably heavier guilt/shame:**

| # | Title | Subtitle | Emotion |
|---|---|---|---|
| 21 | `Your To-Do List is Staring... 👀` | `Let's give it one less thing to stare at.` | Staring |
| 22 | `Last Call for Productivity! 📣` | `Just one session. You can do one session.` | Staring |
| 23 | `Don't Let the Sun Set on Zero 🌇` | `End the day with one small focus session.` | Request |
| 24 | `You vs. The Day: Final Round 🥊` | `Land a knockout punch. Just 1 focus session today.` | Point finger |
| 25 | `Okay, But For Real This Time...` | `Let's do this. No more excuses.` | Staring |
| 26 | `You've Got 99 Problems...` | `...and getting focus session done can solve at least 3 of them.` | Point finger |
| 27 | `Okay, Look. We Both Know.` | `You'll feel so good after a session. Let's just do it.` | Staring |
| 28 | `...Still Thinking About It?` | `My focus timer has been waiting all day! Let's do this thing!` | Staring |
| 29 | `I'm Not Mad, Just Disappointed...` | `...that we didn't get to focus together! Still time to fix that.` | Staring |
| 30 | `Did You Forget About Me?` | `I'm your focus buddy, let's do a session now!` | Begging |
| 31 | `Quick! Before the Day Ends!` | `Let's lock in just one focus session!` | Begging |
| 32 | `Go to Bed Feeling Proud` | `Don't let today end with regret. Start a session now.` | Folded hands |
| 33 | `End the Day With One Win` | `Just one small, focused task. You'll sleep so much better.` | Folded hands |
| 34 | `That Nagging Feeling...` | `Let's get rid of it. A single focus sprint can bring instant relief.` | Point finger |
| 35 | `Just One Small Step` | `You don't have to finish it all. Just a quick focus session.` | Point finger |
| 36 | `We Know It's Hard` | `But we also know you'll feel so much better after.` | Request |
| 37 | `Forgot to Focus Earlier?` | `No judgment here. Let's just do a quick one now.` | Request |
| 38 | `It's Not Too Late` | `It's never too late to make a little progress.` | Request |
| 39 | `You vs. Procrastination` | `It's the final round. You can win. Let's focus.` | Staring |
| 40 | `One Last Accomplishment` | `End your day on a high note. Tap to start a focus session.` | Excited |

`[INFERENCE]` Emotional arc: morning = aspirational/energy; evening = disappointment, obligation, regret and "last chance" scarcity. The mascot is personified as a "focus buddy" who is "disappointed" / "begging" — a classic guilt-trip design.

### 4.2 Other user-facing notification titles/bodies — patterns `/notification|reminder|Focus Timer/i`

- `Focus Timer End` (#7051) · `Focus Timer Break Start` (#7044) · `Focus Session Start` (#7026) · `Focus session ended` (#7022) · `Focus session ended abruptly due to missing permission` (#7023) · `Focus Session ongoing` (#7024)
- `Focus timer is coming soon to your phone!` (#7046) · `Your scheduled focus session is ready. Start now to use the remaining time.` (#6166) · `Upcoming Focus Session` (#9509)
- `You will get an alarm reminder to study` (#6175) · `Get an alarm reminder when your session starts` (#6176) · `Alarms for your scheduled focus sessions` (#6157)
- `Add App Reminder` (#5723) · `App Reminder added for %1$s` / `App Reminder added for %1$s apps!` (#7448/#7449) · `%1$s reminder turned on!` (#5925) · `%1$s Reminder turned off` (#5913) · `Reminders set up` (#8744) · `We'll send you reminders at these times.` (#8747)
- `Need a daily reminders to stop scrolling Reels?` (#7728)
- `We'll send a notification before end of` (#8391) · `We send you a notification before the end of your free trial` (DE/RES equivalent #32619)
- `Good Evening%1$s φá╜φ▒ï` · `Good Morning%1$s φá╜φ▒ï` (#7168/#7169) · `The morning is yours.` (#357) · `Good morning indeed.`
- `Blocked Notification Example` / `Allowed Notification Example` (#6094/#5874) · `This is how blocked notifications will appear in your inbox.` (#6093)
- `Wake up notifications` (#9591) · `This member turned off wake up notification!` (#7632) · `You will not receive wake up notifications!` (#9592) · `You will not receive wake up notifications!` used in group "wake up" social pressure
- `Did you know, you were being saved from %1$s notifications every single day?` (#7816) · `I've been saved from %1$s notifications daily on Regain! Download now & block your notifications:` (#9638)
- `comeback_missed_you` / `we missed you buddy` / `rega_reinstall_v1_missed_you.mp3` / `Missed you!` (#8691) / `We missed you,` (#8705) / `We missed you` (#8720) — reinstall/comeback notification copy
- Internal notification plumbing: `FocusTimerNotificationService`, `FreeTrialReminderNotificationReceiver`, `GameARProgressNotificationReceiver`, `RegaGoalWidgetReceiverV1`, `notification_channel_meta.json`, `res/layout/ft_notification_collapsed.xml` / `ft_notification_expanded.xml` / `offer_notification_collapsed.xml` / `offer_notification_expanded.xml`, `notification_meta_data` DB table with `title`, `text`, `big_text`, `summary_text`, `channel_id`, `ranking` columns.

---

## 5. ONBOARDING / PROGRESS COPY

### 5.1 Step & progress copy — patterns `/Step [0-9]|Complete the last step|Final step|tutorial/i`

| Exact quoted string | Note |
|---|---|
| `Step 1` (#9043) · `Step 2` (#9046) · `Step 3` (#9048) · `Step 4` (#9051) · `Step 5` (#9053) | numbered steps |
| `Complete the last step` (#6191) · `Final step! Allow these permissions to finish setup.` (#6954) · `One last step, allow these permissions to {block apps!}` (#8064) | end-of-onboarding push |
| `Finish Setup` (#6958) · `Focus setup` (#7029) | — |
| `Allow these permissions to complete setup and {unlock %1$d%% off!}` (#9500) | permission ↔ discount coupling |
| `Attach a screen shot and we will guide you to finish the setup.` (#5955) | support fallback |
| `We need a few permissions to` (#6261–6266; templated, 6 variants) | permission intro |
| `Need help with permissions?` (#7731) · `Why these permissions?` (#8941) | rationale entry points |
| `We only request essential permissions that are required to run Regain's core features. Below is a breakdown of why we need these permissions:` (#8159) | privacy-first sheet |
| `One more permission is needed to keep Regain working correctly on your phone` (#8915) | — |
| `PERMISSION_STEPS_TUTORIAL_CLOSED` · `Permission Steps Tutorial: Closed` · `Permission Steps Overlay: Closed` · `OB Tutorial: App Block Sheet Closed` · `OB Tutorial: Try Open Sheet Dismissed` | internal tutorial events |
| `Let's start your first focus session` (#7440) · `Start your first focus session now` (#9023) · `Enable these permissions to try focus session` (#7602) | first-session onboarding |
| `Time to team up and focus. Let's begin! ⭐` (#7005) · `Welcome to Regain!` (#9648) · `Get Started` (#7140) · `Tap anywhere to continue` (#9276) | welcome |

### 5.2 Permission rationale (user-facing) — pattern `/we need|need.*permission|why these permissions/i`

| Permission | Exact copy |
|---|---|
| Background/battery | `To keep the focus timer running, we need background access.` (#0) · `This allows us to remind you when it's time to close the app.` (#5990) · `Regain is designed to be efficient in battery, so it won't drain your battery. It only works when necessary and doesn't stay active in background unnecessarily.` (localized variants) |
| Device admin | `To turn on uninstall protection, we need device admin access.` (#1) · `Regain needs device admin permission to prevent accidental uninstallation and help you stay focused on your goals.` (#6646) |
| Overlay | `Blocking distracting apps requires permission to display over other apps.` (#2) · `To block distracting apps, we need permission to display over other apps.` (#8918) |
| Usage access | `To find your distracting apps, we need usage access.` (#3) · `This allows Regain to check which app is open, so it can show blocks or reminders at the right time.` (#5987) |
| Accessibility | `To block specific websites & adult content, we need this permission to identify the site you are watching.` (#5686) · `To block Shorts or distracting channels, we need this permission to view contents displayed on the screen.` (#5687) · `YouTube: To block Shorts or distracting channels, we need this permission to view contents displayed on the screen.` (#8171) · `Social Media Apps: To block Instagram Reels, Facebook Reels, or Snapchat Spotlight, we again need this permission to view contents displayed on the screen.` (#8172) · `Browser Apps: To block specific websites & adult content, we need this permission to identify the site you are watching.` (#8173) |
| Notification access | `This permission is required to block your distracting notifications` (#7790) · `Notifications are strictly private. No one else can read your notifications.` (#7813) · `Your notifications are strictly confidential and will always remain on your phone.` (#7814) · `Your notification never leaves your phone` (#9742) |
| Exam-personalized | `we need a few permissions to help you block distractions and crack jee / neet / upsc / gate / ca / ssc / clear class 6…12` (DEX voice-over lines) · `we need a few permissions to help you rank in the top 100 / 200 / 500 / 1 000` (DEX) |

`[INFERENCE]` Permission copy is A/B tested and personalized by the exam goal and target rank collected earlier in onboarding; permission granting is directly tied to unlocking the discount (`#9500`).

---

## 6. LOCALIZATION

### 6.1 App locales (resources that contain Regain's own strings)

Parsing `aapt2 dump resources extracted/base.apk` (patterns: resource blocks with config codes `de-rDE`, `in-rID`, etc.) shows Regain's own strings (e.g. `string/paywall_trusted_by_students`, `string/focus_timer`, `string/delete_schedule_prompt`, `string/welcome_to_regain`, `string/select_your_language`, `string/leaderboard`, `string/paywall_ask_parent_to_pay`) are translated into exactly **9 locales + default English**:

| Locale code | Language |
|---|---|
| (default) | English |
| `de-rDE` | German (Germany) |
| `es-rES` | Spanish (Spain) |
| `fr-rFR` | French (France) |
| `in-rID` | Indonesian (Indonesia) |
| `it-rIT` | Italian (Italy) |
| `ko-rKR` | Korean (South Korea) |
| `pl-rPL` | Polish (Poland) |
| `pt-rBR` | Portuguese (Brazil) |
| `ta-rIN` | Tamil (India) |

Verification method: for resource `0x7f130b90 string/paywall_trusted_by_students`, the config list is exactly `de-rDE, es-rES, fr-rFR, in-rID, it-rIT, ko-rKR, pl-rPL, pt-rBR, ta-rIN`. Same 9 configs for `string/focus_timer`, `string/leaderboard`, `string/welcome_to_regain`, etc.

### 6.2 All resource configs present (100)

The full APK declares 100 locale configs (most from bundled AndroidX/Google libraries, not Regain copy):

`af, am, ar, as, az, be, bg, bn, bs, ca, cs, da, de, de-rDE, el, en-rAU, en-rCA, en-rGB, en-rIN, en-rSG, en-rXC, es, es-rES, es-rGT, es-rUS, et, eu, fa, fi, fil, fr, fr-rCA, fr-rFR, gl, gu, he, hi, hr, hu, hy, id, in, in-rID, is, it, it-rIT, iw, ja, ka, kk, km, kn, ko, ko-rKR, ky, lo, lt, lv, mk, ml, mn, mr, ms, my, nb, ne, nl, no, or, pa, pl, pl-rPL, pt, pt-rBR, pt-rPT, ro, ru, ru-rRU, si, sk, sl, sq, sr, sv, sw, ta, ta-rIN, te, th, tl, tr, uk, ur, uz, vi, zh, zh-rCN, zh-rHK, zh-rTW, zu`.

Note `en-rIN` exists as a config (English-India), and `hi`, `bn`, `mr`, `gu`, `te`, `pa`, `ta` configs exist, but only `ta-rIN` has the full Regain string set. `[INFERENCE]` Tamil is the single Indian regional language with complete app localization; other Indian languages appear only via libraries or partial resources.

### 6.3 India-specific vs global copy — patterns `/India|india|Indian|JEE|NEET|UPSC|lakh|₹/i`

| Observation | Evidence |
|---|---|
| **Rupee pricing is global, not localized away** | Every locale's paywall strings keep `₹`: `Bulanan ₹199 + Mingguan ₹99` (ID), `Monat ₹199 + Woche ₹99` (DE), `Mies. ₹199 + tydz. ₹99` (PL), `Werden zu ₹1` variants (`Für ₹1`, `Coba ₹1`, `Prova a ₹1`, `Testuj za ₹1`, `₹1로 체험`, `₹1-க்கு முயல்`), `Unter 1 ₹ am Tag` (DE), `Kurang dari ₹1 sehari` (ID) |
| **Exam names are translated but retained** | `Welchen UPSC-Rang willst du?` (DE), `Peringkat UPSC berapa yang Anda incar?` (ID), `UPSC-யில் எந்த ரேங்க் இலக்கு?` (TA), `What UPSC rank are you aiming for?` (EN) |
| **"50 lakh" vs "5M+"** | EN has both `We've seen the same problems in 50 lakh students` and `Trusted by 5M+ students`; localized paywall copy uses `5M+` (e.g. `Confiado por mais de 5M de estudantes`, `Approuvé par plus de 5M d'étudiants`, `Fidato da oltre 5M di studenti`, `Ufa nam 5M+ uczniów ❤️`, `Scelta da 5M+ studenti ❤️`) — `[INFERENCE]` "lakh" is India-story copy; "5M+" is the global social-proof numeral |
| **India flag / geo gating** | `flag_india.png` (#2035) · `short_onboarding_india_flag.png` (#2776) · `short_onboarding_discount.gif` (#2773) · DEX `isIndia=` flag · seed group country `'IN'` for Regain Townhall |
| **Founder credibility is India-specific** | `Where is my Train … acquired by Google in 2018 … more than 10 crore people use the app every month in India` — translated into all 9 locales |
| **Exam/story voice assets** | `rega_story_cost_pushed_jee/neet/ssc/upsc.mp3`, `rega_story_stats_seats_jee/neet/ssc/upsc2.mp3`, `rega_story_stats_students_jee/neet/ssc/upsc.mp3`, `rega_vo_groups_iit_jee.mp3`, `rega_vo_perm_rank_100.mp3` — India exam narrative, shipped globally |
| **Indonesian raw-resource override** | `res/raw-in/blocks.lottie`, `classmate.lottie`, `notification_blocking.lottie`, `schedules.lottie` — visual assets duplicated for Indonesian |
| **Ask-Parent payment is globalized** | `Ask Parent to Pay` (#8293) / `Ask Parent to Scan & Pay` (#8231), with FR `Paywall OB : AVEC BOUTON PARENT` variants — `[INFERENCE]` targets students without their own payment instrument |

---

## Appendix A — high-signal search patterns used

```
/guilt|GuiltTrip/i                          → 57 hits (DEX guilt-trip subsystem)
/lakh|5M|million students|\bstudents\b/i   → social proof + testimonials
/streak/i                                  → 359 hits (loss aversion)
/ahead|behind|is behind you|At this rate/i → comparison anxiety
/crack (jee|neet|upsc|gate|ssc|ca)|clear class|consisten/i → exam identity framing
/strict|cheat|uninstall|can't quit/i        → coercion / lock-in
/₹/i                                       → 113 RES hits (pricing)
/[0-9]+%% off|expire|countdown/i            → discounts & urgency
/Ask Parent|spin|FreeTrial|trial/i          → paywall funnel
/leaderboard|league|compete|challenge/i     → social competition
/friend|Invite|referral/i                   → viral loop
/notification|reminder|Focus Timer/i        → notification copy
/Step [0-9]|Complete the last step|Why these permissions/i → onboarding
/India|JEE|NEET|UPSC|lakh|₹/i               → India vs global
/scholarship/i                             → 0 hits (negative finding)
```
Asset reads: `res/raw/focus_guilt_trip_notifications.json`, `res/raw/user_reviews.json`, `assets/onboarding/exam_story_reviews.json`.
Locale enumeration: `aapt2 dump resources extracted/base.apk` + regex on `(xx)` config lines and per-resource config lists.
