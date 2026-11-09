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
1. context.md                <- this file (~800 lines). Everything below follows from it.
2. main_plan.md  sections 0-2.5 ONLY  <- phase order + generated feature index. STOP THERE.
3. node scripts/plan.js next (or: show <ID>)  <- what to work on, ~2K tokens
4. the named plans/phase-*.md file  <- full spec for THAT feature only, before coding
5. Hindsight recall (docs/HINDSIGHT.md) for the area, if the work is non-trivial
```

Full specs live in `plans/phase-*.md`; feature lines are edited only through
`node scripts/plan.js` (`list | next | show | done | status | refs | reindex |
check | queue`). Older session entries live in `context-log.md` and in
Hindsight memory -- recall, do not re-read.

Read Ã‚Â§11 (Rules) before you write anything. It is short and it is binding.

**Do not ask the owner to repeat what is written here.** If something is
missing, that is a bug in this file Ã¢â‚¬â€ add it, do not request it again.

### 0.2 At the end of every session Ã¢â‚¬â€ write back before you commit

`context.md` is only worth reading if it is kept true. Before your commit:

| What changed | Update here |
|---|---|
| Shipped a feature | Ã‚Â§9 Session Log (new entry) + Ã‚Â§1 if user-visible, then `node scripts/plan.js done <ID> "<note>"` and `node scripts/plan.js queue add <ID> "<brief>"` |
| Learned a non-obvious constraint / bug + real fix | Ã‚Â§9 Session Log, Ã‚Â§11 if it is a permanent rule, and store it in Hindsight (REST API, docs/HINDSIGHT.md) |
| A fact below is wrong | Fix it in place, same commit. Never leave a known-wrong line |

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
- **Keep Ã‚Â§9 a rolling window** (~6-8 newest entries). Move older entries to
  `context-log.md`; they are also in Hindsight. The queue (5 items) is what
  triggers `/verify` -- the owner's batch audit.

### 0.3 What belongs here vs `main_plan.md`

| | `context.md` (this file) | `main_plan.md` |
|---|---|---|
| Purpose | Fast orientation + durable learnings | Order, priority, **status** |
| Read cost | One file, ~800 lines | Sections 0-2.5 only (~300 lines) + one phase file |
| Changes | Every session | Only when a feature ships |
| Feature status | **Never** Ã¢â‚¬â€ points at `main_plan.md` | Canonical |

Status lives in `main_plan.md` (feature lines in `plans/phase-*.md`, generated
index in §2.5) and nowhere else (rule C10).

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

**Use the script — never raw `Start-Process`.** It encodes every rule below:

```powershell
powershell -File scripts\dev-server.ps1 up        # start on 3100 + assert Ready (fails if not)
powershell -File scripts\dev-server.ps1 down      # kill ALL listeners on 3000/3001/3100 by port PID
powershell -File scripts\dev-server.ps1 status    # what is listening right now
```

The script starts the production server (`next start`, not `next dev`), asserts
`Ready`, and kills by the port's owning PID, exactly as the historical
incantation (kept in git history and in `scripts/dev-server.ps1` itself) did.

**Why the port's PID and not a remembered one:** `next start` spawns a child, so
the process you started may already be gone and the one holding the port is not
the one you know about.

**Why assert `Ready`:** a server that failed to bind still answers requests Ã¢â‚¬â€
with the **previous** build. "The page loaded" is therefore not evidence that
what you are testing is what you changed. `EADDRINUSE` in the error log means
you are reading stale output.

Kill **every** listener on 3000 / 3001 / 3100 before finishing (`down` does
this), and say so in the report. A server left running is the one mistake that
silently corrupts the *next* task rather than the current one.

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

**One command runs the four web gates in order:** `npm run verify`
(typecheck Ã¢â€ â€™ lint Ã¢â€ â€™ tests Ã¢â€ â€™ build). Use it instead of typing the chain.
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

> **Rolling window: the newest entries live here.** Older entries are archived in
> `context-log.md` (same folder) and stored in Hindsight memory -- recall them with
> the REST API (docs/HINDSIGHT.md) instead of re-reading this file. Trim this window
> whenever it passes ~8 entries; the archive absorbs everything older.

### 2026-11-09 - B series closed: B11 and B12 marked DECLINED by owner decision
- B11 (habit stacking "After A, do B" + temptation bundles): changed from DEFERRED to DECLINED — by owner decision 2026-11-09, need not to work on. Do not re-open without a fresh owner instruction.
- B12 (flexible habits, rollover, hardening window): changed from NOT BUILT to DECLINED — by owner decision 2026-11-09, need not to work on. Do not re-open without a fresh owner instruction.
- All other B series items are already SHIPPED, DECLINED, or PARTIAL with prior owner decisions.

### 2026-11-09 - plan: XL16 reels/Shorts tally on the home-screen widget (plan only, no code)

**What was added:** `XL16` in `main_plan.md` §7.4 (Phase 5, Wallpaper and widgets) - the BrainPal reels/Shorts count (`BP-1`, Phase 2 §4.7) displayed on the `XL12` Glance widget. Status is `BLOCKED`, not `NOT BUILT`: it waits on two named dependencies that do not exist yet (`XL12`'s widget surface, and `BP-1`'s counter, which is itself `GATED` on a Play Accessibility-policy decision + ADR).

**Durable constraint for whoever builds it:** a Glance widget is native and cannot read IndexedDB, and the web layer is only a WebView of the deployed site - so the tally must be stored natively by the counter service and mirrored **read-only** through `android-bridge.ts`. The widget must not create a wake loop (Glance's own `updatePeriodMillis`; Android floors it at 30 min, and the midnight reset is derived, not alarmed), must default off with a defined frozen "counting off" state, and must say **minutes** rather than a count if `BP-1` ships the `UsageStatsManager` fallback.

**No code, no schema, no gates run** - docs-only change.

### 2026-11-09 - workflow restructure: plan CLI, phase spec files, /verify batch audit (SHIPPED)

**Owner-requested change to how agents work, not to the app.** The mandatory session read was ~160K tokens (main_plan 343KB + context.md 202KB read whole before any code). It is now ~15K.

- **`main_plan.md` phase sections moved verbatim** into `plans/phase-1.md` ... `plans/phase-7.md` + `plans/phase-performance.md` by `scripts/split-mainplan.ps1` (line-range extraction, nothing rewritten). `main_plan.md` keeps §0-§2, gains a **generated §2.5 index** (one line per feature, built by `node scripts/plan.js reindex` between `PHASE-INDEX` markers), then §10-§12 unchanged.
- **`scripts/plan.js`** owns all status reads/writes: `list / next / show / done / status / refs / reindex / check / queue`. `done` and `status` edit the phase-file line AND regenerate the index in one step, so they cannot drift. `refs` automates the cross-reference sweep. `check` fails on status conflicts and a stale index (it is a dry run - it never writes).
- **Pre-commit hook** `.githooks/pre-commit` (repo root; `npm run postinstall` sets `core.hooksPath .githooks`): runs `plan.js check` when plan files are staged, and **blocks commits that touch app code but neither the plan nor `context.md`**. Bypass only with `--no-verify` for genuinely docs-exempt changes.
- **`npm run verify`** = typecheck → lint → tests → build, cheapest that can fail first.
- **`scripts/dev-server.ps1 up|down|status`** replaces the raw `Start-Process` incantation (start + assert `Ready`, kill 3000/3001/3100 by port PID).
- **`context.md` §9 is a rolling window** (~6 newest entries). 16 older entries archived to `Market Research/context-log.md` by `scripts/split-context.ps1` (1417 → 814 lines). Durable learnings should be stored in Hindsight; recall instead of re-reading archives. Two session entries that had been pasted inside §0.2 were relocated (the 11-09 one back into §9, the 11-01 one to the archive).
- **`/verify`** (new OpenCode command, `.opencode/commands/verify.md`): models queue each shipped feature via `plan.js queue add <ID> "<brief>"`; at 5 the queue is full and the owner runs `/verify`, which runs `npm run verify` once and audits all five (status honest, cross-refs swept, session log recorded), reports anything wrong in app terms, then clears the queue.
- **Root `AGENTS.md`** slimmed to a 60-second orientation + pointer; **`odyssey/AGENTS.md`** is the canonical rulebook (rules 7/11/12 and the commit sequence now reference the tooling; a new "The plan CLI and the /verify queue" section carries the wise-use instructions). `FEATURE_WORKFLOW.md` Stage 3 and `DEVELOPMENT_PLAN.md` §6.5 updated to match.

**Verified:** `plan.js check` parses 332 feature lines / 318 ids, 0 conflicts, index fresh; `done`/`status` round-trip exercised (HD15 DECLINED → back to NOT BUILT); queue fill to 5/5 and clear exercised. Gates for the tooling commit itself: `npm run verify` (tsc, lint, 53 suites / 756 tests, build) — see §10.

**Durable lesson:** Windows PowerShell 5.1 reads BOM-less `.ps1` files as ANSI — an em-dash in a script string breaks the whole file at parse time. Keep `.ps1` scripts ASCII-only; the repo's own encoding guard test caught the class in `src/`, but scripts/ is outside its walk.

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

- **2026-11-09 (workflow restructure, this commit):** `main_plan.md` phase sections split verbatim into `plans/phase-*.md`, §2.5 generated index added; `scripts/plan.js` + `scripts/dev-server.ps1` + `.githooks/pre-commit` + `.opencode/commands/verify.md` added; `package.json` gains `verify`/`postinstall`/`plan` scripts; `context.md` §9 rolling window (16 entries → `context-log.md`); root `AGENTS.md` slimmed to a pointer. **Next feature:** `BUG-19` is the first actionable line (`node scripts/plan.js next`) — its native half is packaged in 1.3.7 but still needs device verification (switch off → close → reopen → master switch must stay OFF); `HD8-HD12`, `HD15`, `D3`/`D5`/`D8`, `E2`/`E4`/`E5`/`E7-E13` remain open. Phase 1 performance audit (PERF) remains the standing recommendation as next investigative work.

- **HEAD before this commit (docs only):** B/C/HD series plan clean-up — `main_plan.md` C3 + C4 marked DECLINED 2026-11-09 (remaining scope closed); A8 marked CLOSED; B8 marked CLOSED; B11 + B12 marked DECLINED 2026-11-09; HD16 + HD17 + HD20 marked DECLINED (dependents of declined B11/B12). No code changes.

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
