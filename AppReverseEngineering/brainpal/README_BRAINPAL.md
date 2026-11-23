# BrainPal reverse-engineering package

Everything produced for the BrainPal analysis lives in this folder. Copy the folder as-is into another project.

## Start here

0. **`reports/Reverification_Addendum.md`** — FINAL re-verification pass. Read this FIRST: it corrects earlier claims (the UI is Compose, not Flutter; `com.ss.android.ugc.trill` is a TikTok variant; real API/Room/Remote-Config details) and contains a brief master index of everything noticed.
1. `reports/Complete_App_Analysis.md` — full findings, available vs unavailable, evidence labels.
2. `reports/Implementation_Spec.md` — build-ready specification for a BrainPal-like app.
3. `reports/Screen_Inventory.md` — every observed screen + static-only screens.
4. `reports/Permission_Inventory.md` — all declared permissions and what was actually granted.
5. `reports/Runtime_Test_Log.md` — chronological adb test log, including the reel-counting test.
6. `reports/Decompilation_Findings.md` — JADX setup and verbatim decompiled evidence.
7. `reports/Technical_Architecture.md` and `reports/Copy_And_Psychology_Static.md` — deeper static analyses produced earlier.

## Folder contents

| Path | What it is |
|---|---|
| `apk/base.apk`, `apk/split_*.apk` | APK/splits pulled from `com.brainrot.android` on phone `96261661` |
| `extracted/classes*.dex` | DEX files extracted from the APK |
| `logs/AndroidManifest.xmltree.txt` (+ `_utf8.txt`) | aapt2 decoded manifest tree |
| `logs/rc_defaults.xml`, `logs/accessibility_service_config.xml`, `logs/room_create_tables.txt` | verbatim recovered Remote Config defaults, accessibility service config, Room CREATE statements |
| `logs/res_strings.txt`, `logs/dex_strings.txt` | resource/DEX string dumps used by static reports |
| `logs/notification_dump.txt` | `dumpsys notification` evidence for the 10 channels |
| `logs/22_activity_top_utf8.txt` | `dumpsys activity top` proving the Flutter view hierarchy |
| `logs/emulator_*.log`, `logs/jadx_*.log` | tool logs |
| `screenshots/` | all runtime screenshots + UI XML dumps (PNG+XML pairs) |
| `scratch/` | working scripts and intermediate string-mining output |
| `capture.ps1`, `parse_ui.ps1` | helpers used for screenshots/UI dumps |
| `capture_phone.ps1` | phone-capable variant (phone disconnected during main analysis) |

## Evidence conventions

- ✅ runtime verified, 📄 static, 🔍 decompiled, ⚠️ unverified, ❌ not present.
- Screenshots named `NN_*.png` are chronological; matching `.xml` files are `uiautomator` dumps when Flutter allowed an idle state.
- Some early screenshots (`09`–`20`) capture a pre-fix emulator that was lagging/ANRing; later captures (`21` onward) are the stable, working emulator.

## Environment notes

- Physical phone `96261661` has the licensed Play Store install; emulator had to be signed into Google for PairIP to allow launch.
- Emulator flags that worked: `emulator -avd Pixel_8 -no-snapshot-load -gpu host -no-boot-anim`, plus animation scales set to 0.
- After an emulator restart, the Accessibility service may need an off/on toggle before BrainPal considers it healthy.
- JADX scoped server: see `reports/Decompilation_Findings.md` §1. Do **not** reload with an empty include filter.

## Constraints honoured

No purchases/trials, no auth or license bypass, no personal credentials, no data reset/deletion, and no powerful permission enabled without your explicit approval (only overlay + Accessibility, on the emulator).
