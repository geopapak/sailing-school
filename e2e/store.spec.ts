// Runs the real store in a real browser, on a bare page of our origin.
import { expect, test as base, type Page } from '@playwright/test';
import { build } from 'vite';
import type * as StoreModule from '../src/progress/store';
import type * as BoatModule from '../src/progress/boat';
import type { Boat } from '../src/progress/types';

declare global {
  interface Window {
    P: typeof StoreModule & typeof BoatModule;
    store: StoreModule.LiveStore;
  }
}

const test = base.extend<object, { bundle: string }>({
  bundle: [
    async ({}, use) => {
      const ENTRY = 'virtual:entry';
      const result = await build({
        configFile: false,
        logLevel: 'silent',
        publicDir: false,
        plugins: [
          {
            name: 'entry',
            resolveId: (id) => (id === ENTRY ? `\0${ENTRY}` : undefined),
            load: (id) =>
              id === `\0${ENTRY}`
                ? `import * as s from '/src/progress/store.ts'; import * as b from '/src/progress/boat.ts'; window.P = { ...s, ...b };`
                : undefined,
          },
        ],
        build: { write: false, rolldownOptions: { input: ENTRY } },
      });
      const { output } = (Array.isArray(result) ? result[0] : result) as { output: { type: string; code: string }[] };
      await use(output.find((o) => o.type === 'chunk')!.code);
    },
    { scope: 'worker' },
  ],
  context: async ({ context, bundle }, use) => {
    await context.route('**/bare', (r) =>
      r.fulfill({ contentType: 'text/html', body: '<!doctype html><script type="module" src="/bare.js"></script>' }),
    );
    await context.route('**/bare.js', (r) => r.fulfill({ contentType: 'text/javascript', body: bundle }));
    await use(context);
  },
});

const A = '11111111-1111-4111-8111-111111111111';
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

async function start(page: Page) {
  await page.goto('/bare');
  await page.waitForFunction(() => 'P' in window);
  await page.evaluate(() => void (window.store = window.P.createStore({ timeout: 1500 })));
}
const save = (page: Page, skills: string[], boat = A) =>
  page.evaluate(
    async ([boatId, list]) => {
      const { P, store } = window;
      const start = (await store.load(boatId)) ?? P.newBoat(boatId, 1);
      return store.save(list.reduce((b, s) => P.earnSkill(b, s, 5), start));
    },
    [boat, skills] as const,
  );
const list = (page: Page) => page.evaluate(() => window.store.list());
const status = (page: Page) => page.evaluate(() => window.store.status());
const skills = (boats: Boat[]) => boats.map((b) => Object.keys(b.skills).sort());

/** Reads or writes the database directly, as an older, newer or broken version would. */
const raw = (page: Page, op: 'keys' | 'get' | 'put', key = 'fleet', value?: unknown) =>
  page.evaluate(
    ([o, k, v]) =>
      new Promise<unknown>((resolve, reject) => {
        const open = indexedDB.open('sailing-school');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('progress', 'readwrite');
          const s = tx.objectStore('progress');
          const r = o === 'keys' ? s.getAllKeys() : o === 'get' ? s.get(k) : s.put(v, k);
          tx.oncomplete = () => (open.result.close(), resolve(r.result));
          tx.onabort = () => reject(tx.error);
        };
      }),
    [op, key, value] as const,
  );
const failWrites = (page: Page, on: boolean) =>
  page.evaluate((fail) => {
    const proto = IDBObjectStore.prototype as unknown as { put: unknown; original?: unknown };
    proto.original ??= proto.put;
    proto.put = fail
      ? () => {
          throw new DOMException('full', 'QuotaExceededError');
        }
      : proto.original;
  }, on);

test('progress survives a reload, with its time', async ({ page }) => {
  await start(page);
  expect(await save(page, ['tack'])).toBe('saved');
  expect((await status(page)).savedAt).toBeGreaterThan(0);
  await start(page);
  expect(skills(await list(page))).toEqual([['tack']]);
  expect(await status(page)).toEqual({ savedAt: expect.any(Number), failing: false, readOnly: false, rescued: false });
  expect((await status(page)).savedAt).toBeGreaterThan(1e12);
});

