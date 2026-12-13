<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

# ⚠️ MANDATORY: Read `Market Research/context.md` FIRST, then `main_plan.md` sections 0–2.5

**`Market Research/context.md` is the entry point for every session** — and it never grows
past **30,000 tokens** (`npm run context:size`; rule 29).
It carries the product brief, stack, routes, data model, environment quirks,
durable learnings and the live task state, so you never have to ask for context
you could have read.

**Then read only `main_plan.md` §0–§2.5** — the rules, the workflow, and the
generated feature index. **Stop there.** Full feature specs live in
`plans/phase-*.md`; read only the phase file of the feature you are working on.
Find your feature with `node scripts/plan.js next` or
`node scripts/plan.js show <ID>` — never by paging through files.

**Do not ask the owner to repeat context that is already written down** — if
something is missing, add it.

**At the end of every session, write back to `context.md` in the same commit as
your code:** a §9 session-log entry for anything shipped (then
`node scripts/plan.js queue add <ID> "<brief>"`), a fix in place for any fact
you found wrong, and a §10 overwrite (working tree / HEAD / next feature — §10 holds
ONE live entry, never history).
Protocol in `context.md` §0.2. `context.md` never holds feature status.

**Session log compresses by age** (rule 29): the newest 3 entries stay verbatim, the next
5 are cut to 2–3 lines, and anything older is evicted to Hindsight memory. Store the
learning in Hindsight (see the memory section below) and recall it instead of maintaining
archive log files. `npm run context:size` reports the standing budget.

`main_plan.md` is the single source of truth for what gets built, in what order,
and its status. Read it before starting any task. It contains:

- **The 7-phase plan and order of work** — never start feature work out of order
- **Every feature with its status** — one line per feature in the generated §2.5
  index; full specs in `plans/phase-*.md`
- **A contradictions log (§10)** — do not implement anything listed as OPEN
- **A binding 10-step agent workflow (§1)** and **Definition of Done**

Then read `DEVELOPMENT_PLAN.md` for the **how**: engineering conventions (§5), workflow and
process rules (§6), the risk register (§7), and resolved conflicts (§2).

### Non-negotiables

1. **Never start a feature without its ID and phase from `main_plan.md`.** If the feature is
   not listed there, add it first, then implement it.
2. **`src/lib/db.ts` is the canonical schema** — *not* `Market Research/MASTER_TODO_REVISED.md` §20.1,
   which is an unapproved proposal. Schema changes are additive by default and need an ADR.
3. **`MASTER_TODO_REVISED.md` `AI-n` IDs are canonical** — *not* `AI_TODO.md`, which uses the same
   IDs for different features (e.g. `AI-13` means different things in each).
4. **The app is Next.js 16.3.5**, not 14. Read `node_modules/next/dist/docs/` before using any
   Next.js API. Do not rely on training-data knowledge.
5. **Never raw hex in components** — use the CSS-var Tailwind tokens from `globals.css`.
6. **Every UI change must work in light AND dark mode.**
6a. **Any feature that creates or changes UI names its primitive source before code** — existing
   Odyssey component → Astryx component (`ADR 0008`) → hand-written, in that order. Rules 27–28
   below carry the detail; `FEATURE_WORKFLOW.md` Stage 1 requires it in the briefing, and Stage 2
   has the matching verification check.
7. **Status lives only in `main_plan.md`'s phase files** (`plans/phase-*.md`).
   Update feature lines **only** via `node scripts/plan.js done|status` — it
   edits the line and regenerates the §2.5 index so they cannot drift. Do not
   maintain status in any other document.
8. **Code beats documents.** If `main_plan.md` or `context.md` disagrees with the code, the code
   is right — fix the document in the same commit.
8a. **Never re-request context that `context.md` already records.** Missing context is a defect
   in that file: add it (§0.2), don't ask for it again.
9. **Phase gates are hard.** Proposing to skip a gate is a decision for the plan owner, not an
   implementation detail.
