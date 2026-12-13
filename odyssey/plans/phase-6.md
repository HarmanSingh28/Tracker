> **Extracted from main_plan.md -- this file holds the FULL spec and the authoritative
> status lines for PHASE 6 - Polish, non-AI Pro, third-party integrations.**
>
> - Edit a feature line HERE (or via: node scripts/plan.js done <ID>), then run
>   node scripts/plan.js reindex -- the index in main_plan.md is generated from this file.
> - The one-line brief in main_plan.md is NOT sufficient -- read the cited spec
>   paragraphs in this file before coding.

## 8. PHASE 6 — Polish, non-AI Pro, third-party integrations

### 8.1 Monetisation — `§5 J L420–432`

- [ ] **J1** — Useful free plan (core schedule/habits/progress/wallpaper, no forced trial). `PARTIAL` — app is entirely free today; no trial exists · src: `PRODUCTION_PLAN.md §6 L153`
- [ ] **J2** — Clear paid value: feature, problem, example, period, trial, cancellation, charge date. `NOT BUILT` · `GATED`
- [ ] **J3** — Modular plans vs full bundle with real totals shown. `NOT BUILT` · `GATED` · also: `HD26`
- [ ] **J4** — Personalise examples, never hide terms. `PARTIAL` — **status changed from `NOT BUILT` on 2026-10-16: the first half shipped with `A3`, the second is now unreachable.** *"Personalise examples"* landed as the starter library ordering by the goal chosen in onboarding. *"Never hide terms"* was a guardrail attached to the paywall half of **`HD25`**, which is now **`NOT APPROVED`** because it would price-discriminate by profession — so with nothing being sold, there are no terms left to hide. The prohibition is kept as a standing rule rather than deleted: if a paid tier is ever proposed, this line is where "never hide terms" is enforced · also: `A3`, `HD25`, `F10`
- [ ] **J5** — Trial timing (deliver value before offering trial). `NOT BUILT` · also: `HD27`
- [ ] **J6** — Separate cosmetic unlocks from self-defined real-world rewards. `NOT BUILT` — retired shop/currency economy (ADR 0010); cosmetics unlocked through day-count progression, real-world rewards are self-defined non-currency milestones · also: `F7`

**Constraint:** one Pro subscription, monthly and annual. **No token packs, no
per-module passes, no real-money trading.** Core habits, schedule, completion and
graphs stay free.

### 8.2 Third-party integrations

- [ ] **C7** — Calendar sync: read-only overlay first, then two-way. `NOT BUILT` · also: `SC9`, `§12 L659`
- [ ] **SC9** — Google/Outlook two-way sync with conflict handling. `NOT BUILT`
- [ ] **SC10** — Wear OS companion app. `NOT BUILT` — *separate platform project* · src: `§12 L608`
- [ ] **D6** — App/site blocking + Study Mode. `NOT BUILT` — needs Accessibility/UsageStats · also: `XL5`, `XL6`
- [ ] **XL5** — App & website blocker integration. `NOT BUILT` · `GATED` — see **C4**
- [ ] **XL6** — Task-unlock gate (complete habit to open blocked app). `NOT BUILT` · `GATED` · also: `D7`
`INT-1` (screen-time dashboard / `UsageStatsManager` usage + app-open counts) moved to **Phase 8 §10.2** by owner decision 2026-11-25.
- [ ] **INT-2** — Routine voice transitions for timer-guided stacks. `NOT BUILT` · src: `§12 L657`
- [ ] **SC7** — Cosmetic marketplace (needs moderation, ownership, fraud, economy rules). `NOT BUILT` · `GATED` · also: `F9`
Keyboard shortcuts (C10) were pulled forward from this phase and shipped in Phase 2 on
2026-11-18; the old duplicate checkbox stood here and was removed so the feature has a single
status line. The index points at `plans/phase-2.md`'s C10 entry.

### 8.3 Polish, hardening & behavioural systems

src: `MASTER_TODO_REVISED.md §19 Tier 4 L1046–1065`

