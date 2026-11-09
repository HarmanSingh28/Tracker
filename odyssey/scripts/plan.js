#!/usr/bin/env node
/**
 * plan.js -- odyssey plan CLI.
 *
 * Feature status physically lives in plans/phase-*.md (one line per feature).
 * main_plan.md's phase index is GENERATED from those files by `reindex`.
 * Agents should never hand-edit either side: use these commands.
 *
 *   node scripts/plan.js list [phase]        all features + status
 *   node scripts/plan.js next                first actionable feature (phase order)
 *   node scripts/plan.js show <ID>           one feature's entry + where its spec lives
 *   node scripts/plan.js done <ID> [note]    set SHIPPED + tick checkbox + reindex
 *   node scripts/plan.js status <ID> <S>     set any status + reindex
 *   node scripts/plan.js refs <ID>           grep the ID across docs (cross-reference sweep)
 *   node scripts/plan.js reindex             regenerate main_plan.md's phase index
 *   node scripts/plan.js check               parse + index-freshness + duplicate-ID audit
 *   node scripts/plan.js queue add <ID> [brief]   add a shipped feature to the /verify queue
 *   node scripts/plan.js queue list          show the queue (max 5)
 *   node scripts/plan.js queue clear         empty the queue (after /verify reports)
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PLANS_DIR = path.join(ROOT, 'plans');
const PLAN_MD = path.join(ROOT, 'main_plan.md');
const QUEUE_JSON = path.join(PLANS_DIR, 'verify-queue.json');
const QUEUE_LIMIT = 5;

const PHASE_ORDER = [
  'phase-1.md', 'phase-2.md', 'phase-3.md', 'phase-4.md',
  'phase-performance.md', 'phase-5.md', 'phase-6.md', 'phase-7.md',
];

const STATUSES = [
  'NOT BUILT', 'NOT APPROVED', 'SHIPPED', 'BUILT', 'PARTIAL', 'BLOCKED',
  'GATED', 'DEFERRED', 'DECLINED', 'RETRACTED', 'ON HOLD', 'RESOLVED', 'FIXED', 'CLOSED',
];

// A status token is a backticked span that STARTS with a known status word.
const STATUS_RE = /`((?:SHIPPED|BUILT|PARTIAL|NOT BUILT|BLOCKED|GATED|DEFERRED|DECLINED|NOT APPROVED|RETRACTED|RETIRED|ON HOLD|RESOLVED|FIXED|CLOSED)[^`]*)`/;
const STATUS_WORD = '(?:SHIPPED|BUILT|PARTIAL|NOT BUILT|BLOCKED|GATED|DEFERRED|DECLINED|NOT APPROVED|RETRACTED|RETIRED|ON HOLD|RESOLVED|FIXED|CLOSED)';

// Some lines record an upgrade in place: "`PARTIAL` -> **`SHIPPED`**". The FIRST
// status token is then stale; follow status -> arrow -> status until it stops.
// Fallbacks: some progress lines use "(SHIPPED)" or "**SHIPPED**" instead of backticks.
function extractStatus(rest) {
  let s = rest;
  let m = s.match(STATUS_RE);
  if (!m) {
    m = s.match(new RegExp('\\((' + STATUS_WORD + ')[^)]*\\)'));
    if (m) return m[1].trim();
    m = s.match(new RegExp('\\.\\s+(' + STATUS_WORD + ')\\b'));
    if (m) return m[1].trim();
    return null;
  }
  for (;;) {
    const after = s.slice(s.indexOf(m[0]) + m[0].length);
    const arrow = after.match(/^\s*(?:→|->)+\s*(?:\*\*)?/);
    if (!arrow) return m[1].trim();
    s = after.slice(arrow[0].length);
    const next = s.match(STATUS_RE);
    if (!next) return m[1].trim();
    m = next;
  }
}

// Statuses may carry a suffix ("SHIPPED 2026-10-20"); compare the leading word only.
function statusKey(status) {
  return status.split(/\s+/)[0].toUpperCase();
}
const FEATURE_RE = /^(\s*)-\s+\[( |x)\]\s+\*\*([^*]+)\*\*\s*(.*)$/;

function read(file) { return fs.readFileSync(file, 'utf8'); }

function parsePhaseFile(file) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const lines = read(file).split(/\r?\n/);
  const out = [];
  let section = '';
  lines.forEach((line, i) => {
    const h = line.match(/^###\s+(.*)/);
    if (h) section = h[1].trim();
    const m = line.match(FEATURE_RE);
    if (!m) return;
    const rest = m[4];
    const id = m[3].trim();
    // Multiple ids on one pointer line, e.g. "**BUG-1, BUG-2, BUG-7**" -> take the first.
    const firstId = id.split(/[\s,]/)[0].replace(/:$/, '') || id.split(/,\s*/)[0];
    // Progress-record lines put the status inside the bold header itself:
    // "**C2 refinement - 2026-11-04 (SHIPPED):** ..."
    const idStatus = id.match(new RegExp('\\((' + STATUS_WORD + ')'));
    const status = (idStatus ? idStatus[1] : null) || extractStatus(rest) || 'UNKNOWN';
    // Title: strip a leading dash separator, then cut at the first sentence end
    // or at the status backtick, whichever comes first. Cap for the index.
    let title = rest.replace(STATUS_RE, '`' + status + '`');
    title = title.replace(/^\s*[—-]+\s*/, '');
    const statusIdx = title.indexOf('`' + status + '`');
    if (statusIdx >= 0) title = title.slice(0, statusIdx);
    title = title.split(/\.\s/)[0].trim().replace(/\s*\.+$/, '');
    if (title.length > 110) title = title.slice(0, 107).trimEnd() + '...';
    out.push({
      id: firstId, rawId: id, status, checked: m[2] === 'x', title,
      file: rel, line: i + 1, section,
    });
  });
  return out;
}