10. **Ask the battery question before coding** anything that runs while the app is closed:
    what wakes the device, what is the default when state is unreadable, and what exactly
    happens when the user turns it off. A feature that cannot be stopped is unfinished.
11. **Update the plan, then `context.md`, then commit — in that order, always.**
    The status record is not optional paperwork; a commit that ships code without it is
    the same defect as uncommitted work, just harder to spot. The pre-commit hook
    enforces this (see "The commit sequence" below).
12. **Never leave a background server running — and NEVER stop the one on port 3000.**
    Start yours on 3100, assert `Ready`, use it, kill it by the port's owning PID —
    `scripts/dev-server.ps1 up|down` does all of it for you. Never issue raw `Start-Process`.
    **Port 3000 is the owner's own server, in every environment, for every agent.** Do not
    start on it, do not stop it, do not "free" it. An agent that kills 3000 takes the owner's
    app away mid-use, and the next agent then tests against a dead port. The script enforces
    this in code — `down` only touches 3100 and 3001, and `up -Port 3000` is refused — so the
    rule survives even if this sentence is edited away.
13. **Max component file size: 200–250 lines.** Never write monolithic components. If a file
    approaches 250 lines, subcomponents (rows, cards, modals, toolbars) MUST be extracted
    into `src/components/<feature>/`.
14. **No inline sub-render functions (`renderItem`).** FORBIDDEN to define helper functions
    returning JSX inside parent components. Extract standalone components with typed props.
15. **Next.js SSR & Hydration Safety.** Never call `localStorage`, `window`, or device time
    inside initial `useState` calls without SSR guards. Client-only screens reading local cache
    on frame-0 MUST use `next/dynamic` with `{ ssr: false }`.
16. **No timer sprawl.** Never spawn uncoordinated `setInterval` loops in React components.
    Use shared hooks, minute-boundary triggers, or `visibilitychange` events.
17. **Before editing a shared function, `grep` every caller — then fix the root cause once, in
    the shared code.** Not at each call site. The call-site version ships a second bug later.
    This is how `P0-T3` found 8 real violations the moment it narrowed `Habit.category`.
18. **List every place your change must reach before you write it:** callers, tests, fixtures,
    config, exports, migrations. Then check each one. **A change is not done because the file
    you edited compiles.**
19. **Ask what your change could do to the user's data — destroy it, silently alter it, or
    expose it.** Silent data alteration is the failure this repo has hit most: `BUG-5` reported
    a streak of 0 as 1 in **9 places**, `BUG-12` rewrote a block's category on every title edit,
    and the UTF/local-date split let a dismissed reminder return. If a save path writes a field
    the user did not touch, that is a bug even when every test passes.
20. **Mark a deliberate shortcut in code: `shortcut: <the limit>, <when to upgrade>`.** Deferred
    debt with no limit and no trigger becomes permanent. `DEBT` (`D2`, `D5`) predates this
    convention and should be restated this way.
21. **Code you move, merge, or consolidate keeps its error handling and validation.** Do not
    drop a guard because the happy path still works — that is how a "cleanup" commit ships a
    regression. A 600-line consolidation happened in the 1.3.6 release; this rule is what keeps
    the next one honest.

17–21 were adopted 2026-10-17 from the `ponytail` ruleset (`DietrichGebert/ponytail`, MIT),
**selectively** — five rules taken, four rejected. **Three of those rejections were sound.
One was wrong, the owner caught it, and it is reversed below.** I had kept the ruleset's
engineering discipline and thrown away its *reporting* rule on the grounds that a two-line
ending "conflicts with the honest-reporting norm". It does not. **It enforces it** — a long
middle is fine, and the short ending is a forcing function that guarantees the gaps get
named. My last report ended with a pitch for the next feature instead of what I skipped.

### 22–26 — adopted 2026-10-17, after wrongly rejecting them

22. **End your reply with one or two lines: what you skipped or did not check, and any risk
    the owner must know.** Not a summary — a disclosure. The worst version of this rule is a
    report that lists only what went well.
