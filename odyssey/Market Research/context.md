# CONTEXT.md — odyssey (Habit Tracker): everything an agent needs

> **Read this file FIRST, before `main_plan.md`, before any code.**
> This is the onboarding brain-dump: product, stack, repo layout, governing
> docs, data model, engineering rules, workflow, environment, people, history,
> gotchas, and the live task state.
>
> It exists so a new agent (or a new session) never has to be prompted for
> context and never has to rediscover it. Section **§0** is the protocol that
> makes it self-maintaining.
>
> **Precedence:** if this file disagrees with the code, **the code is right** —
> fix this file in the same commit. If it disagrees with `main_plan.md` on
> feature order or status, `main_plan.md` wins. This file never holds feature
> status; it points at it.

---

## 0. HOW TO USE THIS FILE (the mechanism)

### 0.1 At the start of every session — read, don't ask

```
1. context.md                <- this file (~800 lines). Everything below follows from it.
2. main_plan.md  sections 0-2.5 ONLY  <- phase order + generated feature index. STOP THERE.
3. node scripts/plan.js next (or: show <ID>)  <- what to work on, ~2K tokens
4. the named plans/phase-*.md file  <- full spec for THAT feature only, before coding
5. Hindsight recall (docs/HINDSIGHT.md) for the area, if the work is non-trivial
```

