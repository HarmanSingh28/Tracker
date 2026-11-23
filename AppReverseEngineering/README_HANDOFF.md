# AppReverseEngineering — Handoff README

## What this folder is

A complete reverse-engineering package for `ai.regainapp` v76.1.2138, plus a build-ready implementation spec for creating a functionally similar app. **It contains no application source code** — it is documentation, evidence, and tooling.

## Start here

1. `reports/Complete_App_Analysis.md` — behavioral overview of every feature
2. `reports/Implementation_Spec.md` — **build source of truth** (schema, state machines, modules, screens, build order, acceptance tests, assumptions)
3. `reports/Decompilation_Setup.md` — how to continue static decompilation with REA
4. `reports/Technical_Architecture.md` + `reports/Copy_And_Psychology_Static.md` — deep evidence
5. `screenshots/` — 107 PNGs + 101 UI hierarchy XMLs, named `01`–`51` (onboarding) and `R01`–`R46` (features)

Other reports: `Onboarding_Analysis.md`, `Screen_Inventory.md`, `Permission_Inventory.md`, `Static_Recon.md`.

## Folder contents

| Path | Contents |
|---|---|
| `original.apk`, `extracted/` | Target APK (79 MB) and split APKs |
| `screenshots/` | Screenshots + `uiautomator` XML dumps |
| `reports/` | 8 Markdown reports |
| `logs/` | Manifest xmltree, 152k DEX strings, 58k resource strings, notification dump, a few decompiled classes |
| `tools/jadx-headless-mcp-0.7.1-all.jar` | JADX MCP server used by REA (40.6 MB, SHA-256 `6e5eacf5…573ff75`) |
| `capture.ps1` | Screenshot + UI-hierarchy capture helper (uses hardcoded device `emulator-5554`) |
| `mcp_call.ps1` | Helper to call the local JADX HTTP MCP server (contains a **stale session ID** — re-initialize before use) |
| `apk_analysis/` | Empty |

## Machine / environment requirements (NOT in this folder)

- **JDK 17+** — here: `C:\Users\harma\.jdks\jbr-17.0.14`
- **Android SDK + adb** — here: `C:\Users\harma\AppData\Local\Android\Sdk`
- **Python 3.11** — used only for the original string mining
- **REA MCP server** connected to the agent
- **Network access** — needed to download Gradle dependencies and SDK components when building
- **Android Studio / Gradle / Kotlin toolchain** — required to create the new app

## Portability warning

Several paths and values are machine-specific:

- `REA_JADX_MCP_JAR` is a **user-level env var** pointing to `C:\AppReverseEngineering\tools\jadx-headless-mcp-0.7.1-all.jar`. On another machine, set it to the new absolute path.
- `capture.ps1` hardcodes `emulator-5554`.
- `mcp_call.ps1` hardcodes an MCP session ID from a finished session — must be re-initialized.
- SDK/JDK paths above are local to this machine.

## Can the folder alone produce the new app?

| Task | Folder sufficient? |
|---|---|
| Understand the original app completely | Yes |
| Continue decompilation | Yes, given JDK + REA env var |
| Write more analysis reports | Yes |
| Scaffold and implement a new Android app | **No** — needs Android toolchain, network, and original assets/branding created from scratch |
| Run the new app | No — needs SDK/emulator |

The spec tells the agent *what* to build and *how the pieces behave*; it does not include a Gradle project, source files, API keys, or artwork.

## Non-negotiable rules for the implementing agent

- Do not reuse the original app name, mascot, artwork, copy strings, videos, or backend endpoints.
- Implement all 13 PRO features in `Implementation_Spec.md` §19 **except** Premium Themes and Science-Backed Music.
- Do not implement hidden anti-uninstall or user-trapping behavior. Strict Mode features must be opt-in and reversible.
- Resolve or explicitly log every `[A##]` assumption tag.
- Follow build order §13 and satisfy acceptance tests §14.

## Current state of the test device

Onboarding complete; two short focus sessions recorded; one private test group `RETestGroup`; only `POST_NOTIFICATIONS` and `PACKAGE_USAGE_STATS` granted; no purchase, no trial, no powerful permission, no data deleted.
