# ADR 0008 — Adopt Meta Astryx as a UI primitive source

**Status:** accepted (adoption strategy), 2026-11-10 — owner decision
**Feature:** `DS-1` / `DS-2` / `DS-3` in `main_plan.md` (specs in `plans/phase-2.md`)

## Context

The owner asked (2026-11-10, after a project analysis + research pass on Meta
Astryx) to use Astryx "as much as we can" in Odyssey's UI.

Astryx (`meta/astryx`, `astryx.atmeta.com`) is Meta's open-source design
system, open-sourced 2026 in beta after ~8 years of internal use. Facts that
matter for this decision:

- **React 19+ required** — Odyssey is on React 19.2.8 / Next 16.3.5. Compatible.
- **MIT licence.**
- **Pre-compiled CSS distribution** — consumers import
  `@astryxdesign/core/astryx.css` and use typed React components; **no build
  plugin, no StyleX adoption required** (StyleX is only how Astryx authors its
  own styles internally).
- **No styling lock-in** — components accept `className`, so they can be
  driven by Tailwind v4 / the existing CSS-var tokens. The published cascade
  lives in `@layer`, so consumer styles win without `!important`.
- **Theming is CSS custom properties** — a theme is a set of variable
  overrides; component code is never forked to restyle it.
- **Graduated customisation:** props → theme tokens → component overrides →
  `className`/CSS → `swizzle` (eject source). Most consumers never go past
  tokens.
- **~90–150+ accessible components** (90+ documented in the repo, 150+ in the
  docs site), plus battle-tested page patterns/templates and an agent-facing
  CLI (`npx astryx search|component|template …`).
- **Caveat:** currently a **public beta**, with live-side adoption depth a
  company claim rather than something independently verified.

What already exists in Odyssey and is **not** up for replacement:

- A complete Material-3-style token system in `globals.css` (light + dark,
  journey/period/chrome tokens), wired through `tailwind.config.ts`.
- A small hard-coded primitive layer (`src/components/ui/`) on `@base-ui/react`.
- Binding repo rules that any added component must satisfy: no raw hex in
  components, light AND dark parity, reduced-motion/low-end behaviour, offline,
  zero telemetry, the `npm run verify` gates, and the Ponytail
  reuse hierarchy (`context.md` §2: *new package = last resort*).

## Decision

Adopt Astryx **selectively as a primitive/pattern source**, not as a visual
replacement for the design system. The token source of truth remains
`globals.css`; Astryx is a supplier of vetted component behaviour and
accessibility underneath Odyssey's tokens.

The decided path is deliberately **spike-first**, not big-bang, and is
registered as three features (phase 2, §4.8):

1. **`DS-1` — compatibility spike (must come first, ships no product UI).**
   Verify, in isolation on a scratch route/component that a real route can
   claim later, and record findings:
   - SSR/hydration behaviour under Next 16 App Router;
   - cascade layering of `astryx.css` against Tailwind v4 + `globals.css`
     (order, specificity, dark-mode variables, anti-FOUC interplay);
   - dark/light rendering against Odyssey tokens, not Astryx defaults;
   - bundle impact (`npm run measure-bundle` before/after) and cold-start
     cost on the shared shell;
   - reduced-motion (`prefers-reduced-motion`) and the `[data-lowend]` /
     reduced-transparency fallbacks still honoured inside Astryx components;
   - offline behaviour (local-first is a product promise — no runtime fetch).
   Exit gate: an adoption decision + constraints memo appended to this ADR,
   and a verdict for `DS-2`/`DS-3`.

2. **`DS-2` — token alignment layer.** One place (`astryx-tokens.css` or an
   equivalent import seam) maps Odyssey's existing CSS vars onto the Astryx
   token names Astryx components read. No Astryx theme packages, no duplicate
   palette: Astryx renders *Odyssey's* colours/typography/radii. Developers
   keep authoring with Odyssey tokens; components keep the "no raw hex" rule.

3. **`DS-3` — progressive adoption ladder.** Feature-by-feature under the
   normal workflow, starting where Odyssey lacks a hardened primitive:
   complex form controls, menus/select/combobox patterns, dialogs/sheets,
   list/table views for stats screens, settings/detail page patterns.
   Each adoption is its own unlocked feature with typecheck→lint→tests→build
   gates and light/dark/reduced-motion/offline verification. Existing
   `@base-ui/react` components (`button`, `dialog`, `switch`) are **not**
   migrated without a concrete defect or acceptance reason — deletion/rewrite
   without a reason is not adoption.

**"As much as we can" therefore means:** maximise use *within* these
constraints — every surface that can be built faster on a vetted Astryx
primitive should be, once `DS-1` clears — not a wholesale swap of all UI to
Astryx defaults. Wholesale adoption was evaluated and rejected for this app
(beta status, second token system, bundle/perf risk, visual identity risk)
unless the owner explicitly reverses this.

## Boundary rules for any Astryx-importing code

- Tokens remain owned by `globals.css`. Astryx may be styled **through** them
  (theme mapping / `className`), never *instead of* them.
- No Astryx theme packages; the alignment layer in `DS-2` is the only bridge.
- Every adopted component goes through the existing Definition of Done
  (light + dark at 390px and two wider widths, reduced motion, empty/loading/
  error/long-content states, offline).
- Bundle: per-adoption `measure-bundle` comparison recorded in the feature's
  session-log entry.
- Offline: the pre-compiled CSS is bundled locally; if any Astryx surface ever
  needs a runtime fetch, that is a blocker, not a debt.

## Consequences

- (+) Vetted, typed, accessible components for patterns Odyssey would
  otherwise hand-roll (a11y-heavy primitives are where bugs cluster).
- (+) Agent-friendly references (CLI/manifest docs) that make both people and
  agents build from the same spec, matching this repo's agent-first workflow.
- (+) Escape hatch if the repo outgrows a component: `swizzle` ejects the
  source; ownership moves in-repo without a rewrite.
- (−) One extra stylesheet in the shared shell — quantified by `DS-1`.
- (−) Upstream is a beta; upgrades may move APIs. Mitigation: adopt
  feature-by-feature (small blast radius), and use `npx astryx upgrade`
  codemods when upgrading.
- (−) Two primitive stacks coexist for a while (`@base-ui/react` + Astryx).
  Mitigation: `DS-3` adopts only into new/weak areas until a component earns a
  migration.

## Findings (to be appended by DS-1)

> `DS-1` appends its measured findings here. Nothing below this line yet —
> the spike has not run.