- [ ] **FD1** — 24-badge achievement system. `NOT BUILT` · also: `F2`
- [ ] **FD2** - Non-punitive recovery screen after missed days. `NOT BUILT` · retitled 2026-10-26 from `streak recovery` per owner note (misses, not resets) · also: `F8`
- [ ] **FD3** — Monthly seasons & chapter passes. `NOT BUILT` — *bundles wallpaper + cosmetic rewards; see **C6*** · also: `F4`, `G10`
- [ ] **FD4** — Rank-up cinematic avatar entry. `NOT BUILT` · also: `F1`
- [ ] **FD5** — Habit SIP auto-scaling after 14×100%. `NOT BUILT` · also: `I9`
- [ ] **FD6** — Habit Resonance card visuals (new→glow→gold→diamond). `NOT BUILT` · src: `§12 L618`
- [ ] **FD7** — Parallel Self projection. `NOT BUILT` · also: `E10`
- [ ] **FD8** — Habit Weather daily forecast. `NOT BUILT` · → **Phase 7** · also: `E11`
- [ ] **FD9** — Compound effect visualiser. `NOT BUILT` · also: `E9`
- [ ] **FD10** — Minimum Viable Habit (MVH) emergency switch. `NOT BUILT` · src: `§12 L614`
- [ ] **FD11** — Monthly essentialism audit. `NOT BUILT` · also: `E13` · status 2026-11-19: NOT BUILT -- E13 declined 2026-11-19; this Phase 6 audit idea stands alone with no monthly review to feed it
- [ ] **FD12** — Habit debt clearing system. `NOT BUILT` · src: `§12 L622` — **keep optional, capped, non-compounding; consider excluding from v1**
- [ ] **FD13** — Memento Mori / Life Weeks dot grid. `NOT BUILT` · also: `G9`
- [ ] **FD14** — Decision Fatigue Triage mode (collapse to one active task). `NOT BUILT` · src: `§12 L631`
- [x] **XL14** — Interactive landing & onboarding. `BUILT` — landed with **A1** in Phase 1 (§10 C11). `/` is a **six**-step flow with working state and navigation: Next/Back with Back hidden on step 1 and Next hidden on step 6, a step indicator, an animated circadian preview, the **`A2` basics scene**, and a **theme choice (System/Light/Dark) available on every step that becomes the app's setting** — `setTheme` writes the same `odyssey_theme_mode` key the anti-FOUC script in `layout.tsx` reads, so no extra plumbing. System stays the default because the toggle writes **only on an explicit tap**; writing the resolved value on mount would persist a mode the user never chose. One way in: the old page had four separate controls (a header "Launch App", a hero "Explore Habit Studio", and five footer links) that each marked onboarding complete, so the whole introduction was skippable — verified zero bypass links remain · also: `A1`
- [x] **POL-1** — Battery/render hardening: default-off background features, render cost. `BUILT` — **moved to §6.5 (Performance phase) as `PERF-0`…`PERF-18`**, see **C12**. Both halves are accounted for and nothing was dropped: the **default-off master switch** shipped with `P8-E1` and remains enforced by the battery rule in `AGENTS.md` and `DEVELOPMENT_PLAN.md` §6.6; the **render-cost** half is now `PERF-1`, `PERF-7` and `PERF-9`. **Needs verification:** the original line claimed *"29 `backdrop-blur` surfaces remain on the planner"* — the measured figure is **41 occurrences across 21 files**, so that number was stale and is corrected in §6.5 · src: `inefficiencies.md`, `DEVELOPMENT_PLAN.md §4 P8`, §6.5

### 8.4 Habit-science extras — `§12 L637–644`

- [ ] **SCI-1** — Personal affirmations (1–3 saved, optional display). `NOT BUILT`
- [ ] **SCI-2** — Visualization prompt (what a good day looks like). `NOT BUILT`
- [ ] **SCI-3** — Intentional "not doing" list (private, distinct from anti-habits). `NOT BUILT`
- [ ] **SCI-4** — Pay-yourself-first scheduling. `NOT BUILT`
- [ ] **SCI-5** — Soft active-habit limit suggestion (never a hard cap). `NOT BUILT`
- [ ] **SCI-6** — Weekly Mind Sweep capture into inbox. `NOT BUILT` — the inbox it targeted (`B14`, quick-capture on the Journey page) was declined and removed 2026-11-17; the `inboxItems` table survives in the schema, so this line's target would need to be re-decided before building
- [ ] **SCI-7** — Habit recommendation engine (curated mappings first). `NOT BUILT` · → **Phase 7** · also: `I22`
- [ ] **SCI-8** — Mood logging (exploratory, lower confidence, no diagnosis). `NOT BUILT`

- [ ] **POL-2** — Guided permission setup. `DEFERRED` — Owner 2026-12-10 (Regain parity): one guided flow for Usage Access, Display-over-apps, battery exemption and exact alarms with plain-language reasons and per-step status, replacing scattered prompts. · also: `BUG-28`, `P8F-12` · status 2026-12-13: DEFERRED -- owner 2026-12-13: guided permission setup moves to the end polishing stage; do not pull forward as next feature

**Phase 6 exit gate:** free/Pro difference understandable; purchase+restore work; core usable without a trial; integrations behind explicit permission.

---
