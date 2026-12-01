import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('starts without errors, foreign requests or cookies', async ({ page, baseURL, context }) => {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => !r.url().startsWith(baseURL!) && problems.push(r.url()));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Φορτώνει…')).toHaveCount(0);
  expect(problems).toEqual([]);
  expect(await context.cookies()).toEqual([]);
});

test('the CSP blocks a foreign request', async ({ page }) => {
  await page.route('https://example.com/**', (route) => route.fulfill({ body: 'reached' }));
  const res = await page.goto('/');
  expect(res?.headers()['content-security-policy']).toContain("default-src 'self'");
  const result = await page.evaluate(() =>
    fetch('https://example.com/', { mode: 'no-cors' }).then(
      () => 'reached',
      () => 'blocked',
    ),
  );
  expect(result).toBe('blocked');
});

test('shows the static message when scripts do not run', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(baseURL!);
  await expect(page.getByText('Φορτώνει…')).toBeVisible();
  await expect(page.getByText('νεότερος περιηγητής')).toBeHidden();
  await expect(page.getByText('νεότερος περιηγητής')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('Φορτώνει…')).toBeHidden();
  await context.close();
});

for (const width of [320, 390, 768, 1280]) {
  for (const size of ['100%', '200%']) {
    test(`no sideways scroll at ${width}px, text ${size}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.evaluate((s) => document.documentElement.style.setProperty('font-size', s), size);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  }
}

test('has no accessibility violations', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
