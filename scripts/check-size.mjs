// First load budget (ADR 0001): HTML plus everything index.html loads, gzipped.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = 300;
const html = readFileSync('dist/index.html', 'utf8');
const refs = [...html.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css|svg))"/g)].map((m) => m[1]);
if (!refs.some((r) => r.endsWith('.js'))) throw new Error('No script found in dist/index.html');
const sizes = ['/index.html', ...new Set(refs)].map((r) => [r, gzipSync(readFileSync(`dist${r}`)).length]);
const total = sizes.reduce((sum, [, n]) => sum + n, 0) / 1024;
console.log(`First load ${total.toFixed(1)} KB of ${LIMIT_KB} KB`);
if (total > LIMIT_KB) {
  for (const [r, n] of sizes) console.log(`  ${(n / 1024).toFixed(1)} KB ${r}`);
  process.exit(1);
}
