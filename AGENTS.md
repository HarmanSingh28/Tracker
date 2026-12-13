<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

# odyssey workflow — canonical rules live in `odyssey/AGENTS.md`

This workspace root holds the odyssey repo (`odyssey/`) plus research and scratch
material. **The binding agent rules are `odyssey/AGENTS.md`** — read it before any
odyssey work. It is the only copy; this file only orients you.

## The 60-second version

- **Read first:** `odyssey/Market Research/context.md` (≤30K tokens — it is compressed
  by age, §0.4), then
  `odyssey/main_plan.md` **§0–§2.5 only** (rules + generated feature index).
  Full specs live in `odyssey/plans/phase-*.md` — read only the phase file of
  the feature you are working on.
- **Find work:** `node scripts/plan.js next` (from `odyssey/`). Never page
  through files to pick a feature.
- **Gates:** `npm run verify` in `odyssey/` runs typecheck → lint → tests →
  build, cheapest that can fail first. Plus Kotlin compile if Kotlin changed.
- **Servers:** `powershell -File scripts/dev-server.ps1 up|down|status`. Never
  raw `Start-Process`. **Port 3000 is the owner's server — never start it, stop
  it, or free it, in any environment.** Agents start theirs on 3100; leave no
  listener of your own on 3001/3100.
- **Status:** feature lines live in `odyssey/plans/phase-*.md` and are edited
  only via `node scripts/plan.js done|status` (which regenerates the index in
  `main_plan.md`). Never hand-edit status lines.
- **Commit sequence:** implement → verify → `plan.js done` → `plan.js queue add`
  + write back `context.md` (§9 log entry, §10 state) → commit, all together.
  The pre-commit hook blocks code-only commits.
- **Verification queue:** every shipped feature is queued
  (`node scripts/plan.js queue add <ID> "<brief>"`); when 5 are queued the owner
  runs `/verify`, which batch-audits them and reports anything wrong.
- **Brief before code:** never write code before the feature has been briefed
  and approved (see `odyssey/FEATURE_WORKFLOW.md` for the full BEFORE / DURING /
  AFTER stages). One feature at a time; stop after each and let the owner pick.

## UI & MCP workflow — read `UI_PLAYBOOK.md` first

`C:\PROJECTS\UI_PLAYBOOK.md` is the binding procedure for any UI task in this
workspace. Read it before you touch a component; it is not background reading.
Repo rules win where they are more specific (playbook §0).

**Mode.** `odyssey/` is **B — Reference**: `src/app/globals.css` carries MD3
tokens. coss is a file generator, not a dependency — fetch a particle, keep its
structure, rebuild with Odyssey tokens. Never `shadcn init`, never
`add @coss/ui`, never copy coss class or token names, and never copy a raw
palette class. Any other project: run the §4 detection and ask if it does not
match.

**How-to.** Step-by-step instructions for keeping one look across the app live
in `C:\PROJECTS\COSS_UI_CONSISTENCY.md` (token mapping, component anatomy,
state coverage, migration path). Read it before any UI change.

**Removed on purpose — never call:** `rea`, `figma`, `magicuidesign`,
`prompts-chat`, `playwright`.

**Opening move, every task:**

1. Read the file you will change, plus `package.json`, `components.json` and the
   top of `globals.css`. No search, docs or memory call before this.
2. `hindsight.recall` — ≤ 2 queries, non-trivial tasks only.
3. Batch the independent calls: `shadcn.get_project_registries`,
   `search_items_in_registries` by intent, `context7.resolve-library-id`.
4. One coherent change → verify → next.

**Odyssey specifics.** The three existing primitives
(`src/components/ui/{button,dialog,switch}.tsx`) are coss-derived and already
re-tokenized to MD3. Extend them; do not add a second implementation. The UI
source ladder (rules 27–28 in `odyssey/AGENTS.md`) still governs: existing
Odyssey component → Astryx subpath (gated by `DS-2`) → hand-written.

**Verification.** A passing build is not visual proof. Use the §8 matrix. The
`browser` group is not connected here (2026-12-01); when it is absent, run
`npm run verify` and say **"not visually verified"**.

**Shape rule (owner 2026-12-13):** no semicircular/pill ends anywhere — buttons,
chips, icon buttons, toggles, cards, native overlay controls all use straight
sides with slightly curved corners (`rounded-lg`/`rounded-xl`, native 8dp).
Only functional circles stay round (focus progress ring + ripples, tiny status
dots, switch thumbs). Full text in `odyssey/AGENTS.md`.

**Report** in this order: Changed / Verified / Unverified or assumed / Next.
No "should work".

## Project memory (Hindsight)

This project keeps persistent cross-session memory via Hindsight. See `docs/HINDSIGHT.md` for setup.

- If the `hindsight_*` MCP tools are missing, the server is down: run
  `powershell -ExecutionPolicy Bypass -File C:\PROJECTS\scripts\hindsight.ps1 up`
  then reconnect (`opencode mcp list` should show `connected`).
- **Before non-trivial work**, recall prior context so you do not rediscover it.
- **After learning something durable** (an architecture decision, a non-obvious constraint, a bug
  and its real fix), store it.
- Pass **full context, not a summary** — Hindsight extracts the facts itself.
- On Windows the `uvx hindsight-embed memory ...` subcommand **does not work** (needs bash/WSL).
  Use the REST API examples in `docs/HINDSIGHT.md`.
- **Never** store secrets, API keys, or user PII in memory.
- The `Market Research/context.md` §9 session log is a rolling window (~6 newest
  entries). Older historical entries are preserved directly in Hindsight memory —
  recall them via Hindsight instead of maintaining archive log files.