function allFeatures() {
  const found = [];
  for (const f of PHASE_ORDER) {
    const p = path.join(PLANS_DIR, f);
    if (!fs.existsSync(p)) continue;
    found.push(...parsePhaseFile(p));
  }
  return found;
}

function findFeature(id) {
  const all = allFeatures();
  const key = id.toUpperCase();
  const hit = all.find((f) => f.id.toUpperCase() === key || f.rawId.toUpperCase() === key);
  if (!hit) {
    console.error(`No feature line for "${id}". Try: node scripts/plan.js list`);
    process.exit(1);
  }
  return hit;
}

function editFeatureLine(feat, mutate) {
  const abs = path.join(ROOT, feat.file);
  const lines = read(abs).split(/\r?\n/);
  const idx = feat.line - 1;
  lines[idx] = mutate(lines[idx]);
  fs.writeFileSync(abs, lines.join('\n'), 'utf8');
  reindex();
}

function buildIndex() {
  const out = ['<!-- PHASE-INDEX:START (generated by: node scripts/plan.js reindex -- do not edit by hand) -->'];
  out.push('');
  out.push('## 2.5 PHASE INDEX (generated -- one line per feature; full specs live in the phase file)');
  out.push('');
  out.push('| Phase file | Features |');
  out.push('|---|---|');
  for (const f of PHASE_ORDER) {
    const p = path.join(PLANS_DIR, f);
    if (!fs.existsSync(p)) continue;
    const feats = parsePhaseFile(p);
    const open = feats.filter((x) => x.status === 'NOT BUILT' || x.status === 'PARTIAL').length;
    out.push(`| [\`${f}\`](plans/${f}) -- read the full spec here before coding | ${feats.length} lines, ${open} open |`);
  }
  out.push('');

  for (const f of PHASE_ORDER) {
    const p = path.join(PLANS_DIR, f);
    if (!fs.existsSync(p)) continue;
    const feats = parsePhaseFile(p);
    if (!feats.length) continue;
    out.push(`### ${path.basename(f, '.md')}`);
    out.push('');
    let lastSection = null;
    for (const x of feats) {
      if (x.section !== lastSection) {
        out.push(`**${x.section}**`);
        lastSection = x.section;
      }
      const box = x.checked ? 'x' : ' ';
      out.push(`- [${box}] **${x.rawId}** -- ${x.title}. \`${x.status}\` · spec: \`${x.file} L${x.line}\``);
    }
    out.push('');
  }
  out.push('_Legend and status semantics: section 0.2 above. `next` command: `node scripts/plan.js next`._');
  out.push('');
  return out.join('\n');
}

function reindex() {
  const plan = read(PLAN_MD);
  const START = '<!-- PHASE-INDEX:START';
  const END = '<!-- PHASE-INDEX:END -->';
  const s = plan.indexOf(START);
  const e = plan.indexOf(END);
  if (s < 0 || e < 0) { console.error('PHASE-INDEX markers missing from main_plan.md'); process.exit(1); }
  fs.writeFileSync(PLAN_MD, plan.slice(0, s) + buildIndex() + plan.slice(e), 'utf8');
  console.log('reindexed main_plan.md');
}

function queueRead() {
  if (!fs.existsSync(QUEUE_JSON)) return { items: [] };
  return JSON.parse(read(QUEUE_JSON));
}
function queueWrite(q) { fs.writeFileSync(QUEUE_JSON, JSON.stringify(q, null, 2) + '\n', 'utf8'); }

