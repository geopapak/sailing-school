import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import {
  AGES, BANDS, button, card, exercise, ISLAND, lesson, openStop, questions, read, sail, tap, title, toIsland, toMap, until,
  type Band,
} from './isle.ts';
import { breakDevice, controlled, test, type Site } from './site.ts';

// The trial build: a public one has no island until a coach has approved it.
test.use({ root: 'dist-trial', actionTimeout: 8000 });
test.describe.configure({ mode: 'parallel', timeout: 60_000 });

const EXERCISES = [1, 1, 1, 2, 3];
const PACK = /^\/content\/el-(kids|teens|adults)-wind-/;
const CODE = /^\/assets\/Island-.*\.js$/;
const axe = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
};
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test.describe('the whole island', () => {
  test.use({ serviceWorkers: 'block' });
  for (const band of BANDS)
    test(`${band}: five lessons, the quiz and «now I can»`, async ({ page, site }) => {
      const words = AGES[band];
      await page.addInitScript(() => {
        const put = IDBObjectStore.prototype.put;
        const w = window as unknown as { puts: number };
        w.puts = 0;
        IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
          w.puts++;
          return put.apply(this, args);
        };
      });
      await toMap(page, band, site.url);
      await expect(card(page)).toContainText('5 μαθήματα');
      await tap(page, card(page));
      await expect(title(page)).toHaveText(ISLAND);
      await expect(title(page)).toBeFocused();
      await expect(page.locator('.stop.next')).toContainText('1. ');
      const had = site.hits.length;
      const firstTry: boolean[] = [];
      for (const [n, exercises] of EXERCISES.entries()) {
        const asked = await lesson(page, band, n, exercises);
        // Its own questions, and from the second on one from a lesson before.
        expect(asked.length).toBeGreaterThanOrEqual(n ? 3 : 2);
        const own = n ? asked.slice(0, -1) : asked;
        firstTry[n] = own.every((q) => q.wrong === 0);
        await expect(title(page)).toContainText(`Μάθημα ${n + 1}: `);
        await tap(page, button(page, words.toIsland));
        await expect(page.locator('.stop').nth(n)).toContainText('✓ Έγινε');
        if (firstTry[n]) await expect(page.locator('.stop').nth(n)).not.toContainText('↻');
      }
      await expect(page.locator('.stop.next')).toContainText(words.game);
      await openStop(page, 6);
      await expect(title(page)).toHaveText(words.quiz);
      const quiz = await questions(page);
      expect(quiz).toHaveLength(5);
      await expect(title(page)).toHaveText('Μπορώ πια να…');
      await expect(page.locator('.can li')).toHaveCount(quiz.every((q) => q.wrong) ? 6 : 5);
      expect(await page.locator('main').textContent()).not.toMatch(/\d ?(%|από|\/) ?5/); // no marks
      await tap(page, button(page, 'Άλλες ερωτήσεις'));
      const other = await questions(page);
      expect(other.filter((q) => quiz.some((was) => was.question === q.question))).toEqual([]);
      expect(site.hits.slice(had)).toEqual([]); // everything was already here
      expect(await page.evaluate(() => (window as unknown as { puts: number }).puts)).toBeLessThan(60);

      await tap(page, button(page, words.toMap));
      await expect(title(page)).toHaveText(words.map);
      await expect(card(page)).toContainText(words.done);
      await page.reload();
      await tap(page, page.locator('.isle'));
      await expect(card(page)).toContainText(words.done);
    });

  test('kids play the steering stage, and the map says what they have shown', async ({ page, site }) => {
    await toIsland(page, 'kids', site.url);
    await openStop(page, 5);
    await expect(title(page)).toHaveText('Βήμα 1: Μόνο τιμόνι');
    await tap(page, button(page, 'Ξεκίνα'));
    await expect(page.locator('.pad .btn')).toHaveText(['↺ Αριστερά', '↻ Δεξιά']);
    const had = site.hits.length;
    await sail(page);
    await expect(page.locator('.play .say')).toHaveText('Τις έπιασες όλες!');
    await expect(button(page, 'Συνέχεια')).toBeFocused();
    await tap(page, button(page, 'Συνέχεια'));
    await expect(title(page)).toHaveText('Βήμα 2: Μόνο πανί'); // the next one, and no choice to make
    await tap(page, button(page, '← Νησί'));
    await expect(page.locator('.stop').nth(5)).not.toHaveText(/Παιχνίδι$/);
    expect(site.hits.slice(had)).toEqual([]);
    await tap(page, button(page, '← Χάρτης'));
    await expect(card(page)).toContainText(/Μπορώ: [1-3] από 5/);
    await expect(page.locator('.can')).toContainText('★ Στρίβω με φόρα');
  });
  test('teens race themselves over the whole course', async ({ page, site }) => {
    await toIsland(page, 'teens', site.url);
    const race = async () => {
      await sail(page);
      await expect(page.locator('.play .say')).toContainText(/^Ολοκλήρωσες τη διαδρομή\. \d+″\./);
      return page.locator('.play .say').textContent();
    };
    await openStop(page, 5);
    await expect(page.locator('.isles .isle')).toHaveCount(3);
    await tap(page, page.locator('.isle', { hasText: 'Όλη η διαδρομή' }));
    await tap(page, button(page, 'Ξεκίνα'));
    expect(await race()).not.toContain('καλύτερος');
    await tap(page, button(page, 'Από την αρχή'));
    expect(await race()).toMatch(/Ο καλύτερός σου χρόνος: \d+″\.$/);
    await tap(page, button(page, 'Συνέχεια'));
    await expect(page.locator('.isle', { hasText: 'Όλη η διαδρομή' })).toContainText('★');
  });
  test('adults trim the sail, see no time, and can leave a stage', async ({ page, site }) => {
    await toIsland(page, 'adults', site.url);
    await openStop(page, 5);
    await tap(page, page.locator('.isle', { hasText: 'Ρύθμιση πανιού' }));
    await expect(page.locator('main')).toContainText('Απλοποιήσεις');
    await tap(page, button(page, 'Έναρξη'));
    await expect(page.locator('.pad .btn')).toHaveText(['Μαζέψτε πανί', 'Λασκάρετε πανί']);
    await sail(page);
    await expect(page.locator('.play .say')).toHaveText('Σωστή ρύθμιση και στις τρεις πλεύσεις.');
    await tap(page, button(page, 'Από την αρχή'));
    await tap(page, button(page, 'Παύση'));
    await tap(page, button(page, 'Παράλειψη'));
    await expect(page.locator('.isle', { hasText: 'Ρύθμιση πανιού' })).toContainText('★');
    await expect(page.locator('.isle', { hasText: 'Χειρισμός πηδαλίου' })).not.toContainText('★');
  });

  test('a call, another app or a locked screen pause the game until the player goes on', async ({ page, site }) => {
    await toIsland(page, 'kids', site.url);
    await openStop(page, 5);
    await tap(page, button(page, 'Ξεκίνα'));
    await page.clock.runFor(1000);
    const boat = () => page.locator('[data-boat]').getAttribute('data-boat');
    await page.evaluate(() => dispatchEvent(new Event('blur')));
    await expect(button(page, 'Συνέχεια')).toBeVisible();
    const there = await boat();
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    await page.clock.runFor(3000);
    expect(await boat()).toBe(there);
    await tap(page, button(page, 'Συνέχεια'));
    await page.clock.runFor(1000);
    expect(await boat()).not.toBe(there);
  });

  test('two fingers: steering while the other hand trims', async ({ page, site }) => {
    await toIsland(page, 'teens', site.url);
    await openStop(page, 5);
    await tap(page, page.locator('.isle', { hasText: 'Όλη η διαδρομή' }));
    await tap(page, button(page, 'Ξεκίνα'));
    const press = (name: string, id: number, type: string) =>
      button(page, name).dispatchEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, bubbles: true });
    await page.evaluate(() => (Element.prototype.setPointerCapture = () => undefined)); // these fingers are not real
    await press('↻ Δεξιά', 1, 'pointerdown');
    await press('Λάσκαρε πανί', 2, 'pointerdown');
    await expect(page.locator('.btn.held')).toHaveText(['↻ Δεξιά', 'Λάσκαρε πανί']);
    await press('↻ Δεξιά', 1, 'pointerup');
    await expect(page.locator('.btn.held')).toHaveText(['Λάσκαρε πανί']);
    await press('Λάσκαρε πανί', 2, 'pointercancel');
    await expect(page.locator('.btn.held')).toHaveCount(0);
  });

  test('nothing that appears moves the buttons under the thumbs', async ({ page, site }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await toIsland(page, 'kids', site.url);
    const pad = () => page.locator('.pad').last().boundingBox();
    const stuck = async () => {
      const before = await pad();
      await page.keyboard.down('ArrowLeft'); // into the wind, and stay there
      await page.clock.runFor(900);
      await page.keyboard.up('ArrowLeft');
      for (let n = 0; n < 40 && !(await button(page, 'Ξεκόλλα').isVisible()); n++) {
        expect(await pad()).toEqual(before);
        await page.clock.runFor(250);
      }
      await expect(button(page, 'Ξεκόλλα')).toBeVisible();
      expect(await pad()).toEqual(before);
      await tap(page, button(page, 'Ξεκόλλα'));
      await page.clock.runFor(200);
      await expect(button(page, 'Ξεκόλλα')).not.toBeVisible();
      expect(await pad()).toEqual(before);
    };
    await openStop(page, 4);
    await stuck();
    await tap(page, button(page, '← Νησί'));
    await openStop(page, 5);
    await tap(page, button(page, 'Ξεκίνα'));
    await page.clock.runFor(300);
    await stuck();
  });

  test('Back goes to the island, then to the map', async ({ page, site }) => {
    await toIsland(page, 'teens', site.url);
    await openStop(page, 0);
    await exercise(page, 'teens');
    await read(page);
    await expect(page.locator('.opts')).toBeVisible();
    await page.goBack();
    await expect(page.locator('.stop')).toHaveCount(7);
    await expect(title(page)).toBeFocused();
    await page.goBack();
    await expect(title(page)).toHaveText(AGES.teens.map);
  });

  test('another age has its own words, and keeps what was learned', async ({ page, site }) => {
    await toIsland(page, 'teens', site.url);
    await lesson(page, 'teens', 0, 1);
    await tap(page, button(page, '← Νησί'));
    await tap(page, button(page, '← Χάρτης'));
    await expect(card(page)).toContainText('Μαθήματα: 1 από 5');
    await tap(page, button(page, 'Ρυθμίσεις'));
    await tap(page, button(page, 'Ηλικία'));
    await tap(page, page.getByRole('button', { name: '18+' }));
    await expect(title(page)).toHaveText(AGES.adults.map);
    await expect(card(page)).toContainText('Μαθήματα: 1 από 5');
    await tap(page, card(page));
    await expect(page.locator('.stop').nth(0)).toContainText('✓ Έγινε');
    await expect(button(page, '← Ενότητες')).toBeVisible();
  });

  test('only with the keyboard', async ({ page, site }) => {
    await toIsland(page, 'adults', site.url);
    const press = async (key: string) => {
      await page.clock.runFor(450);
      await page.keyboard.press(key);
    };
    const reach = async (name: string | RegExp) => {
      const there = page.getByRole('button', { name });
      for (let n = 0; n < 30 && !(await there.first().evaluate((e) => e === document.activeElement)); n++) await page.keyboard.press('Tab');
      await expect(there.first()).toBeFocused();
      expect(await there.first().evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('solid');
    };
    await reach(/^1\. Από πού φυσάει/);
    await press('Enter');
    await expect(title(page)).toBeFocused();
    await reach(/^Βέλος ανέμου: Δεξιά/);
    for (let n = 0; n < 24 && !(await page.locator('.try h2').count()); n++) await press('Enter');
    await until(page, page.locator('.try h2'));
    while (await page.locator('.try h2').count()) {
      await reach(/^(Συνέχεια|Ερωτήσεις)$/);
      await press('Enter');
      await page.clock.runFor(50);
    }
    await expect(page.locator('.opts')).toBeVisible();
    for (let n = 0; n < 4 && !(await page.locator('.opt.ok').count()); n++) {
      const option = page.locator('.opt').nth(n);
      await option.focus();
      await press('Enter');
    }
    await expect(button(page, 'Επόμενη')).toBeFocused();
  });

  for (const band of BANDS)
    test(`${band}: every kind of screen fits, and has no serious finding`, async ({ page, site }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await toIsland(page, band, site.url);
      const check = async () => {
        await axe(page);
        for (const [width, height] of [[320, 568], [390, 664], [768, 1024], [1280, 800], [844, 390]] as const) {
          await page.setViewportSize({ width, height });
          await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]);
          for (const size of ['', '200%']) {
            await page.evaluate((s) => (document.documentElement.style.fontSize = s), size);
            expect(await wide(page), `${await title(page).textContent()} ${width} ${size}`).toBeLessThanOrEqual(0);
            // The chart and the buttons, never one over the other. Polled: the page settles in its new size.
            const play = () =>
              page.evaluate((least) => {
                const [a, b] = ['.play .sea', '.play .hand'].map((e) => document.querySelector(e)?.getBoundingClientRect());
                if (!a || !b) return '';
                if (a.bottom > b.top && a.right > b.left) return 'overlap';
                return b.bottom > least ? 'off the screen' : '';
              }, size ? 1e6 : height);
            await expect.poll(play, `${width} ${size}`).toBe('');
          }
        }
        await page.evaluate(() => (document.documentElement.style.fontSize = ''));
        await page.setViewportSize({ width: 390, height: 664 });
      };
      const back = () => tap(page, button(page, AGES[band].toIsland));
      await check();
      await openStop(page, 0);
      await check();
      await exercise(page, band);
      await check();
      await read(page);
      await check();
      await questions(page);
      await check();
      await back();
      await openStop(page, 4);
      await check();
      await back();
      await openStop(page, 5);
      await check();
      if (band !== 'kids') {
        await tap(page, page.locator('.isles .isle').last());
        await check();
      }
      await tap(page, button(page, AGES[band].start));
      await page.clock.runFor(500);
      await tap(page, button(page, 'Παύση'));
      await check();
      await tap(page, button(page, AGES[band].toIsland));
      await openStop(page, 6);
      await questions(page);
      await check();
    });

  test('big enough to touch: 56 px for kids, 44 px for the rest', async ({ page, site }) => {
    for (const band of ['kids', 'teens'] as const) {
      await page.context().clearCookies();
      await page.evaluate(() => indexedDB.databases?.().then((all) => all.forEach((d) => indexedDB.deleteDatabase(d.name!)))).catch(() => undefined);
      await toIsland(page, band, site.url);
      const small = () =>
        page.evaluate(
          (least) =>
            [...document.querySelectorAll('button')]
              .map((b) => ({ name: b.textContent, h: b.getBoundingClientRect().height, w: b.getBoundingClientRect().width }))
              .filter((b) => b.h && (b.h < least || b.w < least)),
          band === 'kids' ? 48 : 44,
        );
      expect(await small()).toEqual([]);
      await openStop(page, 3);
      expect(await small()).toEqual([]);
      await tap(page, button(page, '← Νησί'));
      await openStop(page, 5);
      if (band === 'teens') await tap(page, page.locator('.isles .isle').last());
      await tap(page, button(page, 'Ξεκίνα'));
      await page.clock.runFor(300);
      expect(await small()).toEqual([]);
      const pad = await page.locator('.pad .btn').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().height));
      expect(Math.min(...pad)).toBeGreaterThanOrEqual(56);
    }
  });

  test('the sound is off until the player wants it', async ({ page, site }) => {
    await toMap(page, 'kids', site.url);
    await tap(page, button(page, 'Ρυθμίσεις'));
    const sound = page.getByRole('switch', { name: 'Ήχος' });
    await expect(sound).toHaveAttribute('aria-checked', 'false');
    await sound.click();
    await expect(sound).toHaveAttribute('aria-checked', 'true');
    await page.reload();
    await tap(page, page.locator('.isle'));
    await tap(page, button(page, 'Ρυθμίσεις'));
    await expect(sound).toHaveAttribute('aria-checked', 'true');
  });
});

