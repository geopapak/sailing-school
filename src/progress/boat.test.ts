import { expect, test } from 'vitest';
import { answer, CAPS, earnSkill, edit, merge, newBoat, reachGoal, readBoat, setBest } from './boat';
import { BOAT_NAMES, DEADLINES, SAIL_COLORS, type Boat } from './types';

const ID = '11111111-1111-4111-8111-111111111111';
const boat = (now = 1000) => newBoat(ID, now);

/** Small values on purpose, so that equal times and shared ids are common. */
function randomBoat(rnd: () => number): Boat {
  const pick = <T>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]!;
  const some = <T>(make: () => T) =>
    Object.fromEntries(['a', 'b', 'c'].filter(() => rnd() < 0.6).map((id) => [id, make()]));
  const at = () => 1 + Math.floor(rnd() * 3);
  return readBoat({
    ...boat(at()),
    band: pick(['', 'kids', 'teens', 'adults']),
    name: pick(BOAT_NAMES),
    sail: pick(SAIL_COLORS),
    prefs: { brief: rnd() < 0.5, sound: rnd() < 0.5 },
    goals: [{ id: pick(['a', 'b']), when: pick(DEADLINES) }, { id: 'c', when: 'none' }],
    skills: some(() => ({ at: at() })),
    concepts: some(() => ({ ok: rnd() < 0.5, ever: rnd() < 0.5, at: at() })),
    reached: some(() => ({ at: at() })),
    best: some(() => at()),
  })!;
}
const random = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

test('merging does not depend on order, grouping or repetition, and loses nothing', () => {
  const rnd = random(7);
  for (let i = 0; i < 3000; i++) {
    const [a, b, c] = [randomBoat(rnd), randomBoat(rnd), randomBoat(rnd)];
    const ab = merge(a, b);
    expect(merge(b, a)).toEqual(ab);
    expect(merge(a, a)).toEqual(a);
    expect(merge(ab, b)).toEqual(ab);
    expect(merge(merge(a, b), c)).toEqual(merge(a, merge(b, c)));
    for (const x of [a, b]) {
      expect(Object.keys(ab.skills)).toEqual(expect.arrayContaining(Object.keys(x.skills)));
      expect(Object.keys(ab.reached)).toEqual(expect.arrayContaining(Object.keys(x.reached)));
      for (const [id, k] of Object.entries(x.concepts)) if (k.ever) expect(ab.concepts[id]!.ever).toBe(true);
      for (const [id, v] of Object.entries(x.best)) expect(ab.best[id]!).toBeLessThanOrEqual(v);
    }
  }
});

test('a later wrong answer asks for review, but the topic stays known', () => {
  const good = answer(boat(), 'wind.trim', true, 2000);
  const bad = answer(good, 'wind.trim', false, 3000);
  expect(merge(good, bad).concepts['wind.trim']).toEqual({ ok: false, ever: true, at: 3000 });
});

test('two tabs: one tab saving a result does not undo the other tab’s settings', () => {
  const start = boat();
  const settings = edit(start, { band: 'teens', sail: 'coral' }, 2000);
  const played = earnSkill(setBest(start, 'buoys', 41), 'tack', 3000);
  const both = merge(settings, played);
  expect(both).toMatchObject({ band: 'teens', sail: 'coral', best: { buoys: 41 }, skills: { tack: { at: 3000 } } });
});

test('changing age keeps all progress', () => {
  const b = answer(earnSkill(edit(boat(), { band: 'kids' }, 2), 'tack', 3), 'wind.trim', true, 4);
  const changed = edit(b, { band: 'adults' }, 5);
  expect({ ...changed, band: 'kids', updated: b.updated }).toEqual(b);
});

test('an edit and an answer win even when the clock went back', () => {
  const b = answer(edit(boat(), { sail: 'sky' }, 9000), 'x', true, 9000);
  const later = answer(edit(b, { sail: 'lilac' }, 10), 'x', false, 10);
  expect(merge(b, later)).toEqual(later);
});

test('a reached goal leaves the active goals and does not come back from an old copy', () => {
  const old = edit(boat(), { goals: [{ id: 'turn', when: 'none' }] }, 2);
  const done = reachGoal(old, 'turn', 3);
  expect(done.goals).toEqual([]);
  expect(merge(old, done).goals).toEqual([]);
  expect(edit(done, { goals: old.goals }, 9).goals).toEqual([]);
  expect(reachGoal(done, 'turn', 99)).toBe(done);
});

test('the first time of a skill and the best result stay', () => {
  const b = setBest(earnSkill(boat(), 'tack', 5), 'buoys', 40);
  expect(setBest(earnSkill(b, 'tack', 9), 'buoys', 50)).toBe(b);
  expect(setBest(b, 'buoys', 30).best.buoys).toBe(30);
});

test('ids like "constructor" are never read from the prototype', () => {
  expect(earnSkill(boat(), 'constructor', 5).skills.constructor).toEqual({ at: 5 });
  expect(answer(boat(), 'constructor', false, 5).concepts.constructor).toEqual({ ok: false, ever: false, at: 5 });
});

test('merging different boats is refused', () => {
  expect(() => merge(boat(), { ...boat(), id: 'other' })).toThrow('different boats');
});

test('a valid boat is read back unchanged, unknown ids included', () => {
  const b = reachGoal(setBest(answer(earnSkill(boat(), 'future.skill', 3), 'future.topic', true, 4), 'g', 12.5), 'z', 6);
  expect(readBoat(JSON.parse(JSON.stringify(b)))).toEqual(b);
});

test.each<[string, unknown]>([
  ['null', null],
  ['a list', []],
  ['text', 'boat'],
  ['no id', { ...boat(), id: undefined }],
  ['an id that is not a UUID', { ...boat(), id: '<b>x</b>' }],
  ['dashes only', { ...boat(), id: '-'.repeat(36) }],
  ['another schema', { ...boat(), schema: 2 }],
])('refuses %s', (_name, value) => {
  expect(readBoat(value)).toBeNull();
});

test('hostile values become defaults, nothing else is copied', () => {
  const hostile = JSON.parse(`{"id":"${ID}","schema":1,"band":"<img>","name":"Maria","sail":"red;x","prefs":"x",
    "goals":[null,{"id":"<b>"},{"id":"ok","when":"<b>"},{"id":"ok"},{"id":"two"},{"id":"three"}],"updated":4000000000000,
    "skills":{"__proto__":{"at":1},"constructor":{"at":1},"<b>":{"at":1},"tack":{"at":"x","html":"<b>"},"bad":7},
    "concepts":{"a":{"ok":"yes","ever":1,"at":-5},"b":{"ok":true,"at":4}},"reached":[1],
    "best":{"a":-1,"b":"x","c":0.0001,"d":41.23456},"extra":"<script>","__proto__":{"admin":true}}`);
  const read = readBoat(hostile)!;
  expect(read).toEqual({
    ...boat(0),
    goals: [{ id: 'ok', when: 'none' }, { id: 'two', when: 'none' }],
    skills: { tack: { at: 0 } },
    concepts: { a: { ok: false, ever: false, at: 0 }, b: { ok: true, ever: true, at: 4 } },
    best: { d: 41.235 },
  });
  expect(JSON.stringify(read)).not.toMatch(/[<>]|Maria|admin/);
  expect(({} as Record<string, unknown>).admin).toBeUndefined();
});

test('the number of entries is limited', () => {
  const many = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`s${i}`, { at: 1 }]));
  expect(Object.keys(readBoat({ ...boat(), skills: many })!.skills)).toHaveLength(CAPS.skills);
});
