import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';
import { headersFor, parseHeaders } from '../scripts/headers.mjs';

const TYPES: Record<string, string> = {
  html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png',
  json: 'application/json', webmanifest: 'application/manifest+json',
};
const PACK = '/content/el-kids-wind-0123456789ab.json';
const rules = parseHeaders(readFileSync('public/_headers', 'utf8'));

/** The built app with production headers, and a version that can change. */
interface Site { url: string; version: number; hits: string[]; server: Server }
const test = base.extend<{ site: Site }>({
  site: async ({}, use) => {
    const site = { version: 1, hits: [] as string[], url: '' } as Site;
    site.server = createServer((req, res) => {
      const path = (req.url ?? '/').split('?')[0]!;
      site.hits.push(path);
      for (const [k, v] of Object.entries(headersFor(rules, path))) res.setHeader(k, v);
      const file = path === '/' ? '/index.html' : path;
      res.setHeader('Content-Type', TYPES[file.split('.').at(-1)!] ?? 'text/plain');
      if (path === PACK) return res.end('{"pack":1}');
      let body: Buffer | string;
      try {
        body = readFileSync(`dist${file}`);
      } catch {
        res.statusCode = 404;
        return res.end('no');
      }
      const v = `v${site.version}`;
      if (file === '/index.html') body = body.toString().replace('<head>', `<head><meta name="version" content="${v}">`);
      if (file === '/sw.js') body = body.toString().replace(/(url:"index\.html",revision:")\w+"/, `$1${v}"`);
      return res.end(body);
    });
    await new Promise<void>((done) => site.server.listen(0, 'localhost', done));
    site.url = `http://localhost:${(site.server.address() as AddressInfo).port}/`;
    await use(site);
    site.server.closeAllConnections();
    site.server.close();
  },
});

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const note = (page: Page) => page.locator('.note');
const version = (page: Page) => page.locator('meta[name=version]').getAttribute('content');
const HOME = { '8–12': 'Πού θα ταξιδέψουμε;', '13–17': 'Διάλεξε νησί', '18+': 'Θεματικές ενότητες' };
type Age = keyof typeof HOME;

async function make(page: Page, text: Age = '18+') {
  await page.getByRole('button', { name: text }).click();
  if (text === '8–12') {
    await page.waitForTimeout(450); // not taken for a double tap
    await page.getByRole('button', { name: 'Με λίγα λόγια' }).click();
  }
  await button(page, 'Έτοιμο').click();
  await expect(title(page)).toHaveText(HOME[text]);
}
const controlled = (page: Page) => expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
/** The browser has fetched the next version and keeps it waiting. */
async function nextVersion(site: Site, page: Page) {
  site.version += 1;
  await page.evaluate(async () => void (await (await navigator.serviceWorker.ready).update()));
  await expect
    .poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting), { timeout: 15_000 })
    .toBe(true);
  await page.waitForTimeout(300); // the app hears about it
}
async function toSettingsAndBack(page: Page, text: Age = '18+') {
  await button(page, 'Ρυθμίσεις').click();
  await expect(title(page)).toHaveText('Ρυθμίσεις');
  await button(page, text === '18+' ? '← Ενότητες' : '← Χάρτης').click();
  await expect(title(page)).toHaveText(HOME[text]);
}
const breakDevice = (page: Page) =>
  page.evaluate(() => {
    IDBDatabase.prototype.transaction = () => {
      throw new DOMException('no', 'UnknownError');
    };
    IDBFactory.prototype.open = () => {
      throw new DOMException('no', 'UnknownError');
    };
  });
const asIcon = (context: BrowserContext) =>
  context.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q) => (q.includes('standalone') ? ({ matches: true } as MediaQueryList) : real(q));
  });

test('after the first visit it starts without a network, with what was opened', async ({ page, site }) => {
  await page.goto(site.url);
  await controlled(page);
  await make(page);
  expect(await page.evaluate((p) => fetch(p).then((r) => r.text()), PACK)).toBe('{"pack":1}');
  // The server is gone: stronger than the browser's offline switch.
  site.server.closeAllConnections();
  await new Promise((done) => site.server.close(done));
  await page.goto(site.url);
  await expect(title(page)).toHaveText('Ποιο σκάφος;');
  await page.locator('.isle').click();
  await expect(title(page)).toHaveText(HOME['18+']);
  expect(await page.evaluate((p) => fetch(p).then((r) => r.text()), PACK)).toBe('{"pack":1}');
  const missing = PACK.replace('0123', 'ffff');
  expect(await page.evaluate((p) => fetch(p).then(() => 'came', () => 'offline'), missing)).toBe('offline');
});

test('keeps its security headers when served from the device', async ({ page, site }) => {
  await page.goto(site.url);
  await controlled(page);
  const before = site.hits.length;
  const res = await page.goto(site.url);
  expect(res?.fromServiceWorker()).toBe(true);
  expect(res?.headers()['content-security-policy']).toContain("default-src 'self'");
  expect(site.hits.slice(before)).not.toContain('/');
});

