// node --test design/simulator-2026-12/v3/src/*.check.mjs : what is said, and what happens to somebody who does it
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, norm, idealSheet, leeward, TICK, KN } from './sim.js';
import { advice, calmMind } from './advice.js';
import { BRIEF, LIGHT, SAY, WORDS } from './text.js';
const D = 180 / Math.PI, clamp = (v) => Math.max(-1, Math.min(1, v));
const steer = (s, h) => clamp(norm(h / D - s.psi) * 2.4 - s.r * 0.9) * (s.u < -0.05 ? -1 : 1);
const boat = (wind, at, more = {}) => { const side = -Math.sign(at); return { ...create({ mission: 'free', wind, gusty: 0, seed: 1 }), gusts: [], psi: at / D, side, boom: side * 0.4, crew: side * 0.3, ...more }; };
const still = (s) => step(s, { rudder: 0, sheet: idealSheet(s), hike: 1, autoHike: true }, 1e-6);

test('#3 leaning away from the wind: ease; leaning towards it: the opposite', () => {
  for (const at of [70, -70]) {
    const side = -Math.sign(at), lee = still(boat(10, at, { heel: -side * 27 / D })), wind = still(boat(10, at, { heel: side * 16 / D }));
    assert.ok(leeward(lee) > 0 && leeward(wind) < 0);
    assert.equal(advice(lee, calmMind)[0], 'heel'); assert.equal(advice(lee, calmMind, { autoHike: true })[0], 'heelAuto');
    assert.equal(advice(wind, calmMind)[0], 'windward'); assert.equal(advice(wind, calmMind, { autoHike: true })[0], 'windwardAuto');
  }
});
test('#3 who does what is said while leaning towards the wind comes back up, and who eases does not', () => {
  const run = (hike, pull) => { let s = boat(10, 100, { heel: -14 / D }); for (let t = 0; t < 6; t += TICK) s = step(s, { rudder: steer(s, 100), sheet: idealSheet(s) + pull, hike }); return -leeward(s) * D; };
  assert.ok(run(0, -0.08) < 6, `${run(0, -0.08)}`); assert.ok(run(2, 0.3) > 10, `${run(2, 0.3)}`);
});
test('#4 #5 in a tack: keep turning until the sail fills, never «bear away» on the way in', () => {
  for (const wind of [7, 8, 10, 12, 15]) for (const side of [1, -1]) for (const late of [0.3, 0.8, 1.3]) {
    let s = boat(wind, -side * 48), mind = calmMind, key = '', seen = [], over = 0, t = 0;
    for (; t < 20; t += TICK) { s = step(s, { rudder: steer(s, -side * 48), sheet: idealSheet(s), hike: 1, autoHike: true }); [, mind] = advice(s, mind); }
    for (t = 0; t < 14; t += TICK) { // turns with half the tiller, and straightens only after the words are gone
      if (!over && seen.includes('tack') && key !== 'tack') over = t;
      const rudder = over && t - over > late ? steer(s, side * 48) : side * 0.5;
      s = step(s, { rudder, sheet: idealSheet(s), hike: 1, autoHike: true }); [key, mind] = advice(s, mind, { rudder }); if (key !== seen.at(-1)) seen.push(key);
      if (!over) assert.notEqual(key, 'noGo', `${wind} ${t.toFixed(1)}: ${seen}`);
    }
    assert.ok(seen.includes('tack') && !seen.includes('irons') && s.u > 1, `${wind} knots, ${late} s late: ${seen}, ${(s.u / KN).toFixed(1)} knots`);
  }
});
test('#9 stuck: who does what is said, and keeps to the yellow mark, sails again', () => {
  for (const wind of [7, 8, 10, 12, 15]) for (const nose of [-12, -3, 3, 12]) for (const hold of [1, -1]) for (const autoHike of [true, false]) {
    let s = { ...boat(wind, nose), u: 0.1, v: 0 }, mind = calmMind, key = '', was = false, sheet = 0, t = 0, free = 0;
    for (; t < 45 && !free; t += TICK) {
      [key, mind] = advice(s, mind, { autoHike }); if (key === 'irons') was = true;
      const turn = key === 'irons' ? hold : was ? steer(s, Math.sign(norm(s.psi)) * 60) : 0;
      sheet += Math.max(-0.5 * TICK, Math.min(0.8 * TICK, idealSheet(s) - sheet)); s = step(s, { rudder: turn, sheet, hike: 1, autoHike }); if (was && key !== 'irons' && s.u > 1) free = t;
    }
    assert.ok(free && free < 25, `${wind} knots, bow ${nose}, tiller ${hold}, auto ${autoHike}: ${free.toFixed(1)}`);
  }
});
test('#10 almost dead downwind with the sheet out: a warning before the boom comes over, to everybody', () => {
  for (const hints of [true, false]) { let s = boat(8, 140), mind = calmMind, key, warned = 0, came = 0; for (let t = 0; t < 30 && !came; t += TICK) { s = step(s, { rudder: steer(s, 140 + t * 4), sheet: 0.9, hike: 0, autoHike: true }); [key, mind] = advice(s, mind, { hints }); if (key === 'boom' && !warned) warned = t; if (s.events.includes('slam')) came = t; } assert.ok(warned && came - warned > 1.5, `warned ${warned}, came ${came}`); }
  const inside = still(boat(8, 168, { sheet: 20 / D, boom: -20 / D })); assert.notEqual(advice(inside, calmMind)[0], 'boom');
});
test('#13 the order: edge, stuck, lean, boom downwind, gust, and then the rest', () => {
  const gust = [{ id: 9, k: 0.5, r: 20, turn: 0, x: 0, y: 30 }], s = { ...still(boat(10, 30)), gusts: gust };
  assert.equal(advice(s, calmMind)[0], 'gust'); assert.equal(advice({ ...s, heel: 30 / D }, calmMind)[0], 'heel'); assert.equal(advice({ ...s, heel: 30 / D, stuck: true }, calmMind)[0], 'irons'); assert.equal(advice({ ...s, stuck: true, out: true }, calmMind)[0], 'out');
  const down = { ...still(boat(10, 170, { sheet: 1.4, boom: -1.2 })), gusts: gust }; assert.equal(advice(down, calmMind)[0], 'boom');
  let mind = calmMind, key; for (let t = 0; t < 5; t += 0.1) [key, mind] = advice({ ...s, t: s.t + t }, mind); assert.notEqual(key, 'gust'); // the same gust does not hide the rest
});
test('#6 #16 praise only close to the yellow mark, upwind and downwind', () => {
  for (const at of [60, 90, 120, 150]) for (const off of [-0.45, -0.25, 0, 0.3]) {
    let s = boat(8, at), mind = calmMind, good = 0, n = 0; const mark = idealSheet(step(s, { rudder: 0, sheet: 0.5, hike: 1 }));
    for (let t = 0; t < 20; t += TICK) { const to = idealSheet(s) + off; s = step(s, { rudder: steer(s, at), sheet: to, hike: 1, autoHike: true }); let k; [k, mind] = advice(s, mind, { autoHike: true }); if (t > 10) { n++; good += k === 'good' ? 1 : 0; } }
    const real = Math.abs(s.off) * D < 6; assert.equal(good / n > 0.9, real, `${at} degrees, ${off} from the mark (${mark.toFixed(2)}): ${(good / n * 100).toFixed(0)}%`);
  }
});
test('#14 nobody is told to hang out when the boat does it', () => {
  for (const words of [LIGHT.gusts, ...Object.values(SAY.heelAuto), ...Object.values(SAY.gustAuto), ...Object.values(SAY.windwardAuto)]) assert.ok(!/κρεμ|[Ββ]άρος/.test(words), words);
  assert.ok(LIGHT.gusts !== BRIEF.gusts.teens);
});
test('#19 the hard words are there to be explained', () => {
  assert.ok(WORDS.kids[0][0].test(SAY.start.kids) && WORDS.kids[0][0].test('Σκότα')); assert.ok(WORDS.teens[0][0].test(SAY.noGo.teens));
});
