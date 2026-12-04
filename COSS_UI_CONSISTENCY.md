# coss UI Consistency — How to Keep One Look Across the App (C:\PROJECTS)

This is the working instruction for using **coss** as a consistency engine in
this workspace. It is a companion to `C:\PROJECTS\UI_PLAYBOOK.md` (§4, §11.10)
and is the single source for *how* to turn a particle into Odyssey code. The
playbook decides whether you may touch a particle at all (mode detection); this
document decides what you keep and what you throw away once you are allowed to.

## 0. Scope and mode

- This workspace has exactly one Mode B app: `C:\PROJECTS\odyssey`. Mode B =
  coss is a **file generator, not a dependency**. You fetch a particle JSON,
  read its structure, and rebuild it with Odyssey's MD3 tokens.
- Mode A (`init @coss/style`, `add @coss/*`) is forbidden here. Mode C (no
  Tailwind v4) is out of scope. Any new app must be mode-detected first
  (playbook §4) before these rules apply.
- Never `shadcn init`, never `add @coss/ui`, never copy a coss class or token
  name into source, never copy a raw palette class (`bg-emerald-500`). If a
  token is missing, add it to `src/app/globals.css` + `tailwind.config.ts`, never
  inline a colour.

## 1. The one rule that produces consistency

**One control, one implementation.** `Button`, `Switch`, `Dialog` each exist once
in `src/components/ui/`. A feature that needs a button uses that primitive — it
does not re-implement one. A Base UI primitive migrates to Astryx only on a
concrete defect, never as cleanup (odyssey `AGENTS.md` rule 27).

Concretely, today the numbers are: **~235 raw `<button>` elements** in
`src/components` versus **4 `<Button>` usages**. That gap is the consistency
problem. New work closes it; existing drift is migrated one control family at a
time, with approval (playbook §3.6).

## 2. Before you write any UI — orient

1. Read the file you will change, plus `package.json`, `components.json`, the top
   of `src/app/globals.css`. No search or docs call before this.
2. Check `src/components/ui/` first. If the control exists, extend it — do not
   add a twin.
3. `hindsight.recall` (≤ 2 queries) for non-trivial work.
4. Batch: `shadcn.get_project_registries`, then `search_items_in_registries` by
   intent (e.g. `"empty state"`, `"otp"`, `"data table"`), not by name.
5. Pick **one** particle, read one example, then implement. Never dump a
   registry.

## 3. The particle workflow (Mode B)

A particle is a **layout specification, not code to paste.**

```
search_items_in_registries (intent)
  → view_items_in_registries (1–3 items)
  → get_item_examples_from_registries (exactly 1)
  → rebuild with LOCAL primitives and LOCAL tokens
  → get_audit_checklist
```

Fallback if the MCP is unavailable: `curl https://coss.com/ui/r/<name>.json`
(playbook §9). Particles also live at
`apps/ui/registry/default/particles/p-<name>-<N>.tsx` in the coss repo.

### 3.1 Carry vs discard

| Carry from the particle | Discard from the particle |
| --- | --- |
| Spacing rhythm and gap values (`gap-2`, `gap-4`, `p-4`) | Every class name |
| Primary vs secondary hierarchy in headers/footers | Every token name (`bg-background`, `text-muted-foreground`, `border-input`) |
| Control order (ghost cancel before primary confirm) | Variant names that do not exist locally |
| State coverage (loading, disabled, empty, error, success) | `"use client"` where the host's boundary rules differ |
| Label + description + error wiring | **Raw palette classes** (`bg-emerald-500`, `text-amber-400`) — several real particles use these; they violate §11.3 and must become a local token |
| Relative sizing (`sm`/`default`/`lg`, icon vs text) | |

### 3.2 Token mapping (coss / shadcn → Odyssey MD3)

Use these exact substitutions. Do not invent a synonym.