test('two tabs that write at the same time lose no skill', async ({ context }) => {
  const [one, two] = [await context.newPage(), await context.newPage()];
  await start(one);
  await start(two);
  await save(one, ['first']);
  const burst = (page: Page, name: string) =>
    page.evaluate(
      async ([boatId, n]) => {
        const { P, store } = window;
        const mine = (await store.load(boatId))!;
        await Promise.all(Array.from({ length: 20 }, (_, i) => store.save(P.earnSkill(mine, `${n}${i}`, 5))));
      },
      [A, name] as const,
    );
  await Promise.all([burst(one, 'a'), burst(two, 'b')]);
  expect(Object.keys((await list(one))[0]!.skills)).toHaveLength(41);
  expect(await list(two)).toEqual(await list(one));
});

test('a page closed in the middle of writing leaves the last complete record', async ({ context }) => {
  const first = await context.newPage();
  await start(first);
  expect(await save(first, ['sure'])).toBe('saved');
  for (let i = 0; i < 5; i++) {
    const page = await context.newPage();
    await start(page);
    await page.evaluate((boatId) => {
      const { P, store } = window;
      for (let n = 0; n < 50; n++) void store.save(P.earnSkill(P.newBoat(boatId, 1), `x${n}`, 5));
    }, A);
    await page.close();
  }
  await start(first);
  // The browser may hold the database a little after a page dies. The app tries again, and so do we.
  let boats: Boat[] = [];
  await expect
    .poll(async () => {
      boats = await list(first);
      return (await status(first)).failing;
    }, { timeout: 15_000 })
    .toBe(false);
  expect(boats).toHaveLength(1);
  expect(boats[0]!.skills).toHaveProperty('sure');
  expect((await status(first)).rescued).toBe(false);
});

test('an aborted transaction changes nothing', async ({ page }) => {
  await start(page);
  await save(page, ['sure']);
  const before = await raw(page, 'get');
  await failWrites(page, true);
  expect(await save(page, ['tack'])).toBe('memory');
  await failWrites(page, false);
  expect(await raw(page, 'get')).toEqual(before);
});

test('a boat deleted in one tab is not brought back by another', async ({ context }) => {
  const [one, two] = [await context.newPage(), await context.newPage()];
  await start(one);
  await start(two);
  await save(one, ['tack']);
  const [boat] = await list(two);
  await one.evaluate((b) => window.store.remove(b), A);
  expect(await two.evaluate((b) => window.store.save(b), boat!)).toBe('removed');
  expect(await one.evaluate((b) => window.store.save(b), boat!)).toBe('removed');
  expect(await list(one)).toEqual([]);
});

test('full storage: the player goes on, is told, and it is saved when there is room', async ({ page }) => {
  await start(page);
  await save(page, ['tack']);
  await failWrites(page, true);
  expect(await save(page, ['gybe'])).toBe('memory');
  expect(await save(page, ['new'], id(2))).toBe('memory');
  expect((await status(page)).failing).toBe(true);
  expect(skills(await list(page))).toEqual([['gybe', 'tack'], ['new']]);
  expect(await page.evaluate(() => window.store.exportBackup())).toContain('gybe');
  await failWrites(page, false);
  expect(await list(page)).toHaveLength(2);
  expect((await status(page)).failing).toBe(false);
  await start(page);
  expect(skills(await list(page)).sort()).toEqual([['gybe', 'tack'], ['new']]);
});