23. **The smallest change that fully works.** Skip options and flexibility nobody asked for,
    and **name each one in a line when you skip it.** A vague request gets the smallest
    version that does the core job. **Be lazy about the solution, never about the change
    itself** — finish every part the task needs, including the callers, tests and fixtures
    your change breaks.
24. **No speculative abstraction** — no wrapper, type shim, option, config or "for later"
    scaffolding nobody asked for. Deletion beats addition.
    *Reconciled with rules 13/14, which point the other way:* 13 extracts at **250 lines**
    and 14 bans inline sub-render functions. Neither is premature abstraction — one is a size
    limit, the other a correctness rule. **24 bans abstracting for hypothetical future needs;
    13/14 require it once the code is already large.** Both hold: do not extract early, do
    extract when large.
25. **Comment the why the code cannot show, in one line.** This repo's longer explanatory
    comments stand, but the test applies to both: a comment that restates the code is noise.
    The exception is a reason a future reader cannot derive — *"these three timers are
    deliberately **not** on the shared clock"* is that; *"this loops over the array"* is not.
26. **Never cut, for being lazy:** validation at trust boundaries, error handling that
    prevents data loss, security, accessibility, the calibration real hardware needs, and
    anything the owner asked for. Laziness applies to the size of a solution, never to these.

### 27–28 — the UI source rule (ADR 0008, adopted 2026-11-11)

Any feature that **creates or changes a UI surface** answers one question before code, in
this order, and the answer goes in the briefing:

1. **An existing Odyssey component** (`src/components/ui/` or one already in use) — the
   default, and the cheapest answer.
2. **An Astryx component** (`@astryxdesign/core`, ADR 0008) — when Odyssey has no hardened
   equivalent. Preferred over hand-rolling an accessibility-heavy primitive: menus,
   combobox, select, dialogs, sheets, tables.
3. **Hand-written** — only when neither fits.

27. **One control, one implementation.** Never ship a second `Button`, `Switch`, `Dialog` or
    toggle beside one that already exists. A Base UI primitive migrates to Astryx only on a
    **concrete defect** — never as cleanup, never as preference. Three implementations of one
    control is the specific drift `DS-3` exists to prevent.
28. **Astryx imports are subpaths, only.** `from "@astryxdesign/core"` is blocked by
    `eslint.config.mjs`, deliberately: `DS-1` measured the barrel at **+626 KB gzip** against
    **+51 KB JS / +38 KB CSS** for the same components via `@astryxdesign/core/<Component>`.
    No `@astryxdesign/theme-*` package ever. `globals.css` stays the only token source, so an
    adopted component is styled *through* Odyssey's vars — never with Astryx's default
    palette, which renders Meta blue `rgb(0,100,224)` where Odyssey draws violet `#6C00FF`
    (measured in `DS-1`). Run `npx @astryxdesign/cli component <Name>` for the live prop table
    before writing the call; `DS-1` found it caught every wrong call in its first draft.

**`DS-2` gates adoption.** Until the token alignment layer ships, an Astryx surface cannot
follow Odyssey's dark mode at all — `DS-1` proved a bare `data-theme`, `color-scheme` or the
`.dark` class produces **no computed-style change** — so no UI feature adopts Astryx before
`DS-2`, and a briefing proposing it must say so rather than ship off-brand colour.

**Dropped permanently: `lite`/`full`/`ultra` modes.** They select how much to report, which
collides with the binding workflow in §1. The reporting *rule* survives as 22; the mode
selector does not.

**The tool is still not installed** — its installer previously overwrote this file — and it
lives read-only outside the workspace at `%USERPROFILE%\Downloads\ponytail`. Rule 3 already
encodes its reuse ladder. Source: `.agents\rules\ponytail.md`.

### 29 — the `context.md` budget (adopted 2026-11-24)