function cmdList(argv) {
  const filter = argv[0] ? argv[0].toLowerCase() : null;
  for (const f of allFeatures()) {
    if (filter && !f.file.toLowerCase().includes(filter)) continue;
    console.log(`${f.checked ? 'x' : ' '} ${f.id.padEnd(10)} ${f.status.padEnd(22)} ${f.file} L${f.line}  ${f.title}`);
  }
}

function cmdNext() {
  for (const f of allFeatures()) {
    if (f.status === 'NOT BUILT' || f.status === 'PARTIAL') {
      console.log(`${f.id}  (${f.status})`);
      console.log(`  ${f.title}`);
      console.log(`  spec: ${f.file} L${f.line} (section: ${f.section})`);
      console.log('  Remember: brief the owner and get approval BEFORE coding (FEATURE_WORKFLOW.md).');
      return;
    }
  }
  console.log('No actionable feature found (everything is shipped/blocked/declined). Ask the owner.');
}

function cmdShow(argv) {
  const f = findFeature(argv[0]);
  console.log(`${f.id}  (${f.status}, checkbox ${f.checked ? 'x' : ' '})`);
  console.log(`  ${f.title}`);
  console.log(`  full spec : ${f.file} line ${f.line} (section: ${f.section})`);
  console.log(`  open it   : READ THE FULL SECTION, not just the line. Cross-references ("also:") are mandatory.`);
}

function cmdDone(argv) {
  const f = findFeature(argv[0]);
  const note = argv.slice(1).join(' ').trim();
  const date = new Date().toISOString().slice(0, 10);
  editFeatureLine(f, (line) => {
    let next = line.replace(/^(\s*-\s+)\[ \]/, '$1[x]');
    const sm = next.match(STATUS_RE);
    if (sm) next = next.replace(STATUS_RE, '`SHIPPED`');
    else next += ' `SHIPPED`';
    if (note) next += ` · done ${date}: ${note}`;
    return next;
  });
  console.log(`${f.id} -> SHIPPED (index regenerated).`);
  console.log('Now finish the commit sequence: queue add + context.md session log + main_plan check, then commit.');
  console.log(`  node scripts/plan.js queue add ${f.id}`);
}

function cmdStatus(argv) {
  const f = findFeature(argv[0]);
  const status = (argv[1] || '').toUpperCase();
  if (!STATUSES.includes(status)) {
    console.error(`Unknown status "${status}". Known: ${STATUSES.join(', ')}`);
    process.exit(1);
  }
  const note = argv.slice(2).join(' ').trim();
  const date = new Date().toISOString().slice(0, 10);
  editFeatureLine(f, (line) => {
    let next = line;
    const sm = next.match(STATUS_RE);
    if (sm) next = next.replace(STATUS_RE, '`' + status + '`');
    else next += ' `' + status + '`';
    if (note) next += ` · status ${date}: ${status}${note ? ' -- ' + note : ''}`;
    return next;
  });
  console.log(`${f.id} -> ${status} (index regenerated).`);
}

function cmdRefs(argv) {
  const id = argv[0];
  if (!id) { console.error('usage: plan.js refs <ID>'); process.exit(1); }
  const { execSync } = require('child_process');
  try {
    const out = execSync(
      `git grep -n -i -- "${id}" -- "odyssey/main_plan.md" "odyssey/plans" "odyssey/Market Research/context.md" "odyssey/Market Research/context-log.md"`,
      { cwd: path.resolve(ROOT, '..'), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }
    );
    console.log(out);
  } catch {
    console.log(`No references to ${id} found in the tracked docs.`);
  }
}

