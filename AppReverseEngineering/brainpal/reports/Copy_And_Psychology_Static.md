# BrainPal — Copy, Psychology & Monetization (Static Content Analysis)

**Target:** BrainPal, package `com.brainrot.android`, version `24.0.703` (versionCode 703)
**Evidence base (all under `C:\AppReverseEngineering\brainpal\`):**
- `logs\res_strings.txt` — AAPT resource string pool, 27,066 UTF-16 strings. String IDs shown as `[#]` below are the pool indices (`String #N`), useful as locators for re-checking.
- `logs\dex_strings.txt` — 83,908 DEX strings (classes, analytics event names, endpoints, SDK strings).
- `logs\AndroidManifest.xmltree.txt` — manifest tree (permissions, components).

**Method / search patterns.** All strings were searched with PowerShell `Select-String` and Python `re`, e.g.:
- Product: `goal|study|exam|homework|dream|student|screen time|calm|peace|focus|wellbeing`
- Psychology: `guilt|rot|scroll|addict|habit|streak|focus|discipline|reward|lose|fail|challenge|level|coin|point|shame|regret|damage|drain|compar`
- Monetization: `pro|premium|subscribe|trial|price|₹|% off|billing|paywall|discount|AutoPay|Razorpay`
- Notifications: `notification|remind|alert|warning|nudge|take a break|Heads up`
- Blocking: `block|limit|quota|time.?s up|over|exceed|cooldown|lock|closed|strict`
- Locales: script-range detection (Unicode blocks) + language autonym/stopword scanning.

**Encoding note (important for anyone re-running this):** `res_strings.txt` is UTF-16LE, and its original UTF-8 bytes were first decoded as CP437 (mojibake). Recovery is `s.encode('cp437').decode('utf-8')`. All English quotes below are after this recovery. Emoji were lost in the dump and appear as `\uFFFD` (shown as `?????` / `…` where relevant).

**Inference labels:** `[INFERENCE]` marks an interpretation; everything else is an exact string quoted from the evidence files.

---

## 1. PRODUCT COPY

### 1.1 What the app claims to do (exact strings)

| ID | Exact quote |
|----|-------------|
| 5300 | `BrainPal **stops the scroll**` |
| 4734 | `Science backed way to stop` |
| 5926 | `Block doom scrolling with smart limits` |
| 5930 | `Block doom scrolling.` |
| 5928 | `One scroll turns into hours. — we stop it` |
| 6062 | `Block reels and take control` |
| 6063 | `Work on meaningful tasks instead of scrolling` |
| 6064 | `Go to bed without scrolling` |
| 6065 | `Finish tasks you start` |
| 6302 | `Finally get your evenings back` |
| 6303 | `Own your time.` |
| 6304 | `Scroll on your terms, not the algorithm's` |
| 6305 / 6306 | `Be fully present.` / `Life isn't happening on the screen.` |
| 6135 | `BrainPal shows you the reels count to keep you in control.` |
| 5853 | `BrainPal only counts reels.` |
| 4690–4694 | `Never sees your bank, UPI or payment apps` · `Never reads what you type` · `Everything stays on your phone` · `Works only inside Instagram, Facebook and YouTube` · `Sees only which app is open and when you swipe past a reel` |
| 4699–4700 | `BrainPal requires access to accessibility data to detect short-form content, count reels, block them, and show memes in your language.` / `Accessibility data never leaves your phone.` |
| 6216–6219 | `Accessibility: Lets BrainPal detect and count the reels you watch.` · `Auto Start: Makes sure BrainPal starts with your device so your reel count is always ready.` · `Background: Lets BrainPal stay active in the background so your reel count keeps updating.` · `Display over other apps: Lets BrainPal show your reel count on top of apps.` |
| 6223 | `Display pop-up: Lets BrainPal show timely reminders when you've been scrolling too long.` |
| 6225 | `We need these permissions to help you end doomscrolling!` |
| 6286 | `Thanks for helping BrainPal's mission to help everyone reduce doomscrolling.` |
| 6313 | `4.4★ · 65k+ reviews on Google Play` |
| 6309 | `1.5M+ downloads` |

### 1.2 Onboarding questions (exact quotes, in flow order as found)

| ID | Exact quote |
|----|-------------|
| 5293 | `Hi, I'm **BrainPal**` |
| 5311 | `What do you **do**?` |
| 5308 / 5310 / 5753–5757 | `Homemaker` · `Studying` · `Work` · `College student` · `School student` · `Working` |
| 5312–5319 | `After dinner` · `All day` · `When I'm bored` · `Late at night` · `During study or work` · `When do you **usually** watch reels?` (also `...shorts?`, `...short videos?`) |
| 5761–5764 | `Morning, in bed` · `When do you scroll the most?` · `Pick all that apply` |
| 5320–5324 | `3–6 hours` · `6–9 hours` · `9+ hours` · `What's your average **screen time**?` · `Under 3 hours` |
| 5765–5769 | `1–3 hours` · `3–5 hours` · `5–7 hours` · `7+ hours` · `How much time do you spend on Reels/Shorts daily?` |
| 5758–5760 | `Moj / Josh / ShareChat` · `Where do you scroll the most?` · `Type your answer` |
| 5416 / 5759 | `Which app do you **scroll the most**?` / `Where do you scroll the most?` |
| 5325–5333 | `Feel depressed` · `Unable to focus` · `Headaches` · `Feel low` · `Poor memory` · `Lack of sleep` · `What **health problems** do you face because of reels?` (also `...shorts?`, `...short videos?`) |
| 5740–5744 | `Can't focus` · `Guilty` · `I sleep late` · `Tired` · `After a long scroll, how do you feel?` |
| 5822–5825 | `I can't focus` · `I delay work/study` · `I feel guilty` · `I lose time` |
| 5334–5354 | `Yes, I have a dream` · `I'm still finding it` · `Do you have a **dream** or interest you want to follow?` · `Do you get enough time to **follow your dream**?` · `Does watching reels help you **achieve your dream**?` (parallel variants for shorts/short videos and interests) |
| 5356–5363 | `What do you think, how many reels did you watch **yesterday**?` (+ shorts / short videos) · `Only a few` · `I don't remember any` |
| 5791 | `Can you name the last 3 reels you watched?` |
| 5387 / 5388 | `What's your **dream**?` / `What's your **interest**?` |
| 5370–5386 | `my art / my business / my dream / my fitness / my interest / my music / my new skill / my studies` and `Art / Business / Fitness / Music / Others / A new skill / Studies` |
| 5420 | `How often do you say` (with `Every day / Many times / Sometimes`) |
| 5377 / 5410 | `I'll stop at **%1$s reels**` / `Promises **break**` |
| 5378–5379 | `Promise made` / `Hold to promise` |
| 5290–5292 | `What's your **reel limit**?` / `What's your **shorts limit**?` / `What's your **short video limit**?` |
| 5749 | `How many reels a day feels okay?` (options `25 / 50 / 100 / 150 reels`) |
| 5285 / 5736–5737 | `Set my goal` / `Start my plan` / `Your plan` |
| 5752 | `What do you want that time back for?` (options: `your time, family time, workout time, your peace, your sleep, study time, work time`, `Family, Peace of mind, Work, Career progress, Clear mind, Early mornings, Family time, Focus on study, Go on walks, Gym, Improved Sleep, Meditate, Stay Sharp`) |
| 5838–5839 | `Student? Pick what you expect to earn.` / `What is your **monthly salary**?` (₹ lakh / crore options at 5834–5836) |
| 5190–5193 | `When do you sleep and wake?` / `Wake` / `Sleep earlier` / `Sleep later` |

### 1.3 Study / exam / productivity framing

| ID | Exact quote |
|----|-------------|
| 2548–2549 | `%1$d study day a year lost` / `%1$d study days a year lost` |
| 2550–2551 | `**%1$d day** a year` / `**%1$d days** a year` |
| 2556–2557 | `**%1$d day** of study time, every year.` / `**%1$d days** of study time, every year.` |
| 5921 | `Scrolling stopped — Riya started studying ?????` |
| 5922 | `Shorts blocked — Aman got back to work ?????` |
| 5923 | `Reels paused — Neha finished her task ✅` |
| 5376 / 5402 / 5372 | `my studies` / `your studies` / `my fitness` |
| 5807 / 5823 | `Focus on study` / `I delay work/study` |
| 5723–5729 | `your time` · `family time` · `workout time` · `your peace` · `your sleep` · `study time` · `work time` |
| 6063 | `Work on meaningful tasks instead of scrolling` |
| 5810–5812 | `Improved Sleep` · `Meditate` · `Stay Sharp` |
| 6354–6356 | `Focus better` · `Improved mental health` · `Sleep calmly` |

> `[INFERENCE]` No explicit "exam" wording (NEET/JEE/UPSC) was found; the study framing is generic ("study time", "school/college student", "started studying").

### 1.4 App labels, categories and tracked apps

| ID | Exact quote / item |
|----|--------------------|
| 5014–5018 | `Facebook` · `Instagram` · `Snapchat` · `TikTok` · `YouTube` |
| 5758 | `Moj / Josh / ShareChat` |
| 4693 | `Works only inside Instagram, Facebook and YouTube` |
| 5106 / 5125 / 4869 / 4870 / 4874 | `Instagram Reels` · `YouTube Shorts` · `Spotlight is Locked` · `TikTok is Locked` · `Shorts are Locked` |
| Manifest `<queries>` | `com.google.android.youtube`, `com.instagram.android`, `com.instagram.lite`, `com.snapchat.android`, `com.facebook.katana`, `com.facebook.lite`, `com.zhiliaoapp.musically` (TikTok), `com.ss.android.ugc.trill`, `com.kwai.video`, `video.like`, `in.mohalla.video`, `in.mohalla.sharechat`, `com.whatsapp`, `com.whatsapp.w4b`, payment apps (GPay, PhonePe, Paytm, etc.) |
| 6245 / 5361 | `Top apps` / `%1$s %2$d%%` (per-app share) |
| 5929 / 6188–6189 | `Reels Blocked from` / `Close %1$s` / `Close reels` |
| 4744 / 5797 / 5814 | `Widgets` / `Add Widget` / `Add widget` |

> `[INFERENCE]` The app does not use a generic "app categories" list. Categories are effectively: Reels, Shorts, Spotlight, TikTok, "short videos", plus per-app split stats.

---

## 2. PSYCHOLOGY

### 2.1 The core "brain rot" roast ladder (IDs 33–163) — exact quotes

This is a **tiered, escalating narrator** that comments on the user's scroll count, written in the first person as if the brain itself is speaking. `[INFERENCE]` Tier boundaries are visible in the content clusters.

**Positive framing / opening affirmations (33–42):**
`Focus on the good…` · `Embrace positivity today…` · `Seek joy, not chaos…` · `Choose happiness over scrolling…` · `Find peace in the moment…` · `Stay present, stay happy…` · `Breathe and enjoy life…` · `Cherish the now…` · `Live in the moment…` · `Focus on what matters…`

**Interception / "are you sure?" questions shown when opening a short-form app (43–63):**
`Do you really want to fall into this again?` · `Are you sure this won't turn into an hour?` · `Do you actually want to watch reels?` · `Is this worth feeling drained later?` · `Are you opening this, or is the habit opening it?` · `Do you want a break, or another doom spiral?` · `Are you sure you won't regret this later?` · `Do you want your focus back, or more scrolling?` · `Do you really want to give this your next hour?` · `Are you choosing this, or just slipping again?` · `Is your brain tired, or asking for more junk?` · `Do you want to relax, or feel worse after?` · `Are you here for fun, or just stuck in the loop?` · `Is this a real break, or the same trap?` · `Do you want to scroll, or take control back?` · `Do you want to stop now, or lose track again?` · `Do you want your focus back, or waste time again?` · `Is this your choice, or your boredom talking?` · `Do you want silence for a second, or another scroll spiral?` · `Are you really missing reels, or just craving the habit?` · `Do you want to break it now, or repeat yesterday?`

**Mild / "still under control" tier (64–83):**
`Alright just getting started` · `Still light` · `Not bad yet` · `We're okay for now` · `This is still under control` · `Keeping it low` · `You're within range` · `Not too deep` · `So far so good` · `Still early` · `Nothing crazy` · `This is fine` · `You haven't gone off yet` · `Light scroll` · `You're holding it` · `Still manageable` · `This hasn't blown up` · `We're good for now` · `Not much damage` · `You're keeping it in check`

**Building tier (84–95, 144–163):**
`I'm getting tired…` · `This is a lot` · `My neurons are fading` · `You've been at this a while` · `The rot is setting in` · `I can feel it melting` · `Please reconsider` · `This isn't casual anymore` · `We're deep in it now` · `I'm losing cells here` · `The damage is real` · `You're really going for it` / `Careful. It's adding up` · `You're picking up speed` · `This is starting to stack` · `Getting into risky territory` · `Might want to slow down` · `The number's climbing` · `You're past casual now` · `This is becoming a habit` · `Starting to feel it` · `Not great, not terrible` · `You're pushing it` · `This is more than a peek` · `The scroll is real` · `You're in deep now` · `Halfway to the danger zone` · `It's creeping up` · `You might regret this later` · `The brain is noticing` · `This is getting serious` · `Slow down maybe?`

**Severe / crisis tier (96–143):**
`I need a break` · `This is excessive` · `My thoughts are getting fuzzy` · `Can't think straight anymore` · `The fog is rolling in` · `You're on a rampage` · `This is too much` · `I'm begging you to stop` · `Can we stop now?` · `I'm barely hanging on` · `This is brain abuse` · `You've gone way too far` · `I can't process anymore` · `Everything is mush` · `The rot is advanced` · `Please have mercy` · `I'm running on fumes` · `You're destroying me` · `This is unhealthy` · `My last brain cell is crying` · `I don't remember who I am` · `The scroll has consumed you` · `We're past the point of return` · `I'm shutting down` · `This is a crisis` · `You need an intervention` · `I've lost count of the damage` · `There's nothing left up here` · `I can't keep up anymore` · `It's over for me` · `Brain status: liquidated` · `You've completed the rot` · `I'm just a puddle now` · `There's no coming back` · `Full brain meltdown` · `Achievement unlocked: brain dead` · `I don't exist anymore` · `The rot won` · `You scrolled me into oblivion` · `I'm beyond saving` · `This is the end` · `Game over for brain cells` · `You've peaked in rotting` · `I'm a smoothie now` · `No thoughts, only reels` · `The brain has left the chat` · `Congratulations, you broke me` · `I used to be a brain`

**"Health consequences" pitch (onboarding, IDs 5245–5269):**
`You feel depressed` · `You put your dream on hold` `You never find` `Your interest` · `You can't focus` · `You get headaches` · `You feel low` · `You forget things` · `You sleep less` · `But all these **%1$s reels**` · `And a **calm, focused** mind` · `So you get **%1$s** back` · `That is what your reels take. Picture it back.` (5774) · `Opened to relax. / Built to pull you back. Not your fault.` (5775–5776) · `The hours meant for rest slip into the feed.` (5780) · `The first hour of your day goes to the feed.` (5782) · `One more reel becomes one more hour. Tomorrow starts tired.` (5784) · `Every switch drops the thread you were holding.` (5786)

**"Rot" health status one-liners (6227–6232):**
`Your brain stayed Fresh yesterday. Keep it that way.` · `Your brain was under Strain yesterday. Pull it back today.` · `Your brain was Drained yesterday. Reset before it stacks.` · `Your brain was Very Tired yesterday. Give it a break.` · `Your brain was officially rotten. Unrot today.` · `Zero reels yesterday. Your brain thanks you.`

### 2.2 Guilt, shame, regret, depression (exact quotes)

| ID | Exact quote |
|----|-------------|
| 49 | `Are you sure you won't regret this later?` |
| 160 | `You might regret this later` |
| 5741 / 5824 | `Guilty` / `I feel guilty` |
| 5245 / 5325 / 5328 | `You feel depressed` / `Feel depressed` / `Feel low` |
| 6067 | `Lock them now. Please.` |
| 5655 | `Reels are eating your day. Lock them with BrainPal.` |
| 5656 | `%1$d reels are bad for your brain. Want to lock them?` |
| 5657 | `Protect your sleep from brainless scrolling.` |
| 5697 | `Your dream is waiting.` |
| 5716 / 5711 | `You're not even watching.` / `You again?` |
| 117 | `The scroll has consumed you` |
| 106 | `This is brain abuse` |
| 114 | `This is unhealthy` |
| 121 | `You need an intervention` |
| 6231 | `Your brain was officially rotten. Unrot today.` |

### 2.3 Social comparison / leaderboard / duels (exact quotes)

| ID | Exact quote |
|----|-------------|
| 4795 / 4796 | `%1$s beat you yesterday` / `Fewer reels than them. Keep it up.` |
| 4798 / 4800 | `Climb a spot today?` / `Fewest reels of everyone. Keep the crown.` |
| 4805–4806 | `Yesterday's champ` / `Defend your crown` |
| 4818–4828 | `Up by %1$d. Hold on!` · `Down %1$d. Put it down!` · `Only %1$d in it!` · `%1$s leads by %2$d` · `Dead even` · `You're winning by %1$d` · `You beat %1$s!` |
| 4830 / 4833 | `Race your friends to scroll fewer reels` / `BrainPal Battle` |
| 2505 / 2506 | `I've scrolled %1$d fewer reel than yesterday so far. Think you can beat me?` / `I've scrolled %1$d fewer reels than yesterday so far. Think you can beat me?` |
| 2594 / 2595 | `This week I scrolled %1$d reel. Beat my week? %2$s` / `This week I scrolled %1$d reels. Beat my week? %2$s` |
| 5592 / 5588 | `Accept Invite` / `Join me on BrainPal and let's find out who scrolls less!` |
| 5602 | `Invite 5+ friends to enjoy` |
| 6397–6402 | `You scrolled less than` · `Most brains had it worse than me` · `%1$d%% of brains had a better week than me` · `You scrolled more than` · `of people on BrainPal, per day` · `You vs everyone on BrainPal` |
| 5485 | `%1$s billed yearly` |
| 5176 / 5179 | `%1$s threw a rotten egg at you` / `%1$s threw a rotten tomato at you` — shame from peers |
| 5515 | `Use BrainPal for 3 days and you and %1$s both get 7 days of Pro.` |

### 2.4 Streaks, loss aversion, "repair" (exact quotes)

| ID | Exact quote |
|----|-------------|
| 2491–2492 | `%1$d more day(s) to a %2$d-day streak` |
| 5169 | `New streak starts today` |
| 5170 | `Your %1$d-day streak can be saved` |
| 5197 / 5198 | `Your %1$d-day streak is safe if you stop.` / `Save your %1$d-day streak` |
| 5200 / 5213 | `Stay under %1$d today.` / `Stay under %1$d today to start a new streak.` |
| 5201 | `I'm committed` |
| 5207 / 5209 | `Every day under %1$d adds one.` / `Keep your %1$d going.` |
| 5216 | `Over %1$d. Save your %2$d-day streak?` |
| 5232–5234 | `%1$d-day streak at risk` / `Streak paused. Open to repair.` / `Streak starts tonight` |
| 5535 / 5544 | `Repair your streak` / `Streak back to 0` |
| 5195 / 5219 | `More repairs with Pro` / `Get Pro and repair` |
| 5218 | `No repairs left this month` |
| 2481–2490 | `You have %d repair left.` / `You have %d repairs left.` / `%d repair left this month.` / `%d repairs left this month.` |
| 5068 | `Today won't count. You can repair it tomorrow.` |
| 5214 | `Day 1 again` |
| 2548–2549 | `%1$d study day(s) a year lost` |
| 5732 | `%1$s a year lost` |
| 5410 | `Promises **break**` |
| 5389–5393 | `Only **a few** stayed` · `**Not one** stayed` · `Out of **%1$s reels**` · `Over the next **10 years**` · `that's **%1$s** of your life` |

> `[INFERENCE]` Classic loss aversion is used twice: (a) "streak at risk / can be saved / repair" makes a lost streak feel like a loss to avoid; (b) "%1$d study days a year lost" and "%1$s of your life" frame time as already being lost.

### 2.5 Rewards, gamification, "brain dead" achievements (exact quotes)

| ID | Exact quote |
|----|-------------|
| 131 | `Achievement unlocked: brain dead` — used ironically as a fail state |
| 137 | `Game over for brain cells` |
| 142 | `Congratulations, you broke me` |
| 127 | `You've completed the rot` |
| 4790 / 4792 | `Challenge Your Friend` / `Challenge` |
| 4876–4916 | `Get those feet off the ground` · `Jump %1$d times` · `Get up and walk it off` · `Walk %1$d steps` · `Forehead Scan` · `Jump` · `Phone Flip Down` · `Scroll` · `Tap a card` · `Thumb Detox` · `Choose a challenge to unlock` |
| 4886 | `Enable NFC to use Tap a card challenge` |
| 4903 | `To turn off, you will have to complete a challenge` |
| 4940 | `You can unlock it to watch Reels/Shorts by completing physical challenges` |
| 5831–5832 | `Small challenges make you think twice` / `These challenges make you ask, **“Do I want to scroll?”**` |
| 4789 | `%1$d ahead of %2$s` (rank) |
| 5051 | `Rank` |
| 6058 / 6059 | `You've earned a gift for taking the first step!` / `Unlock Gift` |
| 5507–5514 | `Tap a gift box to open it` · `Choose gift box %1$d` · `winner's mindset` · `Lucky you received` · `special for you` · `So we have something` |
| 5950–5953 | `Spin` · `Every spin lands on the top prize` · `One **last** spin` · `You **won**` |
| 5722 / 6112–6113 | `Rate BrainPal` / `Liked the reel count idea? Rate your Experience.` / `Rate Your Experience` |
| 6378–6394 | `The Boomerang` / `The Deep Diver` / `The Early Bird` / `The Feed Hopper` / `The Light Touch` / `The Night Owl` / `The Snacker` / `The Steady Scroller` / `Your scrolling personality` |

> `[INFERENCE]` Gamification is unusual: "achievements" and "game over" are deployed as *negative* feedback for over-scrolling, while *positive* rewards are streaks, gifts, spins, battles/crowns, and "scrolling personality" badges.

### 2.6 Discipline / motivation / self-control (exact quotes)

`Build calmness, patience, and self-control` (5927) · `Stay present, stay happy…` (38) · `Be fully present.` (6305) · `Be present` (5802) · `Focus on what matters…` (42) · `Do you want your focus back, or more scrolling?` (50) · `Do you want to scroll, or take control back?` (57) · `You took back control` (6291) · `I'm committed` (5201) · `Own your time.` (6303) · `Scroll on your terms, not the algorithm’s` (6304) · `And a **calm, focused** mind` (5273) · `Small challenges make you think twice` (5831).

### 2.7 Named psychological tactics — explicit analytics event names (DEX, exact strings)

These are internal analytics labels and are strong evidence of intentional persuasion design:
`Paywall Guilt: Step Shown` · `Paywall Guilt: Answered` · `Paywall Guilt: Keep Clicked` · `Paywall Guilt: Not Now Clicked` · `Paywall Reassurance: Shown` · `Paywall Spin: Shown` · `Paywall Spin: Claimed` · `Paywall Spin: Not Now Clicked` · `Paywall: Time Back Shown` · `Paywall: Comparison Mode Changed` · `AntiCancelReminderWorker` · `D1 Retention Worker` · `BackPressOffer` · `BackOfferGift` · `Offer Countdown: Notification Shown` · `CheckoutAbandonReminderReceiver` · `NudgeWin` · `WinPushWorker` · `PeakHourPushWorker` · `PaceNudgeWorker` · `D1 Streak: Good Day Gift Shown` · `D1 Streak: Repaired` · `RepairStreakYesterday`.

> `[INFERENCE]` "Paywall Guilt", "Paywall Spin" (a guaranteed-win "spin the wheel" discount) and "Paywall Reassurance" are named monetization-psychology components. "AntiCancelReminderWorker" and "D1 Retention Worker" are dedicated retention/churn-control mechanisms.

---

## 3. MONETIZATION

### 3.1 Paywall / Pro / premium copy (exact quotes)

| ID | Exact quote |
|----|-------------|
| 4733 / 4740 | `Pro` / `Subscribe To Pro` |
| 6268 | `Benefits Of Pro!` |
| 6247 / 6248 | `Unlock with Pro` / `Upgrade to Pro` |
| 5150 | `%1$s a year instead of %2$s a month. You save %3$s a year.` |
| 5128 | `Your next year is %1$s, not %2$s. You save %3$s.` |
| 4762 | `Invest %1$s in Yourself` |
| 5947–5948 | `Before you **go**` / `Reels cost you` |
| 5940 | `Hold, then let go to smash` |
| 5942–5943 | `One last hit` / `Keep my %1$d%% gift` |
| 5951–5952 | `Every spin lands on the top prize` / `One **last** spin` |
| 6282–6283 | `Premium membership active` · `Member till` |
| 5623 | `You are Pro now.` |
| 6301 | `Reels, locked.` |
| 5103 / 5623 | `You're Pro` / `You are Pro now.` |
| 5109–5111 | `0 reels after %1$s` / `My locks` / `Locks are part of Pro.` |
| 5126 | `Open your %1$d%% gift` |
| 5130 | `Keep Pro for less` |
| 5146 | `Let Pro do the work` |
| 5217 / 5219 | `More with Pro` / `Get Pro and repair` |
| 5517 | `%1$s stayed. 7 days Pro is yours.` |
| 5555 | `Lock with Pro` |
| 6069–6073 | `Block Shorts with Pro` · `Block Shorts with Pro at ₹1` · `Battle a friend to scroll less` · `Lock reels anytime` · `Your count on every reel` |
| 6076 | `A roast every 50 reels` |
| 6170–6171 | `Locks are Pro. Your %1$d%% gift opens them.` / `Locks are Pro.` |
| 6241 | `Yesterday's full breakdown is ready. See every hour with Pro.` |
| 6282 / 6283 | `Premium membership active` / `Member till` |
| 6314–6328 | `BrainPal stopped these for you.` / `Cancel trial` / `Pro continues at %1$s from %2$s. Cancel anytime in BrainPal before then.` / `Your trial ends tomorrow` / `₹1 paid. Your UPI app shows AutoPay, nothing more is taken today.` / `Your trial is on` |

### 3.2 Prices and currency (exact quotes)

| ID | Exact quote | Note |
|----|-------------|------|
| 5959 | `₹1` | trial price |
| 5998 | `Try for ₹1` | |
| 6070 | `Block Shorts with Pro at ₹1` | |
| 6312 | `Start your ₹1 trial and get` | |
| 6327 | `₹1 paid. Your UPI app shows AutoPay, nothing more is taken today.` | |
| 20465 / 13155 etc. | `%1$d%% OFF hoje`, `%1$d%% OFF` (localized) | generic discount |
| 5834–5836 | `₹%1$s crore` · `₹%1$s lakh` · `₹%1$s` | salary question (targeting) |
| 5949 | `₹` | currency symbol alone |
| 7824 / 20828 / 22304 | `ลองในราคา ₹1` (th) · `R$1` (pt-BR) · `1 ₹` (fr) — localized price wrappers, all rounding to the same ₹1 trial | |
| 4763 / 5492 / 5946 | `per year` / `per month` / `%1$s a year` | |
| 5956–5957 | `month` / `year` | plan periods |
| 6007–6009 | `Lifetime` / `Weekly` / `Yearly` | plan types |
| 4770 / 5847–5851 | `1 year · pay once` · `Pay %1$s once for 1 year. No renewal.` · `Pay %1$s once` · `No AutoPay · Google Play` · `One payment · no auto-renew` | one-time plan |
| 5924–5925 | `Billed Annually · Cancel Anytime` / `Billed Monthly · Cancel Anytime` | |

> `[INFERENCE]` Actual numeric subscription prices are **not hardcoded** — they come from RevenueCat offerings at runtime. The only hardcoded cash price in copy is the **₹1 trial**. DEX confirms `cu=INR` (country/currency), Razorpay integration and Google Play Billing. RevenueCat product identifiers seen: `com.revenuecat.bimonthly_product`, `com.revenuecat.quarterly_product`.

### 3.3 Discounts, offers, countdowns (exact quotes)

| ID | Exact quote |
|----|-------------|
| 4713 / 4768 | `Claim %1$d%% Off` / `Claim %1$d%% off` |
| 4714 | `Claim your offer` |
| 4765 / 5488 / 5945 | `%1$d%% discount` / `%1$d%% off today` / `%1$d%% off` |
| 5058 / 5058 | `Unlock with %1$d%% off` |
| 5486 / 5487 / 6067 | `Offer ends in` / `Less than` / `ENDS IN %1$s` |
| 5493 / 5489–5494 | `%1$d%% OFF` / `%1$s/day` / `Usual price` |
| 5792–5796 | `%1$d%% offer` · `left to avail %1$s` · `left. %1$s/year instead of %2$s` · `%1$d%% off ends in %2$d min. %3$s/year instead of %4$s.` · `Your %1$d%% gift is ending` |
| 5859 / 5987 | `Claim Offer` / `3 days free, then %1$s` |
| 5511 / 5513 / 5514 | `a one-time offer.` / `special for you` / `So we have something` |
| 5571 / 5602 | `Your %1$d%% gift is back` / `Invite 5+ friends to enjoy` |
| 5684–5685 | `Limited Time Offers` / `Countdown reminders for limited time subscription offers` |
| 5943 / 5950–5953 | `Keep my %1$d%% gift` / `Spin` / `Every spin lands on the top prize` / `One **last** spin` / `You **won**` |
| 6126 | `%1$s · Today's bill` |
| 6128 | `NO REFUNDS.` |
| 4710 / 4737 | `Back offer reset` / `Reset back offer` (dev/debug strings) |

### 3.4 Trials, subscriptions, cancellation (exact quotes)

| ID | Exact quote |
|----|-------------|
| 4750 / 5997 | `Your BrainPal trial` / `How your free trial works` |
| 5864 / 5986–5988 | `%1$s (3 days trial)` · `%1$s today, then %2$s` · `3 days free, then %1$s` · `3-day trial · %1$s` |
| 5989–5994 | `Start my free trial` · `Day 2` · `Not for you? Cancel anytime before Day 3. No surprises.` · `Cancel anytime` · `Day 3` · `Trial ends and you’re charged %1$s. Cancel anytime before.` |
| 6005–6006 | `%1$s after your %2$s trial` / `%1$s after your free trial` |
| 6316–6325 | `%1$s starts on this date if you keep Pro.` / `Keep Pro` / `Pro stays on. %1$s starts on %2$s.` / `%1$d a day before your trial, %2$d a day now` / `About %1$d a day` / `Before your trial ends` / `Pro continues at %1$s from %2$s. Cancel anytime in BrainPal before then.` / `Your trial ends tomorrow` / `%1$s starts. Cancel anytime before, in Account.` / `We’ll remind you.` / `₹1 paid…` / `Your trial is on` |
| 4730 / 4749 / 5924–5925 | `Manage your subscription` · `Manage subscription` · `Billed Annually · Cancel Anytime` · `Billed Monthly · Cancel Anytime` |
| 5984–5985 | `Open Settings → Subscriptions → Cancel. Takes under a minute.` / `How do I cancel?` |
| 6269 / 6276–6277 | `Cancel Subscription` / `Subscription cancelled successfully` / `Sad to see you go! Can you tell us why you're cancelling?` |
| 6271–6275 | `I don't want Autopay` · `I don't use BrainPal anymore` · `It's out of my price range` · `Please specify your reason` · `Technical issues` |
| 6285 / 21134 | `Refund payment and remove Pro access` · `Reembolsar e remover o acesso Pro` (PT) |
| 5001 / 5000 / 5867 | `Approve AutoPay once in %1$s. You can stop it there any time.` · `Try %1$s again` · `Autopay may not work here. GPay or PhonePe works best.` |
| 6000–6004 / 6032 | `Failed to load offerings` · `No active subscription found` · `No plan available` · `Purchase cancelled` · `Purchase failed` |

### 3.5 Payment flow / methods (exact quotes)

`UPI` (5876) · `Razorpay` (5906) · `Phone Pe` (5871) · `Pay through Google Play` (4987) · `Google Play · UPI` (5854) · `Scan and pay using any UPI app` (5880) · `UPI payment QR code` (5884) · `Scan QR instead` (5849) · `Share Payment Link` (5856) · `Copy payment link` (5902) · `Payment link copied` (5903) · `Ask Parent to Scan & Pay` (5858) · `No card needed` (5039) · `No payment. It counts every reel you watch.` (5038) · `Payment Processing…` (5914) · `Hold on, we’re verifying your payment` (5917) · `You’ll get access once the payment is confirmed or any amount deducted will be refunded within 2–4 days.` (5918) · `If any amount was deducted, it will be refunded within 5 to 7 days.` (5873).

> `[INFERENCE]` The primary monetization stack is: RevenueCat paywalls/offerings (with remote-configured prices), Google Play Billing, and an India-specific UPI/Razorpay path with a ₹1 AutoPay trial. "Ask Parent to Scan & Pay" indicates a student/teen target.

### 3.6 Ads (exact findings)

- Resource string: `An ad` (6343).
- DEX: `AdMob ad impression logged from app. Potentially duplicative.` and `, adUnitId=`.
- Manifest: `ACCESS_ADSERVICES_ATTRIBUTION`, `ACCESS_ADSERVICES_AD_ID`, `ACCESS_ADSERVICES_CUSTOM_AUDIENCE`, `ACCESS_ADSERVICES_TOPICS`.
- Meme assets: `Powered by GIPHY` (5501), `Via Tenor` (5502).

> `[INFERENCE]` AdMob is integrated but there is almost no ad-facing user copy — ads appear incidental (possibly only in free/roast GIF delivery), not a primary revenue stream. No "watch an ad to unlock" copy was found.

---

## 4. NOTIFICATION COPY

### 4.1 Notification settings / channels (exact quotes, IDs 5673–5687)

| ID | Exact quote |
|----|-------------|
| 5676 | `Reels Wrapped` |
| 5677 | `Your weekly Reels Wrapped, delivered silently on Sunday night` |
| 5679 | `Push notifications` |
| 5681 | `Background service notifications` |
| 5683 | `General notifications` |
| 5684–5685 | `Limited Time Offers` / `Countdown reminders for limited time subscription offers` |
| 5686–5687 | `Permission Alerts` / `Alerts when Brainpal stops working because a required permission was turned off` |
| 4720–4721 | `Event notifications: Off` / `Event notifications: On` |
| 4950–4951 | `Hide event notifications` / `Show event notifications` |
| 5674 | `Debug analytics notifications` |

### 4.2 Reminder / nudge copy (exact quotes)

| ID | Exact quote |
|----|-------------|
| 4751 | `%1$s on %2$s, we’ll remind you on %3$s. Cancel anytime here.` |
| 4752 | `%1$s on %2$s. Cancel anytime here.` |
| 4967 / 4969 / 4956 | `Take a break?` / `Pause here?` / `Put it down?` |
| 4992–4993 | `Remind me later` / `We'll remind you at %1$s` |
| 6321 / 6326 | `We’ll remind you again on %1$s.` / `We’ll remind you.` |
| 6343 | `An ad` |
| 5171 | `Rotten egg` |
| 5173 / 5174 | `High-five` / `High-fives for under the limit, tomatoes for over.` |
| 5177 / 5176 / 5179 | `%1$s sent you a high-five` / `%1$s threw a rotten egg at you` / `%1$s threw a rotten tomato at you` |
| 5178 / 5180 | `You went over your limit today.` / `You stayed under your limit.` |
| 5485 | `%1$s billed yearly` |
| 5169–5170 | `New streak starts today` / `Your %1$d-day streak can be saved` |
| 5232–5234 | `%1$d-day streak at risk` / `Streak paused. Open to repair.` / `Streak starts tonight` |
| 5585 / 5588 | `Scroll less with me` / `Join me on BrainPal and let's find out who scrolls less!` |
| 5499 / 4687–4688 | `%1$s joined the battle` / `%1$s invited you to a Scroll Battle` / `Battle started with %1$s` |
| 5598 | `No deep link detected` (dev string) |
| 5688–5704 | `Back already?` · `Today, try to stay under %d.` · `A new day starts now.` · `Keep it up` · `Lock reels for 1 hour` · `Lock reels till 7 am` · `Your dream is waiting.` · `Your brain is half set up` · `Your limit starts tomorrow.` · `You’re at %d.` · `Sleep beats one more reel.` · `Keep scrolling` · `You’ll be tired tomorrow.` · `You hit %d today.` · `Lock reels for today?` · `Your limit is %d.` |
| 5710–5716 | `You again?` · `%s again.` · `Same time as the last 3 nights.` · `Switched to Shorts?` · `Same scroll, new app.` · `%1$d reels in %2$d seconds.` · `You’re not even watching.` |
| 5720 / 5721 | `It’s %s.` / `Lock reels till morning` |
| 5702 | `Keep scrolling` — shown as the "dismiss" option |

> `[INFERENCE]` Several of these read like actual push notification bodies: `Back already?`, `You again?`, `Sleep beats one more reel.`, `You’ll be tired tomorrow.`, `Same time as the last 3 nights.`, `Your dream is waiting.`, `Your brain is half set up`. DEX confirms worker classes: `StreakPushWorker`, `DailyWrapNotificationWorker`, `TrialReminderWorker`, `SaveProPushWorker`, `AntiCancelReminderWorker`, `PaceNudgeWorker`, `PeakHourPushWorker`, `FinishSetupPushWorker`, `OfferExpiryPushReceiver`, `BackPressOfferExpiryNotificationReceiver`, `d1lock/D1LockAlarmReceiver`.

---

## 5. BLOCKING / LIMIT COPY

### 5.1 Block/lock messages shown to user (exact quotes)

| ID | Exact quote |
|----|-------------|
| 4867–4874 | `Hold your phone on` · `Reels are Locked` · `Spotlight is Locked` · `TikTok is Locked` · `Unlock Reels` · `Unlock Shorts` · `Unlock Spotlight` · `Shorts are Locked` |
| 4848–4849 | `Cooldown time updated` / `Please wait till cooldown ends!` |
| 13934 / 25752 | `Tunggu dulu, lagi cooldown!` / `Aspetta che il cooldown finisca!` (ID/IT: "wait, cooldown in progress") |
| 4923 / 4927 / 4931 | `Reels unlock in %1$s` · `Settings unlock in %1$s` · `Unlocks in %1$s` |
| 5147 / 5148 | `This gift has ended` / `Your %1$d%% gift` |
| 5107 / 5112 | `Reels locked` / `Lock over` |
| 5115 | `5 seconds to think each time reels open.` |
| 5116 / 5117 | `Pause before reels` / `Still want reels?` |
| 5120–5122 | `No ending early.` / `No ending early until the lock ends.` / `Strict lock` |
| 5533 / 5534 / 5540 | `Strict lock is on` / `Reels open at %1$s` / `Reels locked tonight` |
| 6138 / 6143 | `Closed all day · strict` / `Strict is on, so there are no reel unlocks. You can still turn All day off.` |
| 6147–6151 | `Reels are closed` · `Reels stay closed till then.` · `Reels are closed · next unlock %1$s` · `Reels are closed all day` · `Reels are closed · unlock in BrainPal` |
| 6079–6092 | `Close reels all day` · `Reels close now. Unlock %1$d in BrainPal. Next unlock %2$s later.` · `Closed all day` · `Closes` · `Turn on limit lock` · `You’re past %1$d today. Starts tomorrow.` · `Turn on Night lock` · `First lock: after midnight, %1$s. Opens %2$s · %3$s` · `Starts now. Opens %1$s · %2$s` · `First lock: tonight, %1$s. Opens %2$s · %3$s` · `Night lock` |
| 6095–6105 | `Reels per unlock` · `Closed now · unlock in BrainPal` · `Starts tomorrow` · `Next: tonight, %1$s` · `Next: after midnight, %1$s` · `Closed now · opens %1$s` · `Your locks are on` · `2 hours` · `30 min` · `Wait before the next unlock` · `Set up locks` |
| 6116–6128 | `%1$d reels at %2$s` · `None of them` · `Tap the ones that` · `for your dream` · `**%1$d of %2$d** did nothing` · `Your **%1$s** scroll` · `**%1$d reels** in %2$d min` · `BRAINPAL` · `%1$s · Today's bill` · `Lock reels from tomorrow` · `NO REFUNDS.` · `Other apps` · `Share my bill` |
| 6134 / 6133 | `TOTAL` / `CERTIFIED` ("bill" metaphor for reels watched) |

### 5.2 Daily limits / quotas / "time's up" (exact quotes)

| ID | Exact quote |
|----|-------------|
| 2451–2452 | `%1$d reel(s) blocked so far.` |
| 2467 / 2468 | `%d reel over your limit` / `%d reels over your limit` |
| 2494 | `%d over today` |
| 2562–2563 | `%1$d reel(s) left today. Then closed till midnight.` |
| 5070–5073 | `Set limit` / `Stay under it to build a streak.` / `Set your daily limit` / `Change daily limit` |
| 5083–5089 | `Daily limit` / `reels a day` / `You hit your limit. Back tomorrow.` / `Set a daily limit first.` / `At my limit` |
| 5543 / 5553 / 5560–5561 | `Over your limit` / `Overnight` / `Limit hit` / `%1$d over %2$d` |
| 5650 / 5652 | `You’ve watched %1$d reels today. Your block is on. Want a stricter limit?` / `You’ve watched %1$d reels today. Your block is paused. Turn it back on?` |
| 5660 | `You’ve watched %1$d reels today. Want to block Shorts?` |
| 5699 / 5706 | `Your limit starts tomorrow.` / `Your limit is %d.` |
| 5735 | `Your limit: %1$d reels a day` |
| 5076–5081 | `Try %1$d next week?` · `%1$d days under %2$d` · `%1$s a day (suggested)` · `From tomorrow: %1$d a day.` · `Starts today.` · `Changes start tomorrow.` |
| 5138 | `It blocked %1$s reels for you. Turn it back on?` |
| 5152 / 5155 / 5162 | `BrainPal stopped counting` / `Bubble and locks paused` / `Your reel count is paused` |
| 5087 | `You hit your limit. Back tomorrow.` |
| 6157 | `Set a daily limit to use this` |

> `[INFERENCE]` There is no literal "Time's up" string. The equivalent messages are "You hit your limit. Back tomorrow.", "Closed till midnight", "Reels are closed", and "Limit reached".

### 5.3 Block configuration / off-switches (exact quotes)

`Block added` (4843) · `Block deleted` (4844) · `Blocking turned off` (4845) · `Blocking turned on` (4846) · `Delete Block` (4850) · `Delete Lock` (4851) · `Delete block?` (4853) · `This removes the block rule. You can add it again later.` (4852) · `Set My Limit` (4917) · `Turn Off Block` (4933) · `How long do you want to turn off blocking?` (4938) · `Turn On Block` (4939) · `Rest of the day` / `7 days` / `Till tomorrow` (4935–4937) · `Pause Brainpal blocking: Off` / `Pause Brainpal blocking: On` (4711–4712) · `Old Reels Block: Off` / `Old Reels Block: On` (4731–4732) · `Block/Feature not working` (5464) · `Brainpal stopped working` (4706).

---

## 6. LOCALIZATION

`[INFERENCE]` Locale list derived from Unicode script detection and language-specific stopword/autonym scans over all 27,066 resource strings. Counts are per-string hits (a string may contain shared tokens such as "reels"/"streak", so counts are indicative, not exact translation totals).

| Locale / language | Script | Indicative string count | Evidence sample (exact) |
|-------------------|--------|-------------------------|-------------------------|
| English (base) | Latin | ~7,100 | `Focus on the good…` [#33] |
| Arabic | Arabic script | 1,962 | `جرّب بـ ₹1` [#11346] |
| Tamil | Tamil | 1,937 | `ரீல்ஸ்...` [#171] |
| French | Latin | 1,906 | `Retrouve le calme maintenant…` [#1375] |
| Thai | Thai | 1,796 | `โฟกัสที่สิ่งดีๆ…` [#179] |
| Korean | Hangul | 1,786 | `₹1에 체험하기` [#23801] |
| German | Latin | 1,449 | `Kurze Pause oder nächste Doomspirale?` [#873] |
| Vietnamese | Latin | 1,000 | `Thử với ₹1` [#9406] |
| Turkish | Latin | 938 | `Limitinin %d reel üstündesin` [#3074] |
| Spanish | Latin | 907 | `Busca calma, no caos…` [#1630] |
| Polish | Latin | 606 | `Ustaw limit` [#16948] |
| Indonesian | Latin | 554 | `Bahasa` [#13804]; `Coba cuma ₹1` [#14854] |
| Portuguese | Latin | 545 | `Testar por ₹1` [#20859] |
| Italian | Latin | 455 | `Prova a ₹1` [#26661] |
| Bengali | Bengali | 1 (single string, likely partial) | [#18303] |

Also present: a language picker — `Language` (4708), `Meme language` (5503), `Select preferred language` (5614); DEX shows `AccountLanguageSettings` and `preferredLocaleOverrideRateLimiter`. Meme GIF providers are localized via `Powered by GIPHY` / `Via Tenor`, and copy explicitly says `show memes in your language` (4699).

> `[INFERENCE]` No Devanagari/Hindi string block was found despite the India-focused ₹/UPI monetization; the Indian language present is Tamil. Bengali appears as a single string only (likely an incomplete/edge locale).

---

## 7. FEATURE INVENTORY FROM STRINGS

### 7.1 Navigation routes (DEX, exact class names) — screens present

| Feature area | Exact navigation route / class (DEX) |
|--------------|--------------------------------------|
| Reel counter | `...navigation.Home`, `...navigation.MyStats`, `...navigation.Intro`, `...navigation.Setup` |
| Block Reels | `BlockReelsOnboardingStep1/2/3`, `BlockReelsConfigBottomSheet`, `BlockReelsDeleteBottomSheet`, `BlockReelsTurnOffBottomSheet`, `BlockReelsNfcTurnOffGate` |
| Screen-time limits / D1 Lock | `DailyLimitSettings`, `D1SwitchToYearly`, `HappyNightsRoute`, `...feature_d1_lock.presentation.overlay.D1LockOverlayActivity`, `D1LocksActivity`, `...d1lock/notification/D1LockAlarmReceiver` |
| Streaks | `StreakMomentRoute`, `...feature_limit_streak/...` (`RepairStreak`, `FriendReactionApi`) |
| Duels / battles | `Duel`, `BattleStats`, `AcceptBattleBottomSheet`, `...feature_duel/...` |
| Invites / friends | `InviteBottomSheet`, `AccountFriends`, `FriendActionsBottomSheet`, `FriendAccepted`, `AfterPurchaseInvite`, `SetupSuccessInvite` |
| Paywall / subscription | `Paywall`, `SubscriptionStatus`, `SubscriptionSuccess`, `TrialStarted`, `TrialEnding`, `CancelSurvey`, `BackPressOffer`, `BackOfferGift`, `D1SwitchToYearly`, `...ProFeatureTour` |
| Stats / insights | `MyStats`, `DailyWrap`, `WeeklyStoryShare`, `...feature_stats/...`, `...feature_weekly_story/...` |
| Wrapped | `Reels Wrapped`, `WeeklyStoryShare`, `...presentation.share.WeeklyStoryShareTargetReceiver` |
| Widgets | `AddWidgetBottomSheet`, `PostSetupAddWidget`, `WidgetSecondAskBottomSheet`, `...feature_widget/...` |
| Onboarding | `EntryOnboarding`, `OnboardingQuestions`, `BrainResetOnboarding`, `PostSetupMoneyStory`, `HandoffFreeCounterFallback`, `HandoffPermissionsDisclaimer`, `WhereFoundUsBottomSheet` |
| Nudges | `NudgeWin`, `...feature_nudges/...`, `Keepsake` |
| Reel recall / seal | `...feature_reel_recall.presentation.ReelRecallOverlayActivity`, `...feature_sealed_guess.presentation.SealedGuessActivity` |
| Rating / feedback | `RateUs`, `FeedbackScreen`, `UninstallFeedbackBottomSheet` |
| Legal / account | `Legal`, `AccountSettings`, `AccountLanguageSettings`, `LoginBottomSheet`, `LogoutGuardBottomSheet`, `MissingPermissionsBottomSheet`, `MissingPermissionsFullScreen` |

### 7.2 User-visible feature names found only in strings (exact quotes)

| Feature | Exact string(s) |
|---------|-----------------|
| Reels Counter / Shorts Counter | `See your reels count` (4945) · `Shorts Counter` (4953) · `Your reel counter is enabled` (5037) · `See my reels at a glance` (6353) |
| Floating bubble / overlay counter | `Bubble and locks paused` (5155) · `Counter size` (4715) · `Display over other apps: Lets BrainPal show your reel count on top of apps.` (6219) |
| Locks / Night Lock | `My locks` (5110) · `Night lock` (6092) · `Add your first lock` (6152) · `Strict lock` (5122) · `Every night 11 pm–7 am` (5097) |
| BrainPal Buddy (widget) | `BrainPal Buddy` (4975) · `BuddyWidgetReceiver` (DEX) |
| Scroll Battle / Duels | `Scroll Battle` (4817) · `BrainPal Battle` (4833) · `Battle stats` (4816) · `Accept Battle` (4684) |
| Leaderboard | `Leaderboard` (5052) · `Daily leaderboard updates` (5675) |
| Daily / Weekly Wrap & Wrapped | `Weekly wrap` (5563) · `Reels Wrapped` (5676) · `Your Reels Wrapped is ready` (6366) · `Your week in reels` (6371) |
| Reels "bill" | `BRAINPAL` / `%1$s · Today's bill` / `TOTAL` / `Share my bill` (6125–6130) |
| Physical challenges | `Forehead Scan` (4906) · `Phone Flip Down` (4908) · `Thumb Detox` (4911) · `Tap a card` (4910) · `Jump` (4907) · `Walk %1$d steps` (4916) |
| Reel roast / memes | `A roast every 50 reels` (6076) · `show memes in your language` (4699) · `Powered by GIPHY` (5501) |
| Streaks & repairs | `Streak` (5564) · `Repair` (5196) · `Blocks` (5565) · `Your %d-day streak` (5717) |
| Sealed guess / prediction | `My guess` (6202) · `I wrote down tomorrow’s number.` (6210) · `Sealed until %1$s` (6211) · `You beat my guess by %1$d.` (6198) |
| Pace nudge | `PaceNudgeWorker` (DEX) · `Take a break?` (4967) |
| Happy Nights | `HappyNightsRoute` (DEX) · `Good sleep, for two` (5606) |

### 7.3 Backend / analytics signals (DEX, exact strings)

API paths: `/stats/api/v1/user/config/update` · `/stats/api/v1/user/scroll/update` · `/stats/api/v1/duel/friends_history`.
Hosts: `https://puraa.regainapp.ai/brainrot-permission-videos/` (OEM permission tutorials for Samsung/Xiaomi/Vivo/Realme/Motorola), `https://invite.brainrotapp.ai/vote/`, `https://api-paywalls.revenuecat.com/`, `brainpal.app`, `brainpalapp.ai`.
SDKs: RevenueCat (`com.revenuecat.purchases.*`), Razorpay (`Lcom/razorpay/...`), Firebase (Analytics/Crashlytics/Messaging/Performance), Couchbase Lite, AdMob, GIPHY/Tenor, Facebook/Instagram SDKs.

---

## 8. HEADLINE OBSERVATIONS (inferences)

1. **Dual identity:** product copy is calm/wellbeing ("Find peace in the moment…", "Own your time."), but the engagement layer is an anthropomorphised, verbal-abuse "brain rot" roast ladder that escalates with scroll count ("This is brain abuse" → "Achievement unlocked: brain dead" → "Congratulations, you broke me").
2. **Shame + social comparison as retention:** battles, leaderboards, "rotten egg/tomato" reactions, "You vs everyone on BrainPal", and "rotten" brain-status messages weaponise comparison and embarrassment.
3. **Loss aversion everywhere:** streak-at-risk/repair, "%1$d study days a year lost", "that's %1$s of your life" over 10 years, and "Promises break" — all frame inaction as a loss.
4. **Physical friction as a feature:** to disable blocks or unlock reels the user must jump, walk, flip the phone, do a "Forehead Scan"/"Thumb Detox", or tap an NFC card — "To turn off, you will have to complete a challenge" (4903).
5. **Monetization is India-first and high-pressure:** ₹1 AutoPay trial, UPI/Razorpay/GPay/PhonePe, "Ask Parent to Scan & Pay", plus named "Paywall Guilt", "Paywall Spin" (guaranteed-win discount), "Limited Time Offers" countdowns, "AntiCancelReminderWorker" and "NO REFUNDS." Exact subscription prices are not in the binary — they are fetched from RevenueCat at runtime.

---
*End of report. All quotes are verbatim from `C:\AppReverseEngineering\brainpal\logs\*`; string IDs are `String #N` from `res_strings.txt`.*
