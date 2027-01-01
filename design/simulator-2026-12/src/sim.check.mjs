// node --test design/simulator-2026-12/src/sim.check.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, upright, norm, idealSheet, MISSIONS, KN, TICK } from './sim.js';
import { pilot, SHOW_SEED } from './pilot.js';
import { SET, ORDER } from './text.js';
const D = 180 / Math.PI;
const steer = (s, h) => Math.max(-1, Math.min(1, norm(h / D - s.psi) * 2.4 - s.r * 0.9));
function hold(twa, wind, opt = {}, secs = 40) {
  let s = create({ mission: 'free', wind, gusty: 0, seed: 1 });
  s.psi = twa / D; s.side = -1; s.boom = -s.boom; s.crew = -s.crew;
  let sum = 0, n = 0, heel = 0;
  for (let t = 0; t < secs && !s.capsized; t += TICK) {
    s = step(s, { rudder: steer(s, twa), sheet: 0.5, hike: 0, autoSheet: true, autoHike: true, ...opt });
    if (t > secs - 10) { sum += s.u; heel += s.heel; n++; }
  }
  return { s, kn: sum / n / KN, heel: heel / n * D };
}
const polar = {};
for (const w of [6, 10, 15]) polar[w] = [0, 30, 45, 60, 90, 120, 150, 180].map((a) => +hold(a, w).kn.toFixed(1));
if (process.env.SHOW) console.table(polar);

