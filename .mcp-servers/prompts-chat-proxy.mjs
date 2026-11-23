#!/usr/bin/env node
/**
 * Resilient local stdio proxy for the remote prompts.chat MCP server.
 *
 * Why: the remote endpoint (https://prompts.chat/api/mcp) can fail frequently due to
 * transient network issues, server hiccups, and rate limiting. Docs note a ~28s cooldown
 * between calls and occasional schema quirks on get_prompt. This proxy adds:
 *   - request serialization + minimum interval between forwarded requests
 *   - retries with exponential backoff for transient failures / 429 / 5xx
 *   - in-memory caching for deterministic read calls (search/get/list tools)
 *   - request timeouts
 *
 * It speaks MCP over stdio (Content-Length framed, with newline-JSON fallback).
 */
import { stdin, stdout, stderr } from 'node:process';

const REMOTE_URL = process.env.PROMPTS_CHAT_MCP_URL || 'https://prompts.chat/api/mcp';
const MIN_INTERVAL_MS = Number(process.env.PROMPTS_CHAT_MIN_INTERVAL_MS || 30000);
const TIMEOUT_MS = Number(process.env.PROMPTS_CHAT_TIMEOUT_MS || 45000);
const MAX_RETRIES = Number(process.env.PROMPTS_CHAT_MAX_RETRIES || 4);
const CACHE_TTL_MS = Number(process.env.PROMPTS_CHAT_CACHE_TTL_MS || 10 * 60 * 1000);

const cache = new Map(); // key -> { at, value }
let lastForwardAt = 0;
let chain = Promise.resolve();

function log(...args) {
  stderr.write(`[prompts-chat-proxy] ${args.join(' ')}\n`);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function stableKey(obj) {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(stableKey).join(',')}]`;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => JSON.stringify(k) + ':' + stableKey(obj[k])).join(',')}}`;
}

function cacheKeyFor(msg) {
  if (!msg || msg.method !== 'tools/call') return null;
  const p = msg.params || {};
  const name = p.name || '';
  // Cache read/discovery operations; never cache writes/mutations.
  const cacheable = /^(search_|get_|list_)/.test(name);
  if (!cacheable) return null;
  return `${name}:${stableKey(p.arguments || {})}`;
}

function getCache(key) {
  const e = cache.get(key);
  if (!e) return null;
  if (Date.now() - e.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return e.value;
}

function setCache(key, value) {
  // Only cache successful (non-error) responses.
  if (value && value.error) return;
  cache.set(key, { at: Date.now(), value });
}

function shouldRetryStatus(status) {
  return status === 429 || status === 408 || status === 425 || status >= 500;
}

async function fetchRemote(msg) {
  let attempt = 0;
  let delay = 2000;
  while (true) {
    attempt++;
    // Rate-limit spacing for forwarded requests (skip none; initialize is rare).
    const now = Date.now();
    const wait = lastForwardAt + MIN_INTERVAL_MS - now;
    if (wait > 0) await sleep(wait);
    lastForwardAt = Date.now();

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(REMOTE_URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'accept': 'application/json, text/event-stream',
        },
        body: JSON.stringify(msg),
        signal: ac.signal,
      });
      clearTimeout(timer);

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        if (shouldRetryStatus(res.status) && attempt <= MAX_RETRIES) {
          const ra = Number(res.headers.get('retry-after'));
          const backoff = Number.isFinite(ra) && ra > 0 ? ra * 1000 : delay;
          log(`HTTP ${res.status} for ${msg.method}; retry ${attempt}/${MAX_RETRIES} in ${backoff}ms`);
          await sleep(backoff);
          delay = Math.min(delay * 2, 30000);
          continue;
        }
        throw new Error(`Remote HTTP ${res.status}: ${text.slice(0, 300)}`);
      }

      const ct = (res.headers.get('content-type') || '').toLowerCase();
      const raw = await res.text();
      if (ct.includes('text/event-stream')) {
        // Extract JSON-RPC payload(s) from SSE; return the last data frame matching id if present.
        const datas = [];
        for (const line of raw.split(/\r?\n/)) {
          if (line.startsWith('data:')) datas.push(line.slice(5).trim());
        }
        for (let i = datas.length - 1; i >= 0; i--) {
          const d = datas[i];
          if (!d || d === '[DONE]') continue;
          try {
            const parsed = JSON.parse(d);
            if (msg.id == null || parsed.id === msg.id) return parsed;
          } catch {}
        }
        // Fallback: parse last non-empty data.
        for (let i = datas.length - 1; i >= 0; i--) {
          try { return JSON.parse(datas[i]); } catch {}
        }
        throw new Error('Empty SSE response from remote');
      }
      return JSON.parse(raw);
    } catch (err) {
      clearTimeout(timer);
      const transient = err && (err.name === 'AbortError' || /fetch|network|ECONN|ETIMEDOUT|EAI_AGAIN/i.test(String(err.message || err)));
      if (transient && attempt <= MAX_RETRIES) {
        log(`Transient error for ${msg.method} (${err.message}); retry ${attempt}/${MAX_RETRIES} in ${delay}ms`);
        await sleep(delay);
        delay = Math.min(delay * 2, 30000);
        continue;
      }
      throw err;
    }
  }
}

