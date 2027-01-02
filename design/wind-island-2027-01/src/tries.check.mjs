// node --test design/wind-island-2027-01/src/tries.check.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from './tries.js';

const DT = 1 / 60;
const play = (s, step, seconds) => { let t = 0; while (!s.done && t < seconds) { step(s); t += DT; } return t; };

test('arrow: done only when the signs that tell the truth agree, and then it is exact', () => {
  for (const band of ['kids', 'teens', 'adults']) {
    const s = T.settle(T.arrow(band));
    assert.equal(s.done, false, `${band} starts unsolved`);
    let n = 0;
    while (!s.done && n++ < 24) { s.at = (s.at + 15) % 360; T.settle(s); }
    assert.equal(s.done, true);
    assert.equal(s.at, (s.wind + 180) % 360);
    for (const x of s.signs) assert.equal(T.agrees(s, x), !x.odd, `${band} ${x.id}`);
  }
});
test('arrow: agreeing with the sign that is off is not enough', () => {
  const s = T.arrow('teens'); s.at = s.signs.find((x) => x.odd).to;
  assert.equal(T.settle(s).done, false);
});
test('circle: four pieces inside the zone and six outside', () => {
  const s = T.circle();
  for (let h = 105; h <= 195; h += 15) T.turnCircle(s, h);
  assert.equal(s.done, false, 'no zone seen yet');
  for (let h = 210; h <= 375; h += 15) T.turnCircle(s, h);
  assert.equal(s.done, true);
});
test('sides: wind from the right is starboard tack, and all four points on both sides are needed', () => {
  assert.equal(T.tackOf(-90), 'starboard'); // heading west, wind from the north: from the right
  assert.equal(T.tackOf(90), 'port');
  const s = T.sides();
  for (let h = 105; h <= 180; h += 15) T.turnSides(s, h);
  assert.equal(s.side, 'port', 'dead downwind the boom decides');
  assert.equal(s.done, false);
  for (let h = 195; h <= 450; h += 15) T.turnSides(s, h);
  assert.equal(s.done, true);
});
test('harbours: the bow must point at one, never into the no-go zone', () => {
  for (const band of ['kids', 'teens']) {
    const s = T.harbours(band);
    assert.equal(T.go(s).say, 'zone');
    assert.equal(T.go(T.turnTo(s, 110)).say, 'off');
    for (const x of s.list) {
      T.go(T.turnTo(s, x.at + 5));
      for (let t = 0; t < 2; t += DT) T.sail(s, DT);
      assert.equal(s.at.id, x.id);
    }
    assert.equal(s.done, true);
    assert.ok(s.list.every((x) => Math.abs(x.at) > T.NO_GO), 'every harbour can be reached');
  }
  const names = T.HARBOURS.teens.map((x) => T.point(Math.abs(x.at)));
  assert.deepEqual(names, ['close', 'beam', 'broad', 'run']);
});
test('trim: needs a luff first, then the right trim held', () => {
  const s = T.trim(); s.boom = 45;
  assert.ok(play(s, (x) => T.stepTrim(x, DT, 0), 10) >= 10, 'right from the start is not enough');
  const p = T.trim();
  assert.ok(play(p, (x) => T.stepTrim(x, DT, T.pilot.trim(x).sheet), 20) < 8);
});
test('stop: easing alone never stops a boat on a run; turning first does', () => {
  const s = T.stop();
  assert.ok(play(s, (x) => T.stepStop(x, DT, 0, 1), 60) >= 60);
  assert.equal(T.stopSay(s), 'pushing');
  const p = T.stop();
  assert.ok(play(p, (x) => { const i = T.pilot.stop(x); T.stepStop(x, DT, i.steer, i.sheet); }, 20) < 12);
  assert.ok(p.h >= T.NO_GO);
});
test('upwind: straight at the buoy gets stuck, zigzag arrives', () => {
  const s = T.upwind();
  play(s, (x) => T.stepUpwind(x, DT, T.clamp(-x.h / 8, -1, 1)), 20);
  assert.equal(s.done, false); assert.equal(T.upwindSay(s), 'stuck');
  T.unstick(s); assert.ok(Math.abs(s.h) > T.NO_GO);
  const p = T.upwind();
  const t = play(p, (x) => { const i = T.pilot.upwind(x); if (i.unstick) T.unstick(x); else T.stepUpwind(x, DT, i.steer); }, 90);
  assert.ok(p.done && p.tacks >= 1, `pilot ${t.toFixed(0)} s, ${p.tacks} tacks`);
  console.log(`upwind: ${t.toFixed(0)} s with ${p.tacks} tacks`);
});
test('upwind: the edge of the map never carries the boat to the buoy', () => {
  const s = T.upwind();
  play(s, (x) => T.stepUpwind(x, DT, 0), 60);
  assert.equal(s.edge, true); assert.equal(s.done, false);
  assert.ok(s.y > 180, `did not slide into the wind: ${s.y.toFixed(0)}`);
  const x = s.x; for (let i = 0; i < 180; i++) T.stepUpwind(s, DT, -1);
  assert.ok(s.x !== x && !s.edge, 'it can turn back');
});
test('calls: nothing counts before the others are told', () => {
  const s = T.calls();
  for (const k of ['duck', 'sheet']) { T.call(s, k); assert.equal(s.size, 0); assert.equal(s.say, 'first'); }
  for (const k of ['shout', 'sheet', 'duck']) { T.call(s, k); assert.equal(s.say, null); }
  assert.equal(s.size, 3);
});
test('manoeuvres: the bow crosses the wind in a tack, the stern in a gybe, and the boom ends to leeward', () => {
  for (const kind of ['tack', 'gybe']) {
    const a = T.manoeuvre(kind, 0), m = T.manoeuvre(kind, 0.5), b = T.manoeuvre(kind, 1);
    assert.equal(Math.round(Math.abs(T.norm(m.h))), kind === 'tack' ? 0 : 180);
    assert.ok(a.boom < 0 && b.boom > 0, 'changes side');
    assert.ok(Math.sign(T.norm(a.h)) !== Math.sign(T.norm(b.h)));
  }
});