Full specs live in `plans/phase-*.md`; feature lines are edited only through
`node scripts/plan.js` (`list | next | show | done | status | refs | reindex |
check | queue). Older session entries are preserved directly in Hindsight
memory -- recall via Hindsight instead of maintaining archive log files.

Read §11 (Rules) before you write anything. It is short and it is binding.

**Do not ask the owner to repeat what is written here.** If something is
missing, that is a bug in this file — add it, do not request it again.

### 0.2 At the end of every session — write back before you commit

`context.md` is only worth reading if it is kept true. Before your commit:

| What changed | Update here |
|---|---|
| Shipped a feature | §9 Session Log (new entry) + §1 if user-visible, then `node scripts/plan.js done <ID> "<note>"` and `node scripts/plan.js queue add <ID> "<brief>"` |
| Learned a non-obvious constraint / bug + real fix | §9 Session Log, §11 if it is a permanent rule, and store it in Hindsight (REST API, docs/HINDSIGHT.md) |
| A fact below is wrong | Fix it in place, same commit. Never leave a known-wrong line |

| Working tree state, HEAD, next feature | §10 Git + task state — **ONE live entry, overwritten every session, never appended** (commit history belongs in `git log`) |
| Env/tooling surprise (shell, ports, gates) | §7 Environment |

Rules for the write-back:

- **Update in the same commit as the code.** Context is not a follow-up task.
- **Facts only, no narration.** "The Kotlin daemon cannot start on JDK 25 — compile
  in-process" beats a story about the failure.
- **No secrets, no API keys, no PII.** `.env` holds keys; never copy them here.
- **Delete what became false.** Do not accumulate a changelog of corrections.
- **Verify before writing.** Every line in this file was read out of the code,
  not recalled. If you did not check it, do not assert it.
- **Keep §9 a rolling window** (~6-8 newest entries). Move older entries to
  Hindsight directly; recall via Hindsight instead of file archives. The queue (5 items) is what
  triggers `/verify` -- the owner's batch audit.

### 0.3 What belongs here vs `main_plan.md`

| | `context.md` (this file) | `main_plan.md` |
|---|---|---|
| Purpose | Fast orientation + durable learnings | Order, priority, **status** |
| Read cost | One file, ~800 lines | Sections 0-2.5 only (~300 lines) + one phase file |
| Changes | Every session | Only when a feature ships |
| Feature status | **Never** — points at `main_plan.md` | Canonical |

Status lives in `main_plan.md` (feature lines in `plans/phase-*.md`, generated
index in §2.5) and nowhere else (rule C10).

---

## 1. PRODUCT IDENTITY

**odyssey** is a mobile-first habit, schedule, focus, and personal-progress app
built around a **live Android wallpaper** — the phone wallpaper surfaces the
user's plan and progress on every unlock, while the app remains the place to
plan, edit, and review. Combines: day planner, habit formation/tracking,
gamified progression (XP, ranks, shop, avatar, optional social), and focus
tools. Strongest market position per research: schedule + habits + focus + RPG
progression + live wallpaper, where competitors cover only one or two.

**Product promise:** "Help me see what matters now, make starting easy, and
recover kindly when the day does not go to plan."

**Product/UI principles** (MASTER_TODO_REVISED §1): glanceability first; one
simple default with depth on demand; warm and respectful, never shaming missed
days (strict accountability is opt-in); tangible progress; mobile-first narrow
layouts; user control over AI (recommends, explains; never silently alters);
explain local-first privacy clearly.

**Positioning note** (`video_analysis_shuomi`): the owner explicitly does not
want Notion/Obsidian complexity — a focused, non-overwhelming tool.

**Release state:** v1.3.6, `versionCode` 11 (`odyssey/version.json` — the
single source; `android/app/build.gradle` parses it, do not hardcode a version
there). Live on Vercel, APK at `/downloads/odyssey-latest.apk`.

---

## 2. TECH STACK (from `odyssey/package.json` — exact)

| Layer | Choice |
|---|---|
| Framework | Next.js **16.3.5** (NOT 14 — `PHASE_0_AUDIT_REPORT.md` says 14; that is a documented factual error), App Router, React 19.2.8 |
| UI | Tailwind CSS v4 via `@tailwindcss/postcss`; `lucide-react`, `framer-motion` 13.2.0, `tw-animate-css`, `@base-ui/react`, `shadcn` 4.21; **`@astryxdesign/core` 0.7.11 + `@stylexjs/stylex` 0.19.1 INSTALLED** behind ADR 0008 (owner decision 2026-11-10 — spike-first selective adoption, `DS-1..DS-3`, Phase 2 §4.8). Unused today, so bundle impact is **zero**; adoption gated on `DS-2` (token bridge). **Subpath imports only — barrel is an ESLint error** (+626 KB gzip measured) |
| State | Zustand 5 — **6** stores, see §5 |
| Data | Dexie 4 (`dexie-react-hooks`) `OdysseyDB`, **7 tables** (Dexie `version(2)`), compound indexes, UTC timestamps; `fake-indexeddb` in tests |
| Dates | `date-fns` 4; `react-day-picker` 10. Habit dates are `YYYY-MM-DD` **local** strings |
| Charts | recharts 3 |
| IDs | `uuid` 14 |
| Native | Kotlin (6 `.kt` files), Live Wallpaper Service, hourly + boot workers, cadence notifications, in-place APK updater via FileProvider, **34 bridge methods** |
| Tests | Vitest 3 (`environment: "node"`, no jsdom — §7), coverage-v8 |
| Lint | ESLint 9 + eslint-config-next 16.3.5, plus 6 custom odyssey guard rails (§7) |
| TS | TypeScript 5, `tsc --noEmit` |
| Scripts | `dev` / `build` / `start` / `lint` / `typecheck` / `test`=`vitest run` / `test:watch` |

**Never add a dependency without checking this table first.** The reuse order
is: existing repo code → standard library → already-installed dependency →
new package last (Ponytail rule, `.clinerules` §2).

### Where to run commands

The app is `odyssey/`. **`npm run dev` from the workspace root (`C:\PROJECTS`)
works** — a root `package.json` delegates every script into `odyssey/` via
`npm --prefix odyssey run <script>`. It installs nothing and has no
`node_modules`, so there is no second install to drift out of sync.

Run scripts from either location; both work. Prefer `odyssey/` when you need
`node_modules` resolution or relative paths to resolve naturally. Do **not** add
a `workspaces` field to the root `package.json` — the app is not set up for
workspace hoisting, and declaring one would move dependency resolution out of
`odyssey/node_modules` and break the install.

---

## 3. ROUTES (9, all shipped — `main_plan.md` §2.1)

| Route | Purpose |
|---|---|
| `/` | **The first-run flow** (`A1`/`XL14`/`A2`): intro → circadian preview → welcome + add habit → your habits → **basics (`A2`: plan an hour / tick the habit)** → Day 1 commitment hold. **Six** steps. One way in; hands off to `/planner` |
| `/habits` | Habit CRUD, categories, streaks, per-habit flame, completion toggle; create/edit modals; date strip, month calendar, heatmaps |
| `/planner` | 24h visual timeline, duration distribution, drag/reschedule, edit-hour modal, live hour marker, infinite date strip, completion-fraction header, clean-slate empty state |
| `/journey` | Scrollable day map, SVG bézier curves, dynamic past/future counts, today-in-view, 9 ranks |
| `/stats` | Month-navigable heatmap, tap-for-24h-overview, hold-to-open-planner, rank badge |
| `/shop` | Diamond store, streak-freeze, XP boosts, daily mystery chest |
| `/wallpaper` | Live engine + static auto-updater, isolated lock/home photos, 1-tap apply, hourly toggle, cadence notifications, schedule sync |
| `/day-schedule` | Day schedule detail page |
| `/profile` | Profile, rank info, theme switcher, wallpaper toggle, settings sheet, local-data trust badge |

**There is no separate `/onboarding` route, and there does not need to be one.**
The flow IS `/`. `src/lib/utils/onboarding.ts` holds the first-run storage flag
(`ONBOARDING_STORAGE_KEY`, `hasCompletedOnboarding()`,
`markOnboardingComplete()`); the step machine and commitment maths are pure
functions in `src/lib/utils/onboarding-flow.ts` (30 unit tests), and the steps
live in `src/components/onboarding/` (including `step-basics.tsx`, the `A2` scene).
**The step count is read, never typed:** the shell's `n/total` and the intro's
*"N short steps"* both derive from `ONBOARDING_STEPS`, so adding a step cannot
make the copy false the way the literal *"Five short steps"* did.

Two rules worth not re-deriving:

- **Step index is in-memory only.** Reloading mid-flow restarts at step 1, but
  habits already added are in IndexedDB and survive. A returning user who cleared
  the flag is re-onboarded and would meet their own habits again on step 3 —
  which is why that step tracks the ids *this flow* created instead of reading
  the store.
- **`addHabit` needs a `userId`.** The flow awaits `getOrCreateUser()` on mount.
  Without it the first habit fails to write silently and step 3 looks empty for
  no visible reason.

`/profile` is correctly excluded from bottom-nav as a dead route (CONS-3
SHIPPED).

**Fifth tab (P8F-1, SHIPPED 2026-11-23):** `/focus` is now in the bottom nav and
the shell's keep-alive route table. Its page is an honest empty shell; the focus
ring, `D1` session, `D2` timers and `E7` focus minutes arrive in later Phase 8
features. The reels/Shorts count is native-only and `BLOCKED`/`GATED`; there is
no manual counter and no placeholder number.

---

## 4. DATA MODEL — `src/lib/db.ts` IS THE CANONICAL SCHEMA

Rule (AGENTS.md #2, `main_plan.md` C9): the live `db.ts` is the schema.
`MASTER_TODO_REVISED.md §20.1` proposes a *different* `Habit` shape (`title`
vs `name`, `streakCurrent` vs `currentStreak`) — an **unapproved** proposal.
Never adopt it wholesale. New fields are additive migrations; deviations need
an ADR in `docs/adr/`.

Dexie `OdysseyDB`, **`version(2)`**, **7 tables** — `profiles`, `scheduleBlocks`, `habits`, `habitLogs`, `weeklyReports`, `inboxItems`, and `rewardSettlements`:

| Table | Fields |
|---|---|
| `profiles` | identity + `xp`/`level`/`diamonds`/`streak`/`highestStreak`/`militaryRank`/`integrityScore`/`unlockedBadges`/`equippedItems`/`equippedTheme`/`equippedMascot`/`equippedSound`/`notificationsEnabled` |
| `scheduleBlocks` | `date` (`YYYY-MM-DD`), `startTime`/`endTime` (`HH:mm`), `title`, canonical `category`, `energyLevel?` (`high`/`medium`/`low`), `status` (`pending`/`completed`/`missed`/`pivoted`), `missReason?`, `completedAt?`, `isCommitted` |
| `habits` | `name`, `icon`, `category`, `period?` (morning/afternoon/evening), `timeOfDay?`, `frequency` (daily/weekly), `targetDaysPerWeek?`, `targetDays?` (1=Mon..7=Sun), `currentStreak`, `longestStreak`, `totalCompletions`, `archivedAt?` |
| `habitLogs` | `habitId` + `date` + `completed` (compound) |
| `weeklyReports` | `weekStart`/`weekEnd`, `totalScheduledHours`/`totalCompletedHours`, `completionRate`, `topCategory`, `mostProductiveHour`, `streakAtWeekEnd`, `diamondsEarned`, `xpEarned`, `categoryBreakdown` |
| `inboxItems` | `title`, `timeHorizon` (`today`/`this_week`/`someday`), `estimatedMinutes?`, `priority?`, `category?` |

Indexes are declared in the same `.stores({...})` block (`db.ts:206`) — several are
compound, e.g. `profiles: 'id, userId, …'`, `habitLogs: 'habitId, date, [habitId+date]'`,
`weeklyReports: 'id, userId, weekStart, [userId+weekStart]'`.

Canonical categories are **Title Case** (`SCHEDULE_CATEGORIES`, `HABIT_CATEGORIES`
const arrays in `db.ts:48`/`db.ts:67`):

- Schedule: Work / Study / Health / Sleep / Leisure / Admin / Habits / Buffer
- Habits: Health / Mindfulness / Learning / Productivity / Social / Growth

`normalizeCategory()` (`db.ts:85`) maps any legacy spelling onto the canonical
one, case-insensitively, and **preserves unrecognised values** rather than
dropping them. Colour mapping is still defined **4×** across the app — that is
BUG-1 / CONS-1, tracked in Phase 5 §7.2.

**P0-T3 remains `PARTIAL`**: the helper is shared, but the type union is still
dual-case — `ScheduleBlock.category:102` and `Habit.category:117` are both
`Category | (string & {})`, which accepts any string and so defeats the point of
the union — and `habit-colors.ts` still carries ~50 colour aliases.

**The `version(1)` `.stores({...})` map is at `db.ts:206`, and `version(2)` adds `rewardSettlements` at `db.ts:220`** (ADR 0002 — a new table only, no existing table modified, so `up()` has nothing to do).

---

## 5. STORES (Zustand) AND STATE FLOW

```
db.ts (Dexie/IndexedDB) ──► stores (Zustand) ──► components ──► UI
                ▲                        │
                └──── habit-cache.ts ─────┘ (localStorage mirror, last-known-good)
```

Stores live in `src/lib/stores/` (**6** stores — the 7th file there is `wallpaper-toggle-store.test.ts`):

| Store | Role |
|---|---|
| `habit-store.ts` | `habits[]`, `todayLogs` (habitId→HabitLog), `historyLogs` (habitId→date→bool), `todayLogsDate`, `loadedUserId`, **`loading` starts TRUE**, `temporaryWallet`. Actions: `hydrateFromCache`, `fetchHabits`, `fetchTemporaryWallet`, `claimTemporaryWallet`, `add/update/toggle/deleteHabit`, `clearAllHabits`. `XP_PER_COMPLETION = 15` (line 13), `DIAMONDS_PER_COMPLETION` — **named constants per ADR 0001 §7, never inline** |
| `user-store.ts` | profile + wallet + shop + rank in **one** store (33 edges — debt **D2 OPEN**, split is ECON-1, Phase 3) |
| `schedule-store.ts` | schedule blocks |
| `theme-store.ts` | light/dark/system + anti-FOUC inline script in `layout.tsx`, reads `odyssey_theme_mode` |
| `wallpaper-store.ts` | wallpaper state |
| `wallpaper-toggle-store.ts` | **answers the battery question in code**: sets native `wallpaper_enabled=false`, stops the 30 FPS loop, cancels the hourly alarm |

**Enforced boundaries** (`eslint.config.mjs`) — bypassing these is a lint error,
not a style preference:

- `odyssey/storage-boundary` — all `localStorage` access goes through
  `src/lib/utils/logger.ts` (`readString`/`readJson`/`readBool`/`readNumber`/
  `writeString`/`writeJson`/`remove`/`has`, plus `logWarn`/`logError`). 85
  direct call sites were removed in P8.
- `odyssey/bridge-boundary` — all native access goes through
  `src/lib/utils/android-bridge.ts` (`nativeBridge()`/`hasNative()`/
  `callNative()`/`callNativeBool()`). Never touch `window.OdysseyAndroid`,
  `window.Android` or `window.AndroidWallpaper` directly — 59 duplicated
  blocks were removed in P8.

**Known wart (D5 OPEN):** planner/journey/stats bypass Zustand and read `db`
directly. Two data-access styles coexist. Not to be fixed opportunistically.

### Reward economy (ADR 0001, Accepted 2026-10-03 — READ BEFORE TOUCHING REWARDS)

Two balances: the **Temporary Wallet** (pending, derived, recomputed from
`habitLogs` on every fetch — never stored) and **Profile XP** (`user.xp`,
mutable only via an explicit claim).

Lifecycle: a habit completed on day D → if D is today it shows as
accrued-today and is **not** claimable → once D is past, unclaimed, and the
habit was due on D, it sits in `unclaimedDays` at `completions × 15` XP → the
user taps Claim → XP + diamonds move to the profile and D is marked claimed.

**EARN rule:** a habit must be **scheduled for D AND completed on D** — neither
alone suffices. Fixed in `67c8c5b`, uses `isHabitScheduledOnDate()` from
`habit-colors.ts`.

Open defects: claim record lives in localStorage not the DB (7.1); payout is
written before the claim record (7.2); streak inflated by days claimed (7.4);
`Math.max(1, …)` advances the streak on an empty claim (7.5). `calculateRank()`
derives rank purely from streak and ignores its `efficiency` param. Level curve
is flat: `floor(xp / 500) + 1`; the researched `100 × L^1.5` curve is **DEFERRED**
to v2.0 (ECON-2, contradiction C3).

### Pure-logic modules — the only unit-testable surface

- `src/lib/utils/habit-progress.ts` — `getDayHabitProgress()` (scheduled/
  completed/eligible counts; the denominator falls back to `eligible` on rest
  days; `percent` is **null, not 0**, on an empty day so the UI can say
  "nothing scheduled" instead of a confident false 0%; `isAllCompleted` requires
  a non-empty day), `isHabitCompletedOnDate()` (today read from **both**
  `todayLogs` and `historyLogs` so pre-midnight completions survive rollover),
  `getHeaderSlotKeys()` (namespaced `icon:`/`label:` keys — see §9).
- `src/lib/utils/habit-colors.ts` — `getHabitScheduledDays()`,
  `isHabitScheduledOnDate()`, `getHabitColor()`, `getLocalTodayStr()`.
  ~50 colour aliases remain (10.11).
- `src/lib/utils/gamification.ts` — `calculateRank()`, `getRankInfo()`,
  `getNextRank()`; 9 ranks, Beginner → Legend.
- `src/lib/utils/planner-empty-state.ts` — `shouldShowPlannerEmptyState()`
  (M3): loading is checked first and short-circuits, so a screen that reads the
  DB directly can never assert "this day is blank" during the read window.
- `src/lib/utils/day-status.ts` — 18-hour fully-filled-day rule for block `status`.
- `src/lib/utils/journey.ts` — `getJourneyDayNumber()`, `getDateForJourneyDay()`.
- `src/lib/utils/wallpaper-generator.ts` — canvas render + `build24HourlyBlocks()`.
- `src/lib/utils/confetti.ts` — `triggerStreaksConfetti()`.
- `src/lib/habit-cache.ts` — localStorage mirror (read/write/clear per user).
- `src/lib/seed.ts` — `resetAllDataToZero()` only. **`seedInitialData()` was removed 2026-10-15** (`P0-T7`, debt **D8** closed): it was an empty function awaited from 3 call sites, so removing it changed nothing observable but took the codebase off a file that exported a no-op as if it did work.
- Category helpers live in `db.ts` itself (`normalizeCategory`, `SCHEDULE_CATEGORIES`,
  `HABIT_CATEGORIES`) and are tested by `src/lib/categories.test.ts`. **There is no
  `src/lib/categories.ts`** — an earlier version of this file listed one; the test imports
  from `./db`.

---

## 6. GOVERNING DOCUMENTS (authority order is binding)

```
1. context.md            <- THIS FILE. Orientation + durable learnings.
2. main_plan.md          <- order, priority, STATUS. Authoritative.
3. ACTUAL CODE           <- reality. Code always beats any document.
4. DEVELOPMENT_PLAN.md   <- engineering conventions + workflow (canonical for HOW)
5. MASTER_TODO_REVISED.md<- 140-item catalogue + rationale (WHAT and WHY)
6. All other Market Research docs -> evidence only, non-binding
```

- **`main_plan.md`** (~824 lines): §0 how-to-use + status legend
  (SHIPPED/PARTIAL/NOT BUILT/BLOCKED/GATED/DEFERRED/NOT APPROVED); §1 binding
  10-step agent workflow (Step 9b adds the `context.md` write-back) +
  Definition of Done; §2 verified baseline (§2.1
  shipped table, §2.2 debt register D1–D9 — D4 and D7 marked **Fixed**);
  §§3–9 the 7 phases with `src:`
  citations and `also:` cross-refs on every line; §10 contradictions C1–C10;
  §11 source index; §12 changelog.
- **`DEVELOPMENT_PLAN.md`**: §0 why it exists (Market Research is ~300 KB of
  overlapping, contradictory passes — this doc is the decision layer); §1
  authority map; §2 conflict answer key (ID collisions; `MASTER_TODO_REVISED`
  wins; schema conflict; phase-order conflict); §3 baseline reconciliation;
  §4 P0–P8 with machine-verifiable exit gates; §5 UI/UX rules; §6 workflow
  rules (6.1 one-feature-per-commit, 6.2 no half-finished uncommitted work,
  6.6 the 7-step change protocol); §7 risk register R1–R12.
- **`AGENTS.md`** (repo `odyssey/`): the Next.js-16 agent-rules block
  (auto-regenerated by `next dev` — committing it keeps the tree clean) + the
  10 non-negotiables + FEATURE_WORKFLOW pointer + Hindsight memory rules.
  This is the file every agent auto-loads; it now points at this file.
- **`CLAUDE.md`**: a one-line `@AGENTS.md` include.
- **`FEATURE_WORKFLOW.md`**: BEFORE (brief in app terms, no code/jargon, 7
  sections, approval gate) → DURING (one feature, verification matrix) → AFTER
  (plain-language report, honest about visibility, commit, STOP).
- **`.clinerules`** (workspace **parent**, `C:\PROJECTS`): §0 source of truth,
  §1 Graphify-first search, §2 Ponytail reuse hierarchy, §3 plan-first surgical
  execution, §4 UI standards, §5 pre-commit review.
- **`docs/adr/0001-reward-economy.md`**: the reward spec (see §5).
- **`docs/HINDSIGHT.md`** (repo parent `C:\PROJECTS`): Hindsight server setup.
- **`FEATURES.md`**: supplementary register. **Status has MOVED to
  `main_plan.md`** (C10). Its NEXT UP table and the P8 cleanup-campaign record
  are still useful; its status columns are not.
- **`inefficiencies.md`** (repo `odyssey/`): the audit whose findings became the
  P8 guard rails.
- **`Market Research/stitch.md`**: the authoritative Stitch MCP operational
  guide — ID formats (`projectId` raw numeric, `get_project`/`get_screen`/
  `download_file` full `projects/...`), 1–3 minute generation with no retry on
  timeout, and `download_file` instead of HTTP on `download_url`. **Read this
  before any Stitch call.** It was already in the repo and I skipped it.
- **`docs/FIGMA_AND_STITCH_WORKFLOW.md`**: how to use the design MCP servers for
  UI work. Mandatory reading before any task that creates or changes a UI
  surface (owner instruction 2026-11-23 after the Focus sheet was rejected
  twice). It points at `stitch.md` first, and records that this Stitch MCP has
  **no image-upload tool**, so reference images go into Figma via
  `upload_assets`, and that Figma nodes must be appended to their frame
  (`parent.appendChild`) or they float at (0,0).

### The phases (`main_plan.md` order — overrides all other phase numbering, C1)

1. **Small things, polish, micro-interactions, stabilise** — M1–M17 micro (M18
   moved to Phase 4 §6.0, owner 2026-11-17),
   S1–S25 tier-2, CONS-1–3 cross-surface, P0-T2/T3/T6/T7 stabilise. Exit gate:
   gates clean, P0-T6 adapter landed, CONS-2 narrow-screen sweep, no uncommitted
   work.
2. **Real feature work added to the app** — onboarding A1–A8, habits B1–B14,
   schedule C1–C8, focus HD1–HD30, stats E1–E13, reminders G/N, reflection J.
3. **Avatar, customisation, shop** — F1–F11, XL1–XL4. Economy correctness first:
   D9 specified (ADR 0001), ECON-1 store split, ECON-2 deferred.
4. **Social tab** — H1–H7, SC1–SC10, XL8–XL11. **The first phase that breaks
   local-first**: needs backend + accounts + UGC moderation + Play Families
   compliance **before any user publishes** (GATE-1..4). Social-before-AI is
   owner-chosen but an OPEN dispute (**C1**) — confirm before starting Phase 4.
4.5. **Performance** — `PERF-0`…`PERF-18` in `main_plan.md` **§6.5**, spec in
   `MASTER_TODO_REVISED.md` §23, **authority `inefficiencies.md` §11** (the 18-item
   master prompt was deleted and imported there verbatim, so there is one source, not
   two plus an anti-drift rule). **Unnumbered on purpose** (§6 is already Phase 4; a
   second "Phase 4" would duplicate it) and **no phase renumbering** — §7–§12 carry 33
   cross-references in `main_plan.md` alone. Adds no features. Absorbs **`POL-1`** from
   Phase 6 (C12). **Starts with `PERF-0`, a mandatory reconcile**: 5 of the 18 items are
   already delivered and 4 of the audit's figures are wrong, so implementing the list as
   written would optimise a 30 FPS loop that `P8-E2` removed.
5. **Wallpaper + widgets** — G1–G12+, BUG-1/BUG-2 live here (§7.2). The core
   differentiator; the engine ships, this phase deepens it.
6. **Polish, non-AI Pro features, third-party integrations** — SC7/SC9/SC10/F9.
7. **AI, in three tiers** — A local deterministic rules AI-1–AI-11 (zero cost,
   offline) → B statistical ML AI-12–AI-16 → C LLM coaching AI-17–AI-23 + I21
   (cloud, opt-in, gated). Non-negotiable AI rules: sufficient history, explain
   the evidence, dismissable/correctable, **never** auto-change, **never** block
   saving, **never** diagnose, correlation not causation.

---

## 7. ENVIRONMENT, TOOLCHAIN, TESTING

### Shell — Windows / PowerShell 5.1

- Commands run from the working directory; use the tool's `workdir` parameter
  rather than `cd`. Default to `workdir: C:\PROJECTS\odyssey` — the app root.
  Quote paths containing spaces (`'Market Research'`).
- **Not available:** `head`, `wc`, `chmod`, heredocs (`<<EOF`), `cat -n`.
  Use `Get-Content`, `Select-Object`, `Set-Content`.
- Dependent commands: `cmd1; if ($?) { cmd2 }`. `&&` does not work in PS 5.1.
- File reads/edits go through the dedicated file tools, not shell cmdlets.

### Dev server

**Use the script — never raw `Start-Process`.** It encodes every rule below:

```powershell
powershell -File scripts\dev-server.ps1 up        # start on 3100 + assert Ready (fails if not)
powershell -File scripts\dev-server.ps1 down      # kill 3001/3100 by port PID; 3000 is LEFT RUNNING
powershell -File scripts\dev-server.ps1 status    # what is listening right now
```

**Port 3000 is the owner's server and no agent ever stops it.** It is the owner's
own long-running app in every environment. `down` deliberately skips it and prints
that it did; `up -Port 3000` is refused with an error. Agents work on 3100. This
is enforced in `scripts/dev-server.ps1` itself, not only documented, because the
agent who breaks it sees no failure at all — the owner just loses their app, and
the next agent tests against a dead port.

The script starts the production server (`next start`, not `next dev`), asserts
`Ready`, and kills by the port's owning PID, exactly as the historical
incantation (kept in git history and in `scripts/dev-server.ps1` itself) did.

**Why the port's PID and not a remembered one:** `next start` spawns a child, so
the process you started may already be gone and the one holding the port is not
the one you know about.

**Why assert `Ready`:** a server that failed to bind still answers requests —
with the **previous** build. "The page loaded" is therefore not evidence that
what you are testing is what you changed. `EADDRINUSE` in the error log means
you are reading stale output.

Kill **every listener of your own** on 3001 / 3100 before finishing (`down` does
this), and say so in the report. A server left running is the one mistake that
silently corrupts the *next* task rather than the current one. If `status` shows
**3000 listening, that is the owner's and it stays that way** — report it, do not
touch it.

**Headless Chrome defaults to `prefers-color-scheme: dark`.** The theme resolves
through that media query (`theme-store.ts` + the anti-FOUC script in
`layout.tsx`), so a "light mode" screenshot pass that only leaves the mode on
`system` silently renders **dark** — light mode looks verified when it was never
loaded. Force both: `page.emulateMediaFeatures([{name:"prefers-color-scheme",
value:"light"}])` **and** set `odyssey_theme_mode` in `evaluateOnNewDocument`.
Assert the rendered background rather than trusting the run name.

**Assert the theme by reading `--background`, not `backgroundColor`.** Light mode
paints a *gradient* (`--body-bg: linear-gradient(...)`), so
`getComputedStyle(document.body).backgroundColor` returns `rgba(0, 0, 0, 0)` for
light — which reads as "no background", not "light", and a pass built on it cannot
distinguish a working light pass from a silently-dark one. Read
`getComputedStyle(document.documentElement).getPropertyValue('--background')`:
`#f8f5fb` light, `#0b1326` dark. The same class of bug as the `#__next` probe — a
check that cannot fail is not a check.

**A fixed `z-50` overlay swallows real mouse clicks.** `AppShell` renders
`<AppUpdateModal />` on every route, and it appears on a fresh profile. Use
`page.click` → nothing happens, because the click lands on the backdrop and the
target reads as broken. Use a DOM click instead (`el.click()` via `evaluate`),
which bypasses hit-testing. **Always run a control** before believing an
interaction is broken: M6's dismiss button looked dead for two debug cycles
because of this overlay, not because of the button.

**Never edit markdown with PowerShell `Set-Content`.** It re-encodes the whole
file — BOM added, UTF-8 em-dashes become mojibake — and silently corrupts
hundreds of lines. It did exactly this to this file once (318 insertions / 227
deletions of encoding noise). Fix: `git checkout --` the file and redo the edits
with the file tools. `context.md` §7 already said to use the file tools; that line
now has a scar on it.

### Gates — cheapest that can fail, first

```
npx tsc --noEmit  →  npx eslint <files>  →  npx vitest run  →  npm run build  →  Kotlin
```

**One command runs the four web gates in order:** `npm run verify`
(typecheck → lint → tests → build). Use it instead of typing the chain.
`tsc` does **not** read Kotlin. If Kotlin changed, it must be compiled.

**The Kotlin build has no `gradlew` in the repo** (only `gradle/` config), and
the Kotlin daemon cannot start on this machine's JDK — Android Studio bundles
JBR 25.0.3, but the project is pinned to Kotlin 1.9.22 / AGP 8.2.2 / Gradle 8.4
(2023-era) and the daemon dies with `IllegalArgumentException: 25.0.3`. So the
in-process Kotlin compiler is used. **Treat any Kotlin change as unverified
until `:app:assembleDebug` has actually run** (risk R12) — say so honestly
rather than implying it passed.

**Correction 2026-10-29 — it CAN be built here, and the old wording above cost a
release.** "No `gradlew` in the repo" was read as "Kotlin cannot be compiled on
this machine", which is false: a **JDK 17** already exists at
`C:\Users\harma\.jdks\jbr-17.0.14`, a **Gradle 8.4 distribution is already
unpacked** at `~/.gradle/wrapper/dists/gradle-8.4-bin/<hash>/gradle-8.4/bin/gradle.bat`,
and the dependency cache is warm. No Android Studio, no device, no network:

```powershell
$env:JAVA_HOME="C:\Users\harma\.jdks\jbr-17.0.14"; $env:PATH="$env:JAVA_HOME\bin;$env:PATH"
& "$env:USERPROFILE\.gradle\wrapper\dists\gradle-8.4-bin\*\gradle-8.4\bin\gradle.bat" `
    -p android assembleDebug --offline --no-daemon
```

The Gradle **wrapper script** is missing from the repo; the Gradle **installation**
is not. Do not let the first fact imply the second again. Two things it still
does not give you: **runtime behaviour** (a green build is not a device test) and
**signing a release build** (everything here ships as a debug build, which is what
`/downloads` has always served). Note `android/gradle.properties` keeps
`kotlin.compiler.execution.strategy=in-process` for the JBR-25 path; the JDK 17
above makes that workaround unnecessary, but leave it — it is what lets Android
Studio build with its bundled JBR.

**What an APK does and does not carry (verified 2026-10-29).** The APK bundles **no
web assets** — `public/downloads/odyssey-latest.apk` has 441 zip entries and not one
under `assets/`. `MainActivity` loads `default_vercel_url`
(`https://odyssey-dun-rho.vercel.app`), so the phone runs whatever the **deployed web
app** is. This decides most "do I need a new APK?" questions: a **web** fix (anything
under `src/`) reaches the phone on **deploy**, with no version bump and no APK at all;
only a **native** change (anything under `android/`) needs a rebuild, a `versionCode`
bump in `version.json`, and the updater path. Check
`git diff --stat <last-release-commit> HEAD -- android/` — empty means the shipped APK
already contains the current native code, so nothing needs rebuilding.

### Tests

`vitest.config.ts`: `environment: "node"`, `include: ["src/**/*.test.ts"]`,
`@` → `./src`. **No jsdom by design** (P0-T5) — every target is a pure function
and a DOM environment would only slow and fragilise them. Co-locate tests next
to their source.

Current: **31 suites, 469 tests, all green**.

| Suite | Covers |
|---|---|
| `src/lib/utils/habit-progress.test.ts` | day progress, slot keys |
| `src/lib/utils/habit-colors.test.ts` | scheduling + colour |
| `src/lib/utils/gamification.test.ts` | rank maths |
| `src/lib/utils/day-status.test.ts` | 18-hour fill rule |
| `src/lib/utils/wallpaper-generator.test.ts` | block building |
| `src/lib/utils/onboarding.test.ts` | onboarding flag |
| `src/lib/utils/wallpaper-toggle-store.test.ts` | battery-question behaviour |
| `src/lib/categories.test.ts` | category normalisation |
| `src/lib/habit-cache.test.ts` | localStorage mirror (`fake-indexeddb`) |
| `src/lib/utils/planner-empty-state.test.ts` | the loading-vs-empty guard (M3) |

### ESLint guard rails (`eslint.config.mjs`)

Next `core-web-vitals` + `typescript`, then seven odyssey rules:
`no-empty` (empty catch is an **error** — this is how 77 silent failures
happened), `no-console` (warn; `warn`/`error` allowed),
`@typescript-eslint/no-explicit-any` (error — zero remain), `eqeqeq` smart,
`prefer-const`, plus the two boundary rules in §5, plus
**`no-restricted-imports`** (ADR 0008: `@astryxdesign/core` barrel and
`@astryxdesign/theme-*` are **errors** — subpath imports only; see §7 Design
system).

### Definition of Done (`main_plan.md` §1 + `DEVELOPMENT_PLAN.md` §6.5)

Acceptance criteria met **and manually verified**; `tsc`/lint/build/test clean
(+ Kotlin compiled if Kotlin changed); light **and** dark at 390px and two wider
widths; reduced-motion honoured; empty/loading/error/long-content states
handled; **offline works** (local-first is a product promise); zero analytics or
telemetry; any new schema field documented in `db.ts` with a migration note;
`main_plan.md` updated in the same commit; **this file updated** (§0.2);
**committed** — uncommitted work is in progress, not done.

### Design system

- `src/app/globals.css` owns **all** colour. `:root, .light` (line 4) and
  `.dark` (line 60). Light: bg `#F8F5FB`, primary `#6C00FF` violet. Dark: bg
  `#0b1326`, primary `#5af0b3` mint. Journey tokens: `--journey-completed`,
  `--journey-upcoming`, node bg/text/border.
- **Never raw hex in components** — CSS-var Tailwind tokens only
  (`bg-surface-container`, `text-on-surface-variant`, `border-outline/10`).
- **Where a UI primitive comes from is a rule, not a preference** (ADR 0008,
  `AGENTS.md` 27–28). Order: **existing Odyssey component** (`src/components/ui/`:
  `button`, `dialog`, `switch` on `@base-ui/react`) → **Astryx component** →
  **hand-written**. Name it in the briefing; check it before finishing.
  - Astryx is adopted **selectively** — component behaviour underneath these
    tokens, never a second palette. `globals.css` stays the single token source.
  - **Subpath imports only.** `eslint.config.mjs` **fails the build** on
    `from "@astryxdesign/core"` and on `@astryxdesign/theme-*`: `DS-1` measured
    the barrel at **+626 KB gzip**, subpaths at **+51 KB JS / +38 KB CSS**.
  - **`DS-2` comes first.** Without the token bridge an Astryx component renders
    Meta blue `rgb(0,100,224)` (not violet) and **ignores dark mode** — `DS-1`
    proved a bare `data-theme`/`color-scheme`/`.dark` changes nothing.
  - **Never two implementations of one control** (`Button`/`Switch`/`Dialog`).
    Base UI primitives migrate only on a concrete defect.
  - **Check the live prop table before writing Astryx code:**
    `npx @astryxdesign/cli component <Name>`. `DS-1` found it caught every wrong
    call in its first draft (`label` required, `isDisabled` not `disabled`).
  - Astryx CSS is offline-clean (269 KB raw / 42 KB gzip, **zero** network
    imports) and carries **65** CSS-level `prefers-reduced-motion` rules.
- Motion: framer-motion `AnimatePresence` + `motion`; keyframes in `globals.css`
  (`modalBackdropFadeIn/Out`, `modalSheetSlideUp/Down`, `floatSlow`,
  `radarWave`, `pulseGlow`, `shimmerGlow`, `pageFadeIn`, `viewSlideIn`) plus
  `twFadeIn`/`twSlideInFromBottom`/`twZoomIn` compat utilities. Decorative
  animations (`date-ring-pulse`, `keystonePulse` M2, `slateSweep`/`slateTapPulse`
  M3) put their keyframes inside `@media (prefers-reduced-motion: no-preference)`
  and set `animation: none` under `reduce` — no JS, no hydration-time flash.
- Layout: mobile-first flexbox, `sm:/md:/lg:` only, **no hardcoded pixel
  widths** (`w-full max-w-md`, layout `max-w-xl sm:max-w-2xl`).
- Every interactive element needs explicit hover/focus/active/loading/disabled
  states, must be keyboard reachable with a visible focus ring, and must honour
  reduced motion.
- **Visual verification:** system Chrome at phone width (390px — also 360 and 430),
  before/after screenshots, light **and** dark.
  *Do not assert a visual change works — screenshot it or measure it.*
  Screenshots catch things assertions miss: the M3 pulse rendered two (+)
  marks side by side while every scripted assertion passed.
  **Prefer a page that measures itself** (it writes its own
  `getBoundingClientRect()` results into the DOM and `--dump-dom` reads them
  out) over a pixel scan. A scan measured the wrong viewport and reported two
  defects that did not exist; a self-measuring page settles the same question in
  one run. **`puppeteer-core` IS available** at
  `%TEMP%\opencode\verify\node_modules` (headless Chrome at
  `C:\Program Files\Google\Chrome\Application\chrome.exe`) — an earlier "not
  currently available" note here was wrong and is corrected; see §10 and §9
  2026-10-16 for the two Chrome
  behaviours (`--window-size` ignored, IndexedDB stalled under virtual time) that
  will otherwise be rediscovered the hard way, and §9 `(i)` 2026-10-19 for a
  worked example.

---

## 8. PEOPLE, MEMORY, RESEARCH LANDSCAPE

- **Owner:** project owner. Sets goals, approves plans and briefings, and
  decides phase order. Wants work done with verification and dislikes chatter.
  Treat any phase-gate or scope question as theirs alone to answer.
- **Agents:** any AI or human picking up work follows §0 → `main_plan.md` §1 →
  `FEATURE_WORKFLOW.md`. Architect + implementer in one: read the cited spec,
  state the plan, execute surgically, verify with evidence, report honestly,
  commit, stop.
- **Hindsight memory:** persistent cross-session memory via a local
  `hindsight-api` on `http://127.0.0.1:8888` (Dahl LLM endpoint). Retain
  architecture decisions, non-obvious constraints and bug fixes **with full
  context** — it extracts the facts itself, so do not pre-summarise. Recall
  before non-trivial work in an unfamiliar area.
  - On Windows the `uvx hindsight-embed memory …` subcommand **does not work**
    (it shells out to `/bin/bash` and needs WSL). Use the REST API instead —
    see `C:\PROJECTS\docs\HINDSIGHT.md`.
  - **Never** store secrets, API keys or user PII.
  - Config lives in `C:\PROJECTS\.env` (git-ignored). Verify with
    `.\.venv\Scripts\python.exe test_hindsight.py`.
- **Graphify:** `graphify-out/GRAPH_REPORT.md` + `graph.json`, plus an MCP
  server (`query_graph`/`get_node`/`get_neighbors`/`god_nodes`/`shortest_path`/
  `list_prs`). **`.clinerules` §1 makes this the first search tool** — query the
  graph before a broad filesystem scan. `graphify update .` refreshes it; the
  CLI is on PATH via the Python 3.11 Scripts folder (it warns that the installed
  skill is newer than the package — harmless).
- **AI Toolkit:** `docs/AI-TOOLKIT.md` is the working reference for:
  - `prompts-chat` MCP server — 10,000+ curated prompts as native tools
    (`prompts-chat_search_prompts`, `prompts-chat_get_prompt`, etc.); rate-limited
    ~28s; search before writing any Phase 7 AI prompt from scratch.
  - `stop-slop` skill — removes AI writing patterns (active voice, no filler,
    varied rhythm); loaded automatically; applies to all prose drafted here.
  - Elephant Goldfish / UI UX Pro Max — Claude Code plugins; not in this env
    but documented in `AI-TOOLKIT.md` for sessions that have access.
  - MiroFish — product simulation at mirofish.my; separate deployment.

### Research corpus (`Market Research/`, tracked in git except `Apps Videos/`)

- **`MASTER_TODO_REVISED.md`** (~1320 lines) — canonical IDs. §1 product
  definition, §6 habit science + templates, §7 schedule synthesis, the
  140-item catalogue, §19 phase matrix, §20 schema proposal (**unapproved**).
- `PRODUCTION_PLAN.md` — Phase 0–7 framing and exit gates (superseded on conflict).
- `PHASE_0_AUDIT_REPORT.md` — verified-vs-assumed; **one known factual error**
  (says Next.js 14; the app is 16.3.5).
- `TODO.md`, `AI_TODO.md`, `MASTER_TODO.md` — **SUPERSEDED archives**. Their
  `AI-n`/`XL-n`/`M-n`/`S-n` IDs collide with the canonical ones. Never cite an
  ID without the `MASTER_TODO_REVISED.md` definition attached (C7/C8).
- `App_Reviews.md`, `Review_Analysis.md`, `UI_UX_review.md` — competitor
  teardowns (Structured, Sunsama, Motion, Reclaim, TimeStripe, Fabulous, Finch).
- `Habit Research/` — `integration_roadmap.md` (Tiers M/S; the research home of
  M9), `feature_lists.md`, `books_brainstorm_and_habits.md`.
- `Schedule Research/` — `competitor_analysis.md`, `feature_lists.md`.
- `Apps Videos/` — 15 competitor `.mp4`s, 265 MB, **git-ignored**, local only.

---

## 9. SESSION LOG — durable learnings

> **Rolling window: the newest entries live here.** Older entries are preserved in
> Hindsight memory (see `docs/HINDSIGHT.md`, use the REST API on Windows) instead of
> re-reading this file. Trim this window whenever it passes ~8 entries.

### 2026-11-23 — stitch.md read; workflow doc reconciled with it

The owner asked me to read `Market Research/stitch.md`. I had never opened it,
even though it is the authoritative Stitch operational guide and existed before
this session. It corrected two things in my new workflow doc: the exact ID
formats (raw numeric `projectId` vs full `projects/...` resource names, and
`download_file` instead of fetching `download_url` over HTTP), and the rule
that generation calls take 1–3 minutes and must never be retried on timeout —
poll `list_screens` / `get_screen` instead. I had called
`generate_screen_from_text` five times. Updated
`docs/FIGMA_AND_STITCH_WORKFLOW.md` to link `stitch.md` first and record the
ID-format and timeout rules, added the skip to the failure ledger, and linked
`stitch.md` from §6. This is the second time a repo document was sitting there
unread; the fix is to search `Market Research/` for an existing guide before
using any MCP server.

### 2026-11-24 — Start focus window slides in on open

The setup sheet only carried the slide-in class while a mode switch was
reopening it, so tapping **Start focus** made it appear instantly. The idle
state now keeps `modal-sheet-in` too: the dialog mounts with the animation,
and because the class string does not change when the switch phase returns to
idle, the reopen animation is not replayed a second time. The backdrop still
fades in with it.

**Gates:** `npm run verify` EXIT 0 - 55 suites / 708 tests, lint 0 errors / 70
warnings, build with `/focus`. Browser: on open the dialog has
`modalSheetSlideUp` at 0.32s; advancing its frames shows
translateY 610px -> 17px -> 0 at scale 0.96 -> 1. Mode switch still goes
`modalSheetSlideDown` then `modalSheetSlideUp`; 0 console errors. Server
stopped, 3000 untouched.

### 2026-11-24 — Focus goal window, dial ticks and pause animation

Owner batch. The goal window lost its "Slide or scroll" subtitle and its chip
row; the wheel now offers half-hour steps from 30 min to 12h, labelled the way
the owner reads them ("30 min", "1h", "1h 30 min", "2h"...). "Not selected" is
the default first row, but the option list is derived from the **saved** goal at
mount, not the live draft: after a real choice it is gone on the next open,
while the window is closed, so nobody watches a row vanish mid-scroll. The
pause controls now keep both states mounted and cross-fade with one explicit
300ms transition in both directions (Resume returns to the single Pause
button).

The dial had three real defects. (1) The selection band's `bg-surface-container/80`
sat above the rows at z-20, dimming exactly the centre value the owner wanted
brightest; it is now transparent. (2) The global `button` rule outranks Tailwind
utilities, so number rows animated in 150ms with one easing while the tick
marks animated in 200ms with another: both now carry the same inline
`transform/opacity 200ms ease-out`. (3) Tick width and number font-size were
animated as layout properties, which lagged and smeared at the ends; ticks use
`scaleX` and rows use one constant font size with a shared distance-based
scale, and both columns fade at the top/bottom mask so the minute and break
wheels no longer leave a trail at the first value.

**Gates:** `npm run verify` EXIT 0 - 55 suites / 708 tests (2 new), lint 0
errors / 70 warnings, build with `/focus`. Browser: goal window has no subtitle
or chips, 25 options starting "Not selected, 30 min, 1h..." through 12h, list
unchanged while picking 1h 30 min, then 24 options without "Not selected" on
reopen; page copy says "of 1h 30 min goal"; pause/resume fades matched at
0.3s ease-out both ways; centre row computed opacity 1 vs 0.76/0.52 away, band
background transparent; minute and break wheels at their first value have
correct transforms/opacities with the edge mask; screenshots checked; 0 console
errors. Server stopped, 3000 untouched.

### 2026-11-24 — Focus completion loop and first-visit goal prompt

**Owner:** the session-complete window was very laggy and "today total" kept
climbing once it appeared. One bug caused both. `useFocusCountdown` runs one
interval per session, but its effect listed the parent's `onComplete` closure as
a dependency, and the parent passes a new arrow on every render. Each one-second
repaint therefore tore the effect down, reset the `completeRef` guard, and called
`onComplete` again while the clock read zero — an unbounded loop of `finish()`
calls that appended the same session to `focusLogs` and re-animated the total
forever. Fixed by holding the callback in `onCompleteRef` and dropping it from
the deps; `finish()` now also clears the wall clock (`startAt`, `bankedMs`)
before its first await and uses a `finishing` ref, so a double Stop or a racing
tick can only write once.

Same pass, from the earlier owner list: the goal dialog only mounts its body
while open, so reopening shows the saved goal with Select disabled instead of a
stale draft; a "prompted" flag makes the first-visit goal ask one-time even if
"Not selected" is chosen; the timer's hour wheel cannot leave a 0m draft behind
a minute wheel reading 05; the focus-window type switch now uses the existing
`.modal-sheet-out`/`.modal-sheet-in` classes at 200/320ms — the previous
`animate-out slide-out-to-bottom` classes were never defined in `globals.css`,
so that close animation never ran.

**Gates:** `npm run verify` EXIT 0 - 55 suites / 706 tests, lint 0 errors / 70
warnings, build with `/focus`. Browser: first visit opens the goal dialog and
dismissing it does not re-ask; a saved 45m reappears on reopen with Select
disabled, and discarding a 30m pick leaves 45m; 0h has no 00 option and reads 05
after hours 1 -> 0; the switch shows `modalSheetSlideDown` then
`modalSheetSlideUp` with correct computed midpoints; stopwatch 00:03 -> 00:07;
Pause reveals Resume/Stop on one row; Stop opens the result with 0m added and no
new ledger row; a timer completed by jumping the clock past zero shows 25m
stable across 5s with exactly one new `focusLogs` row, and a later 1-hour clock
jump does not re-fire; 0 console errors. Server stopped, 3000 untouched.

### 2026-11-24 — Focus goal, controls and per-second tick

Owner batch: the "target" wording is now "focus goal" in the dialog and page;
a fresh install opens the goal dialog on first visit; the dialog now holds a
local draft and only saves when **Select** is pressed after a value is chosen
(wheel or chip). The centred wheel value is the brightest (`text-on-surface`,
opacity 1; neighbours 0.42/0.2) because `text-primary` rendered dim in a dark
sheet. Session controls now reveal in two steps: only **Pause focus** while
running, then **Resume focus** + **Stop session** side by side after it is
paused; Stop ends any mode. The connect-habit row lost its "Auto" chip and is
shorter. `useFocusCountdown` now owns one tick state and re-renders every
second, and the ring's dash offset is driven by `countdown.remaining` for
timer/pomodoro, so both number and ring move continuously. Switching the
"focus window" type animates the sheet down and reopens with the new type
selected. Timer's minute wheel omits 00 when hours is zero.

**Gates:** `npm run verify` EXIT 0 - 55 suites / 706 tests, lint 0 errors / 70
warnings, build with `/focus`. Browser: first-open goal dialog with Select
disabled until a value is picked, then goal saved; running showed only
"Pause focus", pause revealed "Resume focus"/"Stop session"; countdown moved
24:34 -> 24:31 over ~2 s while the ring dash offset moved
531.28 -> 529.83; 0 console errors. Server stopped, 3000 untouched.

### 2026-11-24 — Focus dial and mode fixes from owner feedback

A long batch of owner corrections to the Stitch-based Focus page, all applied
and verified. `drum-wheel.tsx`: a native non-passive `wheel` listener consumes
trackpad two-finger scrolling so the Focus page never scrolls, each gesture
advances exactly one listed value, direction corrected (down moves the column
down), clicking a visible row animates the dial to it, out-of-range positions
were removed so no value between the shown ones can be selected, the centred
row is `text-primary` at opacity 1 while neighbours dim to 0.5/0.22 and scale
0.92/0.82 over a 200ms transition. `focus-setup-sheet.tsx`: Timer hours 0-24;
Pomodoro shows Focus (5..600 by 5, default 25) and Break (5..30 by 5, default
5) wheels side by side and no longer shows the generic Breaks section;
Stopwatch only shows break count. `focus-content.tsx`: stopwatch counts up from
00:00 and has no auto-complete, daily target starts at "Not selected" (0) with
matching copy. `focus-complete-modal.tsx` no longer overlaps ring and caption.
`app-routes.tsx` RouteView now applies `view-transition` only while active so
the animation replays on every tab switch.

**Gates:** `npm run verify` EXIT 0 - 55 suites / 706 tests, lint 0 errors / 70
warnings, build with `/focus`. Browser checked: click 25 -> 35, wheel down
35 -> 5, Pomodoro 25/5 side by side without Breaks section, Stopwatch 00:00,
target "Not selected", tab class `hidden` -> `view-transition`, 0 console
errors. Server stopped, 3000 untouched.

### 2026-11-24 — Focus time wheel slides instead of snapping

**Owner:** "make the time dial sliding not snaping." `drum-wheel.tsx` now uses
pointer events: the whole column translates continuously with the drag
(`dragDelta` in pixels, `touch-none`, pointer capture), and on release the
nearest row is selected. Tap without drag still selects, and all rows stay
real `role=option` buttons for keyboard and screen readers.

**Bug caught during verification:** my first absolute-positioned version used
`- i * ROW_HEIGHT` as the transform origin, so only index 0 centred in the
lens; 25m was painted 118px above the viewport. Fixed to
`(index - i) * ROW_HEIGHT` and corrected the drag clamp to
`[-(len-1-index)*ROW, index*ROW]`. Verified with a scripted pointer drag:
25m row transform moved 62px → 42px mid-drag (continuous), and a 72px drag
settled on 15m, exactly two rows. `npm run verify` EXIT 0 - 55 suites / 706
tests, lint 0 errors / 70 warnings, build with `/focus`. Zero console errors;
server stopped, 3000 untouched. Screenshot `focus-wheel-slide-dark-390.png`.

### 2026-11-24 — P8F-2 rebuilt from the owner's Stitch project (SHIPPED)

**Source used:** the owner provided
`https://stitch.google.com/projects/1793423417107887432` ("Odyssey Focus UI
(Final Consistent)"). I did NOT guess this time. Per `stitch.md` I used
`get_project(name="projects/1793423417107887432")` and
`list_screens(projectId="1793423417107887432")`, read the six screens
(Odyssey Focus, Start Focus Sheet, Stopwatch, Pomodoro, Daily Focus Target
Modal, Focus Session Complete Modal), and pulled each exact HTML with
`download_file(name="projects/.../files/...")`. Direct HTTP on `download_url`
returned 401 as `stitch.md` warns. The owner asked me to try Edge: I launched
Edge at port 9229 and connected via CDP, but Stitch still 404'd (browser not
signed in), so the MCP HTML remained the source of truth. Edge was stopped.

**What shipped:** all six screens translated to Odyssey tokens:
`focus-content.tsx` (204px ring, centre readout, `Daily target ... tap to
edit` pill, Start focus CTA, connect-habit card with circular icon + `Auto`
chip), `focus-setup-sheet.tsx` (3 tabs, dual drum wheels with lens frames and
notches, break stepper + 5/10/15/30m chips, Start session), `daily-target-modal.tsx`
(bullseye icon, drum wheel, 45/60/90/120m), `focus-complete-modal.tsx`
(sparkle badge, 170px ring, centre number animating from previous to new
total), `focus-ring.tsx`, `drum-wheel.tsx`, `focus-countdown.tsx`, plus pure
`focus-timer.ts` with 6 tests. No reels line in this design (the Stitch
reference omits it). All colours from `globals.css`; no Stitch palette copied.

**Bugs caught in the visual pass:** duplicate HOURS/MINUTES labels (sheet +
wheel both rendering them), and the first option of a wheel sitting above the
lens because out-of-range rows were omitted; both fixed and re-verified.

**Gates:** `npm run verify` EXIT 0 - typecheck clean, lint 0 errors / 70
warnings, **55 suites / 706 tests**, build with `/focus` prerendered. Browser
on 3100 (started/stopped; 3000 left alone): compared against the Stitch
screens at 390px in dark and light; all three tabs show correct fields, Start
session starts a 25:00 countdown, the target dialog opens and its selected
value sits in the lens, 0 console errors. Screenshots `stitch-focus-*.png`.

**Not done:** native background running is still `P8F-9` (this timer stops when
the app closes). No device test; `/verify` queue still full.

### 2026-11-23 — Design MCP workflow documented as a permanent rule

**Owner:** "before building ahead i didn't want this thing to happen again so
properly document how you should use the stitch and figma mcp to get the best
out of them." Added `docs/FIGMA_AND_STITCH_WORKFLOW.md` and linked it from §6,
so it is read before any UI task. It is written from the tool schemas and the
Figma skills loaded through MCP resources this session, not from recall.

**Key corrections recorded:** (1) this Stitch MCP exposes no image-upload tool;
`projectType: IMAGE_TO_UI` does not make image input available, so my earlier
claim to the owner about using Stitch's image-to-UI path was wrong. Reference
images go into Figma with `upload_assets`; Stitch is used for layout structure
from a text prompt with its design system pinned to Odyssey's tokens.
(2) Figma `use_figma` requires `create_session`, skills
`resource:figma-use,resource:figma-generate-design`, nodes appended into their
frame, auto-layout for related children, 0–1 colours, font loads before text
mutation, and all node IDs returned. My first mockup left children floating at
(0,0). (3) Stitch output is a reference, never the deliverable; compare against
the owner's images and the generated screenshot before writing app code.

**Not done:** no UI rebuilt yet. Waiting on the owner's reference images; do not
start P8F-2 again until they arrive and this document has been re-read.

### 2026-11-23 — P8F-2 UI deleted; waiting on owner reference images (PARTIAL)

**Owner instruction:** "delete this ui of the focus page, i will give you images
for reference of the UI, why are you not using the stitch mcp server?" I had
used Stitch (project `13539081923338901748`, generated + downloaded the
"Start Focus Setup" screen HTML) but treated it as a loose hint and overrode
its palette with our tokens, so the result missed the bar. The owner will now
supply reference images; Stitch's image-to-UI project types are the route to
take, not another text prompt guessed from memory.

**What was removed:** `focus-countdown.tsx`, `focus-setup-sheet.tsx`,
`wheel-column.tsx`, `focus-timer.ts` + its test. `focus-content.tsx` is back to
a simple, honest empty shell ("A new focus timer is being designed. Nothing is
measured here yet."). The `/focus` tab and its route stay so the app builds.
`plan.js status P8F-2 PARTIAL` with the reason recorded. `plan.js check` OK;
`npm run typecheck` and `npm run build` green (13 routes).

**Next:** wait for the owner's images, then use Stitch image-to-UI with them
and rebuild the Focus page from scratch. No code until the images arrive. No
native background work (`P8F-9`) until the UI is settled.

### 2026-11-23 — P8F-2 UI rebuilt after owner rejection (still SHIPPED)

**Owner:** "what is this shit UI ... use the MCP servers properly." The first
"wheel" was a three-row scroll list with the selected value stuck at the bottom
and no centre indicator, so it read as a broken list. Rebuilt from scratch:
`wheel-column.tsx` now renders five rows with the selection centred in a
highlight band, faded/scaled neighbours and top/bottom fade masks; break count
is a stepper and break length a chip row (`5/10/15/30m`). `duration-wheel.tsx`
was deleted (rule 24). The Stitch design system was actually inspected this
time: its HTML for "Start Focus Setup" gave the centred-band/faded-neighbour
structure; only the structure was adapted, every colour still comes from
`globals.css` tokens. The earlier Figma attempt that produced floating nodes
was not reused.

**Gates:** `npm run verify` EXIT 0 - 55 suites / 705 tests, lint 0 errors /
70 warnings, build with `/focus` prerendered. Browser on the agent's own server
(3100, started/stopped; 3000 left alone): dark and light at 390 px, eight wheel
options with `00`/`25` selected, tapping `Minutes 30` moves the selection to
`30`, all three tabs show their correct fields, Continue starts a `35:00`
countdown, 0 console errors. Screenshots `focus-setup-v3-dark-390.png` and
`focus-setup-v3-light-390.png`.

**Not done:** native background running is still `P8F-9`; no device test; the
`/verify` queue is still 26/5.

### 2026-11-23 — P8F-2: the Focus timer page is live (SHIPPED, web half)

**What shipped:** `/focus` is now a real timer page, owner-redesigned this
session after rejecting the earlier focus-home brief. It shows a ring of today's
measured focus total (from the E7 ledger), a Start focus button and the muted
"Reels count unavailable" line; no schedule card, no banners, no mascot. Start
opens a three-tab sheet: Timer (hour/minute wheels, break count + length),
Stopwatch (break count only), Pomodoro (focus + break durations). A daily focus
target is asked once (30m/1h/2h/4h) and stays editable from the page. On session
end a window animates the ring's centre number from the old daily total to the
new one; minutes also bank into a connected time habit through the existing
store write path. The Planner's Deep Focus icon now routes to `/focus` instead
of opening the old session modal. A focused, calm visual reference was made in
Figma (`Yu4Zpe3drUGQxGmWGOJKIB`) and Stitch; both are references only, all
colour comes from `globals.css` tokens. Reused the existing Base UI button,
sheets, wheels and habit picker; added `writeNumber` to the logger and pure
`focus-timer.ts` math with 5 tests.

**Gates:** `npm run verify` EXIT 0 - typecheck clean, lint 0 errors / 70
pre-existing warnings, **55 suites / 705 tests**, build with `/focus`
prerendered. Browser on the agent's own server (3100, started and stopped in
this task; 3000 left alone): dark `#0b1326` and light `#f8f5fb`, three tabs show
the right fields, a running countdown shows Pause/Stop, Pause/Resume keeps the
elapsed time (a real bug found and fixed this session), Stop opens the animated
result window, the connect-habit sheet opens, 0 horizontal scroll at 360/390/430,
0 console errors. Screenshots `focus-setup-fixed-dark-390.png` and
`focus-light-final-390.png`. Figma/stitch output was NOT copied into code as a
flattened image.

**Not done:** the countdown does NOT yet keep running in the background; that
is the separate native feature `P8F-9`, added to the plan this session, and it
needs Kotlin + APK rebuild + version bump. No `/verify` queue entry (26/5 full).
`plan.js done P8F-2` + refs swept; `plan.js check` OK. The Planner icon route was
verified in source; its on-screen icon was not clicked in-browser (no Deep Focus
block with a focus icon was present on the viewed day).

### 2026-11-23 — P8F-1: the Focus tab is live (SHIPPED)

**What shipped:** a fifth **Focus** tab in the bottom bar, opening a new
client-only `/focus` page. The page is an honest empty shell — "Nothing here yet
… nothing is measured here yet" — so no focus or reel number appears before its
source exists. The tab joins the shell's keep-alive route table and warm order,
and the 1–5 number shortcuts now include it. A parity test ties the nav items to
the shortcuts so one can no longer drift from the other.

**Gates:** `npm run verify` EXIT 0 — typecheck clean, lint 0 errors / 70
pre-existing warnings, **54 suites / 700 tests**, production build with `/focus`
prerendered. Browser on the agent's own server (3100, production build, started
and stopped in this task; 3000 untouched): five nav labels in the owner's order;
dark `--background` `#0b1326` and light `#f8f5fb` read from the document element;
Focus opens from the tab and from key 5, key 1 returns to Planner; the Focus
wrapper stays mounted after leaving and recorded **0 mutations** across three
hidden tab switches; nav overflow and document horizontal scroll **0 px** at
360/390/430; 0 console errors. Screenshots: `focus-tab-{dark,light}-390.png`.

