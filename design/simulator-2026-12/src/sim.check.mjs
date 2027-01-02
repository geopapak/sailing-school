// node --test design/simulator-2026-12/src/*.check.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step, upright, norm, idealSheet, leeward, MISSIONS, KN, TICK } from './sim.js';
import { pilot, SHOW_SEED } from './pilot.js';
import { SET, ORDER } from './text.js';
import { readFileSync } from 'node:fs';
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
  for (const w of [6, 10, 15]) {
    assert.ok(polar[w][1] < polar[w][3] * 0.6, `${w}: ${polar[w]}`);
    for (const a of [0, 15]) { const long = hold(a, w, {}, 60).s, half = hold(a, w, {}, 30).s, way = (long.y - half.y) / 30 / KN; assert.ok(way < 0.2, `${w} knots, ${a} degrees: ${way.toFixed(2)} knots to windward`); }
  }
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
  let back = 0, out = 0;
  for (let t = 0; t < 25; t += TICK) { s = step(s, { rudder: 1, sheet: 1, hike: 0, autoHike: true }); back = Math.min(back, s.u); out = Math.max(out, Math.abs(s.twa) * D); }
  assert.ok(back < -0.2, `back ${back}`); assert.ok(out > 40, `twa ${out}`); // held on after that, the tiller turns the boat back into the wind: the words say when to straighten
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
    assert.ok(s.done && !s.stats.slams && s.stats.maxHeel * D < 20 && s.t < 190 && s.stats.irons === 0, tag);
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

