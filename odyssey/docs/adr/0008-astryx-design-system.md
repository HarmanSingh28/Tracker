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

## Findings (appended by DS-1, 2026-11-10)

**Verdict: GO** for `DS-2` (token alignment) and `DS-3` (adoption ladder), under
the constraints below. `@astryxdesign/core@0.7.11` + `@stylexjs/stylex@0.19.1`
(declared peer, required at runtime even on the pre-compiled path — the
compiled components still `import * as stylex from '@stylexjs/stylex'`) are
installed and verified. Production bundle impact of the installed-but-unused
dependency: **zero** (502.6 KB client JS / 23.2 KB CSS vs 502.3/23.2 baseline —
chunk hashes account for the ±0.3 KB).

Measured facts, each from the run that produced it:

1. **Build/SSR/hydration: clean.** `tsc --noEmit`, full `next build`
   (Turbopack) and a served production page all passed: the scratch page was
   statically prerendered, its client island (`Button`) hydrated, clicked
   (`Hello` → `Count: 2`), and `isDisabled` rendered disabled — **zero console
   errors** after a clean server start (the initial 404 on a JS chunk was a
   **stale server serving a pre-rebuild build**, exactly the failure mode
   `context.md` §7 warns about — restart through `scripts/dev-server.ps1`
   fixed it; `next dev` SSR verified too on the other session's already-running
   dev instance).
2. **Bundle — subpaths are mandatory.** Importing from the package barrel
   (`@astryxdesign/core`) pulled effectively the whole library: **+626 KB
   gzip, one 406 KB-gzip chunk** (total client JS 502 → 1128 KB). Subpath
   imports (`@astryxdesign/core/Button`, etc. — what the docs recommend) cost
   **+51.4 KB gzip JS + 38.4 KB gzip CSS for Button+Card+Stack+Text on the
   importing route only**, and the CSS chunk loads only for routes that import
   the stylesheet. Deleting the importer returned everything to baseline.
   **Rule for DS-3: subpath imports only, barrel forbidden.**
3. **Offline: clean.** `dist/astryx.css` is 269 KB raw / **42 KB gzip** with
   **zero** `@import`/`http(s)` references; the spike page's network log held
   only localhost assets (self-hosted woff2 fonts untouched). No runtime
   fetches — local-first is not compromised. grey headroom note: the full
   stylesheet ships whether or not it is used per route — the per-route CSS
   split only applies because the import sat in one route module.
4. **Palette: Astryx defaults differ, as predicted.** On Odyssey's light
   theme (`--background #f8f5fb`) the Astryx primary button rendered its own
   blue `rgb(0,100,224)` — not Odyssey violet `#6C00FF` — while Odyssey's
   chrome, font (Inter inherits onto Astryx components; no font override) and
   tokens rendered undisturbed either side of it. Screenshots:
   `astryx-spike-light.png`, `astryx-spike-dark-odyssey-class.png` at the
   workspace root (untracked). **This is DS-2's job, unchanged: map Odyssey
   vars onto Astryx token names, or every adopted component ships Meta's
   palette.**
5. **Dark mode: NOT wired by a bare `<html data-theme>` and NOT by the
   Odyssey `.dark` class on its own.** Standalone mutations of `data-theme`,
   `color-scheme`, and the `.dark` class produced **no computed-style change**
   on the rendered component (its colours were static after hydration; marked
   read pattern per `context.md` §7 — asserted via computed backgrounds, not
   screenshots). Astryx's `Theme` component (or re-resolving its token vars
   through our theme store — DS-2's mechanism) is what drives dark mode; the
   spike page deliberately did not mount `Theme`, so this is a recorded gap,
   not a blocker: `astryx.css` itself carries no dark selectors (0 hits for
   `.dark`/`prefers-color-scheme`), so theming lives in the token layer DS-2
   is building.
6. **Reduced motion: handled at CSS level.** `astryx.css` contains **65**
   `prefers-reduced-motion` rules, independent of the `Theme` component —
   closer to the repo's keyframe gating convention than expected.
7. **Agent tooling verified.** `npx @astryxdesign/cli component Button|Stack`
   printed exact, current prop tables (it caught every fix my first spike
   draft needed: required `label`, variant union `primary|secondary|ghost|
   destructive`, `isDisabled` not `disabled`, numeric `gap={2}` spacing steps).
   The typed API additionally rejected every wrong call at `tsc` time.
8. **Supply-chain note.** `@astryxdesign/core` ships a `postinstall` script
   (a console nudge suggesting `astryx init`; reads local files only, no
   network, no writes). The repo's `allowScripts` policy has it blocked; it
   was left blocked and nothing required it. 9 packages added total.
9. **Post-hydration shade drift.** First paint rendered primary
   `rgb(0,100,224)`; after hydration it settled at `rgb(1,113,227)` regardless
   of attribute state. Recorded honestly as an observed (and easily
   re-checkable) detail for DS-2's screenshots, not diagnosed further here.

**Constraint sheet carried into DS-2/DS-3** (unchanged from the Decision
section): `globals.css` stays the single token source; no Astryx theme
packages; subpath imports only; dark mode must be driven through the
theme-store → token mapping (a bare `data-theme` attribute is not a
mechanism); every adopted component goes through the full DoD; per-adoption
`measure-bundle` before/after in the session log.

## Enforcement (added 2026-11-11, owner instruction)

The owner asked for this adoption to be wired into the workflow "wherever we
need to change or create the UI of the app", so it is not left as an ADR that
someone has to remember. Six places now carry it, and one of them is mechanical:

| Where | What it says |
|---|---|
| `AGENTS.md` non-negotiable **6a** | A UI feature names its primitive source before code |
| `AGENTS.md` rules **27–28** | One control, one implementation; Astryx subpaths only |
| `FEATURE_WORKFLOW.md` **Stage 1** | The briefing must state the source, in order; `globals.css` is never a second palette |
| `FEATURE_WORKFLOW.md` **Stage 2** | Verification check: trace every control, no duplicate primitives, `measure-bundle` before/after recorded |
| `main_plan.md` **Step 2 + Definition of Done** | Read this ADR for UI features; the DoD has a UI-source checkbox |
| `eslint.config.mjs` | **`no-restricted-imports` fails the build** on the barrel and on theme packages |

The ESLint rule is the only enforcement that does not depend on an agent
reading prose, which is why it exists: the barrel is a one-character mistake
(`@astryxdesign/core` instead of `@astryxdesign/core/Button`) that no review
reliably catches and that measurement says costs **626 KB gzip**.

**Verified both ways when added:** a file importing `@astryxdesign/core`
errors with the ADR message; the same import as `@astryxdesign/core/Button`
passes; `eslint src` reports **0 errors** across the repo afterwards (79
pre-existing warnings, none from this change).

**A note on the guard that was nearly shipped wrong.** The first draft used
`no-restricted-imports` `patterns` with `group: ["@astryxdesign/core"]`, on the
assumption that a gitignore-style glob matches only the bare specifier. It does
not — it treats the package as a directory and **also blocked
`@astryxdesign/core/Button`**, i.e. it enforced the opposite of the rule. Caught
by probing both cases rather than probing the failure only. The shipped version
uses `paths` (exact module-name match) for the barrel and `patterns` solely for
the `@astryxdesign/theme-*` family.
