# .mcp-servers - dedicated OpenCode MCP install

OpenCode's `playwright`, `rea`, and `prompts-chat` MCP servers run from this
folder (or via scripts in it), launched as local `node` processes. This makes
them independent of:

- `npx` (slow ~5-10s startup, caused "Request timed out" on Windows)
- the npm global folder (`%APPDATA%\npm\node_modules`), which node/npm
  reinstalls and version switches wipe
- accidental package updates breaking behavior mid-project

At `2026-10-29`, versions are pinned in `package.json`: `@playwright/mcp@0.0.83`,
`rea-agents@6.5.0`.

**2026-12-10 security update:** `rea-agents@7.1.0` and `shadcn@4.24.1` pinned;
`@magicuidesign/mcp` removed (unused, unfixable transitive zod). rea 7.x
requires Node `^22.23.4 || ^24.22.1 || >=26.12.1` — update Node before the rea
handshake in `reinstall.cmd` will pass. Three moderate minimatch alerts remain
inside rea-agents' bundled frida dependency tree; no consumer-side fix exists
(rea ships that tree in its tarball).

## Config

`~/.config/opencode/opencode.jsonc` is the single OpenCode config. Its
`mcp.servers.*` entries point `node` at local entry scripts:

- playwright: `node_modules/@playwright/mcp/cli.js`
- rea: `node_modules/rea-agents/scripts/rea.mjs --mcp` (the `--mcp` global flag
  starts REA's stdio server; bare `mcp` is a management command that just
  prints usage - that mistake is how the timeout bug started)
- prompts-chat: `prompts-chat-proxy.mjs` - a local stdio proxy in front of the
  remote `https://prompts.chat/api/mcp` endpoint. It adds request timeouts,
  retries with backoff for transient/429/5xx failures, request spacing to
  respect the service's cooldown (~28s), and in-memory caching for read calls
  (`search_*`, `get_*`, `list_*`). This replaces the previous direct `remote`
  config, which failed frequently under rate limits and transient network issues.

`fleet` is a separate server; it stays a plain script.

## If it breaks

Run `reinstall.cmd` in this folder. It reinstalls the pinned versions from
`package.json`, verifies the MCP `initialize` handshakes, and tells you what to
sanity check next (`opencode mcp list` -> all "connected").

## Upgrading

1. Bump the version in `package.json` (playwright tracks an alpha `0.0.x` line)
2. `npm install --no-audit --no-fund`
3. Run the handshake commands from `reinstall.cmd`, or just `opencode mcp list`