test('a new version waits, is offered on the next map, and keeps the progress', async ({ page, site }) => {
  await page.goto(site.url);
  await controlled(page);
  await make(page);
  await nextVersion(site, page);
  await expect(note(page)).toHaveCount(0); // never in the middle of a screen
  await toSettingsAndBack(page);
  await expect(note(page)).toContainText('Υπάρχει νέα έκδοση');
  expect(await version(page)).toBe('v1');
  await button(page, 'Αργότερα').click();
  await expect(note(page)).toHaveCount(0);
  await toSettingsAndBack(page);
  await expect(note(page)).toHaveCount(0); // asked once
  await page.reload();
  await page.locator('.isle').click();
  await expect(note(page)).toContainText('Υπάρχει νέα έκδοση');
  await button(page, 'Ενημέρωση').click();
  await expect(note(page)).toContainText('Έχετε τη νέα έκδοση.');
  await expect(title(page)).toHaveText(HOME['18+']);
  expect(await version(page)).toBe('v2');
  await button(page, 'Εντάξει').click();
  await expect(note(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.isle')).toHaveCount(1);
  await page.locator('.isle').click();
  await expect(title(page)).toHaveText(HOME['18+']);
  await expect(note(page)).toHaveCount(0);
});

test('another window that updates does not reload this one', async ({ context, site }) => {
  const [one, two] = [await context.newPage(), await context.newPage()];
  await one.goto(site.url);
  await controlled(one);
  await make(one);
  await two.goto(site.url);
  await controlled(two);
  await nextVersion(site, one);
  await two.locator('.isle').click();
  await expect(note(two)).toContainText('Υπάρχει νέα έκδοση');
  await one.evaluate(() => Object.assign(window, { alive: true }));
  await button(two, 'Ενημέρωση').click();
  await expect(note(two)).toContainText('Έχετε τη νέα έκδοση.');
  await one.waitForTimeout(500);
  expect(await one.evaluate(() => 'alive' in window)).toBe(true);
  await expect(note(one)).toHaveCount(0);
  await toSettingsAndBack(one);
  await expect(note(one)).toContainText('Ενημερώθηκε σε άλλο παράθυρο');
  await button(one, 'Άνοιγμα ξανά').click();
  await expect(title(one)).toHaveText('Ποιο σκάφος;');
  expect(await version(one)).toBe('v2');
});

test('progress that is not saved: no update before a backup', async ({ page, site }) => {
  await page.goto(site.url);
  await controlled(page);
  await make(page);
  await nextVersion(site, page);
  await toSettingsAndBack(page);
  await breakDevice(page);
  await button(page, 'Ενημέρωση').click();
  await expect(note(page)).toContainText('Αν ενημερώσετε ή κλείσετε την εφαρμογή, θα χαθεί.', { timeout: 15_000 });
  expect(await version(page)).toBe('v1');
  const started = page.waitForEvent('download');
  await button(page, 'Κρατήστε αντίγραφο').click();
  await started;
  await expect(note(page)).toContainText('Βρείτε το αντίγραφο');
  await button(page, 'Όχι ακόμη').click();
  await expect(button(page, 'Ναι, ενημέρωση')).toHaveCount(0);
  await button(page, 'Αργότερα').click();
  await expect(note(page)).toContainText('Αν κλείσετε την εφαρμογή, θα χαθεί.');
  await expect(button(page, 'Αργότερα')).toHaveCount(0);
});

test('unsaved, with a backup: the update goes on', async ({ page, site }) => {
  await page.goto(site.url);
  await controlled(page);
  await make(page);
  await nextVersion(site, page);
  await toSettingsAndBack(page);
  await breakDevice(page);
  await button(page, 'Ενημέρωση').click();
  const started = page.waitForEvent('download');
  await button(page, 'Κρατήστε αντίγραφο').click();
  await started;
  await button(page, 'Ναι, ενημέρωση').click();
  await expect.poll(() => version(page).catch(() => ''), { timeout: 10_000 }).toBe('v2');
});

test('an update that does not happen says so', async ({ page, site }) => {
  test.slow();
  await page.goto(site.url);
  await controlled(page);
  await make(page);
  await nextVersion(site, page);
  await toSettingsAndBack(page);
  await page.evaluate(() => {
    ServiceWorker.prototype.postMessage = () => undefined;
  });
  await button(page, 'Ενημέρωση').click();
  await expect(note(page)).toContainText('Ενημερώνεται…');
  await expect(note(page)).toContainText('Δεν έγινε', { timeout: 15_000 });
  await button(page, 'Εντάξει').click();
  await expect(note(page)).toHaveCount(0);
  await page.reload();
  await expect(title(page)).toHaveText('Ποιο σκάφος;'); // nothing left over
});

test('an app that is too old takes the new version when opened again', async ({ context, site }) => {
  const page = await context.newPage();
  await page.goto(site.url);
  await controlled(page);
  await make(page);
  site.version = 2; // published, not fetched yet
  await page.evaluate(() => {
    indexedDB.open('sailing-school', 2);
  });
  await expect(note(page)).toContainText('Η εφαρμογή εδώ είναι παλιά');
  await button(page, 'Άνοιγμα ξανά').click();
  await expect.poll(() => version(page).catch(() => ''), { timeout: 15_000 }).toBe('v2');
});

test('from the icon, without boats: a new boat or the backup', async ({ context, page, site }) => {
  await page.goto(site.url);
  await make(page);
  await button(page, 'Ρυθμίσεις').click();
  const started = page.waitForEvent('download');
  await button(page, 'Κρατήστε αντίγραφο').click();
  const text = readFileSync(await (await started).path(), 'utf8');
  await button(page, 'Διαγράψτε όλα').click();
  await button(page, 'Ναι, διαγράψτε').click();
  await expect(title(page)).toHaveText('Πόσων χρονών είσαι;');
  await asIcon(context);
  await page.reload();
  await expect(title(page)).toHaveText('Καλώς ήρθες');
  const bring = (body: string) =>
    page.locator('input[type=file]').setInputFiles({ name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from(body) });
  await bring('hello');
  await expect(page.locator('.say')).toContainText('δεν είναι αντίγραφο');
  for (const width of [320, 768]) {
    for (const size of ['100%', '200%']) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate((s) => document.documentElement.style.setProperty('font-size', s), size);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/welcome.png` });
  await bring(text);
  await expect(page.locator('.say')).toContainText('Ήρθε 1 σκάφος.');
  await expect(title(page)).toHaveText('Ποιο σκάφος;');
});

test('from the icon: a new boat goes to the ages, and Back returns', async ({ context, page, site }) => {
  await asIcon(context);
  await page.goto(site.url);
  await page.getByRole('button', { name: 'Νέο σκάφος' }).click();
  await expect(title(page)).toHaveText('Πόσων χρονών είσαι;');
  await page.goBack();
  await expect(title(page)).toHaveText('Καλώς ήρθες');
});

for (const [outcome, line] of [
  ['dismissed', 'Δεν έγινε εγκατάσταση. Τίποτα δεν άλλαξε.'],
  ['accepted', 'Είναι στη συσκευή.'],
] as const) {
  test(`installing: ${outcome}`, async ({ page, site }) => {
    await page.goto(site.url);
    await make(page);
    await button(page, 'Ρυθμίσεις').click();
    await page.evaluate((result) => {
      const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt: () => Promise.resolve(),
        userChoice: Promise.resolve({ outcome: result }),
      });
      dispatchEvent(event);
      Object.assign(window, { kept: event.defaultPrevented });
    }, outcome);
    expect(await page.evaluate(() => (window as unknown as { kept: boolean }).kept)).toBe(true);
    await button(page, 'Εγκατάσταση').click();
    if (outcome === 'accepted') await page.evaluate(() => dispatchEvent(new Event('appinstalled')));
    await expect(page.getByText(line)).toBeVisible();
    await expect(button(page, 'Εγκατάσταση')).toHaveCount(0);
  });
}

for (const text of Object.keys(HOME) as Age[]) {
  test(`iPhone steps and the update note: layout and accessibility ${text}`, async ({ browser, site }) => {
    test.slow();
    const context = await browser.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' });
    const page = await context.newPage();
    await page.goto(site.url);
    await controlled(page);
    await make(page, text);
    await nextVersion(site, page);
    await toSettingsAndBack(page, text);
    const measure = async (name: string) => {
      for (const width of [320, 390, 768, 1280]) {
        for (const size of ['100%', '200%']) {
          await page.setViewportSize({ width, height: 800 });
          await page.evaluate((s) => document.documentElement.style.setProperty('font-size', s), size);
          const at = `${name} ${width}px ${size}`;
          expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBeLessThanOrEqual(width);
          const small = await page
            .locator('button, summary, label.file')
            .evaluateAll((all) => all.filter((e) => e.getBoundingClientRect().height < 44).length);
          expect(small, at).toBe(0);
        }
      }
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
      await page.setViewportSize({ width: 390, height: 844 });
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${text}.png`, fullPage: true });
    };
    await expect(note(page)).toBeVisible();
    await measure('update');
    await button(page, 'Ρυθμίσεις').click();
    const card = page.locator('.card', { hasText: 'Στην οθόνη Αφετηρίας' }).last();
    if (text === '8–12') await card.locator('summary').click();
    await expect(card.locator('li')).toHaveCount(5);
    await measure('ios');
    const started = page.waitForEvent('download');
    await card.getByRole('button').click();
    await started;
    await expect(card.locator('.say')).toContainText('Το αντίγραφο κατεβαίνει.');
    await context.close();
  });
}
