#!/usr/bin/env node
/**
 * One-time repair: fix mojibake in the markdown docs (context.md, context-log.md).
 *
 * The corruption is UTF-8 text that was decoded as Windows-1252 and re-encoded
 * (in places twice). Repair = map each corrupted run's characters back to their
 * original bytes (cp1252 reverse table + latin1 range), decode as UTF-8, and
 * repeat until the run stops improving. A run is only replaced when the result
 * decodes cleanly (no U+FFFD, no control chars) so correct characters are never
 * touched. Reports any run it could not repair.
 *
 *   node scripts/fix-mojibake.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FILES = [
  path.join(ROOT, 'Market Research', 'context.md'),
  path.join(ROOT, 'Market Research', 'context-log.md'),
];

// Characters that can result from decoding UTF-8 bytes as cp1252/latin1.
const RUN_RE = /[\u0080-\u00FF\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018-\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178\uFFFD]+/g;

// cp1252's 0x80-0x9F map to punctuation, not latin1 control chars.
const CP1252_HI = {
  '\u20AC': 0x80, '\u201A': 0x82, '\u0192': 0x83, '\u201E': 0x84,
  '\u2026': 0x85, '\u2020': 0x86, '\u2021': 0x87, '\u02C6': 0x88,
  '\u2030': 0x89, '\u0160': 0x8A, '\u2039': 0x8B, '\u0152': 0x8C,
  '\u017D': 0x8E, '\u2018': 0x91, '\u2019': 0x92, '\u201C': 0x93,
  '\u201D': 0x94, '\u2022': 0x95, '\u2013': 0x96, '\u2014': 0x97,
  '\u02DC': 0x98, '\u2122': 0x99, '\u0161': 0x9A, '\u203A': 0x9B,
  '\u0153': 0x9C, '\u017E': 0x9E, '\u0178': 0x9F,
};

function toOriginalBytes(run) {
  const bytes = [];
  for (const ch of run) {
    const code = ch.codePointAt(0);
    if (CP1252_HI[ch] !== undefined) bytes.push(CP1252_HI[ch]);
    else if (code <= 0xFF) bytes.push(code);
    else return null; // char outside the encoding's reach -> not repairable
  }
  return Buffer.from(bytes);
}

function looksClean(s) {
  if (s.includes('\uFFFD')) return false;
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (c < 32 && ch !== '\n' && ch !== '\t') return false;
    if (c === 0x7F) return false;
  }
  return true;
}

function repairRun(run) {
  let cur = run;
  for (let pass = 0; pass < 4; pass++) {
    const bytes = toOriginalBytes(cur);
    if (!bytes) return { text: cur, ok: false };
    const decoded = bytes.toString('utf8');
    if (!looksClean(decoded)) return { text: cur, ok: pass > 0 };
    cur = decoded;
    // A clean result that no longer contains corrupted-alphabet chars is final.
    if (!new RegExp(`^${RUN_RE.source}$`, 'u').test(cur)) return { text: cur, ok: true };
  }
  return { text: cur, ok: true };
}

let totalRuns = 0, failed = 0;
for (const file of FILES) {
  const src = fs.readFileSync(file, 'utf8');
  const out = src.replace(RUN_RE, (run) => {
    totalRuns++;
    const r = repairRun(run);
    if (!r.ok || r.text === run) { failed++; return run; }
    return r.text;
  });
  if (out !== src) fs.writeFileSync(file, out, 'utf8');
  console.log(`${path.relative(ROOT, file)}: ${out === src ? 'no changes' : 'repaired'}`);
}
console.log(`runs seen: ${totalRuns}, left unrepaired: ${failed}`);
process.exit(failed ? 1 : 0);