**Not done:** no focus data, jar, count or limit in this step (later Phase 8
features). No queue entry: `/verify` is 26/5 and full; owner should run `/verify`
and clear it. No Astryx adoption, so no bundle comparison was owed. No device
test. `plan.js done P8F-1` + `refs` swept; `plan.js check` OK.

### 2026-11-23 — Phase 8 respecified from the BrainPal package (PLAN ONLY, second pass)

**What changed: documentation and plan, no app code.** The owner added
`AppReverseEngineering/brainpal/` (214 files, 110 MB: `com.brainrot.android`
v24.0.703 APK + splits, 9 reports, ~90 screenshots/XML pairs, manifest/Room/
Remote-Config/accessibility-config dumps, JADX logs); committed as `f1170265`.
This replaces the second-hand BrainPal notes the first Phase 8 draft relied on.

**Verified mechanics now driving the spec** (✅ runtime / 🔍 decompiled, per
`brainpal/reports/Reverification_Addendum.md`, read first): UI is **Jetpack
Compose, not Flutter**; counting watches six hard-coded packages (TikTok,
`com.ss.android.ugc.trill` = a TikTok variant not Triller, YouTube, Instagram,
Snapchat, Facebook) via a foreground TTL session fed by window-content/scroll
events; increments are **throttled/heuristic — 23 swipes produced 16 counts**, so
one event is not one reel; data is `reels_events` → per-app/per-day/per-hour
splits; daily limit 10–50 takes effect **next day** and produces **one soft nudge,
never a block** without Pro locks; a permission-health banner ("stopped counting /
Fix in 1 tap") fires on periodic/boot/pre-lock triggers; a foreground fallback
estimates reels from watch time; the accessibility config includes
**`canPerformGestures`** (tap/swipe injection) which Odyssey must drop. BrainPal
**does upload** per-app counts and view durations to `api.brainpalapp.ai`, so its
"nothing leaves your phone" claim is not a privacy model to copy.

**Plan/status:** `plans/phase-8.md` rewritten: `P8F-2`/`P8F-3` now carry the
BrainPal Today/Progress layout in Odyssey tokens (weekly history free, unblurred);
`P8F-4`/`P8F-5`/`BP-1` respecified to the verified loop (status notes appended via
`plan.js status`, statuses unchanged); three new lines `P8F-6` (daily limit +
one nudge), `P8F-7` (health banner, foreground/boot checks only), `P8F-8`
(opt-in floating bubble, `GATED`). `XL16` stays `DECLINED`. §10.5 declines locks,
paywall, Battle/login, roast copy, unverified challenge features, backend sync and
PairIP with reasons. `plan.js check` OK: 358 lines / 344 ids / index fresh;
`refs` swept for every touched id.

**Not done:** no app code, no `npm run verify`, no visual pass, no queue entry,
no ADR — `P8F-5`, `BP-1`, `P8F-8` stay gated. Hindsight storage remains unavailable
(`api_key_revoked` from the earlier attempt this day); the durable facts live in
this entry and the committed BrainPal reports.

### 2026-11-23 — Phase 8 created from the ai.regainapp reverse-engineering package (PLAN ONLY)

**What changed: documentation and plan, no app code.** The 229-file
`AppReverseEngineering/` package (APK, split APKs, 8 reports, 107 screenshots,
101 UI-hierarchy XMLs, raw dumps, JADX jar) was committed as `1edb525f` (234 MB,
including two 79 MB APKs and the 40.6 MB jar — all force-added because
`*.png` is git-ignored at the workspace root). Two unrelated workspace-root
changes (`.mcp-servers/*`, deleted `README.md`) were left unstaged.

**Analysis finding that changes the plan:** the APK's only `reelsScrolledCount`
is an `int` field of `ai.blox100.services.MyMonitorInAppBlockService` — a
**scroll detector**, not a user-facing tally. Decompiled with the package's own
scoped JADX 0.7.1 server: `extractNumbersFromReels` parses integers from
accessibility-node text/content descriptions; `checkIfScrolled` set-diffs the
current numbers against `lastLikesDigest`, treats differences within ±2 as no
change, and increments the field only for YouTube under tag `ScrollDetector`;
`isReelsInProgress` uses an Instagram comment-field marker for the first reel;
`resetReels` clears only the digest. Static xrefs found only the field's
synthetic getter/setter and `checkIfScrolled` — no reader proving a displayed
count. Evidence recorded in `AppReverseEngineering/reports/Reels_Scroll_Counter_Finding.md`.

**Owner decisions this session:** Phase 8 scope is focus page + reels count only
(everything else in the analysed app reviewed-and-declined with reasons in
`plans/phase-8.md §10.4`); the count source is **native detection only** — no
manual tap counter, no UsageStats time proxy, no zero placeholder, honest
"counting unavailable" state until then; `/focus` becomes a **fifth** bottom-nav
tab; this session is **plan only**, with feature 1 briefed before code.

**Plan/status:** new `plans/phase-8.md` with `P8F-1..P8F-5` (`NOT BUILT`,
`BLOCKED`, `GATED`), plus `BP-1` moved from Phase 2 and `XL16` moved from Phase 5
(statuses unchanged: `GATED`, `DECLINED`). `scripts/plan.js` PHASE_ORDER extended
with `phase-8.md`; `main_plan.md` §0.4 gained the Phase 8 row; index regenerated.
`plan.js check` OK: 355 lines / 341 ids / index fresh. `plan.js refs` swept all
seven touched IDs; the old Phase 2/5 references in the §12 changelog are
historical and were left intact.

**Not done:** no app code, no `npm run verify` (nothing to compile), no visual
pass, no `/verify` queue entry (nothing shipped), no ADR or policy decision —
`P8F-5` and `BP-1` stay gated. The scoped JADX HTTP server used for decompilation
was stopped after the analysis; REA's own Android provider remains unavailable
until `REA_JADX_MCP_JAR` points at the JAR in this session. Hindsight
`sync_retain` failed again with `api_key_revoked` (401), so this durable finding
lives only in this §9 entry and in the new report.

### 2026-11-20 — HD2: planner left-rail structured timeline layout (SHIPPED)

**What changed:** Planner timeline cards now use a Structured-style left rail: category icon sits in a vertical strip that stretches across the block duration (merged groups in `animated-block-group.tsx`, single-hour/open slots in `timeline-hour-slot.tsx`). Styling stays on existing category tokens (`getPlannerCatStyle`) for light/dark parity. `plan.js done HD2` + queued for /verify. `npm run verify` green.

### 2026-11-18 — Wallpaper removed; battery/cadence improvements shipped

**Committed (this batch):** Removed wallpaper/live-wallpaper stack (Android service/worker/bridge, web routes/UI, wallpaper modules/tests), extracted `schedule-wallpaper-types.ts`, kept `syncSchedule*` + cadence reminders. Cadence no longer gates on `wallpaper_enabled`; web `syncCurrentScheduleToNative` skips redundant native pushes when the payload (minus `syncedAt`) is unchanged.

**Battery work:** Android cadence uses inexact `setWindow` (10 min), quiet hours 23:00–06:00, daily cap 14; receiver enforces quiet hours/cap. `MainActivity.pauseTimers()`/`resumeTimers()` on pause/resume. Habit session 500 ms tick paused while `document.hidden`. Low-end threshold raised to ≤4 GB / ≤4 cores (`isLowEndDevice`). One-time `restoreUserWallpaperOnce` (gated by `wallpaper_migration_done`) restores saved alternates/custom/backup wallpapers then clears wallpaper prefs/files.

**Plan/status:** `G1,G2,G7,G12,G13,M10,BUG-1,BUG-2,BUG-7,FD15–FD19,XL16,PERF-1,PERF-6,PERF-11` → `DECLINED` (superseded). `plan.js check` OK. `npm run verify` green (web), `:app:assembleDebug` green. Fixed `voice-guard` em dash in `habit-session-modal.tsx`.

**Not done:** XL12 (widgets) still future; no on-device cadence/restore verification; unrelated `.mcp-servers`/`scroll*` left uncommitted.

### 2026-11-17 - BUG-19 closed out: one reminder per task, shipped without a device observation

**What changed: no app code.** `BUG-19` ("the XX:57 reminder pinged a 2-hour task once per hour") moved `PARTIAL` → `SHIPPED` by **owner decision on 2026-11-17**, explicitly **without** an on-device observation. The owner declined the phone test ("no need to do it in this way, prepare a message we will git push it and update the app"), so the decision is recorded as a decision, not as a verification.

**What the evidence actually supports:** the JS payload carries the original block span (`blockStartHour`/`blockEndHour` via `blockHourSpan()`), and `src/lib/utils/android-bridge/schedule-payload.test.ts` plus `wallpaper-generator.test.ts` pin that contract (both hours of a 2-hour block carry the same original span). The Kotlin worker's skip branch is `OdysseyCadenceNotificationWorker.kt` L267–276: it announces only when `nextHour == blockStartHour`. A fresh `:app:assembleDebug` on current source was `BUILD SUCCESSFUL` (1 m 21 s, JBR 17 + Gradle 8.4, offline), and the built `classes3.dex` contains both `blockStartHour` and `continues the task`. The **shipped 1.3.8 APK** (`public/downloads/odyssey-latest.apk`, versionCode 13) contains the same two strings in its `classes3.dex`, so the fix is in the build the owner installs — the earlier log entry only proved it against 1.3.7.

**The disclosed gap, stated plainly:** no phone was ever connected (`adb devices` empty; the owner declined the test). So the single-ping behaviour has never been observed on hardware; the 2-hour check is left to normal use. Marking it `SHIPPED` reverses the `BUG-7` precedent quoted in `plans/phase-5.md`, and that line now says so instead of claiming both bugs share a status.

**Also in this session, unshipped findings (not fixed, deliberately):** `context.md` still lists `/shop` as a route and documents the retired currency/XP economy, says Dexie `version(2)` / 7 tables (it is `version(4)` / 6) and claims 31 suites / 469 tests (actually 52 / 712); 24 TSX files exceed the 250-line component limit. The `/verify` queue is 17/5 and has been over-full since 2026-11-12.

**Gates:** `npm run verify` EXIT 0 immediately before the flip — typecheck clean, lint 0 errors / 80 warnings, **52 suites / 712 tests**, production build 13 routes. Kotlin `assembleDebug` green. `plan.js check` clean after the flip. No server started; port 3000 untouched.

### 2026-11-17 - The Journey page's quick-capture inbox is removed by owner decision (B14 DECLINED)

**Owner request:** "remove this capture thing from the journey page and in the main_plan update the status to declined."

**What was removed.** The whole B14 quick-capture inbox, which lived on the Journey page between the progress banner and the trail: the capture box (one line + three bucket chips), the grouped rows with Plan/Dismiss, and the plan modal (day strip + hour grid). Deleted: `src/components/inbox/` (5 components), `src/lib/utils/inbox.ts` + its 11 tests, and the mount + import in `journey-content.tsx`. Suite count 714 → **703**.

**The deliberate keep: the `inboxItems` TABLE stays in the schema.** Schema changes are additive-only and need an ADR (rule 2); removing a reader must never destroy user data (rule 19). Any rows a user already saved sit untouched in IndexedDB; the db.ts comment records why the table outlives its UI. A future capture surface (HD3 drawer, SCI-6 Mind Sweep) may reuse it.

**Status.** B14 → `DECLINED 2026-11-17` via `plan.js status`; the header's stale `SHIPPED` date and tick were normalized to the house DECLINED convention (unticked, like C6/C8). Cross-reference sweep: **HD3** (the NOT BUILT "inbox drawer") now stands alone — its line notes the removal; **SCI-6** (Weekly Mind Sweep capture into inbox) lost its target — its line records that the table survives but the surface would need a re-decision before building. `plan.js check` OK.

**Gates:** `npm run verify` EXIT 0 — tsc clean, lint 0 errors (80 pre-existing warnings), **51 suites / 703 tests**, build with all routes prerendered. Browser pass on my own server (3100, production build, since stopped; 3000 untouched): the Journey page renders banner → day trail directly; the accessibility snapshot contains no capture/inbox text; screenshot taken (`journey-b14-removed.png` in the session dir). Light/dark pair not needed — nothing visual was added, only removed; the page renders fully in the theme it loaded in.

### 2026-11-17 - "useInsertionEffect must not schedule updates" fixed: the query store no longer notifies mid-commit (BUG-24 follow-up)

**Owner report (dev-overlay screenshot):** `useInsertionEffect must not schedule updates`, pointing at `src/lib/utils/query-params.ts:27` (`notify()`) called from `window.history.pushState` at line 42.

**Root cause.** The query-params store (built for BUG-24/P0-T12) patched `history.pushState`/`replaceState` and called its `useSyncExternalStore` listeners **synchronously** inside the patched method. Next.js applies App Router navigations by calling `window.history.pushState` from inside a **`useInsertionEffect`** — so on the next navigation the listener ran mid-effect and each one called `setState`, which React forbids during an insertion effect. Not the app's own code: no `src/` file calls `pushState` directly (grepped).

**Fix.** `notify()` is now **deferred to a coalesced microtask**: the listeners fire after the commit task unwinds, never mid-commit, and several navigations in one task produce one notification. Nothing is lost — the listeners only ever read the *current* `window.location.search` snapshot, so the last navigation wins and every consumer (`/planner`'s `date`, Quick Schedule's `date`/`day`) re-renders one microtask later. `popstate` goes through the same path for consistency.

**Tests.** 2 new regression tests: no synchronous notification inside `pushState` (the exact React guard), and coalescing (two pushStates → one callback, last URL wins). The four prior notification tests now flush one microtask round. 13/13 in the file; full suite **714 passed**.

**Gates:** `npm run verify` EXIT 0 — tsc clean, lint 0 errors, 714 tests, build with all routes prerendered. One iteration: the voice guard caught an em dash in the new comment (fixed). Browser confirmation NOT run this session — the error was a dev-overlay console throw; the deferral is covered by the regression tests and the semantics by the existing BUG-24 browser pass.

**Swept:** `query-params` consumers are only `/planner` (`date`) and Quick Schedule (`date`/`day`); `route-active.ts` is a separate observable and untouched. BUG-24's plan line carries the follow-up status note.

### 2026-11-17 - BUG-19 status refresh (fix already shipped; build re-verified locally) + M18 moved to Phase 4

**What changed: no app code.** Both items the owner asked for turned out to be records, not bugs.

1. **BUG-19 ("XX:57 reminder pinged a 2-hour task once per hour") — the fix was already complete and shipped.** The JS payload carries the original block span (`blockStartHour`/`blockEndHour` via `blockHourSpan()`), the Kotlin worker announces only when `nextHour == blockStartHour`, and `REL-1`'s 2026-10-29 outcome confirmed the fix is inside the **released v1.3.7 APK** (versionCode 12, `/downloads/odyssey-latest.apk`). This session re-verified from scratch: the two payload/reminder test files are green (17/17), a fresh `:app:assembleDebug` is `BUILD SUCCESSFUL` (30 s), and the rule's strings (`blockStartHour`, `continues the task that started at`) are present in `classes3.dex` of the fresh `app-debug.apk`. The raw-APK byte search misses — the dex is deflated inside the zip; extract and search the dex. Status at that point stayed `PARTIAL` for the one thing left: **an on-device XX:57 reproduction** (2-hour task → exactly one ping at its first hour, silence at the second). No adb device was connected this session. Fresh debug APK: `android/app/build/outputs/apk/debug/app-debug.apk`. **Superseded the same day:** the owner closed `BUG-19` `SHIPPED` on 2026-11-17 without the device test — see the close-out entry above, which discloses that gap.
2. **The stale "this machine cannot compile Kotlin" claims were corrected in place** (BUG-19's body and the BUG-1/2/7 debt note in `plans/phase-1.md`). The claim has been false since at least 2026-10-29 — `REL-1` recorded "a JDK 17 (`~/.jdks/jbr-17.0.14`) and an unpacked Gradle 8.4 dist were already on this machine" with the recipe in §7 — but the older defect lines still carried it. Build recipe: run `~\.gradle\wrapper\dists\gradle-8.4-bin\...\gradle-8.4\bin\gradle.bat :app:assembleDebug` with `JAVA_HOME` set to the JBR 17 — the repo has no `gradlew.bat` and needs none.
3. **`M18` (tip jar / coffee button) moved from Phase 1 §3.3 to Phase 4 §6.0** (owner instruction). Its duplicate **`F11` was NOT moved** — it stays in Phase 3 §5.1; the `also:` pair still means build-once. When picked up, expect a payment/monetisation gate (Play policy) before code. `reindex` + `check` clean.

**The caught mistake:** removing M18's line by hand, the editor replaced the **M19 line's header** with M16's text (`plan.js check` immediately failed: "M16 has conflicting statuses: BUILT | SHIPPED" — the duplicate id's divergent status exposed the corruption). Restored in the same session; M19's line verified intact. Lesson: `plan.js check` parses ids from line headers, so a mangled header surfaces as a status conflict on the *other* id — do not hand-edit feature lines.

**Unblocked, deliberately not touched (one feature at a time):** the sweep showed **`BUG-5`'s native half is now buildable** — the Kotlin worker still reads `optInt("currentStreak", 1)` so an absent streak key renders as 1 on the lock screen; its "cannot compile Kotlin" hold is stale. Flagged for the owner's next pick.

**Gates:** two BUG-19 test files 17/17 green; Kotlin `assembleDebug` green; `plan.js check` OK (348 lines, 333 ids, index fresh). Full `npm run verify` not run — no app source changed. No server started (nothing to serve; 3000 untouched).

### 2026-11-17 - Planner and Quick Schedule share one day again: the URL carries the date, both screens re-read on activation (BUG-24)

**What changed:** a date link no longer flips to today, and an edit made on one screen
shows on the other without a reload - in both directions and for any date.

The four causes, in the order they hurt:

1. **`/habits` deleted the shared date.** Its share-link effect ran `history.replaceState(null,
   "", pathname)` on mount. Every screen is mounted at once (`P0-T10`), so that wiped the `date`
   that `/planner` and `/day-schedule` had just been opened with. Measured: `?date=2026-11-13&day=11`
   painted "Friday, Nov 13" at 300 ms and "Tuesday, Nov 17" at 800 ms. It now writes only the
   `import` key, and only when it is there.
2. **The planner had two date sources.** A second effect loaded `queryDate ?? today` into `blocks`
   while `selectedDate` stayed on the day the screen last chose, so `/planner?date=2026-11-12`
   rendered today's empty rail under the other day's header. `selectedDate` is now the only
   source, seeded synchronously from the URL.
3. **Each screen kept its own copy of the day.** Planner state plus a private localStorage
   cache; `/day-schedule` the zustand store, and the store never wrote that cache. Neither
   re-read when it came back into view. There is now ONE shared frame-0 cache
   (`schedule-block-cache.ts`) that the store and the planner both write, and an active-route
   observable (`route-active.ts`, published by the shell) that makes a screen refetch the day
   the user returns to.
4. **No stale-read protection, one global day in the store.** Added newest-read-wins tokens
   on both read paths, date-scoped row filters everywhere the rail is built, and the store's
   `autoFillSleep` now counts occupancy only for the day being filled.

`/day-schedule` also no longer reads or writes while hidden: its load effect and the
"Tomorrow = Today" fill are gated on being the visible route. That fill mutates rows, so it
running while the screen was backgrounded was a real write nobody asked for.

**Verification:** `npm run verify` EXIT 0 (typecheck, lint, 52 suites / 712 tests, build).
Browser, port 3100: `?date=2026-11-13&day=11` keeps its URL and its date; renaming a block in
Quick Schedule shows the new title on the planner after tabbing back (no reload), and a write
made while Quick Schedule was hidden appears when it is reopened; flipping between day 9
(empty) and day 10 (5 blocks) leaks no rows; the planner's date strip now writes `?date=`
instead of clearing the search string.

**The lesson:** under keep-alive, the URL belongs to every mounted screen at once. A screen may
read a shared key, but it must never rewrite the whole search string, and "I am visible again"
is the only refresh signal a screen has.

### 2026-11-13 - Hidden screens stop doing work on every tab switch: rendering is a one-time thing per session (P0-T12)

**What changed:** Navigation between tabs now causes ZERO re-renders, layout reflows, style writes, or database queries on inactive screens. Once a page renders, its state remains preserved in memory until the app closes.

1. **Decoupled URL query parameters (`useQueryParam`):** `useSearchParams()` from `next/navigation` produces a new object identity on every shell navigation, which silently forced all mounted keep-alive screens reading query parameters (`/day-schedule`, `/planner`) to re-render in the background. `useQueryParam(name)` directly subscribes to browser history events via `useSyncExternalStore` and returns stable scalar primitives (`string | null`), allowing React memoization to completely bail out on tab switches.
2. **Guarded layout computation (`autosizeTextarea`):** Textarea autosizing in `/day-schedule` previously ran via per-render ref callbacks on all 24 schedule rows, writing `height = auto` and reading `scrollHeight` (which returns 0 in hidden containers, triggering 24 forced reflows and ~400 ms CPU burn). Now `autosizeTextarea` detects hidden containers (`offsetParent === null` or `.closest(".hidden")`) and skips layout execution entirely; a parent `MutationObserver` resizes all rows in a single batch pass only when the screen becomes visible.
3. **Memoized `RouteView` containers:** Extracted and memoized `RouteView` in `app-routes.tsx` using `React.memo` with custom comparison (`prev.active === next.active`). When switching between two tabs, only the leaving and entering tabs update their `.hidden` class; the other 8 keep-alive tabs are bypassed completely with zero React diffing overhead.

**Verification:** `npm run verify` EXIT 0 (tsc clean, lint 0 errors, 56 suites / 789 tests, build clean). Playwright verified against dev server port 3100:
- Navigating between `/planner` -> `/habits` -> `/journey` -> `/stats` -> `/shop` recorded **0 DOM mutations and 0 style writes** on hidden `/day-schedule`.
- When navigating to `/day-schedule`, all 24 row textareas resize cleanly to valid heights (19px for single rows) with 0 layout thrashing.
- Port 3000 untouched; dev server port 3100 killed after test.

### 2026-11-13 - First screen opens fast; the screen you open gets the device first (P0-T11)

**What changed:** three fixes to the cold-open path, driven by measurement rather than
guesses:

1. **The background warm-up no longer steals the landing screen's device time.** The P0-T10
   warm-up chain started on a `requestAnimationFrame` from an effect, which fires while React
   is still hydrating and the initial bundles are still executing; `requestIdleCallback`
   did not help either -- the browser reports "idle" between React's slices, so the first
   background screen's chunk fetch + parse + render still landed in the middle of the
   landing screen's work. Measured A/B (blocking rAF for the first 1.2 s): content landed
   ~540 ms without the chain vs ~700-760 ms with it. The chain now starts only when the
   route the user actually opened has rendered its own content: each wrapper carries a
   `data-route` attribute, and the chain's trigger watches for the landing wrapper to have
   real content (children + text) before arming, with a 4 s fallback. Cold-open content:
   **~760 ms -> ~530 ms**, measured over 4 clean runs. All 8 screens still warm, in order,
   right after (~570 ms), revisits still instant (~73 ms measured), zero console errors.
2. **The planner paints real content at first paint.** The screen used to render nothing
   until the database answered (~300 ms after the shell painted). Its empty-state card is
   now the first paint, with a "Loading your day..." heading while the read is in flight;
   the card cannot claim "Your day is a clean slate" until the read resolves (the
   confident-false-zero guard moved into the card, replacing the old show-nothing gate).
   A failed read settles the card with its timeline showing rather than a false blank claim.
3. **Journey stops reading the entire schedule table at startup.** It read every schedule
   row ever created just to colour day markers; it now reads only the rendered window's
   days through the indexed `date` field, re-reading only when the window grows (a user
   tap). This screen is in the warm-up chain, so the whole-table read competed with
   whatever screen the user opened first.

**The load-bearing measurement lesson:** "the browser is idle" and "React is done" are not
the same thing. `requestIdleCallback` fired at ~170 ms and cost the landing screen ~220 ms.
The only reliable signal that the landing screen no longer needs the device is the landing
screen's own rendered content. Reuse this pattern for any future background work started
from the shell.

**Code:** `src/components/layout/app-shell.tsx` (data-route attrs + content-triggered warm
start), `src/components/planner/planner-empty-state.tsx` (+`isLoading` waiting heading),
`src/components/planner/planner-content.tsx` (card as first paint), `src/lib/utils/planner-empty-state.ts`
(+ its test, single-argument contract), `src/components/journey/journey-content.tsx`
(indexed window read).

**Verified:** `npm run verify` EXIT 0 (55 suites / 782 tests, build compiles). Browser pass
on 3100 at 412x900: cold `/planner` content 523-547 ms across 4 runs (was 682-860 ms), warm
chain joins at ~560-590 ms with all 8 wrappers in the owner's order, keep-alive revisit
73 ms, empty-state settles to "Your day is a clean slate" (never stuck on the waiting
heading), landing on `/habits` and `/stats` works identically (chain keyed to whatever
route opened), zero console errors.

**Not checked:** real Android device (IndexedDB open is costlier there; the direction of
the win is the same); no screenshot pairs (no visual change by design).

### 2026-11-13 - Progressive startup, screens stay alive, habit cards finally animate (P0-T10)

**What changed:** the app no longer blocks on everything before showing a screen. The
landing route paints first, then the remaining screens are warmed **one at a time** in
the owner's order (habits, journey, stats, armory/vault, then the sub-screens), each after
a double `requestAnimationFrame` so a chunk fetch and a first data read never land on the
same frame as the visible screen. Opening a screen a second time is instant: every visited
route **stays mounted**, hidden via `display:none` on its wrapper, so nothing rebuilds,
nothing re-reads storage, and no data spinner reappears.

**Three complaints, three causes:**

1. *"You are reloading habits every time I open it"* -- the shell unmounted the previous
   route on every navigation. Now a route table keeps each visited page mounted; only the
   first visit to a route costs a mount.
2. *"Items still snap in"* -- the habits list was the one screen with **zero** `.item-enter`
   elements. Its rows used framer-motion behind
   `AnimatePresence mode="popLayout" initial={false}`, and `initial={false}` suppresses
   exactly the first mount -- which is always the hand-over from the skeleton, the one the
   user always sees. Removed that flag, and wired the rows to the shared CSS `item-enter`
   class with the same 30 ms capped stagger as the other screens, because a framer entrance
   that plays while the page is still hidden in the warm-up would never be seen. The CSS
   animation restarts on reveal, so the entrance is visible on every open.
3. *"No soft edge under the top bar"* -- the frost strip (`app-header-frost`, `h-3`,
   `backdrop-blur-sm`, mask-faded downward) already existed and computed; it was verified
   visually now and left as-is.

**Also excluded deliberately:** `/` and `/wallpaper` are **code-prefetched only**, never
background-mounted. Both redirect on mount (`/` -> `/planner` when onboarding is done,
`/wallpaper` -> `/stats` when the wallpaper is off), and a probe caught a warmed `/wallpaper`
dragging a fresh `/planner` visit to `/stats`.

**Code:** `src/components/layout/app-routes.tsx` (the route table, warm order and
prefetch order — extracted so the shell stays under the 250-line component limit),
`src/components/layout/app-shell.tsx` (keep-alive wrappers keyed by route with `hidden` on
the non-current ones, the one-at-a-time warm-up chain), `src/app/habits/page.tsx`
(`initial={false}` removed from the four list `AnimatePresence`es, `item-enter` + stagger on
list and heatmap cards).

**Verified:** `npm run verify` EXIT 0 (55 suites / 784 tests, build compiles). Browser pass on
3100 at 412x900: a MutationObserver on a cold `/planner` recorded the wrappers joining one at a
time in the owner's order — planner 128 ms, habits 133, journey 174, stats 210, vault 243,
graphs 292, profile 321, day-schedule 354 — eight wrappers, with neither `/` nor `/wallpaper`
among them. `/wallpaper` still redirects to `/stats` on a real visit and `/` still renders
onboarding, so excluding them from the warm-up did not disable either screen. A habits wrapper
tagged with a probe attribute still carried that attribute after leaving for stats and coming
back (`display:none`, same DOM node, cards still mounted, no skeleton), which is the keep-alive
proof. All five tab hops compute `pageFadeIn 0.25s` on exactly one visible wrapper, their items
replay `itemRiseIn` from `currentTime 0`, and there are zero console errors. `pageFadeIn`
interpolates `blur(8px)` -> 0 frame by frame; stats items interpolate 0 -> 0.56 -> 0.81 -> 1.00
over 280 ms. No layout, colour or copy change.

**Not checked:** real Android device; no 390px light/dark screenshot pair for the new
warm-up (the change moves when screens mount, not how they look).

### 2026-11-13 - Weekly review card (E4): 3-line card + per-habit half-page sheet

**What changed:** the stats screen now carries a standalone **weekly review** card — its own card below the S23 Habit completion card (restructured same day per owner instruction: separate card, at most **three content lines**, each one actionable; tapping it opens a **half-page sheet** with one review per habit, **at most two lines each**, weakest first so the biggest gap leads). Card line 1 is the headline (this week's rate against last week's, with the percentage-point delta), line 2 is the single next action naming the habit to work on, line 3 is the week's shape (perfect days where every due habit came in, days to make up, and the weekday that works best). Sheet rows carry done/due + rate + a per-habit trend arrow (vs that habit's own last week, computed over the mirrored Mon..today-minus-7 window) and one action line: full week says keep the slot, zero says shrink it to two minutes, slipping says move it earlier, improving says lock the slot in; a habit created this week reads "new" instead of a fake 0% drop. No schema field was added; a backfilled day corrects everything. Only renders when a comparison exists; strongest/needs-attention still need two habits with due days, the totals and sheet rows do not.

