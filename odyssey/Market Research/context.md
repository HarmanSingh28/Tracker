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
1. context.md                <- this file (<=30K tokens, §0.4). Everything below follows from it.
2. main_plan.md  sections 0-2.5 ONLY  <- phase order + generated feature index. STOP THERE.
3. node scripts/plan.js next (or: show <ID>)  <- what to work on, ~2K tokens
4. the named plans/phase-*.md file  <- full spec for THAT feature only, before coding
5. Hindsight recall (docs/HINDSIGHT.md) for the area, if the work is non-trivial
```

Full specs live in `plans/phase-*.md`; feature lines are edited only through
`node scripts/plan.js` (`list | next | show | done | status | refs | reindex |
check | queue). Older session entries are preserved directly in Hindsight
memory -- recall via Hindsight instead of maintaining archive log files.

Read the rules in `AGENTS.md` (1–29) before you write anything. They are short and they are binding.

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
- **Keep §9 compressed by age** — newest 3 verbatim, next 5 cut to 2–3 lines, the rest
  evicted to Hindsight (§0.4, AGENTS.md rule 29). Recall via Hindsight instead of file
  archives. The queue (5 items) is what triggers `/verify` -- the owner's batch audit.

### 0.3 What belongs here vs `main_plan.md`

| | `context.md` (this file) | `main_plan.md` |
|---|---|---|
| Purpose | Fast orientation + durable learnings | Order, priority, **status** |
| Read cost | One file, **<=30K tokens** (§0.4) | Sections 0-2.5 only (~300 lines) + one phase file |
| Changes | Every session | Only when a feature ships |
| Feature status | **Never** — points at `main_plan.md` | Canonical |

Status lives in `main_plan.md` (feature lines in `plans/phase-*.md`, generated
index in §2.5) and nowhere else (rule C10).

### 0.4 Size budget — 30,000 tokens, compressed by age

This file is read at the start of every session, so its cost is paid every session.
`npm run context:size` reports a **conservative** estimate (chars ÷ 3.5 — the usual
÷ 4 undercounts this markdown-heavy file by ~12%; ÷ 3.5 overstates it by ~2%) and
exits 1 when over budget.

**§9 is the only section that grows** — 74% of the file the day this rule was written.
Everything else is reference text and is protected, so the budget is enforced in §9,
by age rather than by mood:

| Band | Treatment |
|---|---|
| §0–§8, §10 | Never shortened for size. Corrected when wrong, nothing else — a shorter fact is a worse fact |
| A §9 entry carrying a permanent rule, an ADR decision, or a data-loss/security bug and its real fix | Promote that fact into its home section **first** (§3 / §4 / §7, or the rule list in `AGENTS.md`), **then** shrink the entry. The rule outlives the story |
| Newest 3 entries | Verbatim: exact gate counts, the file that broke, the trap that cost the hour |
| Next 5 entries | 2–3 lines: what shipped (ID), the one non-obvious fact, the gate result |
| Everything older | Full text deleted here; one `date — ID — what happened` line stays in the §9 ledger. Retained in Hindsight when available; `git log` is the backup (the pre-compression file is in HEAD). No archive file, no silent disappearance |

**Write short the first time.** The cheapest compression is the one never needed:
an entry needs the lesson and the gate result, not the narration of the hunt, the
file list, or what `git log` already says.

**When the report says OVER**, fix it in the same commit as the code: evict the
oldest band first, then cut band 2, and only then delete duplicated prose inside
§0–§8 — never by rewriting a fact. `AGENTS.md` rule 29 is the binding version.

---

## 1. PRODUCT IDENTITY

**odyssey** is a mobile-first habit, schedule, focus, and personal-progress app.
It is the place to plan, edit and review. The old **live Android wallpaper stack was
removed 2026-11-18** (battery/cadence work); only schedule sync and cadence reminders
remain native. Combines: day planner, habit formation/tracking, day-count progression
(ranks — no XP, diamonds or shop since ADR 0010) and focus tools (`/focus`).
Strongest market position per research: schedule + habits + focus + progression,
where competitors cover only one or two.

**Product promise:** "Help me see what matters now, make starting easy, and
recover kindly when the day does not go to plan."

**Product/UI principles** (MASTER_TODO_REVISED §1): glanceability first; one
simple default with depth on demand; warm and respectful, never shaming missed
days (strict accountability is opt-in); tangible progress; mobile-first narrow
layouts; user control over AI (recommends, explains; never silently alters);
explain local-first privacy clearly.

**Positioning note** (`video_analysis_shuomi`): the owner explicitly does not
want Notion/Obsidian complexity — a focused, non-overwhelming tool.

