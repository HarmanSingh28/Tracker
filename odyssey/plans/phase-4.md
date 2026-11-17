> **Extracted from main_plan.md -- this file holds the FULL spec and the authoritative
> status lines for PHASE 4 - Social tab.**
>
> - Edit a feature line HERE (or via: node scripts/plan.js done <ID>), then run
>   node scripts/plan.js reindex -- the index in main_plan.md is generated from this file.
> - The one-line brief in main_plan.md is NOT sufficient -- read the cited spec
>   paragraphs in this file before coding.

## 6. PHASE 4 — Social tab

⚠️ **This is the first phase that breaks local-first.** It requires a backend,
accounts, moderation and a Play Store UGC compliance review. See contradiction
**C1** for the ordering risk this phase carries.

### 6.0 Relocated from Phase 1 — owner decision 2026-11-17

`M18` (tip jar / coffee button) sat in Phase 1 §3.3 micro-polish; the owner moved it
to the start of Phase 4 on 2026-11-17. Its duplicate **`F11` — "Developer coffee
support tile" (`plans/phase-3.md` §5.1) was NOT moved** and stays in Phase 3; the
two remain the same feature seen from two documents (build once, never twice —
main_plan.md §0.3). Both lines are `NOT BUILT`, zero code. When this is picked up,
expect a payment/monetisation gate question (Play policy) before any code.

- [ ] **M18** — Tip jar / coffee button. `NOT BUILT` · also: `F11`

### 6.1 Social catalogue — `MASTER_TODO_REVISED.md §5 H L354–370`

- [ ] **H1** — Profiles/privacy with granular per-field and per-habit visibility. `NOT BUILT` · `GATED`
- [ ] **H2** — Share habits/templates with preview + import control. `NOT BUILT` · `GATED` · also: `SC4`
- [ ] **H3** — Activity feed, comments, high-fives, rate-limited nudges. `NOT BUILT` · `GATED` · also: `SC3`
- [ ] **H4** — Community challenges with noncompetitive route. `NOT BUILT` · `GATED` · also: `SC5`
- [ ] **H5** — Focus presence/leaderboard. `NOT BUILT` · `GATED` · also: `D4`, `XL8`, `XL10`
- [ ] **H6** — Discover/milestones feed. `NOT BUILT` · `GATED`
- [ ] **H7** — Team/calendar collaboration. `NOT BUILT` · → **Phase 6** · also: `SC9`

### 6.2 Social matrix — `§19 Phase 5 L1119–1131`

- [ ] **SC1** — Public user profile with trophy shelf + heatmap. `NOT BUILT` · `GATED` · also: `H1`
- [ ] **SC2** — Friend system & following with privacy controls. `NOT BUILT` · `GATED`
- [ ] **SC3** — Social comments & high-fives. `NOT BUILT` · `GATED` · also: `H3`
- [ ] **SC4** — One-tap routine sharing links. `NOT BUILT` · `GATED` · also: `H2`
- [ ] **SC5** — Community challenge squads + leaderboards. `NOT BUILT` · `GATED` · also: `H4`
- [ ] **SC6** — Squad habit heatmap. `NOT BUILT` · `GATED`
- [ ] **SC8** — Real-world impact rewards (charity/tree planting). `NOT BUILT` · `GATED` — not approved, see **C5**
- [ ] **SC9** — External calendar 2-way sync. `NOT BUILT` · → **Phase 6**
- [ ] **SC10** — Wear OS companion. `NOT BUILT` · → **Phase 6**
- [ ] **SC7** — Marketplace for item/skin trading. `NOT BUILT` · → **Phase 6** · also: `F9`

### 6.3 Live-social items relocated from the gamification phase

src: `MASTER_TODO_REVISED.md §19 Tier 5` — these sat under "Gamification" but are
social features.

- [ ] **XL8** — Live social focus counter ("142 students focusing now"). `NOT BUILT` · `GATED` · also: `H5`
- [ ] **XL9** — Radar sweep when entering study rooms. `NOT BUILT` · `GATED`
- [ ] **XL10** — Live focus leaderboard. `NOT BUILT` · `GATED` · also: `H5`
- [ ] **XL11** — Study-room audio sync + squad Pomodoro. `NOT BUILT` · `GATED`

### 6.4 Social gate checklist — must clear **before** any user can publish

src: `DEVELOPMENT_PLAN.md §4 L405–410`

- [ ] **GATE-1** — Families Policy compliance confirmed if children are in the declared audience. `NOT BUILT`
- [ ] **GATE-2** — UGC Policy: moderation, ToS, reporting, blocking confirmed. `NOT BUILT`
- [ ] **GATE-3** — Guardian controls and age-band design agreed. `NOT BUILT`
- [ ] **GATE-4** — Per-region legal review (data residency, DPDP Act if India launch). `NOT BUILT`

**Hard rules:** everything opt-in with granular per-field visibility. Sharing
previews exactly what the recipient sees. No anonymous stranger chat. No unsolicited
adult-to-minor DMs. Reporting, blocking and moderation ship **with** the feature.

**Phase 4 exit gate:** all four GATE items implemented *before* any user can publish content.

---
