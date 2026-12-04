> **Superseded (2026-12-01).** The `prompts-chat` MCP server was removed on
> purpose. Do not call it. This file is kept only as history. The binding tool
> policy is `C:\Users\harma\.config\opencode\prompts\mcp-ui-playbook.md` §0.

# AI Toolkit Guide

> What this is: a working reference for the AI tools installed in this environment.
> Updated: 2026-11-10.

---

## Tool Index

| Tool | Status | Purpose |
|---|---|---|
| `prompts.chat` MCP | ✅ Connected | 10,000+ curated AI prompts accessed as MCP tools |
| `stop-slop` skill | ✅ Installed | Removes AI writing patterns from prose |
| Elephant Goldfish (EGM) | 📋 Claude Code only | Plan with Elephant, stress-test with Goldfish |
| UI UX Pro Max | 📋 Claude Code only | Design system guidance for UI work |
| MiroFish | 📋 External | Product simulation (mirofish.my) |

---

## 1. prompts.chat — 10,000+ Free Prompts as MCP Tools

**Status:** ✅ Connected as `prompts-chat` MCP server.

**What it does:** A free, open-source prompt library with 10,000+ prompts covering writing, coding, research, and more — accessible as native MCP tools inside this OpenCode session.

**Available tools** (in `execute` under `tools["prompts-chat"]`):

```javascript
// Search
tools["prompts-chat"].search_prompts({ query: "text", limit: 10 })
tools["prompts-chat"].search_skills({ query: "text", limit: 10 })
tools["prompts-chat"].search_bots({ query: "text", limit: 10 })

// Retrieve
tools["prompts-chat"].get_prompt({ id: "cmw7ifbhh0001l807god08d9e" })
tools["prompts-chat"].get_skill({ id: "..." })
tools["prompts-chat"].get_bot({ id: "..." })

// Teams (bot hand-offs)
tools["prompts-chat"].list_teams({})
tools["prompts-chat"].get_team({ id: "..." })
```

**Rate limit:** ~28 seconds between calls. Pace your queries.

---

### How to Use for Odyssey

#### Before building any Phase 7 AI feature:

```javascript
// Search for relevant habit/productivity coaching prompts
const result = await tools["prompts-chat"].search_prompts({ query: "habit formation", limit: 10 });
// Then retrieve the full prompt:
const prompt = await tools["prompts-chat"].get_prompt({ id: result.prompts[0].id });
```

**Key searches for Odyssey:**

| What you need | Search query |
|---|---|
| Habit coaching | `habit`, `daily routine`, `behavior`, `goal setting` |
| Motivation framing | `motivation`, `encouragement`, `positive psychology` |
| Productivity | `focus`, `deep work`, `pomodoro`, `time management` |
| Streak recovery | `failure recovery`, `setback`, `resilience` |
| Progress framing | `progress tracking`, `milestone`, `celebration` |
| AI persona | `coach`, `assistant`, `mentor` |

**Example — retrieving a habit coaching prompt:**

```
execute(async () => {
  const result = await tools["prompts-chat"].search_prompts({ query: "habit", limit: 5 });
  if (result.prompts.length > 0) {
    const full = await tools["prompts-chat"].get_prompt({ id: result.prompts[0].id });
    return full;
  }
})
```

**Using prompts in code:** The prompt content goes into your AI feature's system prompt or user-facing text. Pass `${variable}` placeholders via `get_prompt`'s `variables` argument.

#### For Miro/Mirror Fish product validation (Phase 3+):

```javascript
// Browse available bot teams
const teams = await tools["prompts-chat"].list_teams({});
```

---

## 2. stop-slop — Remove AI Writing Patterns

**Status:** ✅ Installed at `C:\Users\harma\.agents\skills\stop-slop`.

**What it does:** Eliminates predictable AI writing patterns (purple gradients, glowing buttons, generic phrasing, formulaic structures) from prose and UI copy. Originally a Claude Code skill, now available here too.

**Trigger phrase (for agents):** Any time the model is drafting, editing, or reviewing text — invoke the skill by naming it.

**Core rules (from SKILL.md):**

1. Cut filler phrases — no throat-clearing openers, emphasis crutches, adverbs
2. Break formulaic structures — no binary contrasts, negative listings, dramatic fragmentation
3. Use active voice — every sentence needs a human subject doing something
4. Be specific — no vague declaratives, name the specific thing
5. Put the reader in the room — "you" beats "people", specifics beat abstractions
6. Vary rhythm — mix sentence lengths, end paragraphs differently
7. Trust readers — state facts directly, skip softening
8. Cut quotables — if it sounds like a pull-quote, rewrite it

