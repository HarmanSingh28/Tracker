#!/usr/bin/env node
/**
 * context-size.js -- size report for Market Research/context.md, against its token budget.
 *
 * The file is read at the start of every session, so it carries a hard budget
 * (AGENTS.md rule 29): 30,000 tokens. Section 9 is the only section that grows,
 * and it is compressed by age, not on demand -- see context.md section 0.4.
 *
 *   node scripts/context-size.js          report + exit 1 when over budget
 *
 * Token count is a deliberately conservative estimate: ceil(chars / 3.5).
 * Measured against cl100k_base on this file: 50,944 estimated vs 45,383 real for
 * the pre-compression version, and 16,296 vs 15,986 after compression. Overstating
 * is the safe direction for a ceiling; markdown-heavy text defeats the usual /4.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CTX = path.join(ROOT, 'Market Research', 'context.md');
const BUDGET = 30000;
const WARN = Math.round(BUDGET * 0.93);

const tokens = (text) => Math.ceil(text.length / 3.5);
const fmt = (n) => n.toLocaleString('en-US');

const src = fs.readFileSync(CTX, 'utf8');
const total = tokens(src);

// Split on top-level headings, keeping each heading with its body.
const chunks = src.split(/^(?=## )/m);

const rows = [];
let logSection = '';
for (const chunk of chunks) {
  const title = (chunk.match(/^## .*/) || ['(front matter)'])[0].replace(/^## /, '');
  rows.push({ title, tokens: tokens(chunk) });
  if (/^## 9\./.test(chunk)) logSection = chunk;
}

// Section 9 entries: '### YYYY-MM-DD -- title', newest first in the file.
const entries = [];
if (logSection) {
  // The one-line ledger is not a session entry; exclude it from entry measurements.
  const ledgerCut = logSection.search(/^\*\*Older sessions/m);
  if (ledgerCut >= 0) logSection = logSection.slice(0, ledgerCut);
  const parts = logSection.split(/^(?=### \d{4}-\d{2}-\d{2})/m).slice(1);
  for (const part of parts) {
    const head = (part.match(/^### .*/) || [''])[0].replace(/^### /, '');
    entries.push({ head, tokens: tokens(part) });
  }
}

const over = total - BUDGET;
const status = total > BUDGET ? 'OVER' : total >= WARN ? 'NEAR' : 'ok';

console.log(`context.md: ${fmt(total)} tokens (conservative estimate, chars/3.5)   budget ${fmt(BUDGET)}`);
console.log(
  status === 'OVER'
    ? `status: OVER by ${fmt(over)} -- compress before committing (context.md section 0.4)`
    : status === 'NEAR'
      ? `status: ${fmt(WARN)}+ -- next session-log entry will breach the budget`
      : `status: ${fmt(BUDGET - total)} tokens of headroom`
);
console.log(
  `lines ${fmt(src.split('\n').length)}   words ${fmt(src.split(/\s+/).filter(Boolean).length)}   ` +
    `chars ${fmt(src.length)}   section-9 entries ${entries.length}`
);
console.log('');

const width = Math.max(...rows.map((r) => r.title.length), 12);
console.log('section'.padEnd(width) + '  tokens   share');
for (const r of rows) {
  const share = ((r.tokens / total) * 100).toFixed(0).padStart(3);
  console.log(r.title.padEnd(width) + '  ' + fmt(r.tokens).padStart(7) + '   ' + share + '%');
}

if (entries.length) {
  const big = entries.filter((e) => e.tokens > 400).slice(0, 12);
  console.log('');
  console.log(`section-9 entries over 400 tokens (${big.length} shown, oldest are the eviction queue):`);
  for (const e of big) console.log('  ' + fmt(e.tokens).padStart(6) + '  ' + e.head.slice(0, 90));
}

process.exit(total > BUDGET ? 1 : 0);