async function handleMessage(msg) {
  // Notifications have no id; forward best-effort but don't fail the stream.
  const ckey = cacheKeyFor(msg);
  if (ckey) {
    const hit = getCache(ckey);
    if (hit) {
      // Return cached value with the current request id.
      return { ...hit, id: msg.id, jsonrpc: '2.0' };
    }
  }

  let result;
  try {
    result = await fetchRemote(msg);
  } catch (err) {
    if (msg.id == null) return null; // notification: swallow
    return {
      jsonrpc: '2.0',
      id: msg.id,
      error: { code: -32000, message: `prompts.chat proxy error: ${err.message || String(err)}` },
    };
  }
  if (ckey && result) setCache(ckey, result);
  return msg.id == null ? null : result;
}

// ----- stdio framing (Content-Length or newline-delimited JSON) -----
let outMode = 'content-length';
function writeMessage(obj) {
  if (!obj) return;
  const json = JSON.stringify(obj);
  if (outMode === 'ndjson') {
    stdout.write(json + '\n');
  } else {
    const buf = Buffer.from(json, 'utf8');
    stdout.write(`Content-Length: ${buf.length}\r\n\r\n`);
    stdout.write(buf);
  }
}

let buffer = Buffer.alloc(0);
let expectedLength = null;
let headerMode = true; // when true, may be headers or bare json line

function tryProcess() {
  while (true) {
    if (expectedLength == null) {
      // Detect newline-delimited JSON (starts with '{' or '[' without headers).
      const s = buffer.toString('utf8');
      const trimmedStart = s.replace(/^\s+/, '');
      if (trimmedStart.startsWith('{') || trimmedStart.startsWith('[')) {
        // NDJSON mode: consume lines that are complete JSON objects.
        const nl = buffer.indexOf('\n');
        if (nl === -1) return;
        const line = buffer.slice(0, nl).toString('utf8').replace(/\r$/, '').trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        outMode = 'ndjson';
        try { enqueue(JSON.parse(line)); } catch (e) { log('Bad NDJSON line:', e.message); }
        continue;
      }
      // Header mode (Content-Length)
      const headerEnd = buffer.indexOf('\r\n\r\n');
      const headerEndLf = buffer.indexOf('\n\n');
      let end = -1; let sep = 4;
      if (headerEnd !== -1 && (headerEndLf === -1 || headerEnd < headerEndLf)) { end = headerEnd; sep = 4; }
      else if (headerEndLf !== -1) { end = headerEndLf; sep = 2; }
      if (end === -1) return;
      const headerBlock = buffer.slice(0, end).toString('utf8');
      buffer = buffer.slice(end + sep);
      const m = /Content-Length:\s*(\d+)/i.exec(headerBlock);
      if (!m) { log('Missing Content-Length header'); continue; }
      expectedLength = parseInt(m[1], 10);
    }
    if (buffer.length < expectedLength) return;
    const body = buffer.slice(0, expectedLength).toString('utf8');
    buffer = buffer.slice(expectedLength);
    expectedLength = null;
    try { enqueue(JSON.parse(body)); } catch (e) { log('Bad JSON body:', e.message); }
  }
}

function enqueue(msg) {
  // Serialize handling to preserve rate limiting and ordering.
  chain = chain.then(() => handleMessage(msg)).then((res) => writeMessage(res)).catch((e) => {
    log('Handler error:', e && e.stack || e);
  });
}

stdin.on('data', (chunk) => { buffer = Buffer.concat([buffer, chunk]); tryProcess(); });
stdin.on('end', () => process.exit(0));
stdin.resume();
log(`started, remote=${REMOTE_URL}, minInterval=${MIN_INTERVAL_MS}ms, timeout=${TIMEOUT_MS}ms, retries=${MAX_RETRIES}`);
