> **Extracted from main_plan.md -- this file holds the FULL spec and the authoritative
> status lines for PHASE 7 - AI.**
>
> - Edit a feature line HERE (or via: node scripts/plan.js done <ID>), then run
>   node scripts/plan.js reindex -- the index in main_plan.md is generated from this file.
> - The one-line brief in main_plan.md is NOT sufficient -- read the cited spec
>   paragraphs in this file before coding.

## 9. PHASE 7 — AI

**Everything in this phase is `NOT BUILT`. Zero AI code exists today.**
Build in this order: local deterministic rules → statistical patterns → LLM last.

### 9.1 Tier A — Local deterministic rules (zero cost, 100% offline)

src: `MASTER_TODO_REVISED.md §19 L1088–1100`

- [ ] **AI-1** — Period completion probability at habit creation. `NOT BUILT` · also: `I1`
- [ ] **AI-2** — Overcommitment warning engine (>50% above 14-day average). `NOT BUILT` · also: `I2`
- [ ] **AI-3** — Persistent weak-day detection. `NOT BUILT` · also: `I3`
- [ ] **AI-4** — Energy-slot conflict alert. `NOT BUILT` · also: `I4`
- [ ] **AI-5** — Schedule collision resolver. `NOT BUILT` · also: `I5`, `C6`
- [ ] **AI-6** — Optimal time learner (~30 days). `NOT BUILT` · also: `I6`
- [ ] **AI-7** — Automated weekly progress narrative (templated). `NOT BUILT` · also: `I7`
- [ ] **AI-8** - Dynamic recovery path after missed days. `NOT BUILT` · retitled 2026-10-26 from `streak recovery` per owner note · also: `I8`, `FD2`
- [ ] **AI-9** — Smart auto-reschedule on miss. `NOT BUILT` · also: `I10`
- [ ] **AI-10** — Weekly routine optimizer. `NOT BUILT` · also: `I11`
- [ ] **AI-11** — Monthly habit pruning recommendations. `NOT BUILT` · also: `I20`, `E13` · status 2026-11-19: NOT BUILT -- E13 declined 2026-11-19; this Phase 7 pruning idea stands alone

### 9.2 Tier B — Statistical ML / correlation (local math)

src: `MASTER_TODO_REVISED.md §19 L1101–1107`

- [ ] **AI-12** — Habit catalyst correlation detector. `NOT BUILT` · also: `I12`
- [ ] **AI-13** — Energy-performance correlation. `NOT BUILT` · also: `I13` ⚠️ **ID collision — see C7**
- [ ] **AI-14** — Predictive day completion forecast. `NOT BUILT` · also: `I14`, `E11`, `FD8`
- [ ] **AI-15** — Habit time-drift detector. `NOT BUILT` · also: `I15`
- [ ] **AI-16** — Burnout early warning (20% velocity drop / 14 days). `NOT BUILT` · also: `I16`

### 9.3 Tier C — Natural language & LLM coaching (cloud/hybrid)

src: `MASTER_TODO_REVISED.md §19 L1108–1116`

- [ ] **AI-17** — Natural-language habit creation. `NOT BUILT` · also: `I17`
- [ ] **AI-18** — Natural-language schedule command. `NOT BUILT` · also: `I17`
- [ ] **A4** — Optional AI assessment/coach (onboarding). `NOT BUILT` · moved from Phase 2. Optional, skippable AI-style assessment/coach in first run to personalize setup; must not obscure price or require payment. No AI exists in the app today (this is Phase 7 scope).
- [ ] **AI-19** — Conversational AI onboarding profiler. `NOT BUILT` · also: `I18`
- [ ] **AI-20** — AI habit & routine architect (multi-week blueprints). `NOT BUILT`
- [ ] **AI-21** — Personalized AI weekly coach narrative. `NOT BUILT` · also: `I22`
- [ ] **AI-22** — Habit recommendation engine. `NOT BUILT` · also: `I22`, `SCI-7`
- [ ] **AI-23** — Dynamic conversational personality profiler. `NOT BUILT` · also: `I19`
- [ ] **I21** — Wallpaper theme suggestion (never change silently). `NOT BUILT` · also: `G8`

### 9.4 Focus atmosphere (deferred, owner-moved 2026-11-12)

Moved here from Phase 2/D5 by owner decision — sound and breathing ship last.

- [ ] **HD14** — Focus audio soundscapes. `NOT BUILT` — optional background audio during a focus session: rain, forest, lofi, white noise, cafe ambience, or silence (default). Independent control; assets must ship offline (no runtime fetch). · was: Phase 2 D5/HD14
- [ ] **HD15** — Breathing pacer widget (4-7-8 / Box). `NOT BUILT` — guided Box breathing / 4-7-8 with expanding-circle animation and optional gentle haptics for pre-study grounding. Independent control. · was: Phase 2 D5/HD15

**Non-negotiable AI rules** (`§5 I L374`): require sufficient history, explain the
evidence, and let users dismiss or correct. Never auto-change a habit, never block
saving, never diagnose, describe correlation rather than causation. If chat claims
to create or edit items, it must actually do so.

**Phase 7 exit gate:** Tier A+B shipping offline with explanations; no dark patterns; LLM features clearly optional.

---