29. **`context.md` never exceeds 30,000 tokens.** `npm run context:size` measures it
    (conservative estimate: chars ÷ 3.5 — the usual ÷ 4 undercounts markdown by ~12%
    here) and exits 1 over budget. It stays under by
    **compressing as it grows, by age** — not in one emergency pass once it is at 60K:
    - **Protected, never shortened for size:** §0–§8 and §10 — reference facts and binding
      rules. Corrected when wrong, nothing else. A shorter version of a fact is a worse one.
    - **A §9 entry that holds a permanent rule, an ADR decision, or a data-loss/security bug
      and its real fix** is promoted into its home section **first** (§3 / §4 / §7 in
      `context.md`, or a rule in this file), and only then may the entry shrink. The rule
      outlives the story that produced it.
    - **Newest 3 entries: verbatim.** The next session needs the detail — exact gate counts,
      the file that broke, the trap that cost the hour.
    - **Next 5: 2–3 lines** — what shipped (ID), the one non-obvious fact, the gate result.
    - **Older than that: one ledger line here, full text deleted here.** Each evicted entry
      leaves `date — ID — what happened` in the §9 ledger; the full text is retained in
      Hindsight (or, until that works, in `git log` — the pre-compression file is in HEAD).
      No archive file, and no entry silently disappears.
    The compression runs **inside the §0.2 write-back, in the same commit as the code**. A
    commit that leaves the file over budget is not done, and "I'll trim the log next time"
    is exactly how it reached 58 entries and 45K tokens.

30. **Emulator only when the user asks.** Never start the Android emulator unless the user explicitly asks for it in their current message; stop it when the task ends. (Owner rule, 2026-12-07.) **The emulator always runs local code, never the deployed website:** after starting it, run `scripts/emulator-local.ps1` (local server on 3100 + `adb reverse` + pinned app address) so tests exercise the working tree; publishing stays a separate push/deploy step. (Owner rule, 2026-12-09.)

### The commit sequence — order matters

No exceptions, no "I'll do the docs at the end". A commit is the boundary of a feature,
and both documents describe that feature.

```
1. implement  →  2. verify (`npm run verify` + visual)  →  3. node scripts/plan.js done <ID>
                                                              (flips status + regenerates the index)
                                                           →  4. node scripts/plan.js queue add <ID> "<brief>"
                                                              + update context.md (§9, §10, Hindsight)
                                                              →  5. commit, all of it together
```

The pre-commit hook (`.githooks/pre-commit`, wired by `npm run postinstall`) runs
`node scripts/plan.js check` and **blocks** a commit that touches app code but
updates neither the plan nor `context.md`, or whose generated index is stale.
Step 4 ends with `npm run context:size` — a green budget is part of the write-back
(rule 29), not an optional audit. Bypass with `--no-verify` only for genuinely docs-exempt commits (comment-only
fixes) and say so in the message.

If step 3 or 4 is skipped the feature is **in progress**, not done — the same status an
uncommitted diff has. `context.md` is the only orientation record. A commit that updates
neither leaves the next session guessing what happened, which is precisely the failure
mode `context.md` §0.2 exists to prevent.

**Pushing is the owner's job (owner rule, 2026-12-10): agents commit locally and
NEVER run `git push`.** Publishing stays with the owner; a local commit left ahead
of origin is the correct end state for an agent session.

### Background servers — one script, no prose to remember

`Start-Process` returns as soon as the process spawns and leaves the server
running forever, holding its port — the tool call *looks* finished. That trap
happened three times in one session before it was written down.

**Port 3000 belongs to the owner. No agent starts it, stops it, or frees it.**
Your server goes on **3100**. `down` deliberately leaves 3000 alone and says so
in its output; `up -Port 3000` is refused. This is enforced in the script, not
only stated here, because it is the one rule whose violation is invisible to
whoever breaks it.

**Use the script; never issue raw `Start-Process`:**

