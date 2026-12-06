import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const HOME = { '8–12': 'Πού θα ταξιδέψουμε;', '13–17': 'Διάλεξε νησί', '18+': 'Θεματικές ενότητες' };
type Age = keyof typeof HOME;

async function make(page: Page, text: Age = '18+', name = 'Μελτέμι') {
  await page.getByRole('button', { name: text }).click();
  if (text === '8–12') await page.getByRole('button', { name: 'Με λίγα λόγια' }).click();
  await page.getByLabel('Όνομα σκάφους').selectOption(name);
  await button(page, 'Έτοιμο').click();
  await expect(title(page)).toHaveText(HOME[text]);
}
const settings = async (page: Page) => {
  await button(page, 'Ρυθμίσεις').click();
  await expect(title(page)).toHaveText('Ρυθμίσεις');
};
const say = (page: Page) => page.locator('.say');
async function backup(page: Page) {
  const started = page.waitForEvent('download');
  await page.getByRole('button', { name: /^(Κράτα|Κρατήστε) αντίγραφο$/ }).last().click();
  const file = await started;
  expect(file.suggestedFilename()).toBe('sailing-school-antigrafo.txt');
  return readFileSync(await file.path(), 'utf8');
}
const bring = (page: Page, text: string) =>
  page
    .locator('input[type=file]')
    .setInputFiles({ name: 'backup.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });

test('says when it was saved, also after a reload', async ({ page }) => {
  await page.goto('/');
  await make(page);
  await settings(page);
  await expect(page.getByText(/^Σώθηκε σε αυτή τη συσκευή, \d\d:\d\d\.$/)).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Μελτέμι' }).click();
  await settings(page);
  await expect(page.getByText(/^Σώθηκε σε αυτή τη συσκευή, \d\d:\d\d\.$/)).toBeVisible();
});

test('backup, delete all, restore', async ({ page }) => {
  await page.goto('/');
  await make(page);
  await settings(page);
  const text = await backup(page);
  await expect(say(page)).toContainText('Το αντίγραφο κατεβαίνει.');
  expect(text).not.toMatch(/Μελτέμι|18\+/); // ids only
  await button(page, 'Διαγράψτε όλα').click();
  await button(page, 'Ναι, διαγράψτε').click();
  await expect(title(page)).toHaveText('Πόσων χρονών είσαι;');
  expect(await page.evaluate(() => document.documentElement.dataset.band)).toBeUndefined();
  await page.reload();
  await expect(title(page)).toHaveText('Πόσων χρονών είσαι;');
  await make(page, '13–17', 'Κύμα');
  await settings(page);
  await bring(page, text);
  await expect(say(page)).toHaveText('Ήρθε 1 σκάφος. Δεν χάθηκε τίποτα από όσα είχες.');
  await bring(page, text);
  await expect(say(page)).toHaveText('Ήρθε 1 σκάφος. Δεν χάθηκε τίποτα από όσα είχες.');
  expect(await backup(page)).toContain('meltemi');
  await button(page, 'Άλλο σκάφος').click();
  await expect(page.locator('.isle')).toHaveCount(2);
  await page.getByRole('button', { name: 'Μελτέμι 18+, λευκό πανί' }).click();
  await expect(title(page)).toHaveText(HOME['18+']);
});

test('restoring updates the boat that is open', async ({ page }) => {
  await page.goto('/');
  await make(page);
  await settings(page);
  const file = JSON.parse(await backup(page));
  Object.assign(file.boats[0], { band: 'teens', updated: file.boats[0].updated + 1e6 });
  await bring(page, JSON.stringify(file));
  await expect(say(page)).toContainText('Ήρθε 1 σκάφος');
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.band)).toBe('teens');
  await expect(say(page)).toContainText('Ήρθε 1 σκάφος');
  await button(page, '← Χάρτης').click();
  await expect(title(page)).toHaveText(HOME['13–17']);
});

for (const [name, text, line] of [
  ['another file', 'hello', 'Το αρχείο δεν είναι αντίγραφο αυτής της εφαρμογής. Δεν άλλαξε τίποτα.'],
  ['a huge file', 'x'.repeat(300_000), 'Το αρχείο είναι πολύ μεγάλο. Δεν άλλαξε τίποτα.'],
  [
    'a newer file',
    '{"app":"sailing-school-backup","schema":2}',
    'Το αντίγραφο είναι από νεότερη έκδοση. Δεν άλλαξε τίποτα.',
  ],
] as const) {
  test(`${name} changes nothing`, async ({ page }) => {
    await page.goto('/');
    await make(page);
    await settings(page);
    const before = await backup(page);
    if (name === 'a huge file')
      await page.evaluate(() => {
        // Too large: refused by its size, without reading it.
        Blob.prototype.text = () => Promise.reject(new Error('read'));
      });
    await bring(page, text);
    await expect(say(page)).toHaveText(line);
    expect(await backup(page)).toBe(before);
  });
}

test('text in a hostile file is never shown or run', async ({ page }) => {
  await page.goto('/');
  await make(page);
  await settings(page);
  const file = JSON.parse(await backup(page));
  const evil = '<img src=x onerror="window.hacked=1">';
  Object.assign(file.boats[0], { name: evil, sail: evil, band: evil, goals: [{ id: evil }], updated: 3e12 });
  await bring(page, JSON.stringify(file));
  await expect(page.locator('img')).toHaveCount(0);
  await expect(page.getByText('onerror')).toHaveCount(0);
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);
});