function cmdCheck() {
  const all = allFeatures();
  let failed = false;
  // Same id on several lines is legitimate (the doc has "records" for some ids),
  // but their statuses must agree. Conflicting statuses are a real error.
  const byId = {};
  for (const f of all) {
    const key = f.id.toUpperCase();
    (byId[key] = byId[key] || []).push(f);
  }
  for (const [id, group] of Object.entries(byId)) {
    const known = group.filter((f) => f.status !== 'UNKNOWN');
    const statuses = new Set(known.map((f) => statusKey(f.status)));
    if (statuses.size > 1) {
      console.error(`FAIL: ${id} has conflicting statuses across its ${known.length} lines: ${[...statuses].join(' | ')}`);
      known.forEach((f) => console.error(`  ${f.file} L${f.line}: ${f.status}`));
      failed = true;
    }
  }
  const unknown = all.filter((f) => f.status === 'UNKNOWN');
  if (unknown.length) {
    console.warn(`WARN: ${unknown.length} line(s) with no recognizable status token (not fatal):`);
    unknown.slice(0, 10).forEach((f) => console.warn(`  ${f.file} L${f.line} ${f.id}`));
  }

  // Mojibake guard: check phase files + context.md for the double-encoding signature.
  // context.md and context-log.md are mandatory reads; corrupted text costs attention tokens.
  const DOC_FILES = [
    PLAN_MD,
    path.join(ROOT, 'Market Research', 'context.md'),
    path.join(ROOT, 'Market Research', 'context-log.md'),
    ...PHASE_ORDER.map((f) => path.join(PLANS_DIR, f)),
  ];
  for (const doc of DOC_FILES) {
    if (!fs.existsSync(doc)) continue;
    const text = read(doc);
    // Match Windows-1252 double-encoding of UTF-8: any Ã followed by a char < \u0080
    const m = text.match(/Ã[^\s\u00A0-\uFFFF]/);
    if (m) {
      console.warn(`WARN: mojibake detected in ${path.relative(ROOT, doc)}: "${m[0]}" (run: node scripts/fix-mojibake.js)`);
    }
  }

  // Index freshness: build the index in memory and compare with the on-disk
  // block WITHOUT writing -- a check must never mutate a staged file.
  const plan = read(PLAN_MD);
  const START = '<!-- PHASE-INDEX:START';
  const END = '<!-- PHASE-INDEX:END -->';
  const s = plan.indexOf(START);
  const e = plan.indexOf(END);
  if (s < 0 || e < 0) {
    console.error('FAIL: PHASE-INDEX markers missing from main_plan.md');
    process.exit(1);
  }
  const fresh = plan.slice(0, s) + buildIndex() + plan.slice(e);
  if (plan !== fresh) {
    console.error('FAIL: main_plan.md phase index is stale. Run: node scripts/plan.js reindex  (then re-stage)');
    failed = true;
  } else {
    console.log(`plan check OK: ${all.length} feature lines parsed, ${Object.keys(byId).length} unique ids, index fresh, no status conflicts.`);
  }
  process.exit(failed ? 1 : 0);
}

function cmdQueue(argv, sub) {
  if (sub === 'add') {
    const f = findFeature(argv[0]);
    const brief = argv.slice(1).join(' ').trim() || f.title;
    const q = queueRead();
    if (q.items.some((x) => x.id.toUpperCase() === f.id.toUpperCase())) {
      console.log(`${f.id} is already queued. Queue: ${q.items.length}/${QUEUE_LIMIT}.`);
      return;
    }
    q.items.push({ id: f.id, brief, status: f.status, added: new Date().toISOString().slice(0, 10) });
    queueWrite(q);
    console.log(`queued ${f.id}: ${brief}  [${q.items.length}/${QUEUE_LIMIT}]`);
    if (q.items.length >= QUEUE_LIMIT) {
      console.log(`QUEUE FULL (${QUEUE_LIMIT}/${QUEUE_LIMIT}). Run /verify now, review all ${QUEUE_LIMIT} together, then: node scripts/plan.js queue clear`);
    } else {
      console.log(`${QUEUE_LIMIT - q.items.length} more before /verify runs.`);
    }
    return;
  }
  if (sub === 'list') {
    const q = queueRead();
    if (!q.items.length) { console.log(`verify queue is empty (0/${QUEUE_LIMIT}).`); return; }
    q.items.forEach((x, i) => console.log(`${i + 1}. ${x.id} (${x.status}, added ${x.added}) -- ${x.brief}`));
    console.log(`[${q.items.length}/${QUEUE_LIMIT}]` + (q.items.length >= QUEUE_LIMIT ? ' FULL -> run /verify' : ''));
    return;
  }
  if (sub === 'clear') { queueWrite({ items: [] }); console.log('verify queue cleared.'); return; }
  console.error('usage: plan.js queue add|list|clear');
  process.exit(1);
}

const [cmd, ...argv] = process.argv.slice(2);
switch (cmd) {
  case 'list': cmdList(argv); break;
  case 'next': cmdNext(); break;
  case 'show': cmdShow(argv); break;
  case 'done': cmdDone(argv); break;
  case 'status': cmdStatus(argv); break;
  case 'refs': cmdRefs(argv); break;
  case 'reindex': reindex(); break;
  case 'check': cmdCheck(); break;
  case 'queue': cmdQueue(argv, argv.shift()); break;
  default:
    console.log('see the header comment in scripts/plan.js for usage');
    process.exit(cmd ? 1 : 0);
}