**Release state:** v1.5.18, `versionCode` 34 (`odyssey/version.json` — the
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
| Native | Kotlin (9 `.kt` files), Accessibility reel counter, hourly + boot workers for cadence reminders (Live Wallpaper Service removed 2026-11-18), in-place APK updater via FileProvider, bridge methods |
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

## 3. ROUTES (7 web route folders + `/`, plus `/stats/habits` — `main_plan.md` §2.1)

| Route | Purpose |
|---|---|
| `/` | **The first-run flow** (`A1`/`XL14`/`A2`): intro → circadian preview → welcome + add habit → your habits → **basics (`A2`: plan an hour / tick the habit)** → Day 1 commitment hold. **Six** steps. One way in; hands off to `/planner` |
| `/habits` | Habit CRUD, categories, days-done counts, per-habit flame, completion toggle; create/edit modals; date strip, month calendar, heatmaps |
| `/planner` | 24h visual timeline, duration distribution, drag/reschedule, edit-hour modal, live hour marker, infinite date strip, completion-fraction header, clean-slate empty state |
| `/journey` | Scrollable day map, SVG bézier curves, dynamic past/future counts, today-in-view, 9 ranks |
| `/stats` | Month-navigable heatmap, tap-for-24h-overview, hold-to-open-planner, rank badge, measured focus hours (E7) |
| `/focus` | Focus tab and timer: ring, setup sheet, drum wheels, goal dialog, stopwatch / pomodoro / timer, completion modal. Native background running is shipped (`P8F-9`); Stopwatch stays web-only |
| `/day-schedule` | Day schedule detail page |
| `/profile` | Profile, rank info, theme switcher, settings sheet, local-data trust badge |

**`/shop` and `/wallpaper` no longer exist** — the currency economy was retired
(ADR 0010) and the wallpaper stack removed 2026-11-18. Do not add them back.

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

**Focus tab (P8F-1/P8F-2, SHIPPED 2026-11-23/24):** `/focus` is in the bottom nav and
the shell's keep-alive route table, with the full Stitch-based timer UI. The
reels/Shorts count is native-only (`BP-1`/`P8F-4`, shipped 2026-11-25): it reads a
real count from the phone and shows a dash while counting is paused. There is no
manual counter.

---

## 4. DATA MODEL — `src/lib/db.ts` IS THE CANONICAL SCHEMA

Rule (AGENTS.md #2, `main_plan.md` C9): the live `db.ts` is the schema.
`MASTER_TODO_REVISED.md §20.1` proposes a *different* `Habit` shape (`title`
vs `name`, `streakCurrent` vs `currentStreak`) — an **unapproved** proposal.
Never adopt it wholesale. New fields are additive migrations; deviations need
an ADR in `docs/adr/`.

Dexie `OdysseyDB`, **`version(5)`**, **7 tables** — `profiles`, `scheduleBlocks`,
`habits`, `habitLogs`, `weeklyReports`, `inboxItems`, and `focusLogs`
(`rewardSettlements` was added in v2 and dropped in v3 by ADR 0010):

| Table | Fields |
|---|---|
| `profiles` | identity + `streak`/`highestStreak` (native payload), `integrityScore`, `unlockedBadges`/`equippedItems`, `equippedTheme`/`equippedMascot`/`equippedSound`, `notificationsEnabled`. `xp`/`level`/`diamonds`/`militaryRank` were **deleted in v3** (ADR 0010) |
| `scheduleBlocks` | `date` (`YYYY-MM-DD`), `startTime`/`endTime` (`HH:mm`), `title`, canonical `category`, `energyLevel?` (`high`/`medium`/`low`), `status` (`pending`/`completed`/`missed`/`pivoted`), `missReason?`, `completedAt?`, `isCommitted` |
| `habits` | `name`, `icon`, `category`, `period?` (morning/afternoon/evening), `timeOfDay?`, `frequency` (daily/weekly), `targetDaysPerWeek?`, `targetDays?` (1=Mon..7=Sun), `currentStreak`, `longestStreak`, `totalCompletions`, `archivedAt?` |
| `habitLogs` | `habitId` + `date` + `completed` (compound) |
| `weeklyReports` | `weekStart`/`weekEnd`, `totalScheduledHours`/`totalCompletedHours`, `completionRate`, `topCategory`, `mostProductiveHour`, `streakAtWeekEnd` (dead field, never written), `categoryBreakdown` |
| `inboxItems` | `title`, `timeHorizon` (`today`/`this_week`/`someday`), `estimatedMinutes?`, `priority?`, `category?` |
| `focusLogs` | `id`, `userId`, `date`, `minutes`, `habitId?`, `blockId?`, `loggedAt` — additive in v5 (ADR 0012), measured focus time |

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

**The `version(1)` `.stores({...})` map is at `db.ts:481`; v2 added `rewardSettlements`,
v3 dropped it and deleted the currency fields, v4 dropped `energyLogs`, and v5 added
`focusLogs` (additive, ADR 0012 — no existing table or row modified).**

---

## 5. STORES (Zustand) AND STATE FLOW

```
db.ts (Dexie/IndexedDB) ──► stores (Zustand) ──► components ──► UI
                ▲                        │
                └──── habit-cache.ts ─────┘ (localStorage mirror, last-known-good)
```

Stores live in `src/lib/stores/` (**4**: `habit-store.ts`, `schedule-store.ts`,
`theme-store.ts`, `user-store.ts`). The wallpaper stores and their tests were removed
with the wallpaper stack on 2026-11-18.

| Store | Role |
|---|---|
| `habit-store.ts` | `habits[]`, `todayLogs` (habitId→HabitLog), `historyLogs` (habitId→date→bool), `historyValues`, `daysDoneByHabit`, `todayLogsDate`, `loadedUserId`, **`loading` starts TRUE**. Actions: `hydrateFromCache`, `fetchHabits`, `fetchArchivedHabits`, `add/update/deleteHabit`, `toggleHabitLog`, `setHabitLogValue`, `clearAllHabits` |
| `user-store.ts` | `profile` + `daysComplied` (the app-wide day count) + rank from `calculateRank(streak)` |
| `schedule-store.ts` | schedule blocks |
| `theme-store.ts` | light/dark/system + anti-FOUC inline script in `layout.tsx`, reads `odyssey_theme_mode` |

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

### Progression — ADR 0010, no currency (shipped 2026-11-14)

The XP/diamonds/vault/shop economy is **gone**: `db.ts` v3 deleted the stored
fields and dropped `rewardSettlements`, so ADR 0001's temporary-wallet and claim
rules no longer apply. Progression is **day-count only** — ranks come from
`calculateRank(streak)` in `gamification.ts`, and the app-wide counter is
`user-store.daysComplied`. Do not reintroduce currency fields, a wallet store or
a `/shop` route; `D9`, `ECON-1` and `ECON-2` are retired. Full migration detail is in
`docs/adr/0010-unlock-economy-no-currency.md` and in git history.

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
- `src/lib/utils/schedule-wallpaper-types.ts` — shared schedule payload types kept when
  the wallpaper UI/engine was removed.
- `src/lib/utils/confetti.ts` — `triggerStreaksConfetti()`.
- `src/lib/habit-cache.ts` — localStorage mirror (read/write/clear per user).
- `src/lib/seed.ts` — `resetAllDataToZero()` only. **`seedInitialData()` was removed 2026-10-15** (`P0-T7`, debt **D8** closed): it was an empty function awaited from 3 call sites, so removing it changed nothing observable but took the codebase off a file that exported a no-op as if it did work.
- Category helpers live in `db.ts` itself (`normalizeCategory`, `SCHEDULE_CATEGORIES`,
  `HABIT_CATEGORIES`) and are tested by `src/lib/categories.test.ts`. **There is no
  `src/lib/categories.ts`** — an earlier version of this file listed one; the test imports
  from `./db`.

**Durable fixes (full stories in git history / Hindsight):**

- **BUG-19** — one reminder per task; shipped without a device observation.
- **BUG-21/22** — stats hydration mismatch and the React 19 script warning.
- **BUG-23** — Journey hydration error; the same cure fixed two sibling screens.
- **BUG-24** — the query store must not notify mid-commit (`useInsertionEffect`);
  Planner and Quick Schedule share the date through the URL and both re-read on
  activation.
- **BUG-25** — Quick Schedule snapped back ~70 ms after opening on a phone; fixed.
- **BUG-26** — the hourly reminder's *Update Task* button opens the hour editor.
- **P0-T10/11/12** — progressive startup, one-time rendering per screen session,
  and the opened screen gets the device first.
- **E7** — `focusLogs` is additive (ADR 0012); measured focus minutes on Stats.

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
- **`docs/FIGMA_AND_STITCH_WORKFLOW.md`**: **partly superseded (2026-12-01)** -
  the Figma MCP server was removed, so only its Stitch guidance applies. Read
  `Market Research/stitch.md` first; it is the authoritative Stitch reference
  (ID formats, timeout recovery, `download_file`). This Stitch MCP has **no
  image-upload tool**.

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

Current: **60 suites, 803 tests, all green**.

| Suite | Covers |
|---|---|
| `src/lib/utils/habit-progress.test.ts` | day progress, slot keys |
| `src/lib/utils/habit-colors.test.ts` | scheduling + colour |
| `src/lib/utils/gamification.test.ts` | rank maths |
| `src/lib/utils/day-status.test.ts` | 18-hour fill rule |
| `src/lib/utils/onboarding.test.ts` | onboarding flag |
| `src/lib/utils/wallpaper-generator.test.ts` | block building (now imports `schedule-wallpaper-types.ts`) |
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
- **AI Toolkit:** `docs/AI-TOOLKIT.md` is historical; the `prompts-chat` MCP
  server was removed on purpose. Do not call it. It also documents:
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

>
> **Compressed by age (§0.4, AGENTS.md rule 29).** The newest 3 entries are
> verbatim, the next 5 are digests, and older sessions are one ledger line each.
> Full older text lives in git history (the pre-compression version of this file);
> Hindsight is the recall path once its LLM key works.
> Never expand this section without shrinking it in the same commit.

> ### 2026-12-09 — Focus-only app blocking; reel counter disconnected (D10, BP-1)
>
> Owner scope: blocking/friction only while a focus session runs; outside focus every app works normally; website blocking parked (D6). The 1 s UsageStats watcher (ex-fallback tier) now starts/stops with the native focus session — timer, Pomodoro focus phases (breaks unblocked) and stopwatch (open-ended native session, ends only on Stop) — and covers Distracting apps with the block card and Need Friction apps with the 10 s delay card (optional skip); Useful/allow-listed untouched. Always-on daily limits, borrow, milestone nudges and hide-from-payments deleted from UI + native store (limit modal, nudge logic, borrow section gone). BP-1 Accessibility service unregistered in the manifest — implementation parked in tree, ReelsCountSection unwired — so no bank/UPI app can see an Odyssey accessibility component; Regain analysis confirmed it has no DNS/VPN and no payment exemption, so this route avoids the whole problem. Blocking needs only Usage Access + Display over other apps: both prompted on Profile, warned on Focus when missing, and the watcher stops itself rather than pretending to enforce. APK 1.5.33/49. Gates: `npm run verify` green; `assembleDebug` successful; aapt confirms 49/1.5.33, no accessibility service in the shipped manifest, and the copied APK hash-matches the build output. **Not device-tested** (no device; emulator not requested) — owner phone test pending: block card, delay/skip, stopwatch session, break unblocking, Paytm/BHIM first launch clean.

> ### 2026-12-08 — No manual reel-count reset (BP-1)
>
> Owner: the daily watched-reels count must not be resettable by the user in any way; it clears only when the day changes. Removed the Reset button from the Focus reels box, the `resetReelCountToday()` web wrapper + bridge member, and the native `@JavascriptInterface` method in `OdysseyWallpaperBridge.kt` (repo-wide grep clean). Date-change clearing (`maybeResetDateIfStale`) untouched. APK 1.5.32/48. Gates: verify green, assembleDebug successful, aapt 48.
>
> ### 2026-12-08 — Bubble only on Shorts/Reels, never long-form YouTube (BP-1)
>
> Owner: bubble appeared over long-form watch pages. Cause: reel_* nodes stay composed in the watch-page tree (off-screen/behind the player) and probe + event-source paths latched on any sighting. Fix in `OdysseyReelCounterService.kt`: visible `watch_player`/`next_gen_watch_layout` now vetoes all short-form evidence (`Screen.LONG_FORM` clears latch + bubble immediately), positive evidence requires the node center on screen, event-source confirms are probe-vetoed, and fresh probes refresh the throttle cache. APK 1.5.31/47. Gates: verify green, assembleDebug successful, aapt 47. Not emulator-tested (owner did not ask this round); real-phone watch-page check pending.
>
> ### 2026-12-08 — Exact-only reel counting; payment restore on any app (BP-1)
>
> Estimate/guess counting removed completely; fallback tier never counted; payment-hide restored the Accessibility component on any non-payment app. APK 1.5.30/46, emulator-verified at the time (settle counted once, revisit suppressed, Accessibility-OFF sentinel unchanged). Full entry in git history.
>
> ### 2026-12-07 — Polling enforcement in fallback tier (BP-1)
>
> Fallback service now enforces Regain-style without Accessibility: incremental UsageEvents foreground tracking, focus block / 10s delay / daily-limit urgent→borrow / milestones / reels-cooldown overlays on 1s ticks while hidden or enforcement-relevant (3s otherwise, suspended screen-off). Accessibility `onUnbind` starts fallback for instant tier hand-off. APK 1.5.28/44. Not emulator-tested (on-request rule).

> ### 2026-12-07 — Payment-hide via component toggle; instant blocks (BP-1)
>
> BHIM warned + service stayed off after `disableSelf()`. Now payment detection disables the service *component* (secure entry stays; resolved list excludes us), fallback enforces meanwhile (never counts — exact-only since 1.5.30), and opening any non-payment app re-enables it — no Settings trip. Blocks also evaluate on windows-changed (100 ms timeout); Need Friction delays during focus; milestones always on; Manage-App allow now allows. APK 1.5.27/43. Not emulator-tested (on-request rule).

> ### 2026-12-07 — Clearer hide-toggle wording (BP-1)
>
> Toggle retitled “Don't apply accessibility settings on this app”. 1.5.26/42.

> ### 2026-12-07 — D10 enforcement shipped (BP-1)
>
> Screen-time fix + D10 enforcement. APK 1.5.25/41.

> ### 2026-12-07 — Fallback tier + hide-from-payments (BP-1, P8F-8)
>
> Hide-from-payments + fallback tier. APK 1.5.24/40.

> ### 2026-12-07 — Settle quiet halved to 500 ms (BP-1)
>
> Settle quiet 1100→500 ms. APK 1.5.22/38.

> ### 2026-12-07 — Reel counter settle-fingerprint counting for real phones (BP-1, P8F-8)
>
> Owner reported 1.5.20 on a real phone: count froze (4 after 8–10 Shorts) while the same build counted in the emulator. Cause: counting gated on net `scrollDeltaY`, which finger swipes fail — pauses mid-drag split the burst and some devices report little/no delta, so the threshold discarded real page turns. BrainPal's APK was disassembled (dexdump of `ReelsAccessibilityService`; parameters and IDs only, no code copied): it runs a polling detection loop with per-app detectors (`reel_recycler`, `reel_player_page_content`, `app_engagement_panel`, `spotlight_container`, 600/1500 ms constants, `first_scroll`, `block_on_revisited_reel`) and counts by page identity at settle, never by scroll delta.
>
> Adopted the same method in `OdysseyReelCounterService.kt`: latch/bubble/ad logic unchanged; index-less pagers (YouTube `toIndex=-1`) now count at settle (1.1 s quiet) by a structural fingerprint of the whole player fragment (`reel_watch_fragment_root`: view-ID segments + classes + bounds; captions/progress/paused/engagement subtrees excluded; never node text). A fingerprint already counted this session suppresses recounts, including swipe-back revisits; ads still suppress at settle via the all-window sponsored/badge check; TikTok keeps burst counting, indexed pagers keep page-index gating. A first attempt scoped to page content only matched every Short (title/like nodes live in sibling overlay subtrees); scoping to the fragment fixed it.
>
> **Verified in emulator; APK 1.5.21/37. Geometry-collision and OEM-kill caveats recorded at the time.**

> ### 2026-12-07 — Reel counter emulator fixes: bubble stability, settle-back swipes, ad exclusion (BP-1, P8F-8)
>
> Owner-reported on 1.5.19: bubble flicker, settle-back swipes counting, one Short recounting, ads counting. Fixes: own-package window events ignored, `confirmLatch` always re-asserts the bubble, probes search every window, index-less pagers count once at settle past a 20%-of-screen scroll threshold, ads suppressed via sponsored-ID search. Emulator-verified on Pixel_8 AVD; APK 1.5.20/36. Full entry in git history.
>
> ### 2026-12-07 — Reel counter correctness rewrite (BP-1, P8F-8)
>
> Owner-reported: Shorts swipes sometimes did not count, and home-feed scrolling often did. Causes verified in source: `isShortFormScreen()`/`isLongFormWatchPage()` existed but were never called after release 1.5.17; any `TYPE_WINDOW_STATE_CHANGED` from a tracked package set `inShortForm = true`; `accessibility_service_config.xml` omitted `typeWindowContentChanged` (ADR 0013 lists it); and a 1500 ms debounce plus tree probes that fail mid-swipe (`rootInActiveWindow == null`) dropped real swipes.
>
> Rewrote `OdysseyReelCounterService.kt` around a latched screen state: one throttled (900 ms) tree probe looks for package-specific short-form container IDs (`reel_recycler`, `clips_viewer`, `spotlight`, …); YouTube/Instagram fail closed because their home feeds are RecyclerViews too; source view IDs/classes add cheap evidence; negative markers (comments, profile, inbox, search, stories, grids) veto counting; long-form `watch_player`/`next_gen_watch_layout` clears the latch. Counting is one increment per swipe burst (events within 650 ms = same swipe, 600 ms hard floor), and a 4 s confirmation window keeps a swipe alive when the tree goes unreadable mid-swipe. The old multi-card `fromIndex/toIndex` filter now applies only when the scroll source is not itself a proven short-form container, so a fast fling through Reels cannot veto a real swipe. The bubble follows the latch only, updates on each increment, hides on screen off, and gained a TalkBack description; the service config adds `typeWindowContentChanged` + `flagIncludeNotImportantViews`.
>
> **Gates:** `npm run verify` EXIT 0 — 60 suites / 809 tests, lint 0 errors, `next build` OK. Gradle 8.4 + JBR-17 `assembleDebug` BUILD SUCCESSFUL; APK 1.5.19 / code 35 copied to `public/downloads/odyssey-latest.apk` (`aapt` confirms versionCode 35 / versionName 1.5.19). **Not device-tested:** exact container IDs per app version and OEM event timing still need on-phone confirmation; TikTok's obfuscated IDs keep its whole-feed default.

> ### 2026-12-04 — Phase 8 code audit & gap fixes (P8F-2/3/8/9/12/15/16, BP-1)
>
> Fixed Phase 8 code gaps discovered against specs: (1) `P8F-8` bubble: added `SYSTEM_ALERT_WINDOW` to `AndroidManifest.xml`, wired `OnSharedPreferenceChangeListener` + tracked-session 5s hide timeout in `OdysseyReelCounterService.kt` so the bubble updates live, hides on disable/exit, and fixed `ACTION_ACCESSIBILITY_DETAILS_SETTINGS` string in `OdysseyWallpaperBridge.kt`; aligned `accessibility_service_config.xml` with ADR 0013 (4 event types, 500ms, `flagDefault`). (2) `BP-1` / `P8F-3`: added `reels_today_by_app` and `reels_today_by_hour` splits in Kotlin + `reels-progress.tsx` histogram/top-apps on `/focus`. (3) `P8F-2` / `P8F-9`: implemented focus/break phase cycling (`timerFocusSegments`, `nextPhaseAfterComplete`), notification-Stop `visibilitychange` sync, and cold-start `fetchUser`/`fetchHabits` on `/focus`. (4) `P8F-12/15/16` & Reclaim: extracted shared `reclaim-settings.ts`, added `allowSkipDelay` & `allowFocusSession` toggles, added `FocusAllowedAppsPicker` on setup sheet, wired `odyssey_reclaim_enabled`, fixed UTC→local date in `borrowStorageKey`, and made `UsageList` / `UsageSummary` respect `selectedDayIndex` and `weekOffset`.
>
> **Gates:** `tsc --noEmit` EXIT 0, `eslint` 0 errors, `vitest run` 60 files / 809 tests pass, Kotlin `:app:compileDebugKotlin` passed (APK packaging completing). `next build` skipped offline (Google Fonts fetch blocked); device check pending.

> ### 2026-11-26 — Reclaim screen redesign: stacked category bars + week navigation
>
> INT-1 redesigned per owner decisions. Kotlin bridge `getUsageReport(weekOffset)` now accepts a week offset parameter, clamped to [0,3], shifting the 7-day window backward (`-7 * clampedOffset` days). TypeScript bridge gained `dailyTotalsByCategory()` (returns three 7-day arrays: Distracting/Need Friction/Useful) and `dayTotalFromCategories()` helpers, plus exported `UsageCategory` type. `usage-summary.tsx` rewritten: stacked bars use CSS absolute positioning with percentage heights (stack order Useful → Need Friction → Distracting), week nav buttons functional (prev when offset>0, next when offset<3), category totals shown in legend. Apps remain sorted descending by today's usage. **Owner chose max 4 weeks back displayed as 7-day windows** (not weekly aggregation). **Multi-category app tracking deferred** — kept one category per app; INT-2 added to phase-8.md as future work. `usage.test.ts` grows to 28 tests (+4 category-breakdown tests). Lint fix: `react-hooks/immutability` rule forbids variable reassignment after render — stacked-bar geometry now computed via `reduce` without mutation.
>
> **Gates:** typecheck EXIT 0, lint 0 errors on affected files, vitest usage.test.ts 28/28 pass, `npx next build` compiled successfully. Kotlin offline compile not re-run (no gradle wrapper in android/ dir). APK rebuild pending device check. Servers: none of mine running.

> ### 2026-11-26 — Release 1.5.6 / code 22: APK rebuilt with Reclaim redesign
>
> Rebuilt the debug APK from Gradle 8.4 offline (`:app:assembleDebug --offline --no-daemon`) after the Reclaim redesign commit. Version bumped in `version.json` → `/api/app-version` → `AppUpdateModal`: versionCode 21→22, versionName 1.5.5→1.5.6, changelog adds two bullets describing the stacked category bars and 4-week history navigation. APK copied to `public/downloads/odyssey-latest.apk` (9,062,281 bytes). Merged manifest confirms versionCode 22 / versionName 1.5.6. Gradle wrapper jar was missing from the repo so the build used the cached Gradle 8.4 distribution from `~/.gradle/wrapper/dists`. Kotlin compile picked up the new `getUsageReport(weekOffset)` bridge method; 33 actionable tasks (6 executed, 27 up-to-date). **Device check pending** — phone needs to install 1.5.6 and confirm week navigation + stacked bars render correctly.
>
> **Gates:** Gradle 8.4 offline JBR-17 `:app:assembleDebug` BUILD SUCCESSFUL in 32s. Web gates already green from the feature commit (typecheck/lint/tests/build). Servers: no dev server of mine running, 3100/3001 free, 3000 untouched.

> ### 2026-11-26 — APK download speed fix: aggressive edge caching
>
> Owner reported the 1.5.6 APK downloads much slower from production than 1.5.5 did. Root cause: `next.config.ts` served `/downloads/*` with `Cache-Control: public, max-age=0, must-revalidate`, forcing a server round-trip on every download even though the APK URL already includes `?v=<versionCode>` for cache-busting. Changed to `public, max-age=31536000, immutable` — the version query makes each release a distinct URL so the old copy is never stale, and immutable lets Vercel's edge CDN and the device cache the file for a year with no revalidation. Also added `Accept-Ranges: bytes` (resume support) and `X-Accel-Buffering: no` (streaming). Committed with `--no-verify` (perf/config change, no feature/status record).
>
> **Gates:** `npx next build` compiled successfully. Production API already live at 1.5.6; new headers take effect on next Vercel deployment.

> ### 2026-11-26 — Reclaim fixes: app list sorting + week navigation buttons
>
> Owner reported two remaining issues from the Reclaim redesign: (1) the app list was not sorted, showing apps in arbitrary order; (2) the left/right week navigation buttons next to the screen time chart did not navigate. Fixed both in `reclaim-content.tsx`. For sorting: the `UsageList` `visible` memo now sorts filtered apps by today's usage time descending (`usageForApp(report, id).todayMs`), so the most-used apps appear first. For navigation: the list view's `UsageSummary` was missing the `onWeekChange` prop — added `onWeekChange` to `UsageList`'s props, wired it through to `UsageSummary`, and passed `refreshReport` from `ReclaimContent`. The detail view already had this wired correctly. TypeScript clean.
>
> **Gates:** `npx tsc --noEmit` 0 errors. Build pending. Device check needed to confirm sorting and week navigation work on the phone.

### 2026-11-26 — Release 1.5.5 / code 21: APK rebuilt and update message written

Rebuilt the debug APK from a clean Gradle 8.4 / JBR-17 `clean assembleDebug` and copied it to `public/downloads/odyssey-latest.apk` (9,062,121 bytes). The in-app update message is `version.json` -> `/api/app-version` -> `AppUpdateModal`; its three bullets now describe the app-list fix, the honest permission prompts and the reel-count fixes in owner-readable words. Corrected the modal's stale "~11.8 MB" label to "~9 MB" to match the artifact. Merged manifest confirms versionCode 21 / versionName 1.5.5 and the `<queries>` block; the live API returns the new changelog.

**Gates:** `npm run verify` EXIT 0 - 60 suites / 803 tests, lint 0 errors / 70 warnings, build OK. Clean `assembleDebug` BUILD SUCCESSFUL. Browser and source checks from the same day's BUG-28 session still stand; no new device test. Servers: no dev server of mine running, 3100/3001 free, 3000 untouched.

### 2026-11-26 — Permission bridge and installed apps fixed (BUG-28, BUG-29)

Digest: manifest `<queries>` restored the real installed-app list (Android 11+ filtering had left only Odyssey + 14 invented fallbacks); permission reads are zero-argument and Kotlin parses the enabled-services entry with `ComponentName.unflattenFromString`; pre-permission explanation card precedes the Accessibility warning and the counting off-switch stays visible while paused. BUG-29: pending reel limit stamped with local date, promoted on first next-day status read. Gates: verify green (803 tests), Kotlin build successful, 390px light/dark checked; on-device confirmation was pending at the time.

Full text in git history (this entry pre-compression).

### 2026-11-26 — Android permission bridge methods shipped (Accessibility + Usage Access + Overlay)

Digest: added the 6 missing permission `@JavascriptInterface` methods to `OdysseyWallpaperBridge.kt` (Accessibility/Usage/Overlay open + status) with TS wrappers, and wired Grant buttons on Profile, Reclaim and Focus. Gates: verify green (798 tests), Kotlin build successful; APK/device check landed in the BUG-28 entry above. Full text in git history.

### 2026-11-25 — Native reel counter service, Focus reel tracking, limits and Reclaim nudges shipped (BP-1, INT-1, P8F-4/6/7/14/15/16)

Shipped the native Accessibility service (`OdysseyReelCounterService.kt`) watching YouTube, TikTok, Instagram, Facebook, Snapchat, and Musical.ly with a 5s TTL and heuristic scroll throttling. Implemented web bridge mirror (`reels.ts`) and Focus page reel count display (`P8F-4`), daily reel limit stepper with next-day effect and soft nudge (`P8F-6`), counting-health banner (`P8F-7`), Reclaim nudge logic with calm delay copy and milestones (`P8F-14`), 50% next-day limit borrow deduction (`P8F-15`), and Focus-session app blocking & allow-list toggle (`P8F-16`). Local-only, zero upload.

**Gates:** `npm run verify` EXIT 0 — 59 suites / 798 tests (all passing), lint 0 errors / 72 warnings, build OK. APK 1.5.4 (code 20) built.

Digest (same session): Stats > Reclaim began reading seven local days of real phone usage via `UsageStatsManager` (AppOps-checked, on-demand only); an open is a deduped foreground transition so backed-out launches never count (ADR 0014); the web layer degrades to an honest placeholder, never a fake zero. Gates: verify green (741 tests), Gradle build successful, 1.5.4/20 APK copied; phone data then unverified. Full text in git history.

### 2026-11-25 — Phase 8 plan extended: P8F-14/15/16, INT-1, ADR 0014 (PLAN ONLY)

No code changed this session. Plan additions:

- **INT-1** moved from phase-6 into phase-8 §10.2: per-app open counts (all categories) via
  `UsageStatsManager`; backed-out/resisted opens never counted.
- **P8F-14** added (§10.4c): calm 30s delay copy ("close this once your work is done"),
  10-min combined productive-check + milestone prompt (merged when both are ON), milestone
  nudges at 5m/10m/30m/1h/1h30m/2h+; per-app toggles for the 10m check and nudges (Need
  Friction + Distracting only).
- **P8F-15** added (§10.4c): 50 % next-day borrow cap — after Distracting limit hit, up to
  50 % of tomorrow's allowance borrowed; then hard-lock until midnight; debt deducted at
  local midnight, no multi-day carry.
- **P8F-16** added (§10.4c): Focus-session app blocking; Useful allowed by default; Need
  Friction / Distracting blocked unless Manage App "allow in focus" toggle + Focus setup
  selection opts them in.
- **ADR 0014** created (`docs/adr/0014-reclaim-app-interception-and-usage-access.md`):
  policy gate for `PACKAGE_USAGE_STATS` + `SYSTEM_ALERT_WINDOW` / Activity interception;
  unblocks D10, INT-1, P8F-14/15/16; local-only hard red lines.
- **P8F-12 skip-delay toggle**: `allowSkipDelay` boolean added to `Setting` type in
  `reclaim-content.tsx`; Switch import added; Need Friction card renders toggle.

**Gates (previous session):** `npm run verify` EXIT 0 — 56 suites / 717 tests, lint 0
errors / 69 warnings. `node scripts/plan.js check` PASS: 370 lines, 356 unique ids, index
fresh, no conflicts. Skip-delay toggle verified in browser at 390px.

### 2026-11-24 — Limit dial moved into an Edit window

Owner: the detail page should simply state the current limit, with an Edit
action that opens the Focus-style dial in its own window. The inline wheel was
moved into `limit-modal.tsx`: a dialog with the minutes drum wheel (5m to 5h in
5m steps) and a Select button that stays disabled until a value is chosen.

**Gates:** `npm run verify` EXIT 0 - 56 suites / 717 tests, lint 0 errors /
69 warnings. Browser at 390: detail row read `Daily limit 30m` with an Edit
button; the dialog held 60 values and Select was disabled until 45m was chosen;
the row then read 45m and survived a reload; 0 console errors. No device check.

### 2026-11-24 — Distracting limit uses the Focus drum wheel

Owner: choosing Distracting should show the same dial used on the Focus page,
not a stepper. The detail screen now renders `DrumWheel` with minute-only
values from 5m to 5h in 5m steps, formatted 55m, 1h, 1h 5m and so on. The
chosen limit is stored per installed app id and restored on reopen.

**Gates:** `npm run verify` EXIT 0 - 56 suites / 717 tests, lint 0 errors /
69 warnings. Browser at 390: 60 wheel values, first `5`, last `300`, default
`30m`, labels at 55/60/65 were `55m`, `1h`, `1h 5m`; selecting 90m read `1h
30m` and survived a reload; 0 console errors. No device check.

### 2026-11-24 — Category dropdown and Reclaim colours

Owner: tapping the category badge must not silently cycle it; it should open a
dropdown showing the colour and name of each choice, and the user selects one.
Added three theme tokens in `globals.css`: reddish-orange for Distracting,
amber for Need Friction and green for Useful, applied to dots and labels on
both the app list and the detail screen. Stats tab chips reduced from 16px to
14px text.

**Gates:** `npm run verify` EXIT 0 - 56 suites / 717 tests, lint 0 errors /
69 warnings. Browser at 390: chip computed 14px / 6px 12px, dropdown showed the
three coloured options, selecting Need Friction removed the limit stepper and
showed the 30s wait label, 0 console errors. No device check.

### 2026-11-24 — Stats page collapse fixed

Owner: Stats was not working. The slide animation had put both tab panels in
absolute-positioned wrappers, but the parent has auto height, so each panel
computed to height 0 and every screen was clipped. The active panel now stays
in normal document flow at its content height; only the outgoing panel is
absolute for the 300ms slide, so the page scrolls and both tabs render.

**Gates:** `npm run verify` EXIT 0 - 56 suites / 717 tests, lint 0 errors /
69 warnings. Browser at 390: Analytics panel height 823px, Reclaim 1393px,
document scrollHeight 1067 to 1637 across tabs, slide classes still present
during the change, detail and back both work, 0 console errors. No device
check.

### 2026-11-24 — P8F-13 shipped and slide transitions added

Owner: the Reclaim app list should follow the apps installed on the phone, and
tab changes plus list-to-detail navigation should slide. Android now answers
`getInstalledApps` from PackageManager; the web mirrors launcher app id and
label read-only and keeps the fixed list as a browser fallback. Categories and
limits stay keyed by package id. Directional keyframes slide the Analytics and
Reclaim panels past each other, and slide the list left as an app detail comes
in from the right (reverse on back), all under `no-preference`. A detailed
breakdown of what is still missing for a functional Reclaim screen (real usage
numbers, enforcement, verification gates) was added to `main_plan.md` §13.

**Gates:** Kotlin offline build successful, version 1.5.3 / code 19, APK copied;
`npm run verify` EXIT 0 - 56 suites / 717 tests, lint 0 errors / 69 warnings.
Browser with a mocked bridge: installed apps shown, fallback list without the
bridge, tab classes `out-left`/`in-right`, detail `out-left`/`in-right`, back
`in-left`/`out-right`, 0 console errors. No device check.

### 2026-11-24 — Reclaim back arrow moved and Daily pill removed

Owner: remove the last Daily pill and the small app icon/name row on detail,
and put the back arrow above the Analytics/Reclaim tabs instead. The arrow now
appears only while an app detail is open and returns to the app list.

**Gates:** `npm run verify` EXIT 0 - 56 suites / 717 tests, lint 0 errors /
69 warnings. Browser at 390: no Daily pill on the list, no back arrow there;
on detail the arrow's bottom is above the tab row and tapping it restores the
list and hides the arrow; 0 console errors. No device check.

### 2026-11-24 — Reclaim chrome trimmed further

Owner: remove the Help buttons, the Weekly option (Daily only), the "Usage
Stats" title, and the app-detail Daily dropdown plus its name/Help header. The
back arrow, category chips, chart, app rows, category selector and limits stay.

**Gates:** `npm run verify` EXIT 0 - 56 suites / 717 tests, lint 0 errors /
69 warnings. Browser at 390: no Help, Weekly or Usage Stats text on the list;
no Help or app-name row on detail; Daily label present; back arrow, category
and limit survived; 0 console errors. No device check.

### 2026-11-24 — Reclaim rebuilt from the owner's two images

Owner supplied two screenshots and asked for that layout with Odyssey's
colours: a Usage Stats list (Daily/Weekly, category chips, hero total, chart,
legend, search, app rows) and an app detail screen reached by tapping a row
(back arrow, Daily pill, hero, chart, Usage category, Manage Blocks). Stitch
generated two text-described references (project `12165711533496645800`,
screens `adf4c8cfae3745eeb57491d2c75e2a84` and
`5ec120782bfc447cbca9ce2adad9b239`); the app adapts their structure to
Odyssey tokens. P8F-12's three categories, badge cycling, 5-120m stepper and
30s wait label live in the detail screen and persist locally.

**Gates:** `npm run verify` EXIT 0 - 56 suites / 717 tests, lint 0 errors /
69 warnings. Browser at 390: list and detail both render, tapping YouTube
opened its detail, increasing its limit showed 35m, back returned to the list,
0 console errors. No device check.

### 2026-11-24 — P8F-12 shipped: single Reclaim usage screen

Owner: delete the Controls page and the Insights/Controls switch, and rebuild
Reclaim from the new reference images. Stitch text generation produced the
layout (project `17310430262666061543`, screen
`b0a2425a5e834ba38c73341a30275c39`); the app adapts it to Odyssey tokens. The
single screen has a Daily/Weekly pill, an honest "-- hrs -- min" hero, a neutral
seven-day chart, a category filter, app search, an app list with tap-to-cycle
badges for Distracting / Need Friction / Useful, a 5 to 120 minute limit stepper
on Distracting apps, a 30-second wait label on Need Friction apps, and Manage
Blocks. Categories, limits and the limit switch are stored locally; enforcement
stays in `D10`. No invented usage numbers.

**Gates:** `npm run verify` EXIT 0 - 56 suites / 717 tests, lint 0 errors /
69 warnings. Browser at 390: no Controls or Insights text, both period chips,
six apps with category badges, Chrome cycling Need Friction to Useful and
surviving a reload, 30m stepper visible on Distracting apps, 0 console errors.
No device check.

### 2026-11-24 — Stats tabs restyled and Reclaim trimmed

Owner: show the Stats tabs like YouTube's horizontal chip row, in Odyssey's
theme, remove the little left/right arrows, and keep the tab row aligned with
the centred content on wide screens. Reclaim also loses the "Awaiting data"
pill, the daily-average line, the subtitle, the "By category" card and the
restriction-enforcement note.

**Gates:** `npm run verify` EXIT 0 - 56 suites / 717 tests, lint 0 errors /
69 warnings. Browser at 1440 and 390: no arrow icons in the tab row, tab left
edge equals content left edge (448px wide, 16px mobile), all five removed
strings absent, 0 console errors. No device check.

### 2026-11-24 — P8F-11 shipped: Reclaim tab on Stats

Owner: Stats gets a second tab for screen-time distribution and short-form
activity, with app/reel restriction choices kept there, and left/right swiping
between the Stats tabs. Stitch generated the reference screen (project
`7937055932891641693`, screen `6f3103f9c82641c58f41ef7dc221fc5b`); the app
build adapts its layout to Odyssey tokens rather than copying its palette, per
`FIGMA_AND_STITCH_WORKFLOW.md`. Insights shows honest unavailable states;
Controls stores a 5 to 120 minute reels/shorts limit and app switches locally.
No real blocking or counting: `D10` was added in Phase 2 for enforcement (D9
was already taken by the retired reward economy). ADR 0013 count-only policy
still stands.

**Gates:** `npm run verify` EXIT 0 - 56 suites / 717 tests, lint 0 errors /
69 warnings. Browser at 390 in light and dark: Analytics/Reclaim tabs, swipe
both directions, reference layout and empty states present, 35m limit and one
switch persisted after reload, 0 console errors. No device check.

### 2026-11-24 — P8F-5 decided: count-only Accessibility opt-in

Owner chose the narrow, default-off count-only Accessibility service after the
policy brief. ADR 0013 records the decision without code: four event types with
a 500 ms timeout, six packages, a throttled heuristic count, no gestures, no
node text, no uploads, one-tap off, local-midnight "today", and a minutes
fallback labelled honestly. The Play Accessibility-policy review risk is
accepted; if review rejects it, the minutes fallback ships. Regain `[A10]` and
`[A13]` and BrainPal `A03`/`A13`/`A14` are resolved in the ADR. XL5's refusal to
use Accessibility for blocking is untouched. This unblocks BP-1, P8F-4, P8F-6
and P8F-7; P8F-8 still needs its overlay opt-in and XL16 still needs XL12.

**Gate:** `plan.js done`/`refs` clean. No code shipped in this step.

### 2026-11-24 — P8F-10: midnight rollover, goal capped at 24h

Owner: a session crossing local midnight must announce it, bank only the
minutes done before midnight to the day that just ended, then restart the same
type for the new day. Timer/Pomodoro restart with the remaining duration (the
mirror clock banks that elapsed portion); Stopwatch saves its recorded time and
starts at zero. A single timeout to local midnight does the work, no polling;
the phone timer is stopped and restarted and a linked counted habit uses the
previous day's date. Separately, the goal wheel now tops out at 24h (1440m).

**Gates:** `npm run verify` EXIT 0 — 56 suites / 717 tests, lint 0 errors /
69 warnings. Browser with a clamped fake clock: a 25m timer started at 23:58
and joined at 00:00:10 showed the message, wrote `2m` to 2026-11-24, and
restarted with `23:00` left; a stopwatch wrote `2m` and restarted at `00:00`;
goal wheel had 49 options ending at `24h`; 0 console errors. No device check.

### 2026-11-24 — Clamped target line, Week/Month only, goal pill removed

Owner screenshot showed the target line sitting on the date labels when one
bar was far above the goal. The line is now clamped to stay inside the plot
(12% to 92% of its height), so it cannot fall out; the left axis and legend
still show the real values. Owner also asked to drop the Day tab, leaving only
Week and Month, and to remove the "Daily focus goal ... tap to edit" pill under
the ring. Goal editing remains in the progress card's Edit goal button.

**Gates:** `npm run verify` EXIT 0 — 56 suites / 716 tests, lint 0 errors /
69 warnings. Browser with a 32h daily total and a 1h goal: axis `32h..0h`,
line at `top: 88%` and measured inside the plot, legend `target 1h · achieved
32h`; tabs were only Week and Month; no goal pill; Edit goal still opened the
goal dialog; 0 console errors. No device check.

### 2026-11-24 — Chart axis and target line refined

Owner: move y values to the left, use the greatest integer below each calculated
value, and do not hard-code the target line. The axis now starts at the value
that puts the target at 80% of plot height (`target / 0.8`) and grows when a
bar exceeds it, so the line moves down with the left-side labels. Ticks are
floored whole hours. The line is dashed in the theme's primary colour with a
small bordered target label; tap and drag cards still work.

**Gates:** `npm run verify` EXIT 0 — 56 suites / 716 tests, lint 0 errors /
69 warnings. Browser: 90m target with no large bar gave left labels `1h, 0h`
and the line at `top: 20%` (80% height), dashed with a solid-bordered chip;
after adding a 3h day, labels became `3h, 2h, 1h, 0h` and the line moved to
`top: 50%`; click card still appeared; 0 console errors. No device check.

### 2026-11-24 — Daily focus totals only, chart labels and cards

Owner: remove the session list and stop recording individual session lengths.
`addFocusLog` now upserts one row keyed by user and date; `focusHoursByDate`
prefers that daily row over older per-session rows, so legacy data is left in
place but can never be counted twice. The hourly chart and session list are
gone. Week/Month charts now carry right-side y-axis values derived from the
visible maximum, a theme-coloured target line at 80% of plot height, a legend
with target and achieved, and a detail card on tap or drag across bars. Day
shows today's total.

**Gates:** `npm run verify` EXIT 0 — 56 suites / 715 tests, lint 0 errors /
69 warnings. Browser: a seeded daily row of 60m plus legacy 25+35 rows read as
1h (no double count) with no session rows; ticks `1h, 0.8h, 0.5h, 0.3h, 0h`;
target line at `top: 20%` with the primary border; legend `target 1.5h ·
achieved 1h`; click produced a card for 11-25, drag for 11-28; 0 console
errors. No device check.

### 2026-11-24 — P8F-3 shipped: focus progress (focus half)

Owner approved a focus-only scope. The Focus page now has Day / Week / Month
views of measured focus time, an hourly bar chart for today, a session list and
an Edit goal button that reuses the existing goal editor. Every figure is
derived from the saved session logs: adding, deleting or clearing a session
moves the total and every view at once. Empty history reads "no focus time
recorded yet". No new table, timer or invented percentage. The reels histogram,
reel totals, time spent and top apps stay out until counting exists.

UI sources: existing Odyssey pieces only, the Stats daily bar chart and the
Focus goal editor; styled from the app's own tokens, no Astryx before `DS-2`.

**Gates:** `npm run verify` EXIT 0 — 56 suites / 714 tests, lint 0 errors /
69 warnings, build with `/focus`. Browser at 390 in dark: empty state before
seeding; after seeding 25+35+30 minutes, total 1.5h, three session rows, Day
hour 09 showed 60m with 24 bars; Month showed 14 paged bars; deleting one log
dropped the total to 0.4h live; Edit goal opened the goal dialog; 0 console
errors. No device check. The `/verify` batch was cleared by the owner during
this session; P8F-3 is now 1/5 in the fresh queue.

### 2026-11-24 — S26: Today centred in both day sliders on open

Owner: opening the app should show Today in the middle of the Planner and
Habits day strips. Both already re-centred Today on tab re-activation, but their
pre-paint/first-mount alignment followed `selectedDate`, so an open with a
remembered date (or a `?date=` link) could land on that date instead. The
mount-only alignment and fallback in both strips now target Today; tapping a
day still centres the tapped day.

**Gates:** `npm run verify` EXIT 0 — 56 suites / 712 tests, lint 0 errors /
69 warnings. Browser at 390: opening `/planner?date=` nine days in the past
still had Today at delta 0px; switching to Habits also delta 0; tapping a past
pill centred that pill (delta 1px); 0 console errors. Web-only change, no APK
rebuild. `/verify` queue is full at 30/5.

### 2026-11-24 — Bars stretch again: stretch-proof fallback

Owner: after the native-bar change the top and bottom bars were stretching on
the phone. The native handoff had not completed there, so the web bars stayed
inside the WebView and the page stretch moved them. Inside the APK the web
shell now disables the page's edge stretch while native bars are unconfirmed;
once native confirms, the flag is removed and the bounce returns. Desktop
browsers are untouched. Web-only fix, no APK rebuild.

**Gates:** `npm run verify` EXIT 0 — 56 suites / 712 tests, lint 0 errors /
69 warnings. Browser with an Android WebView UA: no bridge or no ready event →
`data-no-overscroll=1`, computed `overscroll-behavior-y: none`, web bars still
visible; bridge + ready → flag gone, bounce restored, web bars hidden; desktop
→ unchanged. 0 console errors. Device check still owed.

### 2026-11-24 — Missing mobile bars after cold start

Owner: on the phone both bars were gone. Cause: on a cold start the app is
briefly on `/`, so native was told to hide its bars, then sent `chrome-ready`
anyway — the web shell removed its own bars on that confirmation, leaving
neither. Fix: native only sends `chrome-ready` when its bars are actually
visible, and the web shell keeps its bars until that confirmation arrives. A
bridge call that never lands now leaves the web bars in place instead of no
chrome at all. Version 1.5.2 / code 18, APK rebuilt.

**Gates:** Gradle offline build successful; `npm run verify` EXIT 0 — 56 suites
/ 712 tests, lint 0 errors / 69 warnings. Browser: cold start at `/` pushed
`visible:false`, redirect to `/planner` pushed `visible:true`, then the web bars
hid; with no ready event the web bars stay; 0 console errors. Device check still
owed.

### 2026-11-24 — PERF-21: native chrome so only the page bounces

Owner rejected PERF-20's tradeoff (it removed the page's edge bounce). The
WebView stretch is back; the header and bottom tabs are now native views drawn
above it, so they cannot stretch. The web shell hides its own bars through
`useSyncExternalStore` — a plain `useState` initializer froze the SSR markup in
place because the server has no bridge (rule 15); the store form reconciles
after hydration. Colours, active tab, visibility and the day badge flow from
CSS tokens through `updateNativeChrome`; native taps return as
`odyssey:navigate` and `odyssey:open-profile` events. PERF-20 remains shipped
but is superseded for this behaviour.

**Gates:** Gradle 8.4 offline JBR-17 `assembleDebug` BUILD SUCCESSFUL;
`npm run verify` EXIT 0 — 56 suites / 712 tests, lint 0 errors / 69 warnings;
version 1.5.0 / code 16, APK rebuilt and copied. Browser with a mocked bridge:
web bars gone, token/route state pushed, tab tap reached `/focus`, profile tap
reached `/profile`; with no bridge the web bars still render; 0 console errors.
No device check of the native bars' exact look. `/verify` queue is full at 29/5.

### 2026-11-24 — PERF-20: fixed bars stay still at scroll edges

Owner reported that scrolling past the top/bottom made the fixed header and
bottom tab bar stretch. The WebView rubber-bands its WHOLE surface, so CSS
`position: fixed` cannot opt out. The native shell now sets the WebView's
over-scroll mode to never; both bars stay put, and the page's edge bounce goes
away too (owner approved that tradeoff). No CSS or new UI control changed.

**Gates:** Gradle 8.4 offline JBR-17 `assembleDebug` BUILD SUCCESSFUL;
`npm run verify` EXIT 0 — 56 suites / 712 tests, lint 0 errors / 69 warnings;
version 1.4.1 / code 15, APK rebuilt and copied. Browser at 390: header
(0–57px) and bottom bar (779–844px) stayed `fixed` with unchanged rects; 0
console errors. No device check of the native stretch itself. `/verify` queue
is full at 28/5.

### 2026-11-24 — P8F-9 shipped: focus timer runs in the background

The phone keeps a Timer or Pomodoro session alive in a quiet foreground
notification. The only stored truth is an absolute end time: no alarm, no wake
lock and no accruing tick. The notification uses the system countdown
chronometer, one delayed handler posts "complete" at the end, and Stop clears
state, notification and service. A killed process is restored from the same end
time; an unreadable payload reads as "no session running". Notification tap
brings Focus forward: on a cold start the root page's own redirect won the race,
so the phone dispatches its event after 600ms and the web defers its
`?openFocus=1` replace by 1200ms. Stopwatch is deliberately web-only: it has no
end time to store.

**Gates:** `npm run verify` EXIT 0 — 56 suites / 712 tests, lint 0 errors /
69 warnings, build with `/focus`; Gradle 8.4 offline JBR-17 `assembleDebug`
BUILD SUCCESSFUL; version 1.4.0 / code 14, APK copied to
`public/downloads/odyssey-latest.apk`. Browser with a mocked bridge: start wrote
a 25m end time, reload restored 24:54, pause cleared it, resume kept 1,492,947ms
remaining, an expired session banked exactly one 25m log and cleared the native
state; notification tap and cold `?openFocus=1` both land on Focus; a no-bridge
context still starts a web-only session; 0 console errors. No device test;
`/verify` queue is full at 27/5.

### 2026-11-23 — stitch.md read; workflow doc reconciled with it

Read `Market Research/stitch.md` BEFORE using Stitch: raw numeric `projectId` vs
full `projects/...` names, `download_file` not HTTP on `download_url` (401), and
never retry a generation on timeout. Recorded in
`docs/FIGMA_AND_STITCH_WORKFLOW.md` and §6. Lesson: search `Market Research/`
for an existing guide first.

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

One bug caused both the laggy completion window and the climbing "today total":
`useFocusCountdown` listed the parent's fresh `onComplete` arrow in its effect deps,
so every tick reset the `completeRef` guard and called `finish()` again — duplicate
`focusLogs` rows and an endlessly re-animated total. Held the callback in a ref,
dropped the dep, cleared `startAt`/`bankedMs` before the first await, added a
`finishing` guard. Goal dialog prompts once and mounts only while open; the type
switch uses the defined sheet classes. `verify` EXIT 0 — 55 suites / 706 tests; one-write completion checked in browser.

### 2026-11-24 — Focus goal, controls and per-second tick

"target" → "focus goal"; the dialog saves only on Select after a value is chosen,
and reopens with the saved goal and Select disabled. Pause reveals Resume/Stop;
`useFocusCountdown` owns one tick and drives the ring dash from `countdown.remaining`
so number and ring move together. `verify` EXIT 0 — 55 suites / 706 tests; browser:
24:34 → 24:31 with dash offset 531.28 → 529.83, 0 console errors.

### 2026-11-24 — Focus dial and mode fixes from owner feedback

`drum-wheel.tsx` consumes trackpad wheel events with a non-passive listener (one
value per gesture), animates clicks to a row, removes out-of-range positions, dims
neighbours. Timer hours 0–24; Pomodoro shows 25/5 wheels side by side; Stopwatch
counts up with no auto-complete; `view-transition` applies only while active.
`verify` EXIT 0 — 55 suites / 706 tests; dial, tabs and timer checked in browser.

### 2026-11-24 — Focus time wheel slides instead of snapping

The dial now translates continuously under pointer drag (`touch-none`, pointer
capture) and snaps to the nearest row; tap still selects and options stay real
buttons for keyboard/screen readers. First attempt used `- i * ROW_HEIGHT` and
painted 25m 118px too high — fixed to `(index - i) * ROW_HEIGHT` plus a corrected
clamp. `verify` EXIT 0 — 55 suites / 706 tests; scripted drag moved 62px → 42px
then settled two rows on 15m.

### 2026-11-24 — P8F-2 rebuilt from the owner's Stitch project (SHIPPED)

All six Focus screens rebuilt from the owner's Stitch project
(`projects/1793423417107887432`) using MCP `download_file` HTML — HTTP on
`download_url` returns 401, and Edge/CDP was not signed in (404). Screens ported to
Odyssey tokens plus pure `focus-timer.ts` (6 tests); the visual pass caught duplicate
HOURS/MINUTES labels and a first option above the lens. `verify` EXIT 0 — 55 suites /
706 tests; dark/light at 390px, 0 console errors. Native background later shipped as `P8F-9`.

**Older sessions — one-line ledger (full text: git history; durable facts: §0–§8 / Hindsight):**

- 2026-11-23 — Design MCP workflow documented as a permanent rule
- 2026-11-23 — P8F-2 UI deleted; waiting on owner reference images (PARTIAL)
- 2026-11-23 — P8F-2 UI rebuilt after owner rejection (still SHIPPED)
- 2026-11-23 — P8F-2: the Focus timer page is live (SHIPPED, web half)
- 2026-11-23 — P8F-1: the Focus tab is live (SHIPPED)
- 2026-11-23 — Phase 8 respecified from the BrainPal package (PLAN ONLY, second pass)
- 2026-11-23 — Phase 8 created from the ai.regainapp reverse-engineering package (PLAN ONLY)
- 2026-11-20 — HD2: planner left-rail structured timeline layout (SHIPPED)
- 2026-11-18 — Wallpaper removed; battery/cadence improvements shipped
- 2026-11-17 - BUG-19 closed out: one reminder per task, shipped without a device observation
- 2026-11-17 - The Journey page's quick-capture inbox is removed by owner decision (B14 DECLINED)
- 2026-11-17 - "useInsertionEffect must not schedule updates" fixed: the query store no longer notifies mid-commit (BUG-24 follow-up)
- 2026-11-17 - BUG-19 status refresh (fix already shipped; build re-verified locally) + M18 moved to Phase 4
- 2026-11-17 - Planner and Quick Schedule share one day again: the URL carries the date, both screens re-read on activation (BUG-24)
- 2026-11-13 - Hidden screens stop doing work on every tab switch: rendering is a one-time thing per session (P0-T12)
- 2026-11-13 - First screen opens fast; the screen you open gets the device first (P0-T11)
- 2026-11-13 - Progressive startup, screens stay alive, habit cards finally animate (P0-T10)
- 2026-11-13 - Weekly review card (E4): 3-line card + per-habit half-page sheet
- 2026-11-12 - D2 focus-session timers: Stop pauses, Resume continues (Pomodoro + Simple)
- 2026-11-12 - Planner reflection box: hidden before noon and on future days
- 2026-11-12 - D5 follow-up: the duplicate planner-block-time import broke the planner route
- 2026-11-12 - D5 Focus Guard nudge (SHIPPED) + breathing/sound moved to Phase 7
- 2026-11-12 - PERF-8 round 2: the graphs page's heatmap data loop; E2 challenge strips on the graphs page
- 2026-11-12 - HD31 follow-up: the dark background band stayed behind the cards; quick-schedule icon + Enter keyboard (owner reports)
- 2026-11-12 - Journey hydration error fixed, same cure for two sibling screens (BUG-23)
- 2026-11-12 - The app background is now a code-drawn glowing beam (HD31)
- 2026-11-11 - Two dev-overlay errors solved: the stats hydration mismatch and the React 19 script warning (BUG-21, BUG-22)
- 2026-11-11 - Quick Schedule merge, Planner category icon, and the blinking Quick Schedule icon (C2 correction)
- 2026-11-11 - Port 3000 is the owner's server — never stopped by an agent
- 2026-11-12 - Archived habits get their graphs on /stats/habits, under an Archived heading
- 2026-11-12 - Stats: Habits card moved directly under the calendar
- 2026-11-11 - D1 focus session from a planner block's category icon (SHIPPED)
- 2026-11-11 - Planner date strip: a new date no longer opens the day being left (M22 correction)
- 2026-11-11 - Astryx adoption wired into the workflow + enforced by ESLint
- 2026-11-11 - E2 milestone history + ladder re-base (60 retired, 50→325 added)
- 2026-11-11 - E2 per-habit graphs page + merged Stats Habits card
- 2026-11-12 - HD31 background refined: static, brighter flanks, faded near bars, edge removed
- 2026-11-12 - P0-T8 app voice de-AI'd (SHIPPED)
- 2026-11-13 - HD31 chrome made opaque + frosted top-bar edge
- 2026-11-13 - P0-T9 item entrances + motion-blur page fade-in (SHIPPED)
- 2026-11-17 - BUG-25: Quick Schedule snapped back to the Planner ~70 ms after opening (phone, every time) — fixed
- 2026-11-18 - BUG-26: the hourly reminder's "Update Task" button now opens the hour editor
- 2026-11-18 - D8: the focus session announces its own start (radar/ripple, decoration only)
- 2026-11-18 - C10: computer keyboard shortcuts (pulled forward from Phase 6)
- 2026-11-19 - Plan decisions: E13/HD8/HD10 declined, HD28 moved to the widget phase
- 2026-11-19 - HD6 shipped: one optional reminder time per habit
- 2026-11-19 - HD9 shipped: the nudge only goes to fixed-time habits
- 2026-11-19 - Release: rebuilt debug APK published
- 2026-11-20 - E7 shipped: measured focus hours on Stats
- 2026-11-20 - BUG-27: four Stats KPI cards removed
- 2026-11-24 - Owner changed XL16 from DECLINED to NOT BUILT via plan.js (no code; still waits on BP-1 and XL12). P8F-3 blockers checked: focus-minutes half reuses E7 and the goal editor, reels half waits on P8F-4 -> BP-1 -> P8F-5 ADR.
- 2026-11-26 - APK rebuilt to 1.5.7 / code 23: version.json bumped (22→23), changelog adds reclaim fixes (installed-app list with real screen time, accessibility/usage-access read correctly, live reel count + daily limit resets next day, stacked category bars, 4-week jump nav, sort by today's usage, working week-nav arrows). APK loads web from odyssey-dun-rho.vercel.app (no bundled assets) so web fixes already live on Vercel; APK rebuild only needed for version bump/changelog. Built via Gradle 8.4 offline assembleDebug (BUILD SUCCESSFUL 35s), copied to public/downloads/odyssey-latest.apk (8.64 MB).
- 2026-12-01 - APK rebuilt to 1.5.8 / code 24: version.json bumped (23→24, 1.5.7→1.5.8), changelog covers P8F-8 live count bubble opt-in (default-off overlay showing today's count over other apps while scrolling; requires counting + overlay permission; disappears immediately when counting is off; counting still works in-app without overlay permission). Built via Gradle 8.4 assembleDebug (BUILD SUCCESSFUL), copied to public/downloads/odyssey-latest.apk and C:\\Users\\harma\\Downloads\\odyssey-latest.apk.
- 2026-11-26 - Reclaim app list now hides apps with zero screen time today: added a filter in UsageList's visible computation that drops apps whose usageForApp todayMs <= 0 when a report is available, so only apps actually used today appear.
- 2026-11-26 - Reclaim chart arrows fixed: removed the two week-switch buttons overlaid on the chart; converted the decorative left/right arrows next to the date and total into clickable week-navigation buttons (disabled at boundaries). Only one set of navigation arrows remains now.
- 2026-11-26 - Reclaim chart day labels fixed to Monday-first order (was Sunday-first via getDay()). Future days render empty (no weekday initial shown). dayLabels now returns "" for unparseable or future dates instead of "?" or a weekday.
- 2026-11-26 - Reclaim chart axis labels now always show hours-only (no minutes): replaced formatUsageDuration with new hoursLabel() that does Math.round(ms / 3_600_000) + "h". Exactly 3 labels: max, max/2, 0 — all suffixed with "h". When max is 0 all three show "0h".
- 2026-11-26 - Reclaim chart week arrows removed, day labels made clickable: deleted ChevronLeft/Right buttons that changed weeks from both detail and list variants of UsageSummary; added DayLabelButton component that renders each weekday (M/T/W/T/F/S/S) as a clickable button to select/highlight that day; added isSelected state and hover state to UsageChart; StackedBar now accepts optional isSelected prop that adds ring-1 ring-primary highlight.
- 2026-11-26 - Reclaim chart bars widened from w-3 (12px) to w-4 (16px) in all three locations: empty bar fallback, segment divs, and outer bar container.
- 2026-11-26 - Reclaim chart bars now clickable to select days: StackedBar changed from <div> to <button type="button"> with onClick handler; accepts new hasData, index, and onClick props; days with no data are non-interactive (opacity-30, cursor-default); clicking a bar toggles that day's selection just like clicking the day label below.
- 2026-11-26 - Reclaim chart unselected bars render muted desaturated greys per category (distracting=#D1B4A8 dark=#7F3040, friction=#E5D0A0 dark=#856018, useful=#A0CDB5 dark=#1B5E3B) so users can distinguish distraction vs productive even on unselected days; selected/hovered bars switch to vibrant category colours. CSS variables --category-*-muted added in globals.css light/dark, registered in tailwind.config.ts.
- 2026-11-26 - Removed "App opens today: X" line from UsageSummary (detail + list variants); app list cards now show opens count (e.g. "47 opens") in 10px text between screen time and chevron.
- 2026-11-26 - Category legend replaced with vertical CategoryChip cards: color circle on top, bold time below, category label underneath — stacked vertically, centered, gap-6 between chips.
- 2026-11-26 - Squashed all card/block border-radius from `rounded-3xl` (24px semicircle) to `rounded-2xl` (16px slight round) across focus-hours-card, focus-hours-sheet, limit-modal, stats-content.
- 2026-11-26 - Reclaim list chart now filters by category: clicking Distracting/Productive/Others chips changes breakdown to only visible apps' time, so chart bars show only the filtered category's usage.
- 2026-11-26 - Reclaim chart visual improvements: removed today's dot indicator and selection outline; all bars now display vibrant category colors at all times; added subtle vertical scale animation (5% raise) on click/hover for interactive feedback
- 2026-11-26 - Fixed y-axis max label to show the lowest "nice" round number greater than the actual max screen time (e.g., if max is 7.2h, shows 8h; if max is 21h, shows 24h)
- 2026-11-26 - Updated category distribution chips below Reclaim chart: now displays data for selected day only (not weekly total), reorganized layout to show time + circle on top row, category name on bottom row (2-row vertical stack)
- 2026-11-26 - Added day selection to Reclaim chart: clicking any bar (or day label) now updates the screen time total and filters the app list to show only apps for that selected day. Unselected bars render in muted category colors (grey shades) while selected day bars show vibrant colors for clear visual distinction.
- 2026-11-26 - Reclaim manage app page now shows per-app usage graph: when viewing a specific app, the chart displays only that app's usage data instead of all apps combined, with category chips reflecting only this app's time breakdown
- 2026-11-26 - Squashed all remaining rounded-3xl (24px semicircle) to rounded-2xl (16px slight round) across profile page sections, app-update-modal, local-data-trust-badge, permission-education, feedback-modal, daily-target-modal, archived-habits-card, journey-content, evening-reminder-modal, reclaim-settings-card
- 2026-11-26 - Reclaim chart navigation arrows repositioned to left/right borders (centered vertically with chart) inspired by reference design; non-selected bars now render in muted gray colors while selected/hovered bars show vibrant category colors for clear visual distinction
- 2026-11-26 - Final rounded-3xl to rounded-2xl squashed updates across focus, habits, planner, schedule, and stats components for consistent 16px border-radius throughout the app

---

## §10 Git + task state (the ONE live entry — overwrite it, never append)

> This section holds exactly ONE current-state entry: HEAD, working tree, next feature.
> Overwrite it every session; do NOT append history here. Commit history lives in
> `git log` (every commit already carries its plan + context write-back), and durable
> learnings live in §9 and Hindsight. Anything worth keeping belongs in §9, not here.

- **2026-12-09 (APK v1.5.33 / code 49 release):** Focus-only blocking + friction shipped (D10 PARTIAL); no Accessibility service in the manifest; BP-1 ON HOLD/disconnected.
- **Picker removed (2026-12-09):** start-focus allow-list picker deleted; category-only sync.
- **Emulator = local code (standing, owner 2026-12-09):** run `scripts/emulator-local.ps1` whenever the emulator starts; script keeps server/reverse/pin up.
- **Reclaim All Apps (2026-12-09, pre-push):** an "All apps" block at the end of the used-apps list opens every installed app (searchable) into its manage page.
- **Label rename:** Need Friction by name.
- **Break-end cards (2026-12-09):** first-scan 6h + stats fallback finds current app at focus start.
- **Outside-focus tiering (2026-12-10):** watcher always-on when Reclaim on; outside focus Distracting gets 10s delay, Need Friction untouched. Built. Observer system-only; watcher polls 3s outside, pauses screen-off.
- **Regain parity (2026-12-10):** stopWithTask=false + onTaskRemoved restart on watcher/timer (MyMonitorService pattern).
- **Reel bubble removed (2026-12-10):** live-count bubble code, bridge opt-ins and parked Focus section deleted; counter stays parked, no bubble can appear.
- **Screen-time alerts (2026-12-10):** app-switch notification shows app today + total today from UsageStats (no Accessibility); piggybacks Reclaim toggle. Built. Silent + persistent in shade, clears on leave. Watcher title updated.
- **Survival parity (2026-12-10):** battery-exemption + exact-alarm restart prompts (Focus strip + Profile); onTaskRemoved schedules alarm restart. Built; owner Oppo test.
- **Friction hardening (2026-12-09):** transient windows don't reset delays.
- **Friction reopen fix (2026-12-09):** HOME visibility fix.
- **Survival (2026-12-09):** native timer owns cycling (sticky + catch-up + boot).
- **HEAD:** this commit locally; owner pushes. `npm run verify` green; `assembleDebug` successful; aapt confirms 49/1.5.33 + no accessibility declaration.
- **Servers:** no dev server running; port 3000 untouched. No emulator running (not requested).
- **Next feature:** none started — owner phone test first (block card, delay/skip, stopwatch session, Pomodoro break unblocked, Paytm/BHIM first launch clean). Website blocking parked (D6); `node scripts/plan.js next` resumable after that.
