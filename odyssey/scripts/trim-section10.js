#!/usr/bin/env node
// One-time: replace the §10 append-only ledger with a single live entry + pointer.
// The old entries remain in git history (this file is tracked; see `git log -L`).
'use strict';
const fs = require('fs');
const p = require('path').join(__dirname, '..', 'Market Research', 'context.md');
const t = fs.readFileSync(p, 'utf8').split('\n');

const s = t.findIndex((l) => l.startsWith('## §10'));
if (s < 0) { console.error('§10 heading not found'); process.exit(1); }
const head = t.slice(0, s);

// The live entry: the newest one, updated to name its commit.
const liveSrc = t.find((l) => l.startsWith('- **2026-11-09 (workflow restructure, this commit):** '));
if (!liveSrc) { console.error('live entry not found'); process.exit(1); }
const live = liveSrc.replace(
  '- **2026-11-09 (workflow restructure, this commit):** ',
  '- **2026-11-09 (workflow restructure, committed as `ac4bb02`):** '
);

const fresh = [
  '## §10 Git + task state (the ONE live entry — overwrite it, never append)',
  '',
  '> This section holds exactly ONE current-state entry: HEAD, working tree, next feature.',
  '> Overwrite it every session; do NOT append history here. Commit history lives in',
  '> `git log` (every commit already carries its plan + context write-back), and durable',
  '> learnings live in §9 and Hindsight. Anything worth keeping belongs in §9, not here.',
  '',
  live,
  '',
  '- **Working tree:** clean apart from the owner\u2019s own noise (two `.gitignore` edits, `android/.idea/caches/deviceStreaming.xml`, untracked screenshots, `fleet/`, `verify/`) \u2014 leave it alone. Nothing pushed; HEAD is ahead of origin.',
  '- **Next feature:** `node scripts/plan.js next` \u2014 `BUG-19` (PARTIAL): its native half is packaged in 1.3.7 but still needs device verification (switch off \u2192 close \u2192 reopen \u2192 master switch must stay OFF). Open after it: `HD8`\u2013`HD12`, `HD15`, `D3`/`D5`/`D8`, `E2`/`E4`/`E5`/`E7`\u2013`E13`. Standing recommendation: the Phase 1 performance audit (`PERF`) as next investigative work.',
  '',
];

fs.writeFileSync(p, head.concat(fresh).join('\n'), 'utf8');
console.log('§10 rewritten:', head.length + fresh.length, 'lines total');
