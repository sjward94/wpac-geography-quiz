import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** Pictographic emoji (Stephen, 12-14: no emojis in the app). Plain marks like ✓ ✕ ★ → stay allowed. */
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{2604}\u{2607}-\u{26FF}\u{2B00}-\u{2BFF}\u{2705}\u{2728}\u{2753}-\u{2757}\u{274C}\u{2795}-\u{27BF}\u{FE0F}]/u;
/** daily.js keeps the leaderboard's stored mark format (colored squares) and converts it for display. */
const ALLOWED = new Set(['js/quiz/daily.js']);

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(js|css|html|json)$/.test(name)) out.push(p);
  }
  return out;
}

describe('no emojis in the app', () => {
  it('keeps emoji out of every screen, style and release note', () => {
    const root = resolve(process.cwd(), 'app');
    const hits = files(join(root, 'js')).concat([join(root, 'css/styles.css'), join(root, 'index.html'), join(root, 'changelog.json'), join(root, 'data/place-notes.json')])
      .filter((p) => !ALLOWED.has(p.slice(root.length + 1)))
      .flatMap((p) => readFileSync(p, 'utf8').split('\n').map((line, i) => [p, i + 1, line]).filter(([, , line]) => EMOJI.test(line)))
      .map(([p, n, line]) => `${p.slice(root.length + 1)}:${n}: ${line.trim().slice(0, 80)}`);
    expect(hits).toEqual([]);
  });
});