```powershell
powershell -File scripts\dev-server.ps1 up      # next start on 3100 + asserts Ready (exit 1 if not)
powershell -File scripts\dev-server.ps1 down    # kills 3001/3100 by port PID; 3000 is left running
powershell -File scripts\dev-server.ps1 status  # what is listening right now
```

`up` asserts `Ready` because a server that failed to bind still answers
requests — with the **previous** build. `down` kills by the port's owning PID
because `next start` spawns a child: the process you started may already be
gone, and the one holding the port is not the one you know about.

Leave no listener of **yours** on 3001 or 3100 before finishing a task, and say so in the
report. A server left running is the one mistake that silently corrupts the *next* task
rather than the current one. **Port 3000 is reported by `status` and otherwise untouched** —
if it is listening, that is the owner's, and it stays listening.

### Before you finish

```bash
npm run verify        # typecheck → lint → tests → build (cheapest that can fail, first)
```

…then satisfy the Definition of Done in `main_plan.md` §1 **and** `DEVELOPMENT_PLAN.md` §6.5 —
including the commit sequence above.

---

# The plan CLI and the /verify queue

`scripts/plan.js` is the only way to read or change feature status. It replaces
what used to require reading the whole plan file (was ~88K tokens per session).

```
node scripts/plan.js list [phase]            every feature line + status
node scripts/plan.js next                    first actionable feature, phase order
node scripts/plan.js show <ID>               one feature: status + spec file + line
node scripts/plan.js done <ID> "<note>"      -> SHIPPED, tick, regenerate index
node scripts/plan.js status <ID> <ST> "<note>"   any transition (PARTIAL, DECLINED, ...)
node scripts/plan.js refs <ID>               the cross-reference sweep, greps all docs
node scripts/plan.js reindex                 regenerate main_plan.md §2.5
node scripts/plan.js check                   parse + freshness + conflict audit (hook runs this)
node scripts/plan.js queue add|list|clear    the /verify batch queue (max 5)
```

**Use it wisely:**

- **Commands first, file reads second.** `next`/`show` answer "what and where"
  in a few hundred tokens. Open a `plans/phase-*.md` file only for the feature
  you are about to build, and read only its section.
- **Never hand-edit a feature line or the generated §2.5 index.** Hand edits
  drift; `done`/`status`/`reindex` cannot. If `check` fails in the hook, run
  `reindex` and re-stage rather than "fixing" the index text.
- **`refs` is the cross-reference sweep** — run it for every id your commit
  touched before claiming the sweep is done (main_plan.md §1, Step 9).
- **Queue one per shipped feature, with a brief the owner can read**:
  `queue add <ID> "breathing pacer widget"` — not a file path or a jargon string.

### The /verify batch audit

`/verify` (an OpenCode command, `.opencode/commands/verify.md`) holds the last
5 shipped features in `plans/verify-queue.json`. After the 5th `queue add`, the
queue is full and the **owner** runs `/verify`:

- fewer than 5 queued → it reports the count and stops;
- 5 queued → it runs `npm run verify` once, then audits each feature (status
  honest, cross-references swept, session log recorded) and reports anything
  wrong in app terms, then clears the queue.

This is deliberate: per-feature re-verification was redundant token spend.
Features are verified individually by their own gates at ship time; `/verify`
is the periodic batch audit that catches drift.

---

> A stray `<!-- END:nextjs-agent-rules -->` used to sit right here, inside the
> hand-written body below the real block at the top of this file. The auto-generated
> block is lines 1–9; a second END marker outside it is wrong and the generator may
> rewrite the file around it. Removed.

---

# MANDATORY: Read `FEATURE_WORKFLOW.md` before starting any feature

`FEATURE_WORKFLOW.md` defines the three stages every feature moves through: **BEFORE** (brief and get
approval), **DURING** (one feature, nothing else), **AFTER** (plain-language report, commit, stop).

### Non-negotiables

1. **Never write code before the feature has been briefed and explicitly approved.**
2. **One feature at a time.** Never bundle two. A feature is not done until committed.
3. **Never mention the next feature** while the current one is open.
4. **Speak in app terms, not code terms.** No file paths, no function names, no jargon when
   briefing or reporting. Describe what the user will see.