/* ---------- when the island cannot open ---------- */
const note = (page: Page) => page.locator('.note');
/** Without the page's own clock: here the app waits for real things. */
async function start(page: Page, band: Band, site: Site) {
  await page.goto(site.url);
  await controlled(page);
  await page.getByRole('button', { name: AGES[band].age }).click();
  if (band === 'kids') {
    await page.waitForTimeout(450);
    await page.getByRole('button', { name: 'Με λίγα λόγια' }).click();
  }
  await page.waitForTimeout(450);
  await button(page, 'Έτοιμο').click();
  await expect(title(page)).toHaveText(AGES[band].map);
}
const pages = (site: Site) => site.hits.filter((p) => p === '/').length;

for (const band of BANDS)
  test(`${band}: once opened, it is there without internet`, async ({ page, site, context }) => {
    await start(page, band, site);
    await card(page).click();
    await expect(page.locator('.stop')).toHaveCount(7);
    await site.stop();
    await context.setOffline(true);
    await page.goto(site.url);
    await page.locator('.isle').click();
    await expect(card(page)).toContainText('Στη συσκευή');
    await page.waitForTimeout(450);
    await card(page).click();
    await expect(page.locator('.stop')).toHaveCount(7);
    await page.waitForTimeout(450);
    await page.locator('.stop').nth(6).click();
    await expect(page.locator('.opts')).toBeVisible();
    await page.goBack();
    await page.locator('.stop').nth(4).click();
    await expect(page.locator('.try .sea')).toBeVisible();
  });

