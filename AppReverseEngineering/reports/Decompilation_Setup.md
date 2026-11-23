# APK Decompilation — Status and Setup

## 1. What happened in this session

I attempted real DEX decompilation through REA.

1. Loaded the `reverse-engineer-anything` skill and confirmed REA's Android tools are connected to this session.
2. Called `inspect_android_package` on `C:\AppReverseEngineering\extracted\base.apk`.
3. **Blocked:** REA returned `capability_unavailable` — it requires a caller-supplied `jadx-headless-mcp` **0.7.1** JAR via `REA_JADX_MCP_JAR`, and REA deliberately does not download or install it.
4. Searched the machine: no JADX JAR existed.
5. Downloaded the exact artifact from GitHub and verified it:
   - Path: `C:\AppReverseEngineering\tools\jadx-headless-mcp-0.7.1-all.jar`
   - Size: 42,619,858 bytes (40.6 MB)
   - SHA-256: `6e5eacf500b64292bfb73c49797c1958f6ee44646e43e868039ae7feb573ff75`
   - Matches the publisher's `jadx-headless-mcp.sha256` for v0.7.1.
6. Set **user-level** environment variable:
   - `REA_JADX_MCP_JAR = C:\AppReverseEngineering\tools\jadx-headless-mcp-0.7.1-all.jar`
   - `JAVA_HOME = C:\Users\harma\.jdks\jbr-17.0.14` (already present)
7. The currently-running REA MCP process had already started, so it did **not** pick up the new variable — a **reconnect/restart of the agent is required** for REA's native Android tools to become available.

**Conclusion:** decompilation is now enabled for the next agent, but was not completed in this session. Everything in the current reports remains derived from manifest/aapt2, DEX string mining, resource extraction, and live ADB observation — not from method bodies.

## 2. For the next agent — REA workflow

Once REA reconnects with the env var set:

```
inspect_android_package({ path, detail: "summary" })   -> package/SDK/perms/class count
inspect_android_class({ path, class_name })            -> methods, fields, inner classes
inspect_android_method({ path, class_name, method_name, overload_index }) -> decompiled Java (smali fallback)
trace_android_references({ path, class_name, method_name }) -> incoming call sites
inspect_analysis_view({ source: retained-evidence, view: {kind:"android",facet:"manifest",...} })
```

**Important performance lesson from this session:** the first JADX run loaded all 29,672 classes and a broad `search_classes_by_keyword` triggered decompilation of every class, producing thousands of JadxOverflowException / codegen errors and hanging for 10 minutes. Avoid that.

Use a scoped server instead:

```
java -jar tools\jadx-headless-mcp-0.7.1-all.jar --transport http --port 8090 \
  --apk extracted\base.apk --include-packages ai.blox100 --resources lite \
  --decompile-timeout-ms 25000
```

Then drive it over Streamable HTTP at `http://127.0.0.1:8090/mcp` (initialize first; reuse the `Mcp-Session-Id` header). Prefer `list_classes(prefix='ai.blox100')`, `get_class_summary`, `get_method_body`, and metadata-only keyword searches over `search_in: 'code'`.

## 3. What decompilation would resolve

These are exactly the open assumptions in `Implementation_Spec.md`:

| Assumption | Question decompilation can answer |
|---|---|
| A08 | How are apps classified Distracting / Productive / Others? |
| A09–A11 | Exact Shorts/Reels/website detection logic and view-id patterns |
| A15/A16 | Exact alarm and calendar-integration implementation |
| A17 | League tier thresholds (`ai.blox100.LeagueConfig`) |
| A20/A21 | Guilt-notification scheduling windows and selection logic |
| A26 | Real API request/response models and endpoints |
| A30 | Actual post-purchase Pro feature behavior |
| — | Full Room schemas (the `*Database_Impl` classes were identified) |

## 4. High-value classes to decompile first

From `list_classes(prefix='ai.blox100')` (776 classes found):