5. **Be honest about visibility.** If a fix is internal and the user will notice almost nothing,
   say so plainly rather than overselling it.
6. **A phase is not a feature.** Work one feature from the current phase at a time, in phase order.
7. After completing a feature, **stop** and let the user decide what is next.
8. **Update `main_plan.md`, then `context.md`, then commit** — every feature, every time.
   Status that is not written down before the commit did not ship. See "The commit sequence".
9. **Leave no background server of your own running — and never stop the one on port 3000.**
   Start yours on 3100, assert `Ready`, use it, and kill it by the port's owning PID inside
   one chained command. **Port 3000 is the owner's server: never start, stop, or free it.**
   See "Background servers".
---

# Project memory (Hindsight)

This project keeps persistent cross-session memory via Hindsight. See `docs/HINDSIGHT.md` for setup.

- **Before non-trivial work**, recall prior context so you do not rediscover it.
- **After learning something durable** (an architecture decision, a non-obvious constraint, a bug
  and its real fix), store it.
- Pass **full context, not a summary** - Hindsight extracts the facts itself.
- On Windows the `uvx hindsight-embed memory ...` subcommand **does not work** (needs bash/WSL).
  Use the REST API examples in `docs/HINDSIGHT.md`.
- **Never** store secrets, API keys, or user PII in memory.

---

# UI & MCP playbook — Odyssey is Mode B

Read `C:\PROJECTS\UI_PLAYBOOK.md` before any UI task and apply it. The repo
rules above win where they are more specific (playbook §0).

**Mode B — Reference.** `src/app/globals.css` carries MD3 tokens
(`--surface-container`, `--on-surface`, `--outline`), so coss is a *file
generator*, not a dependency. Fetch a particle JSON, keep its structure, rebuild
it with Odyssey tokens. Never `shadcn init`, never `add @coss/ui`, never copy a
coss class or token name into source, and never copy a raw palette class
(`bg-emerald-500`) — add a local token instead.

- The existing `src/components/ui/{button,dialog,switch}.tsx` are coss-derived
  and already re-tokenized to MD3. They are the primitives; extend them. Adding a
  twin violates rule 27.
- The UI source ladder (rules 27–28) is unchanged: existing Odyssey component →
  Astryx subpath (gated by `DS-2`) → hand-written. A particle is a layout
  specification: carry spacing rhythm, hierarchy, control order and state
  coverage; discard its classes and token names.
- Step-by-step how-to for keeping one look across the app: read
  `C:\PROJECTS\COSS_UI_CONSISTENCY.md` before any UI change (token mapping,
  component anatomy, state coverage, migration path).
- **Stitch** is layout exploration only: ≤ 3 screens, nothing it produces enters
  the codebase, and a timeout means polling `get_screen` ≤ 10× then abandoning —
  never re-issuing the generation.
- **Removed MCP servers — never call:** `rea`, `figma`, `magicuidesign`,
  `prompts-chat`, `playwright`. `docs/AI-TOOLKIT.md`,
  `docs/FIGMA_AND_STITCH_WORKFLOW.md` and
  `docs/skills/prompts-chat-habit-coach.md` are superseded on that point; the
  Stitch guidance in the second file still applies.
- **Verification** is `npm run verify` plus a light/dark visual check. If no
  browser renderer is attached (none is in this environment as of 2026-12-01),
  say **"not visually verified"** rather than claiming the UI works.
- **Shape rule (owner 2026-12-13):** never use semicircular/pill ends. Buttons,
  chips, icon buttons, toggles, cards, and native overlay controls use straight
  sides with slightly curved corners (`rounded-lg`/`rounded-xl` on web, 8dp
  radii natively). The only round shapes allowed are functional circles: the
  focus progress ring and its ripple rings, tiny status dots, and switch thumbs
  at sizes where the radius already reads round.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
