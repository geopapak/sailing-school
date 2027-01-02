// A player for the island of the wind. Time is the test's own, so a lesson takes a second.
import { expect, type Locator, type Page } from '@playwright/test';

export const AGES = {
  kids: {
    age: '8–12', map: 'Πού θα ταξιδέψουμε;', toMap: '← Χάρτης', toIsland: '← Νησί', demo: 'Δείξε μου', done: '✓ Τελείωσες',
    quiz: 'Τι θυμάσαι;', start: 'Ξεκίνα', skip: 'Προχώρα χωρίς αυτό', game: 'Πιάσε τις σημαδούρες', retry: '↻ Δοκιμή ξανά',
  },
  teens: {
    age: '13–17', map: 'Διάλεξε νησί', toMap: '← Χάρτης', toIsland: '← Νησί', demo: 'Δείξε μου', done: '✓ Ολοκληρώθηκε',
    quiz: 'Κουίζ', start: 'Ξεκίνα', skip: 'Προχώρα χωρίς αυτό', game: 'Πιάσε τις σημαδούρες', retry: 'Δοκιμή ξανά',
  },
  adults: {
    age: '18+', map: 'Θεματικές ενότητες', toMap: '← Ενότητες', toIsland: '← Ενότητα', demo: 'Επίδειξη', done: '✓ Ολοκληρώθηκε',
    quiz: 'Ερωτήσεις κατανόησης', start: 'Έναρξη', skip: 'Παράλειψη', game: 'Διαδρομή με σημαδούρες', retry: 'Δοκιμή ξανά',
  },
} as const;
export type Band = keyof typeof AGES;
export const BANDS = Object.keys(AGES) as Band[];
export const ISLAND = 'Ο άνεμος και τα πανιά';

export const title = (page: Page) => page.getByRole('heading', { level: 1 });
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** Later than a double tap could be. */
export async function tap(page: Page, what: Locator) {
  await page.clock.runFor(450);
  await what.click();
}

export async function toMap(page: Page, band: Band, url: string) {
  await page.clock.install();
  await page.goto(url);
  await tap(page, page.getByRole('button', { name: AGES[band].age }));
  if (band === 'kids') await tap(page, page.getByRole('button', { name: 'Με λίγα λόγια' }));
  await tap(page, button(page, 'Έτοιμο'));
  await expect(title(page)).toHaveText(AGES[band].map);
}
export const card = (page: Page) => page.getByRole('button', { name: ISLAND });
export async function toIsland(page: Page, band: Band, url: string) {
  await toMap(page, band, url);
  await tap(page, card(page));
  await expect(page.locator('.stop')).toHaveCount(7);
}
export const openStop = (page: Page, n: number) => tap(page, page.locator('.stop').nth(n));

/** Lets time pass until it is there. */
export async function until(page: Page, what: Locator, seconds = 60, step = 250) {
  for (let t = 0; t < seconds * 1000 && !(await what.count()); t += step) await page.clock.runFor(step);
  await expect(what).toBeVisible();
}
const found = (page: Page) => page.locator('.try h2');