test('deleting one boat asks first, and keeps the others', async ({ page }) => {
  await page.goto('/');
  await make(page);
  await page.goto('/');
  await button(page, 'Νέο σκάφος').click();
  await make(page, '13–17', 'Κύμα');
  await settings(page);
  await button(page, 'Διάγραψε αυτό το σκάφος').click();
  await expect(page.getByText('Θα σβηστεί για πάντα το σκάφος «Κύμα» με την πρόοδό του.')).toBeVisible();
  await expect(button(page, 'Όχι, κράτα το')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Διάγραψε αυτό το σκάφος')).toBeFocused();
  await expect(button(page, 'Ναι, διάγραψε')).toHaveCount(0);
  await button(page, 'Διάγραψε αυτό το σκάφος').click();
  await button(page, 'Ναι, διάγραψε').click();
  await expect(title(page)).toHaveText('Ποιο σκάφος;');
  await expect(page.locator('.isle')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.isle')).toHaveCount(1);
});

test('a delete that fails is not shown as done', async ({ page }) => {
  await page.goto('/');
  await make(page);
  await settings(page);
  await page.evaluate(() => {
    IDBObjectStore.prototype.clear = () => {
      throw new DOMException('no', 'UnknownError');
    };
  });
  await button(page, 'Διαγράψτε όλα').click();
  await button(page, 'Ναι, διαγράψτε').click();
  await expect(say(page)).toHaveText('Δεν έγινε. Δοκιμάστε ξανά.');
  await expect(title(page)).toHaveText('Ρυθμίσεις');
});

test('changing look and age keeps one boat', async ({ page }) => {
  await page.goto('/');
  await make(page);
  await settings(page);
  await button(page, 'Χρώμα και όνομα').click();
  await page.getByRole('radio', { name: 'Λιλά' }).check();
  await button(page, 'Έτοιμο').click();
  await settings(page);
  await button(page, 'Ηλικία').click();
  await page.getByRole('button', { name: '13–17' }).click();
  await expect(title(page)).toHaveText(HOME['13–17']);
  await settings(page);
  await button(page, 'Άλλο σκάφος').click();
  await expect(page.locator('.isle')).toHaveCount(1);
  await expect(page.locator('.isle')).toHaveAttribute('data-sail', 'lilac');
  await expect(page.locator('.isle')).toContainText('13–17');
});

test('without storage it says so, and the backup still works', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('no', 'SecurityError');
    };
  });
  await page.goto('/');
  await make(page);
  await settings(page);
  await expect(page.getByText('Δεν έχει σωθεί.')).toBeVisible();
  expect(await backup(page)).toContain('meltemi');
});

for (const [outcome, line] of [
  ['done', 'Το αντίγραφο δόθηκε. Ελέγξτε ότι αποθηκεύτηκε.'],
  ['AbortError', 'Δεν κρατήθηκε αντίγραφο. Τίποτα δεν άλλαξε.'],
  ['NotAllowedError', 'Το αντίγραφο κατεβαίνει. Έχει όλα τα σκάφη, χωρίς πραγματικά ονόματα.'],
] as const) {
  test(`share sheet on a phone: ${outcome}`, async ({ page }) => {
    await page.addInitScript((result) => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q.includes('coarse') ? ({ matches: true } as MediaQueryList) : real(q));
      navigator.canShare = () => true;
      navigator.share = async (data) => {
        // Called in the tap itself, as Safari requires.
        Object.assign(window, { active: navigator.userActivation?.isActive, shared: data?.files?.[0]?.name });
        if (result !== 'done') throw new DOMException('no', result);
      };
    }, outcome);
    await page.goto('/');
    await make(page);
    await settings(page);
    await button(page, 'Κρατήστε αντίγραφο').click();
    await expect(say(page)).toHaveText(line);
    expect(await page.evaluate(() => (window as unknown as { shared: string }).shared)).toBe('sailing-school-antigrafo.txt');
  });
}

for (const text of Object.keys(HOME) as Age[]) {
  test(`layout and accessibility: settings ${text}`, async ({ page }) => {
    test.slow();
    await page.goto('/');
    await make(page, text);
    await settings(page);
    if (text === '8–12') {
      await expect(button(page, 'Διάγραψε όλα')).toBeHidden();
      await page.getByText('Μαζί με έναν μεγάλο').click();
    }
    const [bringBox, deleteBox] = [await page.locator('label.file').boundingBox(), await page.getByRole('button', { name: /αυτό το σκάφος/ }).boundingBox()];
    expect(deleteBox!.y - bringBox!.y - bringBox!.height).toBeGreaterThanOrEqual(16);
    await button(page, text === '18+' ? 'Διαγράψτε όλα' : 'Διάγραψε όλα').click();
    for (const width of [320, 390, 768, 1280]) {
      for (const size of ['100%', '200%']) {
        await page.setViewportSize({ width, height: 800 });
        await page.evaluate((s) => document.documentElement.style.setProperty('font-size', s), size);
        const at = `${width}px ${size}`;
        expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBeLessThanOrEqual(width);
        const small = await page
          .locator('button, summary, label.file')
          .evaluateAll((all) => all.filter((e) => e.getBoundingClientRect().height < 44).length);
        expect(small, at).toBe(0);
      }
    }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}