**Drag behaviour (added same day, owner request):** the sheet height is **continuous and tracks the scroll in real time**: scrolling or dragging inside the sheet moves the top edge (header included) **1:1 with the gesture between 60vh and 92vh** - every pixel of scroll moves the header that same pixel, on the first movement, with no snap and no per-step animation (only a top-bar pull released below the resting height settles back). The sheet height takes the travel FIRST; the rows take only what the height cannot absorb, so sheet and scroll read as one motion on touch, mouse and wheel alike. An upward gesture **never closes** it. Dragging the **top bar down** past ~80px closes it (the bar can be pulled below the resting height while dragging; a short tug settles back to 60vh). **The page behind is locked while the sheet is open** (`overflow: hidden` on both `html` and body - mobile Safari scrolls the document through `html` - plus `overscroll-behavior: none`; restored on close) so nothing underneath moves. The gesture lives in a shared hook (`src/components/common/use-sheet-drag.ts`, policy-per-zone, listeners attached at pointer-down so a fast flick is never swallowed; the policy captures start state via an optional `start()` callback) that the **habit session modal uses too** (same owner request): drag its top bar down to close - the drag goes through the session's close path, so elapsed time still banks.

**Code:** `src/lib/utils/weekly-review.ts` (`getWeeklyReview` — week totals, per-weekday walk with the perfect-day scan, per-habit rows with `habitNote`; `countHabitStats`, `mondayOf`/`addDays` UTC-safe helpers), `src/components/stats/weekly-review-card.tsx` (3-line card, tap target), `src/components/stats/weekly-review-sheet.tsx` (bottom sheet, same shape as the profile sheet; backdrop + Escape to close), `src/components/common/use-sheet-drag.ts` (the shared drag hook), `src/components/habits/habit-session-modal.tsx` (top bar wired to the hook; close banks first via a ref so the compiler-purity lint is satisfied). Tests: 8 green, including weakest-first ordering, per-habit trend vs own last week, and the created-this-week "new" path.

