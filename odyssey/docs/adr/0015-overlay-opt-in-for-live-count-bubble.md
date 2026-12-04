# ADR 0015 — Overlay opt-in for the live-count bubble (P8F-8)

> **Status:** Accepted
> **Date:** 2026-12-01
> **Decision owner:** the app owner, 2026-12-01
> **Scope:** policy for P8F-8. This document writes no counting code.

## 1. Decision

Odyssey may draw a small floating bubble showing today's live reel/Shorts count over other apps, but only as a **separate, default-off opt-in** that requires both:

1. the count-only Accessibility opt-in from ADR 0013 (counting must be on), and
2. the `SYSTEM_ALERT_WINDOW` (overlay) grant from the user.

The bubble is the only overlay Odyssey uses for counting. It is off by default, can be turned off in one tap, and turning it off removes the overlay immediately and leaves no other user data changed.

The overlay will:

- render only the current day's count as a number, plus the Odyssey mark; never any screen content, app name, caption, screenshot or interest from the observed app;
- be a small, fixed-size view positioned at the screen edge; it must not cover the underlying app's interactive area;
- use `FLAG_NOT_FOCUSABLE` and a touch listener that consumes events only inside its own small hit rect, so taps outside the bubble pass through to the app underneath;
- appear only while counting is on and the Accessibility service is bound; disappear immediately when counting is turned off or the service unbinds;
- be local-only: no network call, no upload, no analytics;
- derive "today" from local midnight (no alarm or timer);
- be removable with one tap from the Focus screen and from the system overlay settings.

It will **not** render screen content, block taps outside its hit area, persist across reboots without re-checking both gates, or act as a launcher/shortcut to another app.

## 2. Honest fallback

If the overlay grant is refused or revoked, Odyssey keeps counting (per ADR 0013) and shows the count inside the app only. No fake or stale number is shown on screen. The bubble simply never appears.

## 3. Inherited assumptions resolved

- **BrainPal's overlay** (small brain+count bubble over tracked apps): adopted for the *shape* (small count bubble, edge position), but re-skinned with Odyssey tokens and with the tap-through rule above. BrainPal's overlay is not a model for content capture or gesture injection.
- **Regain's overlay patterns**: not adopted; Odyssey's overlay is count-only and non-blocking.

## 4. Risk and consequence

`SYSTEM_ALERT_WINDOW` is a sensitive permission and Play review may question its necessity. The owner accepts that risk. If review rejects the overlay, the in-app count (P8F-4) and the minutes fallback (ADR 0013 §2) remain the shipping path; the bubble is simply not offered in that build. The bubble is never a requirement for counting to work.

This decision unblocks P8F-8. XL16 still needs the XL12 widget surface. No overlay code may ship until the implementation follows this ADR.
