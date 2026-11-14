# Hindsight — Agent Memory (bare metal, OpenAI-compatible LLM)

Persistent agent memory running locally, using an **OpenAI-compatible endpoint**
(`https://coarena.ai/api/v1`, model `deepseek-v4-1-flash-1017`) as the LLM.
The provider is set to `openai`, which is Hindsight's name for "any OpenAI-
compatible API" — the actual destination is chosen by `HINDSIGHT_API_LLM_BASE_URL`.

## What runs where

| Piece | Detail |
|---|---|
| Server | **one** `hindsight-api` process on `http://127.0.0.1:8888` — REST + MCP |
| MCP | `http://127.0.0.1:8888/mcp/global-memory/` (single-bank mode), consumed by OpenCode as a **remote** MCP server |
| Database | embedded PostgreSQL (pg0 instance `hindsight-mcp`) + pgvector |
| LLM | OpenAI-compatible: `deepseek-v4-1-flash-1017` at `https://coarena.ai/api/v1` |
| Vectors | **local** `BAAI/bge-small-en-v1.5` via sentence-transformers |
| Python | 3.11 (`hindsight-all` 0.10.2) |

There is exactly one memory process and one store. MCP must **not** be run as a
`stdio` server any more (see "Why the MCP server is remote" below).

Vectorisation is local via `BAAI/bge-small-en-v1.5`, keeping memory retrieval fast and private while delegating reasoning and entity extraction to the LLM endpoint.

## Files

| Path | Purpose |
|---|---|
| `c:\PROJECTS\.env` | server config + LLM API key (**git-ignored**) |
| `c:\PROJECTS\scripts\hindsight.ps1` | `up` / `down` / `restart` / `status` / `logs` for the server |
| `c:\PROJECTS\scripts\hindsight-run.cmd` | foreground runner used by the logon task |
| `c:\PROJECTS\scripts\run-hidden.vbs` | silent WScript launcher to prevent console window flicker/snapping |
| Windows task **Hindsight Memory Server** | starts the server at logon (no manual start needed) |
| Windows task **Hindsight Watchdog** | runs `hindsight.ps1 up` every 5 min; restarts a dead server |
| `~/.config/opencode/opencode.jsonc` | OpenCode MCP entry (remote URL, no secret) |
| `c:\PROJECTS\test_hindsight.py` | end-to-end retain/recall check |
| `c:\PROJECTS\run-reliability.ps1` | runs the test 3× to catch flakiness |
| `c:\PROJECTS\.venv` | workspace venv (git-ignored) |
| `c:\PROJECTS\hindsight-server.log` | server stdout (git-ignored) |

## Starting the server

Normally you do nothing: the scheduled task **Hindsight Memory Server** starts
`scripts\hindsight-run.cmd` at logon and the task stays running for the life of
the server. A second task, **Hindsight Watchdog**, runs `hindsight.ps1 up` every
five minutes; `up` is idempotent, so a healthy server is only health-checked and
never duplicated. Together they make the server self-healing.

Check it with:

```powershell
powershell -ExecutionPolicy Bypass -File C:\PROJECTS\scripts\hindsight.ps1 status
```

Manual control (after editing `.env`, or if the task was stopped):

```powershell
powershell -ExecutionPolicy Bypass -File C:\PROJECTS\scripts\hindsight.ps1 up
```

`up` is safe to run at any time and waits for a real MCP `initialize` handshake
before reporting success, so a green result means OpenCode will actually connect.
`status` / `logs` / `down` / `restart` work the same way. A **cold** start takes
~90s (embedded PostgreSQL + embedding model + reranker); a warm one is seconds.

### Why `/health` is not a readiness check

`/health` answers as soon as FastAPI is listening, but the MCP layer is mounted
separately and is what OpenCode talks to. A server can therefore be "healthy"
while MCP still refuses connections. `hindsight.ps1` posts a JSON-RPC
`initialize` to `/mcp/global-memory/` and requires a `result` in the body; do the
same in any hand-written probe.

### Startup failure solved 2026-11-11

The MCP server used to report `✗ hindsight failed: ECONNREFUSED` on every
OpenCode start. Three separate causes, all fixed:

