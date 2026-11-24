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
