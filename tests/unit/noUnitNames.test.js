import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Numbered commands and watch titles. The site and repository are public, so they stay generic. */
const COMMAND = /\b(ctf|ctg|subgru|subron|desron|submarine group)[\s-]?\d|\btusww/i;
const TEXT = /\.(js|json|geojson|html|md|css|sql|webmanifest)$/;

/** Place facts may name commands that their public sources name, e.g. who operates from a base. */
const PLACE_FACTS = 'locations.geojson';

describe('public text', () => {
  it('names no specific command in the app, docs or database scripts', () => {
    const files = ['app', 'docs', 'supabase'].flatMap((dir) => readdirSync(dir, { recursive: true }).map((f) => join(dir, f)))
      .filter((f) => TEXT.test(f) && !f.includes('vendor') && !f.endsWith(PLACE_FACTS)).concat('README.md');
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((f) => COMMAND.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});
