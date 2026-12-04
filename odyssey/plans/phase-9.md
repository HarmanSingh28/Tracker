> **Extracted from main_plan.md — this file holds the FULL spec and the authoritative
> status lines for PHASE 9 — FULL UI REBUILD FROM SCRATCH (after Phase 8).**
>
> - Edit a feature line HERE (or via `node scripts/plan.js done/status`), then run
>   `node scripts/plan.js reindex` — the index in `main_plan.md` is generated from this file.
> - The one-line brief in `main_plan.md` is NOT sufficient — read the whole phase file before coding.
> - **Hard gate:** do not start any work in this phase until **Phase 8 exit gate** is satisfied (see `plans/phase-8.md` end). The rebuild is explicitly *after* Phase 8.

## 11. PHASE 9 — FULL UI REBUILD FROM SCRATCH (AFTER PHASE 8)

**Owner intent (recorded 2026-12-01):** recreate the full UI of the app from scratch
after Phase 8 is complete. This means every screen is redesigned/rebuilt with a new
visual language and layout system, implemented in controlled increments, while
**preserving**:

- All existing behavior and user flows (routes, navigation, interactions)
- Data model and persistence (`src/lib/db.ts`, stores, local-first guarantees)
- Gates and non-negotiables (accessibility, light/dark, reduced motion, verification
  rules, no raw hex outside tokens, battery rules where applicable)
- Offline-first, zero telemetry, and the app’s product promises

**Not in scope of this placeholder:** a visual spec. Before coding, the owner must
approve a design direction (references, tokens strategy, component inventory plan)
and the rebuild should proceed screen-by-screen (or route-by-route) with the same
workflow discipline as other phases (brief → approve → implement → verify → commit).

### 11.1 Planned work (to be broken into features)

- [ ] **UIR-1** — UI rebuild program kickoff & design direction approval. `NOT BUILT` · Define the new visual language (typography, spacing, color/token approach within existing constraints or approved token changes), pick reference(s), list all routes/screens in scope, and agree on migration strategy (big-bang vs route-by-route). No code until owner signs off on the direction doc/brief. · src: owner decision 2026-12-01 · also: `AGENTS.md` rules 5–7,27–28, `UI_PLAYBOOK.md`, `COSS_UI_CONSISTENCY.md`

- [ ] **UIR-2** — Rebuild shared shell & navigation (app shell, bottom nav, headers) in the new UI. `NOT BUILT` · Rebuild layout primitives first so every screen inherits the new system; preserve routes, shortcuts, keep-alive behavior, and `--app-*` sizing contracts unless explicitly changed and verified. · src: `src/components/layout/*`, `src/app/layout.tsx` · also: `UIR-1`, `C10`

- [ ] **UIR-3** — Rebuild core screens from scratch (route-by-route), starting from the highest-traffic flows. `NOT BUILT` · Cover `/`, `/planner`, `/habits`, `/focus`, `/stats` (+ `/stats/habits`), `/journey`, `/day-schedule`, `/profile` (exact set confirmed in UIR-1). Each screen rebuilt to the approved direction with token-only styling, verified light/dark and responsive sizes, and `npm run verify` clean per increment. · src: `src/app/*`, `src/components/*` · also: `UIR-2`

- [ ] **UIR-4** — Rebuild remaining UI surfaces, modals, and polish pass. `NOT BUILT` · Onboarding flow, empty/loading/error states, sheets/dialogs, toasts, micro-interactions, and any missed components; final consistency pass and removal of legacy styling paths that conflict with the new system (only where approved). · src: repo-wide UI · also: `UIR-3`

### 11.2 Exit criteria (draft — refine in UIR-1)

- Every in-scope screen matches the approved design direction.
- No raw hex in components; light and dark verified; reduced motion respected.
- `npm run verify` green; manual verification matrix completed for key flows.
- No regressions to data model, offline behavior, or navigation contracts documented in `context.md`.
