> **Partly superseded (2026-12-01).** The Figma MCP server was removed on
> purpose — do not call it, and ignore the Figma sections below. The Stitch
> guidance still applies, but `Market Research/stitch.md` remains the
> authoritative Stitch reference. Binding tool policy:
> `C:\Users\harma\.config\opencode\prompts\mcp-ui-playbook.md` §0 and §5.5.

# Using the Figma and Stitch MCP servers for UI work

> Created 2026-11-23 after the Focus setup sheet was rejected twice. The first
> pass ignored the design servers; the second called Stitch but treated its
> output as a loose hint, then rebuilt from memory. This document records what
> the tools actually do, what they cannot do, and the order of operations.
> Read it before any task that creates or changes a UI surface.
>
> **Read `Market Research/stitch.md` first.** That file is the authoritative
> Stitch operational guide (ID formats, timeout recovery, download rules). It
> existed in the repo before this document and I failed to read it, which is
> why the first Stitch calls were wasteful. Section 1 below is a short
> reminder, not a replacement.

## 0. The two rules that would have prevented the failure

1. **A design server output is a reference, not the deliverable.** Stitch gives
   HTML and a screenshot; Figma gives editable layers. Neither is a licence to
   guess the final layout. Compare the rendered result against the reference
   and fix the differences before writing application code.
2. **Never publish UI from a single text prompt of my own.** If the owner gives
   reference images, the images are the specification. If there are no images,
   ask for them or state in the briefing that the layout is an interpretation.

## 1. What each server actually provides here

### Stitch (verified from the tool schemas in this session)

**ID formats (from `stitch.md`, non-negotiable):** `projectId` is always the
raw numeric ID; `get_project` / `get_screen` / `download_file` always take the
full `projects/...` resource name; `designSystem` is a full `assets/...` name;
`selectedScreenIds` are raw IDs without a `screens/` prefix. Never fetch a
`download_url` over HTTP — it needs internal credentials and returns a JSON
envelope. Use `download_file`.

**Generation calls take 1–3 minutes.** On timeout or connection loss, do **not**
retry: the server job usually finishes. Wait 30 s, call
`list_screens(projectId=<numeric>)`, then poll
`get_screen(name="projects/<id>/screens/<screen>")` up to 10 times. I called
`generate_screen_from_text` five times in one session instead; that wasted
quota and is exactly what this rule prevents.

| Tool | What it does | What it does NOT do |
|---|---|---|
| `create_project` | Creates a project. `projectType` includes `TEXT_TO_UI` and `IMAGE_TO_UI`, but the MCP only exposes text generation. | Choosing `IMAGE_TO_UI` does **not** provide a way to send an image through MCP. There is no image-upload parameter on any Stitch tool here. |
| `generate_screen_from_text` | Generates a screen from a **prompt only** (`projectId`, `prompt`, optional `designSystem`, `deviceType`, `modelId`). May take minutes. Do not retry on timeout; poll `get_screen`. | No image input. Cannot consume the owner's reference images. |
| `get_screen` / `list_screens` / `get_project` | Read screens and project state. `get_project` returns `screenInstances` for V2 projects. | V1 `list_screens` can return `{}`; read `outputComponents[].design.screens[]` from the generation call instead. |
| `download_file` | Downloads a screen's `htmlCode` or `screenshot` by the `name` returned on the screen object. | The screenshot is returned as base64 `image`; base64 is not a file path. |
| `edit_screens` / `generate_variants` | Refine an existing screen from a text prompt. | Also text-only. |
| `create_design_system` / `update_design_system` / `apply_design_system` | Define and apply palette, typography, radii and spacing. Use this to pin Stitch to Odyssey's tokens. | Does not read `globals.css` by itself; I must supply the values. |
| `upload_design_md` + `create_design_system_from_design_md` | Upload a base64 DESIGN.md, then create a design system from the returned screen instance. | Requires the screen instance id from `get_project`, not the source screen id. |

**Correction to what I told the owner earlier:** "Stitch's image-to-UI path" is
not reachable through this MCP. With reference images, use Figma's
`upload_assets` to place them, and use Stitch only for a text-described layout
structure whose palette is pinned to our tokens. Do not promise image-to-UI
via Stitch in this environment.

### Figma

- `create_session(fileKey, description)` first; pass the returned `sessionId`
  unchanged to every Figma tool call.
- `create_new_file` needs `fileName`, `planKey`, `editorType`. Get `planKey`
  from `whoami` (one plan: use its key; several: ask).
- `use_figma` runs plain JavaScript with top-level `await` and `return` in the
  Figma Plugin API. It is a write tool: a malformed script can leave broken
  nodes in the file.
- `get_screenshot(nodeId)` and `await node.screenshot()` give visual evidence.
- `html_to_figma` converts HTML into flat Figma layers. Useful for comparing a
  Stitch screen against an editable build, not as the final editable design.
- `upload_assets` returns single-use URLs; POST raw image bytes to place the
  owner's reference images in the file.

## 2. Figma rules I broke (from the skills, not from memory)

Load the skills through the MCP resources before any mutating call:
`skill://figma/figma-use/SKILL.md` and
`skill://figma/figma-generate-design/SKILL.md`. Pass
`skillNames: "resource:figma-use,resource:figma-generate-design"` on every
mutating `use_figma` call.