- `ai.blox100.LeagueConfig` — league thresholds
- `ai.blox100.AICoachAppCategoryMappedAppIds` — app categorization map
- `ai.blox100.AICoachActionTypeMappedAppIds` — action→app mapping
- `ai.blox100.ZenModeDefaultConfig` — focus defaults
- `ai.blox100.feature_focus_timer.domain.use_case.*` — focus/usage algorithms (method names seen in JADX logs: `k4`, `g0`, `L1`)
- `ai.blox100.services.MyMonitorInAppBlockService` and `MyMonitorService` — blocking engine
- `ai.blox100.broadcastReceivers.FocusGuiltTripNotificationReceiver` — guilt engine
- `ai.blox100.workers.SendFocusGuiltTripNotificationWorker` — scheduling
- `ai.blox100.core.data.data_source.*Database_Impl` — full Room schemas
- `ai.blox100.ProxyLauncherActivity` — Home-screen blocking (PRO feature #5)

## 5. Limitations observed

- The app is R8-obfuscated: many classes are short names (`Gj.f1`, `F2.z`, `Ej.v0`).
- JADX reported `JadxOverflowException` and `CodegenException` on a number of large Compose/suspend methods, with fallback to smali. This is normal for heavily obfuscated Kotlin coroutine code.
- Decompiled output is **not** original source; treat it as evidence, not a codebase to copy.

## 6. Classes actually decompiled in this session

With the scoped server (`--include-packages ai.blox100 --resources lite`), JADX decompiled successfully.

### `ai.blox100.ProxyLauncherActivity` — Home-screen feature
`onCreate()` calls `forwardToRealLauncher()` then `finish()`. `getRealLauncher()` resolves the user's real launcher component through a `GetUserSelectedLauncher` use case and returns its `ComponentName`; if it is null or equals Regain's own package it returns null.
**Conclusion:** this is a pass-through proxy, not a Home blocker. The APK does not implement "Block Phone home screen" despite the PRO matrix listing it. Assumption A31 was corrected accordingly — that feature must be newly designed.

### `ai.blox100.LeagueConfig` — league tiers
Gson fields: `rankId`, `name`, `coinsNeeded`, `startLimit`, `endLimit`, `levelUpAnimationResId`, `levelDownAnimationResId`.
**Conclusion:** leagues are coin-based ranges with promotion/demotion animations, not purely weekly-minutes tiers. Refine `league_tier` logic in `Implementation_Spec.md` §6.7 to use points + start/end limits.

### `ai.blox100.AICoachAppCategoryMappedAppIds` — app categorization
Gson fields: `category: String`, `appIds: List<String>`.
**Conclusion:** categorization is **server-driven** as a list of `{category, appIds}` groups (confirming A08 direction). Your implementation should fetch this mapping from remote config rather than hardcode a static list.

### `ai.blox100.ZenModeDefaultConfig` — schedule/template model
Gson fields: `id`, `nameResId`, `colorHexValue`, `emoji`, `onBoardingEmoji`, `onBoardingTitle`, `parentId`, `childrenIds`, `startTimeInMins`, `durationInMins`, `days`, `badAppIds`, `habitAppIds`, `blockAllAppsExceptEssential: boolean`, `showHabitAppSelector: boolean`, `breaksAllowedCount`, `ftUserTagName`.
**Conclusion:** schedule templates are hierarchical (`parentId`/`childrenIds`), day-based, and carry their own bad-app/habit-app lists, break allowance and "block all except essential" mode. This is richer than the simple `schedule` table in the spec — extend it with these fields.

### JADX log also revealed (not yet decompiled)
- `ai.blox100.feature_focus_timer.domain.use_case.{k4,g0,L1}` — focus/usage coroutine use cases
- `F2.z` / `F2.y` reading preferences `"pro_pass"` and `"returned_as_pro"` — entitlement keys
- `ai.blox100.workers.*`, `ai.blox100.core.data.data_source.*Database_Impl` — full Room schemas available for the next pass.
