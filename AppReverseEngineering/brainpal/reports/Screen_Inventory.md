# BrainPal — Screen Inventory

All runtime screens are under `screenshots/`. `✅` = observed on the running emulator; `📄` = present only in static strings/manifest; `🔒` = Pro-gated or login-gated.

## A. Observed runtime screens

| # | Screen / state | Evidence | Entry point | Key content / behaviour |
|---|---|---|---|---|
| A1 | PairIP/Play license intercept | `01_launch.png`, `02_after_play_dialog.png`, `03_app_relaunch.png` | side-loaded emulator launch | "To continue using BrainPal: See Your Reel Count, get it on Google Play"; app process dies. Resolved by Google sign-in. |
| A2 | Permission explanation sheet | `05_permission_explanation.png`, `.xml` | "Why should I give this permission?" | Overlay + Background + Accessibility rationales; "You can remove this permission anytime." |
| A3 | Permission gate — overlay | `04_emulator_retry.png` | first licensed launch | "Enable permissions to start counting reels" → Display over other apps |
| A4 | Permission gate — Accessibility | `12_emulator_relaunch.png`, `.xml` | after overlay | "Uh-oh! Some permissions are missing — Fix the permissions for BrainPal to detect reels." → Accessibility → Allow |
| A5 | Android Accessibility settings | `15_accessibility_settings.png`, `16_brainpal_accessibility.png`, `24_accessibility_service_detail.xml` | Allow | BrainPal 🧠 "On / Tap here to enable"; "Use BrainPal" switch; long privacy rationale; shortcut / Settings / App info |
| A6 | System confirmation dialog | `26_accessibility_toggle_on_confirm.xml` | toggle on | "Allow BrainPal to have full control of your device?" |
| A7 | PermissionSteps overlay ("Got It") | `23_fix_accessibility_tap.png`, `49_profile2.png` | Fix in 1 tap / health check | Steps: 1 Open "BrainPal", 2 Turn on "Use BrainPal"; translucent overlay, can enter PiP 🔍 |
| A8 | **Home / Today** | `22_app_gate.png`, `27_home_after_fix.png`, `48_home_fixed2.png`, `56_at_limit.png` | launcher | avatar, 🔥 streak, big reel count, 5×5 jar, remaining, PRO countdown, Lock reels Pro, bottom nav |
| A9 | "Stopped counting" banner state | `22_app_gate.png` | after service drop | red bar: "BrainPal stopped counting / Turn BrainPal off and on in Accessibility" + "Fix in 1 tap" |
| A10 | **Blocks** | `28_blocks_tab.png`, `.xml` | bottom nav | timeline, Night / At my limit / All day / +Add schedule / Strict lock, all off; header "Locks are Pro. Your 80% gift opens them." |
| A11 | **Paywall** | `29_blocks_pro_gate.png`, `30_paywall_scrolled.png`, `31_paywall_features.png` | any lock | headline, 80% ticket, countdown, testimonials, Before/After image, plans ₹199/yr vs ₹99/mo, UPI |
| A12 | Payment-method sheet | `32_pay_via_options.png`, `.xml` | Pay Via dropdown | "Pay by / UPI / Choose payment method": Pay via QR code [New], Pay using link |
| A13 | **Battle** | `33_battle_tab.png`, `.xml` | bottom nav | "SCROLL BATTLE", Friends button, `< Today >`, You=8, invite placeholders 2–5 |
| A14 | Friends login sheet | `34_battle_friends.xml` | Friends | "Login or Create an account to invite a friend", Continue With Google, privacy link |
| A15 | **Progress — Daily** | `37_progress_tab.png`, `.xml` | bottom nav | `< Today >`, hourly bars, `8 Total Reels`, `1m Time spent`, PRO banner, Top apps: YouTube 8 / 1m |
| A16 | **Progress — Weekly (Pro blur)** | `38_progress_weekly.png`, `.xml` | Weekly tab | Streak 0 days, Nov 23–29, blurred sample bars, "Unlock your full progress" / Unlock with Pro 🔒 |
| A17 | **Profile / Settings** | `39_profile.png`, `59_profile_now.png`, `40_profile_scrolled.png` | avatar | Login/Create, PRO banner, Widgets, Daily limit, Friends, Feedback, Language, Rate us, Legal, Counter size, version |
| A18 | Daily limit picker | `60_daily_limit_screen.png`, `.xml` | Settings → Daily limit | wheel 10/20/30/40/50, "Changes start tomorrow.", Save / Not now (not saved) |
| A19 | Widgets setup sheet | `61_widgets_screen.png`, `.xml` | Settings → Widgets | "Add widget — See your reel count instantly from your home screen.", teal preview card, Add Widget |
| A20 | Language list | `62_language_screen.png`, `.xml` | Settings → Language | English, Arabic, French, German, Indonesian, Italian, Korean, Polish, … |
| A21 | Legal | `63_legal_screen.png`, `.xml` | Settings → Legal | Terms of Use, Privacy Policy, Refund Policy |
| A22 | Counter size sheet | `64_counter_size.png`, `.xml` | Settings → Counter size | Small / Large |
| A23 | Lock reels sheet | `50_lock_reels_tap.png`, `.xml` | Home CTA | "Reels open again at 4:38 pm", "Lock with Pro · 80% off", Not now 🔒 |
| A24 | YouTube Shorts + floating bubble | `53_youtube_shorts.png`, `54_after_5_swipes.png`, `55_after_12_more_swipes.png`, `56_at_limit.png` | YouTube → Shorts | brain bubble with count 9→13→21→25; translucent side bubble |
| A25 | Limit nudge over Shorts | `56_at_limit.png`, `57_limit_step2.png` | reaching 25 | "25 reels on day one. Your limit starts tomorrow." + Got it + `1/3` badge |
| A26 | Android ANR dialogs (instability) | `10b_brainpal_anr.png`, `19_after_system_anr.xml` | pre-fix emulator | "BrainPal isn't responding" / "Process system isn't responding" — environment issue |

