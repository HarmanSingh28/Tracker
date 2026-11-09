# CONTEXT.md Ã¢â‚¬â€ odyssey (Habit Tracker): everything an agent needs

> **Read this file FIRST, before `main_plan.md`, before any code.**
> This is the onboarding brain-dump: product, stack, repo layout, governing
> docs, data model, engineering rules, workflow, environment, people, history,
> gotchas, and the live task state.
>
> It exists so a new agent (or a new session) never has to be prompted for
> context and never has to rediscover it. Section **Ã‚Â§0** is the protocol that
> makes it self-maintaining.
>
> **Precedence:** if this file disagrees with the code, **the code is right** Ã¢â‚¬â€
> fix this file in the same commit. If it disagrees with `main_plan.md` on
> feature order or status, `main_plan.md` wins. This file never holds feature
> status; it points at it.

---

## 0. HOW TO USE THIS FILE (the mechanism)

### 0.1 At the start of every session Ã¢â‚¬â€ read, don't ask

```
1. context.md          <- this file. Everything below follows from it.
2. main_plan.md        <- feature order, phase, STATUS (authoritative)
3. the cited src: spec <- read the full paragraph before coding
```

Read Ã‚Â§11 (Rules) before you write anything. It is short and it is binding.

**Do not ask the owner to repeat what is written here.** If something is
missing, that is a bug in this file Ã¢â‚¬â€ add it, do not request it again.

### 0.2 At the end of every session Ã¢â‚¬â€ write back before you commit

`context.md` is only worth reading if it is kept true. Before your commit:

| What changed | Update here |
|---|---|
| Shipped a feature | Ã‚Â§9 Session Log (new entry) + Ã‚Â§1 if user-visible |
| Learned a non-obvious constraint / bug + real fix | Ã‚Â§9 Session Log, and Ã‚Â§11 if it is a permanent rule |
| A fact below is wrong | Fix it in place, same commit. Never leave a known-wrong line |
### 2026-11-09 - B series closed: B11 and B12 marked DECLINED by owner decision

- B11 (habit stacking "After A, do B" + temptation bundles): changed from DEFERRED to DECLINED — by owner decision 2026-11-09, need not to work on. Do not re-open without a fresh owner instruction.
- B12 (flexible habits, rollover, hardening window): changed from NOT BUILT to DECLINED — by owner decision 2026-11-09, need not to work on. Do not re-open without a fresh owner instruction.
- All other B series items are already SHIPPED, DECLINED, or PARTIAL with prior owner decisions.

### 2026-11-01 - C2 (Duration sizing + drag/reschedule + edit modal) shipped

- What: readable duration picker (start hour + length, 1-24h) in the Plan Time Slot modal, default 1 hour (fill it hour wise). Save now merges adjacent same-title (case-insensitive) + same-category plans into one block with merged time. Drag/move/drop occupancy now treats every hour a multi-hour plan covers as occupied, so drops displace instead of silently overlapping wrap/multi-hour blocks.
- New files: src/components/planner/time-range-picker.tsx, src/lib/utils/planner-block-time.ts (+ .test.ts, 15 tests).
- Touched: src/components/planner/edit-hour-modal.tsx (picker wired in, removed read-only time chip), src/components/planner/planner-content.tsx (merge on save + findOccupantAtHour in move/drop paths).
- Skipped (named per rule 23): bottom-edge drag-resize of an existing block - the picker + auto-merge cover the spec demand; say if wanted. Minute-level granularity not added (whole-hour grid throughout). Drag-merge on drop not added (merge only on save). Partial overlaps beyond touching left to existing displacement. Absorbed neighbour loses its status/tag (survivor wins).
- Verification: tsc 0 errors, vitest 672 pass (48 suites), lint 0 errors (80 pre-existing warnings). Visual probe not completed - headless dev/prod server friction (HMR WebSocket, partial build). Logic verified by 15 unit tests on the pure merge/occupancy helpers.
- main_plan.md C2 line updated to SHIPPED.

| Working tree state, HEAD, next feature | Ã‚Â§10 Git + task state |
| Env/tooling surprise (shell, ports, gates) | Ã‚Â§7 Environment |

Rules for the write-back:

- **Update in the same commit as the code.** Context is not a follow-up task.
- **Facts only, no narration.** "The Kotlin daemon cannot start on JDK 25 Ã¢â‚¬â€ compile
  in-process" beats a story about the failure.
- **No secrets, no API keys, no PII.** `.env` holds keys; never copy them here.
- **Delete what became false.** Do not accumulate a changelog of corrections.
- **Verify before writing.** Every line in this file was read out of the code,
  not recalled. If you did not check it, do not assert it.

### 0.3 What belongs here vs `main_plan.md`

| | `context.md` (this file) | `main_plan.md` |
|---|---|---|
| Purpose | Fast orientation + durable learnings | Order, priority, **status** |
| Read cost | One file, ~5 min | 800+ lines |
| Changes | Every session | Only when a feature ships |
| Feature status | **Never** Ã¢â‚¬â€ points at `main_plan.md` | Canonical |

Status lives in `main_plan.md` and nowhere else (rule C10).

---

## 1. PRODUCT IDENTITY

**odyssey** is a mobile-first habit, schedule, focus, and personal-progress app
built around a **live Android wallpaper** Ã¢â‚¬â€ the phone wallpaper surfaces the
user's plan and progress on every unlock, while the app remains the place to
plan, edit, and review. Combines: day planner, habit formation/tracking,
gamified progression (XP, ranks, shop, avatar, optional social), and focus
tools. Strongest market position per research: schedule + habits + focus + RPG
progression + live wallpaper, where competitors cover only one or two.

**Product promise:** "Help me see what matters now, make starting easy, and
recover kindly when the day does not go to plan."

**Product/UI principles** (MASTER_TODO_REVISED Ã‚Â§1): glanceability first; one
simple default with depth on demand; warm and respectful, never shaming missed
days (strict accountability is opt-in); tangible progress; mobile-first narrow
layouts; user control over AI (recommends, explains; never silently alters);
explain local-first privacy clearly.

**Positioning note** (`video_analysis_shuomi`): the owner explicitly does not
want Notion/Obsidian complexity Ã¢â‚¬â€ a focused, non-overwhelming tool.

**Release state:** v1.3.6, `versionCode` 11 (`odyssey/version.json` Ã¢â‚¬â€ the
single source; `android/app/build.gradle` parses it, do not hardcode a version
there). Live on Vercel, APK at `/downloads/odyssey-latest.apk`.

---

## 2. TECH STACK (from `odyssey/package.json` Ã¢â‚¬â€ exact)

| Layer | Choice |
|---|---|
| Framework | Next.js **16.3.5** (NOT 14 Ã¢â‚¬â€ `PHASE_0_AUDIT_REPORT.md` says 14; that is a documented factual error), App Router, React 19.2.8 |
| UI | Tailwind CSS v4 via `@tailwindcss/postcss`; `lucide-react`, `framer-motion` 13.2.0, `tw-animate-css`, `@base-ui/react`, `shadcn` 4.21 |
| State | Zustand 5 Ã¢â‚¬â€ **6** stores, see Ã‚Â§5 |
| Data | Dexie 4 (`dexie-react-hooks`) `OdysseyDB`, **7 tables** (Dexie `version(2)`), compound indexes, UTC timestamps; `fake-indexeddb` in tests |
| Dates | `date-fns` 4; `react-day-picker` 10. Habit dates are `YYYY-MM-DD` **local** strings |
| Charts | recharts 3 |
| IDs | `uuid` 14 |
| Native | Kotlin (6 `.kt` files), Live Wallpaper Service, hourly + boot workers, cadence notifications, in-place APK updater via FileProvider, **34 bridge methods** |
| Tests | Vitest 3 (`environment: "node"`, no jsdom Ã¢â‚¬â€ Ã‚Â§7), coverage-v8 |
| Lint | ESLint 9 + eslint-config-next 16.3.5, plus 6 custom odyssey guard rails (Ã‚Â§7) |
| TS | TypeScript 5, `tsc --noEmit` |
| Scripts | `dev` / `build` / `start` / `lint` / `typecheck` / `test`=`vitest run` / `test:watch` |

**Never add a dependency without checking this table first.** The reuse order
is: existing repo code Ã¢â€ â€™ standard library Ã¢â€ â€™ already-installed dependency Ã¢â€ â€™
new package last (Ponytail rule, `.clinerules` Ã‚Â§2).

### Where to run commands

The app is `odyssey/`. **`npm run dev` from the workspace root (`C:\PROJECTS`)
works** Ã¢â‚¬â€ a root `package.json` delegates every script into `odyssey/` via
`npm --prefix odyssey run <script>`. It installs nothing and has no
`node_modules`, so there is no second install to drift out of sync.

Run scripts from either location; both work. Prefer `odyssey/` when you need
`node_modules` resolution or relative paths to resolve naturally. Do **not** add
a `workspaces` field to the root `package.json` Ã¢â‚¬â€ the app is not set up for
workspace hoisting, and declaring one would move dependency resolution out of
`odyssey/node_modules` and break the install.

---

## 3. ROUTES (9, all shipped Ã¢â‚¬â€ `main_plan.md` Ã‚Â§2.1)

| Route | Purpose |
|---|---|
| `/` | **The first-run flow** (`A1`/`XL14`/`A2`): intro Ã¢â€ â€™ circadian preview Ã¢â€ â€™ welcome + add habit Ã¢â€ â€™ your habits Ã¢â€ â€™ **basics (`A2`: plan an hour / tick the habit)** Ã¢â€ â€™ Day 1 commitment hold. **Six** steps. One way in; hands off to `/planner` |
| `/habits` | Habit CRUD, categories, streaks, per-habit flame, completion toggle; create/edit modals; date strip, month calendar, heatmaps |
| `/planner` | 24h visual timeline, duration distribution, drag/reschedule, edit-hour modal, live hour marker, infinite date strip, completion-fraction header, clean-slate empty state |
| `/journey` | Scrollable day map, SVG bÃƒÂ©zier curves, dynamic past/future counts, today-in-view, 9 ranks |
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
  the flag is re-onboarded and would meet their own habits again on step 3 Ã¢â‚¬â€
  which is why that step tracks the ids *this flow* created instead of reading
  the store.
- **`addHabit` needs a `userId`.** The flow awaits `getOrCreateUser()` on mount.
  Without it the first habit fails to write silently and step 3 looks empty for
  no visible reason.

`/profile` is correctly excluded from bottom-nav as a dead route (CONS-3
SHIPPED).

---

## 4. DATA MODEL Ã¢â‚¬â€ `src/lib/db.ts` IS THE CANONICAL SCHEMA