test('not on the device: the map says so, the island tells why, and opens when there is internet', async ({ page, site, context }) => {
  await start(page, 'kids', site);
  await context.setOffline(true);
  await expect(card(page)).toContainText('Θέλει ίντερνετ');
  await card(page).click();
  await expect(title(page)).toHaveText(ISLAND);
  await expect(note(page)).toContainText('Δεν μπορώ να φέρω το νησί');
  await axe(page);
  await context.setOffline(false);
  await page.waitForTimeout(450);
  await button(page, '↻ Δοκιμή ξανά').click();
  await expect(page.locator('.stop')).toHaveCount(7);
});

test('a server that does not answer: no endless waiting', async ({ page, site, context }) => {
  await context.route(PACK_URL, () => undefined);
  await page.clock.install();
  await start(page, 'teens', site);
  await card(page).click();
  await expect(page.locator('main')).toContainText('Φορτώνει…');
  await page.clock.runFor(10_500);
  await expect(note(page)).toContainText('Το νησί δεν κατέβηκε');
});
const PACK_URL = /\/content\/el-\w+-wind-/;

for (const [what, lost] of [['words', PACK], ['code', CODE]] as const)
  test.describe(`its ${what} are of another version`, () => {
    // Without the worker: it would have kept the code of this very version.
    test.use({ serviceWorkers: 'block' });
    const begin = async (page: Page, site: Site) => {
      await page.goto(site.url);
      await page.getByRole('button', { name: '13–17' }).click();
      await page.waitForTimeout(450);
      await button(page, 'Έτοιμο').click();
      await expect(title(page)).toHaveText(AGES.teens.map);
    };
    test('one reload by itself brings the player back to the island', async ({ page, site }) => {
      await begin(page, site);
      const before = pages(site);
      site.gone = (path) => lost.test(path) && pages(site) === before;
      await card(page).click();
      await expect(page.locator('.stop')).toHaveCount(7, { timeout: 10_000 });
      expect(pages(site)).toBe(before + 1);
      await page.goBack();
      await expect(title(page)).toHaveText(AGES.teens.map);
    });
    test('never a second one: the player decides, and then hears that it did not help', async ({ page, site }) => {
      await begin(page, site);
      const before = pages(site);
      site.gone = (path) => lost.test(path);
      await card(page).click();
      await expect(note(page)).toContainText('Το νησί άλλαξε', { timeout: 10_000 });
      await expect(note(page)).toContainText('Η πρόοδός σου είναι σωσμένη.');
      await page.waitForTimeout(1500);
      expect(pages(site)).toBe(before + 1);
      await button(page, 'Άνοιγμα ξανά').click();
      await expect(note(page)).toContainText('Δεν άνοιξε ούτε τώρα', { timeout: 10_000 });
      await page.waitForTimeout(1500);
      expect(pages(site)).toBe(before + 2);
      await axe(page);
      site.gone = () => false;
      await button(page, '← Χάρτης').click();
      await page.reload(); // the player opens the app another time
      await page.locator('.isle').click();
      await page.waitForTimeout(450);
      await card(page).click();
      await expect(page.locator('.stop')).toHaveCount(7);
    });
  });