**Quick checks before delivering any prose:**
- Any adverbs? Kill them.
- Any passive voice? Find the actor, make them the subject.
- Sentence starts with a Wh- word? Restructure it.
- "Here's what/this/that" throat-clearing? Cut to the point.
- Any "not X, it's Y" contrasts? State Y directly.
- Three consecutive sentences match length? Break one.
- Em-dash anywhere? Remove it.

**How to invoke in this session:**

When drafting reports, feature briefs, or user-facing copy, the agent will automatically reference this skill's rules. You can also prompt directly:

> "Apply stop-slop rules to this copy: [paste text]"

**Integration:** The `stop-slop` skill is loaded into the system automatically. The model references it during text generation and editing.

---

## 3. Elephant Goldfish Model (EGM)

**Status:** 📋 Available for Claude Code/Codex/Antigravity — not directly accessible here.

**What it does:** Google's two-agent plugin where:
- **Elephant** plans features (has good memory, considers long-term consequences)
- **Goldfish** stress-tests the plan (forgets things quickly, approaches it fresh, finds edge cases)

**Why it's valuable for Odyssey:** Every shipped bug (BUG-5 streak arithmetic, BUG-12 category data loss, BUG-15 timer sprawl) was found by humans after the fact. EGM would have caught them at planning stage.

**Install (Claude Code):**
```
claude plugin marketplace add google/elephant-goldfish-model
claude plugin install egm@egm
```

**Usage:**
```
/egm-review design_draft.md
```

**Workflow for Odyssey:**
1. Before building a feature, write a brief design doc
2. Run `/egm-review` on it
3. Elephant identifies gaps, Goldfish tries to break assumptions
4. Fix the plan before writing any code

**When to use:**
- Phase 3 shop economy features (ECON-1, ECON-2)
- Phase 4 social features (H1–H7)
- Any Phase 7 AI feature (AI-1 through AI-23)

---

## 4. UI UX Pro Max

**Status:** 📋 Available for Claude Code/Codex — not directly accessible here.

**What it does:** Design intelligence skill that gives the AI agent searchable knowledge about UI styles, colour palettes, typography, component patterns, and layout conventions. Generates complete design systems from a description.

**Install (Claude Code):**
```
npx skills add https://github.com/nextlevelbuilder/ui-ux-pro-max-skill --skill ui-ux-pro-max
```

Or from marketplace:
```
/plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill
/plugin install ui-ux-pro-max@ui-ux-pro-max-skill
```

**Workflow for Odyssey UI work:**

Before designing a new screen or component:

1. Generate a design system reference:
   ```
   python3 "${CLAUDE_PLUGIN_ROOT}/.claude/skills/ui-ux-pro-max/scripts/search.py" "mobile habit tracker minimal" --design-system -p "Odyssey"
   ```

2. Supplement with domain-specific guidance:
   ```
   python3 .../search.py "keyboard focus modal" --domain ux
   ```

3. Get stack guidelines:
   ```
   python3 .../search.py "suspense streaming bundle" --stack nextjs
   ```

**For Odyssey specifically:**
- `--design-system -p "Odyssey"` — generates violet+mint mobile-first design tokens
- `--domain ux` — component-level UX patterns
- `--stack nextjs` — Next.js 16 App Router conventions

**When to use:**
- Before building new screens (Phase 2 C/E/F series)
- Before Phase 3 avatar/shop customization (F1–F11)
- Any time the UI needs a design refresh

---

## 5. MiroFish (Mirror Fish)