| Cause | Fix |
|---|---|
| Task setting `IdleSettings.StopOnIdleEnd` was `True`, so Windows killed the server when the machine went idle, and `RestartCount` was `0` | `StopOnIdleEnd=False`, `RestartCount=3` / `PT1M` |
| Cold boot measures **~89s**; OpenCode's `mcp.timeout.startup` was `60000`ms, so it gave up mid-boot | raised to `180000`, catalog to `120000` |
| A stray `python -m hindsight_stdio` process (launched by Antigravity's `agy.exe`) competed over the same pg0 data directory | killed; OpenCode must use the remote URL, never stdio |
| Scheduled tasks launching `powershell.exe`/`cmd.exe` directly flashed console windows every 5 minutes | Tasks now run via `wscript.exe //B //Nologo scripts\run-hidden.vbs`, eliminating window creation entirely |

The `StopOnIdleEnd` setting is the reason the failure looked permanent rather
than random: the server was being killed deliberately by the scheduler, then
never brought back.

Manual equivalent:

`hindsight-api` loads `.env` from the **process working directory**, so it must
be launched from `c:\PROJECTS`. It also crashes on Windows if stdout uses the
default cp1252 codec (its ASCII-art banner raises `UnicodeEncodeError`), so
`PYTHONIOENCODING=utf-8` is required:

```powershell
cd c:\PROJECTS
$env:PYTHONIOENCODING='utf-8'
$env:PYTHONUTF8='1'
hindsight-api
```

Verify:

```powershell
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8888/health
```

## Why the MCP server is remote (not `stdio`)

Until 2026-11-10 OpenCode launched `python -m hindsight_stdio` per directory. That
is the wrong shape for this engine:

- every connection boots a full `MemoryEngine` — embedded Postgres, the
  cross-encoder reranker and the embedding model — measured at **12s warm,
  20s+ cold**, against OpenCode's MCP `startup` timeout;
- OpenCode runs one connection per open directory and reconnects on every config
  reload, so several engines raced over the same pg0 data directory. Contended
  starts blew past the timeout and surfaced as
  `✗ hindsight  failed: Request timed out`;
- it used `pg0://hindsight-mcp` while `hindsight-api` used `pg0://hindsight`, so
  the agent memory and the REST API saw **different databases**.

Now OpenCode talks to the long-lived server instead — connect takes ~0.3s:

```jsonc
// ~/.config/opencode/opencode.jsonc
"hindsight": {
  "type": "remote",
  "url": "http://127.0.0.1:8888/mcp/global-memory/"
}
```

Consequence: the server must be running. It starts at logon via the
**Hindsight Memory Server** task; `scripts/hindsight.ps1 up` starts it by hand if
needed, and `opencode mcp list` shows `hindsight  connected` once it is up.

## Running the test

```powershell
cd c:\PROJECTS
.\.venv\Scripts\python.exe test_hindsight.py
```

Each run creates a throwaway bank with a unique marker, retains it, waits for an
LLM-derived `observation`, then deletes the bank.

> **Why it waits for `observation`, not just the fact.** Recall can return the raw
> stored fact (`type='world'`) within milliseconds of `retain()`. A test that
> stops there passes *before the model has even answered*, which proves nothing
> about Dahl. `type='observation'` is written by the consolidation worker only
> after the LLM extracts entities and relationships (~7-20s), so that is what the
> test asserts on.
>
> Run three times to check for flakiness:
>
> ```powershell
> powershell -ExecutionPolicy Bypass -File .\run-reliability.ps1
> ```

## Interpreting failures

| Symptom | Cause |
|---|---|
| `Unresolved import` on `from hindsight import ...` | IDE is on Python 3.13; Hindsight is on 3.11. Use `c:\PROJECTS\.venv`. |
| `UnicodeEncodeError: 'charmap' codec` | `PYTHONIOENCODING=utf-8` not set |
| `✗ hindsight  failed: Request timed out` in `opencode mcp list` | server is down (`hindsight.ps1 status`) — it is now a remote MCP endpoint, so it cannot self-start |
| `✗ hindsight failed: ECONNREFUSED` at OpenCode start, server up | was the 60s startup timeout vs an ~89s cold boot; now 180s (see "Startup failure solved") |
| Server dies whenever the PC idles | task `StopOnIdleEnd`; must be `False` (see "Startup failure solved") |
| Two engines fighting over pg0 | a stray `python -m hindsight_stdio` process; kill it, OpenCode must use the remote URL |
| Test FAILs, log shows `429` | provider quota/throttling — see below |
| Test FAILs, raw fact stored but no observation | extraction did not complete; check the log for `401`/`404`/`429` |
| `401 Unauthorized` in the log | wrong or stale `HINDSIGHT_API_LLM_API_KEY`, or a stray space after the `=` |
| `404 model not found` in the log | `HINDSIGHT_API_LLM_MODEL` is not a valid ID for that endpoint — list them with `GET {BASE_URL}/models` |
| `Port 8888 already in use` | an old `hindsight-embed`/`hindsight-api` process still holds it |

## Changing the LLM provider

`HINDSIGHT_API_LLM_PROVIDER` accepts `openai` for *any* OpenAI-compatible API.
To point it somewhere new, set these four in `.env` and restart:

```
HINDSIGHT_API_LLM_PROVIDER=openai
HINDSIGHT_API_LLM_BASE_URL=https://your-endpoint/v1
HINDSIGHT_API_LLM_API_KEY=...
HINDSIGHT_API_LLM_MODEL=...
```

Values must have no quotes and no trailing spaces — they are read literally, and
a stray space produces a `401`. Confirm the model ID first; a wrong one gives
`404` only at call time, not at startup:

```powershell
curl.exe -H "Authorization: Bearer $key" https://your-endpoint/v1/models
```

Restart with `scripts\hindsight.ps1 restart`, then run `test_hindsight.py`. A
green `/health` does **not** prove the LLM works — it only checks the server. The
test asserts on an `observation` fact, which is written only after the model
performs entity extraction, so it is the real end-to-end signal.

Watch the response's `model` field, not just the status code. Some gateways
return `200` with empty `content` for an unknown model, so a bare status check
proves nothing; assert on actual reply text, and confirm the echoed `model`
matches what you asked for. Aliases are also common — this endpoint resolves
`deepseek-v4p1-flash-1017` to `deepseek-v4-1-flash-1017`, so both spellings
work and the canonical form is the one echoed back.

Native providers (`gemini`, `anthropic`, `groq`, `deepseek`, `ollama`, ...) also
work and skip the OpenAI compatibility layer; they are listed in
`hindsight_api/engine/llm_wrapper.py` (`valid_providers`).

## Provider quota notes

Quota problems only affect *derived* facts. `retain` still stores raw `world`
facts and `recall`/`list_memories` still return them, so the MCP tools keep
working while consolidation retries.

## Previous Limitation Resolved: Dahl HTTP 429

Previously, Dahl intermittently rejected requests with:
```
429 {'code': 'model_concurrency',
     'message': 'This model is at concurrency capacity.
                 Signed-in and paid accounts are admitted first.'}
Fact extraction failed: 1/1 chunks failed
```
This caused fact extraction to die, resulting in memories being saved as raw text without observations.

**Resolution:** Moved off Dahl. The stack ran on Gemini (`HINDSIGHT_API_LLM_PROVIDER=gemini`)
from 2026-11-10 until 2026-11-11, then moved to an OpenAI-compatible endpoint at
`coarena.ai` (`HINDSIGHT_API_LLM_PROVIDER=openai` + `HINDSIGHT_API_LLM_BASE_URL`).
Both avoid the Dahl concurrency wall and honour strict JSON-schema output.

## Using it from code

```python
from hindsight import HindsightClient

client = HindsightClient(base_url="http://localhost:8888")
client.create_bank(bank_id="my-agent", background="What this agent is for")
client.retain(bank_id="my-agent", content="User prefers Python for data analysis")
print(client.recall(bank_id="my-agent", query="What language do they prefer?"))
client.close()
```

`client.close()` matters — the client holds an aiohttp session, and leaking it
prints an "Unclosed client session" traceback that looks like a crash.

## Security

- The server binds `127.0.0.1` and has **no authentication**. Do not expose it.
- `.env` holds a live API key. It is git-ignored at the repo root, along with
  `.venv/`, `.vscode/` and the server logs.
- The MCP entry in `opencode.jsonc` is now just a URL — the API key is not
  duplicated into the OpenCode config.
- Rotate any key that has appeared in plaintext in chat history or a shared file.
  `~/.config/opencode/opencode.jsonc` still contains inline provider keys —
  move those to `opencode auth` if this machine is ever shared.
