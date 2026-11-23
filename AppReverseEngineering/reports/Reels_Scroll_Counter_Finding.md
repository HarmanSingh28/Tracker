# Shorts/Reels scroll counter — what the APK actually does

Target: `ai.regainapp` v76.1.2138 (`extracted/base.apk`) · analysis date 2026-11-23.
Method: static decompilation only, via the scoped `jadx-headless-mcp` 0.7.1 server
(from `tools/`) with `--include-packages ai.blox100 --resources lite`. No runtime
observation, no device interaction, no network call. Decompiled Java is evidence,
not original source.

## Finding

The only `reelsScrolledCount` in the DEX is a field of
`ai.blox100.services.MyMonitorInAppBlockService` (type `int`). It is an **internal
scroll-detection signal**, not a user-facing tally: no UI, database column, or
notification carrying this value was found.

Relevant members of that service (242 methods, 74 fields):

| Member | What the decompiled body shows |
|---|---|
| `extractNumbersFromReels(String, List<kg.c>)` | Walks accessibility nodes (`kg.c`) and parses integers from each node's `text` and `contentDescription`; returns the list of parseable numbers or `null`. |
| `getShortsReelsText(boolean)` | Builds a lower-cased word set used to recognise short-form controls: `like`, `dislike`, `comment`, `share`, `remix`, `try remix`, `like button`, `view comments`, `send`, `whatsapp`, `navigate to your reels`, `reactions`, `comments`, `shares` (plus `more` for one app variant), extended by a server/local synonym map. |
| `checkIfScrolled(String, String, List<Integer>)` | Compares the current number set with the previous one stored in `lastLikesDigest`. Set differences are computed, then each changed number is accepted as "same" when within **±2** of a number on the other side. When the change is not explained by that tolerance, `reelsScrolledCount` is incremented — **only when the app-predicate for YouTube matches** — and a log line `YouTube Reels scrolled count incremented...` is emitted under tag `ScrollDetector`. |
| `isReelsInProgress(String)` | For Instagram, uses short-form-content detection with the marker `com.instagram.android:id/layout_comment_thread_edittext` and a "first reel" flag. For YouTube, reads channel/content-type info and calls `checkIfScrolled(...)`; the YouTube short-form state requires the short-form content type **and** no detected scroll. |
| `resetReels()` | Clears `lastLikesDigest` only; it does **not** reset `reelsScrolledCount`. |

Static reference sweep (`get_xrefs_to_field`) found three references to the field:
its synthetic getter, its synthetic setter, and `checkIfScrolled`. No code reader
of the synthetic accessors was found in this artifact, so any downstream display
or persistence of the value remains **unknown** — the defensible conclusion is
that the value drives detection logic inside the service.

## Consequence for rebuilding

Do not present a copied "reels scrolled" number as a faithful reproduction of an
observed user-facing feature: the observation supports a detector, not a counter
screen. A rebuild needs its own product decision for the displayed number.

Owner decision 2026-11-23: **native detection only**. The focus page stays honest
with a "counting unavailable" state until a narrow, opt-in Accessibility service
is approved by a Play-policy decision and ADR. No manual tap counter, no
`UsageStatsManager` time proxy, and no placeholder zero. The native counter must
stay local, content-free, default-off, derivable at local midnight, and
stoppable; no wake loop and no upload.

## Limitations

- Static evidence cannot show whether or when the counter was rendered to a user.
- Obfuscated accessors may have callers outside the `ai.blox100` package filter.
- The ±2 tolerance and the ±2 comparison are read from decompiled control flow;
  they are implementation details of the original detector, not a recommended
  product rule for Odyssey.