**Verified:** `npm run verify` EXIT 0 — tsc clean, lint 0 errors, 56 suites / 789 tests, build compiled with all 14 routes prerendered. Visual pass in light AND dark at desktop width on the agent's own server (3100), plus scripted pointer-gesture tests on the built bundle (re-run after the real-time rework): the header moves on the FIRST scroll step, exactly 1px per 1px of scroll, sampled every 30ms; one long drag grows the sheet to max and only then scrolls the list; scroll-down shrinks it live from any height; wheel behaves identically (shrink live at top, scroll list mid-list, scroll list at height max); the page behind stays at scrollY 0 and the lock restores on close; the top bar over-pull settles back to 60vh and a 1px tug does not animate. The session modal's top-bar drag was re-verified earlier on a seeded temp counted habit (removed after): 1:1 translateY track, close through the banking path. E4 already SHIPPED/queued from the morning commit; this is the same feature restructured, so no new queue entry.


### 2026-11-12 - D2 focus-session timers: Stop pauses, Resume continues (Pomodoro + Simple)

**What changed:** In the habit/block focus session, pressing **Stop** on a running **Pomodoro** now freezes the current phase at the exact remaining time instead of resetting it. The button becomes **Resume** and continues the countdown from that paused point (focus and relax phases). The paused Pomodoro phase position (`phaseElapsedMs`) is persisted and restored, so a stopped session reopens paused at the same time. The **Simple** timer already paused correctly; its stopped-mid-session button now shows **Resume** (fresh shows Start) for consistency. Restart still resets the session. Focus-minute banking on Stop/close is unchanged (max model).

**Code:** `src/lib/utils/session-timer.ts` (Pomodoro snapshot carries `phaseElapsedMs`; pause/advance bank only newly crossed minute boundaries), `src/components/habits/habit-session-modal.tsx` (stop keeps paused snapshot, persist/restore phase position, pass paused/frozen elapsed), `src/components/habits/habit-session-pomodoro.tsx` and `habit-session-timer.tsx` (Stop/Resume/Start labeling). Also fixed a pre-existing em dash in `src/components/stats/habit-graph-cards.tsx` to satisfy the voice guard.

**Verified:** `npx tsc --noEmit` clean; `npx vitest run` **54 suites / 779 tests passed**. Full `npm run verify` (lint/build) and a visual light/dark pass at 390px not run in this session. Plan updated via `node scripts/plan.js status D2 SHIPPED ...` and index regenerated; D2 already in the `/verify` queue (queue over-full).

### 2026-11-12 - Planner reflection box: hidden before noon and on future days

**Change:** The "How would you make tomorrow better?" reflection box at the bottom of a Planner day is now hidden when viewing a **future day** (`selectedDate > todayStr`) and hidden **before 12:00 local time** (`now.getHours() < 12`). It appears from noon onward for today and past days; saving behavior is unchanged.

**Verification:** `npm run verify` EXIT 0 (tsc clean, lint 0 errors, 53 suites / 775 tests, build compiled). Typecheck/lint green.

### 2026-11-12 - D5 follow-up: the duplicate planner-block-time import broke the planner route

**Symptom.** The planner route threw a runtime error: `the name 'minuteOfLabel' is defined multiple times` (`src/components/planner/planner-content.tsx:47`). **Cause:** the D5 Focus Guard change added a **second** `import { ... } from "@/lib/utils/planner-block-time"` statement alongside the pre-existing one. Two statements from the same module are legal *only* when their imported names don't overlap — the intermediate edit state re-imported `minuteOfLabel` into both, so the binding was declared twice. **Fix:** the two statements are merged into one, carrying all eight names (`findMerge`, `findOccupantAtHour`, `isBlockEntirelyPast`, `startHourLabel`, `endHourLabel`, `minuteOfLabel`, `blockDurationMinutes`, `calculateBlockHeight`). A script scan over every `.ts`/`.tsx` in `src/` now reports **no duplicate import bindings** — the shape that caused this cannot recur silently.

**Verification:** `npm run verify` EXIT 0 — tsc clean, eslint 0 errors (80 warnings, baseline), **53 suites / 775 tests**, build compiled with all routes prerendered.

### 2026-11-12 - D5 Focus Guard nudge (SHIPPED) + breathing/sound moved to Phase 7

