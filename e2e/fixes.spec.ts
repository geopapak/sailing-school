// The faults found by the UI/UX check of 2026-12-01, one test each.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function make(page: Page, text = '18+', home = 'Θεματικές ενότητες') {
  await page.getByRole('button', { name: text }).click();
  if (text === '8–12') await page.waitForTimeout(450); // not taken for a double tap
  if (text === '8–12') await page.getByRole('button', { name: 'Με λίγα λόγια' }).click();
  await button(page, 'Έτοιμο').click();
  await expect(title(page)).toHaveText(home);
}
const settings = async (page: Page) => {
  await button(page, 'Ρυθμίσεις').click();
  await expect(title(page)).toHaveText('Ρυθμίσεις');
};
const failing = (page: Page) =>
  page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('no', 'SecurityError');
    };
  });

test('a double tap does not press the next screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await make(page);
  await settings(page);
  const box = (await button(page, 'Ηλικία').boundingBox())!;
  for (let y = box.y + 8; y < box.y + box.height; y += 12) {
    await page.mouse.dblclick(box.x + box.width / 2, y, { delay: 5 });
    await expect(title(page)).toHaveText('Πόσων χρονών είσαι;');
    await page.waitForTimeout(450);
    await button(page, '← Πίσω').click();
    await expect(title(page)).toHaveText('Ρυθμίσεις');
    await page.waitForTimeout(450);
  }
});

test('changing age shows the current one, and a way back', async ({ page }) => {
  await page.goto('/');
  await expect(button(page, '← Πίσω')).toHaveCount(0);
  await make(page);
  await settings(page);
  await button(page, 'Ηλικία').click();
  await expect(page.locator('[aria-current]')).toContainText('18+');
  await expect(page.locator('[aria-current]')).toContainText('Τώρα');
  await button(page, '← Πίσω').click();
  await expect(title(page)).toHaveText('Ρυθμίσεις');
});

test('after another boat, or a reload, Back leaves the app at once', async ({ page }) => {
  await page.goto('/icon.svg');
  await page.goto('/');
  await make(page);
  await settings(page);
  await button(page, 'Άλλο σκάφος').click();
  await expect(title(page)).toHaveText('Ποιο σκάφος;');
  await page.locator('.isle').click();
  await settings(page);
  await page.reload();
  await expect(title(page)).toHaveText('Ποιο σκάφος;');
  await expect.poll(() => page.evaluate(() => history.state.path)).toEqual(['start']);
  await page.goBack();
  expect(page.url()).toContain('icon.svg');
});

test('the map and the settings do not pile up in the history', async ({ page }) => {
  await page.goto('/');
  await make(page);
  const size = await page.evaluate(() => history.state.path.length);
  for (let n = 0; n < 3; n++) {
    await settings(page);
    await button(page, '← Ενότητες').click();
    await expect(title(page)).toHaveText('Θεματικές ενότητες');
  }
  expect(await page.evaluate(() => history.state.path.length)).toBe(size);
});