test('calls that overlap while storage comes and goes lose nothing', async ({ page }) => {
  await start(page);
  await save(page, ['sure']);
  await page.evaluate(async (boatId) => {
    const { P, store } = window;
    const put = IDBObjectStore.prototype.put;
    let n = 0;
    IDBObjectStore.prototype.put = function (...args) {
      n++;
      if (n % 7 < 4) throw new DOMException('full', 'QuotaExceededError');
      return put.apply(this, args);
    };
    const boat = (await store.load(boatId))!;
    await Promise.all(Array.from({ length: 40 }, (_, i) => store.save(P.earnSkill(boat, `s${i}`, 5))));
    IDBObjectStore.prototype.put = put;
    await store.list();
  }, A);
  await start(page);
  expect(Object.keys((await list(page))[0]!.skills)).toHaveLength(41);
});

test('a boat that no longer fits stays in memory, and is not reported as saved', async ({ context }) => {
  const [one, two] = [await context.newPage(), await context.newPage()];
  await start(one);
  await start(two);
  await failWrites(one, true);
  expect(await save(one, ['mine'])).toBe('memory');
  for (let n = 0; n < 6; n++) await save(two, ['tack'], id(n));
  await failWrites(one, false);
  await list(one);
  expect(skills(await list(one))).toContainEqual(['mine']);
  expect((await status(one)).failing).toBe(true);
  await two.evaluate((b) => window.store.remove(b), id(0));
  await list(one);
  expect(skills(await list(two))).toContainEqual(['mine']);
  expect((await status(one)).failing).toBe(false);
});

test('deleting fails loudly when the device cannot do it', async ({ page }) => {
  await start(page);
  await save(page, ['tack']);
  await failWrites(page, true);
  await expect(page.evaluate((b) => window.store.remove(b), A)).rejects.toThrow('not removed');
  await page.evaluate(() => {
    IDBObjectStore.prototype.clear = () => {
      throw new DOMException('no', 'UnknownError');
    };
  });
  await expect(page.evaluate(() => window.store.removeAll())).rejects.toThrow('not removed');
  expect(await list(page)).toHaveLength(1);
});

for (const [name, script] of [
  ['refused', () => void (IDBFactory.prototype.open = () => { throw new DOMException('no', 'SecurityError'); })],
  ['hanging', () => {
    // A request that never answers, as some browsers give after the app was in the background.
    const silent = () => Object.create(IDBOpenDBRequest.prototype, { addEventListener: { value: () => undefined } });
    IDBFactory.prototype.open = silent;
  }],
] as const) {
  test(`storage ${name}: plays from memory and says so`, async ({ page }) => {
    await page.addInitScript(script);
    await start(page);
    expect(await save(page, ['tack'])).toBe('memory');
    expect(skills(await list(page))).toEqual([['tack']]);
    expect((await status(page)).failing).toBe(true);
    await page.evaluate((b) => window.store.remove(b), A);
    expect(await list(page)).toEqual([]);
  });
}

test('six boats at most, in memory too', async ({ page }) => {
  await page.addInitScript(() => void (IDBFactory.prototype.open = () => { throw new Error('no'); }));
  await start(page);
  for (let n = 0; n < 6; n++) expect(await save(page, ['tack'], id(n))).toBe('memory');
  expect(await save(page, ['tack'], id(7))).toBe('full');
});

test('a lost connection is opened again', async ({ page }) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      const request = open.apply(this, args);
      request.addEventListener('success', () => Object.assign(window, { connection: request.result }));
      return request;
    };
  });
  await start(page);
  await save(page, ['tack']);
  await page.evaluate(() => (window as unknown as { connection: IDBDatabase }).connection.close());
  const result = await page.evaluate(async (boatId) => {
    let failed = false;
    window.store.subscribe(() => (failed ||= window.store.status().failing));
    const saved = await window.store.save(window.P.earnSkill(window.P.newBoat(boatId, 1), 'gybe', 5));
    return [saved, failed];
  }, A);
  expect(result).toEqual(['saved', false]);
  expect(skills(await list(page))).toEqual([['gybe', 'tack']]);
});