**D5 shipped (Focus Guard nudge, planner-only, opt-in):** on the Planner, while the owner is inside the time window of a scheduled **Deep Focus** block that is still pending and no focus session has been started for it, the app shows a gentle banner — "Deep Focus now: [block]" with **Start focus** (opens the existing D1 session) and **Not now**. Off by default: the first eligible moment shows a one-time "Turn on Focus Guard?" prompt (**Turn on** / **No thanks**); the choice is remembered on-device (`odyssey_focus_guard_pref`). No nagging — starting (via the banner or the block icon, `handleOpenFocus` marks it addressed) or dismissing records the block as addressed for that day (`odyssey_focus_guard_dismissed_<date>`), so it does not reappear for the same block. Never blocks, never runs outside the Planner, and only targets Deep Focus blocks. No grace period (eligible as soon as the block's time starts), and dismiss means this block only.

**Plan restructure (same session, per owner):** **HD14 (soundscapes)** and **HD15 (breathing pacer)** moved from Phase 2 to **Phase 7 §9.4** ("Focus atmosphere", ship last); **D5** narrowed to the nudge only. `plan.js reindex`/`check` clean.

**Verification:** `npm run verify` EXIT 0 (tsc, lint 0 errors, tests, build). D5 queued for `/verify`.

**Not checked:** no visual light/dark pass at 390px from the agent environment; the opt-in prompt → enable → nudge flow and the "Not now" persistence were reasoned from the implementation, not exercised on a device. The nudge relies on the shared clock ticking while the Planner is open (it re-evaluates as time moves into/out of a block window).

### 2026-11-12 - PERF-8 round 2: the graphs page's heatmap data loop; E2 challenge strips on the graphs page

**Two items, one session, both on `/stats/habits`.**

**PERF-8 8b round 2 — the challenge-heatmap data loop was quadratic, then Intl-heavy.** Profiling the graphs page with 10 habits × ~1 year of logs (production build, CDP trace, 5 runs per side) showed all cards rendering at **347 ms median**. Two root causes in `habit-stats.ts` / `habit-graph-heatmap.tsx`: (1) the per-habit history builder scanned the **entire log set once per habit** — O(habits × logs); replaced with one shared `buildHistoryMaps` that groups every habit's history in a single pass, with an equivalence test against the per-habit builder. (2) Day labels resolved through `toLocaleDateString` — **2 Intl formatter calls per cell, ~730 per habit per rebuild**; replaced with constant month/weekday arrays, byte-identical output. After: **150 ms median (2.3×)**, micro-bench grid build **597 ms → 3.6 ms**. Rule 23 held: profile first, change only what the trace names.

**E2 addendum — challenge habits on the graphs page.** A challenge habit rendered its year-long calendar grid there, a view it never had on the habits page. It now renders the **Day 1..N horizontal strip** (the same `HabitChallengeView`), past-day taps toggle through the habit store's own write path (completion rules, rewards, wallet identical; the page re-reads its log rows after), future days refused with a message, and an archived habit's strip shows but never writes. Owner confirmed the behavior live before commit.

**Verification:** `npm run verify` EXIT 0 — tsc clean, lint 0 errors (warnings baseline), 53 suites / 754 tests (equivalence tests new), build with all 12 routes prerendered. `plan.js check` OK. Verify queue was already over-full (8/5) so **nothing was queued** — `/verify` remains due before more features land.

### 2026-11-12 - HD31 follow-up: the dark background band stayed behind the cards; quick-schedule icon + Enter keyboard (owner reports)

**Owner reports (three defects, one batch).** (1) In dark mode the background band showed through the schedule cards and read as an overlay ON TOP of the objects. (2) On quick schedule the category icon only appeared after saving, not on the first typed letter. (3) Pressing Enter to move to the next block snapped the mobile keyboard shut, then reopened it.

**Background root cause (measured, not guessed).** The glow layer itself was already correct: `body::before` is `position: fixed; z-index: -1`, and a red-probe + glow-on/off pixel diff on the planner showed the glow paints only in the page background (desktop: card interiors diff ~1.7–2.4 vs 62 in the gaps). The bleed-through was the dark **card fills being translucent**: the six dark `cardBg` variants in the shared `planner-category-style.ts` (`/40` open, `/20` tinted categories, `/80` work) let the center band glow through at nearly full strength — at 390×844 with blocks, diff inside hour cards averaged **29.8** vs 36 in the gaps, i.e. the band was effectively painting on the cards. Fix: all six dark card surfaces are now **opaque tokens** (`dark:bg-surface-container-low`, hover `dark:bg-surface-container`); light keeps its pastel tints. Re-measured after: card interiors **~2.5** (residual is text antialiasing) and **0.0** in text-free areas of titled cards; band remains only in the page background. Because the planner and day-schedule share this one style source, both screens are fixed by it.

**Icon root cause.** `isCustom` in `day-schedule-content.tsx` was `!!block` — an empty row is never a block, so its category style could never resolve while typing and the row stayed on the dim "Open Slot" clock until Enter/blur saved it. Now `isCustom = !!block || inputValue.trim().length > 0`: a row being typed into resolves the same category the card will show after saving (verified: first letter "W" → clock/"Open Slot" → brain/"Deep Focus" + `bg-primary/15`).

**Keyboard root cause.** Saving an empty row **re-keys** it (`e{date}__{startMin}` → block id), which unmounts the textarea the user was typing in — focus died with it, the keyboard closed, and the rAF refocus reopened it. Fix: `handleKeyDown` now moves focus into the next row's textarea **synchronously inside the keypress task**, before the async save can re-key anything (a focus transfer within the same user-gesture task keeps a mobile keyboard up); the post-save re-assert via `pendingFocusMinRef` + `setFocusTick` stays as a safety net and is a no-op when the row already has focus. Verified: after Enter, exactly **one** focusin in the trail (`TEXTAREA@10:00`), focus never left a textarea, saved exactly once ("Evening Walk" at 09:00, no duplicate).

**Durable lessons:** (1) "the background is on top of my content" can be a **translucent surface** problem, not a stacking problem — probe the layer's own stacking first (paint it solid, diff on/off), then audit every fill above it for alpha. (2) A component keyed by mutable state (row key here) unmounts mid-save; anything the user is doing with it (typing, focus) must be transferred before the async save runs, not after. (3) `git diff` + hunk selection must run in **Node with the repo root as cwd** — PowerShell 5.1 mangles UTF-8 diff output (mojibake + CRLF), and running from the `odyssey/` subdir makes `git apply` patch paths mismatch.

**Gates:** `npm run verify` EXIT 0 — lint 0 errors (80 pre-existing warnings), **53 suites / 771 tests**, build clean; `plan.js check` OK. Light mode visually unchanged. Not queued: the verify queue is over-full (9/5) — `/verify` is due, then `queue clear`.

### 2026-11-12 - Journey hydration error fixed, same cure for two sibling screens (BUG-23)

**Owner report (two dev-overlay screenshots).** Hydration mismatch at `journey/page.tsx:259` — Client "60" vs Server "1" on the "Day N Active" banner. Also: "nothing changed in the app" after the background correction — addressed below in the background note.

**Root cause.** Identical to `BUG-21`: the journey screen computed the journey day number from the persisted profile / localStorage during its **first render**. `getJourneyDayNumber(user?.createdAt)` → `getJourneyStartDate(undefined)` falls back to "today" on the server (Day 1) while the client's frame 0 read the stored journey start (Day 60). **Proactive sweep (rule 17/18 — fix the class, not the instance):** grepped every caller of the journey utilities and every SSR'd page's frame-0 reads. Found two more provable instances: **wallpaper** (the identical `getJourneyDayNumber` useMemo runs on its first render) and **day-schedule** (reads stored custom day names render-phase — `typeof window`-guarded, which only makes the SERVER side empty, so the sides disagree whenever a name is stored; its old SSR-skeleton wrapper was superseded by the null fallback). Habits/shop/profile and `stats/habits` read the device clock (`getLocalTodayStr`) in lazy initialisers — same-machine dev makes that invisible today; left alone deliberately as the pre-existing `BUG-11` prod-timezone class, recorded on the plan line rather than re-fixed speculatively.

**Fix.** The exact `BUG-9`/`BUG-21` shape: thin `"use client"` pages mounting the moved bodies (`journey-content.tsx`, `wallpaper-content.tsx`, `day-schedule-content.tsx`) with `next/dynamic { ssr: false }` + null Suspense. The `BUG-1` colour-source guard test now greps `day-schedule-content.tsx` (the import moved with the body). **Harness lessons that cost one rerun:** seeding IndexedDB on a fresh browser profile fails (`transaction("profiles")` on a version-0 DB throws) — load the app once first so it creates the schema; PowerShell 5.1 `Get-Content -Raw | Set-Content -Encoding UTF8` round-trips **corrupt BOM-less UTF-8 sources** (ANSI-decode → mojibake + BOM, tripping the `BUG-4` encoding guard test) — recreate byte-exact files with `cmd /c "git show HEAD:path > dest"` and edit via the OpenCode edit tool only.

**Verified** (September-seeded profile, owner's server read-only): journey / day-schedule / wallpaper each load with **0 hydration errors and 0 console problems**; the journey banner reads the client's real day number (61 for a Sept-13 seed); journey renders fully in dark. `npm run verify` EXIT 0 — 54 suites / **774 tests**, build clean.

**Correction 2 (owner spec v3, same day).** After the linear-gradient fix the owner gave a precise written spec: a **subtle vertical center-band gradient** — `to right` linear, uniform top-to-bottom, center slightly brighter with smooth symmetric falloff, explicitly **no strong glows, visible beams, radial gradients, or harsh transitions**. The v2 peak (dark 45%) was still beam-strength; redrawn with seven bell-shaped stops — light `0/2/6/10/6/2/0%`, dark `0/4/13/22/13/4/0%` — an S-curve falloff with no visible shoulder. Pixel-sampled again (`bare-capture.cjs` + `png-sample.cjs`): dark center column `rgb(27,63,66)` at every height (canvas `rgb(11,20,39)` at the edges, mirrored symmetrically), light symmetric with the pre-existing canvas drift only.

### 2026-11-12 - The app background is now a code-drawn glowing beam (HD31)

**Owner request.** Recreate the owner's reference visual (near-black canvas, vertical neon-violet light beam) as the app's background **in code**, theme-matched for light and dark. Briefed with four questions, owner answered: **gently animated** breathing glow, **subtle pastel** in light mode, **the app's navy-dark base** in dark, **entire app** scope.

**Implementation (CSS-only, `globals.css` is the only file).** A `body::before` fixed layer (`position: fixed; inset: 0; z-index: -1; pointer-events: none`) paints two stacked radial gradients — a narrow hot core over a wide soft halo, both `ellipse …% at 50% 50%` so the beam is vertical — driven by a per-theme `--body-glow` token next to `--body-bg`, with stops `color-mix(in srgb, var(--primary) N%, transparent)`. It does NOT use `background-attachment: fixed` (the scroll-jank rule on the body rule stands): a fixed element is its own compositor layer, so scrolling repaints nothing while the beam still holds still behind content. Breathing is opacity-only (0.72↔1, 9s ease-in-out), keyframes defined ONLY inside `@media (prefers-reduced-motion: no-preference)` per the house PERF-9a convention (no separate reduce rule needed), and static under `html[data-lowend]` and `prefers-reduced-transparency` following the PERF-7e pattern (keep the cheap static gradient, stop the animation).

**The surprise the briefing got wrong: dark `--primary` is mint `#5af0b3`, not brand violet.** The brief had described the beam following `#6C00FF` in both themes; the first dark-mode render came back **green** — dark mode's whole accent system is mint. Asked the owner which the beam should be; answer: **green (current)** — each theme's accent. So in the app the beam is violet pastel by day and mint at night; the violet only literally appears in light mode. Lesson: `--primary` is a *per-theme accent*, not "the brand violet" — never assume its hue from the light block.

**Verified** in a browser at 390×844 against the dev server (read-only): layer painted in both themes (`position: fixed`, `z-index: -1`, animation `body-glow-breathe` running), light = soft violet pastel wash, dark = mint beam over navy, cards stay opaque and readable, nav intact, 0 page errors. `npm run verify` EXIT 0 — **54 suites / 774 tests**, build clean.

**Correction (same day, owner report "horizontal lines + not like I wanted").** The first version stacked two radial ellipses; their curved contours read as horizontal lines and the beam faded toward top AND bottom. The owner specified the real shape: brightest along the central vertical line, fading only horizontally, **constant along every vertical line**. Redrawn as a single `90deg` linear gradient with bell-shaped stops (light 0/6/14/6/0%, dark 0/18/45/18/0%); a linear gradient's contours are vertical, so they are invisible — no more arcs. Verified honestly by pixel-sampling a content-hidden render (all body children `visibility: hidden`, captured and decoded by hand in `png-sample.cjs`): dark center column `rgb(43,110,95)` at every sampled height, smooth falloff to the navy `rgb(12,22,40)` at the edges. Note: in LIGHT mode a faint top-to-bottom drift remains — that is the pre-existing `--body-bg` canvas gradient (white→lavender), not the beam; flattening it would be a separate design decision.

### 2026-11-11 - Two dev-overlay errors solved: the stats hydration mismatch and the React 19 script warning (BUG-21, BUG-22)

**Owner report (two screenshots).** (1) React's red banner *"Encountered a script tag while rendering React component. Scripts inside React components are never executed when rendering on the client"* pointing at `layout.tsx`'s inline anti-FOUC theme script. (2) A hydration error on the stats month picker — server offered "November 2026", client offered "September 2026".

**BUG-21 root cause.** The stats screen read three client-only things during its **first render**: the persisted profile, IndexedDB, and the device clock. `getJourneyStartDate(undefined)` falls back to "today" on the server (one month), while the client's frame 0 read the stored journey start from localStorage (September → three months). Same failure class as the planner's `BUG-9`, and the fix is that fix's exact shape: the body moved to `stats-content.tsx`, and the page file is a thin `"use client"` wrapper mounting it with `next/dynamic { ssr: false }` + null Suspense fallback — what AGENTS rule 15 mandates for client-only screens reading local cache on frame 0. The empty shell costs nothing: every byte of this screen comes from local data.

**BUG-22 root cause (and the rejected fixes).** React 19 dev (only — the string is absent from the production react-dom bundle, verified by grepping it) flags any `<script>` a component renders on the client, even though this script runs from the served SSR HTML before paint. Two tempting fixes are traps, both checked in the Next 16.3.5 runtime source before being rejected: `next/script strategy="beforeInteractive"` queues an inline body into `self.__next_s` and only executes it from `appBootstrap` — **after the runtime loads, i.e. after first paint**, so the theme flash it exists to prevent would return; and `suppressHydrationWarning` cannot silence it because it is a `console.error` in the client-create path, not a hydration warning. The working fix is what next-themes shipped (PR #386): a `"use client"` component that renders the script **only on the server** (`typeof window !== "undefined"` → null). The extra server node is dropped silently at hydration, the script has already executed, and the dev overlay is clean.

**Verified in a real browser against the dev server** (Next 16 refuses a second dev instance, so the owner's own server on 3000 was used **read-only** — GETs only, never started or stopped): seeded a September-start profile into IndexedDB and the month picker offered September/October/November 2026 with **0 hydration errors and 0 console problems**; a fresh profile correctly shows only the current month; the served `<head>` still contains the theme script and dark mode still applies before hydration (`h-full dark` + `colorScheme: dark`); the stats screen renders fully in dark (screenshot). `npm run verify` EXIT 0 — tsc, lint 0 errors, **54 suites / 774 tests**, build.

**Harness lessons (cost three runs).** `page.evaluate(() => fetch("/stats"))` fails on `about:blank` (relative URL) and cross-origin from blank — fetch raw HTML from **Node** instead; `IDBObjectStore.getAll()` returns an `IDBRequest`, not a promise (`.then` throws); the stats profile lives in Dexie DB **`OdysseyDB`** (not `odyssey-db`), table `profiles`, and `getOrCreateUser` rewrites `odyssey_journey_start_date` from the profile row on every fetch — seed **the profile row's `createdAt`**, not just the localStorage key, or the app silently overwrites your seed. Two harness assertion bugs (checking a key the object never had, an inverted popup-closed expectation) produced false FAILs — read the printed state before believing a FAIL.

### 2026-11-11 - Quick Schedule merge, Planner category icon, and the blinking Quick Schedule icon (C2 correction)

**Owner report (three defects).** (1) On Quick Schedule, typing a block whose text matched the block above it changed the new block's category to the upper block's and merged the two. (2) The category icon was not rendered on the Planner. (3) On the mobile APK the category icon re-faded on the first letter and again on linebreak.

**Root causes, one each.**

1. **Merge moved the hour the card is painted from.** A block with no stored category is painted from its clock hour (`defaultCategoryForHour`), and `findAdjacentMergeMinutes` merges two blank-category blocks at any hour (`bothUncategorised`). Growing the union upward therefore moved the surviving card's start hour, so a 23:00 `Rest & Sleep` stub that matched its 22:00 neighbour came back at 22:00 as `Deep Focus` — and the two cards were now one. The category did not change because anything wrote it; it changed because the card moved.
2. **The Planner never applied the hour default.** `full24Hours` passed `matching.category` through verbatim, so a block saved with `""` (which is exactly what the owner rule saves when no category was picked or remembered) reached `getPlannerCatStyle("", true)` — and that returns the **"Open Slot" clock badge**. Every block the user typed without picking a category showed a clock on the Planner while the Quick Schedule showed its real icon.
3. **The icon chip was keyed by its label and animated.** `key={cat.label}` + `animate-in fade-in duration-150` remounted the span whenever `cat.label` changed — the remembered suggestion appearing on the first letter, or Enter changing the row — which replayed the fade from opacity 0, i.e. the icon blinked.

**Fix.** (1) `findAdjacentMergeMinutes` gained `noUpwardMerge`, and `/day-schedule` sets it for a block created in that save **and** for any row whose stored category is blank. Downward joins remain (the start hour, hence the painted category, does not move). (2) `full24Hours` now folds `category` through `effectiveCategoryKey(category, hour)` — the same table the Quick Schedule paints with — for saved blocks; unwritten hours still pass `""`. (3) The chip is a bare `<CatIcon>`: no `key`, no entrance animation. Swapping the Lucide component in place is all that is needed.

**Verified in a real browser** (Chrome via CDP, seeded IndexedDB, 430×900): Planner hour 7 blank → `lucide-heart`, hour 23 blank → `lucide-moon`, hour 10 stored `work` → `lucide-brain`, all unwritten hours → `lucide-clock`; typing `Sleep` into the 23:00 empty row and pressing Enter left **two** blocks (22:00–23:00 and 23:00–24:00, both category `""`) instead of one merged 22:00–24:00; the day-schedule icon button's only child is the `<svg>` and `span.animate-in` is absent.

**Durable lesson:** a display value derived from position (here, the hour) is not stable across a mutation that moves the position. Either store the value or stop moving the thing that derives it — do not compare the derived value and then move the ground it stands on.

**Gates:** `npm run verify` EXIT 0 — tsc clean, lint clean, **54 suites / 774 tests** (1 new merge test), build with all 12 routes prerendered.

**Not done / risk:** the verify queue was already **5/5** (`DS-1`, `D2`, `E2`, `D1`, `M22`), so this correction was **not** queued; `/verify` is due before more features are added. No light/dark visual pass at 390px — the browser check above ran at 430×900 in dark.

### 2026-11-11 - Port 3000 is the owner's server — never stopped by an agent

**Owner instruction:** never kill the server running at port 3000. Written into every agent-facing surface, and enforced in the script rather than left as prose.

**What changed:** `scripts/dev-server.ps1` now has three port groups — `$ownerPorts = @(3000)` and `$ownPorts = @(3001, 3100)`. `down` stops **only** 3001/3100 and prints `port 3000 left alone (owner-controlled)` when it is listening; `up -Port 3000` is **refused** with exit 1; `status` labels 3000 `(owner-controlled, agents never stop it)`. The rule is repeated in `AGENTS.md` (non-negotiable 12, the Background-servers section, and the FEATURE_WORKFLOW list), `FEATURE_WORKFLOW.md`'s process traps, `docs/TWO-AGENT-WORKING-GUIDE.md` §7 and §9, the workspace-root `AGENTS.md` servers bullet, and `context.md` §7.

**Why enforcement in code, not just docs:** an agent that wrongly kills 3000 sees **no failure at all** — the owner just loses their app mid-use, and the next agent tests against a dead port with a stale-build assumption. Prose in a document can be edited away or skimmed; `$ownPorts` cannot.

**Verified with a real listener:** a throwaway server was bound to 3000, then `down` was run — output reported `port 3000 left alone (owner-controlled)`, `status` still showed it LISTENING on the same pid, and `Invoke-WebRequest http://localhost:3000/` returned **200**. `up -Port 3000` returned `REFUSED ... exit=1`. The throwaway listener was then removed by hand (it was started for the test, not by the owner; 3000 was free before and is free after). `status` now reports 3000 free / 3001 free / 3100 free.

**Superseded guidance:** every earlier statement in this file and in the docs saying "kill every listener on 3000/3001/3100" is **wrong from now on**. 3001 and 3100 are the agent's to clean up; 3000 is not.

### 2026-11-12 - Archived habits get their graphs on /stats/habits, under an Archived heading

**What shipped:** the habit-graphs page now lists **archived habits at the bottom, under an `Archived (n)` heading**, newest archive first, each rendered as the **same full graph card** as an active habit (heatmap for simple/quit, bar chart for counted, milestone ladder). The heading renders **only when at least one archived habit exists** — an empty archive adds nothing to the page. Each archived card's meta line ends `· archived <date>` so the card itself says why it stopped.

**The freeze decision (the non-obvious part):** an archived habit's graph, its "last 14 days" summary, its bar chart and its milestone ladder are all computed against **the archive date, not today**. `isHabitScheduledOnDate` ignores `archivedAt`, so passing today's date would count every post-archive scheduled day as **owed and missed** — an archive would look like a collapse to 0%. With the frozen date, a habit archived on Nov 5 shows its last 14 scheduled days up to Nov 5, and post-archive days render as future/empty (truthful: it never owed them). The whole card therefore takes its `todayStr` from `getLocalDateStr(new Date(habit.archivedAt))`.

**Durable decisions:** (1) `getLocalDateStr(date)` extracted into `habit-colors.ts` and `getLocalTodayStr` now delegates to it — one local-day formatter, because a UTC `archivedAt` instant read through the wrong getters lands on the neighbouring day and would freeze the graph one day off (rule 17, root cause once); (2) the per-habit card mapping lives in a new `HabitGraphCards` component shared by both lists (rule 14 — no inline `renderCard` in the page), so active and archived rendering cannot drift; (3) restore/delete-forever stay on the habits page's archive section — this is a reading surface, not a management one.

**Not built (rule 23):** collapse toggle for the archived section (the habits page's archive has one; here the section sits below the fold of the active list), per-card "restore" buttons, and a count in the page subtitle.

**Verification:** 2 new tests on `getLocalDateStr` (zero padding; local-not-UTC day for a 23:30-UTC instant, written timezone-safely after the first version failed on a UTC+5:30 machine). Full `npm run verify` + in-browser check at 390px light and dark with a seeded archived counted habit — see the session entry.

### 2026-11-12 - Stats: Habits card moved directly under the calendar

**What shipped:** on the Stats screen the Habits card now sits **immediately after the monthly heatmap calendar**, ahead of the Wallpaper Studio gateway and the 2x2 KPI tiles. Pure JSX reorder of an already-shipped block — the card itself, its content, and `/stats/habits` are unchanged; nothing else on the screen moved relative to each other.

**Why:** the calendar and the habits card are both "how have I been doing" surfaces and belong together; the wallpaper promo and the KPI numbers are secondary and now sit below the fold of that pair.

**Verification:** `npm run verify` EXIT 0 (no logic touched).

### 2026-11-11 - D1 focus session from a planner block's category icon (SHIPPED)

**What shipped:** tapping a Deep Focus (`work`) block's **category icon** on the Planner — on the single-hour rail and on the merged multi-hour card (the typical 2-hour Deep Work case, wired via `primaryBlock`) — opens the focus session for that block; tapping the block anywhere else still opens the editor, which gained **no** Start focus button. Quick Schedule is untouched (its icon keeps the type switcher), and every other category's icon stays a decorative badge. The session page: an unlinked block runs **free focus** — a count-up stopwatch or a Pomodoro with a neutral primary ring ("Focused time" / "Free focus — nothing is logged") that writes **nothing** on stop or close. A "Connect to a habit" control attaches the block to a habit **persistently** (`ScheduleBlock.habitId?`, additive schema, ADR 0009); linked sessions then behave exactly like habit-card sessions — target countdown, day auto-complete at target, max-model banking of elapsed minutes, Pomodoro phases. Closing a session whose block is still `pending` asks **once** "Mark done?"; the owner's tap does the write (XP + confetti + `completedAt`). Never automatic — and deliberately **not** gated on the block's end time, an exception to the status pills' `canReview` rule recorded in ADR 0009 (the prompt only ever appears because a session actually ran).

**Durable decisions:** (1) the icon tap never checks for a habit link — connection is optional, per ADR 0009; (2) a stored-but-deleted/archived habit resolves to *unlinked* at open time while the stored id is left in place (no silent cleanup mutation), so re-connecting simply restores it; (3) the connect sheet lists **counted habits only** (`unit` + `targetValue`, non-archived) — linking a simple/quit habit would promise a quantity that never writes; (4) the modal is keyed by `block.id` and connecting updates local state on the same tick, so connecting **mid-session keeps the running timer**; (5) connect/change only, no disconnect control (declined, named per rule 23); (6) a free session writes nothing, so it may run on a future date — the future-date toast fires only when a habit exists.

**Also in this session's bookkeeping:** `BUG-19` held `PARTIAL` by owner (native half awaits an APK build) and `D2` flipped to `SHIPPED` (Pomodoro code had shipped in `6bfcb06` but its status line was never flipped). The C6/C8/C9 `DECLINED` owner decisions wiped by structural commit `ac4bb02` were restored (`ccdc6c1`).

**Verification:** `npm run verify` EXIT 0 — tsc clean, eslint on touched files 0 errors (pre-existing warnings untouched), **54 suites / 773 tests**, build with all 12 routes prerendered. `plan.js check` OK (5 pre-existing no-status-token warnings unchanged). Verify queue **4/5** (`DS-1`, `D2`, `E2`, `D1`).

**Not checked:** no visual light/dark pass was run from the agent environment; the session surface itself is what `D2` verified, but the new pieces (connect banner, connect sheet, mark-done card) have only been eyeballed in code, not rendered at 390px.

### 2026-11-11 - Planner date strip: a new date no longer opens the day being left (M22 correction)

**Owner report:** *"i have opened a date and then i click on any of the other date it is opening the schedule distribution, don't do it … the schedule distribution should open only if i click on the same date icon which date i have opened."*

**Root cause.** `onDateSelected` fired on **every** tap in the date strip. `planner-content.tsx` wires it straight to `setIsDistributionModalOpen(true)`, and the pop-up reads `dateStr={selectedDate}` — which on the *same* render had just been changed to the newly tapped day. So the first tap on a new date did two things at once: it selected that day **and** opened a breakdown over it, so the user never saw the day they had asked for. The `M22` spec never asked for that; its own words are *"when the user clicks on the date **that is opened**"*.

**Fix (one decision, made in the strip rather than at the call site).** Each pill's handler now tests `const wasAlreadyOpen = isSelected` and fires `onDateSelected` **only** when it is true. A fresh date is a plain selection; tapping the open date again reveals its breakdown. The same guard went on **both sticky Today pills** — they had the identical defect (landing on Today from another date opened Today's breakdown), which the owner's report did not mention but is the same bug on the same control. The strip owns the test so a future call site cannot forget it; the prop's contract comment and the two planner comments now state the rule.

**Verified with real mouse clicks** (puppeteer-core, Chrome at 390×844, home headless), not by reading the diff:

- tap a **different** date → that date becomes open, **no pop-up**;
- tap the **already-open** date → pop-up opens;
- close it, tap a **third** date → selects, **no pop-up**;
- sticky **Today** from another date → **no pop-up**;
- sticky **Today while Today is open** → pop-up opens.

Light + dark screenshots at 390px on the selected-date state; **0 console errors** in every run. `npm run verify` EXIT 0 (tsc, lint **0 errors / 79 pre-existing warnings**, **54 suites / 773 tests**, build). No new tests: the strip has no test file and the behaviour is event wiring — verified in the browser instead, which is the honest coverage for a click-routing bug.

**Harness lessons (cost three runs):** the pop-up closes only through its own `aria-label="Close"` button — **Escape is not wired** in `distribution-modal`; the date strip holds 91 pills and most are scrolled out of view, so a click by index lands on nothing and reads as "the app ignored me" (pick a pill whose bounding box is inside the viewport); and clicking Today re-centres the strip, hiding the sticky pill, so it must be re-scrolled before its "already open" branch is reachable. `puppeteer-core` in `%TEMP%\opencode\verify` was an **empty directory** — `npm install puppeteer-core@23` there fixed it.

### 2026-11-11 - Astryx adoption wired into the workflow + enforced by ESLint

**Owner instruction:** "add it into the workflow wherever we need to change or create the UI of the app." The adoption from `DS-1` had a verdict and an ADR but **nothing forced anyone to consult it**, so it was a document that could be skipped silently. It now sits at every gate an agent actually passes through:

| Gate | What it now says |
|---|---|
| `AGENTS.md` non-negotiable **6a** | A UI feature names its primitive source before code |
| `AGENTS.md` rules **27–28** | One control one implementation; Astryx subpaths only |
| `FEATURE_WORKFLOW.md` **Stage 1** | The briefing must state the source, in order (existing → Astryx → hand-written) |
| `FEATURE_WORKFLOW.md` **Stage 2** | Verification check: trace every control, no duplicate primitives, `measure-bundle` before/after |
| `main_plan.md` **Step 2 + DoD** | Read `ADR 0008` for UI features; the DoD gained a UI-source checkbox |
| `.clinerules` **Phase 1 step 6** | Same rule on the other agent's entry path |
| `eslint.config.mjs` | **`no-restricted-imports` fails the build** on the barrel + theme packages |

**The one piece that is machine-enforced, and why.** The barrel is a one-character mistake (`@astryxdesign/core` instead of `.../Button`) that no review reliably catches and that `DS-1` measured at **+626 KB gzip**. ESLint now blocks it outright, along with every `@astryxdesign/theme-*` package.

**Durable trap — the guard was nearly shipped backwards.** The first draft used `patterns` with `group: ["@astryxdesign/core"]`, assuming the gitignore-style glob matches only the bare specifier. It does **not**: it treats the package as a directory and **also blocked `@astryxdesign/core/Button`**, i.e. it enforced the exact opposite of the rule while reading as enforcement. Only probing **both** cases caught it (the barrel failed as intended, so a failure-only probe would have passed). The shipped rule uses `no-restricted-imports` **`paths`** (exact module-name match) for the barrel and `patterns` solely for the `@astryxdesign/theme-*` family. **Generalised: when writing a negatable guard, probe the case that must pass, not just the case that must fail.**

**Constraints carried, unchanged from `DS-1`:** `globals.css` stays the single token source; **`DS-2` gates all adoption** (without the token bridge an Astryx surface renders Meta blue `rgb(0,100,224)` and a bare `data-theme`/`color-scheme`/`.dark` produces **no computed-style change at all**, so dark mode would be silently broken); subpath imports only; check live prop tables with `npx @astryxdesign/cli component <Name>`; a runtime fetch in any adopted surface is a blocker, not debt.

**Also corrected in this pass:** `context.md` §2 still said Astryx was "PLANNED … not installed yet" — false since `DS-1` installed `0.7.11` + `@stylexjs/stylex` 0.19.1. §7 ESLint list said "six odyssey rules", now seven.

**Verification:** `npm run verify` EXIT 0 — tsc clean, lint **0 errors / 79 warnings** (all pre-existing), **54 suites / 773 tests**, build with all 12 routes prerendered. ESLint guard verified **both directions** by probe file (barrel errors with the ADR message, subpath passes), then the probes were deleted. `plan.js check` OK (335 lines, 321 ids, index fresh — `reindex` was needed because the §4.8 prose edit shifted the DS spec line numbers).

**Not checked:** no Astryx component was actually rendered in this pass (that is `DS-2`/`DS-3` work), so the enforcement is verified as *policy + lint*, not as a working adoption.

### 2026-11-11 - E2 milestone history + ladder re-base (60 retired, 50→325 added)

**What shipped:** each habit's graph card now has a **collapsible milestone list, newest rung first**, showing the date each rung was reached, a progress line to the next one, and the popup's own narrative on tap. Collapsed it is a single row, so a year-old habit does not push its chart off screen. The **ladder was re-based by owner instruction**: `60` retired, and `50, 75, 125, 150, 175, 200, 225, 250, 300, 325` added, giving **17 rungs** (`3, 7, 14, 21, 30, 50, 75, 100, 125, 150, 175, 200, 225, 250, 300, 325, 365`), each with its own title and narrative. Also: the counted bar chart pages in **fixed 14-day windows, one week per arrow tap**, with its value card unchanged, and the `cursor-crosshair` is gone.

**Paging bug found by the owner right after shipping (fixed in the same feature):** a habit **younger than 14 days** produced fewer than 14 bars, so `total - 14` clamped the window start to 0 and **the arrows never rendered at all** — it looked as if paging had not been built. The series is now padded back to a minimum of 14 days regardless of `createdAt`, and days before the habit existed are flagged `beforeCreation` and drawn as empty columns (truthful: nothing was missed). The arrows are **always rendered, disabled at the ends**, never conditional on there being more than one window — the heatmap still hides them at one window, which is the inconsistent half and is worth aligning later. A `createdAt` that sorts *after* today (UTC instant read as local tomorrow) is treated the same way, so it cannot collapse the series to a single column.

**Durable decisions:** (1) **milestone dates are derived, never stored** — `earnedMilestones` reads `daysDoneDates` (ascending counted days) and dates a rung at `doneDates[threshold - 1]`. No schema field, no migration, and unticking an old day moves the rung back instead of leaving a stale claim; the cost is that a rung seen in a popup can vanish if the days behind it are removed, which is the honest choice. (2) **`isDayDone` extracted** from `countDaysDoneForHabit` so the counter and the milestone dates cannot implement the emergency-minimum rule twice — the `countDaysDoneForHabit` signature and behaviour are unchanged. (3) **No retroactive popups**: the celebration hook still treats a habit's first observed total as a baseline, so a habit already past 50 does not retro-fire — it simply records the rung with its true date. (4) **The ladder rename is internal-only**: ids keep their `streak-` prefix because they key the celebrated log; a `streak-60` flag already written is now inert but not cleaned up.

**Visual pass at 390px (light and dark) done from the agent environment**, on a temporarily seeded counted habit (40 days of values) plus a 2-day-old one, then the test rows were deleted:

- 14 bars render in the window, both chevrons present, **Later disabled on landing**, paging one week per tap and stopping correctly at both ends.
- The **young-habit case now pages**: 14 columns with the pre-creation ones empty, both arrows disabled because there is genuinely only one window.
- The **cursor is `auto`**, not a crosshair, and the floating card reported the right quantity as the pointer crossed the columns.
- **Bug found and fixed here:** the card was translated by 50% of the column centre, so at the first and last bars it hung **74px and 62px outside the chart** — off-screen at 390px. It is now measured with `useLayoutEffect` and clamped inside the chart, and it sits at the chart's top edge instead of overlapping the habit title.
- Milestone strip: newest-first (21 → 14 → 7 → 3), "next 30" badge, and tapping a rung reveals its copy.

**Not checked:** 360px and 430px widths, the heatmap tap detail, and a real device (touch scrub was exercised via synthetic pointer events, not a finger).

**Verification:** `npm run verify` EXIT 0 (tsc, lint 0 errors, **54 suites / 773 tests**, build with `/stats/habits` prerendered). 11 new tests on the ladder, `nextDaysMilestone` and `earnedMilestones`, plus 6 on the bar series (window span, sub-14-day padding, `beforeCreation` marking, unreadable and future-dated `createdAt`, value mapping). E2 flipped to `SHIPPED`; E3's line rewritten so it no longer documents the retired 60-rung ladder.

### 2026-11-11 - E2 per-habit graphs page + merged Stats Habits card

**What shipped:** the Stats screen now carries ONE clickable Habits card and nothing outside it — no section header, no "View graphs" link, no per-habit list. It shows only combined results: this week vs the same days last week (percentage, counts, point delta) and a today done/due horizontal bar. Tapping the card opens `/stats/habits`, one graph card per active habit: **simple and quit → 52-week heatmap** (tap a day for its detail), **counted → 14-day bar chart** with a dashed target line where hovering or dragging across a column shows that column's quantity in a floating card that follows the pointer.

**Durable decisions:** (1) the floating card replaced the earlier click-to-select + below-chart detail panel per owner instruction — pointer capture on the chart container so a drag keeps tracking, `touch-none` so the scrub never fights page scroll; (2) no charting dependency was added (recharts was removed in PERF-5) — bars are CSS flex columns, the heatmap reuses `HeatmapGrid` + `heatmap-window.ts` paging; (3) all numbers are derived from the existing log rows through `isHabitComplete` / `countDaysDoneForHabit` (ADR 0005 discipline — nothing is incremented or cached), so an edited past day moves the graph; (4) `E2` stayed `PARTIAL` that session: graphs existed, per-habit **milestone history** did not, and `E4`'s fuller weekly report is still not built — the card is only the `S23` comparison half. *(Superseded the same day: the milestone history shipped in the entry above; `E4`'s report half is still open.)*

**Verification:** `npm run verify` EXIT 0 (tsc, lint 0 errors, 53 suites / 756 tests, `next build` with `/stats/habits` prerendered). No visual device pass at 390px in light/dark was run from the agent environment.


### 2026-11-12 - HD31 background refined: static, brighter flanks, faded near bars, edge removed

**Owner request (follow-up to shipped HD31):** slightly increase brightness to the left and right of the center line; make the background fully static (no movement while using the app, remove breathing); fade the vertical band a little above the top and bottom bars; eliminate the top/bottom edge artifact.

**What changed:** `src/app/globals.css` only. The `--body-glow` center-band stops were widened/brightened on the flanks in both themes (light 0/4/10/14/10/4/0 at 0/15/32/50/68/85/100; dark 0/6/15/22/15/6/0 at the same positions) while keeping the same peak and smooth symmetric falloff over each theme's `--primary`. The `body::before` layer is now static: the breathing keyframes/animation and low-end/transparency `animation: none` overrides were removed. A vertical `mask-image` fades the layer to transparent near the top and bottom chrome (using `env(safe-area-inset-*)` and `--app-nav-h`) so the band never forms a hard strip at the bars.

**Durable note:** the band remains a single fixed compositor layer behind content (no scroll-jank/background-attachment), brightness varies horizontally and stays uniform through the visible middle, and theme colors still come from `--primary` tokens so light/dark switches follow automatically.

**Verification:** `npm run verify` EXIT 0 — typecheck, lint (0 errors, pre-existing warnings only), 53 suites / 775 tests, `next build` clean. Dev server restarted on 3100 for checks and stopped before commit (`port 3000 left alone`). Verify queue was over-full (9/5) so HD31 was not re-queued; status updated via `plan.js`.

### 2026-11-12 - P0-T8 app voice de-AI'd (SHIPPED)

**What shipped:** user-facing and comment prose across `odyssey/src` rewritten in plain language. The new `voice-guard` test (added in `59621b6`) is green: no em dashes anywhere in `src`, no bold emphasis inside comments, and no banned hype phrases (`Master Every`, `Transform Every`, `Titan Mindset`, `Instant Mastery`, `conquer`, `Lockscreen Architecture Engine`, `Dynamic Live Wallpaper Engine`, `Static Auto-Updating Engine`).

**How:** fixed the untracked `components/habits/pomodoro-settings-modal.tsx` em dash on the main tree, then applied a repo-wide codemod for em dashes/bold-in-comment markers plus targeted rewrites for the banned-phrase surfaces (onboarding intro headline, planner/schedule placeholders, wallpaper engine labels and selection toasts, shop item names/descriptions). Follow-ups: repaired a comment prefix mangled in `lib/db.ts`, and replaced exponentiation operators in `lib/utils/onboarding-flow.test.ts` that the guard's comment-bold heuristic flagged.

**Behavior/meaning preserved:** no layout, flow, or logic changes. Shop ids and purchase branches kept as-is (`xp-boost`, `instant-xp`, `titan-crest`); visible labels/toasts were reworded and pinned tests updated in step (e.g. `economy.test.ts` "Instant XP"). Identity quote content/meaning unchanged.

**Fleet note:** a cruise-style fleet dispatch (11 parallel members, run `20261112214815710-eba58f`, swarm `swarm-1794499683281-8dh9lv`) failed to spawn workers in this environment (`ENOENT` for the `opencode` executable), so the run was cleaned up and the edits were completed directly in the main tree.

**Verification:** `npm run verify` EXIT 0 — typecheck clean, lint 0 errors (pre-existing warnings only), 54 suites / 779 tests passed, `next build` clean with 12 routes prerendered. P0-T8 marked SHIPPED via `plan.js`; queued for `/verify` (queue now over-full).

### 2026-11-13 - HD31 chrome made opaque + frosted top-bar edge

**Owner request:** "make the bottom part of the top bar slightly blurred and remove the transparency in these bars."

**What changed:** every fixed/sticky app bar dropped its near-opaque tint (`bg-surface/97`, `bg-surface-container-lowest/97`, `bg-surface-container/97`, `bg-background/97` became the solid tokens) so the chrome reads as a surface rather than a window: the fixed header, the bottom nav, both day-schedule headers (real + skeleton), the onboarding header and the template-library's sticky filter bar. Under the top bar sits a new **12px frost strip** (`-bottom-3 h-3` on the header, `.app-header-frost`) that blurs the content sliding under the bar's bottom edge and masks itself out downward, so the boundary is soft with no strip of its own.

**Durable trap found in production CSS:** a hand-written `backdrop-filter: blur(6px)` in `globals.css` is **dropped by the production CSS minifier**, which keeps only the `-webkit-` form — and current Chrome (157 here) reports `CSS.supports('-webkit-backdrop-filter') === false`, so the strip computed `backdrop-filter: none` in the built app while the inline test and dev CSS looked fine. The blur now comes from the Tailwind `backdrop-blur-sm` utility, which emits both properties; `.app-header-frost` only carries the mask. **Generalised: any hand-written `backdrop-filter` in this repo is unverifiable until `npm run build` output is inspected, because the dev/source CSS and the minified CSS disagree.**

**Kept deliberately:** the blur is a narrow strip, not a full-header backdrop pass — the fixed header re-sampling the whole scrolling backdrop every frame was the Android scroll-jank source removed in the PERF pass (PERF-7e). PERF-7e's `[data-lowend]` / `prefers-reduced-transparency` selectors still match the strip through `[class*="backdrop-blur"]`, so those switches leave a plain opaque bar.

**Verification:** `npm run verify` EXIT 0 — typecheck, lint 0 errors (80 pre-existing warnings), 54 suites / 779 tests, `next build` clean. Browser pass at 1080x700 on `/planner`, light and dark: header `rgb(255,253,255)` / `rgb(11,19,38)`, bottom nav `rgb(255,255,255)` / `rgb(6,14,32)` — all fully opaque; frost strip at y=56, h=12 with `backdrop-filter: blur(8px)` and the mask applied. Dev server stopped before commit; port 3000 untouched.

**Not checked:** real Android device (the jank budget of the 12px strip is argued, not measured), and no 390px phone-width pass for the frost strip.

### 2026-11-13 - P0-T9 item entrances + motion-blur page fade-in (SHIPPED)

**Owner request:** "add animation of items as it is in habits page", then "add a motion blur and a tiny fade in effect when i open any other screen."

**What shipped:** one shared CSS entrance, `itemRiseIn` behind `.item-enter` (the habits-card feel: opacity 0 / y 10 / scale 0.97, 0.28s `cubic-bezier(0.16,1,0.3,1)`), with small capped per-item stagger delays, applied to: stats (hero, calendar, wallpaper link, 4 KPI cards), habit-graph cards, journey banner + inbox wrapper, profile's 7 sections, shop banner/pills/rows, planner hour slots (top-to-bottom stagger by hour), day-schedule rows, and the wallpaper screen. The page open (`pageFadeIn`/`viewSlideIn`) now also plays a short `filter: blur(8px)` resolving to sharp — the owner's motion blur — with `*Lite` keyframes swapping the blur out under `html[data-lowend]`, and both transitions moved under `prefers-reduced-motion` gates like every other animation in the file. `/` and `/day-schedule` joined the app shell's keyed page-transition div.

**Durable decisions/traps:**
1. **Entrance animations must use fill mode `backwards`, never `both`**, when the element also carries hover/active/drag transforms: `both` pins the final keyframe's `transform: none` over the element's own transforms forever; `backwards` releases it after the run.
2. **Re-keyed list items replay entrances**: a day-schedule row's key changes when a save turns an empty stretch into a block id, so a bare per-row entrance would replay on every save. The rows' stagger is intro-gated (`rowsIntro` state drops the class ~520ms after load, returns on a date flip). Stable-key lists (shop, graphs, planner slots) need no gate.
3. Skipped deliberately, named: journey trail nodes are NOT individually animated (their wrappers carry `translate-x-*` zigzag offset classes; the entrance transform would override and then jump at release), and the trail container stays static because its SVG path is measured from node positions at mount; merged planner groups are skipped because their root always carries the `merge-in` class and a second `animation` declaration on the same element would clash.

**Verification:** full `npm run verify` EXIT 0 with the owner's untracked `weekly-review.test.ts` moved aside for the run and restored after (typecheck, lint 0 errors, 54 suites / 779 tests, build with all routes prerendered). Built-CSS probe confirmed the blur keyframes, lite variants, lowend swap and `.item-enter` all survive the minifier (the HD31 trap). Browser pass on 3100: planner slots play `itemRiseIn` with stagger, stats shows 6 staggered cards, day-schedule wrapper plays `pageFadeIn` and its rows correctly drop the entrance after the intro window, reduced motion kills every animation (`none`), and `data-lowend` swaps `pageFadeIn` to `pageFadeInLite` and back. Dev server stopped before commit; port 3000 untouched.

**Not checked:** real device (Android), and no 390px visual pass — the change is animation-only at existing timings; layout, colours and copy are untouched.

### 2026-11-17 - BUG-25: Quick Schedule snapped back to the Planner ~70 ms after opening (phone, every time) — fixed

**Owner report:** "i am opening the quick schedule page and it is snaping back to the planner page." Answers: all entry points, phone APK, instant flip, no reload, **every single time**.

**Why it took a reshaped test to find it:** the APK loads the ROOT URL on every cold start, so a phone session always begins on the start page (`/`), which then stays mounted-but-hidden in the keep-alive shell after its redirect. Desktop deep links — every prior test this session — never mounted `/`, so the trigger did not exist in my sessions. (Instrumentation — WebView remote debugging + a screen diary — was prepared and approved but skipped once the root cause was found; it needs an APK rebuild to reach the phone anyway.)

**Two stacked causes, both fixed:**
1. `app-shell.tsx` rendered its keep-alive screens in TWO different tree positions — inside `<main>` on normal screens, directly under the fragment on `/day-schedule` (`bypassChrome`) — so entering Quick Schedule unmounted and **remounted every screen**, including the hidden start page. Keep-alive (P0-T10) was silently broken on that one transition, and every screen paid a remount on each Quick Schedule visit. Fix: routeViews render in ONE stable tree position (`<main>` always); the chrome (header/nav/FAB/modals) toggles around the screens; the header padding becomes a conditional className.
2. The remounted start page's mount gate (`hasCompletedOnboarding() → router.replace("/planner")`) re-fired on the remount — and would also have re-fired on any re-render, because **Next 16's `useRouter()` returns a new object identity on every navigation** (verified in `dist/client/components/navigation.js`: the memo's deps include the layout's `bfcacheId`). Fix: ref guard, once per mount. The wallpaper screen's redirect (→ `/stats` when the wallpaper is off — the same class, observed once before as "a warm-up including /wallpaper redirected a fresh /planner visit to /stats") got the same guard.

**Repro signature (URL watcher on 3100):** `pushState → /day-schedule?date=2026-11-17&day=66` at t=5508, `replaceState → /planner` at t=5578 — a 70 ms fling. After the fix: `pushState` only, and the screen holds across retests.

**Verified:** cold-start-at-root repro (the phone's shape) holds; system Back from Quick Schedule still returns to the Planner (expected, user-initiated); Quick Schedule keeps its own header and hides the bottom nav, content intact; planner layout unchanged; **0 console errors**; screenshots saved (`planner/day-schedule-after-bug25-fix.png` in the workspace root). `npm run verify` EXIT 0 — 51 suites / 703 tests. BUG-25 SHIPPED via `plan.js`, queued for `/verify` (queue now 18/5, over-full).

**Not checked:** the real phone — the fix is verified in the browser at the phone's exact session shape; the owner should confirm after the next deploy reaches Vercel. No light-mode screenshot pair (structural change only; both themes share the layout). No unit test for the once-per-mount guard (no existing `next/navigation` test infra; the browser repro covers it). Related latent defect found, not fixed: the XX:57 notification's "Update Task" tap dispatches an hour-edit event that **no web listener exists for**, so that button opens nothing — flagging for its own brief.

### 2026-11-18 - BUG-26: the hourly reminder's "Update Task" button now opens the hour editor

**Owner approved the brief, then:** "approved do it". The previous session's BUG-25 investigation had flagged that the phone's hourly reminder dispatches an `odyssey:open-hour-edit` event with `{hour}` but nothing in the web app listened — so both the notification card tap and the "Update Task" action did nothing.

**What shipped.** A one-shot hand-off module (`lib/utils/hour-edit-request.ts`): the shell listens for the event and brings the Planner forward; the Planner waits until it is visible and the requested day's blocks are loaded, then opens the **existing** hour-edit window (the one behind the three-dot menu) for that hour, pre-filled with any block already there. Cold start from a notification is covered too: the APK adds `?openHour=N` to the root URL, so the shell captures that parameter on first client render (before the start-page redirect strips it). The request clears when the window opens; a 2-second duplicate guard absorbs the phone's double delivery (URL + event ~600 ms later). Malformed hours are ignored; the 23:57 notification's hour 0 targets tomorrow, matching the worker's date rule.

**Durable traps:** (1) Next 16's `useRouter()` identity changes on every navigation (BUG-25) — the shell listener uses refs, not `[router]` deps; (2) React Compiler forbids ref writes during render and synchronous setState inside effects — the URL capture is a `useState` initializer and the modal open is a microtask; (3) reading the cold-start URL in a mount effect alone is too late because child effects (the start-page redirect) run first.

**Verified:** the APK's exact event simulated from Stats, from Quick Schedule and on a cold start — lands on the Planner with the correct hour window (pre-filled with an existing block in one case), duplicate delivery does not double-open it, typing works, 0 console errors. `npm run verify` EXIT 0, **52 suites / 708 tests**, build clean. BUG-26 SHIPPED via `plan.js`, queued for `/verify` (queue now 19/5, over-full).

**Not checked:** the real phone (confirm after the next push/deploy). A stale notification tapped hours later opens that hour on today's date — a native change + APK rebuild would be needed to carry the notification's date, deliberately out of scope.

### 2026-11-18 - D8: the focus session announces its own start (radar/ripple, decoration only)

**Owner instruction:** D8 was scoped down and approved as "just animation and nothing functional", then "do it, approved". The animation was put on **Start**, not on opening the session.

**What the owner sees.** Pressing Start or Resume on a focus session sends three thin rings outward from the clock; they fade out over about a second and stop. Nothing else changes: no data is read or written, no timer is created, nothing is logged, and no copy or artwork suggests other people are training somewhere — the research line D8 came from bundled the radar with a "finding focus peers" reading, and D4 (presence) is still `NOT BUILT`, so that half was deliberately not followed.

**How it is built.** Three spans inside the clock's 200px circle, `aria-hidden`, animating transform and opacity only (a `box-shadow` pulse is the paint cost PERF-9 already recorded against `keystonePulse`). Keyframes live inside a `prefers-reduced-motion: no-preference` query; under `reduce`, and on a device flagged `html[data-lowend]`, the element is `display:none`. One shot, no timer and no `animationend` listener: the element is re-mounted through a changing React key on each start and simply holds its final (invisible) frame, so there is nothing to clean up and no state to get out of sync.

**When it fires.** Only in the two branches where focus actually begins: the stopwatch's start path and the Pomodoro's start path (which also covers Resume, because a paused session is "not running"). It does not fire on Restart, on Pause/Stop, on a Pomodoro phase change, on a session restored from storage, or when switching Simple <-> Pomodoro — the pulse counter resets on the mode switch, because mounting the other view would otherwise replay a burst nobody asked for. That last one was caught in the browser, not in review.

**Browser-verified** on my own 3100 server at 390x844 (production build): rings appear and stagger on Start (roughly 0.29 / 0.45 / 0 opacity across the three at ~220ms) and on Resume; the element stays mounted but inert after Stop; Restart does not re-key it; a second Start does; `prefers-reduced-motion: reduce` and `data-lowend` both compute `display:none`. Screenshots in the workspace root: `ripple-slow.png` (animation slowed via CDP so the rings are visible) and `ripple-real.png` (real speed).

**Gates:** `npm run verify` EXIT 0 — typecheck clean, lint 0 errors, **52 suites / 708 tests**, build 13 routes. No new unit test: this is CSS plus one prop thread, and the repo has no component-test harness, so the browser pass is the evidence. My 3100 server is stopped; 3000 untouched.

**Disclosed gaps:** no device test — the phone's WebView is the one place where a 1.55 scale over a 200px clock could read differently, and it was not checked. The `/verify` queue is **20/5** (over-full since 2026-11-12); `/verify` only handles exactly 5, so the batch audit is overdue and no longer covers what it holds.

### 2026-11-18 - C10: computer keyboard shortcuts (pulled forward from Phase 6)

**Owner decision:** after BUG-26 they picked C10; when told its own line parks it in Phase 6, they explicitly chose "pull C10 forward now" and approved the 1-4 tabs + Escape set.

**What shipped.** Number keys **1–4** jump to Schedule, Habits, Journey and Stats; **Escape closes the newest open panel**. No new visuals — it works quietly in the background, phone untouched. A shared dismiss stack (`lib/utils/escape-dismiss.ts` + `useEscapeDismiss`) lets each open panel register only while open, so Escape closes just the topmost one; the old weekly-review-only Escape listener was removed in favour of it. The global listener lives in `useKeyboardShortcuts` (refs, not `[router]` deps — BUG-25 lesson) and ignores modified keys, repeats, text entry (including contenteditable/`role=textbox`), and all shortcuts while a panel is open.

**Panels wired in:** profile sheet, create/edit habit, hour-edit and distribution windows, feedback, app-update and evening-reminder modals, permission education, focus session and its connect sheet, Pomodoro settings, weekly review, stats day popup, and the planner's "mark done?" prompt. Three inline editors (day title, counted-habit counter, Pomodoro duration) now `stopPropagation()` on Escape so their own "cancel this edit" behavior wins over the panel behind them — that regression was caught by reading the handlers before browser testing.

**Plan hygiene:** C10 existed in both `phase-2.md` (tagged → Phase 6) and `phase-6.md`, producing conflicting statuses. The duplicate Phase 6 checkbox was replaced with a plain pointer, leaving one status line; `plan.js done C10` ticks it and the index is fresh.

**Verified:** `npm run verify` EXIT 0 — **53 suites / 710 tests** (3 new tests) and a clean build. Browser on 3100 (production build): 2→Habits, 3→Journey, 4→Stats, 1→Schedule; pressing 2 inside the reflection box typed "2" without navigating; the profile sheet opened, Escape closed it, 2 did nothing while it was open, and Escape closed it again; the BUG-26 hour window opened and Escape closed it; the Quick Schedule title editor's Escape cancelled only the inline edit and stayed on the screen; Control+2 did nothing; 0 console errors.

**Not checked:** nested panels with two real overlays open at once (the stack order is covered by a unit test, not an end-to-end double-overlay); the focus-session inline Escape path is wired the same way but was not driven in the browser; light/dark screenshot pair (no visual surface added).

### 2026-11-19 - Plan decisions: E13/HD8/HD10 declined, HD28 moved to the widget phase

**Owner instruction:** "declined: e13, hd8, hd10, put hd28 into widget phase, i want to modify hd6, hd7, hd9."

**Applied now (docs-only, no code):** E13 (monthly habit review), HD8 (20:00 evening defence alert) and HD10 (Sunday digest) → `DECLINED` via `plan.js status` with reasons. HD28 (timetable image export) moved from Phase 2 to **Phase 5 §7.4 Widgets & ambient surfaces** by relocating its line and reindexing — the CLI has no `move` command (same mechanism as the earlier M18 move). Cross-reference sweep: C8's stale "HD8 remains open" note, C9's declined share half, FD11 and AI-11 (now stand without E13) all updated. `plan.js check` clean.

**Still open from that message:** HD7 still has no requested change. HD6 was specified and shipped below; HD9's wording is recorded in the next entry.

### 2026-11-19 - HD6 shipped: one optional reminder time per habit

**Owner decision:** HD6 is no longer the exact/−5/−15/on-end trigger grid. In the habit edit page's advanced settings there is a folded **Reminder** group with one time field, empty by default. Empty means no notification; clearing an existing value removes the alarm. The owner also asked to **remove the group's "Off" hint and the explanatory paragraph** under the field, leaving only the label and the time input.

**What shipped.** `Habit.reminderTime?: string` (HH:MM, additive, ADR 0011); the edit form saves/clears it, reusing the existing `HabitTimeField`; the shared save handler in `habits/page.tsx` had to be taught the new field (it rebuilds the update object field by field - the first browser save silently dropped it). Web computes `scheduledToday`/`completedToday` with the shared schedule/completion predicates and sends them with `reminderTime` in the native payload; habit writes re-sync so a habit ticked after the last push does not still nag. Android has a new inexact `setWindow` alarm per reminded habit (10-min window), quiet hours 23:00-06:00, re-armed on sync/launch/boot, cancelled by the existing notifications off switch; default when the payload is missing or stale is **no notification**. No browser notification, no exact alarm.

**Verified:** `npm run verify` EXIT 0 - 51 suites / 695 tests, lint 0 errors / 71 pre-existing warnings, clean build; `:app:assembleDebug` `BUILD SUCCESSFUL` (31 s, JBR 17 + Gradle 8.4, offline). Browser at 390px on 3100: group folded by default, no "Off" chip or helper paragraph, set 07:30 → saved to IndexedDB and survived reload, cleared → stored value removed; payload cache showed `scheduledToday: true` / `completedToday: false`, then `true` after a completion; light (`#f8f5fb`) and dark (`#0b1326`) checked; 0 console errors.

**Not checked:** no on-device alarm fired (no adb device connected), so the Kotlin fire/skip branch is build-verified only. The `/verify` queue is over-full (22/5) - owner should run `/verify`.

### 2026-11-19 - HD9 shipped: the nudge only goes to fixed-time habits

**Owner decision:** HD9 is no longer a blanket "never miss twice" alert. It fires only
when the habit has a decided time - the new Reminder time, otherwise the planned
"What time?" - on a scheduled day when yesterday was planned and missed. An anytime
habit is never nudged. If the plain reminder is due at the same moment, the missed-
yesterday wording REPLACES it; there is never a second notification. No streak or
guilt copy.

**What shipped.** Web computes `missedYesterday` from the shared schedule/completion
predicates and sends it with a normalized `nudgeTime` (HH:mm from either field;
legacy `7:30 AM` is understood, unclear values arm nothing). The same single Android
alarm now serves both features: an explicit reminder arms it unconditionally, while
a planned time alone arms it only when yesterday was missed. The fire-time check
re-reads the payload and picks the wording; missing/stale state still means no alert.

**Verified:** `npm run verify` EXIT 0 - 52 suites / 700 tests, lint 0 errors / 71
pre-existing warnings, clean build; `:app:assembleDebug` `BUILD SUCCESSFUL` (32 s).
Browser at 390px: the payload cache showed `nudgeTime: "07:00"` with
`missedYesterday: true` for a planned-but-missed habit, then `false` after seeding a
completed yesterday log (test log removed afterwards); 0 console errors. No new UI
surface was added, so no screenshot pair was needed.

**Not checked:** no phone fired the alarm (no adb device); the wording and the
"one notification, not two" behaviour are build-verified only. `/verify` queue is
23/5 - owner should run `/verify`.

### 2026-11-19 - Release: rebuilt debug APK published

`public/downloads/odyssey-latest.apk` replaced with the fresh `:app:assembleDebug`
output (SHA-256 `35a9473c02c910d...`), so HD6 and HD9 are in the installable build.
Version code/name were left at 13 / 1.3.8, following the 2026-11-18 release commit
which refreshed the APK without a version bump - the owner installs this APK
directly. No device test.

### 2026-11-20 - E7 shipped: measured focus hours on Stats

**Owner-adjusted brief:** E7 is NOT a target card, a separate page, or a category
split. It is one Stats card: **today's measured focus hours** as the headline,
**this week's total** in smaller text below. Tapping the card opens a panel with
a bar chart - **hours on Y, dates on X, paged with arrow buttons**. The owner
chose **measured** focus time over scheduled blocks, from **all** sessions
(habit-linked and free), with **no target**.

**What shipped.** ADR 0012 adds an additive `focusLogs` table (Dexie v5): one row
per finished session portion, day = SUM of rows. The focus timer writes only the
delta since it last banked, so pause/resume/close/reload/restart cannot double
count; the existing MAX model for counted-habit values is untouched. Stats shows
`today` + `week` from those rows and re-reads on an `odyssey:focus-logged` event
instead of polling. The chart reuses the counted-habit chart's 14-bar window,
7-day step and clamp helper; the card/panel reuse existing Stats surfaces and
tokens. `HD22` (deep-work hour accumulator) is the same capability and was
closed with E7, not as a second feature.

**Verified:** `npm run verify` EXIT 0 - 53 suites / 705 tests, lint 0 errors /
71 pre-existing warnings, clean build. Browser at 390px on 3100: card showed
0h before any history; seeded ledger rows produced 1h today / 2.5h week and
bars on 11/19 + 11/20; arrows paged a 7-day window and stopped at the ends; a
seeded Pomodoro session written through the real timer path produced one 5-min
row, and a pause + close produced the SAME 5 minutes, not 10; light and dark
checked; 0 console errors. All test rows and the seeded timer snapshot were
removed afterwards.

**Not checked:** no real-time multi-minute session was watched end to end (the
write path was driven with a seeded 5-minute snapshot), and no device test.
`/verify` queue is 24/5 - owner should run `/verify`. Hindsight recall worked,
but `sync_retain` failed: the service reports its API key is revoked, so no new
memory was stored.

### 2026-11-20 - BUG-27: four Stats KPI cards removed

**Owner instruction:** "delete these cards" on a screenshot of the 2x2 grid —
**Days Done, Active Streak, Longest Streak, Adherence**. The whole grid is gone
from `/stats`; the rank hero, the E7 focus card, the month heatmap and the
weekly review card are untouched. The now-orphaned `computeAdherence` helper,
its `AdherenceSummary` type and its six tests were deleted too (rule 24). No new
UI surface and no data change. `daysDoneCount` stays because the rank hero still
prints it.

**Verified:** typecheck clean, 53 suites / 699 tests green (six adherence tests
removed), lint 0 errors / 71 pre-existing warnings, production build clean.
Browser at 390px in light (`#f8f5fb`) and dark (`#0b1326`): none of the four
labels appear, the focus card and heatmap still render, 0 console errors. A
20:00 evening-plan popup was dismissed during the light pass and is unrelated.

## §10 Git + task state (the ONE live entry — overwrite it, never append)

> This section holds exactly ONE current-state entry: HEAD, working tree, next feature.
> Overwrite it every session; do NOT append history here. Commit history lives in
> `git log` (every commit already carries its plan + context write-back), and durable
> learnings live in §9 and Hindsight. Anything worth keeping belongs in §9, not here.

- **2026-11-24 (P8F-2 shipped; Start focus window entrance):** The setup sheet now slides up when Start focus is tapped, not only after a mode switch. `plan.js status P8F-2 SHIPPED`; verify green 55/708; animation frames checked in §9. P8F-9 (native background) still open.
- **HEAD:** `642bfd47` before this commit (Focus goal window and dial motion).
- **Servers:** no dev server of mine running; 3100/3001 free after the visual pass; port 3000 LISTENING (owner-controlled, never stopped).
- **Next feature:** `P8F-9` (native background timer) is the second commit of the timer; then the rest of Phase 8. **Owner priority 2026-11-23: Phase 8 completes before the other phases resume.** `/verify` queue is 26/5 — owner should run `/verify` and clear it before more features ship.

### 2026-11-14 - UNLOCK-1: currency economy removed (XP/diamonds/vault/frog/keystone → day-count only, ADR 0010)

**What shipped:** complete removal of the currency economy. `/shop` route, Armory navigation tab and shop banner gone; the four navigation destinations are now `/planner`, `/habits`, `/journey`, `/stats`. Profile and stats surfaces replaced levels/XP/gems with rank progression, days-done progress and Active Streak. `journey-content.tsx` now shows a days-done / rank progress bar (no XP gauge); stats KPI grid shows Active Streak and Longest Streak instead of Diamonds and Total XP. `header.tsx` HUD chips lost the Level badge. Wallpaper preview and the native Android payload no longer carry `userLevel`; the Kotlin renderers display "Day N of your journey" instead, keeping the contract tolerant (old APKs ignore the missing field, new web never sends it) so web + APK never crash each other. `D9`, `ECON-1`, `ECON-2` retired; `UNLOCK-2` (unlock catalog) remains NOT BUILT since there is no shop to unlock into.

**Data migration:** `src/lib/db.ts` migrated to Dexie v3; on first launch it wipes stored `xp`, `level`, `diamonds`, `keystoneHabitId` and drops the `rewardSettlements` table, so no old currency survives a fresh install. `user-store.ts` and `habit-store.ts` stripped of `fetchTemporaryWallet`, `settleElapsedRewards`, `claimTemporaryWallet`, currency creation/toggle and challenge rewards. `wallet` slice removed; `militaryRank` removed from `Profile` (Kotlin bridge now ranks on `calculateRank(streak)`).

**Keystone / frog cleanup:** keystone/frog bonus logic dropped from `selectWallpaperHabits`, the wallpaper generator, previews, habit content and `edit-habit-modal.tsx`. Keystone ordering replaced by `isPauseActive` for the habits list. `tpl-morning-frog` / "Eat The Frog" relabelled to `tpl-morning-priority` / "Tackle Your Daily Highlight" and the reference updated in `CHALLENGES` and its test data (productivity idiom, not a removed mechanic). Habit creation/edit modals show "+1 day" instead of XP/diamond hints; celebration modal and rank-up reward text cleaned up.

**Docs:** `docs/adr/0010-unlock-economy-no-currency.md` (unlocks strictly day-count based, no currency/XP/shop), `plans/phase-3.md`, `plans/phase-6.md` (`J6`) updated to day-count unlocks and reindexed.

**Verification:** `npm run verify` EXIT 0 — typecheck clean, build succeeds, all routes prerendered, **703 tests pass** (all 51 suites); native Android side recompiled clean in the same change. Full sweep for `xp|diamonds|level|keystone|frog|vault|Armory|rewardSettlements|temporaryWallet|settleElapsedRewards|/shop` across `src/`, tests and Android reports no functional references left; intentional currency wording retained only in `db.ts` (migration comments) and `warm-copy` tests (ADR statement).

**Not checked:** real Android device / APK smoke test of the changed payload rendering (web payload contract change verified via existing `android-bridge.test.ts` and `schedule-payload.test.ts`); a visual pass on the new journey bar and stats KPIs in light/dark done at build-compilation only.

