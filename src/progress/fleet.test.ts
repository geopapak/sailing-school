import { expect, test } from 'vitest';
import { answer, CAPS, earnSkill, edit, newBoat } from './boat';
import { importInto, MAX_BACKUP_BYTES, saveBoat, toBackup } from './fleet';
import type { Boat } from './types';

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const fleetOf = (n: number): Boat[] => Array.from({ length: n }, (_, i) => earnSkill(newBoat(id(i), 1), 'tack', 2));
const backup = (change: object) => JSON.stringify({ ...JSON.parse(toBackup(fleetOf(1))), ...change });

test('save adds a boat, then joins with what another tab wrote', () => {
  const start = newBoat(id(1), 1);
  const one = saveBoat([], start, false);
  expect(one).toEqual({ fleet: [start], result: 'saved' });
  const other = saveBoat(one.fleet, earnSkill(start, 'tack', 5), true);
  const mine = saveBoat(other.fleet, answer(start, 'x', true, 6), true);
  expect(mine.fleet).toHaveLength(1);
  expect(mine.fleet[0]).toMatchObject({ skills: { tack: { at: 5 } }, concepts: { x: { ok: true } } });
});

test('a boat deleted in another tab is not brought back', () => {
  expect(saveBoat([], newBoat(id(1), 1), true)).toEqual({ fleet: [], result: 'removed' });
});

test('a seventh boat does not fit, an existing one can still be saved', () => {
  const six = fleetOf(6);
  expect(saveBoat(six, newBoat(id(7), 1), false)).toEqual({ fleet: six, result: 'full' });
  expect(saveBoat(six, six[3]!, true).result).toBe('saved');
});

test('export, delete, restore gives the same; restoring again changes nothing', () => {
  const fleet = fleetOf(6);
  const text = toBackup(fleet);
  const once = importInto([], text);
  expect(once).toEqual({ fleet, result: { status: 'ok', total: 6, came: 6 } });
  expect(importInto(once.fleet, text).fleet).toEqual(fleet);
});

test('a file saved by a text editor (BOM, spaces) still works', () => {
  expect(importInto([], `﻿${toBackup(fleetOf(2))}\r\n`).result.status).toBe('ok');
});

test('restoring an old copy keeps newer progress and settings', () => {
  const old = fleetOf(1);
  const now = [edit(earnSkill(old[0]!, 'gybe', 9), { sail: 'coral' }, 9)];
  expect(importInto(now, toBackup(old)).fleet).toEqual(now);
});

test('what does not fit is counted, nothing here is replaced', () => {
  const here = fleetOf(5);
  const file = [here[0]!, newBoat(id(7), 1), newBoat(id(8), 1)];
  const { fleet, result } = importInto(here, toBackup(file));
  expect(result).toEqual({ status: 'ok', total: 3, came: 2 });
  expect(fleet).toEqual([...here, file[1]]);
});

test('two copies of one boat in a file are joined', () => {
  const a = earnSkill(newBoat(id(1), 1), 'tack', 2);
  const b = earnSkill(newBoat(id(1), 1), 'gybe', 3);
  const { fleet, result } = importInto([], toBackup([a, b]));
  expect(result).toEqual({ status: 'ok', total: 1, came: 1 });
  expect(Object.keys(fleet[0]!.skills)).toEqual(['gybe', 'tack']);
});

test.each<[string, string, string]>([
  ['empty text', '', 'not-ours'],
  ['null', 'null', 'not-ours'],
  ['another file', '{"hello":1}', 'not-ours'],
  ['a cut file', toBackup(fleetOf(2)).slice(0, -20), 'not-ours'],
  ['another app', backup({ app: 'x' }), 'not-ours'],
  ['boats that are not a list', backup({ boats: {} }), 'not-ours'],
  ['only broken boats', backup({ boats: [null, 5] }), 'not-ours'],
  ['schema 0', backup({ schema: 0 }), 'not-ours'],
  ['a newer version', backup({ schema: 2, boats: 'anything' }), 'newer'],
  ['a large file', toBackup(fleetOf(1)) + ' '.repeat(MAX_BACKUP_BYTES), 'too-large'],
  ['a file large in bytes', 'α'.repeat(MAX_BACKUP_BYTES / 2 + 1), 'too-large'],
  ['very deep nesting', '['.repeat(90_000), 'not-ours'],
])('%s is refused and changes nothing', (_name, text, status) => {
  const here = fleetOf(2);
  const { fleet, result } = importInto(here, text);
  expect(result).toEqual({ status });
  expect(fleet).toBe(here);
});

const fill = (prefix: string, count: number) =>
  Object.fromEntries(
    Array.from({ length: count }, (_, i) => [`${prefix}${i}`.padEnd(40, 'x'), { ok: false, ever: false, at: 3999999999999 }]),
  );

test('six full boats fit in one backup', () => {
  const best = Object.fromEntries(Object.keys(fill('b', CAPS.best)).map((k) => [k, 999999999.123]));
  const full = fleetOf(6).map((b) => ({
    ...b,
    skills: fill('s', CAPS.skills),
    concepts: fill('c', CAPS.concepts),
    reached: fill('r', CAPS.reached),
    best,
  }));
  const slim = full.map((b) => {
    const at = (r: object) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { at: (v as { at: number }).at }]));
    return { ...b, skills: at(b.skills), reached: at(b.reached) };
  });
  const text = toBackup(slim);
  expect(text.length).toBeLessThan(MAX_BACKUP_BYTES);
  expect(importInto([], text).fleet).toEqual(slim);
});

test('a file stuffed with unknown ids cannot push out our progress', () => {
  const mine = earnSkill(newBoat(id(1), 1), 'zz-tack', 2);
  const stuffed = { ...newBoat(id(1), 1), skills: fill('a', CAPS.skills), concepts: fill('a', CAPS.concepts) };
  const [joined] = importInto([mine], toBackup([stuffed])).fleet;
  expect(joined!.skills['zz-tack']).toEqual({ at: 2 });
  expect(Object.keys(joined!.skills)).toHaveLength(CAPS.skills);
});