**Status:** 📋 Self-hosted at [mirofish.my](https://mirofish.my) — requires separate deployment.

**What it does:** Simulates thousands of AI customers/personas to predict how product features will land before you build them. Spawns autonomous agents with unique personalities, memories, and social connections in a simulated world.

**Use for Odyssey:**
- Validate Phase 3 shop features before building (diamond pricing, streak-freeze, XP boosts)
- Test Phase 4 social features (H1–H7) — simulated user reactions
- Predict user adoption friction for AI coaching features (Phase 7)

**Workflow:**
1. Deploy at [mirofish.my](https://mirofish.my) or self-host from [GitHub](https://github.com/666ghj/MiroFish)
2. Upload Odyssey's feature specs as seed material
3. Run multi-agent simulation
4. Review prediction report for friction points and adoption barriers

**Not integrated into this agent workflow** — use it separately when preparing for Phase 3–4.

---

## Quick Reference — When to Use What

| Situation | Tool |
|---|---|
| Need a proven prompt for habit coaching AI | `prompts-chat` MCP → `search_prompts` |
| Writing UI copy that sounds human | `stop-slop` skill |
| Planning a complex feature, want a second opinion | Elephant Goldfish (Claude Code) |
| Designing a new screen, need design guidance | UI UX Pro Max (Claude Code) |
| Validating shop/social feature before building | MiroFish (mirofish.my) |

---

## Usage Examples

### Example 1: Finding a habit coaching prompt for AI-3 (streak recovery)

```
execute(async () => {
  // Search for behavior/coaching prompts
  const result = await tools["prompts-chat"].search_prompts({ 
    query: "motivation setback recovery", 
    limit: 10 
  });
  
  // Get full prompt content
  const full = await tools["prompts-chat"].get_prompt({ 
    id: result.prompts[0].id,
    variables: { userStreak: 5, lostDays: 2 }
  });
  
  return full;
})
```

### Example 2: Applying stop-slop to a feature brief

Before writing any feature brief or session log, the agent will naturally apply stop-slop rules:
- Active voice, not passive
- Specific facts, not vague declarations
- Varied sentence rhythm
- No AI formulaic structures

### Example 3: Using prompts-chat for skill discovery

```
execute(async () => {
  // Get a skill by ID (discover IDs via search_skills)
  const skill = await tools["prompts-chat"].get_skill({ id: "skill-id-here" });
  return skill;
})
```

---

## Rate Limits and Notes

- **prompts.chat**: ~28 second cooldown between calls. Cache results rather than re-searching.
- **stop-slop**: Always active when drafting text — no rate limit.
- **EGM / UI UX Pro Max**: Require Claude Code — run those sessions separately, copy the output back here.
- **MiroFish**: Independent web tool — results are copied manually.

---

## Installed Location Reference

```
prompts-chat MCP:   OpenCode MCP config (connected)
stop-slop skill:    C:\Users\harma\.agents\skills\stop-slop\
EGM:                Claude Code plugin (not this env)
UI UX Pro Max:      Claude Code skill (not this env)
MiroFish:           https://mirofish.my / self-hosted
```

---

## Broader Toolkit Catalog (Reference)

General-purpose tools and libraries noted for web/AI work (not all installed in this environment). Merged here from the earlier Market Research toolkit note to keep one reference.

### UI foundation and components
- **Shadcn, Base UI, Radix:** accessible primitives (buttons, dialogs, dropdowns, keyboard/focus behavior).
- **Specialist libraries:** Sonner (toasts), Vaul (mobile drawers), cmdk/Command menu, Number Flow (numeric animations).
- **Component suites:** Beautiful UI, Rare UI, Magic UI, Aceternity, 21st.dev (animated/3D/AI interface patterns).
- **Framer Motion:** React animation.

### Design systems and aesthetics
- **UI UX Pro Max:** styling/layout guidance (see section 4).
- **Awwwards MCP:** extract design DNA/palettes from reference sites.
- **Reverse-engineered design systems:** reference style files inspired by major brands.
- **Unslop:** clean up generic AI aesthetics into more deliberate design.

### Video and motion
- **Prompt Motion:** motion graphics prompt/animation gallery.
- **HyperFrames:** motion graphics/video export.
- **Collage B-roll, One Take, Lemo Opus Car:** specialized video/B-roll/cinematic generators.
- **Brag, Open Montage:** broader AI video production workflows.
- **Openverse:** free sound/music library.

### Coding agents and developer repos
- **OpenCode, Elephant Goldfish (EGM), prompts.chat, UI UX Pro Max** are covered above where relevant to Odyssey.
- **Voice Studio (ElevenLabs):** local voice generation/cloning experiments.
- **Open SEO:** keyword/backlink/site audit alternative.
- **Opus Bot, Replicat, Roast Room, MiroFish:** agent/team and product-simulation tools (evaluate before adopting).

### Web scraping and data extraction
- **ScrapeGraphAI, Agent Reach, Scrapling/Scrappling MCP:** prompt-based or stealth scraping/data extraction (check terms, robots, and legal/policy constraints before use).

### ML and model training
- **Soup:** lower-memory fine-tuning experiments on consumer GPUs.
