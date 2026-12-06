# ADR 0013 — Count-only Accessibility opt-in for short-form counting

> **Status:** Accepted
> **Date:** 2026-11-24
> **Decision owner:** the app owner, 2026-11-24
> **Scope:** policy for P8F-5. This document writes no counting code.

## 1. Decision

Odyssey may use one narrow, opt-in Android Accessibility service to **count** short-form video sessions in a fixed set of apps. The service is the only mechanism approved for a reel count. It is off by default, can be turned off in one tap, and the off state stops the service and clears no other user data.

The service will:

- subscribe only to `typeWindowsChanged`, `typeViewScrolled`, `typeWindowContentChanged` and `typeWindowStateChanged`, with a 500 ms notification timeout;
- watch only the six hard-coded packages already specified for BP-1;
- count heuristically and throttled, never treating one event as one video;
- keep all data on the device, with no network call, upload, analytics, screen text, captions, screenshots or interest inference;
- derive "today" from local midnight, with no alarm, wake lock or polling loop;
- expose the count read-only to the web layer; the web never owns a second writable copy;
- show "counting off" when the user chose off, and "counting unavailable" until a real count exists.

It will **not** request `canPerformGestures` (no injected taps or swipes), will not read node text, captions, titles, or screenshots, and will not block apps. (`canRetrieveWindowContent` + `flagReportViewIds` may be used strictly to check structural container view IDs such as `reel_recycler` / `clips_viewer_view_pager` so long-form videos and home feeds are excluded.) The earlier XL5 decision declined Accessibility for blocking; this decision is strictly narrower and does not reopen it.

## 2. Honest fallback

If Accessibility cannot be used, because the user declines or because Play will not accept the listing, Odyssey may read per-app foreground **time** with `UsageStatsManager`. That figure is displayed as **minutes**, never as "reels", and an estimate is always labelled as an estimate. No fake count is shown in either state.

## 3. Inherited assumptions resolved

- **Regain `[A10]`** (detect Shorts by Accessibility view IDs or node text): not adopted. It needs content-side inspection; this ADR keeps the detector to package and event type only.
- **Regain `[A13]`** (a deliberately narrow Accessibility config, not the original `0xffffffff`): adopted, with the four-event set and 500 ms timeout above.
- **BrainPal `A03`** (counting is heuristic and throttled, 16 increments from 23 swipes): accepted. One event is one signal, not one video, and the UI must not imply exact per-video counting.
- **BrainPal `A13`** (watch-time fallback): accepted only as a clearly labelled minutes estimate.
- **BrainPal `A14`** ("Accessibility data never leaves the device"): recorded as an unverified claim of the observed app, not as evidence for Odyssey. Odyssey enforces local-only by having no upload path at all.

## 4. Risk and consequence

Google Play restricts Accessibility APIs to accessibility purposes and may reject a count-only analytics use at review. The owner accepts that risk at decision time. If review rejects it, the minutes fallback in §2 is the shipping path; no request to grant the service is made in that build.

This decision unblocks BP-1, P8F-4, P8F-6 and P8F-7. P8F-8 still needs its own overlay opt-in, and XL16 still needs the XL12 widget surface. No counting code may ship until the implementation follows this ADR.
