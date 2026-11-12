import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { join, relative } from "path";

/**
 * P0-T8 guard: the app's voice, pinned by test.
 *
 * Two failure modes this repo has shipped before, both caught only by a
 * human reading the text: marketing-speak in user-facing strings, and code
 * comments written as dramatic narration. M13 and BUG-4 each fixed a round
 * of it by hand; nothing stopped the next round. This test does for the
 * voice what the BUG-4 encoding guard does for mojibake: a cheap scan that
 * runs on every suite and fails loudly on the known patterns.
 *
 * Rules, each chosen because a real offender shipped with it:
 * 1. no em dashes anywhere in src. They are the single strongest tell of
 *    machine-written prose and they appear in both comments and copy.
 * 2. no bold emphasis inside comments. Information lives in sentences
 *    there; bolding was decoration, and decoration drifted toward drama.
 * 3. no banned hype phrases in any file. Each name below is a string that
 *    shipped: "Master Every Hour.", the Titan Mindset crest, the Lockscreen
 *    Architecture Engine, "What will you conquer this hour?".
 *
 * This file is excluded from its own scan (it quotes the patterns) and
 * builds the em dash from a codepoint so the source stays clean.
 */

const EM = String.fromCharCode(0x2014);

const BANNED_PHRASES = [
  "Master Every",
  "Transform Every",
  "Titan Mindset",
  "Instant Mastery",
  "conquer",
  "Lockscreen Architecture Engine",
  "Dynamic Live Wallpaper Engine",
  "Static Auto-Updating Engine",
];

const SRC = join(__dirname, "..", "..");

function sourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next") continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, acc);
    else if (/\.(ts|tsx)$/.test(entry)) acc.push(full);
  }
  return acc;
}

/** True when a comment line uses bold emphasis (double asterisks around a word). */
function boldInComment(line: string): boolean {
  let t = line.trim();
  if (t.startsWith("/**")) t = t.slice(3);
  else if (t.startsWith("/*")) t = t.slice(2);
  if (t.endsWith("*/")) t = t.slice(0, -2);
  t = t.trim();
  if (t.startsWith("*")) t = t.slice(1);
  return /\*\*[^*]+\*\*/.test(t);
}

describe("voice guard (P0-T8)", () => {
  const files = sourceFiles(SRC).filter((f) => !f.includes("voice-guard.test"));

  it("finds the files it is guarding", () => {
    // Same trap as the BUG-4 guard: a scan that matches nothing reads as
    // passing while covering nothing.
    expect(files.length).toBeGreaterThan(100);
  });

  it("has no em dash in any source file", () => {
    const offenders: string[] = [];
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split("\n");
      const hits = lines
        .map((l, i) => (l.includes(EM) ? i + 1 : 0))
        .filter((n) => n > 0);
      if (hits.length) offenders.push(`${relative(SRC, file)}:${hits.join(",")}`);
    }
    expect(offenders, `Em dash in: ${offenders.slice(0, 30).join(" | ")} and ${Math.max(0, offenders.length - 30)} more. Rewrite with plain punctuation.`).toEqual([]);
  });

  it("has no bold emphasis inside comments", () => {
    const offenders: string[] = [];
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split("\n");
      const hits = lines
        .map((l, i) => (boldInComment(l) ? i + 1 : 0))
        .filter((n) => n > 0);
      if (hits.length) offenders.push(`${relative(SRC, file)}:${hits.join(",")}`);
    }
    expect(offenders, `Bold emphasis in comments: ${offenders.slice(0, 30).join(" | ")} and ${Math.max(0, offenders.length - 30)} more. Say it in the sentence, not the styling.`).toEqual([]);
  });

  it("has no banned hype phrases", () => {
    const offenders: string[] = [];
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((l, i) => {
        const found = BANNED_PHRASES.filter((p) => l.includes(p));
        if (found.length) offenders.push(`${relative(SRC, file)}:${i + 1} [${found.join(", ")}]`);
      });
    }
    expect(offenders, `Hype phrases: ${offenders.slice(0, 30).join(" | ")} and ${Math.max(0, offenders.length - 30)} more.`).toEqual([]);
  });
});