// ---------- what the sailor's review asked for (docs/qa/S-029-sailor-review.md) ----------
const clampR = (v) => Math.max(-1, Math.min(1, v));
/** Close-hauled at a steady speed, no gusts. side 1: the wind comes from the right. */
function close(wind, side, at = 48) {
  let s = create({ mission: 'free', wind, gusty: 0, seed: 1 }); s = { ...s, gusts: [], psi: -side * at / D, side, boom: side * 0.3, crew: side * 0.3 };
  for (let t = 0; t < 25; t += TICK) s = step(s, { rudder: steer(s, -side * at), sheet: idealSheet(s), hike: 1, autoHike: true });
  return s;
}
/** The tiller stays where it is put: no autopilot, which would change the times. Gives the seconds until the sail fills on the other side, or null. */
function tack(from, side, rudder, speed = 1) {
  let s = { ...from, u: from.u * speed, v: from.v * speed };
  for (let t = 0; t < 20; t += TICK) { s = step(s, { rudder: side * rudder, sheet: idealSheet(s), hike: 1, autoHike: true }); if (norm(s.psi - s.wind.dir) * D * side > 42) return t; if (s.stuck) return null; }
  return null;
}
test('#2 a tack goes through with half the tiller when the boat has speed, and sticks when it is slow', () => {
  const rows = {};
  for (const wind of [7, 8, 10, 12, 15]) for (const side of [1, -1]) {
    const s = close(wind, side), row = rows[wind] = { knots: +(s.u / KN).toFixed(1), half: tack(s, side, 0.5), full: tack(s, side, 1), little: tack(s, side, 0.2), 'slow, half': tack(s, side, 0.5, 0.35), 'slow, full': tack(s, side, 1, 0.35) };
    assert.ok(row.half && row.half < 7, `${wind} knots, half: ${row.half}`); assert.ok(row.full, `${wind} full`); assert.ok(tack(s, side, 0.5, 0.85), `${wind}, half, a little slower`);
    assert.equal(row.little, null); assert.equal(row['slow, half'], null, `${wind} slow half`); assert.equal(row['slow, full'], null, `${wind} slow full`);
  }
  if (process.env.SHOW) console.table(rows);
});
test('#2 all the tiller brakes: up to 12 knots half of it takes the boat further to windward', () => {
  const made = (from, side, most) => { let s = from, over = false; for (let t = 0; t < 14; t += TICK) { if (norm(s.psi - s.wind.dir) * D * side > 40) over = true; s = step(s, { rudder: over ? clampR(steer(s, side * 48) / most) * most : side * most, sheet: idealSheet(s), hike: 1, autoHike: true }); } return s.y - from.y; };
  for (const wind of [7, 8, 10, 12, 15]) { const s = close(wind, 1), half = made(s, 1, 0.5), full = made(s, 1, 1); if (process.env.SHOW) console.log(wind, half.toFixed(1), full.toFixed(1)); assert.ok(wind < 15 ? half > full : half > full - 0.5, `${wind}: ${half} ${full}`); }
});
test('#6 who eases until the sail just stops flapping has almost all the speed', () => {
  for (const wind of [7, 10, 12]) for (const at of [50, 65, 80, 95, 110]) {
    const run = (sheet) => { let s = create({ mission: 'free', wind, gusty: 0, seed: 1 }); s = { ...s, gusts: [], psi: at / D, side: -1, boom: -0.5, crew: -0.3 }; let n = 0, u = 0, flap = 0; for (let t = 0; t < 22; t += TICK) { s = step(s, { rudder: steer(s, at), sheet, hike: 1, autoHike: true }); if (t > 16) { n++; u += s.u; flap += s.luff ? 1 : 0; } } return { u: u / n, flap: flap / n }; };
    let best = 0, edge = 0; for (let k = 0; k <= 1.001; k += 0.04) { const r = run(k); best = Math.max(best, r.u); if (r.flap < 0.02) edge = r.u; }
    assert.ok(edge > best * 0.9, `${wind} knots, ${at} degrees: ${(edge / best * 100).toFixed(0)}%`);
  }
});
test('#15 who follows the yellow mark stays under 15 degrees in the wind of the missions', () => {
  for (const wind of [7, 10, 12]) for (const at of [50, 65, 80, 95, 110]) { let s = create({ mission: 'free', wind, gusty: 0, seed: 1 }), most = 0; s = { ...s, gusts: [], psi: at / D, side: -1, boom: -0.5, crew: -0.3 }; for (let t = 0; t < 30; t += TICK) { s = step(s, { rudder: steer(s, at), sheet: idealSheet(s), hike: 1 }); if (t > 15) most = Math.max(most, leeward(s) * D); } assert.ok(most < 15, `${wind} ${at}: ${most.toFixed(1)}`); }
});
test('#17 with the weight on its own the sailor sits on the windward side', () => {
  for (const wind of [6, 10, 15]) for (const at of [50, 90, 130, 150, 170]) for (const side of [1, -1]) { let s = create({ mission: 'free', wind, seed: 3 }); s = { ...s, psi: -side * at / D, side, boom: side * 0.5, crew: side * 0.3 }; for (let t = 0; t < 25; t += TICK) { s = step(s, { rudder: steer(s, -side * at), sheet: idealSheet(s), hike: 1, autoHike: true }); if (t > 3 && Math.sign(s.twa) === side) assert.ok(s.crew * side > 0.05, `${wind} ${at} ${side}: ${s.crew}`); } }
});
test('#18 a gybe is praised only with the sheet in', () => {
  for (const wind of [5, 6, 10]) for (const sheet of [0.1, 0.3, 0.6, 1]) { let s = create({ mission: 'free', wind, gusty: 0, seed: 1 }); s = { ...s, gusts: [], psi: 150 / D, side: -1, boom: -0.6, crew: -0.3 }; const seen = []; for (let t = 0; t < 14; t += TICK) { s = step(s, { rudder: steer(s, 215), sheet, hike: 0, autoHike: true }); seen.push(...s.events); } assert.equal(seen.includes('gybe'), sheet < 0.4, `${wind} knots, sheet ${sheet}: ${seen}`); }
});
test('#8 the game knows why the boat fell over', () => {
  const fall = (o, set = {}) => { let s = { ...create({ mission: 'free', wind: 17, gusty: 0, seed: 1 }), ...set }; for (let t = 0; t < 60 && !s.capsized; t += TICK) s = step(s, { rudder: 0, sheet: 0, hike: 0, ...o(s) }); return s.fell; };
  assert.equal(fall((s) => ({ rudder: steer(s, 70) }), { psi: 70 / D, side: -1, boom: -0.3 }), 'lean', 'no gust, so the note does not speak of one');
  assert.equal(fall((s) => ({ rudder: steer(s, 70) }), { psi: 70 / D, side: -1, boom: -0.3, gustAt: 1e9 }), 'heel');
  assert.equal(fall((s) => ({ rudder: steer(s, 70) }), { psi: 70 / D, side: -1, boom: -0.3, gybeAt: 1e9 }), 'gybe');
  const by = { ...create({ mission: 'free', wind: 12, gusty: 0, seed: 1 }), boom: -1.4, side: -1 }; for (const psi of [170, -170]) assert.ok(leeward({ ...by, psi: psi / D, heel: 0.3 }) * leeward({ ...by, psi: 170 / D, heel: 0.3 }) > 0, 'dead downwind the sail says which side is which');
  assert.equal(fall((s) => ({ rudder: steer(s, 90) }), { heel: -1.2, p: -2, psi: 90 / D, side: -1, boom: -0.3 }), 'windward');
});
test('#1 on the wind dial the boom lies on the side away from the wind', () => {
  const turn = readFileSync(new URL('./main.js', import.meta.url), 'utf8').match(/el\.boat\.setAttribute\('transform', `rotate\(\$\{\((-?)s\.boom/)[1] ? -1 : 1; // the boom is drawn down from the mast
  for (const at of [50, 90, 130, 165, -50, -90, -130, -165]) { const side = -Math.sign(at); let s = create({ mission: 'free', wind: 10, gusty: 0, seed: 1 }); s = { ...s, psi: at / D, side, boom: side * 0.5 }; for (let t = 0; t < 8; t += TICK) s = step(s, { rudder: steer(s, at), sheet: 0.5, hike: 1, autoHike: true }); const boom = -Math.sin(turn * s.boom), wind = Math.sin(norm(s.wind.dir - s.psi)); assert.ok(Math.abs(s.boom) > 0.1 && boom * wind < 0, `heading ${at}`); }
});
