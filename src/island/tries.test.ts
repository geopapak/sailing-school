import { expect, test } from 'vitest';
import { BANDS } from '../content/types';
import { NO_GO, clamp, norm } from '../games/wind/physics';
import * as T from './tries';

const DT = 1 / 60;
const STILL: T.Hands = { steer: 0, sheet: 0 };
/** Plays until done. Every state is frozen: a step that changes one in place would throw. */
function play<S extends { done: boolean }>(start: S, step: (s: S) => S, seconds: number) {
  let s = Object.freeze(start);
  let t = 0;
  for (; !s.done && t < seconds; t += DT) s = Object.freeze(step(s));
  return { s, t };
}

test.each(BANDS)('arrow, %s: done only when the signs that tell the truth agree, and then it is exact', (band) => {
  let s = T.turnArrow(T.arrow(band), T.arrow(band).at, true);
  expect(s.done).toBe(false);
  for (let n = 0; n < 24 && !s.done; n++) s = T.turnArrow(s, s.at + 15, true);
  expect(s.done).toBe(true);
  expect(s.at).toBe((s.wind + 180) % 360);
  for (const x of s.signs) expect(T.agrees(s, x)).toBe(!x.odd);
});

test('arrow: passing by, or agreeing with the sign that is off, is not enough', () => {
  const kids = T.arrow('kids');
  expect(T.turnArrow(kids, 180, false).done).toBe(false);
  const teens = T.arrow('teens');
  expect(T.turnArrow(teens, teens.signs.find((x) => x.odd)!.to, true).done).toBe(false);
});

test('circle: four pieces inside the zone and six outside', () => {
  let s = T.circle();
  for (let h = 105; h <= 195; h += 15) s = T.turnCircle(s, h);
  expect(s.done).toBe(false); // no zone seen yet
  for (let h = 210; h <= 375; h += 15) s = T.turnCircle(s, h);
  expect(s.done).toBe(true);
});

test('sides: wind from the right is starboard tack, and all four points on both sides are needed', () => {
  expect(T.tackOf(-90, 'port')).toBe('starboard'); // heading west, wind from the north
  expect(T.tackOf(90, 'starboard')).toBe('port');
  let s = T.sides();
  for (let h = 105; h <= 180; h += 15) s = T.turnSides(s, h);
  expect(s).toMatchObject({ side: 'port', done: false }); // dead downwind the boom decides
  for (let h = 195; h <= 450; h += 15) s = T.turnSides(s, h);
  expect(s.done).toBe(true);
});

test.each(['kids', 'teens'] as const)('harbours, %s: the bow must point at one, never into the no-go zone', (band) => {
  let s = T.harbours(band);
  expect(T.leave(s).say).toBe('zone');
  expect(T.leave(T.aim(s, 110)).say).toBe('off');
  for (const x of s.list) {
    expect(Math.abs(x.at)).toBeGreaterThan(NO_GO);
    s = T.leave(T.aim(s, x.at + 5));
    for (let t = 0; t < 2; t += DT) s = T.sailOn(s, DT);
    expect(s.at?.id).toBe(x.id);
  }
  expect(s.done).toBe(true);
  if (band === 'teens') expect(s.list.map((x) => T.point(Math.abs(x.at)))).toEqual(['close', 'beam', 'broad', 'run']);
});

test('trim: needs a luff first, then the right trim held', () => {
  const lazy = play({ ...T.trim(), boom: 45 }, (x) => T.stepTrim(x, DT, STILL), 10);
  expect(lazy.s.done).toBe(false); // right from the start is not enough
  expect(play(T.trim(), (x) => T.stepTrim(x, DT, T.pilot.trim(x)), 20).t).toBeLessThan(8);
});

