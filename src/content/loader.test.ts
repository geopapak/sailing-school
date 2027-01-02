import { expect, test, vi } from 'vitest';
import { createLoader } from './loader';
import type { Pack } from './types';

const manifest = { 'el/kids/wind': '/content/a.json' };
const game = { review: 'coach', texts: {} } as unknown as Pack['game'];
const pack: Pack = { schema: 1, locale: 'el', band: 'kids', island: 'wind', concepts: [], lessons: [], questions: [], game };
const reply = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

test('loads a pack once, also when asked twice at the same time', async () => {
  const get = vi.fn(() => reply(pack));
  const load = createLoader(manifest, get);
  const both = await Promise.all([load('el', 'kids', 'wind'), load('el', 'kids', 'wind')]);
  expect(both).toEqual([{ status: 'ok', pack }, { status: 'ok', pack }]);
  await load('el', 'kids', 'wind');
  expect(get.mock.calls).toEqual([['/content/a.json']]);
});

test('never falls back to another age band', async () => {
  const get = vi.fn(() => reply(pack));
  expect(await createLoader(manifest, get)('el', 'teens', 'wind')).toEqual({ status: 'absent' });
  expect(get).not.toHaveBeenCalled();
});

test('no network is "offline", and a retry can succeed', async () => {
  const get = vi.fn(() => reply(pack));
  get.mockImplementationOnce(() => Promise.reject(new TypeError('Failed to fetch')));
  const load = createLoader(manifest, get);
  expect(await load('el', 'kids', 'wind')).toEqual({ status: 'offline' });
  expect((await load('el', 'kids', 'wind')).status).toBe('ok');
});

test('a network that never answers is "offline" after a while', async () => {
  vi.useFakeTimers();
  const load = createLoader(manifest, () => new Promise(() => undefined), 1000);
  const waiting = load('el', 'kids', 'wind');
  await vi.advanceTimersByTimeAsync(1000);
  expect(await waiting).toEqual({ status: 'offline' });
  vi.useRealTimers();
});

test.each<[string, () => Promise<Response>]>([
  ['a missing file', () => reply({}, 404)],
  ['an HTML page', () => Promise.resolve(new Response('<!doctype html>'))],
  ['another band', () => reply({ ...pack, band: 'adults' })],
  ['a newer schema', () => reply({ ...pack, schema: 2 })],
  ['a broken pack', () => reply({ ...pack, questions: 'x' })],
  ['a pack without its game', () => reply({ ...pack, game: undefined })],
  ['null', () => reply(null)],
])('%s is "stale"', async (_name, get) => {
  expect(await createLoader(manifest, get)('el', 'kids', 'wind')).toEqual({ status: 'stale' });
});