test('no-go zone comes from the forces', () => {
  for (const w of [6, 10, 15]) { assert.ok(polar[w][0] < 0.3, `${w}: ${polar[w]}`); assert.ok(polar[w][1] < polar[w][3] * 0.6, `${w}: ${polar[w]}`); }
});
test('reaching is the fastest, speeds are those of a small dinghy', () => {
  for (const w of [6, 10, 15]) { const p = polar[w]; assert.ok(Math.max(p[4], p[5]) >= Math.max(p[2], p[7])); }
  assert.ok(polar[10][2] > 2.5 && polar[10][2] < 5.5, `${polar[10]}`); assert.ok(polar[10][4] > 4 && polar[10][4] < 9, `${polar[10]}`);
});
test('apparent wind is ahead of the true wind', () => {
  const { s } = hold(90, 10); assert.ok(Math.abs(s.aw.angle) < Math.abs(s.twa) - 0.1);
});
test('strong wind, tight sheet and no weight capsize; easing saves it', () => {
  const o = { autoSheet: false, autoHike: false, hike: 0 };
  assert.ok(hold(70, 17, { ...o, sheet: 0.1 }).s.capsized);
  assert.ok(!hold(70, 17, { ...o, sheet: 1 }).s.capsized);
});
test('over-trimmed is slower', () => {
  assert.ok(hold(100, 8, { autoSheet: false, sheet: 0.02 }).kn < hold(100, 8).kn * 0.8);
});
test('stuck head to wind drifts back, and the reversed rudder frees the boat', () => {
  let s = create({ mission: 'free', wind: 10, gusty: 0, seed: 1 }); s.psi = 0; s.u = 0;
  let back = 0;
  for (let t = 0; t < 25; t += TICK) { s = step(s, { rudder: 1, sheet: 1, hike: 0, autoHike: true }); back = Math.min(back, s.u); }
  assert.ok(back < -0.2, `back ${back}`); assert.ok(Math.abs(s.twa) * D > 40, `twa ${s.twa * D}`);
});
test('same seed and inputs, same game; step does not change its input', () => {
  const run = () => { let s = create({ mission: 'lap', wind: 11, seed: 7 }); for (let i = 0; i < 2400; i++) s = step(s, { rudder: Math.sin(i / 90), sheet: 0.4, hike: 1 }); return JSON.stringify(s); };
  assert.equal(run(), run());
  const s = create({ mission: 'lap', wind: 11, seed: 7 }), c = JSON.stringify(s); step(s, { rudder: 1, sheet: 0, hike: 2 }); assert.equal(JSON.stringify(s), c);
});
const lee = (s) => -s.heel * Math.sign(s.twa || 1) * D; // heel away from the wind
export function sail(mission, wind, seed, max = 400) {
  let s = create({ mission, wind, seed }), tack = 1;
  const seen = [];
  while (s.t < max && !s.done && !s.capsized) {
    let h = 90;
    const m = MISSIONS[mission].marks[s.next];
    if (!m && Math.abs(s.x) > 100) h = s.x > 0 ? 270 : 90;
    if (!m && !(Math.abs(s.x) > 100)) h = Math.sin(s.psi) >= 0 ? 90 : 270;
    if (m) {
      const b = Math.atan2(m[0] - s.x, m[1] - s.y) * D, off = norm((b - s.wind.dir * D) / D) * D;
      if (Math.abs(off) < 50) { if (Math.abs(off) > 44) tack = Math.sign(off); if (tack * (s.x - m[0]) > 32) tack = -tack; h = s.wind.dir * D + tack * 50; } else h = b;
    }
    s = step(s, { rudder: steer(s, h), sheet: idealSheet(s), hike: lee(s) > 12 ? 2 : lee(s) > 4 ? 1 : 0 });
    seen.push(...s.events);
  }
  return { s, seen };
}
for (const mission of ['flat', 'gusts', 'upwind', 'lap']) test(`${mission} can be finished with manual controls`, () => {
  for (const wind of [7, 9, 12]) for (const seed of [1, 2, 3, 4]) {
    const { s, seen } = sail(mission, wind, seed);
    if (process.env.SHOW) console.log(mission, wind, seed, s.done, s.t.toFixed(0) + 's', 'heel', (s.stats.maxHeel * D).toFixed(0), s.capsized, [...new Set(seen)].join());
    assert.ok(s.done, `${mission} wind ${wind} seed ${seed}: t ${s.t.toFixed(0)} next ${s.next} prog ${s.progress} capsized ${s.capsized}`);
  }
});
function demo(mission, wind, seed, autoHike) { let s = create({ mission, wind, seed }), p = null; while (s.t < 240 && !s.done && !s.capsized) { p = pilot(s, p); s = step(s, { ...p, autoHike }); } return s; }
test('each demonstration ends calmly: no capsize, no slam, little lean', () => {
  for (const band of Object.keys(SET)) for (const m of ORDER) {
    const s = demo(m, SET[band].wind[m], SHOW_SEED[m], SET[band].hike), tag = `${band} ${m}: ${s.t.toFixed(0)} s, ${(s.stats.maxHeel * D).toFixed(0)} deg`;
    if (process.env.SHOW) console.log(tag);
    assert.ok(s.done && !s.stats.slams && s.stats.maxHeel * D < 20 && s.t < 190, tag);
  }
});
test('the demonstration can also start when the boat is stuck head to wind', () => {
  let s = { ...create({ mission: 'lap', wind: 11, seed: 3 }), psi: 0, u: 0 }, p = null;
  for (let t = 0; t < 25; t += TICK) { p = pilot(s, p); s = step(s, p); }
  assert.ok(!s.capsized && s.u > 1, `u ${s.u}`);
});
test('after a capsize the boat goes on from the same place and does not fall over again', () => {
  for (const wind of [6, 10, 15]) for (const seed of [1, 2, 3, 4, 5]) for (const side of [1, -1]) {
    let s = create({ mission: 'lap', wind, seed }); s = { ...s, psi: side * 1.3, side: -side, x: 31, y: 17, next: 1, progress: 1, heel: 1.6, capsized: true };
    const c = JSON.stringify(s); let n = upright(s); assert.equal(JSON.stringify(s), c);
    assert.deepEqual([n.x, n.y, n.next, n.progress, n.t], [31, 17, 1, 1, s.t]);
    let most = 0; for (let t = 0; t < 12; t += TICK) { n = step(n, { rudder: 0, sheet: 0.8, hike: 1 }); most = Math.max(most, Math.abs(n.heel) * D); }
    assert.ok(!n.capsized && most < 45, `wind ${wind} seed ${seed}: ${most.toFixed(0)} deg`);
  }
});
