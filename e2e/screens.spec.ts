import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const age = (page: Page, text: string) => page.getByRole('button', { name: text });

async function make(page: Page, text: string, look = { sail: 'Κοραλί', name: 'Μελτέμι' }) {
  await age(page, text).click();
  if (text === '8–12') await page.getByRole('button', { name: 'Με λίγα λόγια' }).click();
  await page.getByRole('radio', { name: look.sail }).check();
  await page.getByLabel('Όνομα σκάφους').selectOption(look.name);
  await page.getByRole('button', { name: 'Έτοιμο' }).click();
}
const HOME = { '8–12': 'Πού θα ταξιδέψουμε;', '13–17': 'Διάλεξε νησί', '18+': 'Θεματικές ενότητες' };

for (const [text, home] of Object.entries(HOME)) {
  test(`${text}: from age to the map, and back after a reload`, async ({ page }) => {
    await page.goto('/');
    await make(page, text);
    await expect(title(page)).toHaveText(home);
    await expect(title(page)).toBeFocused();
    expect(await page.title()).toContain(home);
    const band = () => page.evaluate(() => document.documentElement.dataset.band);
    expect(await band()).toBe({ '8–12': 'kids', '13–17': 'teens', '18+': 'adults' }[text]);
    await page.reload();
    await expect(title(page)).toHaveText('Ποιο σκάφος;');
    expect(await band()).toBeUndefined();
    await page.getByRole('button', { name: `Μελτέμι ${text}, κοραλί πανί` }).click();
    await expect(title(page)).toHaveText(home);
    expect(await page.locator('.isles').getAttribute('data-sail')).toBe('coral');
  });
}

test('kids choose how much to read, others do not', async ({ page }) => {
  await page.goto('/');
  await age(page, '8–12').click();
  await page.getByRole('button', { name: 'Με περισσότερα' }).click();
  await page.getByRole('button', { name: 'Έτοιμο' }).click();
  await expect(page.getByText('Είμαι η Τσάμα, η σημαδούρα!')).toBeVisible();
  await page.goto('/');
  await page.getByRole('button', { name: 'Νέο σκάφος' }).click();
  await age(page, '13–17').click();
  await expect(title(page)).toHaveText('Το σκάφος σου');
});

test('the Back button goes to the previous screen', async ({ page }) => {
  await page.goto('/');
  await age(page, '8–12').click();
  await page.getByRole('button', { name: 'Με λίγα λόγια' }).click();
  await expect(title(page)).toHaveText('Το σκάφος σου');
  await page.goBack();
  await expect(title(page)).toHaveText('Πώς θέλεις να παίξουμε;');
  await page.goBack();
  await expect(title(page)).toHaveText('Πόσων χρονών είσαι;');
  await age(page, '18+').click();
  await expect(title(page)).toHaveText('Το σκάφος σας');
});

test('changing age from Back keeps one boat, with the new age', async ({ page }) => {
  await page.goto('/');
  await make(page, '13–17');
  await expect(title(page)).toHaveText('Διάλεξε νησί');
  await page.goBack();
  await page.goBack();
  await expect(title(page)).toHaveText('Ποιο σκάφος;');
  await expect(page.locator('.isle')).toHaveCount(1);
});

test('six boats, then no new one', async ({ page }) => {
  test.slow();
  await page.goto('/');
  for (let n = 0; n < 6; n++) {
    if (n) await page.getByRole('button', { name: 'Νέο σκάφος' }).click();
    await make(page, '18+');
    await expect(title(page)).toHaveText(HOME['18+']);
    await page.goto('/');
    await expect(page.locator('.isle')).toHaveCount(n + 1);
  }
  await expect(page.getByRole('button', { name: 'Νέο σκάφος' })).toHaveCount(0);
  await expect(page.getByText('Χωράνε έξι σκάφη.')).toBeVisible();
});

test('a seventh boat made in another tab sends back to the list', async ({ context }) => {
  test.slow();
  const [one, two] = [await context.newPage(), await context.newPage()];
  await one.goto('/');
  await make(one, '18+');
  for (let n = 1; n < 5; n++) {
    await expect(title(one)).toHaveText(HOME['18+']);
    await one.goto('/');
    await one.getByRole('button', { name: 'Νέο σκάφος' }).click();
    await make(one, '18+');
  }
  await expect(title(one)).toHaveText(HOME['18+']);
  await two.goto('/');
  await two.getByRole('button', { name: 'Νέο σκάφος' }).click();
  await one.goto('/');
  await one.getByRole('button', { name: 'Νέο σκάφος' }).click();
  await make(one, '18+');
  await expect(title(one)).toHaveText(HOME['18+']);
  await make(two, '18+');
  await expect(title(two)).toHaveText('Ποιο σκάφος;');
  await expect(two.getByText('Χωράνε έξι σκάφη.')).toBeVisible();
});