test('an upgrade in a new tab is not blocked, and the old tab becomes read-only', async ({ context }) => {
  const [old, fresh] = [await context.newPage(), await context.newPage()];
  await start(old);
  await save(old, ['tack']);
  await start(fresh);
  const told = old.evaluate(() => new Promise<void>((done) => window.store.subscribe(done)));
  const upgrade = fresh.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const r = indexedDB.open('sailing-school', 2);
        r.onsuccess = () => (r.result.close(), resolve('upgraded'));
        setTimeout(() => resolve('blocked'), 3000);
      }),
  );
  expect(await upgrade).toBe('upgraded');
  await told;
  expect((await status(old)).readOnly).toBe(true);
  expect(await save(old, ['gybe'])).toBe('memory');
  expect(skills((await raw(fresh, 'get') as { boats: Boat[] }).boats)).toEqual([['tack']]);
  await start(old); // the old version opened again after the upgrade
  await list(old);
  expect(await status(old)).toMatchObject({ readOnly: true, failing: false });
});

test('data of a newer version is never overwritten', async ({ page }) => {
  await start(page);
  await save(page, ['tack']);
  await raw(page, 'put', 'fleet', { schema: 2, future: 'x' });
  await start(page);
  expect(await save(page, ['gybe'])).toBe('memory');
  expect(await status(page)).toMatchObject({ readOnly: true, savedAt: 0 });
  await expect(page.evaluate(() => window.store.removeAll())).rejects.toThrow('not removed');
  expect(await raw(page, 'get')).toEqual({ schema: 2, future: 'x' });
  expect(await raw(page, 'keys')).toEqual(['fleet']);
});

test('broken data is set aside, readable boats stay', async ({ page }) => {
  await start(page);
  await save(page, ['tack']);
  const good = (await raw(page, 'get')) as { schema: 1; boats: unknown[] };
  const broken = { schema: 1, boats: [...good.boats, { id: 'x' }] };
  await raw(page, 'put', 'fleet', broken);
  await start(page);
  expect(skills(await list(page))).toEqual([['tack']]);
  expect((await status(page)).rescued).toBe(true);
  const keys = (await raw(page, 'keys')) as string[];
  expect(keys).toHaveLength(2);
  expect(await raw(page, 'get', keys.find((k) => k.startsWith('broken-')))).toEqual(broken);
  await raw(page, 'put', 'fleet', 'garbage');
  expect(await list(page)).toEqual([]);
  expect(await raw(page, 'keys')).toHaveLength(3);
});

test('delete all leaves nothing on the device', async ({ page }) => {
  await start(page);
  await save(page, ['tack']);
  await raw(page, 'put', 'broken-1', 'old');
  await page.evaluate(() => window.store.removeAll());
  expect(await raw(page, 'keys')).toEqual([]);
  expect(await save(page, ['tack'])).toBe('removed');
});

test('export, delete all, restore gives the same', async ({ page }) => {
  await start(page);
  await save(page, ['tack']);
  await save(page, ['gybe'], id(2));
  const before = await list(page);
  const text = await page.evaluate(() => window.store.exportBackup());
  await page.evaluate(() => window.store.removeAll());
  const restore = () => page.evaluate((t) => window.store.importBackup(t), text);
  expect(await restore()).toEqual({ status: 'ok', total: 2, came: 2 });
  expect(await list(page)).toEqual(before);
  await restore();
  expect(await list(page)).toEqual(before);
  expect(await save(page, ['more'])).toBe('saved');
  expect(await page.evaluate(() => window.store.importBackup('x'))).toEqual({ status: 'not-ours' });
});

test('restore works from memory when the device cannot store', async ({ page }) => {
  await start(page);
  await save(page, ['tack']);
  const text = await page.evaluate(() => window.store.exportBackup());
  await page.evaluate(() => window.store.removeAll());
  await failWrites(page, true);
  expect((await page.evaluate((t) => window.store.importBackup(t), text)).status).toBe('ok');
  expect(skills(await list(page))).toEqual([['tack']]);
  await failWrites(page, false);
  await list(page);
  await start(page);
  expect(skills(await list(page))).toEqual([['tack']]);
});
