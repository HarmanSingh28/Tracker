---
name: prompts-chat-habit-coach
description: Find and use habit/productivity coaching prompts from prompts.chat. Use when building Phase 7 AI features or writing habit coaching copy.
metadata:
  trigger: "AI Phase 7, habit coaching, motivation framing, streak recovery, behavior change prompts"
  author: odyssey team
---

# prompts.chat - Habit Coaching Prompts Guide

> **Superseded (2026-12-01).** The `prompts-chat` MCP server was removed on
> purpose. Do not call it. This skill is kept only as history; binding tool
> policy is `C:\Users\harma\.config\opencode\prompts\mcp-ui-playbook.md` §0.

## Always Do This First

**Search before writing any AI coaching prompt from scratch.** prompts.chat has 10,000+ tested prompts — find one that's close and adapt it rather than inventing one.

```javascript
// In execute block:
const result = await tools["prompts-chat"].search_prompts({ query: "your topic", limit: 10 });
// Then retrieve:
const full = await tools["prompts-chat"].get_prompt({ id: result.prompts[0].id });
```

**Rate limit: ~28 seconds between calls.** Search once, cache the result.

## Key Search Queries for Odyssey

| Feature need | Search query |
|---|---|
| Habit formation | `habit`, `routine`, `daily practice` |
| Motivation on setback | `setback`, `failure recovery`, `resilience` |
| Streak preservation | `streak`, `consistency`, `identity` |
| Goal coaching | `goal setting`, `milestone`, `achievement` |
| Progress celebration | `celebration`, `win`, `progress` |
| AI coaching persona | `coach`, `mentor`, `guide` |
| Behavioral psychology | `behavior change`, `habit loop`, `cue routine reward` |

## Phase 7 Prompt Workflow

When building AI-1 through AI-23:

1. **Search prompts.chat first:**
   ```
   execute(async () => {
     const r = await tools["prompts-chat"].search_prompts({ query: "habit formation psychology", limit: 10 });
     return r.prompts?.slice(0,3).map(p => ({ id: p.id, title: p.title }));
   })
   ```

2. **Retrieve and adapt** the best match using `get_prompt`

3. **Apply stop-slop rules** to the adapted text (active voice, no filler, varied rhythm)

4. **Store in Hindsight** once finalized, with full context

## Important Notes

- `search_prompts` returns 0 results for some queries — try broader terms
- `get_prompt` may have schema validation errors from the server — if it fails, the prompt content is not retrievable via MCP; browse https://prompts.chat directly as fallback
- For save/write operations you need an API key from prompts.chat/settings
- Use `search_skills` and `search_bots` for multi-file skill bundles and persona templates
