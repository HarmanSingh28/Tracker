> **Extracted from main_plan.md -- this file holds the FULL spec and the authoritative
> status lines for PHASE 3 - Avatar, customisation, shop.**
>
> - Edit a feature line HERE (or via: node scripts/plan.js done <ID>), then run
>   node scripts/plan.js reindex -- the index in main_plan.md is generated from this file.
> - The one-line brief in main_plan.md is NOT sufficient -- read the cited spec
>   paragraphs in this file before coding.

## 5. PHASE 3 — Avatar, customisation, shop

Progression, identity, cosmetics and the economy around them.

### 5.1 Gamification & avatar catalogue — `MASTER_TODO_REVISED.md §5 F L302–324`

- [ ] **F1** — Existing progression (XP/ranks/thresholds, rank messages, avatar scenes). `PARTIAL` — XP + 9 ranks shipped; **unique rank dialogs shipped with `M14`**, each rank carrying its own lore, with promotion detection that refuses to fire on a first launch, a repeat, or a demotion. Avatar scenes still missing · also: `M1`, `M14`
- [ ] **F2** — Achievement badge wall with visible conditions + earned date. `NOT BUILT` · also: `M15`, `FD1`
- [ ] **F3** — Completion celebration (confetti, warm copy, first-day card). `PARTIAL` — confetti exists; **the celebration card shipped with `M4`** (`PerfectDayCard`, mounted on Habits, fires when every habit due for the day is complete), so "no first-day card" is no longer true. The warm-copy sweep across toasts and counters is what remains · also: `M4`
- [ ] **F4** — Chapters and seasonal items (30-day arcs, themed packs). `NOT BUILT` · also: `FD3`, `G10`
- [ ] **F5** — Avatar/pet/skills with grouped inventory. `NOT BUILT` · also: `XL1`
- [ ] **F6** — Avatar house/world reacting to real follow-through. `NOT BUILT` — *the stated original differentiator* · also: `XL1`, `XL2`
- [ ] **F7** — User-defined real-world reward shop, separate from cosmetics. `NOT BUILT` · also: `J6`
- [ ] **F8** - Streak shield and recovery. `RETIRED 2026-10-19, with B25` - the purchasable freeze shield shipped in the shop era and was removed with `B25` (ADR 0005); no earned grace shield was ever built. The recovery-screen half continues as **FD2** (reworded to miss recovery) · also: `FD2`, `B25`
- [ ] **F9** — Marketplace for user-made items. `NOT BUILT` · → **Phase 6** · also: `SC7`
- [ ] **F10** — Cash out virtual currency. `NOT APPROVED` — *explicitly not a product commitment*; needs funding, fraud, payment, legal review · src: `§5 F L322`
- [ ] **F11** — Developer coffee support tile. `NOT BUILT` · also: `M18`
- [ ] **BP-3** — Character degradation animation ("brain rot", avatar health). `NOT BUILT` · A BrainPal-style brain-rotting animation turned into a character state: the avatar degrades through *Lively → Slowing → Worn* as habits go unlogged and regenerates within 24–48h of consistent completion; rest-day/pause/archived-aware, cosmetic-only (no core-action hiding, no shame), and phase thresholds must match the native wallpaper decay (G6/FD17) so web and lock screen agree · also: `F6`, `FD17`, `G6`, `FD15`

### 5.2 Avatar world & flagship items — `§19 Tier 5 L1067–1083`

- [ ] **XL1** — Interactive avatar living room engine. `NOT BUILT` · also: `F6`
- [ ] **XL2** — Dynamic furniture habit sync (bookshelf, desk, plants, eggs). `NOT BUILT` · also: `F6`
- [ ] **XL3** — Room themes & background environments. `NOT BUILT` · also: `F6`
- [ ] **XL4** — Avatar nudge engine (dialogue bubbles). `NOT BUILT` · also: `F6`
- [ ] **XL7** — Avatar health damage (hardcore mode). `NOT BUILT` · `GATED` — see **C4** · also: `D7`
- [ ] **HD5** — Habit & category colour picker (preserve violet brand accent). `NOT BUILT` · also: `B5`, `§15.4 L767`

### 5.3 Economy correctness (must precede shop expansion)

- [x] **D9** — Dual XP accounting (profile vs Temporary Wallet). `SHIPPED` — specified in `docs/adr/0001-reward-economy.md`, and the **implementation landed with `M4`** (this line previously said "implementation still to verify"). The double-count is closed: the vault is the only route for habit rewards, the claim record lives in IndexedDB (`rewardSettlements`, keyed `userId:date` so it is idempotent), payout and record share one transaction, and the streak advances by a consecutive-day rule rather than by days claimed. Decision of record: `docs/adr/0002-reward-vault.md` · src: `DEVELOPMENT_PLAN.md §3.3 L229`
- [ ] **ECON-1** — `useUserStore` split into profile / wallet / inventory slices (D2). `NOT BUILT` · src: `DEVELOPMENT_PLAN.md §3.3 L222`
- [ ] **ECON-2** — XP curve: live is flat 500/level; research proposes `100 × L^1.5`. `DEFERRED` — flat curve ships for v1.4, curve change is a **v2.0 migration**. See **C3** · src: `DEVELOPMENT_PLAN.md §2.7 L158`

**Phase 3 exit gate:** avatar room live; badge wall populated; inventory grouped and explained; XP double-claim impossible.

---