for (const [text, home, keep] of [
  ['8–12', 'Πού θα ταξιδέψουμε;', 'Κρατήστε αντίγραφο'],
  ['13–17', 'Διάλεξε νησί', 'Κράτα αντίγραφο'],
  ['18+', 'Θεματικές ενότητες', 'Κρατήστε αντίγραφο'],
] as const) {
  test(`"not saved" is seen at once, with a way out: ${text}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await failing(page);
    await page.goto('/');
    await make(page, text, home);
    await expect(page.locator('.note h2')).toBeInViewport();
    await expect(page.locator('.sr[role=status]')).not.toBeEmpty();
    if (text === '8–12') {
      await expect(button(page, keep)).toBeHidden();
      await page.getByText('Μαζί με έναν μεγάλο').click();
    }
    const started = page.waitForEvent('download');
    await button(page, keep).click();
    await started;
    await expect(page.locator('.note')).toContainText('Το αντίγραφο κατεβαίνει.');
  });
}

test('while the device does not store, the backup has the latest change', async ({ page }) => {
  await failing(page);
  await page.goto('/');
  await make(page);
  await settings(page);
  await button(page, 'Χρώμα και όνομα').click();
  await page.getByRole('radio', { name: 'Λιλά' }).check();
  await button(page, 'Έτοιμο').click();
  await expect(title(page)).toHaveText('Θεματικές ενότητες');
  await page.waitForTimeout(300);
  const started = page.waitForEvent('download');
  await button(page, 'Κρατήστε αντίγραφο').click();
  const { readFileSync } = await import('node:fs');
  expect(readFileSync(await (await started).path(), 'utf8')).toContain('lilac');
});

test('a second tap on the backup waits for the open share sheet', async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q) => (q.includes('coarse') ? ({ matches: true } as MediaQueryList) : real(q));
    navigator.canShare = () => true;
    let open = false;
    navigator.share = () => {
      if (open) return Promise.reject(new DOMException('no', 'InvalidStateError'));
      open = true;
      return new Promise((done) => Object.assign(window, { close: done }));
    };
  });
  await page.goto('/');
  await make(page);
  await settings(page);
  await button(page, 'Κρατήστε αντίγραφο').click();
  await button(page, 'Κρατήστε αντίγραφο').click();
  await page.waitForTimeout(200);
  await expect(page.locator('.say')).toHaveText('');
  await page.evaluate(() => window.close());
  await expect(page.locator('.say')).toHaveText('Το αντίγραφο δόθηκε. Ελέγξτε ότι αποθηκεύτηκε.');
});

test('storage that fails for a moment does not look like lost progress', async ({ page }) => {
  await page.goto('/');
  await make(page);
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    let left = 2; // the store itself tries twice
    IDBFactory.prototype.open = function (...args) {
      if (left-- > 0) throw new DOMException('no', 'UnknownError');
      return open.apply(this, args);
    };
    Object.assign(window, { seen: [] });
    new MutationObserver(() => {
      const text = document.querySelector('h1')?.textContent;
      (window as unknown as { seen: unknown[] }).seen.push(text);
    }).observe(document, { subtree: true, childList: true });
  });
  await page.goto('/');
  await expect(title(page)).toHaveText('Ποιο σκάφος;');
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).not.toContain('Πόσων χρονών είσαι;');
});

test('a boat deleted in another tab is explained', async ({ context }) => {
  const [one, two] = [await context.newPage(), await context.newPage()];
  await one.goto('/');
  await make(one);
  await two.goto('/');
  await two.locator('.isle').click();
  await settings(two);
  await button(two, 'Διαγράψτε όλα').click();
  await button(two, 'Ναι, διαγράψτε').click();
  await expect(title(two)).toHaveText('Πόσων χρονών είσαι;');
  await settings(one);
  await button(one, 'Χρώμα και όνομα').click();
  await button(one, 'Έτοιμο').click();
  await expect(one.locator('.note')).toContainText('Το σκάφος διαγράφηκε');
});

test('the same message twice is a new message', async ({ page }) => {
  await page.goto('/');
  await make(page);
  await settings(page);
  const bad = { name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('x') };
  await page.locator('input[type=file]').setInputFiles(bad);
  await expect(page.locator('.say')).toContainText('δεν είναι αντίγραφο');
  await page.evaluate(() => {
    Object.assign(window, { news: 0 });
    new MutationObserver(() => ((window as unknown as { news: number }).news += 1)).observe(document.querySelector('.say')!, { childList: true });
  });
  await page.locator('input[type=file]').setInputFiles(bad);
  await expect.poll(() => page.evaluate(() => (window as unknown as { news: number }).news)).toBeGreaterThan(0);
});

test('a restore that closes the kids section still says what happened', async ({ page }) => {
  await page.goto('/');
  await make(page);
  await settings(page);
  const started = page.waitForEvent('download');
  await button(page, 'Κρατήστε αντίγραφο').click();
  const { readFileSync } = await import('node:fs');
  const file = JSON.parse(readFileSync(await (await started).path(), 'utf8'));
  Object.assign(file.boats[0], { band: 'kids', updated: file.boats[0].updated + 1e6 });
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.locator('summary')).toBeVisible();
  await expect(page.locator('.say')).toBeVisible();
  await expect(page.locator('.say')).toContainText('Ήρθε 1 σκάφος');
});

test('Escape cancels a delete', async ({ page }) => {
  await page.goto('/');
  await make(page);
  await settings(page);
  await button(page, 'Διαγράψτε αυτό το σκάφος').click();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Ναι, διαγράψτε')).toHaveCount(0);
  await expect(button(page, 'Διαγράψτε αυτό το σκάφος')).toBeFocused();
});

test('works without crypto.randomUUID', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(crypto, 'randomUUID', { value: undefined }));
  await page.goto('/');
  await make(page);
  await page.reload();
  await expect(title(page)).toHaveText('Ποιο σκάφος;');
});

test('sail colours stay visible in forced colours', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  await page.getByRole('button', { name: '18+' }).click();
  const colours = await page.locator('.sw').evaluateAll((all) => all.map((e) => getComputedStyle(e).backgroundColor));
  expect(new Set(colours).size).toBe(6);
});

for (const [text, home] of [
  ['8–12', 'Πού θα ταξιδέψουμε;'],
  ['13–17', 'Διάλεξε νησί'],
  ['18+', 'Θεματικές ενότητες'],
] as const) {
  test(`layout and accessibility: not saved, and changing age, ${text}`, async ({ page }) => {
    test.slow();
    await failing(page);
    await page.goto('/');
    await make(page, text, home);
    for (const screen of ['home', 'age']) {
      if (screen === 'age') {
        await settings(page);
        await button(page, 'Ηλικία').click();
        await expect(title(page)).toHaveText('Πόσων χρονών είσαι;');
        // Still in the words of the boat's age.
        await expect(page.locator('.note summary')).toHaveCount(text === '8–12' ? 1 : 0);
        await expect(page.locator('.note p').first()).toContainText(text === '18+' ? 'κλείσετε' : 'κλείσει');
      } else if (text === '8–12') await page.getByText('Μαζί με έναν μεγάλο').click();
      for (const width of [320, 390, 768, 1280]) {
        for (const size of ['100%', '200%']) {
          await page.setViewportSize({ width, height: 800 });
          await page.evaluate((s) => document.documentElement.style.setProperty('font-size', s), size);
          const at = `${screen} ${width}px ${size}`;
          expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBeLessThanOrEqual(width);
          const small = await page
            .locator('button, summary')
            .evaluateAll((all) => all.filter((e) => e.getBoundingClientRect().height < 44).length);
          expect(small, at).toBe(0);
        }
      }
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
      await page.setViewportSize({ width: 390, height: 844 });
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${screen}-${text}.png` });
    }
  });
}