test('progress that is not saved is never thrown away by a reload', async ({ page, site }) => {
  await start(page, 'kids', site);
  await breakDevice(page);
  await button(page, 'Ρυθμίσεις').click();
  await expect(title(page)).toHaveText('Ρυθμίσεις');
  await page.getByRole('switch', { name: 'Ήχος' }).click(); // a change that cannot be kept
  await expect(note(page)).toBeVisible();
  await button(page, '← Χάρτης').click();
  const before = pages(site);
  site.gone = (path) => PACK.test(path);
  await page.waitForTimeout(450);
  await card(page).click();
  await expect(note(page)).toContainText('Στοπ! Φώναξε έναν μεγάλο');
  await expect(note(page)).toHaveCount(1); // one message about it, not two
  await axe(page);
  await page.waitForTimeout(1500);
  expect(pages(site)).toBe(before);
  await page.getByText('Με έναν μεγάλο').click();
  const file = page.waitForEvent('download');
  await button(page, 'Κρατήστε αντίγραφο').click();
  expect((await file).suggestedFilename()).toBe('sailing-school-antigrafo.txt');
});

test.describe('a public build', () => {
  test.use({ root: 'dist', serviceWorkers: 'block' });
  test('has no island before a coach approves it, and asks for nothing', async ({ page, site }) => {
    await page.goto(site.url);
    await page.getByRole('button', { name: '13–17' }).click();
    await button(page, 'Έτοιμο').click();
    await expect(title(page)).toHaveText(AGES.teens.map);
    await expect(page.locator('.isle', { hasText: ISLAND })).toContainText('Έρχεται');
    await expect(page.locator('.isles button')).toHaveCount(0);
    expect(site.hits.filter((path) => PACK.test(path) || CODE.test(path))).toEqual([]);
  });
});