## B. Screens/features present statically or as components but not reached live

| Screen / feature | Evidence | Status |
|---|---|---|
| Onboarding flow (role, when do you scroll, screen time, health problems, dream, reel limit, time-back goal, salary, sleep/wake) | `Copy_And_Psychology_Static.md` §1.2; `prod_onboarding_questions.txt` | 📄 not reset (would delete data) |
| Display pop-up permission rationale | res strings 6223 | 📄 |
| `D1LocksActivity` / `D1LockOverlayActivity` — day-1 lock | manifest + DEX | 📄/🔍 not triggered |
| `ReelRecallOverlayActivity` — reel recall | manifest | 📄 not triggered |
| `SealedGuessActivity` / `SealedGuessPushReceiver` | manifest | 📄 not triggered |
| `feature_pace_nudge.PaceNudgeDismissReceiver` / pace nudge | manifest, DEX | 📄 not triggered |
| `feature_weekly_story` share target | manifest | 📄 not triggered |
| Rating prompt overlay | `RatingPromptOverlayActivity` | 📄 not triggered |
| Back-press offer / checkout abandon / offer-expiry notifications | `feature_subscription.domain.receiver.*`, `kc.a` config keys | 📄/🔍 not triggered (no purchase) |
| Checkout / actual payment screens | Razorpay, RevenueCat, `CheckoutActivity` subclass | 🔒 intentionally not entered |
| Premium themes / science-backed music | searched, absent | ❌ not in this app |

## C. Navigation graph (observed)

```
Launcher
 └─ MainActivity (Jetpack Compose)
     ├─ Today  ──► Lock reels sheet ──► Paywall ──► Payment method sheet
     │    └─ avatar ──► Profile/Settings
     │                    ├─ Daily limit
     │                    ├─ Widgets
     │                    ├─ Friends ──► login sheet
     │                    ├─ Language
     │                    ├─ Legal
     │                    ├─ Counter size
     │                    └─ Feedback / Rate us (external)
     ├─ Blocks ──► any lock toggle ──► Paywall
     ├─ Battle ──► Friends ──► login sheet
     └─ Progress ──► Daily | Weekly(Pro blur)

System overlays launched by app:
 PermissionStepsOverlayActivity (PiP capable)
 BlockReelsOverlayActivity
 D1LockOverlayActivity
 ReelRecallOverlayActivity
 RatingPromptOverlayActivity
```