| coss / shadcn token | Odyssey token |
| --- | --- |
| `bg-background` | `bg-background` (already local) |
| `text-foreground` | `text-on-surface` |
| `text-muted-foreground` | `text-on-surface-variant` |
| `bg-card` | `bg-surface-container-low` (or `-container`) |
| `bg-popover` | `bg-surface-container-lowest` (or `-container`) |
| `bg-muted` | `bg-surface-container` |
| `bg-accent` | `bg-surface-container-high` |
| `border-border` / `border-input` | `border-outline` (or `border-outline/20` for hairlines) |
| `ring-ring` | `ring-primary` |
| `bg-primary` / `text-primary` | `bg-primary` / `text-primary` (same name, local value) |
| `text-primary-foreground` | `text-on-primary` |
| `bg-secondary` (coss: subtle surface) | **do not remap** — Odyssey `--secondary` is brand purple. Use `bg-surface-container-high` / `text-on-surface` for subtle surfaces, or leave `variant="secondary"` unused and say so |
| `bg-destructive` / `text-destructive` | `bg-error` / `text-error` |
| `destructive-foreground` | `on-error` |
| status dot colours (`emerald-500`) | add a semantic token (e.g. `--success`) to globals.css + tailwind.config.ts; never a raw palette class |

**Known token drift in the existing primitives** (flagged, not yet fixed): `button.tsx`
uses `bg-destructive/10 text-destructive` and `switch.tsx` uses `ring-ring`,
`bg-input`, `bg-primary-foreground`, `bg-foreground`, `border-destructive`, while
`dialog.tsx` uses `hover:text-foreground`. None of `destructive`, `ring`, `input`,
`primary-foreground`, `foreground` are defined in `tailwind.config.ts` or
`globals.css`. Before relying on any of them, verify the token resolves
(typecheck will not catch a missing colour). Either add the alias layer from
playbook §4 (partial install) deliberately, or rewrite those classes to the
MD3 tokens above. Do not silently assume they work.

## 4. Component anatomy (the Odyssey shapes)

These are the local contracts. Match them; do not invent a parallel shape.

### Button (`src/components/ui/button.tsx`)
- Base UI primitive: `@base-ui/react/button`. Variants via `cva`: `default`,
  `outline`, `secondary`, `ghost`, `destructive`, `link`. Sizes `xs`/`sm`/
  `default`/`lg`/`icon`/`icon-xs`/`icon-sm`/`icon-lg`.
- Focus ring: `focus-visible:border-primary focus-visible:ring-3
  focus-visible:ring-primary/50`. Disabled: `disabled:pointer-events-none
  disabled:opacity-50`. Keep these on every new button.
- Prefer `variant`/`size` props before class overrides. Add a new variant only
  when two features genuinely need it.

### Dialog (`src/components/ui/dialog.tsx`)
- Base UI: `DialogPrimitive` (Root/Trigger/Portal/Backdrop/Popup/Close/Title/
  Description). Structure is `Dialog` → `DialogContent` → `DialogHeader` →
  `DialogTitle`/`DialogDescription` → `DialogFooter`.
- **Base UI differences (break builds):** no `asChild` — use `render={<Button />}`;
  `DialogContent` is `DialogPopup`; close affordance is built into `DialogContent`
  (`showCloseButton`).
- Footer control order: ghost cancel before primary confirm. Cancel buttons use
  `variant="ghost"`; `variant="outline"` is reserved for triggers that open
  overlays (styling rule).

### Switch (`src/components/ui/switch.tsx`)
- Sizes `sm`/`default`. Checked/unchecked via `data-checked`/`data-unchecked`.
  Keep the MD3 colour mapping (`data-checked:bg-primary`).

### Icons
- `lucide-react`. Decorative icons get `aria-hidden="true"`. No numeric `size`
  prop — use `size-*` or inherit. Many primitives define inner SVG sizing; check
  before adding.

## 5. State coverage (every interactive surface)

A particle is not "ported" until these are handled. Carry them from the particle,
do not invent new ones:

- loading (skeleton or spinner, never a blank)
- disabled (opacity-50 + pointer-events-none)
- empty (illustration + one primary action)
- error (plain-language + recovery button)
- success / confirmation
- focus ring visible on keyboard
- dark mode (every surface tested in both themes — odyssey `AGENTS.md` rule 6)

## 6. Spacing, radius, typography rhythm

- Spacing on the 4/8 grid: `4, 8, 12, 16, 24, 32, 48, 64` (px). No
  arbitrary margins.