Rule (AGENTS.md #2, `main_plan.md` C9): the live `db.ts` is the schema.
`MASTER_TODO_REVISED.md Ã‚Â§20.1` proposes a *different* `Habit` shape (`title`
vs `name`, `streakCurrent` vs `currentStreak`) Ã¢â‚¬â€ an **unapproved** proposal.
Never adopt it wholesale. New fields are additive migrations; deviations need
an ADR in `docs/adr/`.

Dexie `OdysseyDB`, **`version(2)`**, **7 tables** Ã¢â‚¬â€ `profiles`, `scheduleBlocks`, `habits`, `habitLogs`, `weeklyReports`, `inboxItems`, and `rewardSettlements`:

| Table | Fields |
|---|---|
| `profiles` | identity + `xp`/`level`/`diamonds`/`streak`/`highestStreak`/`militaryRank`/`integrityScore`/`unlockedBadges`/`equippedItems`/`equippedTheme`/`equippedMascot`/`equippedSound`/`notificationsEnabled` |
| `scheduleBlocks` | `date` (`YYYY-MM-DD`), `startTime`/`endTime` (`HH:mm`), `title`, canonical `category`, `energyLevel?` (`high`/`medium`/`low`), `status` (`pending`/`completed`/`missed`/`pivoted`), `missReason?`, `completedAt?`, `isCommitted` |
| `habits` | `name`, `icon`, `category`, `period?` (morning/afternoon/evening), `timeOfDay?`, `frequency` (daily/weekly), `targetDaysPerWeek?`, `targetDays?` (1=Mon..7=Sun), `currentStreak`, `longestStreak`, `totalCompletions`, `archivedAt?` |
| `habitLogs` | `habitId` + `date` + `completed` (compound) |
| `weeklyReports` | `weekStart`/`weekEnd`, `totalScheduledHours`/`totalCompletedHours`, `completionRate`, `topCategory`, `mostProductiveHour`, `streakAtWeekEnd`, `diamondsEarned`, `xpEarned`, `categoryBreakdown` |
| `inboxItems` | `title`, `timeHorizon` (`today`/`this_week`/`someday`), `estimatedMinutes?`, `priority?`, `category?` |

Indexes are declared in the same `.stores({...})` block (`db.ts:206`) Ã¢â‚¬â€ several are
compound, e.g. `profiles: 'id, userId, Ã¢â‚¬Â¦'`, `habitLogs: 'habitId, date, [habitId+date]'`,
`weeklyReports: 'id, userId, weekStart, [userId+weekStart]'`.

Canonical categories are **Title Case** (`SCHEDULE_CATEGORIES`, `HABIT_CATEGORIES`
const arrays in `db.ts:48`/`db.ts:67`):

- Schedule: Work / Study / Health / Sleep / Leisure / Admin / Habits / Buffer
- Habits: Health / Mindfulness / Learning / Productivity / Social / Growth

`normalizeCategory()` (`db.ts:85`) maps any legacy spelling onto the canonical
one, case-insensitively, and **preserves unrecognised values** rather than
dropping them. Colour mapping is still defined **4Ãƒâ€”** across the app Ã¢â‚¬â€ that is
BUG-1 / CONS-1, tracked in Phase 5 Ã‚Â§7.2.

**P0-T3 remains `PARTIAL`**: the helper is shared, but the type union is still
dual-case Ã¢â‚¬â€ `ScheduleBlock.category:102` and `Habit.category:117` are both
`Category | (string & {})`, which accepts any string and so defeats the point of
the union Ã¢â‚¬â€ and `habit-colors.ts` still carries ~50 colour aliases.

**The `version(1)` `.stores({...})` map is at `db.ts:206`, and `version(2)` adds `rewardSettlements` at `db.ts:220`** (ADR 0002 Ã¢â‚¬â€ a new table only, no existing table modified, so `up()` has nothing to do).

---

## 5. STORES (Zustand) AND STATE FLOW

```
db.ts (Dexie/IndexedDB) Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€“Âº stores (Zustand) Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€“Âº components Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€“Âº UI
                Ã¢â€“Â²                        Ã¢â€â€š
                Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ habit-cache.ts Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€Ëœ (localStorage mirror, last-known-good)
```

Stores live in `src/lib/stores/` (**6** stores Ã¢â‚¬â€ the 7th file there is `wallpaper-toggle-store.test.ts`):

| Store | Role |
|---|---|
| `habit-store.ts` | `habits[]`, `todayLogs` (habitIdÃ¢â€ â€™HabitLog), `historyLogs` (habitIdÃ¢â€ â€™dateÃ¢â€ â€™bool), `todayLogsDate`, `loadedUserId`, **`loading` starts TRUE**, `temporaryWallet`. Actions: `hydrateFromCache`, `fetchHabits`, `fetchTemporaryWallet`, `claimTemporaryWallet`, `add/update/toggle/deleteHabit`, `clearAllHabits`. `XP_PER_COMPLETION = 15` (line 13), `DIAMONDS_PER_COMPLETION` Ã¢â‚¬â€ **named constants per ADR 0001 Ã‚Â§7, never inline** |
| `user-store.ts` | profile + wallet + shop + rank in **one** store (33 edges Ã¢â‚¬â€ debt **D2 OPEN**, split is ECON-1, Phase 3) |
| `schedule-store.ts` | schedule blocks |
| `theme-store.ts` | light/dark/system + anti-FOUC inline script in `layout.tsx`, reads `odyssey_theme_mode` |
| `wallpaper-store.ts` | wallpaper state |
| `wallpaper-toggle-store.ts` | **answers the battery question in code**: sets native `wallpaper_enabled=false`, stops the 30 FPS loop, cancels the hourly alarm |

**Enforced boundaries** (`eslint.config.mjs`) Ã¢â‚¬â€ bypassing these is a lint error,
not a style preference:

- `odyssey/storage-boundary` Ã¢â‚¬â€ all `localStorage` access goes through
  `src/lib/utils/logger.ts` (`readString`/`readJson`/`readBool`/`readNumber`/
  `writeString`/`writeJson`/`remove`/`has`, plus `logWarn`/`logError`). 85
  direct call sites were removed in P8.
- `odyssey/bridge-boundary` Ã¢â‚¬â€ all native access goes through
  `src/lib/utils/android-bridge.ts` (`nativeBridge()`/`hasNative()`/
  `callNative()`/`callNativeBool()`). Never touch `window.OdysseyAndroid`,
  `window.Android` or `window.AndroidWallpaper` directly Ã¢â‚¬â€ 59 duplicated
  blocks were removed in P8.

**Known wart (D5 OPEN):** planner/journey/stats bypass Zustand and read `db`
directly. Two data-access styles coexist. Not to be fixed opportunistically.

### Reward economy (ADR 0001, Accepted 2026-10-03 Ã¢â‚¬â€ READ BEFORE TOUCHING REWARDS)

Two balances: the **Temporary Wallet** (pending, derived, recomputed from
`habitLogs` on every fetch Ã¢â‚¬â€ never stored) and **Profile XP** (`user.xp`,
mutable only via an explicit claim).

Lifecycle: a habit completed on day D Ã¢â€ â€™ if D is today it shows as
accrued-today and is **not** claimable Ã¢â€ â€™ once D is past, unclaimed, and the
habit was due on D, it sits in `unclaimedDays` at `completions Ãƒâ€” 15` XP Ã¢â€ â€™ the
user taps Claim Ã¢â€ â€™ XP + diamonds move to the profile and D is marked claimed.

**EARN rule:** a habit must be **scheduled for D AND completed on D** Ã¢â‚¬â€ neither
alone suffices. Fixed in `67c8c5b`, uses `isHabitScheduledOnDate()` from
`habit-colors.ts`.

Open defects: claim record lives in localStorage not the DB (7.1); payout is
written before the claim record (7.2); streak inflated by days claimed (7.4);
`Math.max(1, Ã¢â‚¬Â¦)` advances the streak on an empty claim (7.5). `calculateRank()`
derives rank purely from streak and ignores its `efficiency` param. Level curve
is flat: `floor(xp / 500) + 1`; the researched `100 Ãƒâ€” L^1.5` curve is **DEFERRED**
to v2.0 (ECON-2, contradiction C3).

### Pure-logic modules Ã¢â‚¬â€ the only unit-testable surface

- `src/lib/utils/habit-progress.ts` Ã¢â‚¬â€ `getDayHabitProgress()` (scheduled/
  completed/eligible counts; the denominator falls back to `eligible` on rest
  days; `percent` is **null, not 0**, on an empty day so the UI can say
  "nothing scheduled" instead of a confident false 0%; `isAllCompleted` requires
  a non-empty day), `isHabitCompletedOnDate()` (today read from **both**
  `todayLogs` and `historyLogs` so pre-midnight completions survive rollover),
  `getHeaderSlotKeys()` (namespaced `icon:`/`label:` keys Ã¢â‚¬â€ see Ã‚Â§9).
- `src/lib/utils/habit-colors.ts` Ã¢â‚¬â€ `getHabitScheduledDays()`,
  `isHabitScheduledOnDate()`, `getHabitColor()`, `getLocalTodayStr()`.
  ~50 colour aliases remain (10.11).
- `src/lib/utils/gamification.ts` Ã¢â‚¬â€ `calculateRank()`, `getRankInfo()`,
  `getNextRank()`; 9 ranks, Beginner Ã¢â€ â€™ Legend.
- `src/lib/utils/planner-empty-state.ts` Ã¢â‚¬â€ `shouldShowPlannerEmptyState()`
  (M3): loading is checked first and short-circuits, so a screen that reads the
  DB directly can never assert "this day is blank" during the read window.
- `src/lib/utils/day-status.ts` Ã¢â‚¬â€ 18-hour fully-filled-day rule for block `status`.
- `src/lib/utils/journey.ts` Ã¢â‚¬â€ `getJourneyDayNumber()`, `getDateForJourneyDay()`.
- `src/lib/utils/wallpaper-generator.ts` Ã¢â‚¬â€ canvas render + `build24HourlyBlocks()`.
- `src/lib/utils/confetti.ts` Ã¢â‚¬â€ `triggerStreaksConfetti()`.
- `src/lib/habit-cache.ts` Ã¢â‚¬â€ localStorage mirror (read/write/clear per user).
- `src/lib/seed.ts` Ã¢â‚¬â€ `resetAllDataToZero()` only. **`seedInitialData()` was removed 2026-10-15** (`P0-T7`, debt **D8** closed): it was an empty function awaited from 3 call sites, so removing it changed nothing observable but took the codebase off a file that exported a no-op as if it did work.
- Category helpers live in `db.ts` itself (`normalizeCategory`, `SCHEDULE_CATEGORIES`,
  `HABIT_CATEGORIES`) and are tested by `src/lib/categories.test.ts`. **There is no
  `src/lib/categories.ts`** Ã¢â‚¬â€ an earlier version of this file listed one; the test imports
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

- **`main_plan.md`** (~824 lines): Ã‚Â§0 how-to-use + status legend
  (SHIPPED/PARTIAL/NOT BUILT/BLOCKED/GATED/DEFERRED/NOT APPROVED); Ã‚Â§1 binding
  10-step agent workflow (Step 9b adds the `context.md` write-back) +
  Definition of Done; Ã‚Â§2 verified baseline (Ã‚Â§2.1
  shipped table, Ã‚Â§2.2 debt register D1Ã¢â‚¬â€œD9 Ã¢â‚¬â€ D4 and D7 marked **Fixed**);
  Ã‚Â§Ã‚Â§3Ã¢â‚¬â€œ9 the 7 phases with `src:`
  citations and `also:` cross-refs on every line; Ã‚Â§10 contradictions C1Ã¢â‚¬â€œC10;
  Ã‚Â§11 source index; Ã‚Â§12 changelog.
- **`DEVELOPMENT_PLAN.md`**: Ã‚Â§0 why it exists (Market Research is ~300 KB of
  overlapping, contradictory passes Ã¢â‚¬â€ this doc is the decision layer); Ã‚Â§1
  authority map; Ã‚Â§2 conflict answer key (ID collisions; `MASTER_TODO_REVISED`
  wins; schema conflict; phase-order conflict); Ã‚Â§3 baseline reconciliation;
  Ã‚Â§4 P0Ã¢â‚¬â€œP8 with machine-verifiable exit gates; Ã‚Â§5 UI/UX rules; Ã‚Â§6 workflow
  rules (6.1 one-feature-per-commit, 6.2 no half-finished uncommitted work,
  6.6 the 7-step change protocol); Ã‚Â§7 risk register R1Ã¢â‚¬â€œR12.
- **`AGENTS.md`** (repo `odyssey/`): the Next.js-16 agent-rules block
  (auto-regenerated by `next dev` Ã¢â‚¬â€ committing it keeps the tree clean) + the
  10 non-negotiables + FEATURE_WORKFLOW pointer + Hindsight memory rules.
  This is the file every agent auto-loads; it now points at this file.
- **`CLAUDE.md`**: a one-line `@AGENTS.md` include.
- **`FEATURE_WORKFLOW.md`**: BEFORE (brief in app terms, no code/jargon, 7
  sections, approval gate) Ã¢â€ â€™ DURING (one feature, verification matrix) Ã¢â€ â€™ AFTER
  (plain-language report, honest about visibility, commit, STOP).
- **`.clinerules`** (workspace **parent**, `C:\PROJECTS`): Ã‚Â§0 source of truth,
  Ã‚Â§1 Graphify-first search, Ã‚Â§2 Ponytail reuse hierarchy, Ã‚Â§3 plan-first surgical
  execution, Ã‚Â§4 UI standards, Ã‚Â§5 pre-commit review.
- **`docs/adr/0001-reward-economy.md`**: the reward spec (see Ã‚Â§5).
- **`docs/HINDSIGHT.md`** (repo parent `C:\PROJECTS`): Hindsight server setup.
- **`FEATURES.md`**: supplementary register. **Status has MOVED to
  `main_plan.md`** (C10). Its NEXT UP table and the P8 cleanup-campaign record
  are still useful; its status columns are not.
- **`inefficiencies.md`** (repo `odyssey/`): the audit whose findings became the
  P8 guard rails.

### The phases (`main_plan.md` order Ã¢â‚¬â€ overrides all other phase numbering, C1)

1. **Small things, polish, micro-interactions, stabilise** Ã¢â‚¬â€ M1Ã¢â‚¬â€œM18 micro,
   S1Ã¢â‚¬â€œS25 tier-2, CONS-1Ã¢â‚¬â€œ3 cross-surface, P0-T2/T3/T6/T7 stabilise. Exit gate:
   gates clean, P0-T6 adapter landed, CONS-2 narrow-screen sweep, no uncommitted
   work.
2. **Real feature work added to the app** Ã¢â‚¬â€ onboarding A1Ã¢â‚¬â€œA8, habits B1Ã¢â‚¬â€œB14,
   schedule C1Ã¢â‚¬â€œC8, focus HD1Ã¢â‚¬â€œHD30, stats E1Ã¢â‚¬â€œE13, reminders G/N, reflection J.
3. **Avatar, customisation, shop** Ã¢â‚¬â€ F1Ã¢â‚¬â€œF11, XL1Ã¢â‚¬â€œXL4. Economy correctness first:
   D9 specified (ADR 0001), ECON-1 store split, ECON-2 deferred.
4. **Social tab** Ã¢â‚¬â€ H1Ã¢â‚¬â€œH7, SC1Ã¢â‚¬â€œSC10, XL8Ã¢â‚¬â€œXL11. **The first phase that breaks
   local-first**: needs backend + accounts + UGC moderation + Play Families
   compliance **before any user publishes** (GATE-1..4). Social-before-AI is
   owner-chosen but an OPEN dispute (**C1**) Ã¢â‚¬â€ confirm before starting Phase 4.
4.5. **Performance** Ã¢â‚¬â€ `PERF-0`Ã¢â‚¬Â¦`PERF-18` in `main_plan.md` **Ã‚Â§6.5**, spec in
   `MASTER_TODO_REVISED.md` Ã‚Â§23, **authority `inefficiencies.md` Ã‚Â§11** (the 18-item
   master prompt was deleted and imported there verbatim, so there is one source, not
   two plus an anti-drift rule). **Unnumbered on purpose** (Ã‚Â§6 is already Phase 4; a
   second "Phase 4" would duplicate it) and **no phase renumbering** Ã¢â‚¬â€ Ã‚Â§7Ã¢â‚¬â€œÃ‚Â§12 carry 33
   cross-references in `main_plan.md` alone. Adds no features. Absorbs **`POL-1`** from
   Phase 6 (C12). **Starts with `PERF-0`, a mandatory reconcile**: 5 of the 18 items are
   already delivered and 4 of the audit's figures are wrong, so implementing the list as
   written would optimise a 30 FPS loop that `P8-E2` removed.
5. **Wallpaper + widgets** Ã¢â‚¬â€ G1Ã¢â‚¬â€œG12+, BUG-1/BUG-2 live here (Ã‚Â§7.2). The core
   differentiator; the engine ships, this phase deepens it.
6. **Polish, non-AI Pro features, third-party integrations** Ã¢â‚¬â€ SC7/SC9/SC10/F9.
7. **AI, in three tiers** Ã¢â‚¬â€ A local deterministic rules AI-1Ã¢â‚¬â€œAI-11 (zero cost,
   offline) Ã¢â€ â€™ B statistical ML AI-12Ã¢â‚¬â€œAI-16 Ã¢â€ â€™ C LLM coaching AI-17Ã¢â‚¬â€œAI-23 + I21
   (cloud, opt-in, gated). Non-negotiable AI rules: sufficient history, explain
   the evidence, dismissable/correctable, **never** auto-change, **never** block
   saving, **never** diagnose, correlation not causation.

---

## 7. ENVIRONMENT, TOOLCHAIN, TESTING

### Shell Ã¢â‚¬â€ Windows / PowerShell 5.1

- Commands run from the working directory; use the tool's `workdir` parameter
  rather than `cd`. Default to `workdir: C:\PROJECTS\odyssey` Ã¢â‚¬â€ the app root.
  Quote paths containing spaces (`'Market Research'`).
- **Not available:** `head`, `wc`, `chmod`, heredocs (`<<EOF`), `cat -n`.
  Use `Get-Content`, `Select-Object`, `Set-Content`.
- Dependent commands: `cmd1; if ($?) { cmd2 }`. `&&` does not work in PS 5.1.
- File reads/edits go through the dedicated file tools, not shell cmdlets.

### Dev server

`Start-Process npx next dev -WindowStyle Hidden`, then poll. Port 3000 is
sometimes taken and the server has come up on **3001** Ã¢â‚¬â€ always verify with
`Get-NetTCPConnection -LocalPort 3000,3001` rather than assuming.

**`Start-Process` NEVER terminates.** It returns as soon as the process spawns and
then leaves the server running **forever**, holding its port. The tool call looks
finished, which is exactly the trap Ã¢â‚¬â€ an agent that treats the call's return as
"done" walks away holding a Node process. This happened three times in one
session before it was written down.

**The rule: never issue `Start-Process` on its own line.** Chain it into one
command that starts, asserts `Ready`, and (in the *same* command as whatever
used it) kills by the port's owning PID:

```powershell
Start-Process npx.cmd -ArgumentList "next","start","-p","3100" `
  -WindowStyle Hidden -WorkingDirectory "C:\PROJECTS\odyssey" `
  -RedirectStandardOutput "$env:TEMP\opencode\server.log" `
  -RedirectStandardError  "$env:TEMP\opencode\server.err.log"
Start-Sleep -Seconds 7
if (Select-String -Path "$env:TEMP\opencode\server.log" -Pattern "Ready" -Quiet) {
  "server ready"
} else { "NOT READY"; Get-Content "$env:TEMP\opencode\server.err.log" | Select-Object -Last 5 }

# Ã¢â‚¬Â¦after the verification, in the SAME commandÃ¢â‚¬Â¦
Get-NetTCPConnection -State Listen -LocalPort 3100 |
  Select-Object -ExpandProperty OwningProcess -Unique |
  ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 1
if (Get-NetTCPConnection -State Listen -LocalPort 3100 -ErrorAction SilentlyContinue) {
  "PORT STILL OPEN"     # treat this as a hard failure, not a warning
} else { "server killed" }
```

**Why the port's PID and not a remembered one:** `next start` spawns a child, so
the process you started may already be gone and the one holding the port is not
the one you know about.

**Why assert `Ready`:** a server that failed to bind still answers requests Ã¢â‚¬â€
with the **previous** build. "The page loaded" is therefore not evidence that
what you are testing is what you changed. `EADDRINUSE` in the error log means
you are reading stale output.

Kill **every** listener on 3000 / 3001 / 3100 before finishing, and say so in
the report. A server left running is the one mistake that silently corrupts the
*next* task rather than the current one.

**Headless Chrome defaults to `prefers-color-scheme: dark`.** The theme resolves
through that media query (`theme-store.ts` + the anti-FOUC script in
`layout.tsx`), so a "light mode" screenshot pass that only leaves the mode on
`system` silently renders **dark** Ã¢â‚¬â€ light mode looks verified when it was never
loaded. Force both: `page.emulateMediaFeatures([{name:"prefers-color-scheme",
value:"light"}])` **and** set `odyssey_theme_mode` in `evaluateOnNewDocument`.
Assert the rendered background rather than trusting the run name.

**Assert the theme by reading `--background`, not `backgroundColor`.** Light mode
paints a *gradient* (`--body-bg: linear-gradient(...)`), so
`getComputedStyle(document.body).backgroundColor` returns `rgba(0, 0, 0, 0)` for
light Ã¢â‚¬â€ which reads as "no background", not "light", and a pass built on it cannot
distinguish a working light pass from a silently-dark one. Read
`getComputedStyle(document.documentElement).getPropertyValue('--background')`:
`#f8f5fb` light, `#0b1326` dark. The same class of bug as the `#__next` probe Ã¢â‚¬â€ a
check that cannot fail is not a check.

**A fixed `z-50` overlay swallows real mouse clicks.** `AppShell` renders
`<AppUpdateModal />` on every route, and it appears on a fresh profile. Use
`page.click` Ã¢â€ â€™ nothing happens, because the click lands on the backdrop and the
target reads as broken. Use a DOM click instead (`el.click()` via `evaluate`),
which bypasses hit-testing. **Always run a control** before believing an
interaction is broken: M6's dismiss button looked dead for two debug cycles
because of this overlay, not because of the button.

**Never edit markdown with PowerShell `Set-Content`.** It re-encodes the whole
file Ã¢â‚¬â€ BOM added, UTF-8 em-dashes become mojibake Ã¢â‚¬â€ and silently corrupts
hundreds of lines. It did exactly this to this file once (318 insertions / 227
deletions of encoding noise). Fix: `git checkout --` the file and redo the edits
with the file tools. `context.md` Ã‚Â§7 already said to use the file tools; that line
now has a scar on it.

### Gates Ã¢â‚¬â€ cheapest that can fail, first

```
npx tsc --noEmit  Ã¢â€ â€™  npx eslint <files>  Ã¢â€ â€™  npx vitest run  Ã¢â€ â€™  npm run build  Ã¢â€ â€™  Kotlin
```

`tsc` does **not** read Kotlin. If Kotlin changed, it must be compiled.

**The Kotlin build has no `gradlew` in the repo** (only `gradle/` config), and
the Kotlin daemon cannot start on this machine's JDK Ã¢â‚¬â€ Android Studio bundles
JBR 25.0.3, but the project is pinned to Kotlin 1.9.22 / AGP 8.2.2 / Gradle 8.4
(2023-era) and the daemon dies with `IllegalArgumentException: 25.0.3`. So the
in-process Kotlin compiler is used. **Treat any Kotlin change as unverified
until `:app:assembleDebug` has actually run** (risk R12) Ã¢â‚¬â€ say so honestly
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
`@` Ã¢â€ â€™ `./src`. **No jsdom by design** (P0-T5) Ã¢â‚¬â€ every target is a pure function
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

Next `core-web-vitals` + `typescript`, then six odyssey rules:
`no-empty` (empty catch is an **error** Ã¢â‚¬â€ this is how 77 silent failures
happened), `no-console` (warn; `warn`/`error` allowed),
`@typescript-eslint/no-explicit-any` (error Ã¢â‚¬â€ zero remain), `eqeqeq` smart,
`prefer-const`, plus the two boundary rules in Ã‚Â§5.

### Definition of Done (`main_plan.md` Ã‚Â§1 + `DEVELOPMENT_PLAN.md` Ã‚Â§6.5)

Acceptance criteria met **and manually verified**; `tsc`/lint/build/test clean
(+ Kotlin compiled if Kotlin changed); light **and** dark at 390px and two wider
widths; reduced-motion honoured; empty/loading/error/long-content states
handled; **offline works** (local-first is a product promise); zero analytics or
telemetry; any new schema field documented in `db.ts` with a migration note;
`main_plan.md` updated in the same commit; **this file updated** (Ã‚Â§0.2);
**committed** Ã¢â‚¬â€ uncommitted work is in progress, not done.

### Design system

- `src/app/globals.css` owns **all** colour. `:root, .light` (line 4) and
  `.dark` (line 60). Light: bg `#F8F5FB`, primary `#6C00FF` violet. Dark: bg
  `#0b1326`, primary `#5af0b3` mint. Journey tokens: `--journey-completed`,
  `--journey-upcoming`, node bg/text/border.
- **Never raw hex in components** Ã¢â‚¬â€ CSS-var Tailwind tokens only
  (`bg-surface-container`, `text-on-surface-variant`, `border-outline/10`).
- Motion: framer-motion `AnimatePresence` + `motion`; keyframes in `globals.css`
  (`modalBackdropFadeIn/Out`, `modalSheetSlideUp/Down`, `floatSlow`,
  `radarWave`, `pulseGlow`, `shimmerGlow`, `pageFadeIn`, `viewSlideIn`) plus
  `twFadeIn`/`twSlideInFromBottom`/`twZoomIn` compat utilities. Decorative
  animations (`date-ring-pulse`, `keystonePulse` M2, `slateSweep`/`slateTapPulse`
  M3) put their keyframes inside `@media (prefers-reduced-motion: no-preference)`
  and set `animation: none` under `reduce` Ã¢â‚¬â€ no JS, no hydration-time flash.
- Layout: mobile-first flexbox, `sm:/md:/lg:` only, **no hardcoded pixel
  widths** (`w-full max-w-md`, layout `max-w-xl sm:max-w-2xl`).
- Every interactive element needs explicit hover/focus/active/loading/disabled
  states, must be keyboard reachable with a visible focus ring, and must honour
  reduced motion.
- **Visual verification:** system Chrome at phone width (390px Ã¢â‚¬â€ also 360 and 430),
  before/after screenshots, light **and** dark.
  *Do not assert a visual change works Ã¢â‚¬â€ screenshot it or measure it.*
  Screenshots catch things assertions miss: the M3 pulse rendered two (+)
  marks side by side while every scripted assertion passed.
  **Prefer a page that measures itself** (it writes its own
  `getBoundingClientRect()` results into the DOM and `--dump-dom` reads them
  out) over a pixel scan. A scan measured the wrong viewport and reported two
  defects that did not exist; a self-measuring page settles the same question in
  one run. **`puppeteer-core` IS available** at
  `%TEMP%\opencode\verify\node_modules` (headless Chrome at
  `C:\Program Files\Google\Chrome\Application\chrome.exe`) Ã¢â‚¬â€ an earlier "not
  currently available" note here was wrong and is corrected; see Ã‚Â§10 and Ã‚Â§9
  2026-10-16 for the two Chrome
  behaviours (`--window-size` ignored, IndexedDB stalled under virtual time) that
  will otherwise be rediscovered the hard way, and Ã‚Â§9 `(i)` 2026-10-19 for a
  worked example.

---

## 8. PEOPLE, MEMORY, RESEARCH LANDSCAPE

- **Owner:** project owner. Sets goals, approves plans and briefings, and
  decides phase order. Wants work done with verification and dislikes chatter.
  Treat any phase-gate or scope question as theirs alone to answer.
- **Agents:** any AI or human picking up work follows Ã‚Â§0 Ã¢â€ â€™ `main_plan.md` Ã‚Â§1 Ã¢â€ â€™
  `FEATURE_WORKFLOW.md`. Architect + implementer in one: read the cited spec,
  state the plan, execute surgically, verify with evidence, report honestly,
  commit, stop.
- **Hindsight memory:** persistent cross-session memory via a local
  `hindsight-api` on `http://127.0.0.1:8888` (Dahl LLM endpoint). Retain
  architecture decisions, non-obvious constraints and bug fixes **with full
  context** Ã¢â‚¬â€ it extracts the facts itself, so do not pre-summarise. Recall
  before non-trivial work in an unfamiliar area.
  - On Windows the `uvx hindsight-embed memory Ã¢â‚¬Â¦` subcommand **does not work**
    (it shells out to `/bin/bash` and needs WSL). Use the REST API instead Ã¢â‚¬â€
    see `C:\PROJECTS\docs\HINDSIGHT.md`.
  - **Never** store secrets, API keys or user PII.
  - Config lives in `C:\PROJECTS\.env` (git-ignored). Verify with
    `.\.venv\Scripts\python.exe test_hindsight.py`.
- **Graphify:** `graphify-out/GRAPH_REPORT.md` + `graph.json`, plus an MCP
  server (`query_graph`/`get_node`/`get_neighbors`/`god_nodes`/`shortest_path`/
  `list_prs`). **`.clinerules` Ã‚Â§1 makes this the first search tool** Ã¢â‚¬â€ query the
  graph before a broad filesystem scan. `graphify update .` refreshes it; the
  CLI is on PATH via the Python 3.11 Scripts folder (it warns that the installed
  skill is newer than the package Ã¢â‚¬â€ harmless).

### Research corpus (`Market Research/`, tracked in git except `Apps Videos/`)

- **`MASTER_TODO_REVISED.md`** (~1320 lines) Ã¢â‚¬â€ canonical IDs. Ã‚Â§1 product
  definition, Ã‚Â§6 habit science + templates, Ã‚Â§7 schedule synthesis, the
  140-item catalogue, Ã‚Â§19 phase matrix, Ã‚Â§20 schema proposal (**unapproved**).
- `PRODUCTION_PLAN.md` Ã¢â‚¬â€ Phase 0Ã¢â‚¬â€œ7 framing and exit gates (superseded on conflict).
- `PHASE_0_AUDIT_REPORT.md` Ã¢â‚¬â€ verified-vs-assumed; **one known factual error**
  (says Next.js 14; the app is 16.3.5).
- `TODO.md`, `AI_TODO.md`, `MASTER_TODO.md` Ã¢â‚¬â€ **SUPERSEDED archives**. Their
  `AI-n`/`XL-n`/`M-n`/`S-n` IDs collide with the canonical ones. Never cite an
  ID without the `MASTER_TODO_REVISED.md` definition attached (C7/C8).
- `App_Reviews.md`, `Review_Analysis.md`, `UI_UX_review.md` Ã¢â‚¬â€ competitor
  teardowns (Structured, Sunsama, Motion, Reclaim, TimeStripe, Fabulous, Finch).
- `Habit Research/` Ã¢â‚¬â€ `integration_roadmap.md` (Tiers M/S; the research home of
  M9), `feature_lists.md`, `books_brainstorm_and_habits.md`.
- `Schedule Research/` Ã¢â‚¬â€ `competitor_analysis.md`, `feature_lists.md`.
- `Apps Videos/` Ã¢â‚¬â€ 15 competitor `.mp4`s, 265 MB, **git-ignored**, local only.

---

## 9. SESSION LOG — durable learnings

Newest first. One entry per shipped feature or hard-won lesson. Facts, not
opinions. **Compacted 2026-10-19:** the full historical entries (2026-10-04 â†’
2026-10-18) were distilled into the "Durable lessons from earlier sessions"
section below; today's entries are kept in full.

### 2026-11-09 - plan: XL16 reels/Shorts tally on the home-screen widget (plan only, no code)

**What was added:** `XL16` in `main_plan.md` §7.4 (Phase 5, Wallpaper and widgets) - the BrainPal reels/Shorts count (`BP-1`, Phase 2 §4.7) displayed on the `XL12` Glance widget. Status is `BLOCKED`, not `NOT BUILT`: it waits on two named dependencies that do not exist yet (`XL12`'s widget surface, and `BP-1`'s counter, which is itself `GATED` on a Play Accessibility-policy decision + ADR).

**Durable constraint for whoever builds it:** a Glance widget is native and cannot read IndexedDB, and the web layer is only a WebView of the deployed site - so the tally must be stored natively by the counter service and mirrored **read-only** through `android-bridge.ts`. The widget must not create a wake loop (Glance's own `updatePeriodMillis`; Android floors it at 30 min, and the midnight reset is derived, not alarmed), must default off with a defined frozen "counting off" state, and must say **minutes** rather than a count if `BP-1` ships the `UsageStatsManager` fallback.

**No code, no schema, no gates run** - docs-only change.

### 2026-11-05 - C2 quick schedule: one-settle load (skeleton in the prerendered fallback) (SHIPPED)

**The report:** opening the quick schedule on any day "snaps many times to settle": an empty screen, then the days without the rail line, then the line, then a jump to the top.

**Why it happened:** the route reads `?date=` with `useSearchParams`, so Next prerenders the `Suspense` fallback as the route's **entire HTML**. That fallback was a centred spinner, so the first paint was a blank screen. The real page then painted a short "Loading schedule blocks" block and only then the rail — three different page heights in a row. Two separate `scrollTo({ top: 0 })` effects (one on `[dateStr]`, one on `[loading]`) then fired after the height changes, which is the visible jump to the top.

**Fix:** one loading frame for both states. `src/components/schedule/day-schedule-skeleton.tsx` exports `DayScheduleRailSkeleton` (the rail wrapper with the **real** `before:` line classes, plus 24 placeholder rows sized by `calculateBlockHeight(60)` — the same curve the real cards use) and `DayScheduleSkeleton` (header bar + allocation card + that rail), which is now the `Suspense` fallback and therefore the prerendered HTML. The in-page `loading` branch renders the same rail. Data fills the frame in place, so nothing above the fold changes height. The two scroll effects collapse into one `useIsomorphicLayoutEffect` keyed on `[dateStr]` that also sets `history.scrollRestoration = "manual"`; it runs before paint, so the reset cannot be seen. The skeleton is `aria-hidden`, with `LoadingIndicator` rendered `sr-only` inside it so the busy state is still announced (and A6's indicator keeps its one caller).

**Proof, not assumption:** `.next/server/app/day-schedule.html` now contains the rail-line class, a `00:00` label and the allocation skeleton, and contains no spinner. Before the change the same file held only the spinner.

**Verification:** `tsc --noEmit` 0; `npm run lint` 0 errors (81 warnings); 53 suites / **756 tests**; `next build` compiled. No browser run (no display) and no background server.

### 2026-11-05 - C2 quick schedule: merge compares the DISPLAYED category; Enter leaves the last row (SHIPPED)

**The report:** two adjacent blocks both showing "Rest & Sleep", typed `sleep`, Enter — no merge. The merge was comparing raw stored values. A block with **no stored category** is painted from its hour (`Rest & Sleep` at 23:00, `Deep Focus` at 10:00), so a blank block and a block stored `sleep` could show identical chips and still refuse to join. The blank-vs-nonblank rule added earlier in the day made that visible.

**Fix:** `schedule-category-key.ts` now owns `defaultCategoryForHour` and `effectiveCategoryKey` (the hour-default table moved out of `day-schedule/page.tsx`, whose `normalizeCategory` reads it). `findAdjacentMergeMinutes` compares `effectiveCategoryKey(category, hour)` on both sides, and treats two uncategorised blocks as one group at any hour — nothing was chosen, so nothing can disagree. A merge also never loses a category: when the survivor is blank and the swallowed block carried one, the survivor inherits it. The planner's `findMerge` deliberately keeps blank as its own group because the planner paints blank as "Open Slot", not an hour default.

**Enter on the last row** now leaves writing mode: the textarea blurs instead of silently keeping focus with nowhere to move. The resulting blur is the Enter echo and is skipped by the value-aware suppression, so nothing is saved twice.

**Verification:** `tsc --noEmit` 0; `npm run lint` 0 errors (81 warnings); 53 suites / **756 tests** (2 more merge-rule tests: blank-at-23:00 joins a `sleep` block; two uncategorised blocks join across differing hour defaults); `next build` compiled. No browser run (no display) and no background server.

### 2026-11-05 - C2 quick schedule: Enter cursor, row keys, and merge rules (SHIPPED)

**Three defects, one root cause.** The row renderer and `handleSaveRow` built their key as `rowKey(row)` (no date), while `rememberedByRowKey`, `pickedCats` and the focus lookup used `rowKey(row, dateStr)`. For empty rows those differ (`g${startMin}` vs `e${dateStr}__${startMin}`), so: the remembered category never resolved on an empty row and every newly named block saved with an EMPTY category; the cursor could never be focused into an empty row; and two days' empty rows at the same hour still shared one `editingValues` slot. Every call site in the page now passes `dateStr`.

**The cursor is now moved after the merge, by minute.** The old effect fired on the first store write (the title update), before the merge deleted neighbours — it focused a row that was about to vanish, which is the "cursor disappears when blocks merge" report. `handleKeyDown` now awaits `handleSaveRow` and only then arms `pendingFocusMinRef` (the next row's `startMin`); the effect focuses the first surviving row at or after that minute. Index was also wrong because a merge shifts indices.

**Enter's echo blur is suppressed, value-aware.** Enter saves, then focus moves (or the textarea unmounts) and fires blur, which saved the same row again — a duplicate block for empty rows and a race against the merge for block rows. Blur is skipped only when the key AND the text match the Enter save, so text typed after Enter is still saved.

**Merge category rules.** A BLANK category is now its own group in both `findAdjacentMergeMinutes` and the planner's `findMerge`: `canonicalCategoryKey("")` folds to "work", which is how an uncategorised block merged into an unrelated work block and came out wearing its category. A merge that would produce a 00:00–24:00 union is refused — the page trims whole-day rows to their first hour on load, so that merge would lose 23 hours on reload. Draft text is cleared when a save consumes it, so a deleted block cannot be resurrected from a stale `editingValues` entry.

**Verification:** `tsc --noEmit` 0; `npm run lint` 0 errors (81 warnings); 53 suites / 754 tests (4 new); `next build` compiled. No background server was left running.

### 2026-11-04 - C2 planner review and duration sizing refinement (SHIPPED)

**Planner review now waits for the whole block.** Tick/cross controls are disabled for a block until its actual end time has passed; previous dates remain reviewable, future dates remain locked, and an overnight block stays locked while it is still running. The guard is shared by the visible controls and the status handler, so gesture or stale UI paths cannot bypass it.

**Duration presentation now follows duration.** The planner's `xh` badge was removed. Animated planner cards now use one base-card height per hour with a 45px minimum and no upper cap, so a 3-hour block is taller than a 2-hour block. Minute-aware end arithmetic is shared by the duration and review rules.

**Verification:** `tsc --noEmit` 0; `npm run lint -- --quiet` 0 errors; 52 suites / 730 tests; `next build` clean. The production server asserted `Ready` and was killed by port PID with 3000/3001/3100 free. The visual browser probe could not run because the CLI environment has no available display.

### 2026-11-04 - B2 revised: habit forms lose the domain picker, gain a time field (SHIPPED)

**Owner instruction (screenshots):** remove the orange category label under the
edit-sheet title, remove the "Life domain" picker, and replace the four-bucket
"When does it happen?" picker with a field where the user just enters a time.
Shipped in both forms. The domain picker is gone entirely — templates and goal
tags still carry a domain, a plain custom habit has none and gets its colour
from the name hash (`getHabitColor` fallback, shown as "Uncategorised");
`Habit.category` became **optional** in the schema (type widening only — nothing
queries the category index, stored rows unchanged). The bucket picker is replaced
by `HabitTimeField`, a shared `<input type="time">` (empty = anytime). The M11
period accent survives by **deriving the period from the typed time**
(`periodFromTime`: <12 morning, <17 afternoon, else evening, malformed → none);
a template's period bucket still applies when no time is typed, and a typed time
overrides it. `periodSummary` now renders "At HH:MM" / "Anytime". **Data-safety
(rule 19):** the edit save no longer writes `category` at all — a Dexie update
with an undefined key wipes the stored value, so a save can never strip a
habit's domain; verified in the browser: editing the legacy challenge habit kept
"Mindful Focus" while its period re-derived from the new time. Callers fixed
together (rule 18): the challenge start flow and the share-link import both
passed period **buckets** through `timeOfDay` — both now pass `period` directly,
and the import preview renders the bucket via `getTimePeriodAccent(...)?.label`.
Verified on a production build: create form (no picker, time works, preview
updates, saved habit has no category + derived accent), edit form (no label,
time seeded from stored HH:MM, legacy habit shows an empty field for a bucket
period), template quick path (domain + period carried). Test habits created
during verification were deleted and the owner's data restored. Gates: tsc 0;
eslint 0 errors on touched files (1 pre-existing `_` warning); 52 suites /
733 tests (5 new `periodFromTime` tests, `periodSummary` tests rewritten);
`next build` clean; ports 3000/3001/3100 free.

**Follow-up, same day (owner instruction): the domain label is gone from the
habit card too.** The screenshot was the card's coloured category text
("Renewal & Health"). Removed from the card's meta line and from the page's
compact habit rows (the label div deleted there, not just emptied); the meta
line now starts with the day count, and the month calendar still receives the
category for its own colour use. First verification run served a stale build —
the labels were still present until `next build` was re-run; the rebuilt probe
shows zero domain labels anywhere on the habits page. Gates: tsc 0; eslint 0
errors on the two touched files; 53 suites / 741 tests (the concurrent session
added suites); `next build` clean; ports free.

### 2026-11-04 - B7a revised: challenge cards follow the page view mode (SHIPPED)

**Owner instruction:** "remove this thing from the challenge type habits, the view of
habit cards should change with the view they are in" — the screenshot was the
challenge card's own heatmap/list toggle pills. The toggle is gone entirely;
`HabitChallengeView` now takes a **controlled `view` prop** ("heatmap" | "calendar")
instead of `initialView` + internal state. Callers: the list view passes "calendar"
(the 10-column day grid), the page's heatmap branch passes "heatmap" (the horizontal
strip), and the edit sheet passes "heatmap" (no page view mode there; the compact
strip fits). Verified on a production build in both page views: the toggle pills are
absent, the list view renders 46×46 grid cells, the heatmap view renders 18×18 strip
cells all on one y. Note: both sub-views emit identical `aria-label`s
("Day 1, Tue 3 Nov, missed"), so snapshots cannot distinguish them — geometry
(bounding boxes) is the reliable probe. Gates: tsc 0; eslint 0 errors on touched
files (1 pre-existing `_` warning in edit-habit-modal); 52 suites / 730 tests
(the concurrent session added suites); `next build` clean.

### 2026-11-03 - B14: quick-capture inbox on the Journey page (SHIPPED)

**Owner-approved scope, briefed and confirmed before coding:** the inbox lives on the
**Journey page** (between the progress banner and the trail); the exits are **"Add to
plan"** and **"Dismiss"** only — the spec's "promotes to habit" was cut by the owner.
A capture is one line plus three bucket chips (Today / This week / Someday, default
Today); Enter or the + button saves with no required fields. Rows group by bucket
(empty buckets omitted so an early capture reads as one row, not a form). **Plan**
opens a picker: day strip of the next 7 days (today pre-selected) + a 24-hour grid
(suggested: next full hour for today, 09:00 for later days — a suggestion only, the
user always confirms). Confirming writes a one-hour `ScheduleBlock` with
`category: ""` (the schedule screens infer a display category by hour, exactly as for
planner-typed blocks) and `isCommitted: true` (matching the day-schedule row save),
deletes the inbox item, and calls `syncCurrentScheduleToNative(dateStr)` so the XX:57
reminder and wallpaper see a block added from outside the schedule screens.
**Dismiss** is a two-tap confirm (the B13 pattern). The `inboxItems` table needed
zero schema change — B14 is its first reader and writer. **Deliberately NOT built
(named per rule 23):** free-hour scanning, priority/duration on captures, custom
buckets, habit promotion.

**Files:** `src/lib/utils/inbox.ts` (pure helpers: horizon union + labels,
`normalizeInboxTitle` trim/collapse/200-cap, `upcomingDays` local-date day strip,
`suggestStartHour`) + `inbox.test.ts` (11 tests); `src/components/inbox/` —
`inbox-section.tsx` (orchestrator: items state, capture/list/modal, renders nothing
until the user identity is known), `quick-capture-box.tsx`, `inbox-list.tsx`,
`inbox-item-row.tsx` (two-tap dismiss extracted so the row stays readable),
`inbox-plan-modal.tsx`; `src/app/journey/page.tsx` (one import + one mount).
**Gates:** tsc 0; eslint 0 errors on all touched files; 50 suites / **712 tests**
(11 new); `next build` clean. **Verified in the browser on a production build
(port 3100, asserted Ready, killed by port PID):** capture appears in the Today
bucket with the counter, Plan modal shows the day strip + hour grid, confirming
created the block on Wed 15:00–16:00 (checked on `/day-schedule?date=2026-11-04`,
title intact, display category inferred), the item left the inbox, two-tap dismiss
arms then removes the row, and the section renders and functions under the dark
class. **Lint lesson (durable):** the new `react-hooks/set-state-in-effect` rule
flags an awaited-helper call in an effect even when the setState sits after an
`await` — the repo's `.then(setState)` promise form passes; also, device-clock
derivations moved into components that only mount on user taps (no SSR frame).
**Left unstaged on purpose:** the concurrent session's `day-schedule/page.tsx` +
`block-resize.ts`/`.test.ts` work, both `.gitignore` edits,
`android/.idea/caches/deviceStreaming.xml`, `../fleet/`, `../verify/`.

### 2026-11-03 - C2 merge presentation: one proportionally sized animated card (SHIPPED)

**What changed on the planner (`/planner`).** A multi-hour same-category group is now ONE card instead of one stacked card per hour inside a group plate: height grows proportionally with the merged span and is CAPPED at 200% of a base hour card (60px) — min 100% at 1h, +50% at 2h, capped there, so a merged 6-hour plan can never balloon past the cap. Merge animation is pure CSS (no state machinery): a persistent card (absorbing the NEXT hour on save) animates height through an inline `height 400ms cubic-bezier(0.34,1.2,0.64,1)` transition; a card that absorbed the PREVIOUS hour builds a new group id and remounts, so it plays a `merge-in` entrance keyframe (declared `from`-only, so it grows to whatever its proportional height is); a `merge-flash` light sweep plays while the save/move highlight (`recentlySavedHour`, also set on moves) is up. All keyframes live under `@media (prefers-reduced-motion: no-preference)` so they simply do not exist under reduce. New helpers in `planner-block-time.ts`: `BASE_HOUR_HEIGHT_PX=60`, `MIN_HEIGHT_RATIO`, `MAX_HEIGHT_RATIO`, `calculateBlockHeight(duration)`, `getDurationHours()` — **note** the 0.5h-floor half of these is currently unused (the planner is hour-grained); the floor is for any future minute-grained consumer (day-schedule uses its own 42–120px clamp) — named per rule 23.

**Defects fixed from the previous session's partial work.** (1) A frozen-ring bug: the merge-detection `useEffect` cleared its own highlight timer via cleanup, but the follow-up re-render killed the timer, so `mergedGroupIds` never cleared and merged cards kept a permanent "just merged" ring — deleted the whole detection effect + state; the flash is now driven by `recentlySavedHour`, which save AND move paths already set and self-clear. (2) A misplaced `@keyframes mergeFlash` had landed nested inside `.zoom-in-95` in globals.css — moved to a standalone declaration. (3) Lint-risky `setState` in effects in the removed.

**Files:** `src/components/planner/animated-block-group.tsx` (new single-card component replacing the branch-2 group plate in `planner-content.tsx`), `src/lib/utils/planner-block-time.ts` (+ `calculateBlockHeight`/`getDurationHours`), `src/lib/utils/planner-block-time.test.ts` (11 new tests, 24 total), `src/components/planner/planner-content.tsx`, `src/app/globals.css`. Gates: tsc 0; eslint 0 errors (21 pre-existing unused-var warnings in planner-content); 49 suites / **701 tests**; `next build` clean.

**Verified — 12/12 production-build probe checks in light AND dark** (`%TEMP%\opencode\verify\c2merge-probe.js`, raw-IDB seeding then reload): the 09:00+10:00 same-title pair renders as ONE ~120px card (measured `getBoundingClientRect`, 200% cap), shows the full 09:00→11:00 range plus a `2h` badge, carries the height transition and `merge-in` class; a single-hour block renders unchanged (~64.5px, no merged styling); `--background` asserted per theme (`#f8f5fb` / `#0b1326`); zero page errors; element screenshots clean in both themes (one wrap defect found on the screenshot pass — the meta row now `whitespace-nowrap` + `overflow-hidden` on the title block — re-verified). Server asserted `Ready`, killed by port PID, 3100 confirmed free.

**Honest gaps:** the merge-on-save height transition was verified structurally (transition property + entrance class + final heights + screenshots), not frame-by-frame; creating blocks by TAP on the planner is currently dead code (`handleSlotClick` returns early — swipe/hold only, pre-existing since B4), so the probe seeded the DB directly instead of driving the modal; two adjacent blocks only auto-merge on SAVE with the same title AND category — that DB-level rule is untouched and unchanged.

**Left unstaged on purpose:** `src/app/day-schedule/page.tsx` + `src/lib/utils/block-resize.ts`/`.test.ts` (the previous session's uncommitted owner-directed empty-stretch one-row-per-hour rework — not part of this feature, needs its own verification and commit), the two `.gitignore` edits, `android/.idea/caches/deviceStreaming.xml` (owner's Android Studio noise), `../verify/` and `../fleet/`.

### 2026-11-02 - C2 revised: quick-schedule border-drag resize, picker removed (SHIPPED)

**Owner's direction, verbatim in spirit:** "tap and hold the bottom border of an hour card
and drag it down then extend the duration in 5-min resolution, change the duration of the
hour next to it in real time, if the duration is decreasing create another block the user
can edit. Don't add any of these things in the main planner, remove that duration thing as
well." Clarified by asking: drag-down shrinks the neighbour live; the new editable block
comes only from shrinking MY block; "nothing becomes too large or too short" resolved as
clamp [42, 120] px at 64px/hour; and "add the auto merger etc thing into the quick schedule
page as well".

**Design consequences worth remembering.**
1. **Minute precision enters a page that was hour-grained.** Blocks now store `HH:MM`
   (`24:00` end form kept). The planner stays hour-grained on purpose; its
   `planner-block-time.ts` was re-derived in minutes as `block-resize.ts` rather than
   stretched — cross-reference both before touching shared merge/occupancy semantics.
   Editing state on the page is keyed by `rowKey` (block id / empty-stretch start), NOT
   by integer hour, because minute-level starts collide on hour keys.
2. **The day renders as rows now** (`buildDayRows`): real blocks at their true span plus
   empty stretches between them, so a 11:00–11:30 block tiles against an 11:30 neighbour.
   Day-load, the allocation bar and the category stats all read the SAME row-derived hour
   shapes, so the banner and the bar cannot disagree. `dayLoad` still derives from SAVED
   blocks, not the live drag preview, on purpose (S18 contract).
3. **Destructive vs pure drags.** A release that absorbed whole blocks or trimmed a
   neighbour writes once and shows an 8-second Undo banner restoring pre-drag shapes.
   A pure shrink shows NO banner — owner-specified; an undo pill next to a no-op would be
   worse UX. The drag preview lives outside the store (`dragPreview`), measured against the
   STORED end so quantisation cannot drift, and is reset on date flip so a stale preview
   can never resize another day's card.
4. **Save-time merge is contract-compatible with the planner's:** candidates exclude the
   row just saved; same title case-insensitive + same stored category + touching, never
   overlapping; chains expand.

**Verified:** tsc 0; 690 tests pass (15 new in `block-resize.test.ts`); lint 0 errors /
76 warnings (the 5 in day-schedule are pre-existing dead imports, untouched); `next build`
clean; scripted interaction probe **16/16** on a production build against indexedDB-seeded
data (`%TEMP%\opencode\verify\c2s\qs-probe.js`): live shrink of the neighbour while
dragging (start == dragged end on the 5-min grid), persisted minute times, undo banner
appears iff the drag trimmed a neighbour and restores both rows exactly, drag-up creates
the freed stretch as a new empty editable block ending where the previous layout ended,
zero console errors. Server started, asserted `Ready`, killed by port PID.
**Probe-writing lesson:** headless Chrome from a timed-out run leaves the profile dir
locked and the NEXT run renders an empty page ("Upgrade 'OdysseyDB' blocked by other
connection") — always delete the profile dir AND kill Chrome processes whose command line
points at it before rerunning; and never index into a card's `<span>`s by position
(the drag handle's grip pill is a span too) — filter by a time-regex instead.

### 2026-11-01 - B7a: challenge habits get their own progress view (SHIPPED)

**Follow-up to B7**, shipped in the same session. Two changes.

**Challenges now own an explicit, curated habit list.** B7 v1 created every habit in the
pack, which meant a challenge like "Calm Mind" could reference a pack with no templates at
all (mindfulness had none) and silently add nothing. Each challenge now lists the exact
template ids it writes (`templateIds`), and `planChallengeStart` filters the *challenge's*
habits rather than a whole pack, so the preview list and the created set are guaranteed to
match. The catalogue dropped from six to five (Calm Mind had no habits to offer); the other
five keep the same goal and length.

**A challenge habit's card replaces the monthly calendar.** `HabitChallengeView` renders
`Day 1 … Day N` as a heatmap (one cell per challenge day, filled if completed, dimmed if
upcoming, tinted if missed) plus a toggle to a list view (Day, date, status). Day 1 is
`challengeStartedAt`, so progress reads in the challenge's own units instead of borrowing
the calendar month. `challengeDayDates()` is the pure date list behind it (UTC arithmetic,
month-boundary safe) with 3 tests.

**Verified:** 48 suites / 675 tests (3 new for `challengeDayDates`); tsc 0; eslint 0 errors;
`next build` clean. The component is covered by the existing habit-card render path.

**Fix — heatmap view also shows only challenge days.** The habits page's heatmap view
(`app/habits/page.tsx`) and the edit sheet (`edit-habit-modal.tsx`) both rendered
`HabitGitHubHeatmap` (a full calendar) for every habit. They now render `HabitChallengeView`
(challenge days only, day 1 = start date) whenever the habit carries a `challengeId`,
so a challenge habit never shows the full month in any view. Committed as
`172fb45`.

### 2026-11-02 - M28: challenge heatmap is now a real heatmap (SHIPPED)

The challenge view's "heatmap" toggle was a horizontal strip of numbered boxes, which
read as a day pager rather than a heatmap. It is now a horizontal heatmap strip:
colour-filled squares (habit colour when done, error tint when missed, dashed empty
when upcoming) flowing left-to-right and wrapping, with today/selected rings — no
weekday columns or month band, so progress reads in the challenge's own units. The
earlier vertical contribution-style layout (weekday rows, week columns) stacked the
days vertically; this stacks them horizontally. Extracted into
`habit-challenge-heatmap.tsx` to keep both files under the 250-line limit. Verified
with a browser run (Digital Detox, 7 days): the heatmap renders 7 coloured squares
in a single horizontal row, and the list toggle still works. 49 suites / 701 tests,
tsc 0, eslint 0 errors, `next build` clean.

### 2026-11-01 - B7: challenges that create habits, with a preview and a confirm (SHIPPED)

**The feature.** Six challenges now sit as a strip above the template grid in the habit library: Morning Architect (21 days), Deep Work (14), Sleep Reset (21), Move Daily (30), Calm Mind (14), Digital Detox (7). Each is built from a pack that already exists, so a challenge adds nothing to the habit catalogue and cannot drift from it. Tapping one opens a preview stating the goal, the length, that it starts today, the exact habits it will add, and — in as many words — **"No schedule changes — this only adds habits"**. Nothing is written until the user presses Start.

**Three invariants, because this is the one flow that writes several habits from a single tap.**
1. **Never duplicate or edit what you already have.** `planChallengeStart()` splits the pack into "add" and "already yours"; the preview lists the skipped ones struck through, and when everything is already present the Start button disappears with *"You already have every habit in this challenge"* rather than adding nothing silently. There is no overwrite path at all.
2. **Progress is derived, never stored.** `getChallengeStatus()` counts days from `challengeStartedAt`, so no timer runs while the app is closed and a clock change cannot leave a stale "Day 6".
3. **Ending writes nothing.** After `challengeDurationDays` the label drops off and the habits stay as normal habits. Auto-archiving at the end was rejected: it removes rows the user may still want, which is the silent-data-alteration failure this repo has hit repeatedly (`BUG-5`, `BUG-12`).

**Schema decision (ADR 0007).** Three **optional** fields on `Habit` — `challengeId`, `challengeStartedAt`, `challengeDurationDays` — rather than a `challenges` table. A table would need a Dexie version bump for fields that need no index, and it would create orphan state: delete the habits and a challenge row would survive claiming a commitment that no longer exists. On the habit row the challenge disappears exactly when the habits do. Absent means "not part of a challenge", the same pattern as `type?: HabitType` (ADR 0003), so every existing habit reads exactly as before with no migration.

**One write path.** Challenge habits go through the same `handleCreateHabit` as hand-built ones — same `addHabit` payload, same creation XP/diamonds, same keystone rule — so a challenge habit cannot quietly differ from a crafted one. Two options were added rather than a second copy of the body: `challenge` (the stamp), `suppressFeedback` (one toast and one refresh for the whole challenge instead of one per habit), and `assignKeystone` (only the first habit of a challenge may claim the pin — without it, each iteration would re-pin because `user` is stale inside the loop, leaving the *last* habit as keystone).

**Verified:** 17 red-first tests in `challenges.test.ts` (the suite failed on the missing module first, then every assertion ran green); 47 suites / **657 tests**; tsc 0; eslint 0 errors on every touched file (the single warning, unused `onCollapse`, is pre-existing in the library); `next build` clean; **20/20 production-build probe checks** (`%TEMP%\opencode\verify\b7\probe.js`): six cards, preview states goal/length/today/no-schedule-changes, Start creates habits that **all carry the stamp in the database**, one toast, reopening reports every habit as "already yours" with no Start button plus the explanation, the card then reads **"Day 1 of 21"**, light and dark both render and paint differently, zero page errors; server started, asserted `Ready`, killed by port PID in one chained command.

### 2026-10-29 - BUG-19: the XX:57 reminder pinged twice for one task (PARTIAL: JS shipped, native uncompiled)

**Owner: "whenever the app gives notification it gives notification of upcoming hour and hour after that as well, i just want the notification of the upcoming hour."** Asked before coding which behaviour he wanted; his answer was **"give one notification of XX+1:00-XX+2:00 at XX:57 only"** — so the heading's hour range stays exactly as it is and the fix is only about not repeating.

**It was not a second scheduler.** Swept every `AlarmManager` / `setAndAllowWhileIdle` / `.notify(` / `WorkManager` site in `android/`, the manifest's receivers, and the WebView side (no service worker, no `new Notification` in any hourly path): **one poster exists**, `OdysseyCadenceNotificationWorker`, on one alarm at XX:57. The double ping is the **payload expansion**: `build24HourlyBlocks` turns a 14:00-16:00 block into **two entries with the same title**, and the worker announced whichever entry covered `nextHour` — so a 2-hour task was announced at 13:57 *and* 14:57. **Durable lesson: a repeated notification reads like duplicate scheduling, but check the data shape before the schedulers** — the number of alarms was right and the number of rows was wrong.

**Fix (root cause, one place).** The payload now carries the ORIGINAL block's span, `blockStartHour`/`blockEndHour`, next to the hourly slice, computed **once** by a new `blockHourSpan()` helper used for **both** the hour matching and the emitted fields — the reminder's "is this the task's first hour?" and the wallpaper's "which task covers this hour?" can never derive the same block differently (the drift this repo keeps finding). The worker announces only when `nextHour == blockStartHour`, stays silent and logs on continuation hours. `-1` = absent = **old per-hour behaviour**, so a stale payload degrades to today's behaviour rather than going silent. **Field names deliberately not `startHour`/`endHour`:** the wallpaper worker/service parse their own spans from `startTime`/`endTime` and read `startHour`/`endHour` from that parse (they were dead reads in the notification worker, which is why they looked available) — reusing those names would have coupled two independent parses. Unchanged on purpose: Sleep/Rest exclusion, the unplanned-hour nudge, and `forceTest` (test alerts still fire on demand).

**Tests, red first:** 3 span assertions in `wallpaper-generator.test.ts` + new `schedule-payload.test.ts` pinning the JSON the phone reads (5 failed before the change). 17 in those two files, **634 suite-wide**.

**Gates:** tsc 0; eslint 0 errors (the one warning, unused `getDisplayHobbies` in `wallpaper-generator.ts`, is pre-existing baseline); 46 suites / 634 tests; `next build` clean; no server started, no port left open (nothing to probe — the change is not a UI surface).

**PARTIAL, and why that word matters:** `tsc`, lint and 634 tests say nothing about Kotlin — but **the native half has since been compiled, packaged and verified inside the shipped artifact; see the release entry below.** What remains unproven is the one thing a build cannot show: the phone's actual ping.

### 2026-10-29 — BUG-20: the Adherence tile was a hardcoded 93% (SHIPPED)

**Found while choosing the next item, not on any list.** The stats screen's **Adherence** KPI printed the literal string `93%` — no data reached it. It sat in the same 2x2 matrix as *Days Done*, *Total XP* and *Diamonds*, all of which are real, so it read as another computed figure. Its caption was wrong too: `{totalPlannedHours}h Planned` was `blocks.length`, the count of schedule **records**, so it said "hours" about a number that was never hours (the `BUG-17` family). **Same class as `BUG-5` (a streak of 0 shown as 1): a number that looks computed and is not** — and worse here, because a green 93% with a trending-up arrow is a *flattering* lie that no user would question.

**Fix — real, and deliberately conservative about what it claims.** New pure `computeAdherence()` in `day-status.ts` sums `completedHours`/`plannedHours` from the **same** `evaluateDayCompletion` stats the heatmap and the day popup already use, so the tile can never disagree with the day grid — the drift class this repo keeps finding. Three deliberate rules: **(1) finished days only** (strictly before today), because a day in progress has pending hours that are not misses yet, and including it would make the number dip every morning and climb as the day was reviewed — a moving figure nobody can trust; **(2) weighted by hours, not by days** (5 of 10 hours = 50%, not the 58% a per-day average would give); **(3) `percent: null` when no finished day had planned hours**, so the tile shows a dash and *"No finished days yet"* instead of inventing a figure. The caption is now `{completed}h of {planned}h`, so the basis of the percentage is visible and it stops labelling records as hours. A missed hour counts against adherence (it is not "unknown") — pinned by a test.

**Verified:** 6 red-first tests in `day-status.test.ts` (all six failed on the missing function first); 46 suites / **640 tests**; tsc 0; eslint 0 errors (the 2 warnings on the stats page — unused `Sparkles`, `targetXp` — are pre-existing); `next build` clean; **14/14 production-build probe checks in light and dark** (`%TEMP%\opencode\verify\bug20\probe.js`): yesterday 4 planned/2 done plus today 4 pending reads **50%** and `2h of 4h` — the only reading that holds when today is excluded *and* the figure is hours-based — `93%` absent from the whole page, empty state falls back to a dash with no percentage, zero page errors; server started, asserted `Ready`, killed by port PID in one chained command.

### 2026-10-29 — REL-1: v1.3.7 shipped, and the APK as handed over was undeliverable

**Owner: "i have replaced the apk inside the download folder, make sure it is delivered properly to the end user."** He had, and it was the right binary — byte-identical to the fresh build output, with the `BUG-19` fix compiled in. **It was still undeliverable, and this is the durable lesson: an APK's version is baked at BUILD time from `version.json`, and `checkForAppUpdate` only offers a release when the advertised `versionCode` is STRICTLY GREATER than the installed one.** His build was stamped `11 / 1.3.6` because `version.json` still said 11 when he built it, so `11 > 11` is false and **no phone would ever be offered it**. The two halves of that trap are symmetric and both fatal: replace the APK without bumping the manifest and nothing is delivered; bump the manifest without rebuilding and every launch re-offers an update that installs a binary still reporting the old code — a permanent nag loop. **Bump first, then build, then verify the served file.** `REL-1` predicted exactly this on 2026-10-17 and was left `NOT BUILT` on a false premise (below).

**The premise was wrong: this machine CAN build the APK.** "No `gradlew` in the repo" had been read for months as "Kotlin cannot be compiled here" (`BUG-5`, `BUG-7`, `PERF-0`, `PERF-12`, `REL-1` all carry that sentence). A **JDK 17** was already installed at `~/.jdks/jbr-17.0.14` and a **Gradle 8.4 dist** already unpacked in the wrapper cache, so `assembleDebug --offline --no-daemon` ran green in about a minute with no Android Studio and no network. The missing thing was the wrapper *script*, not the toolchain. Recipe now in §7; **do not restate the old claim.**

**What was shipped and how it was verified without a device** (all reproducible, and the pattern is the point — *a native fix can be proven to be inside an artifact even when it cannot be run*): `aapt2 dump badging` → `com.odyssey.tracker`, `versionCode 12`, `versionName 1.3.7`, debuggable (the variant `/downloads` has always served); `apksigner verify --print-certs` → **certificate SHA-256 identical to the previously shipped APK**, which is what decides whether Android accepts the update over the installed app or refuses it; **searching the dex string table for the rule's own log text** (`blockStartHour`, `continues the task that started at`) → present, proving the Kotlin change is in the binary rather than merely in the working tree; then a production build served `/api/app-version` = 12 and the APK itself = **200 / 9,088,054 bytes / `application/vnd.android.package-archive`**.

**One delivery fix beyond the bump:** `apkUrl` now carries `?v=<versionCode>`. The file name never changes between releases, so a CDN or browser holding the previous APK would hand back the **old** build in the seconds right after the version check announced a new one — the same false-delivery class as the stale-version trap, and invisible without this reasoning. Static paths ignore the query; caches do not.

**Gates:** Kotlin `assembleDebug` green (the gate that had never run for `BUG-19`); `tsc` 0; eslint 0 errors on the route; 46 suites / 634 tests; `next build` clean; server started, asserted `Ready`, probed, and killed by port PID in one chained command (3100 free afterwards). **Still the owner's:** deploy (nothing is pushed; the endpoint's default origin is the Vercel deployment) and confirm on the phone that a 2-hour task pings once.

### 2026-10-29 — tooling: OpenCode MCP servers made durable

**MCP `playwright` + `rea` kept failing ("Request timed out").** Three real
causes, all fixed at the root: ① `rea` was launched with the `mcp` management
command (prints usage and exits) instead of the **global `--mcp` flag** which
starts REA's stdio server; ② both servers launched through `npx`, which spends
~5-10s per start on Windows resolving before any handshake; ③ the configs were
split across the legacy `mcp.<name>` shape in two global files. The durable
setup: the packages are installed once into `.mcp-servers/` at the repo root
(outside any npm-global location that node/npm reinstalls wipe) and the config
points `node` at their entry scripts there.
`package.json` pins `@playwright/mcp@0.0.83` and `rea-agents@6.5.0`;
`reinstall.cmd` re-installs pinned versions and re-verifies both MCP
`initialize` handshakes in one command. All three servers are launched as
plain `node <entry-script>` (fleet already was — that is why it never broke);
the config hot-reloads server definitions on save, so a TUI restart is not
needed after edits.
`~/.config/opencode/opencode.json` was retired to `.bak` so
`opencode.jsonc` is the single source, and OpenCode's own
`node_modules` there belongs to the `omniroute` provider — do not delete it.
Verified: `opencode mcp list` shows fleet / playwright / rea all `connected`.

**Android build fix — `OdysseyWallpaperBridge` type errors (2026-10-29).** Android
Studio reported 3 Kotlin errors ("inferred type is Unit but Boolean was
expected", lines 412/445/508). Root cause: both sync helpers assigned
`val success = editor.apply()` — `SharedPreferences.Editor.apply()` returns
Unit (void), never a Boolean, so the `if (success)` conditions and the outer
`return try` degenerated to Unit. Fixed both sites to `editor.commit()` (the
synchronous boolean variant the methods' own doc contract "synchronous disk
commit" already promised; safe because the JS bridge thread is never the UI
thread). Verified with the repo Gradle 8.4 dist: `:app:compileDebugKotlin`
BUILD SUCCESSFUL, only the two pre-existing `streakPaint` shadow warnings. Rule
to keep: `apply()` fires and forgets — any code that checks its result must use
`commit()`. 

### 2026-10-29 — BUG-7 round 2: the master switch now survives a PHONE RESTART (APK 1.3.8)

**Owner: "investigate if the app turn on the odyssey wallpaper without actually
turning it on in the profile page, it has happened many time and whenever i turn
on the wallpaper it drain the battery very fast."** The many-times trigger is a
**phone restart**: the hourly wallpaper worker is also registered for
`BOOT_COMPLETED`, and its apply path had **no `wallpaper_enabled` check at
all** — every reboot re-stamped the Odyssey schedule wallpaper over the user's
lock + home screens while the profile switch still read OFF. Three more paths
in the same class, all found by reading the bridge: opening the live-wallpaper
**picker flipped the switch ON before anything was applied** (a backed-out
picker left the profile page saying ON); the sync paths gated the static
refresh on the **stale** `isScheduled()` preference rather than the master
switch; and the **XX:57 cadence alarm was re-armed on every app open, unconditionally** —
an hourly doze-busting `RTC_WAKEUP` that ran even with the wallpaper fully off,
which is the battery half of the owner report. **The honest-ON replacement:**
`launchLiveWallpaperPicker()` no longer writes the flag;
`OdysseyLiveWallpaperService.onVisibilityChanged` flips it when the engine
actually becomes the applied wallpaper (the service only runs once applied),
false → true only — OFF remains `setWallpaperMasterEnabled(false)`'s exclusive
job, and that path now also cancels the cadence alarm. **Verified by
failing-first static guards** (`%TEMP%\opencode\verify\verify-bug7-master-off.js`,
9 assertions): 9 FAIL before the edits, 9 PASS after — the right shape because
this feature has no test harness; the real gate is `gradle assembleDebug`, now
**green via the JDK 17 path** (first native fix to ship with a compile gate —
do not restate "Kotlin cannot be compiled here"). Web gates: tsc 0, lint 0
errors, 46 suites / 640 tests, APK copied to `public/downloads/` and served
against versionCode 13. **The verifier subagent also earned its keep: it challenged the restore-failed edge and was right about the comment, but for the wrong instance** — the comment said "the bridge reports the off as failed" while clearLockscreenWallpaper() returned an unconditional 	rue ("did not crash"), so a switch-off with no alternate wallpaper and no backup reported success while the Odyssey live wallpaper genuinely REMAINED the applied system wallpaper, and the engine's false→true flip would re-arm the switch on the next unlock. Fixed at the root: the restore result is now honest (lockApplied || homeApplied || backupRestored), the guard grew to 10 assertions, and the APK was rebuilt (still versionCode 13 — never deployed, no bump needed, avoiding the REL-1 bump-after-build trap in reverse). **Device test is the remaining half** (the same
disclosure as BUG-19): switch off → **restart the phone** → wallpaper and
switch must both stay off, the XX:57 pings must stop, and applying the live
wallpaper must turn the switch ON by itself. **Declined on plan evidence** —
the per-minute paint-allocation caching the owner report prompted: `P8-E4`
already measured the residual render cost at 1 render/minute as a rounding
error and `PERF-1` says 1c/1h must not be implemented on the old 30 FPS
reasoning; the real open battery items are `PERF-2` 2b/2d and `PERF-11`.

### 2026-10-20 — today's entries

**`B4` swipe & hold on habit cards (SHIPPED):** habit cards are now mounted in
`HabitGestureCard` with three gestures replacing the old hold-to-edit: **hold
(400 ms) marks the habit FULLY done** (counted fills to target through the same
`setHabitLogValue` store path as the existing fill-to-target gestures Ã¢â‚¬â€ streak,
counters and confetti move inside the store, not the handler; simple goes through
`handleToggle`; a repeat never undoes Ã¢â‚¬â€ undo stays on the ring tap); **swipe right
marks a simple habit done, or by owner decision reveals three small rectangles on a
counted habit** (`All Done` / `+X` where X is half the target **rounded down** /
`+1`, capped at the target); **swipe left opens the edit sheet**. Vertical drags are
inert (axis-ratio 1.2) so list scrolling is untouched. **The shell deliberately uses
the legacy `onTouchStart`/`onMouseDown` events, NOT Pointer Events:** every
interactive child (ring, counted progress bar, avoid control) already stops those
legacy events, and that is the only thing keeping a press on them from starting a
card hold Ã¢â‚¬â€ a hold on the ring, followed by the ring's own click, would have undone
the hold's completion. Pointer events would bubble past those child guards. The
click-synthesis suppression after a gesture moved off `isLongPressRef` into the shell
(`suppressClickRef`). **Grid view removed per owner** ("make the grid card in the
list format", then chose merge): the switcher is List + Heatmap, `GridHabitCard`
(382 lines) is deleted orphan with no remaining importers, and a saved `grid`
preference falls back to List on restore. Heatmap rows deliberately get **no**
hold/swipe (a swipe there fights the matrix's own horizontal scroll, and holding a
matrix cell would misfire) Ã¢â‚¬â€ they gained an explicit pencil button because mobile
users in heatmap view would otherwise lose edit access entirely; desktop keeps
right-click. **No haptic, known parity gap:** the hold calls `navigator.vibrate(50)`
exactly where the old hold-to-edit did, but that is a silent no-op on Android Ã¢â‚¬â€ the
manifest deliberately lacks `VIBRATE` (see the C2 entry below); feedback is visual
only. **Gesture thresholds are pure helpers** (`swipeDirection`, `halfTargetFloor`,
8 tests) because there is no component harness; the gestures themselves were not
seen on a device Ã¢â‚¬â€ verified by tsc 0, lint 0 errors, 31 suites / 478 tests green,
build clean, 13 routes. **Concurrency:** the other session committed `9a747d0`Ã¢â‚¬Â¦
`aa1c36f` (C2 grab-to-drag, M22/M23) **while this feature was in flight**; edits were
applied on their committed tree and their habits-screen shared-clock change survived
intact Ã¢â‚¬â€ no intermingling.

**`B4` round 2 Ã¢â‚¬â€ direct swipes, heatmap gestures (SHIPPED):** owner feedback on the first build: swipes registered only via a deliberate hold-then-drag. Root cause class: the first commit re-checked horizontal-vs-vertical on the FULL drag (`|dx| > |dy|` at release), so a casual touch swipe Ã¢â‚¬â€ which always drifts vertically in its first pixels and may engage a list scroll Ã¢â‚¬â€ was reclassified dead at release. Fix: the axis is decided ONCE at the first 8px of travel (`decideGestureAxis`, the C2 grab-to-drag 8px-slop lesson) and locked; a locked-horizontal swipe commits at 40px (down from 56) however the finger drifts afterwards, and a locked-vertical drag is inert to the end. The shell still never calls `preventDefault`, so the list scroll keeps working. **The three gestures moved onto the heatmap view's cards too** (hold = fully done, swipe-left = edit, swipe-right = done / three rectangles): the matrix is a horizontal-pan surface, so it is wrapped in a spacer that stops the legacy `mousedown`/`touchstart` at the source Ã¢â‚¬â€ a touch panning the heatmap weeks never arms a card hold or commits a card swipe, but swiping from the card's header area does. The round-1 pencil button was removed per owner (edit access on mobile heatmap restores via swipe-left). Pure helpers grew 8 Ã¢â€ â€™ 12 tests. Gates: tsc 0, lint 0 errors, 31 suites / 482 tests green, build clean. Still not visually verified (no device/harness here).

**`B4` round 3 — counted swipe-right becomes a locked options panel (SHIPPED):**
owner feedback repeated verbatim: the counted card's three rectangles must come up
TO THE LEFT OF THE CARD while the card stays locked to the right, and animate in
WITH the swipe — not appear on release as a bottom-corner overlay. New behaviour:
swiping right on a counted card commits into a LOCKED state, where the card's body
squeezes rightward (right edge fixed — a margin/width reflow, so nothing can ever
overflow the row or spawn a horizontal scrollbar) and the three rectangles sit in
the revealed left gap, stacked vertically, with their opacity and slide-in driven
by the same travel that drives the squeeze, so they visibly ride out of the left
edge together with the card. **Choosing an option applies it and KEEPS the card
locked with the options still selectable** (owner: "keep it locked with options to
select") — `+1` can be tapped over and over to tally. The card returns to rest on a
swipe back LEFT (a swipe left never opens the edit sheet while a panel is open) or
on a tap of its visible part. The identical panel works on heatmap cards (the
squeezed 52-week matrix just narrows and stays scrollable). **Durable lesson:** the
one-shot `suppressClickRef` a commit sets is never consumed when the releasing
touch had real travel (travelled touches release NO synthesized click) — reset it
at the next pointer-down (`startGesture`), or the tap AFTER a swipe is silently
swallowed. Also split the shell for the repo's size rule: gesture engine hook
`use-habit-card-gestures.ts`, overlays `habit-gesture-overlays.tsx`, lock width as
`SWIPE_LOCK_PX` in the pure helpers. Gates: tsc 0, lint 0 errors, 31 suites /
482 tests, build clean, 13 routes. Still not visually verified (no device /
component harness here), and the sticky-panel reading of the owner's sentence is
our interpretation — flag on the report to change to apply-and-close if wrong.


**`B4` round 4 — desk geometry reversed on owner instruction (SHIPPED):**
minutes after round 3 the owner gave the visual geometry: "don't resize the
card, move it as it is, and put the options right to the card outside the
card." The locked state dropped the margin/width reflow for a plain
translateX — the card translation happens in full, and the rectangles hang
`right: 100%` (immediately outside the card's left edge) on a child of the
transformed card surface, so they are flush against the moving card at all
times, with no choreography at all — the card and panel move as ONE piece.
Because a translated full-size card extends past the row's right edge, both
view wrappers (list + heatmap) gained `overflow-x-clip` — deliberately: a
transformed child WIDENS the document's scrollable overflow and would let the
entire page be panned sideways; the clip makes the card's far side simply
slide past the edge instead. The options column is now mounted on EVERY
counted card (opacity 0 at rest, `pointer-events: none` until locked) and
fades via CSS (`opacity 140ms`), so open and close are continuous. Gates:
tsc 0, eslint 0 errors (touched files), 31 suites / 482 tests, build clean,
13 routes. Still no visual verification (no device/harness) — this also means
the round-3 "nothing ever overflows" claim is now obsolete by design.

- **HEAD after this commit:** B8 remaining scope (note/Why/identity/2-min) **DECLINED** 2026-11-04; B9 already declined. Both are closed. Working tree clean; next feature to decide: A8 (trust message on landing page) or B11 (habit stacking).
- **Gates (B8 decline update, 2026-11-04):** no code touched — main_plan.md line updated only.

- **HEAD after this commit:** C2 mobile fixes — cross-day auto-assignment bug (yesterday getting today's text) root-caused to empty-row keys missing `dateStr` (`g${startMin}` shared across days); mobile top+bottom drag handles always visible (was hover-only); remembered-category flash now fires on first keystroke before state lags on mobile.
- **Gates (C2 mobile fixes, 2026-11-04):** tsc 0; eslint 0 errors on touched files (1 pre-existing react compiler warning remains, 80 warnings total); 53 suites / 750 tests; `next build` pending. **What changed:** (1) `rowKey` now accepts optional `dateStr` — empty rows keyed as `e${dateStr}__${startMin}` instead of `g${startMin}`; `buildDayRows(liveBlocks, dateStr)` passes date through; all `rowKey` call sites updated to pass `dateStr`; (2) `BlockDragHandle` gains `position="top"|"bottom"` — both edges draggable; grip pill always visible on touch via `@media (hover: none)` CSS; (3) remembered-category `showRemembered` now checks `firstCharKeys[key] || inputValue.trim().length === 1` and `onChange` sets `firstCharKeys[key] = e.target.value.trim().length === 1` so it fires on the exact keystroke before state lags; (4) `handleGhostGone` useCallback removed (was React Compiler error). Touches `src/lib/utils/block-resize.ts` (+ tests still pass — backward compatible when dateStr undefined), `src/components/schedule/block-drag-handle.tsx`, `src/app/day-schedule/page.tsx`, `src/app/globals.css`.

- **HEAD after this commit:** B9 declined — context tags (`@morning` / `@gym` / `@home` / `@computer` / `@anywhere`) not built; habit priority remains shipped under S2, energy levels remain declined. No code change, no schema change.
- **Gates (B9 decline, 2026-11-04):** no tests, no build — no code touched. `main_plan.md` updated to `DECLINED` and this file. **Named skip:** context chips on cards, context filter/sort, and context-fed recommendations all not built.


**PERF-7 round 2 - scroll-jank sources deleted on owner request (SHIPPED):**
owner report: scrolling/lag feels janky. Biggest contributors hunted by
surface: (1) the fixed app header and bottom nav each ran a live
`backdrop-blur-md` pass that re-sample the scrolling content underneath every
frame - both are near-opaque tints now with NO blur; same treatment for the
day-schedule, template-library and onboarding sticky headers. (2) The
heatmap painted a multi-layer `boxShadow` on EVERY completed cell of its
~365-cell matrix - the always-on faint glow is gone, emphasis stays on the
opened-day ring and today. (3) `background-attachment: fixed` on the body
(its paint couples to every scroll frame on desktop engines). The
day-schedule category picker's 24 `data-blur-essential` cards are untouched -
the picker z-order fix depends on that blur as the containing block. Gates:
eslint 0 errors (touched files), tsc 0, 31 suites / 482 tests, `next build`
compiled clean. Not visually verified per-pixel (headless only) and no
device FPS measurement (the PERF-7 gfxinfo clause remains owed).



**PERF-19 — heatmap re-render isolation + one delegated click (SHIPPED):**
owner brief: the ~365-cell 52-week matrix re-rendered entirely whenever any
unrelated parent state changed, and mounted a click listener + a tooltip on
every cell. Canvas was evaluated and rejected — 365 static DOM nodes are
inside the compositor budget once re-renders are isolated, and DOM keeps theme
tokens, focusability and screen-reader names — so the fix is isolation + paint
diet. New architecture: the grid became a PURE memoized component
(`habit-heatmap-grid.tsx`: no hooks, no store access; one data memo bakes every
day’s fill/flags and the counted partial ratio) behind a thin wrapper
(`habit-github-heatmap.tsx`) that subscribes to PER-HABIT store slices
(`s.historyLogs[habitId]`, `s.historyValues[habitId]`) — safe because the habit
store replaces each habit’s map object on write to that habit only, so another
habit’s completion runs nobody else’s selectors. ONE click listener on the
scroll container resolves the day via `data-date`/`data-future` (was per-cell);
per-cell `title` dropped for a compact `aria-label`, `hover:*` and
`transition-all` dropped, dead `showLegend` removed; the page serves all cards
through a single stable toggle callback. The interaction contract is verified
unchanged: clicking a NON-selected day first selects it; a second click toggles.
Functional check on the seeded production build (headless Chrome, 2 habits incl.
a counted partial): 728 cells render, select → complete → un-complete →
future-day select all resolve through the single delegated handler, partial
alpha 0.576 (value 2 of 4), zero console errors/warnings. **Durable lesson for
verify scripts:** the app auto-creates its own Lv.1 profile on first load and
`getOrCreateUser` takes `users[0]` — a seed that merely ADDS a profile loses
(the page never shows seed-user habits); the seed must CLEAR profiles (and
habit logs) before its puts. Also: the 52-week matrix ends at the current
week’s Sunday, so future-day cells only exist within the current week; and a
completed cell serializes as `rgb(...)` while tints/partials are `rgba(...,
alpha)` — a parser must look at background-color specifically or the
box-shadow’s alpha matches first. Gates: tsc 0, eslint 0 errors (touched files;
3 pre-existing unrelated warnings in edit-habit-modal), 31 suites / 482 tests,
`next build` clean. Still owed: device-side FPS/jank measurement (same bucket
as the PERF-0/9 gfxinfo check); isolation is code-verified, not
render-count-verified.


**M24 — heatmap trailing blank column (SHIPPED):** owner instruction: one
empty space to the right of the matrix’s last column, exactly one column
wide. The last column IS the current week and sat flush against the right
scroll edge. Added inside the pure grid (one aria-hidden filler column + the
matching month-label slot), so both renderers — habit-card matrix AND edit
modal — get it from one change; filler cells carry no `data-date`, so the
delegated click handler can never target them. All PERF-19 functional
assertions re-run green after the change (728 interactive cells,
select/complete/un-complete/future-select, partial alpha 0.576, zero console
errors); screenshot confirms the trailing room. Gates: tsc 0, eslint clean
(touched file), 31 suites / 482 tests, build clean.


**M25 — heatmap windowed to 16 weeks + pager, vertical swipes freed, instant habits-screen open (SHIPPED):** owner instruction (after M24): show the last 16 columns instead of the full year, add arrows, fix the matrix blocking vertical page swipes, and iron out the habits screen’s open delay; "look at how the similar apps solve these issues." Three roots — **(1) render burst:** every habit card mounted its whole ~365-cell matrix in one commit; the wrapper now renders a 16-week WINDOW out of the unchanged full-year data memo (the edit sheet keeps year-honest totals) through pure helpers (`heatmap-window.ts`, 9 tests): default window sits at the newest weeks, ‹/› page in 4-week steps on their own row above the matrix, ends disable, hidden when data fits. 728 → 224 cells on the seeded screen. **(2) scroll trap:** deleting the inner horizontal scroller (it was a nested scroll container) was possible once 16 weeks fit; the matrix has explicit `touch-action: pan-y` and no scroll ref anymore. Scripted proof: a vertical puppeteer touch drag STARTING on a cell scrolls the page (scrollY 205px in the harness). **(3) open delay:** the real double-work was the old default-heatmap-then-saved-view swap (mounting all matrices TWICE when List was saved) plus the empty-state flash on cold opens; viewMode now starts UNKNOWN behind a skeleton gate and resolves before any card content mounts (skeleton-first, per Loop/Streaks-style screens). Verified with a tight sampling probe: with List saved, 40 samples/4s show ZERO heatmap cells ever and real rows render. **Honest measurement:** headless warm navigation into /habits before/after with the identical script: median 347 vs 353 ms — a noisy wash on desktop; the structural change (fewer nodes, no double mount) is the device-side one. **Durable lesson:** in a Chromium page, ANY nested `overflow` scroll container intercepts pans; if inner content fits the card, deleting the scroller beats micro-managing `touch-action`. Seed/hydration race of the verify harness bites intermittently — every probe that reads app data needs the re-seed insurance loop. Gates: tsc 0, eslint clean (all touched files), 32 suites / 491 tests (9 new window tests), build clean, harness full green; port 3100 killed each time.


**M26 — week pager moves into the month-label band (SHIPPED):** owner follow-up with a screenshot after M25: dead space on the right of the heatmap cards; arrows must flank the row where the month names sit. The standalone pager row is gone; the pure grid takes optional left/right render slots on the month-label band, whose nodes the wrapper builds (memoised — grid React.memo stays valid) and whose band spans the FULL card row now (not just the matrix) with a flex spacer eating the dead space between the trailing blank column and the right arrow. The band grew to control height (24px) and the M/W/F/S stub matches; buttons are 24px targets. Month labels stay bottom-anchored over their columns; the same change covers the edit sheet. Harness re-ran green (224 windowed cells, pager paging and disabled ends, swipe-through, zero console errors); screenshot verified. Gates: tsc 0, eslint clean (touched files), 31+1 suites / 491 tests, build clean.


**M27 — heatmap centers on wide cards (SHIPPED):** owner follow-up with a wide-screen screenshot after M26: the month band stretched full-width while the matrix stayed glued left — one giant void before the right arrow. The matrix unit now CENTERS in the card: the day-label column (M/W/F/S) moved into the shared grid so it travels with the matrix, and the month band’s middle group mirrors the label-column width with a couple-percent-tight spacer so month-label slots stay locked above their columns at every width; the freed space splits evenly both sides. The wrapper’s old label column + spacer are deleted. Same for the edit sheet via the shared grid. Harness full green after; wide-viewport (820px) + phone-width screenshots verified. Gates: tsc 0, eslint clean, 32 suites / 491 tests, build clean, port 3100 killed.


**M27 fix — day labels aligned to the matrix rows (SHIPPED):** owner crop showed M/W/F/S two rows below the matrix rows. Measured in-browser: label centers sat +28px off, uniformly — the label column’s old compensating top spacer survived M27’s restructure and double-counted the month band’s offset (band 24+4 above the unit + spacer 24+4 inside the column). Spacer deleted; after: M center == row-1 center, S == row-7 (both 453.3 / 537.3 in the probe), harness full green. **Durable lesson:** when a layout half moves into a component, its compensation spacers move OFF — re-derive alignment from the DOM, don’t carry it over; the align-probe script (`%TEMP%\opencode\verify\perf19\align-probe.js`) measures label/row centers and is the tool for any future matrix change. Gates: tsc 0, eslint clean, 32 suites / 491 tests, build clean, port 3100 killed.


**S3 declined (both variants) \u2014 plan updated, no code:** owner asked what "S3" was; briefed that the research docs give the ID two meanings - energy level tags (folded under B9) and a pre-habit 5-minute nudge (only in the integration roadmap). Decision 2026-10-20: **decline both, do not re-open without a product reason.** An `S3` DECLINED line was added to main_plan.md in the S-series and `B9`'s wording was corrected: priority is shipped (S2), energy declined, B9's remaining scope = context tags. No schema or code change. Next-queue candidates unchanged: B13 (pause/archive + 14-day reminder), B1 (searchable template library), B2 (remaining form fields); owed device-side checks and ADR items otherwise.\n

**BEFORE-BUILD BRIEF on S15 was stale - corrected before anything committed:** I briefed S15 as NOT BUILT and proposed gesture zoning; the other session had already shipped it (`9d2ba4e`: swipe-right on hour slots cycles review status, swipe-left edits) and then **removed the empty-area day-swipe** (`2eadd00`, "remove swipe gestures on empty slots"). Owner instruction 2026-10-23 stands as the ruling on the feature: **"don't make it more complicated, keep the swiping thing simple, don't add anything more"** - i.e. NO edge-band/header overlay ideas on top, keep the slot gestures as they are. A prior version of this entry said "S15 declined"; withdrawn as factually wrong (it is SHIPPED, partly retracted by 2eadd00; the plan line may need that retraction noted). No code change from this session.


**B2 — cleaner habit forms (SHIPPED 2026-10-25, owner-approved with live preview; loop broken — supervisor implemented directly, disclosed):** both habit-form modal pages were reorganised: essentials first (name → icon → domain → schedule → time anchor → habit type → counted unit/emergency minimum), everything optional folded into **named** groups — "Motivation" (trigger + reward; trigger hidden for quit habits), "Look & priority" (priority + colour), edit-only "Keystone habit" (S19 owner decisions preserved: ask-before-replace, no clear path) — replacing the single generic "Advanced settings" drawer, which is deleted. A **live preview card** sits before the save button and mirrors the habit-list card (same tokens, same `getHabitColor` precedence; quit habits use the `border-error/30` class — no raw hex, no var+alpha concatenation). Its four sentences (schedule/period/goal/priority chip) come from `habit-form-summary.ts` (13 tests taken red first) so the create and edit wordings cannot drift. All ALL-CAPS mono labels are readable text now. The duplicated option lists and field blocks between the two forms became shared components (`habit-form-options.ts`, `form-section.tsx`, `habit-form-preview.tsx`, `schedule-picker.tsx`, `time-anchor-picker.tsx`, `icon-grid-picker.tsx`, `domain-picker.tsx`, `priority-color-picker.tsx`) — the unification also removed the one real drift the duplication had already caused (create icon tiles h-11 vs edit h-12). **Save payloads, schema, keystone flow and template quick-add are unchanged (rule 19; probe-verified).** Deliberate scope cuts (disclosed to owner): no new fields (Why/identity/note stay with `B8`), no per-habit reminders, no energy (declined), no duration. **Probe lessons, permanent:** (1) headless Chrome DEFAULTS to dark `prefers-color-scheme` — a "light-mode" screenshot from a browser without `emulateMediaFeatures` pinned light is actually dark; pin BOTH passes and assert `documentElement.classList`. (2) The probe's own seed wrote `emergencyVersion` as a NUMBER while the schema (`db.ts`) declares string and every write path keeps a string — `5.trim()` then blew up the edit save. When a probe fails through a field-type mismatch, check the probe's seed against the declared schema before suspecting the app. (3) Habit creation auto-pins the first habit as keystone (page.tsx `!user.keystoneHabitId → created.id`), so an edit-sheet keystone test always runs the ask-first path. Gates: tsc 0; eslint back to the 8-warning baseline, 0 errors; 42 files / 603 tests (13 new, red-gated); build clean; **34/34** browser probe checks covering both forms, both themes, quick-add path, payload shape, keystone ask-first + move, and rule-19 unchanged-field preservation; servers killed (3100/3000/3001 confirmed free). PROBE SOURCE ARTIFACT: `%TEMP%\opencode\verify\b2\probe.js` (+ `results.json`, 4 screenshots).


**Streak vocabulary retired from the plan (docs-only sweep, 2026-10-26, owner note: "there is nothing like streak in our system right now - update everything in the main_plan accordingly, then re-brief B13"):** the web has had no streak since `B25` (2026-10-19) - counters are **derived days done** - but the plan still spoke the old language in eight forward-looking places. Reworded onto days done, each with a dated stamp: the screen-inventory rows (Habits / Shop / Gamification), the S1 flame note (the web chip reads days done; legacy field writes survive only as the Kotlin feed), C3's pending header, E2 (retitled), HD8 (defence alert framed on a long days-done history), HD18 (vacation/pause; the freeze idea stays retired), G10 (best days-done run), FD2 and AI-8 (recovery after missed days, not resets), F8 now **`RETIRED with B25`**, and B13 gained a count-safety note (a pause can bend no number because every counter is derived from never-moving `habitLogs` rows). Historical shipped/defect lines keep their original wording on purpose - they are records, not claims. One change-log row added at the top of the Date/Change table; F8 is the only status change. **Durable lesson: when a shipped revamp retires a product concept (streak to days done), sweep the plan's forward-looking lines in the SAME commit as the feature - eleven lines waited seven days for the owner to catch the drift.** Verified: all 35 streak lines itemized and dispositioned; every remaining open-line hit is either a deliberate rewording stamp or a legitimate history reference; the new row sits newest-first; nothing else matched during the abort-retry cycles.

**Dev-server font error repaired (environment, no code change, 2026-10-26):** `next dev` failed at startup with `Module not found: Can''t resolve '@vercel/turbopack-next/internal/font/google/font' / `next/font/google queries have exactly one entry` out of the Playfair module in the root layout, while the production build was green and no layout code had changed. Cause: a stale/corrupt `.next` cache (Turbopack dev font import map), likely a dev session interrupted mid-first-compile. **Durable lesson: when dev alone fails on `next/font` internals, wipe `.next` and cold-restart BEFORE touching layout/font code; the same symptoms with a green production build are a cache signature, not an app bug.** Verified: wiped `.next`, cold dev start, `GET /` 200, fresh `.next/dev/logs/next-development.log` clean of font/module errors; dev server killed after; ports 3000/3001/3100/3101 clear.

**Counted-card hold made consistent (B4 round 5, 2026-10-26, owner report — direct implementation, disclosed):** "sometimes the edit habit thing opens, sometimes the new D1/D2 thing." Root cause: on a touch device the long-press ALSO fires the browser's `contextmenu` event, and `use-habit-card-gestures.ts` still routed that to `onEdit` for every card — so on a counted card the hold timer (400ms → session) RACED the contextmenu (~500ms → edit sheet), and either tiny finger drift (which clears the hold timer but not the browser's event) or plain timing decided what appeared; a long-press on a **heatmap cell** opened the edit sheet purely by BUBBLING (the spacer stopped touch/mouse-down but not contextmenu). The routing now mirrors the hold: counted card body/header → session (`onHold`, idempotent), simple/avoid → edit as before. The owner-decided exceptions stand untouched: month-matrix/heatmap **cells** keep tap-to-toggle and nothing else (their tiles now stop the contextmenu bubble — nothing opens from a cell hold), and the **water bar keeps long-press fill-to-target** (owner chose keep over session on 2026-10-26; the fill remains reachable through the bar and the swipe-right All Done option). **Durable lesson: on touch, every long-press feature must also own the `contextmenu` event — the browser fires it as part of the same physical gesture, and an event that only stops the downs but bubbles the contextmenu ships a half-fixed gesture.** Gates: tsc 0; eslint 0 errors (3 pre-existing calendar warnings); 603 tests; build clean; 12/12 probe checks (`%TEMP%\opencode\verify\hold-route\probe.js`): hold/contextmenu on counted body → session only (no stacked edit), simple hold completes + contextmenu opens the history-tab edit sheet (its tab-switcher label is the marker, NOT "Save Changes" — that first run's 11/12 was a probe-marker miss, not an app miss), heatmap header → session, heatmap cell → nothing + DB untouched, selected-date tile → fills the day, bar → fills to target. Probe notes: synthetic `MouseEvent('contextmenu')` on the h4 bubbles to the React handler fine, but it does NOT substitute for a real mousedown hold (the tile's own long-press fill needs the real down/up pair).

**B13 — pause / archive / 14-day quiet review (SHIPPED 2026-10-26, owner-approved 1A/2A/3C — swarm path failed again (`spawn opencode ENOENT`), supervisor implemented directly and disclosed, per precedent):** three owner decisions shipped with two extras: **(1A)** a quiet review card at the top of the habits screen, offering Pause / Let go / Keep PER 14-day-quiet habit (never auto-archives); dismissing stores WHICH habit ids (`odyssey_b13_review`, read only post-hydration), so it re-opens only when a NEW habit crosses 14 quiet days — any logged day, including a B16 emergency-minimum fill, counts as a touch; never-touched habits age from their created day. **(2A)** Let go = soft-archive (`deleteHabit` unchanged) with a restorable archive — the archived SECTION renders only when non-empty AND the header archive icon (count badge) was tapped; empty archive answers "Nothing archived yet"; `destroyHabit` (true delete incl. `habitLogs`) is reachable ONLY inside the archive behind a two-click confirm. **(3C)** pause = chips 3/7/30 + custom 1–30 (`normalizePauseDays` int 1..30, `pauseUntil` Hinnant civil-calendar string math — no Date timezone parsing). **Pause is a DATED WINDOW, not a flag** (ADR 0006): exempted at the ROOT in `isHabitScheduledOnDate`, so frog, S22 hero, planner counts, weekly reports and the done/total header all de-expect by construction; keystone and wallpaper are the two surfaces that additionally DROP the habit (resolveKeystoneHabit skips paused-today — the pin returns on resume — and `orderHabitsForDisplay` moves paused habits to the bottom, where they render as quiet identity rows, not swipeable cards). Resume clamps the window to yesterday so deliberately-paused past days read as rest in every report (derived counters bend nothing, B25). **Store fix found by the probe:** a 3-day pause originally wrote `pausedUntil = today+3` and the inclusive end day made the chip read "4 days left" — the store now writes `+ (days-1)` so the number chosen is the number shown (the pinned pure-contract `pauseUntil(today, days)` byte-untouched, 611 tests green). Gates: tsc 0; 611 tests (8 new acceptance-contract, red first); build clean; 26/26 probe checks. src: `habit-lifecycle.ts`, `habit-colors.ts`, `keystone.ts`, `wallpaper-habits.ts`, `habit-store.ts`, `db.ts`, 4 new components, `page.tsx`, `edit-habit-modal.tsx`, `docs/adr/0006-habit-lifecycle.md`, probe at `%TEMP%\opencode\verify\b13\probe.js`.

**B5 — one colour source for the schedule screens (SHIPPED 2026-10-28, owner approved "implement it"; swarm path broken as before — solo with the same gates, disclosed):** the planner had already extracted its schedule-category palette to `planner-category-style.ts`, but the day-schedule kept a private exported near-duplicate that had drifted two ways: `admin` folded to Sync/sky there while the planner painted it Work/violet, and the work label split "Deep Focus" (planner + its picker) vs "Deep Work" (day-schedule + its picker + the allocation legend). Merged: `CategoryStyle` extended to the superset both screens need (`key`/`shortLabel`/`dotClass` join the planner's `accentGlow`; day-schedule's dark `border-l-*-400` variants adopted — which also makes true the shared module's own "every value carries a light and dark pair" comment); day-schedule `getCatStyle` deleted to a two-line non-exported delegation (`normalizeCategory` stays — hour inference is a different job); `admin`→Sync in the shared module AND in the planner's grouping helper `getCategoryType` so grouping and painting cannot disagree; work label settled on **"Deep Focus"** everywhere (the allocation legend's own comment says its names exist to match the hour cards — the cards win; display-only, stored id `work`). Drift-proof test red-first (`planner-category-style.test.ts`, 6 tests): every storable category incl. legacy `habits`/`buffer` resolves to one hue across dot/glow/border, a branch's dot and glow can never name different rgb triplets, and an fs guard asserts the day-schedule defines no `getCatStyle` of its own. Left as-is per rule 20 (`shortcut: hues already agree, upgrade when a category hue changes or a fourth palette appears`): allocation-bar's fill map, distribution-modal's inline classes, both pickers' chips. Wallpaper half stays Phase 5 — BUG-1 re-opened to `PARTIAL` with its DoD half-done. **Probe learnings (durable):** (a) Chrome reports Tailwind v4 colours as `lab()`/`oklab()` strings — computed-colour assertions must compare equality between elements, never hardcode `rgb()`; (b) a card carrying `border border-l-4 ${leftBorder} ${cardBorder}` gets its LEFT edge overridden by a `dark:border-*/25` full-border variant in dark mode (variant utilities sort after `border-l-*` in the generated CSS) — same on both screens since both share the values, but it means the *left edge in dark* is the cardBorder colour, not the leftBorder colour; (c) the day-schedule renders block titles only in edit-mode inputs (`inputCount: 0` otherwise) — the reliable card anchor is `[class*="border-l-4"]` whose text holds the start hour AND the category label. Gates: tsc 0; eslint 0 errors (27 pre-existing warnings, none in touched regions); 629 tests (6 new); build clean; **18/18** probe (`%TEMP%\opencode\verify\b5\probe.js`): 5 seeded category blocks measured on both screens in both themes — same category → same computed colour everywhere, dark 400-variant classes on both screens' vitality cards, light≠dark actually paints, day-schedule work card shows "Deep Focus"; zero page errors; 3100 killed by port PID, 3000/3001/3101 verified free.

**B1 revision — no preview screen between a template tap and the editor (owner instruction 2026-10-28, same day as B1 shipped):**  "when the user click on the habit template and the +add button then don't open the extra screen in between, open the habit edit page, and when the user click on the save & start habit then add the habit." The full-preview panel built earlier that day is REMOVED from the template browser: tapping a template card or its +Add button now opens the edit page pre-filled (the pre-B1 behavior) and nothing is written until Save & Start Habit. `TemplateDetailPreview` survives only as the share-link import offer on the habits screen, where the spec's "import a preview" still applies. Add-all keeps its confirmed sweep (the one write-without-form path, by design). The +Add tooltip changed to "Open it in the editor — saved from there" so it no longer claims a direct add. Gates: tsc 0; eslint 0 errors (same pre-existing warnings); 623 tests; build clean; **34/34** probe re-run: card tap → pre-filled editor → close-without-save writes nothing; +Add button → same path; add-all arm/sweep still verified with db checks; import offer/decline/malformed unchanged; zero page errors; 3100 killed, other ports free.

**B1 — searchable template library: add-all + full preview + share links (owner scope 2026-10-28, direct implementation, disclosed):**  "do the add-on+prview+sharing thing" — full B1 scope, one feature, one commit. Much of the line already existed (search, pack chips, quick-add, edit-before-add, goal ordering, duplicate-hiding) — the plan's `NOT BUILT` was stale; shipped here are the three missing pieces. **(1) Full preview:** tapping a template card opens a detail panel (days, time of day, description — previously dead data — and the science note) with Add / Tweak before adding / Back; the panel is the shared `TemplateDetailPreview` and its lines come from `habit-form-summary` so preview wording cannot drift from the live form. **(2) Add-all:** a per-pack `+ Add all (n)` chip, hidden on "All Templates" and at zero, two-tap confirm (armed tap writes nothing); the sweep reuses the exact single-add chain (guards + 150/450ms animation, 90ms stagger), respecting the current search. **(3) Share links:** the edit sheet's "Share this habit as a link" encodes the SAVED habit into a self-contained `…/habits?import=…` URL (the habit rides inside the link — local-first, no accounts, no server); the habits screen strips the parameter on read and shows an once-only offer card; Add walks `handleCreateHabit` (identical write, rewards, keystone rule — an imported habit cannot differ from a crafted one); quit habits import as quit habits; malformed links answer plainly and write nothing. New pure module `habit-share.ts` (validated trust boundary: length caps, never throws, weekdays never empty) with 12 red-first tests. Deliberately NOT shared: cue/reward (personal), priority/colour (form defaults). **Learnings:** (a) the browse list's `div.group` class is shared with habit cards BEHIND the modal — any probe DOM capture or click-by-structure must scope to the modal `form`, or it grabs the page behind; (b) a click dispatched on the modal's inner form never closes it (the form's own handler stops bubbling) — probes must click the overlay itself; (c) `handleCreateHabit`'s toast quotes the habit name, so absence checks for a just-added template must wait out the 3s toast or scope to the modal. Gates: tsc 0; eslint 0 errors (same 4 pre-existing warnings); **44 suites / 623 tests** (12 new); build clean; **42/42** probe (`%TEMP%\opencode\verify\b1\probe.js`): preview open/add/tweak/back, add-all arm-then-sweep with db verification of every swept name, import offer add/decline/malformed + param stripping, zero page errors; server start/verify/kill one chained command, 3100 killed, 3000/3001/3101 free. Not browser-verified: the edit-sheet share button's clipboard write (codec + types cover it; clipboard needs permissions the probe doesn't grant) and dark-mode rendering of the new panels (standard tokens only).

**B13 — archive relocated to the profile page (owner instruction 2026-10-26, direct implementation, disclosed):**  "remove the archive icon from the habit page, put it on the profile page, make the habit page + New Habit button as it was before." The habits header is byte-back to `Habits & Routines` + the New Habit button (no icon, no badge); all archive state, handlers and render left `src/app/habits/page.tsx` — only the review card's pause/resume/let-go and the paused rows stay. New `src/components/habits/archived-habits-card.tsx` hosts the archive on `/profile` (between the local-data badge and Account & Data Actions): count line, Restore, and the two-click delete-forever, with the same empty-state copy when nothing is archived. **Two hazards fixed at the store while moving the launch site:** (1) restore/destroy now happen OFF the habits screen, and both the cache mirror and the non-force fetch early-return could have painted a stale or destroyed ghost on the next habits visit — `restoreHabit`/`destroyHabit` now drop `clearHabitCache(userId)` (read the row first for its userId), the same precedent `clearAllHabits` has; (2) the card works on a COLD `/profile` visit by falling back to the user-store id when the habits store was never loaded, and Restore force-refetches (`loadedUserId || user.id`) because the habits-page store is a session singleton whose non-force read would never see the restored row. Let-go copy now points to "your profile" everywhere (toast, edit sheet hint, review button title). Gates: tsc 0; 611 tests; eslint 0 errors (4 pre-existing profile warnings); build clean; **29/29** probe checks incl. archive icon absent from the habits page, cold-profile restore, and back-on-habits verification.

**Counted-habit session feature (timer + counter + unit presets) — shipped 2026-10-25 on owner instruction (D1/D2 moved to PARTIAL, see main_plan):** counted habits now pick a unit from preset chips in BOTH habit forms (Time ⏱ default 25 / Pages 📖 20 / Glasses 💧 8 / Reps 💪 20), plus **Custom**, which splits the fields into a two-column amount-left / unit-right pair. A custom unit is ANY non-preset id — clicking Custom just **clears the field** and a literal `"custom"` is never written, so legacy free-text units keep working and editing a habit never silently renames its unit (the custom column pre-fills whatever is stored). Time behavior is derivable from the unit *string* alone (`timeUnitMinuteFactor`: min/minute/mins/minutes/time→1, hr/hrs/hour/hours→60, else null) — no schema change, and "minutes" typed by hand before this feature still opens the timer. **Press-and-HOLD on a counted habit card now opens a session page instead of completing it** (new `onHold` in the gesture hook, owner instruction; simple habits' hold-to-complete is byte-untouched; counted swipe-right options unchanged). Time units get the timer: countdown from the daily target with Start/Stop/Restart; **reaching the target completes the day through the ordinary `setHabitLogValue` path** (confetti/streak/days-done identical to a tap) and the clock keeps counting UP past it; pause/close bank `max(already-logged, floor(elapsed))` — the **deliberate max model: timer minutes are never additive across runs** (a second run below the banked total doesn't record; marked `shortcut:` in code — additive minutes would need a per-day banked ledger first). Restart resets the clock only and never un-completes a banked day. Non-time units get the counter: −/+ steppers with press-and-hold repeat (accumulator ref, not a stale `value` closure), tap the number to type an exact amount (Enter commits, Esc cancels, clamps to integer ≥ 0 — unclamped increments match the water-bar precedent), and a set-to-target chip. "Edit habit" inside the session stacks the edit sheet ABOVE it (session stays mounted through the detour; timer survives; after save the session refreshes from the live store, after delete it closes). Counter writes route through the same store path as the card's water bar, so the heat fill/streaks move exactly as they do for a tap. **Playbook (approximated — fleet dispatch is broken here, `spawn opencode` ENOENT; supervisor implemented directly, verifier ran anyway and is disclosed):** red gate first — two test files taken red on missing modules (`habit-units.test.ts`, `session-timer.test.ts`; wall-clock timer accounting is pure, every function takes `now`, no fake clock needed in tests) → 19 tests green → then the full suite. **Verifier findings, dispositioned:** (1) MAJOR — cross-run timer minutes are not additive while every other counted path is: accepted as the shipped anti-destructive model, limit now marked in code, surfaced to owner; (2) the timer view's 500ms tick effect re-arms on page-wide re-renders (inline `onSetValue` arrow in its dep list) — harmless today, noted for a future fast-re-rendering surface; (3) session mount is now keyed by habit id (one reactor flag on a latent hook-state reuse); (4) eslint could not run inside the verifier (env) — run by the supervisor after: 0 errors, and 8 warnings in the touched folder are identical with the diff stashed = all pre-existing. **Probe lessons (probe-only, no app defect):** the edit sheet's dismiss handle is a DIV (`title="Click to dismiss"`) — a probe that clicks only `button[title=…]` silently clicks nothing and a session-under-sheet check passes spuriously (name text visible through the open sheet); holds that "fail" in a 390×844 viewport are usually the row below the fold — `scrollIntoView({block:'center'})` + re-measure before aiming; the timer caption renders `REMAINING` uppercase (case-sensitive match misses). Gates: tsc 0; eslint 0 errors (warnings unchanged vs baseline); 41 suites / 590 tests (19 new); `next build` clean; **26/26 puppeteer probe checks** on the production build with a ×240 fake clock seeded 09:00 (unit picker incl. custom columns preserving stored unit/target, timer countdown→banner→count-up→stop banks overshoot→restart keeps day, counter +3→typed 12→set to 20 completes day, simple hold regression, session→edit-stack→return, zero page errors); 3100 killed. Limits: no "Why" panel, no Pomodoro layout (D2 stays PARTIAL); timer banking max-model (above); no unmount flush but every reachable unmount banks or has nothing to write; session spanning midnight writes to the new selected date (bench edge, non-destructive); probe harness lives in `%TEMP%\opencode\verify\d1-d2\probe.js` (webpack-free, runs against `next start` on 3100).


**S18 shipped — the schedule plate warning (built under the loop-supervised playbook):** an amber one-liner on the schedule page when the saved day exceeds its waking window ("You’ve planned 24h of a 17h waking day — 7h over."), silent otherwise. Playbook followed: red gate first (`day-load.test.ts` — 9 tests → 10 after two adjudications), scout recon (read-only) armed the decisions, worker built under exactly three edit claims and never verified its own work, the verify-repeat loop ran tsc/eslint/vitest/build each round, and the adversarial verifier ran EVEN AFTER green — it caught two real blockers: (1) a date flip could print the PREVIOUS day’s verdict (store keeps one `blocks` array; banner now hidden while `loading`), and (2) the sleep match now forgives backup spellings (trim + includes, like every other read path). Gate-amendment lesson: my test #5 seed had 23:00–24:00 sleep with “… the rest of waking” — no data-derived rule yields “waking 17” from a 1-hour sleep slot; the worker correctly STOPPED instead of inventing semantics, and the supervisor corrected the scenario to the intended 7h autofilled night. **Durable lesson: when a worker stops on a contradictory gate, that is the loop working — adjudicate by fixing the gate, not the hopes.** Gates: 34 suites / 501 tests green, tsc 0, eslint 0 errors on touched files, build clean, scripted probe PASS (overfilled seed → verdict; light seed → silence), port 3100 killed. Known-inherited caveats: allocation box’s own "Scheduled: 2h" counts differently than the plate (two pre-existing definitions now visibly side by side; the plate matches the stats popup by construction); no banner component test (repo has no UI harness — disclosed); cross-midnight sleep parses as one asleep hour (inherited `blockHourSpan` semantics, no writer produces such blocks today).
**S24 shipped — milestone popups on days done (loop-supervised):** the completion that crosses a rung (3/7/14/21/30/60/100/365 days done) opens a popup naming the habit — trophy, "<N> days done", one narrative, "Keep going", confetti unless reduced motion — once per habit+rung, never replayed on reload. Built on the counter users see: `currentStreak` is retired web vocabulary (ADR 0005) and the cards render days done, so the shipped achievement ladder was extended and its 3-second toast replaced. Detection watches the days-done MAP (one place for all seven completion surfaces, including the edit-sheet heatmap that has no page callback). **Two supervisor-lesson corrections:** (1) my first gate pinned `currentStreak` semantics — the scout proved that counter is retired, so the gate was RETIRED and rebuilt on `achievements.test.ts`; authoring a gate on a wrong premise is the same failure as S18's test #5, and the fix is the gate, not the hopes. (2) The prompt screenshot exposed a real shipped bug the tests could not see: `ui/dialog.tsx` / `ui/button.tsx` still used shadcn tokens this project never defines (`bg-popover`, `text-muted-foreground`, `text-primary-foreground`), so **the dialog panel was fully transparent** — rank-up had shipped that way. A Tailwind class naming a missing token fails silently (no build error), so probes must assert `getComputedStyle(panel).backgroundColor` is not transparent, not just that the text is present. Verifier blockers fixed in round 2: missing 21 rung, two false narratives (365 days-done is not a calendar year; "not a round number" on 100), a 19.7 KB gz dialog-kit regression into the `/habits` first load (now `next/dynamic` + `ssr:false`; confirmed absent from the build manifest), dead confetti on a second habit (guard keyed habit+rung, reset on dismiss), and an `open` prop that could never be false. **Seed lessons (new):** do NOT clear `profiles` — the store re-creates a Lv.1 profile the moment it observes an empty list, and primary-key order puts that uuid FIRST, so the seed is silently ignored; instead read `profiles[0]` and write into the app's own user. The habits screen defaults to the HEATMAP view, so the completion ring only exists after setting `odyssey_habits_view = "list"`. An uppercase eyebrow makes `innerText` read "MILESTONE" — match case-insensitively. Gates: 33 suites / 505 tests, tsc 0, eslint 0 errors, build clean, probe PASS in light AND dark, port 3100 killed.
**S19 shipped — keystone habit pin (PARTIAL: the 1.5x XP multiplier deferred by owner decision):** one habit per user is designated from a row at the top of the habit edit sheet's Advanced settings (owner decision 2026-10-23 — deliberately one level deep; the automatic first-habit pin is the discoverable path), and replacing an existing keystone asks first — an inline alert names both habits with "Replace keystone" / "Keep current", and with no keystone set it applies immediately. The keystone renders first in BOTH habit views (list + heatmap) with one shared second-line "Keystone" marker, and keeps a permanent place at the front of the wallpaper's rotating four on both web surfaces (preview and generated canvas). Storage is an optional `Profile.keystoneHabitId` (ADR 0006, no Dexie bump) written through the existing partial profile patch; the id is a HINT, so a missing or archived habit resolves to nothing and archival retires the pin with no cleanup write. The first habit a new user creates is pinned automatically, because the empty state already calls it "your keystone habit". The wallpaper pin had to WRAP `selectDynamicHabits`, not sort its input: the selector early-returns the input unchanged when there are four habits or fewer, so ordering alone can never pin. Playbook followed: red gate first (17 tests over the three pure functions), worker under claims (the swarm board refused every claim - the `s19` swarm has an empty roster, so no enforcement; disclosed), then the verifier, which found four real blockers and all four were fixed: the marker was a sibling of the name and stole 360px width, the first habit was never pinned, the designation was hidden behind the History tab, and a failed write was silent. Probe evidence: light + dark at 360px, keystone first in list and heatmap, marker on the card's second line with the name at 93-109px and the completion ring inside the card, designation reachable through Edit Details → Advanced settings, moving the pin reorders the list and moves the badge, the wallpaper shows the keystone first when six habits compete for four slots, and creating the first habit through the real UI pins it. An apparent washed-out sheet was disproved by sampling pixels (darkest text pixel was the exact on-surface token, primary button full `#6C00FF`) - computed styles alone would have hidden a genuine alpha bug, so keep pixel checks. NOT shipped: 1.5x XP (remainder), the native Kotlin selector (drops habit ids; needs a payload change that cannot be built here), and backup import still ignores `json.user` (pre-existing for every profile field).

**S20 declined by the owner before any build; S21 briefed next (docs-only):** the owner
asked for the S20 (Today's Highlight) brief and then said "don't do it".
`main_plan.md` now records S20 as `DECLINED — BY OWNER DECISION 2026-10-23`
(do not re-open without a fresh instruction), and `B10` records that the third is closed.
The brief is what produced the value here, not code: the spec never says what a
Highlight *is* — one of your habits, one of today's scheduled blocks, or free text —
and each answer changes the data, the surface and the edge cases. That question is
still unanswered, and it is why a code-first build would have guessed. **S21 (Eat That
Frog) was briefed next** and awaits one reward-policy decision before any code: the
source table states the same bonus as both `2.0x XP` (which is +15 over the live 15 XP
base) and `+20 XP`; §22.3 also requires the Frog/Keystone combination rule.
Recorded as **contradiction C13 (OPEN)** in `main_plan.md`. **The owner then asked to keep S21 for later, after every phase is complete** — recorded as `DEFERRED — BY OWNER DECISION 2026-10-23` in `main_plan.md`, with the reward decision (C13) still open. No code, no build.




**S25 removed at the owner’s instruction (one day after it shipped):** owner: “i don’t like this energy thing, remove this s25 from the app”. The prompt, the pure rules, the gate test, the component, the shell mount and ADR 0007 are gone; the app is back to its pre-S25 behaviour. The one deliberate residue is `db.ts` version 4, which drops the `energyLogs` store: a browser that opened the S25 build would otherwise be locked out by a lower declared schema version. `main_plan.md` records S25 as `DECLINED — BY OWNER DECISION 2026-10-25` and E6 back to `NOT BUILT`; do not re-open without a fresh instruction.

**S25 shipped — daily energy check-in (loop-supervised playbook; the builder never spawned):** once per local day, on the first open of any screen except onboarding and the day editor, an optional sheet asks “How’s your energy today?” with five labelled levels (Drained 1 … Charged 5). A tap logs one row for the day and closes it; “Skip for today” writes only a per-day preference and never asks again that day; a user with no habits is not asked at all. The answer is stored in a new `energyLogs` table keyed `${userId}:${date}` (Dexie version 3, additive, ADR 0007), the skip stays in the guarded localStorage path, and no timer exists — nothing runs while the app is closed. `E6` is covered by it. The playbook’s fleet dispatch failed before the builder ran (`spawn …\opencode ENOENT`), so the supervisor wrote the code; the verifier subagent ran anyway and its two real findings — the save-error line failing light-mode contrast and a skip that popped straight back when storage refused the write — were fixed before commit (error token; an in-session settled guard). Gates: tsc 0; eslint 0 errors on the five touched files; 37 suites / 556 tests (11 new); `next build` clean; 14/14 scripted probe checks in light AND dark. Limits: today’s answer cannot be edited; no reminder/notification; the JSON backup already omits habit logs and still omits energy logs; at z-50 the evening prompt can sit above the energy sheet on a first open after 20:00.

**S22 shipped — unlogged habits take precedence (loop-supervised playbook; the builder never spawned):** two visible changes, one rule behind both. The planner strip's one-liner now names the highest-priority habit still open today (critical, then focus, then optional, then unprioritised; ties keep stored order) instead of whichever row the database returned first. The wallpaper's four habit slots lead with habits due today and not done, then due-and-done, then habits not due today, each group keeping the existing time-of-day order; a finished habit shows a green `✓ DONE` pill where its streak pill used to be. Keystone precedence settled the open S22 question: the keystone keeps slot 1 even when done and unlogged-first applies to the rest. Completion uses the strict `isHabitComplete` truth read from `habitLogs` for the shown date, never the dead `weeklyReports` table. The payload field is optional, so a caller without it gets byte-identical old behaviour. The playbook's fleet dispatch failed before the builder ran (`spawn …\opencode ENOENT`), so the supervisor wrote and implemented directly — disclosed, and the dead run was cleaned up. Gates: tsc 0; eslint 0 errors (14 pre-existing warnings in the touched files); 36 suites / 545 tests (23 in the two gate files); `next build` clean; 11/11 scripted probe checks in light AND dark; port 3100 killed. Limits: only the preview renderer is reachable today (the canvas renderer behind the Android bridge has no page caller), and a legacy counted log whose stored boolean disagrees with its value reads done in the planner but open on the wallpaper.

**S19 completed — the 1.5x keystone multiplier (SHIPPED, closing the PARTIAL):** completing the pinned keystone habit now captures `keystoneBonusXp = round(15 × 1.5) − 15 = 8` on that day’s `HabitLog` at the moment it becomes complete, and the wallet + settlement add it to the day’s XP — so the keystone completion alone pays 23 instead of 15. It applies to any completion date, backfill included, because the bonus is about which habit it is, not when it was ticked. The value is CAPTURED, never re-derived: `loggedAt` is the last write, so editing a counted value later cannot move or erase a bonus already earned; undoing the completion clears it, re-completing recaptures. It is additive with S21’s frog bonus and never multiplied (a habit that is both captures 8 + 15 on top of the 15 base: 38 XP). Additive optional fields on `HabitLog` — no Dexie bump. Verified in the browser: keystone-only log +8; a settled 2-of-3 day wrote `xp` 53, `bonusXp` 23, `perfectBonusXp` 0 and paid the profile 53; the combined habit captured both fields separately. The capture is wired into all three completion paths (toggle, value stepper, clearing a quit-habit slip), so no path can pay base XP without its bonus.

**S21 shipped — the frog’s morning bonus (C13 resolved at 2x, additive):** the frog is the highest-priority habit DUE that day (critical → focus → optional → unprioritised, ties keep stored order; archived and quit/avoid habits are never eligible), derived from the habit list so ticking something cannot make the frog jump. Finishing it before 10:00 local captures +15 XP on that day’s log (2x the live 15 XP base, so retuning the base moves the bonus); at 10:00 or later, and on any backfilled past day, it captures nothing. Paid at day end with the rest of the day, never re-paid retroactively. It ADDS to the keystone bonus, never multiplies (both = 38 XP, not 45). C13 in `main_plan.md` is marked RESOLVED with the 2x/+15 reading and the additive rule; the alternative flat +20 is a one-helper edit. The frog has no badge or reminder — it is a reward rule, not a new surface; the window is a local-clock read, so nothing runs while the app is closed. Verified in the browser at 09:00 and 11:00 plus the combined case.

**S23 shipped — habit completion, this week against the same days last week:** the stats screen gains a **Habit completion** card showing this week’s rate, last week’s rate and the difference in percentage points, with the counts printed ("5 of 21 habits") so the percentage can be checked. It is day-for-day (Monday..today vs Monday..the same weekday last week), Monday week start, computed ON READ from `habitLogs` with the strict `isHabitComplete` predicate — the dead `weeklyReports` table is untouched, so a backfilled day corrects the card. A habit counts from its creation date and stops on the day it is archived, so a habit created this week cannot claim a fake 0% last week; the card is not rendered when either week has nothing to count. It is explicitly labelled habit completion, not the page’s "Days Done" (schedule written + reviewed) and not the hardcoded 93% Adherence tile. The read is user-scoped and lazy; the card is its own component. Verified in both themes: 24% vs 5%, 5-of-21 vs 1-of-21, +19 pts, and absent when the habits did not exist last week. **The pre-existing React #418 text hydration warning on /stats was reproduced with the S23 card removed from the build — it is not from this change.**

### 2026-10-20 â€” today's entries (condensed)

**C2 drag/swipe reliability (SHIPPED):** fixed mobile drag-and-drop reliability and added swipe-to-edit for empty slots. Root cause: the 250 ms hold timer was too long for real fingers (tiny drift killed it before arming), the drift veto was tighter (8 px) than the browser's scroll slop (~10 px), and the code cancelled the hold on drift instead of waiting. Fixed by: (1) shortening hold to 150 ms, (2) raising drift veto to 12 px (covers browser slop), (3) making onPointerMove wait for arming instead of cancelling. Also added swipe-to-edit to empty slots (right-to-left swipe opens the hour editor) by giving them the same pointer handlers as filled blocks. Verified: tsc 0, lint 0 errors, 482 tests, build clean, all gesture scenarios (quick flick, hold+drag, hold+swipe, hold+release, tap, button-drag, mouse drag, empty-slot swipe) pass in headless Chrome; light/dark/360/390/430.

**`C2` grab-to-drag Ã¢â‚¬â€ a finger must hold before a block moves (SHIPPED):** the Schedule screen's blocks were dragging on a casual scroll. The card carried `touch-action: none` and 10 px of travel started the move, so the page could not scroll from any finger that landed on a block Ã¢â‚¬â€ on a full day that is most of the rail Ã¢â‚¬â€ and the block went to whatever hour the thumb passed. A finger now has to **rest on a block for 250 ms** (`HOLD_TO_DRAG_MS`); only then does the block lift (`opacity-50 scale-95`, the look the drag already used) and follow. The card is `touch-pan-y` again, and the page's scroll is cancelled **only after the grab is armed**, from a **non-passive `touchmove` listener on the card**. That listener is the whole trick: React attaches `touchstart`/`touchmove` at the app root **passively**, so Chrome never waits for the main thread, gives the gesture to the compositor, and marks later moves `cancelable: false` Ã¢â‚¬â€ a veto from a passive handler is ignored ("Ignored attempt to cancel a touchmove event"). With a non-passive listener the touch is "blocking", the first move is cancelable, and `preventDefault()` after arming holds the gesture. `touch-action` is fixed at touchstart, so it **cannot** be switched mid-gesture Ã¢â‚¬â€ that is why the veto is a listener and not a class toggle; `pan-y` is also what lets a passing finger still scroll natively. The 10 px slop now only splits drag (vertical) from swipe-to-edit (horizontal) **after** the grab, so a held swipe still opens the editor and an un-held one cannot. Mouse is untouched (`pointerType === "mouse"` arms at pointerdown) Ã¢â‚¬â€ a desktop has no scroll to fight. A press that starts on the card's own buttons (tick, cross, sleep chevron) never arms; before this, a drag from the chevron moved the block. **No haptic:** `navigator.vibrate` needs `VIBRATE`, which the manifest deliberately does not hold, so the lift is the only signal. Verified with real `Input.dispatchTouchEvent` on a 390-wide page: quick flick over a block Ã¢â€ â€™ no move, `defaultPrevented: false`, later moves non-cancelable (the browser took it as a scroll); hold+drag Ã¢â€ â€™ the block moves and saves; hold+swipe Ã¢â€ â€™ the editor opens; hold+release Ã¢â€ â€™ inert, no ghost; tap Ã¢â€ â€™ inert; button-drag Ã¢â€ â€™ inert; mouse drag Ã¢â€ â€™ unchanged; light and dark, 360/390/430. **Caveat:** headless Chrome never changed `scrollY`, so the scroll motion itself still needs a finger on the phone. Artifacts: `verify-c2-hold.js`, `verify-c2-hold-visual.js`, `verify-c2-hold-widths.js. **Mobile follow-up (same commit):** the first build did not work on a phone -- a resting finger's tiny drift started a scroll that fired `pointercancel` and killed the 250 ms timer before it could arm, so neither drag nor swipe ever started. Fixed by vetoing `touchmove` while cumulative movement is under 8 px (below the browser's scroll slop, so a real scroll still starts) and adding `-webkit-touch-callout: none`; the hold was shortened from 450 ms to 250 ms to clear the OS long-press threshold. A sideways swipe now needs **no hold** -- it never fought the page's scroll, so gating it behind the hold was both wrong and the reason the owner could not open the editor on a phone. Verified again: tsc 0, lint 0 errors, 470 tests, build clean, full gesture suite green.

**`**Battery/Perf fixes** (SHIPPED web / PENDING native): consolidated 7+ scattered `setInterval` timers (1 s / 3 s / 4 s / 5 s / 15 s / 30 ms / 4.2 s) into **one shared minute-boundary clock** (`src/lib/utils/shared-clock.ts`, `useSharedClock` backed by `useSyncExternalStore`); replaced 3 s day-change detectors on habits/planner, removed planner 4 s carousel auto-scroll, converted `habit-date-strip`/`infinite-date-strip` 30 ms mount-only fallbacks to `requestAnimationFrame`, paused onboarding `step-circadian` 4.2 s autoplay when hidden. **Reduced `backdrop-blur` layers from 41 to 11** (36 removed, 4 essential `-xl` remain on day-schedule picker cards with `data-blur-essential`; 7 `-md` on header/bottom-nav/onboarding/wallpaper-preview/habit-template remain). **All 10 `SharedPreferences.commit()` -> `apply()`** (9 in `OdysseyWallpaperBridge.kt`, 1 in `MainActivity.kt`). **PERF-4 SHIPPED**, `PERF-7` SHIPPED, `PERF-12` SHIPPED (unverified native). Native items (`OdysseyCadenceNotificationWorker` WorkManager migration, WorkManager for hourly wallpaper) **written but unverified** -- Kotlin cannot be compiled on this machine (no `gradlew`, JBR 25 vs Kotlin 1.9.22). Gates: `tsc` 0, `lint` 0 errors (83 warnings), 470 tests, build clean.

**`B16` (SHIPPED):** a counted habit's **emergency minimum** now counts toward its days-done total (owner rule). The emergency version is the *floor* -- only doing the two-minute version still earns the day. **Counter-only on purpose:** `isHabitComplete` is untouched, so the heatmap/date strip/confetti/reward vault still render a floor day as unfilled; the counter and those surfaces disagree by design and were accepted as such. **No schema change** -- the existing `Habit.emergencyVersion` is reused and is now a **number** input for counted habits; unparsable text means *no floor*, so a legacy "Read 1 page" behaves exactly as before. New `emergencyMinimum()` export in `compliance.ts`; ADR 0005 Ã‚Â§2.1.1 records the rule and the tolerance for the disagreement; 9 new tests.

**Date strip NaN fix (SHIPPED):** `planner-content.tsx` passed `localTimeStr(now)` (an `HH:MM` string like `"13:53"`) as `todayStr` to `InfiniteDateStrip`, which expects `YYYY-MM-DD`. The strip split `todayStr` on `"-"`, yielding `NaN` for `item.dayNum` and `item.dateStr`, surfacing as "Received NaN for the 'children' attribute" on both the date `<span>` and the day `<button>`. Changed the import and call to `localDateStr(now)` (`YYYY-MM-DD`), matching `habit-date-strip.tsx` which already uses it correctly. Verified: `tsc` 0, `lint` 0 errors, 470 tests green.

**Planner rail-card tweak, then full reversal (SHIPPED):** owner asked to de-head the planner's "Daily Schedule Rail" card (Clock icon + label gone, arrow kept); misread it first as the day-schedule page (committed `b170732`, reverted same session as `6e1d80e`), then did the planner version (`a0e74fb`, `9621457` padded card, arrow overlaid). Owner then reversed the whole thing Ã¢â‚¬â€ reverts restored the original card. Lesson: for screenshot-driven UI tweaks, confirm which screen is in the image before touching code Ã¢â‚¬â€ two wrong-target commits this session.

**M22 (SHIPPED):** planner's **Daily Schedule Rail bar card removed** entirely on owner instruction, replaced by the behaviour the card used to be the shortcut for: **tapping a date in the date strip opens the Schedule Distribution pop-up for that tapped day.** New optional `onDateSelected` prop on `infinite-date-strip.tsx`, fired after the selection commits from BOTH the date pills and the sticky Today pill (strip stays a generic component Ã¢â‚¬â€ other consumers' behaviour unchanged). The pop-up already took `dateStr={selectedDate}`, so no extra state was needed. Removed: the card's tap target, its Clock-icon + label header, the 24-slice allocation bar, and the planner's `buildAllocationSlices`/`allocationCategory` imports. `categoryStats` and `isPlannedHour` stay Ã¢â‚¬â€ `categoryStats` now has exactly one planner consumer, the pop-up. **Partially supersedes M19**: the bar now lives only on `/day-schedule`. Verified after dismissing the evening-plan popup, light + dark: rail card gone, tap Ã¢â€ â€™ Distribution pop-up for the selected date, 0 console errors. Gates: tsc 0, lint 0 errors (83 warnings), 470 tests, build clean.

**M23 (SHIPPED):** Schedule Distribution pop-up decluttered on owner instruction: header subtitle ("Breakdown of planned hours and activities"), "Planned Total" label, "% Planned" pill and "X Hours planned / Y Hours free" row all removed, **followed within minutes by the clock icon + "X / 24 Hours" count Ã¢â‚¬â€ the overview banner is now only the colour strip, with its segments abutting gapless (`gap-0.5` removed; the gaps misread as unscheduled time on the day).** Per-category cards: the duplicate subtitle ("Deep Work", "Health & Habits", etc.) deleted Ã¢â‚¬â€ one bold heading only; the space under "X% of day" now filled by a share-of-day track bar in the category's solid colour (honest small fills for ~4%). Verified seeded-7h-day + zero-day pop-up, light + dark, 0 console errors. Lesson reinforced: `next start` serves the LAST built bundle Ã¢â‚¬â€ after editing, rebuild before visual checks or you screenshot the old UI.

**BUG-10 (RESOLVED - BY DESIGN):** owner decision 2026-10-20: the 20:00 evening "plan tomorrow" reminder stays a sub-screen prompt only. `AppShell`'s early-return for `pathname === "/"` and `"/day-schedule"` (mounting only `AppUpdateModal`, never `EveningReminderModal`) is intended, not a defect, so the home screen and quick-schedule page stay free of the modal and the OS notification it fires. Original finding (reminder never appears on `/`) was correct but, on owner decision, not a defect. Do not re-open without a product reason. src: `src/components/layout/app-shell.tsx:35`.

**BUG-18 (SHIPPED):** `useSharedClock` threw "The result of getServerSnapshot should be cached to avoid an infinite loop" on the habits screen (React 18 `useSyncExternalStore` requirement). **Cause:** `getServerSnapshot` returned a fresh `new Date()` per call; React demands a cached instance. **Fix:** server snapshot is now a single module-level `Date` created once; `getSnapshot` already correct (returns the store's `currentNow`, mutated only on minute ticks). Nothing renders a live clock server-side, so one fixed instant is fine; first client tick corrects. Verified: zero error hits on `/habits` against hot-reloaded dev server (double load). src: `src/lib/utils/shared-clock.ts`.

**BUG-6 (SHIPPED):** `getOrCreateUser()` fixed to use `db.profiles.toCollection().first()` instead of `toArray()[0]`. `toArray()` order is not guaranteed by Dexie; with multiple profiles the app could load the wrong one. `first()` reads in primary-key order — stable and deterministic. No data migration, only the read path changes. Gates: tsc 0, lint 0 errors, 491 tests, build clean.

**BUG-11 (3/4 sites SHIPPED):** Three UTC-date keys converted to local date — the pattern `toISOString().split("T")[0]` was found by grep and each site confirmed:
- `app/api/app-version/route.ts`: releaseDate fallback now uses `localDateStr()`
- `app/wallpaper/page.tsx`: todayStr for habit/block queries now uses `localDateStr()`
- `components/layout/profile-settings-sheet.tsx`: backup filename now uses `localDateStr()`
Held: `app/page.tsx` (landing screen) — overlaps possible S-series morning energy check-in; not verified as buggy, only flagged.
New shared utility `lib/utils/local-date.ts` (pure JS, no React, safe for Server Components); `shared-clock.ts` re-exports for client consumers. Gates: tsc 0, lint 0 errors, 491 tests, build clean.

**SESSION 2026-11-07 — HD12 evening reflection + frog removal:**
- `db.ts`: `ScheduleBlock.reflection?: string` added (additive, no migration needed).
- `completion-fraction-header.tsx`: removed `nextHabit` display from habits slide. Header now shows `Habits X/Y · All done ✓` or `Habits X/Y · Next: —`. `selectNextUnloggedHabit`/`habit-priority.ts` kept — wallpaper still uses it. `isHabitCompletedOnDate` import removed (was unused after change).
- `planner-content.tsx`: added reflection box at bottom of day-blocks listing (`textarea "How would you make tomorrow better?"`), "Review Today" button appears when today has pending hours, tapping it scrolls to first unreviewed hour. Reflection loads from newest block's `reflection` field; saves to all blocks of the day. Optional — never blocks closing. No tomorrow carryover.
- `main_plan.md`: HD12 updated to reflect built scope; HD11 marked on hold.
- NOT done (left for owner decision): evening 20:00 reminder should navigate to planner or stay as modal; HD8 (evening defence alert) unchanged.

**SESSION 2026-11-09 — B/C/HD series plan clean-up:**
- `main_plan.md` updated: C3 + C4 marked DECLINED 2026-11-09 (remaining scope closed); A8 marked CLOSED (all halves accounted for); B8 marked CLOSED (cue/reward shipped, note/Why/identity/2-min DECLINED 2026-11-04); B11 + B12 marked DECLINED 2026-11-09 (habit stacking and flexible habits closed); HD16 + HD17 + HD20 marked DECLINED (dependents of declined B11/B12).
- No code changes — docs-only update.
- Open features still remaining: HD8–HD12 (evening alerts, morning flow, reflection partial), HD15 (breathing pacer), D3/D5 (category analytics, Focus Guard), D8 (focus animation), E2/E4/E5/E7–E13 and beyond. Phase 1 performance audit (PERF) remains the standing recommendation as next investigative work.

## §10 Git + task state (as of 2026-11-09)

- **2026-11-09 (docs only, uncommitted at the time of writing):** `XL16` added to `main_plan.md` §7.4 as a `BLOCKED` Phase 5 feature - the reels/Shorts tally on the `XL12` widget, sourced from `BP-1` in Phase 2 §4.7. No code, no schema, no gates run. The tree also carries unrelated owner changes that were deliberately left alone: `android/.idea/caches/deviceStreaming.xml`, the two `.gitignore` files, the owner's 2026-11-09 B-series decline edits in `main_plan.md` / this file, and untracked screenshots + `fleet/` + `verify/`.

- **HEAD after this commit:** Evening reflection flow (HD12) built; frog display removed from planner header. Full diff: `db.ts` (+`reflection` field on ScheduleBlock), `completion-fraction-header.tsx` (- nextHabit display), `planner-content.tsx` (+ reflection box + Review Today button + load/save). HD11 (morning flow) remains on hold. HD12 status: PARTIAL (reflection + Review Today done; evening-reminder modal still opens separate modal rather than navigating to planner — owner to decide if 20:00 reminder should close and navigate or stay as is).

- **HEAD before this commit:** C2 one-settle load — the quick schedule's loading state and its `Suspense` fallback (which is the route's prerendered HTML) are now the SAME frame: `DayScheduleSkeleton` / `DayScheduleRailSkeleton` in `src/components/schedule/day-schedule-skeleton.tsx` paint the header bar, the allocation card and the rail **including its `before:` line**, with 24 placeholder rows at `calculateBlockHeight(60)`. Blocks fill that frame in place instead of the page growing from a centred spinner to a short "Loading" block to the rail. The two scroll-to-top effects collapse into one `useIsomorphicLayoutEffect` on `[dateStr]` (pre-paint, also sets `scrollRestoration = "manual"`). Verified in the build output: `day-schedule.html` contains the rail line and hour labels, and no spinner. No new tests (UI-only); all prior C2 work intact.

- **Gates (C2 one-settle load, 2026-11-05):** tsc 0; eslint 0 errors (81 warnings); 53 suites / **756 tests**; `next build` compiled; prerendered HTML inspected. Touches `src/components/schedule/day-schedule-skeleton.tsx` (new), `src/app/day-schedule/page.tsx`, `main_plan.md`, this file. **Not visually verified; not pushed.**

- **HEAD before this commit:** C2 merge-by-displayed-category — `findAdjacentMergeMinutes` now compares `effectiveCategoryKey(category, hour)` (blank ⇒ the hour default from the new shared `defaultCategoryForHour`), and two uncategorised blocks always join. Fixes the reported "last two blocks both showing Rest & Sleep will not merge" (one stored blank, one `sleep`). A merge inherits the swallowed block's category when the survivor is blank. Enter on the last row now blurs (leaves writing mode) and its echo blur is suppressed. Planner keeps blank as "Open Slot".

- **Gates (C2 merge-by-displayed-category, 2026-11-05):** tsc 0; eslint 0 errors (81 warnings); 53 suites / **756 tests**; `next build` compiled. Touches `src/lib/utils/schedule-category-key.ts`, `src/lib/utils/block-resize.ts` + test, `src/app/day-schedule/page.tsx`, `main_plan.md`, this file. **Not visually verified; not pushed.**

- **HEAD before this commit:** C2 quick-schedule Enter/merge fix — the cursor advances to the next row only after the save-merge settles and by start minute (the old effect fired on the title write, before the merge, and focused a row the merge then deleted); every `rowKey` call site in the page now passes `dateStr` (renderer and saver had used `g${startMin}` while the remembered-category/pick/focus lookups used `e${dateStr}__${startMin}`, so new blocks saved with an empty category and the cursor could never enter an empty row); Enter's echo blur is suppressed value-aware so a row is not saved twice; a BLANK category is its own merge group in both `findAdjacentMergeMinutes` and the planner's `findMerge`; a merge that would produce a 00:00–24:00 union is refused (the page trims whole-day rows on load). 4 new tests. All prior C2 work intact.

- **Gates (C2 Enter/merge fix, 2026-11-05):** tsc 0; eslint 0 errors (81 warnings); 53 suites / **754 tests** (4 new: blank-vs-work refused, blank-vs-blank merged, whole-day union refused, planner blank refused); `next build` compiled. Touches `src/app/day-schedule/page.tsx`, `src/lib/utils/block-resize.ts` + test, `src/lib/utils/planner-block-time.ts` + test, `main_plan.md`, this file. **Not visually verified in a browser** (no display in this environment) and **not pushed**.

- **HEAD before this commit:** C2 quick-schedule UI trims — the "X/24h" progress ring was removed from the header and the "Scheduled: Xh" text from the allocation box (`40f36e5`). Before that: planner task titles wrap instead of truncating with an ellipsis (`b600328`), and the category-change path re-runs the merge with the live stored categories (`5cd8fcf`).

- **HEAD before that:** C2 remembered-category UX refinements — stub blocks (tomorrow=today empty stubs: empty title + empty stored category + no input) now show NO category at all; the card stays blank until the user starts typing. The `showRemembered` suggestion condition tightened from `length > 0` to `length === 1` so it flashes only on the first character and disappears on the second. Both changes ensure the UI is truly blank until the user explicitly interacts. All prior C2 work intact.

- **Gates (C2 stub-block category fix, 2026-11-04):** tsc 0; eslint 0 errors (77 warnings); 52 suites / **750 tests**; `next build` clean. **What changed:** (1) `page.tsx` stub creation now uses `category: ""` instead of `category: b.category ?? ""` — stubs are category-empty from birth; (2) `showRemembered` condition now `length === 1` — suggestion flashes only on first character; (3) new `isStubEmpty` check in `cat` computation: `isEmptyBlock && !hasStoredCategory && inputValue.trim().length === 0` → passes `undefined` to `getCatStyle` so no category chip shows on stub blocks; normal empty blocks still show the time-based default. Touches `src/app/day-schedule/page.tsx`, `main_plan.md`, this file.

- **Gates (C2 shrink rules + planner labels, 2026-11-04):** tsc 0; eslint 0 errors (77 warnings); 52 suites / **744 tests** (7 new: stretch-existing, no-stretch-for-titled-neighbour, 4 `splitFreedStretch` cases incl. a ≤60-min invariant sweep over starts × lengths); `next build` clean. **Browser-verified live (scripted pointer drags on the production build, Playwright profile IndexedDB):** one shrink freed 80 min spanning the 12:00 boundary → two new empty blocks 11:25–12:00 + 12:00–12:45; a SECOND shrink then edited the existing empty block in place (04:40–05:00 → 04:20–05:00) instead of creating a duplicate — the owner's direction-change case. **What shipped:** `computeResize` stretch-empty path (empty TITLE only; reported in `edited`, `freed=null` → covered by the undo banner), `splitFreedStretch` helper, commit loop creating one block per piece inheriting the dragged block's category, `AnimatedBlockGroup` labels via `formatMin(group.startMin/endMin)` with the 24:00 convention. **Named limitations:** (a) pieces are capped at 1h, NOT counted — a ragged-ended stretch longer than 1h20m yields more than two pieces with a sub-hour edge at BOTH ends, e.g. 09:50–11:10 → 09:50–10:00 + 10:00–11:00 + 11:00–11:10 (the owner's "max 1 sub-hour block" phrasing is honored per hour boundary, not per drag); (b) fully re-covering an empty block by INCREASING over its whole span absorbs/deletes it — identity cannot survive a full absorb, so the next shrink creates a fresh block; (c) the stretch test is empty TITLE, so an imported empty-title block would be stretched too (recoverable via Undo). (b) fully re-covering an empty block by INCREASING over its whole span absorbs/deletes it — identity cannot survive a full absorb, so the next shrink creates a fresh block; (c) the stretch test is empty TITLE, so an imported empty-title block would be stretched too (recoverable via Undo). Touches `src/lib/utils/block-resize.ts` + test, `src/app/day-schedule/page.tsx`, `src/components/planner/animated-block-group.tsx`, `main_plan.md`, this file.

- **Gates (C2 spotlight fix, 2026-11-04):** tsc 0; eslint 0 errors (77 warnings); 52 suites / **737 tests**; `next build` clean. **Browser-verified with a scripted pointer drag on a production build** (`browser_run_code_unsafe`: mouse.down on `[data-drag-handle]`, +64px move, DOM probe + screenshot mid-drag, mouse.up): BEFORE the fix the scrim never existed mid-drag when the grabbed handle belonged to an EMPTY row (drag preview never starts — `handleResize` guards non-block rows), and on a block row with `data-lowend` set the PERF-7e clause stripped `backdrop-blur-[2px]` leaving a 35% tint that reads as nothing — the owner's "not working". AFTER: on the simulated low-end device the computed scrim is `bg oklab(…/0.5)` + `blur(2px)` (essential-marked), the dragged card computes `z-index: 50`, dead handles 0 (only block rows render one now — `disabled={row.kind !== "block"}`), and the mid-drag screenshot shows the spotlight clearly. **What shipped:** scrim `data-blur-essential` + `bg-background/50`; `BlockDragHandle disabled` on empty rows; nothing else. Touches `src/app/day-schedule/page.tsx`, `main_plan.md`, this file.

- **Gates (C2 drag animation + spotlight, 2026-11-04):** tsc 0; eslint 0 errors (78 pre-existing warnings; 4 new compiler errors during development fixed by adding the inferred state setters to the three drag callbacks' dep arrays — `react-hooks/preserve-manual-memoization` started inferring them once render-phase `setState` landed in the component); 52 suites / **737 tests** (no unit tests — pure presentation); `next build` clean. **Browser-smoke on a production build:** `/day-schedule` loads with zero console errors; the drag gesture itself was NOT exercised in-browser (needs seeded blocks + real pointer drag). **What shipped:** (1) `transition-all duration-200` on the row card is now conditional — absent while `dragPreview` is active, so heights track the finger exactly; (2) drag spotlight: `fixed inset-0 z-40 bg-background/35 backdrop-blur-[2px]` scrim rendered inside the list wrapper (no backdrop-filter there per BUG-8, so `fixed` hits the viewport; pointer-events-none; blur deliberately un-marked so PERF-7e strips it on `data-lowend`), the dragged card gets `ring-2 ring-primary … relative z-50`, all other rows get NO highlight ring while dragging; (3) ghost exit: `buildDayRows`/`computeResize` remove absorbed blocks from the LIVE preview (verified — the snap was mid-drag, not at release), so vanished row keys are diffed each render against a `ghostTracker` state snapshot (render-phase adjust, mirrors the `prevDayNameKey` pattern; refs would trip `react-hooks/refs` during render); each vanished row renders as `CollapsingRowGhost` (new `src/components/schedule/collapsing-row-ghost.tsx`): card shell, real `calculateBlockHeight` height, `rowCollapse` 260ms collapse in `globals.css` under `no-preference`, `display:none` under `reduce`; removal on `animationend` + 500ms fallback effect; Undo restore and date flips drop ghosts. **Named skips:** the freed stretch (shrink case) still appears instantly — entrance animation not built, nobody asked; the planner's save/merge animation untouched. Touches `src/app/day-schedule/page.tsx`, `src/components/schedule/collapsing-row-ghost.tsx`, `src/app/globals.css`, `main_plan.md`, this file.

- **Gates (C2 log curve on the quick schedule, 2026-11-04):** tsc 0; eslint 0 errors; 52 suites / **737 tests** (no new tests — `calculateBlockHeight`'s anchors were already pinned; the day-schedule page has no direct unit test); `next build` clean. **What shipped:** owner instruction "make this log thing for the quick schedule page as well" — `day-schedule/page.tsx`'s `cardMinHeight` now calls `calculateBlockHeight(row.endMin − row.startMin)` instead of `cardHeightPx`, so a 1h row renders 60px and a 3h row ~71px on BOTH schedule pages (was 64px vs 120px before). No midnight-wrap guard needed on this page: `buildDayRows` filters over-midnight spans out via `blockRangeMinutes` (`end ≤ start` → null), so the row span is provably non-negative. `cardHeightPx` stays in `block-resize.ts` (still imported by its resize logic). Note for the next session: the quick schedule row cards were the LAST consumer of the 42–120px clamp for display; drag/resize internals (`HOUR_ROW_HEIGHT_PX`, `PX_PER_MINUTE`) are a separate mechanism and untouched. Touches `src/app/day-schedule/page.tsx`, `main_plan.md`, this file.

- **Gates (C2 log-curve reinstated, 2026-11-04):** tsc 0; eslint 0 errors; 52 suites / **737 tests** (4 log-curve tests back with the owner constants: 5→45, 60→60, 1440→90, cap never exceeded); `next build` clean. **Decision trail:** last commit switched the planner to the quick schedule's `cardHeightPx` (64px/h clamp 42–120) per owner instruction, then the measured table (presented in-chat: 5–30min→42, 1h→64, ≥~1h52m→and-stuck-at 120px) showed the owner the clamp flattens ALL long blocks to one height; owner then explicitly chose "Bring back the 150% log curve" from the options. So: `calculateBlockHeight` lives again in `planner-block-time.ts` with the SAME constants it had before, consumed by both the merged `AnimatedBlockGroup` card and the per-slot `heightPx` path, while THIS turn's wrap fix (`blockDurationMinutes`, two-segment midnight math) stays — that fix is mechanism-independent. Planner no longer imports `block-resize`'s `cardHeightPx`; the quick schedule page is untouched. Touches `src/lib/utils/planner-block-time.ts` + test, `src/components/planner/{planner-content,timeline-hour-slot,animated-block-group}.tsx`, `main_plan.md`, this file.

- **Gates (C2 wrap-duration fix, 2026-11-04):** tsc 0; eslint 0 errors; 52 suites / **733 tests** (4 new `blockDurationMinutes` tests: real span, label-fallback, 22:00→06:00 wrap = 480 never −960, `24:00` end); `next build` clean. **What shipped:** a midnight wrap made BOTH planner card paths compute negative durations (single-slot path `360 − 1320 = −960`; merged-group path same via parent-slot labels), flooring the day's LONGEST block to the 42px shortest card; both paths now count the wrap as two segments via the new shared `blockDurationMinutes` helper (`planner-block-time.ts`) or inline two-segment math (`animated-block-group`). **Height table for the owner, from the live function:** 5–30min→42px, 45min→48, 1h→64, 1.5h→96, ≥~1h52m→120px and ALL longer blocks stay exactly 120px (2h = 3h25m = 6h = 24h identical). Touches `src/lib/utils/planner-block-time.ts` + test, `src/components/planner/planner-content.tsx`, `src/components/planner/animated-block-group.tsx`, this file.

- **Gates (C2 duration + minute-precision, 2026-11-04):** tsc 0; eslint 0 errors on touched files (repo 78 pre-existing unused-var warnings); 52 suites / **729 tests** (the 8 logarithmic-formula tests deleted with the formula; `cardHeightPx`'s own contract was already pinned in the quick-schedule tests); `next build` clean. **What shipped:** (1) `full24Hours` matches blocks by **minute-level overlap** (`minuteOfLabel`, half-open interval, midnight wraps as two segments) instead of integer-hour intersection, and slots carry the block's actual `HH:MM` start/end — root cause of rigid hour cards; (2) `groupPlannerHours` derives `startMin`/`endMin` on `PlannerHourGroup`; (3) merged `AnimatedBlockGroup` cards and single-hour `TimelineHourSlot` cards BOTH size via **`cardHeightPx`** (`block-resize.ts`: 64px/hour, clamped 42–120px) — the quick schedule's own mechanism, which the owner named as the correct reference after the earlier logarithmic curve made a 3-h block look barely taller than a 35-min one; (4) `TimelineHourSlot` gained optional `heightPx` + shows real `slot.startTime`/`slot.endTime`; (5) deleted `calculateBlockHeight`, its log constants, the dead `BASE_HOUR_HEIGHT_PX`, and the redundant `pole-height.ts`/`PoleBar` from the same session. Height memoized per `[startMin, endMin]`. Touches `src/components/planner/{planner-content,timeline-hour-slot,animated-block-group}.tsx`, `src/lib/utils/{planner-hour-groups,planner-block-time}.ts` + test, `main_plan.md`, this file.

- **Previous HEAD before this commit:** B2 revision + card follow-up — habit forms lose the domain picker and the bucket picker, gain a time field; the domain label is also removed from the habit card. B2 code, tests, `main_plan.md` and this file are committed together; unrelated Android Studio, ignore-file, `../fleet/`, and `../verify/` changes remain outside the commit.

- **Gates (B2 revision + card follow-up, 2026-11-04):** tsc 0; eslint 0 errors on touched files (1 pre-existing `_` warning in edit-habit-modal); 53 suites / **741 tests** (5 new `periodFromTime` tests; `periodSummary` tests rewritten for the "At HH:MM" wording; the concurrent session added suites); `next build` clean; production-build browser verification green on 3100 (create form, edit form incl. the rule-19 category-preservation check, template path, and — after a rebuild caught a stale-build miss — zero domain labels anywhere on the habits page); server killed by port PID, 3000/3001/3100 free. Touches `src/components/habits/create-habit-modal.tsx`, `edit-habit-modal.tsx`, `habit-time-field.tsx` (new), `habit-form-preview.tsx` (domain optional), `habit-list-card.tsx` (card label removed), `src/app/habits/page.tsx`, `src/app/page.tsx` (onboarding handler), `src/lib/db.ts` (`Habit.category` now optional), `src/lib/utils/time-period.ts` (+`periodFromTime`) + tests, `src/lib/utils/habit-form-summary.ts` (`periodSummary`) + tests, `domain-picker.tsx` and `time-anchor-picker.tsx` **deleted** (orphaned), `main_plan.md` (B2 revision notes), this file. **Not pushed.**

- **Previous HEAD before this commit:** C2 planner review and duration sizing refinement. C2 code and tests are committed; unrelated Android Studio, ignore-file, `../fleet/`, and `../verify/` changes remain outside the commit.

- **Gates (C2 refinement, 2026-11-04):** tsc 0; 52 suites / **730 tests** (no new tests — the existing `planner-block-time.test.ts` already asserts "keeps growing for blocks longer than 2h", confirming the linear no-cap behavior); lint 0 errors on touched files (`animated-block-group.tsx`, `planner-content.tsx`); `next build` clean. **What shipped:** (1) Fixed `canReview` logic for merged blocks — slots with `slot.block === null` now return `true` instead of `false` via `.every()`, so empty slots no longer incorrectly block review of merged blocks; (2) Removed the `xh` duration badge from `animated-block-group.tsx` (the "Clock + X hours" display was removed; the `Clock` import was removed as it was only used there); (3) Fixed the misleading comment that described a 200% cap that was never implemented — the code always grew linearly with only a minimum floor; the comment now correctly states "height grows linearly from a minimum touch-height floor with no upper cap". Touches `src/components/planner/animated-block-group.tsx` (comment fix, duration badge removal, unused Clock import removal), `src/components/planner/planner-content.tsx` (canReview logic fix), `main_plan.md` (C2 refinement marked SHIPPED).

- **Previous HEAD before this commit:** B14 - quick-capture inbox on the Journey page (capture box + Today/This week/Someday buckets; exits: Add-to-plan day+hour picker and two-tap dismiss; `inboxItems` table's first reader/writer, zero schema change). 50 suites / 712 tests; tsc 0; eslint 0 errors on touched files; next build clean; production-build browser probe green. Prior HEAD note: C2 merge presentation (one proportionally sized animated card) shipped by the concurrent session as `58becdd`.

**BUG-7 (PARTIAL — status corrected 2026-10-29 from `SHIPPED`):** Wallpaper master switch fix — the unconditional `putBoolean("wallpaper_enabled", true)` is removed from both `syncSchedule()` and `syncScheduleWithResult()`; the flag is now written only where the user asks for a wallpaper (`setWallpaperMasterEnabled(true)`, the live-wallpaper picker, `enableHourlyAutoUpdate()`). **Audited 2026-10-29 and confirmed inside the shipped 1.3.7 APK:** the fix commit `2f9cf5f` is an ancestor of release commit `e3d08f9`; the APK on disk (versionCode 12 / 1.3.7, built 11:42) was built from that tree against an 11:50 release commit; and `git diff e3d08f9 HEAD -- android/` is empty, so the packaged native code is exactly today's native code. `SHIPPED` was wrong because the line itself said behavioral verification was still pending and the DoD requires acceptance criteria to be **manually verified** — the same reason `BUG-19` stays `PARTIAL`. **Remaining:** device test — switch off → close → reopen → switch must stay OFF. src: `android/app/src/main/java/com/odyssey/tracker/OdysseyWallpaperBridge.kt:425,507`

**BUG-11 (SHIPPED):** Audit complete. Of the 4 cited files: `app/api/sync/route.ts` and `app/journey-day-schedule.tsx` no longer exist; `app/page.tsx:116` is not a date issue; `app/profile-settings-sheet.tsx:77` was fixed (now uses `localDateStr()`). Three additional sites with the same pattern were also converted to `localDateStr()`. New shared utility `lib/utils/local-date.ts` (pure JS, SSR-safe). src: `lib/utils/local-date.ts`, `lib/utils/shared-clock.ts`

- **B7a (2026-11-01):** challenges now own an explicit `templateIds` list (Calm Mind dropped — its pack had no templates); `HabitChallengeView` (heatmap + list, Day 1..N, day 1 = start date) replaces the monthly calendar for challenge habits; `challengeDayDates()` added to `challenges.ts` with 3 tests. Gates: tsc 0, eslint 0, 48 suites / 675 tests, build clean.
- **Gates + working tree (B7, 2026-11-01):** tsc 0; eslint 0 errors on all seven touched files (the single warning — unused `onCollapse` in `habit-template-library.tsx` — is pre-existing); 47 suites / **657 tests** (17 new in `challenges.test.ts`, all taken red first — the suite failed on the missing module before it existed); `next build` clean; **20/20 production-build probe checks in light AND dark** (`%TEMP%\opencode\verify\b7\probe.js`): six cards render, the preview states goal/length/"starting today"/"No schedule changes"/the habit list, Start creates habits that **all carry `challengeId`/`challengeStartedAt`/`challengeDurationDays` in the database**, one toast for the whole challenge, reopening reports every habit as "already yours" with **no Start button** plus the explanation, the card then reads **"Day 1 of 21"**, both themes render and paint differently, zero page errors; server started, asserted `Ready`, killed by port PID in one chained command, 3100 confirmed free. Touches `src/lib/utils/challenges.ts` (new: catalogue, `planChallengeStart`, `getChallengeStatus`, `toChallengeInputs`), `src/lib/utils/challenges.test.ts` (new), `src/components/habits/challenge-section.tsx` (new), `src/components/habits/habit-template-library.tsx` (mounts the strip; three optional props), `src/components/habits/create-habit-modal.tsx` (forwards the three optional props), `src/app/habits/page.tsx` (`handleCreateHabit` gains `challenge`/`suppressFeedback`/`assignKeystone` options and returns the created habit; new `handleStartChallenge`), `src/lib/db.ts` (three optional fields), `docs/adr/0007-challenge-linked-habits.md` (new), `main_plan.md` (B7 `SHIPPED`), this file. **Left unstaged on purpose:** `android/.idea/caches/deviceStreaming.xml` and `../fleet/`. **Still open, not touched here:** `BUG-6` is fixed in code (`getOrCreateUser` uses `toCollection().first()`) but `main_plan.md` still reads `NOT BUILT` — a rule-8 correction for the next session, deliberately not bundled into a feature commit.
- **Audit of the concurrent session's `9b9539d` (BUG-7 + BUG-11), 2026-10-29:** the commit is **documentation only** — `Market Research/context.md` + `main_plan.md`, **zero code** — so it cannot change what a phone runs. Three findings. **(1) BUG-11's audit claim holds:** `grep` for `toISOString().split("T")[0]` across `src/**/*.ts(x)` returns nothing, and a wider sweep for `.slice/.substring/.substr` on `toISOString()` found exactly one survivor — `weekly-completion.ts:57` — which is **not** the BUG-11 defect: its `parse()` builds `Date.UTC(...)` and its `format()` reads that same UTC frame back, so it is pure calendar arithmetic with no local/UTC split. Everything else matching `toISOString` is a timestamp field (`createdAt`, `loggedAt`, `completedAt`, `archivedAt`) or an intentionally-local key with a comment saying why. **(2) BUG-7's fix is genuinely in the shipped 1.3.7 APK** — `2f9cf5f` is an ancestor of `e3d08f9`, the APK on disk was built from that tree (11:42 build vs 11:50 release commit, versionCode 12 / 1.3.7 confirmed with `aapt2`), and `git diff e3d08f9 HEAD -- android/` is empty; `putBoolean("wallpaper_enabled", true)` now appears only in `setWallpaperMasterEnabled`, the live-wallpaper picker and `enableHourlyAutoUpdate`, never in the two sync paths. **(3) `SHIPPED` was premature for BUG-7** — corrected to `PARTIAL`, because the line itself said device verification was pending and the DoD requires acceptance criteria to be manually verified; `BUG-19` stays `PARTIAL` for the same reason. **No APK rebuild was required or performed:** the audited commit touched no native file, and the web app is not bundled in the APK at all (§7, "What an APK does and does not carry"). Also corrected: `BUG-19`'s checkbox had been left `[x]` while its status read `PARTIAL` (introduced by the BUG-20 edit, not by the other session).
- **Gates (BUG-20 fix, 2026-10-29):** tsc 0; eslint 0 errors on the three touched source files (the 2 warnings on `stats/page.tsx` — unused `Sparkles`, `targetXp` — are pre-existing and unrelated); 46 suites / **640 tests** (6 new, all taken red first: every one failed on the missing `computeAdherence` before it existed); `next build` clean; **14/14 production-build probe checks in light AND dark** (`%TEMP%\opencode\verify\bug20\probe.js`) — yesterday 4 planned/2 completed plus today 4 pending reads **50%** and `2h of 4h` (a per-day average or a today-inclusive count would read differently, so the number alone pins the rule), `93%` absent from the whole page, clearing every block falls back to a dash plus "No finished days yet" with no percentage invented, zero page errors; server started, asserted `Ready`, killed by port PID in one chained command, 3100 confirmed free (3000/3001/3101 free too).
- **Working tree after the BUG-20 commit:** clean of my files. Touches `src/lib/utils/day-status.ts` (new `AdherenceSummary` + `computeAdherence`), `src/lib/utils/day-status.test.ts` (6 tests), `src/app/stats/page.tsx` (tile reads the computed figure; the record-count `totalPlannedHours` state is deleted), `main_plan.md` (BUG-20 `SHIPPED`), this file. **Left unstaged on purpose:** `android/.idea/caches/deviceStreaming.xml` (owner's Android Studio noise) and `../fleet/`. **A concurrent session committed `9b9539d` (BUG-7 + BUG-11) on top of `e3d08f9` while this work was in the tree**, and its edit to the HEAD line above truncated the REL-1 text mid-sentence; that line was repaired here by merging both sessions' facts rather than clobbering either. **Not pushed, not deployed.**
- **Gates (BUG-19 fix, 2026-10-29):** tsc 0; eslint 0 errors on the four touched JS files (the single warning — unused `getDisplayHobbies` in `wallpaper-generator.ts` — is pre-existing baseline); 46 suites / **634 tests** (5 new, all taken red first: 3 span assertions + 2 payload-contract assertions, and all 5 failed before the implementation); `next build` clean; no server needed — that commit was not a UI surface.
- **Gates (REL-1 release, 2026-10-29):** **Kotlin `assembleDebug` green** (JDK 17 at `~/.jdks/jbr-17.0.14` + cached Gradle 8.4, `--offline --no-daemon`) — the gate `BUG-19` had never run; tsc 0; eslint 0 errors on the route; 46 suites / 634 tests; `next build` clean; production server started on 3100, asserted `Ready`, `/api/app-version` returned `12 / 1.3.7 / 2026-10-29` with `apkUrl …?v=12`, the APK fetched **200 / 9,088,054 bytes / `application/vnd.android.package-archive`**, and the server was killed by port PID in the same chained command with 3100 confirmed free. Artifact checks: `aapt2` → `versionCode 12`, `versionName 1.3.7`, debuggable; `apksigner` → certificate SHA-256 **identical to the previously shipped APK**; dex string search → the new skip rule present.
- **Working tree after the REL-1 commit:** clean. It touches `version.json` (12 / 1.3.7 / 2026-10-29 / 2-entry changelog), `public/downloads/odyssey-latest.apk` (rebuilt here, 9,088,054 bytes, SHA-256 `07EA2F8E…`), `src/app/api/app-version/route.ts` (cache-busting `?v=<versionCode>`), `main_plan.md` (REL-1 `SHIPPED`, BUG-19 note), this file. **Left unstaged on purpose:** `android/.idea/caches/deviceStreaming.xml` (Android Studio noise from the owner's own build) and `../fleet/`. **Not pushed, not deployed** — phones reach `/api/app-version` on the Vercel origin, so the release is only live after the owner deploys. **The BUG-19 commit immediately before it** touched `src/lib/utils/wallpaper-generator.ts` (`HourlyBlock` gains optional `blockStartHour`/`blockEndHour`; new `blockHourSpan()` helper; `build24HourlyBlocks` computes spans once for matching **and** emission), `src/lib/utils/wallpaper-generator.test.ts` (3 red-first span tests), `src/lib/utils/android-bridge/schedule.ts` (`buildNativeSchedulePayload` emits the span, `?? -1`), `src/lib/utils/android-bridge/schedule-payload.test.ts` (new, 2 tests pinning the JSON contract), `android/.../OdysseyCadenceNotificationWorker.kt` (captures `blockStartHour`, new rule "1b. ONE PING PER TASK", header doc updated), `main_plan.md` (BUG-19 `PARTIAL`), this file. **BUG-19 PARTIAL at that point — JS half shipped and tested, native half uncompiled; both gaps were closed by the REL-1 commit above** (the Kotlin now compiles and is packaged in 1.3.7). Leaving the version bump out of that commit was correct — this repo ships releases as separate `chore(release)` commits — and REL-1 then did it as `11 → 12`. **Next-queue candidates (owner decides):** B7 challenge-linked habits, B8 remainder (note/Why/identity/2-min/routine), B9 context tags, B11 stacking, B12 flexible rollover, B14 quick-capture inbox, D1 "Why" panel remainder.
- **Gates (B13 archive relocation, 2026-10-26):** tsc 0; eslint 0 errors (4 pre-existing unused-var warnings on the profile page); 43 suites / 611 tests; `next build` clean; **29/29** probe checks (`%TEMP%\opencode\verify\b13\probe.js`, updated): all B13 review/pause/resume checks from the first run still green, PLUS — after let-go, NO `button[aria-label^="Archive"]` exists anywhere on the habits page; the archive card is on `/profile` with "1 habit" and the archived row visible; Restore toast "Habit restored." and the count drops to "0 habits"; the empty state says "Nothing archived yet" and offers no restore buttons; navigating BACK to /habits shows the restored habit in the normal list (the force-refetch-on-profile path); the re-let-go → profile → delete-forever two-click cleans the habit row AND its logs from the db and the section; zero page errors; server start/verify/kill one chained command, 3100 killed, 3000/3001/3101 free. The first relocation run was not shipped — the card initially depended on `loadedUserId` only, which fails on a cold `/profile` (caught on store inspection before the probe; the user-store fallback is in).
- **Gates (B13, 2026-10-26):** tsc 0; eslint 0 errors (the only warnings are pre-existing unused-var warnings, incl. `edit-habit-modal`'s `user`/`toggleHabitLog` and `habit-colors.ts`'s legacy lines); 43 suites / **611 tests** (the 8-test acceptance contract written RED first — the red verify run failed on the missing module as required, then two staleness EXAMPLES were corrected against the contract's 14/13-day boundary semantics, not the implementation); `next build` clean; **26/26** production-build probe checks (`%TEMP%\opencode\verify\b13\probe.js`): review card renders for a 297-day-quiet habit only (fresh habit not offered), presets 3/7/30 + custom 1–30 reachable in-row, pause → bottom-of-list row with "Paused · 3 days left" chip after active cards (DOM order asserted) + db window written, resume returns the habit and the review does NOT reopen (dismiss marker), let-go = soft archive (row kept, stamped), badge counts 1, section hidden until the icon tap, restore returns + badge clears, empty archive answers "Nothing archived yet" and renders nothing, delete-forever arming + habit AND logs gone from the db, zero page errors; first run 23/26 — one was a REAL fix (3-day pause read "4 days left"; store now writes `+ (days-1)`), two were probe-encoding misses (CSS `uppercase` transforms innerText; case-insensitive matching fixed); server start/verify/kill in one chained command, 3100 killed, 3000/3001/3101 confirmed free.
- **Gates (B4 round 5, 2026-10-26):** tsc 0; eslint 0 errors (the 3 pre-existing `habit-month-calendar.tsx` warnings: unused `onOpenValueInput`, `_`, `_isScheduled`); 603 tests; `next build` clean; **12/12** production-build probe checks — counted hold/contextmenu ← session only (no stacked edit), simple hold completes + contextmenu opens the history-tab edit sheet, heatmap header ← session, heatmap cell ← nothing + DB untouched, selected-date tile hold fills the day, water-bar contextmenu keeps fill-to-target; first run was 11/12 on a probe marker (the contextmenu edit sheet opens on the history tab, its tab label is the marker, NOT "Save Changes") — not an app miss; server start/verify/kill in one chained command, 3100/3000/3001 confirmed free after every run. Probe: `%TEMP%\opencode\verify\hold-route\probe.js`.
- **Gates (B2, 2026-10-25):** tsc 0; eslint 0 errors, back to the 8 pre-existing warnings in the touched folder (the transient 9th was an unused `DOMAINS` import in edit-habit-modal, removed); 42 files / 603 tests (13 new across `habit-form-summary.test.ts`, taken red on the missing module first); `next build` clean; **34/34** production-build probe checks — see the §9 B2 entry for the three probe lessons (headless dark default, seed-vs-schema emergencyVersion, auto-keystone first habit); port 3100 killed in the same chained command as the probe runs; 3000/3001 checked free.
- **Gates (counted-habit session, 2026-10-25):** tsc 0; eslint 0 errors, and the 8 warnings in the touched folder are pre-existing (identical with the diff stashed — no new warnings); 41 suites / 590 tests (19 new across `habit-units.test.ts` + `session-timer.test.ts`, first taken red on missing modules); `next build` clean; **26/26** production-build probe checks (see §9 entry for the full list and the probe-only lessons); verifier subagent ran after green and its two conditions (eslint pass, docs-in-commit) are closed in this commit; 3100 killed, 3000/3001/3101 checked.
- **Gates (S19 completion + S21):** tsc 0; eslint 0 errors on every touched file (the only warnings are the two pre-existing ones in `stats/page.tsx`: unused `Sparkles` and `targetXp`); 39 suites / 571 tests (26 new: 8 reward-bonus, 8 frog, 10 week-comparison); `next build` compiled clean; 23/24 scripted probe checks in light and dark (the 24th is the pre-existing #418, see S23); port 3100 killed and confirmed closed.
- **Gates (S23):** tsc 0; eslint 0 errors; 39 suites / 571 tests; `next build` clean; the card asserted in both themes (24% vs 5%, 5-of-21 vs 1-of-21, +19 pts) and absent when the habits did not exist last week. The two React #418 text-hydration errors on `/stats` were reproduced on a build with the card removed (`no-card-check.js`), so they predate S23.
- **Gates (S25 removal):** tsc 0; eslint 0 errors on the touched files; 36 suites / 545 tests (the 11 S25 tests are gone with the feature); `next build` compiled clean; upgrade probe: a browser that had opened the S25 build (DB version 3 with `energyLogs`) opens the new build without a VersionError, keeps its habits, loses the `energyLogs` store, and shows no prompt; fresh-profile load also clean; port 3100 killed and 3000/3001/3100 confirmed free.
- **Gates (S25):** tsc 0; eslint 0 errors on the five touched files (repo-wide warnings untouched); 37 suites / 556 tests (11 new gate tests); `next build` compiled clean; 14/14 probe checks (asks once with habits, five labelled levels, one stored row keyed `userId:date`, no re-ask after answering or skipping, skip stores nothing and holds across a reload, no prompt with zero habits, dark stores level 3); port 3100 killed and 3000/3001/3100 confirmed free.
- **Gates (S22):** tsc 0; eslint 0 errors (14 pre-existing warnings in the touched files); 36 suites / 545 tests; `next build` compiled clean; 11/11 probe checks in light AND dark (priority `Next`, keystone first with `DONE`, both unlogged habits present, archived absent, four slots); port 3100 killed. The gate was committed red at `73577e5`; four of its own expectations were corrected by the supervisor before any implementation (arithmetic/fallback-order only — no rule weakened), and the verifier's finding that the fallback path never exceeded the slot count was closed with a fifth test.
- **Gates (S24):** tsc 0; eslint 0 errors (80 pre-existing warnings repo-wide); 33 suites / 505 tests; `next build` compiled clean; scripted probe PASS in light AND dark (7th day done opens the popup, habit named, panel opaque in both themes, dismisses, never returns on reload); the 61 KB dialog-kit chunk is absent from the `/habits` manifest; port 3100 killed and confirmed closed.
- **Gates (S19):** tsc 0; eslint 0 errors (80 pre-existing warnings repo-wide; the only warning in the touched files is the pre-existing unused `getDisplayHobbies`); 34 suites / 522 tests (17 new keystone tests); `next build` compiled clean; probes A and B PASS — A: light + dark at 360px, keystone first in list and heatmap, marker on the second line (name 93-109px, ring inside the card), designation at the top of Advanced settings (hidden until Edit Details → Show), replacement confirmation (Keep current leaves the pin untouched, Replace moves it, no-keystone applies immediately, alert readable in both themes), moving the pin reorders the list and moves the badge, wallpaper shows the keystone first with six habits competing for four slots; B: the first habit created through the real UI is pinned. Port 3100 killed and confirmed closed; port 3000 (owner) untouched.
- **Gates (S20 decline / S21 defer / S22 + S23 briefs):** docs-only session — no code, no build; `main_plan.md` + this file only. S21 deferred to after the phases (C13 open); S22 and S23 briefed, neither approved.
- **Gates (S15 brief-only):** docs-only session log — no code, no build from this session.
- **Gates (S3 decline):** docs-only commit \u2014 main_plan.md + context.md; no code touched, no build run (nothing to build).
- **Gates (M27 fix):** tsc 0; eslint clean (touched file); 32 suites / 491 tests; `next build` compiled clean; align-probe reports exact 0 offset; PERF-19 harness full green; port 3100 killed both runs.
- **Gates (M27):** tsc 0; eslint clean (touched files); 32 suites / 491 tests; `next build` compiled clean; PERF-19 harness full green (windowed cells, pager, swipe-through, zero console errors); wide + narrow screenshots verified; port 3100 killed both runs.
- **Gates (M26):** tsc 0; eslint clean (touched files); 32 suites / 491 tests; `next build` compiled clean; PERF-19 harness full green after the move (pager assertions unchanged); screenshot verified; port 3100 killed and confirmed closed.
- **Gates (M25):** tsc 0; eslint clean (all touched files); 32 suites / 491 tests; `next build` compiled clean; PERF-19 harness re-ran fully green on the windowed matrix (224 cells, delegated interactions, pager paging and end-disabling, vertical swipe scrolled the page, zero console errors); list-pref flash probe green (zero heatmap samples); warm-nav timing desktop-a-wash (347→353 ms); every server run on port 3100 killed and the port confirmed closed.
- **Gates (M24):** tsc 0; eslint clean (touched file); 31 suites / 482 tests; `next build` compiled clean; PERF-19 verify harness re-ran fully green on the seeded production build; port 3100 killed both runs.
- **Working tree (2026-10-20):** clean after the PERF-19 commit; 4 touched files + new `habit-heatmap-grid.tsx` staged by explicit path; the other session’s files never touched.
- **Gates (PERF-19):** tsc 0; eslint 0 errors (touched files; 3 pre-existing unrelated warnings in edit-habit-modal); 31 suites / 482 tests; `next build` compiled clean; functional browser check green (728 cells, select/complete/un-complete/future-select all through the one delegated handler, counted partial alpha 0.576, zero console errors).
- **Working tree (2026-10-20):** clean after this commit; the heatmap render-isolation refactor (React.memo grid, per-habit store selectors, delegated cell clicks) is NEXT, in flight on top of this commit.
- **Working tree (2026-10-20):** clean after the round-4 commit; explicit paths only, other session's files never touched.
- **Working tree (2026-10-20):** clean after the round-3 commit. The other session's previously-uncommitted file (`timeline-hour-slot.tsx`) landed in their `68e0b73` — no foreign files left. Expect more commits from them mid-feature; re-check `git status --short` and log before every commit and stage explicit paths only.
- **Gates (PERF-7 round 2):** tsc 0; eslint 0 errors (touched files); 31 suites / 482 tests; `next build` compiled clean.
- **Next:** no pre-approved queue — owner picks one per session. **`B13` is now `SHIPPED` (pause / archive with restore / ask-first 14-day review, 2026-10-26); `HD18` and `HD19` shipped with it.** `B2` SHIPPED (form reorganisation + live preview, 2026-10-25), `S19` SHIPPED (pin + 1.5x, 2026-10-25), `S21` SHIPPED (2026-10-25, C13 resolved at 2x/+15 additive) and `S23` SHIPPED (2026-10-25). `S25` and `S20` were **declined by the owner** (do not re-open). Also open: `B1` (searchable template library), `B5` (colour consistency remainder; wallpaper half on Phase-5 hold), `B12` (flexible rollover), D1 remainder ("Why" panel). One pre-existing defect still worth its own small item: the Schedule page’s "Daily Allocation" box counts "Scheduled" by a different rule than the S18 plate (BUG-17 family). The stats screen’s **93% Adherence tile is a hardcoded placeholder** — still a candidate defect of its own.
- **S19/S21/S23 verify artifacts:** `%TEMP%\opencode\verify\s19-s21-s23\probe.js` — seeds `profiles[0]` (never clears profiles), three habits (frog=critical, keystone=optional, other=focus), overrides `Date` to 09:00/11:00 per page, switches to List view, clicks the completion ring by row name, and asserts: settled 2-of-3 day = 53 XP with `bonusXp` 23; frog +15 before 10:00 and 0 at 11:00; keystone +8 both times; the combined habit captures 15 and 8 separately; the card at 24% vs 5% / +19 pts in dark and light; no card when the habits did not exist last week. `debug-list.js`, `debug-dom.js` and `no-card-check.js` are diagnostics — the last proves the React #418 warning exists without the card. **Seed lesson:** the habits screen defaults to the HEATMAP view, so the completion ring only exists after switching to List, and a click that walks up from a habit name must stop at the ancestor owning EXACTLY one ring or it lands on the first row of the list container.
- **S25 removal probe:** `%TEMP%\opencode\verify\s25-removal\` (`upgrade-probe.js`). It runs twice against one persistent browser profile: first on the S25 build (creates DB version 3 with `energyLogs` and one habit), then on the removal build (asserts the app loads with no VersionError, the habit survives, `energyLogs` is gone from the object stores, and the energy prompt never appears). The old S25 probe and screenshots remain under `s25\` as history only.
- **S22 verify artifacts:** `%TEMP%\opencode\verify\s22\s22-probe.js` (seeds five live habits plus one archived with priorities and today's logs; asserts the planner `Next` and the wallpaper order/`DONE` marks in light and dark; screenshots `planner-light.png`, `planner-dark.png`, `wallpaper.png`).
- **S19 verify artifacts:** %TEMP%\opencode\verify\s19\ (s19-probe.js + seed-s19.js, s19-probe-first.js, plus the style/stack diagnostics). Seed writes into profiles[0] and sets odyssey_habits_view, odyssey_theme_mode and odyssey_wallpaper_enabled (the wallpaper route redirects to /stats while the toggle is off). Open the habit edit sheet by dispatching a contextmenu on the card: real touch swipes and Puppeteer hit points land on child SVGs in headless and silently do nothing.
- **Verify artifacts:** `%TEMP%\opencode\verify\` (`perf16-smoke.js`,
  `rail-check.js`, `verify-perf5.js`, `verify-c2-hold*.js`); Chrome path and seed
  keys as recorded above.
- **PERF-19 verify artifacts:** `%TEMP%\opencode\verify\perf19\` (`verify-perf19.js` + its `seed.js`; the seed must clear `profiles` first — see the durable lesson in the PERF-19 entry).
- **M25 verification artifacts:** `verify-perf19.js` (extended: windowed cell counts, pager paging/disabled-ends, touch-swipe scroll-through), `list-check.js` (no-heatmap-flash probe), `measure-open.js` (warm-navigation timing, same script both builds); all in `%TEMP%\opencode\verify\perf19\`.
