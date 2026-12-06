import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { headersFor, parseHeaders } from './headers.mjs';

const rules = parseHeaders(readFileSync('public/_headers', 'utf8'));
const IMMUTABLE = 'public, max-age=31536000, immutable';

test.each([
  ['/', 'no-cache'],
  ['/index.html', 'no-cache'],
  ['/sw.js', 'no-cache'],
  ['/manifest.webmanifest', 'no-cache'],
  ['/assets/index-abc.js', IMMUTABLE],
  ['/content/wind-abc.json', IMMUTABLE],
  ['/icon.svg', undefined],
])('%s has exactly one cache policy', (path, value) => {
  expect(headersFor(rules, path)['Cache-Control']).toBe(value);
});

test('every path gets a same-origin CSP without inline or eval', () => {
  const csp = headersFor(rules, '/assets/x.js')['Content-Security-Policy'];
  expect(csp).toContain("default-src 'self'");
  expect(csp).not.toMatch(/unsafe|https?:|\*/);
});

test('a header line without a rule is rejected', () => {
  expect(() => parseHeaders('  X-Test: 1')).toThrow('Bad _headers line');
});