test.each(BANDS)('stop: easing alone never stops a boat on a run; turning first does: %s', (band) => {
  const eased = play(T.stop(band), (x) => T.stepStop(x, DT, { steer: 0, sheet: 1 }), 60);
  expect(eased.s.done).toBe(false);
  expect(T.stopSay(eased.s)).toBe('pushing');
  const turned = play(T.stop(band), (x) => T.stepStop(x, DT, T.pilot.stop(x)), 20);
  expect(turned.t).toBeLessThan(14);
  // Between close hauled and a beam reach. Older sailors have shrouds, so they point closer.
  expect(turned.s.h).toBeGreaterThan(50);
  expect(turned.s.h).toBeLessThan(band === 'kids' ? 90 : 76);
});

test('stop: a boat that turns toward its boom is told so, and never stops there or on a beam reach', () => {
  const wrong = play(T.stop('kids'), (x) => T.stepStop(x, DT, { steer: 1, sheet: 0 }), 20).s;
  expect(wrong.done).toBe(false);
  expect(T.stopSay(wrong)).toBe('gybe');
  const back = play(wrong, (x) => T.stepStop(x, DT, { steer: -1, sheet: 0 }), 1).s;
  expect(T.stopSay(back)).not.toBe('gybe');
  const beam = play({ ...T.stop('teens'), h: 95 }, (x) => T.stepStop(x, DT, { steer: 0, sheet: 1 }), 30).s;
  expect(beam.done).toBe(false);
  expect(T.stopSay(beam)).toBe('pushing');
  expect(beam.speed).toBeGreaterThan(0.2); // enough for the rudder to bite
});

test('upwind: straight at the buoy gets stuck, zigzag arrives', () => {
  const straight = play(T.upwind(), (x) => T.stepUpwind(x, DT, { steer: clamp(-x.h / 8, -1, 1), sheet: 0 }), 20).s;
  expect(straight.done).toBe(false);
  expect(T.upwindSay(straight)).toBe('stuck');
  expect(Math.abs(T.stepUpwind(straight, DT, { ...STILL, unstick: true }).h)).toBeGreaterThan(NO_GO);
  const zigzag = play(T.upwind(), (x) => T.stepUpwind(x, DT, T.pilot.upwind(x)), 60).s;
  expect(zigzag.done).toBe(true);
  expect(zigzag.tacks).toBeGreaterThanOrEqual(1);
});

test('upwind: the edge of the map never carries the boat to the buoy, and it can turn back', () => {
  const held = play(T.upwind(), (x) => T.stepUpwind(x, DT, STILL), 60).s;
  expect(held).toMatchObject({ edge: true, done: false });
  expect(held.y).toBeGreaterThan(180);
  const back = play(held, (x) => T.stepUpwind(x, DT, { steer: -1, sheet: 0 }), 3).s;
  expect(back.edge).toBe(false);
  expect(back.x).not.toBe(held.x);
});

test('calls: nothing counts before the others are told, then the boom goes over', () => {
  let s = T.calls();
  for (const k of ['duck', 'sheet'] as const) expect((s = T.call(s, k))).toMatchObject({ said: [], first: true });
  for (const k of ['shout', 'sheet', 'duck'] as const) {
    expect(T.stepCalls(s, 1).swing).toBe(0);
    expect((s = T.call(s, k)).first).toBe(false);
  }
  expect(play(s, (x) => T.stepCalls(x, DT), 3).s).toMatchObject({ swing: 1, done: true });
});

test.each(['tack', 'gybe'] as const)('%s: the right end crosses the wind, and the boom ends on the other side', (kind) => {
  const [a, m, b] = [0, 0.5, 1].map((p) => T.manoeuvre(kind, p)) as [ReturnType<typeof T.manoeuvre>, ReturnType<typeof T.manoeuvre>, ReturnType<typeof T.manoeuvre>];
  expect(Math.round(Math.abs(norm(m.h)))).toBe(kind === 'tack' ? 0 : 180);
  expect(a.boom).toBeLessThan(0);
  expect(b.boom).toBeGreaterThan(0);
  expect(Math.sign(norm(a.h))).not.toBe(Math.sign(norm(b.h)));
});