1. **Nest nodes in their frame.** A node created with `figma.createText()` or
   `createRectangle()` is not in any frame until `parent.appendChild(node)`.
   My first Focus mockup created frames but left their children on the page at
   (0,0), so the two themes drew on top of each other. Always append, then
   return the created node IDs.
2. **Use `figma.createAutoLayout()` for related children.** Stacked, aligned or
   gapped children belong in an auto-layout frame, not absolute x/y. Set
   `layoutSizing*` only after append; `resize()` resets it to `FIXED`.
3. **Colours are 0–1**, e.g. `{r: 0.42, g: 0, b: 1}`. Opacity belongs on the
   paint (`{type:'SOLID', color:{...}, opacity:0.5}`), not in `color`.
4. **Fonts must be loaded before any text mutation**:
   `await figma.loadFontAsync({family, style})`, then mutate, then return the
   node IDs. Use `await figma.listAvailableFontsAsync()` instead of guessing
   `"SemiBold"` vs `"Semi Bold"`.
5. **Page context resets to the first page on every `use_figma` call.** Use
   `await figma.setCurrentPageAsync(page)` once per call. Read-only work should
   return only `id`, `name`, `type` and counts; fetch details by selected ID.
6. **Return all created/mutated node IDs** from every write so the next call can
   reference or clean them up. `console.log()` is invisible; `return` is the
   only output channel. Never call `figma.closePlugin()`.
7. **Validate once, then stop.** One composition screenshot after building, one
   after a visual fix. The most recent passing screenshot is final. Repeating
   unchanged screenshots wastes time.
8. **Design-system discovery first**: `get_libraries`, then batched
   `search_design_system` with one intent per query and the selected library
   keys in `includeLibraryKeys`. Empty local variables do not mean no tokens
   exist; library variables are invisible to `getLocalVariableCollectionsAsync`.
9. **Editable layers only.** A flattened screenshot or full-frame image fill is
   not an acceptable Figma deliverable, even if pixel-perfect. Rebuild
   semantically if the result is mostly raster.

## 3. The workflow to follow next time

### With owner reference images (the current case)

1. Read the images with the file tool. Name the concrete structure: sections,
   control types, alignment, spacing, selected states, what is absent.
2. In the existing Figma file, call `create_session`, then `upload_assets` to
   place the reference images on a clearly named reference page. They stay as
   reference only; never flatten them into the design under construction.
3. Read Odyssey's tokens from `src/app/globals.css`. Use those values, not
   Stitch's palette and not Figma's defaults. The accents are `#6C00FF` violet
   in light mode and `#5af0b3` mint in dark mode.
4. Configure Stitch's design system with those token values
   (`create_design_system` or `update_design_system`), then generate a screen
   with `generate_screen_from_text`. The prompt describes **layout and
   behaviour**, with the image structure as the source of truth, never a new
   visual invention.
5. `download_file` the HTML and screenshot. Read the HTML; extract structure
   (centred selection band, faded neighbours, stepper, chips, spacing). Do not
   copy its colour tokens, fonts or decorative layer.
6. Build the editable layout in Figma with `use_figma` using the rules in §2,
   using the tokens from step 3. Compare against the reference images and the
   Stitch screenshot; fix differences.
7. Only then write application code. Reuse existing Odyssey primitives first;
   every colour comes from `globals.css` through Tailwind tokens.
8. Verify in the running app at 360/390/430 px in light and dark. A green
   `npm run verify` is not evidence that the UI matches the reference.

### Without images

Do not generate a UI from a free-form prompt and call it done. Ask for
references. If the owner explicitly accepts an interpretation, say so in the
briefing and keep the first implementation cheap and reversible.

## 4. Failure ledger from this session

| What happened | Root cause | Rule now |
|---|---|---|
| First Focus sheet was a three-row list, no selection indicator | I invented the "wheel" from memory and never inspected a real picker | §3 steps 1–5 before code |
| Stitch was called but its HTML was used as a loose hint | I downloaded the HTML, then overrode the layout with my own choices | §0 rule 1; §3 step 5 |
| `Market Research/stitch.md` was never read before calling Stitch | I assumed the tool schemas were enough; the guide was already in the repo | Read `stitch.md` first; §1 ID formats and timeout recovery |
| Figma mockup had children floating at (0,0), themes overlapping | Created nodes without `appendChild` to the frame | §2 rule 1 |
| Several `use_figma` scripts failed to parse | Long ad-hoc scripts with inconsistent constructs; no small, checked build | §2 rules 1–7 |
| I told the owner Stitch image-to-UI was available | I assumed a project type implied an MCP upload tool | §1 correction |
| UI was rejected by the owner | No comparison against a reference before shipping | §3 step 8 |

## 5. Definition of done for a UI task

- [ ] Owner reference images inspected and their structure written down.
- [ ] Relevant skills loaded and `create_session` called before Figma edits.
- [ ] Stitch design system pinned to Odyssey tokens; HTML and screenshot read.
- [ ] Editable Figma layout exists with nested, auto-laid-out nodes and returned IDs.
- [ ] Figma screenshot compared with the reference; differences fixed, then stop.
- [ ] Application code reuses existing primitives; no raw hex, no new palette.
- [ ] Browser verified at 360/390/430 px in light and dark; zero console errors.
- [ ] If it still does not look like the reference, say so instead of shipping it.
