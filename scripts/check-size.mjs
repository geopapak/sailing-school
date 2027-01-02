// Size budgets, gzipped: first load (ADR 0001), then the code and the words of an island (S-007, criterion 54).
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const FIRST_KB = 300;
const ISLAND_KB = 60;
const PACK_KB = 30;
const kb = (file) => gzipSync(readFileSync(file)).length / 1024;
let over = false;
function report(name, size, limit) {
  console.log(`${name} ${size.toFixed(1)} KB of ${limit} KB`);
  if (size > limit) over = true;
}

const html = readFileSync('dist/index.html', 'utf8');
const refs = [...html.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css|svg))"/g)].map((m) => m[1]);
if (!refs.some((r) => r.endsWith('.js'))) throw new Error('No script found in dist/index.html');
const first = ['/index.html', ...new Set(refs)].map((r) => [r, kb(`dist${r}`)]);
report('First load', first.reduce((sum, [, n]) => sum + n, 0), FIRST_KB);
if (over) for (const [r, n] of first) console.log(`  ${n.toFixed(1)} KB ${r}`);

// The trial build has every pack, also the ones that wait for a coach.
const code = readdirSync('dist-trial/assets').filter((f) => /^Island-.*\.(js|css)$/.test(f));
if (!code.some((f) => f.endsWith('.js'))) throw new Error('The island is not a piece of its own any more');
report('Island code', code.reduce((sum, f) => sum + kb(`dist-trial/assets/${f}`), 0), ISLAND_KB);
const packs = readdirSync('dist-trial/content').filter((f) => f.endsWith('.json'));
if (!packs.length) throw new Error('No packs in dist-trial/content');
report('Largest pack', Math.max(...packs.map((f) => kb(`dist-trial/content/${f}`))), PACK_KB);
process.exit(over ? 1 : 0);