/** One exercise, to its explanation. «Show me» plays what it can, the rest are buttons. */
export async function exercise(page: Page, band: Band) {
  await expect(page.locator('.try .say')).toBeVisible();
  const three = page.locator('.pad.three .btn');
  if (await three.count()) {
    // Look, call out, duck, sheet: only one order works, and the buttons are mixed.
    for (let n = 0; (await page.locator('.pad.three .done').count()) < 3; n = (n + 1) % 3) await tap(page, three.nth(n));
  } else if (await page.locator('.pad .btn', { hasText: 'υποστροφή' }).count()) {
    await tap(page, page.locator('.pad .btn').nth(0));
    await page.clock.runFor(3500);
    await tap(page, page.locator('.pad .btn').nth(1));
    await page.clock.runFor(3500);
    await tap(page, button(page, 'Συνέχεια'));
  } else {
    await expect(button(page, AGES[band].demo)).toHaveCount(0);
    await page.clock.fastForward(30_000); // only then is help offered
    await tap(page, button(page, AGES[band].demo));
  }
  await until(page, found(page));
}
/** Reads the explanation to the end: the next exercise, or the questions. */
export async function read(page: Page) {
  while (await found(page).count()) {
    await expect(found(page)).toBeFocused();
    const before = await page.locator('.try .card').textContent();
    await tap(page, page.locator('.try .card .row .btn').first());
    await expect.poll(() => page.locator('main').textContent()).not.toContain(before!);
  }
}
/** Answers what is on the screen, and returns how many it took wrong first. */
export async function questions(page: Page) {
  const list: { question: string; wrong: number }[] = [];
  while (await page.locator('.opts').count()) {
    const question = (await page.locator('.card h2').textContent())!;
    let wrong = -1;
    do {
      await tap(page, page.locator('.opt:not(.no)').first());
      wrong++;
    } while (!(await page.locator('.opt.ok').count()));
    await expect(page.locator('.opt:enabled')).toHaveCount(0);
    await expect(page.locator('.card > .btn')).toBeFocused();
    list.push({ question, wrong });
    await tap(page, page.locator('.card > .btn'));
    await expect(page.locator('.card > .btn')).toHaveCount(0);
  }
  return list;
}
export async function lesson(page: Page, band: Band, n: number, exercises: number) {
  await openStop(page, n);
  for (let k = 0; k < exercises; k++) {
    await exercise(page, band);
    await read(page);
  }
  return questions(page);
}

interface Now { x: number; y: number; h: number; buoy: [number, number] | null; say: string; gybe: boolean; done: boolean }
const look = (page: Page) =>
  page.evaluate((): Now => {
    const [x = 0, y = 0, h = 0] = (document.querySelector('[data-boat]')?.getAttribute('data-boat') ?? '').split(' ').map(Number);
    const next = [...document.querySelectorAll('.play circle[r="24"]')].find((c) => c.getAttribute('opacity') === '1');
    return {
      x, y, h,
      buoy: next ? [Number(next.getAttribute('cx')), Number(next.getAttribute('cy'))] : null,
      say: document.querySelector('.play .say')?.textContent ?? '',
      gybe: !!document.querySelector('.gybe'),
      done: !document.querySelector('.play .speed') || document.activeElement?.textContent === 'Συνέχεια',
    };
  });
const norm = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;
/** Plays a stage with the keyboard, from what a player sees. The wind blows from the top. */
export async function sail(page: Page, seconds = 120) {
  const down = new Set<string>();
  const hold = async (key: string, on: boolean) => {
    if (on === down.has(key)) return;
    if (on) down.add(key);
    else down.delete(key);
    await page.keyboard[on ? 'down' : 'up'](key);
  };
  let side = 1;
  for (let t = 0; t < seconds; t += 0.15) {
    const s = await look(page);
    if (s.done) break;
    if (await button(page, 'Ξεκόλλα').count()) await button(page, 'Ξεκόλλα').click();
    await hold('ArrowUp', /μαζεμένο|υπερβολικό/i.test(s.say));
    await hold('ArrowDown', /παίζει/.test(s.say));
    if (s.buoy) {
      const to = norm((Math.atan2(s.buoy[0] - s.x, s.y - s.buoy[1]) * 180) / Math.PI);
      if (Math.abs(to) < 52) {
        if (Math.sign(to) !== side && Math.abs(to) > 12) side = Math.sign(to);
      } else side = Math.sign(to);
      const want = Math.abs(to) < 52 ? side * 52 : Math.sign(to) * Math.min(Math.abs(to), 138);
      const error = norm(want - s.h);
      await hold('ArrowLeft', error < -8);
      await hold('ArrowRight', error > 8);
    }
    await page.clock.runFor(150);
  }
  for (const key of down) await page.keyboard.up(key);
}
