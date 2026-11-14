> **Extracted from main_plan.md -- this file holds the FULL spec and the authoritative
> status lines for PHASE 3 - Avatar, customisation, shop.**
>
> - Edit a feature line HERE (or via: node scripts/plan.js done <ID>), then run
>   node scripts/plan.js reindex -- the index in main_plan.md is generated from this file.
> - The one-line brief in main_plan.md is NOT sufficient -- read the cited spec
>   paragraphs in this file before coding.

## 5. PHASE 3 — Avatar, customisation, unlocks

Progression, identity, cosmetics and unlocks — **no diamonds, no XP, no purchasable/claimable currency** (ADR 0010, owner direction 2026-11-13). Items unlock when the user reaches day-count thresholds (days completed for any habit, a specific habit, or days of following the schedule), using the existing derived day counters.

### 5.0 Economy reset & unlock-by-days (ADR 0010)

- [x] **UNLOCK-1** — Remove currency economy surfaces and code: Armory/shop page and nav tab, diamond/XP/vault displays, reward settlement/claim flows, keystone/frog bonus mechanics, and related store/db fields' runtime use. `SHIPPED` — owner-approved 2026-11-13; wipe stored currency balances and settlement history on first launch after update (irreversible); ranks and streaks remain days-based · src: `docs/adr/0010-unlock-economy-no-currency.md` · done 2026-11-14: Economy removed: shop/Armory nav gone; XP/diamonds/level/vault/frog/keystone/rank-up-celebration stripped from UI, stores and native payload; Dexie v3 migration wipes currency on first launch; unlocks are day-count only.
- [ ] **UNLOCK-2** — Unlock catalog: define items and day-threshold conditions (any habit, specific habit, schedule follow-through), evaluate from derived counters, show locked/unlocked state with how-to-unlock, and celebrate unlocks. No currency. `NOT BUILT` · src: `docs/adr/0010-unlock-economy-no-currency.md`

### 5.1 Gamification & avatar catalogue — `MASTER_TODO_REVISED.md §5 F L302–324`

- [ ] **F1** — Existing progression (ranks/thresholds by days done, rank messages, avatar scenes). `PARTIAL` — 9 ranks and unique rank dialogs shipped (`M14`), earned by days done (ADR 0005); XP/levels removed 2026-11-13 (ADR 0010). Avatar scenes still missing · also: `M1`, `M14`
- [ ] **F2** — Achievement badge wall with visible conditions + earned date. `NOT BUILT` · also: `M15`, `FD1`
- [ ] **F3** — Completion celebration (confetti, warm copy, first-day card). `PARTIAL` — confetti exists; **the celebration card shipped with `M4`** (`PerfectDayCard`, mounted on Habits, fires when every habit due for the day is complete), so "no first-day card" is no longer true. The warm-copy sweep across toasts and counters is what remains; reward/vault language removed with ADR 0010 · also: `M4`
- [ ] **F4** — Chapters and seasonal items (30-day arcs, themed packs). `NOT BUILT` · also: `FD3`, `G10`
- [ ] **F5** — Avatar/pet/skills with grouped inventory. `NOT BUILT` · also: `XL1`
- [ ] **F6** — Avatar house/world reacting to real follow-through. `NOT BUILT` — *the stated original differentiator* · also: `XL1`, `XL2`
- [ ] **F7** — User-defined real-world rewards (non-cosmetic), separate from unlocks. `NOT BUILT` — no in-app currency; any real-world reward is self-defined, not purchased with diamonds/XP (ADR 0010) · also: `J6`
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

### 5.3 Economy (retired — ADR 0010)

- [ ] **D9** — Dual XP accounting (profile vs Temporary Wallet). `RETIRED 2026-11-13` — currency economy removed (no diamonds/XP/vault); historical implementation recorded in ADR 0001/0002 · src: `docs/adr/0010-unlock-economy-no-currency.md`
- [ ] **ECON-1** — `useUserStore` split into profile / wallet / inventory slices (D2). `RETIRED 2026-11-13` — no wallet/inventory currency slices; split only if still needed for remaining profile concerns · src: `docs/adr/0010-unlock-economy-no-currency.md`
- [ ] **ECON-2** — XP curve. `RETIRED 2026-11-13` — no XP/levels · src: `docs/adr/0010-unlock-economy-no-currency.md`

**Phase 3 exit gate (revised 2026-11-13):** unlock catalog live with day-threshold items and clear locked/unlocked states; avatar room/badge wall as specified; no currency surfaces remain.

---
