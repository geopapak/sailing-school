// The built app with production headers, on a server of our own: it can change version, lose files or die.
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test as base, type Page } from '@playwright/test';
import { headersFor, parseHeaders } from '../scripts/headers.mjs';

const TYPES: Record<string, string> = {
  html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png',
  json: 'application/json', webmanifest: 'application/manifest+json',
};
/** Served by every build, so that a test can keep a pack without an island. */
export const PACK = '/content/el-kids-wind-0123456789ab.json';
const rules = parseHeaders(readFileSync('public/_headers', 'utf8'));

export interface Site {
  url: string;
  version: number;
  hits: string[];
  /** Files this version of the server does not have any more. */
  gone: (path: string) => boolean;
  server: Server;
  /** The server is gone: stronger than the browser's offline switch. */
  stop: () => Promise<unknown>;
}
export const test = base.extend<{ root: string; site: Site }>({
  root: ['dist', { option: true }],
  site: async ({ root }, use) => {
    const site = { version: 1, hits: [] as string[], url: '', gone: () => false } as unknown as Site;
    site.server = createServer((req, res) => {
      const path = (req.url ?? '/').split('?')[0]!;
      site.hits.push(path);
      for (const [k, v] of Object.entries(headersFor(rules, path))) res.setHeader(k, v);
      const file = path === '/' ? '/index.html' : path;
      res.setHeader('Content-Type', TYPES[file.split('.').at(-1)!] ?? 'text/plain');
      if (path === PACK) return res.end('{"pack":1}');
      let body: Buffer | string;
      try {
        if (site.gone(path)) throw new Error('gone');
        body = readFileSync(`${root}${file}`);
      } catch {
        res.statusCode = 404;
        res.setHeader('Cache-Control', 'no-store'); // missing now, and maybe there a moment later
        return res.end('no');
      }
      const v = `v${site.version}`;
      if (file === '/index.html') body = body.toString().replace('<head>', `<head><meta name="version" content="${v}">`);
      if (file === '/sw.js') body = body.toString().replace(/(url:"index\.html",revision:")\w+"/, `$1${v}"`);
      return res.end(body);
    });
    await new Promise<void>((done) => site.server.listen(0, 'localhost', done));
    site.url = `http://localhost:${(site.server.address() as AddressInfo).port}/`;
    site.stop = () => {
      site.server.closeAllConnections();
      return new Promise((done) => site.server.close(done));
    };
    await use(site);
    site.server.closeAllConnections();
    site.server.close();
  },
});

export const controlled = (page: Page) =>
  expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
export const breakDevice = (page: Page) =>
  page.evaluate(() => {
    IDBDatabase.prototype.transaction = () => {
      throw new DOMException('no', 'UnknownError');
    };
    IDBFactory.prototype.open = () => {
      throw new DOMException('no', 'UnknownError');
    };
  });