test('without storage it still plays, and says so', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('no', 'SecurityError');
    };
  });
  await page.goto('/');
  await expect(page.locator('.note')).toHaveCount(0);
  await make(page, '18+');
  await expect(title(page)).toHaveText(HOME['18+']);
  await expect(page.locator('.note')).toContainText('Η πρόοδός σας δεν σώζεται');
});

test('storage that hangs does not stop the player', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => Object.create(IDBOpenDBRequest.prototype, { addEventListener: { value: () => undefined } });
  });
  await page.goto('/');
  await expect(age(page, '18+')).toBeVisible({ timeout: 8000 });
  await make(page, '18+');
  await expect(title(page)).toHaveText(HOME['18+'], { timeout: 2500 });
});

test('storage that comes back: the boats appear without a reload', async ({ context }) => {
  const [one, two] = [await context.newPage(), await context.newPage()];
  await one.goto('/');
  await make(one, '18+');
  await expect(title(one)).toHaveText(HOME['18+']);
  await two.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = () => {
      throw new DOMException('no', 'UnknownError');
    };
    Object.assign(window, { heal: () => (IDBFactory.prototype.open = open) });
  });
  await two.goto('/');
  await expect(title(two)).toHaveText('Πόσων χρονών είσαι;');
  await two.evaluate(() => (window as unknown as { heal: () => void }).heal());
  await expect(title(two)).toHaveText('Ποιο σκάφος;', { timeout: 8000 });
});

test('a newer version in another tab is announced', async ({ context }) => {
  const [old, fresh] = [await context.newPage(), await context.newPage()];
  await old.goto('/');
  await make(old, '18+');
  await expect(title(old)).toHaveText(HOME['18+']);
  await fresh.goto('/icon.svg');
  await fresh.evaluate(() => {
    indexedDB.open('sailing-school', 2);
  });
  await expect(old.locator('.note')).toContainText('Ό,τι κάνετε τώρα δεν σώζεται.');
});

test('works with the keyboard alone', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari moves focus to buttons only when the user turns that on');
  await page.goto('/');
  // The loading screen has a title too: wait for the app itself, or the keys go nowhere.
  await expect(age(page, '13–17')).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(age(page, '13–17')).toBeFocused();
  expect(await age(page, '13–17').evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('solid');
  await page.keyboard.press('Enter');
  await expect(title(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Κίτρινο' })).toBeChecked();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(title(page)).toHaveText(HOME['13–17']);
});

const SCREENS: Record<string, (page: Page, text: string) => Promise<void>> = {
  ages: async () => undefined,
  reading: async (page) => age(page, '8–12').click(),
  dock: async (page, text) => {
    await age(page, text).click();
    if (text === '8–12') await page.getByRole('button', { name: 'Με λίγα λόγια' }).click();
  },
  home: async (page, text) => {
    await make(page, text);
    await expect(title(page)).toHaveText(HOME[text as keyof typeof HOME]);
  },
  boats: async (page, text) => {
    await make(page, text);
    await expect(title(page)).toHaveText(HOME[text as keyof typeof HOME]);
    await page.goBack();
    await page.goBack();
    if (text === '8–12') await page.goBack();
    await expect(title(page)).toHaveText('Ποιο σκάφος;');
  },
};
for (const [name, open] of Object.entries(SCREENS)) {
  for (const text of name === 'ages' || name === 'reading' || name === 'boats' ? ['8–12'] : Object.keys(HOME)) {
    test(`layout and accessibility: ${name} ${text}`, async ({ page }) => {
      test.slow();
      const problems: string[] = [];
      page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
      await page.goto('/');
      await open(page, text);
      await expect(title(page)).toBeVisible();
      for (const width of [320, 390, 768, 1280]) {
        for (const size of ['100%', '200%']) {
          await page.setViewportSize({ width, height: 800 });
          await page.evaluate((s) => document.documentElement.style.setProperty('font-size', s), size);
          const at = `${width}px ${size}`;
          expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBeLessThanOrEqual(width);
          const small = await page.locator('button, input, select').evaluateAll((all) =>
            all.filter((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height) < 44).length,
          );
          expect(small, at).toBe(0);
        }
      }
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      expect(problems).toEqual([]);
    });
  }
}
