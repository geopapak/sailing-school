// node --test design/first-lap-2027-01/src/lap.check.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Q from './lap.js';

/** Sails a whole lap. `hands` may change what the pilot does, to play a beginner. */
function sail(wind, { own = false, hands = (i) => i, max = 400 } = {}) {
  let L = Q.start(wind), a = null; const all = [];
  while (!L.done && L.time < max) { a = Q.pilot(L, a); L = Q.tick(L, hands({ ...a, autoHike: !own }, L)); all.push(...L.events); }
  return { L, all };
}
/** Hands of a beginner: the sail is set once for each leg and the turn comes late and slowly. */
const novice = (i, L) => ({ ...i, sheet: L.leg ? 0.7 : 0.2, rudder: i.rudder * 0.55 });

test('the demonstration finishes in 60 to 90 seconds in every wind, with one and the same number each time', () => {
  for (const w in Q.WINDS) {
    const { L, all } = sail(w), again = sail(w).L;
    assert.ok(L.done && L.time > 60 && L.time < 90, `${w} ${L.time}`);
    assert.ok(Math.abs(L.time - Q.WINDS[w].demo) < 0.06, `the menu says ${Q.WINDS[w].demo}, the lap took ${L.time}`);
    assert.deepEqual(Q.keep(again), Q.keep(L), 'same input, same lap');
    assert.equal(all.filter((e) => e === 'round').length, 1); assert.equal(L.flips, 0); assert.equal(L.s.stats.slams, 0);
    assert.ok(L.up > L.time / 2, 'against the wind takes longer');
  }
});
test('with the weight in the player\'s hands it is still possible in every wind', () => {
  for (const w in Q.WINDS) assert.ok(sail(w, { own: true }).L.done, w);
});
test('a beginner also finishes, later than the demonstration', () => {
  for (const w in Q.WINDS) { const { L } = sail(w, { hands: novice }); assert.ok(L.done, w); assert.ok(L.time > sail(w).L.time + 3, `${w} ${L.time}`); assert.ok(L.time < 180, `${w} ${L.time}`); }
});
test('hands off the boat never wins', () => {
  for (const w in Q.WINDS) { let L = Q.start(w); for (let i = 0; i < 60 * 240; i++) L = Q.tick(L, { rudder: 0, sheet: Q.idealSheet(L.s), hike: 1, autoHike: true }); assert.equal(L.done, false, w); assert.equal(L.leg, 0, w); }
});
test('the wind belongs to the map: it is the same wherever the boat is', () => {
  let a = Q.start('mid'), b = Q.start('mid');
  for (let i = 0; i < 1200; i++) { a = Q.tick(a, { rudder: 0, sheet: 0.1, hike: 1, autoHike: true }); b = Q.tick(b, { rudder: 0.3, sheet: 0.6, hike: 1, autoHike: true }); }
  assert.ok(Math.hypot(a.s.x - b.s.x, a.s.y - b.s.y) > 10); assert.deepEqual(a.s.gusts, b.s.gusts); assert.equal(a.s.t, b.s.t);
});
test('a gust comes and goes softly', () => {
  for (let t = 0; t < 120; t += 0.5) { const a = Q.gustsAt(Q.WINDS.hard, t), b = Q.gustsAt(Q.WINDS.hard, t + 1 / 60); a.forEach((g, i) => { if (g.id === b[i].id) assert.ok(Math.abs(g.k - b[i].k) < 0.02); else assert.ok(g.k < 0.02 && b[i].k < 0.02); }); }
});
test('the boat glides to the line and crosses it at zero', () => {
  const L = Q.start('mid'), a = Q.gliding(L, -3), b = Q.gliding(L, 0);
  assert.ok(a.y < -3); assert.ok(Math.abs(b.y - L.s.y) < 1e-9 && Math.abs(b.x - L.s.x) < 1e-9);
});
test('the mark counts only when the boat has gone around it, from either side', () => {
  const at = (x0, x1, y) => { const L = Q.start('mid'); return Q.tick({ ...L, s: { ...L.s, x: x0, y, u: 0, v: (x1 - x0) * 60, psi: 0 } }, { rudder: 0, sheet: 1, hike: 0, autoHike: true }); };
  assert.equal(at(0.05, -0.05, 50).leg, 0, 'below the mark'); assert.equal(at(0.05, -0.05, 64).leg, 1); assert.equal(at(-0.05, 0.05, 64).leg, 1);
});
test('the finish counts only between the two buoys, after the mark', () => {
  const at = (leg, x) => { const L = Q.start('mid'); return Q.tick({ ...L, leg, n: 600, s: { ...L.s, x, y: 0.01, u: 3, v: 0, psi: Math.PI } }, { rudder: 0, sheet: 1, hike: 0, autoHike: true }); };
  assert.equal(at(1, 0).done, true); assert.equal(at(1, 30).done, false); assert.deepEqual(at(1, 30).events.filter((e) => e === 'wide'), ['wide']); assert.equal(at(0, 0).done, false);
  assert.ok(Math.abs(at(1, 0).time - 10) < 0.02);
});
test('the gap to the shadow: zero against yourself, and the real difference at the line', () => {
  const ghost = Q.keep(sail('mid').L); let L = Q.start('mid'), a = null, worst = 0;
  while (!L.done) { a = Q.pilot(L, a); L = Q.tick(L, { ...a, autoHike: true }); if (Q.gap(L, ghost) > worst) worst = Q.gap(L, ghost); }
  assert.ok(Math.abs(Q.gap(L, ghost)) < 0.01);
  const slow = sail('mid', { hands: novice }).L; assert.ok(Math.abs(Q.gap(slow, ghost) - (slow.time - ghost.time)) < 0.01);
});
test('the shadow is where the boat was', () => {
  const { L } = sail('mid'), g = Q.keep(L), p = Q.ghostAt(g, L.time), q = Q.ghostAt(g, 999);
  assert.ok(Math.hypot(p.x - L.s.x, p.y - L.s.y) < 0.6); assert.ok(q.over && Math.hypot(q.x - L.s.x, q.y - L.s.y) < 0.6);
});
test('a capsize costs time, not the lap', () => {
  let L = Q.start('hard'); const t0 = L.time; L = { ...L, s: { ...L.s, heel: -1.5 } }; L = Q.tick(L, { rudder: 0, sheet: 0, hike: 0 }); assert.equal(L.s.capsized, true); assert.equal(L.flips, 1);
  let n = 0; while (L.s.capsized) { L = Q.tick(L, { rudder: 0, sheet: 0, hike: 0 }); n++; assert.ok(n < 1000); }
  assert.ok(Math.abs(L.time - t0 - 6) < 0.1); assert.equal(Q.lesson(L), 'flip'); assert.equal(Q.lesson({ ...L, fell: 'windward' }), 'windward', 'the note names the real cause'); assert.ok(Math.abs(L.s.heel) < 0.1);
});