- Prefer parent-owned `gap-*` for rows/stacks; `flex flex-col gap-*` for
  vertical stacks; keep intentional `space-y-*` only where it already exists.
- Logical spacing utilities: `ms-*`/`me-*`/`ps-*`/`pe-*` (not `ml-*` etc.).
- `size-*` for square elements. `rounded-lg` for buttons, `rounded-xl` for
  dialogs/cards (match existing primitives).
- Typography: one display header, section titles, body, captions (UI_GUIDE.md
  §12). `font-heading` for dialog titles.
- Tap targets ≥ 44×44 px (`min-h-[44px] min-w-[44px]`).

## 7. Raw palette ban (grep before committing)

```
# run from odyssey/
grep -R "bg-(blue|red|green|emerald|slate|gray|zinc|amber|purple|violet|indigo|rose|teal|cyan|sky|orange|yellow|lime|pink|fuchsia)-[0-9]" src/components
grep -R "#[0-9A-Fa-f]\{3,8\}" src/components
```

Any hit in a component is a defect unless it is a documented token value in
`globals.css` or a data-driven colour (e.g. `getHabitColor`). Status dots that
particles render as `bg-emerald-500` become a local semantic token.

## 8. Base UI gotchas (the ones that break builds)

| shadcn / Radix habit | coss / Base UI correct form |
| --- | --- |
| `<Trigger asChild>` | `<Trigger render={<Button />}>` |
| `<Select><SelectItem>` children | items-first: `<Select items={[...]} />` |
| `DialogContent` | `DialogPopup` → `DialogPanel`/`DialogHeader`/`DialogFooter` |
| `toast()` (sonner) | `toastManager.add({ title, description })` + `<ToastProvider>` |
| `Sheet` | `Drawer` (Sheet is legacy only) |
| `cmdk` | `Command` (built on `Autocomplete`) |

Also: overlays retain content through exit — change open state via
`onOpenChange`; defer cleanup until `onOpenChangeComplete(false)`.

## 9. Migration path for existing drift

Do **not** migrate as a side effect of another task (playbook §3.6). When you
do migrate:

1. Write the plan, get approval.
2. One control family per commit (buttons, then dialogs, then switches, then
   raw palette → tokens).
3. State the end state and how long old and new coexist.
4. Run `npm run verify` + light/dark check after each family.
5. Report raw-count before/after (e.g. `235 → 180 raw <button>`).

## 10. Verification

- `npm run verify` (typecheck → lint → test → build) before claiming done.
- Light and dark mode for every surface.
- No `browser` tool group is connected in this environment (as of 2026-12-01):
  label the result **"not visually verified"**. Do not claim a visual check from
  a passing build.
- Run `get_audit_checklist` after any generation.
- Hindsight: retain ≤ 3 durable decisions/constraints per task; never code/diffs.

## 11. Review checklist (copy into PR notes)

- [ ] Read the file before editing; no second implementation of a control.
- [ ] Mode detected and respected (B here).
- [ ] Particle used as layout spec only — no copied class/token/raw-palette.
- [ ] All colours are semantic tokens from `globals.css`.
- [ ] Focus ring, disabled, empty/error/loading states present.
- [ ] Light + dark tested (or "not visually verified" stated).
- [ ] `npm run verify` green.
- [ ] Raw-palette grep clean for touched files.
- [ ] Report in order: Changed / Verified / Unverified or assumed / Next.

## 12. References

- `C:\PROJECTS\UI_PLAYBOOK.md` — mode detection, composition contract, MCP
  policy, verification matrix.
- `C:\PROJECTS\odyssey\AGENTS.md` rules 27–28 — UI source ladder.
- `C:\PROJECTS\odyssey\src\app\globals.css` — MD3 token source.
- `C:\PROJECTS\odyssey\src\components\ui\{button,dialog,switch}.tsx` — the
  primitives; extend, never twin.
- coss skill: `C:\Users\harma\.config\opencode\skills\coss\SKILL.md` and
  `references/rules/{composition,styling,forms,migration}.md`.
- coss particle index: `coss-particles` skill.

---

*One control, one implementation. Carry structure, discard names.*
