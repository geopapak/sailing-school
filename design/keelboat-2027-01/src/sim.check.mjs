// node --test design/keelboat-2027-01/src/sim.check.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import { create, step, KN, MISSIONS, lineFor, grips, clamp } from './sim.js'; import { pilot, hands } from './pilot.js';
const D = 180 / Math.PI;
const settle = (w, a, sail, secs = 100, reef = 0) => { let s = create({ wind: w, gusty: 0 }); s.psi = a / D; s.course = a; s.fore = s.want = sail; s.front.lead = s.front.pole = -1; s.main.reef = s.main.want = reef; for (let i = 0; i < secs * 60; i++) s = step(s, {}); return s; };
const kn = (w, a, sail) => settle(w, a, sail).u / KN;
const play = (mission, seed, mine, secs = 600) => { let s = create({ mission, seed }), p, h; const ev = {}; for (let i = 0; i < secs * 60 && !s.done; i++) { const q = pilot(s, p); p = q.p; s.course = q.course; const w = mine ? hands(s, h) : null; h = w?.h; s = step(s, { ...w?.input, acts: [...q.acts, ...(w?.input.acts ?? [])] }); for (const e of s.events) ev[e] = (ev[e] ?? 0) + 1; } return { s, ev }; };

test('each front sail is the fastest where it should be', () => {
  const best = (w, a) => ['jib', 'code0', 'asym', 'sym'].map((n) => [kn(w, a, n), n]).sort((x, y) => y[0] - x[0])[0][1];
  assert.equal(best(10, 43), 'jib'); assert.equal(best(6, 80), 'code0'); assert.equal(best(10, 130), 'asym'); assert.equal(best(10, 175), 'sym');
});
// The ranges the sail locker shows the player, in text.js.
test('each big sail fills in the whole range that the game writes on its button', () => { for (const [n, lo, hi] of [['code0', 60, 115], ['asym', 95, 155], ['sym', 130, 180]]) for (const w of [7, 12]) for (const a of [lo + 3, (lo + hi) / 2, hi - 3]) { const s = settle(w, a, n, 60); assert.ok(s.front.power > 0.4 && !s.front.luff, `${n} ${a}° ${w} kn: ${s.front.power.toFixed(2)}`); } });
test('speeds stay in the range of a 34-foot boat', () => { for (const [w, a, n, lo, hi] of [[10, 43, 'jib', 4.5, 6.3], [10, 90, 'jib', 6, 7.5], [16, 43, 'jib', 5.3, 7], [16, 120, 'asym', 7, 9.5]]) { const v = kn(w, a, n); assert.ok(v > lo && v < hi, `${w} kn ${a}° ${n}: ${v.toFixed(1)}`); } });
test('straight into the wind it stops', () => { let s = create({ wind: 12, gusty: 0 }); for (let i = 0; i < 2400; i++) { s.course = 5; s = step(s, { helm: 'me', rudder: clamp(-(-s.twa * D) * 0.05 - s.r * 3, -1, 1) }); } assert.ok(s.u / KN < 1.2, `${s.u / KN}`); });
test('reefing makes it heel less and costs no speed in 20 knots', () => { const a = settle(20, 43, 'jib'), b = settle(20, 43, 'jib', 100, 2); assert.ok(Math.abs(b.heel) < Math.abs(a.heel) - 2 / D); assert.ok(b.u > a.u - 0.2); });
test('a sheet with too few turns slips, with three it holds', () => { const after = (turns) => { let s = settle(14, 60, 'jib', 30); const from = s.front.line; s.front.turns = turns; for (let i = 0; i < 300; i++) s = step(s, { front: 'me' }); return s.front.line - from; }; assert.ok(after(1) > 0.1); assert.equal(after(3), 0); assert.ok(grips(3) > grips(2) * 2); });
test('the handle does nothing useful without three turns, and a loaded sheet cannot be pulled by hand', () => {
  const work = (turns, input) => { let s = settle(12, 60, 'jib', 30); s.front.turns = turns; const a = s.front.line; for (let i = 0; i < 120; i++) s = step(s, { front: 'me', ...input }); return { d: a - s.front.line, s }; };
  assert.ok(work(3, { crank: 0.12 }).d > 0.03); assert.ok(work(2, { crank: 0.12 }).d < 0.01); assert.ok(work(3, { pull: true }).d <= 0);
});
test('the crew finishes every mission, with no hard gybe and no loss of control', () => { for (const m of Object.keys(MISSIONS).filter((k) => k !== 'free')) for (const seed of [1, 2, 3, 4]) { const { s, ev } = play(m, seed); assert.ok(s.done, `${m} ${seed}: ${s.progress}`); assert.ok(!ev.slam, `${m} ${seed}: slam`); assert.ok(!ev.broach, `${m} ${seed}: broach`); } });
// After letting go the sheet has no turns, so it runs for about a second in each manoeuvre: at most four seconds of slipping in a mission.
test('the same missions can be finished with the player\'s own hands on the winch', () => { for (const m of ['tack', 'light', 'asym', 'sym', 'broach']) for (const seed of [1, 2, 3]) { const { s, ev } = play(m, seed, true); assert.ok(s.done, `${m} ${seed}: ${s.progress} ${s.t}`); assert.ok(!ev.skid && (ev.slip ?? 0) < 240, `${m} ${seed}: ${JSON.stringify(ev)}`); } });
test('code zero is needed for the light-wind mission', () => { let s = create({ mission: 'light', seed: 1 }); for (let i = 0; i < 9000; i++) s = step(s, {}); assert.ok(!s.done, `${s.progress}`); });
test('the gust mission is not won by doing nothing', () => { let won = 0; for (const seed of [1, 2, 3, 4, 5, 6]) { let s = create({ mission: 'broach', seed }); for (let i = 0; i < 9000 && !s.done; i++) s = step(s, i < 300 ? {} : { front: 'me' }); won += s.done; } assert.ok(won <= 1, `${won}`); });
test('an asymmetric carried too high in 22 knots takes the helm away', () => { let n = 0; for (const seed of [1, 2, 3, 4, 5]) { let s = create({ wind: 22, seed }); s.fore = s.want = 'asym'; s.psi = s.course = 0; s.psi = 100 / D; s.course = 100; s.front.lead = -1; for (let i = 0; i < 5400; i++) s = step(s, i < 900 ? {} : { front: 'me' }); n += s.stats.broaches; } assert.ok(n > 2, `${n}`); });
test('a gybe with the sheet let out is hard, with the sheet in it is not', () => { const go = (sheet) => { let s = settle(12, 150, 'jib', 20); s.course = -150; s.via = 'stern'; let e = []; for (let i = 0; i < 1500; i++) { s = step(s, { main: 'me', mainSheet: sheet, helm: 'me', rudder: clamp((i < 900 ? 0.5 : 0) - s.r, -1, 1) }); e.push(...s.events); } return e; }; assert.ok(go(1).includes('slam')); assert.ok(go(0.1).includes('gybe') && !go(0.1).includes('slam')); });
test('the same seed gives the same sail', () => { const a = play('asym', 3).s, b = play('asym', 3).s; assert.deepEqual(a, b); });
test('the step never changes its input', () => { const s = create({}), c = structuredClone(s); step(s, { acts: ['tack', 'reef+', 'set:asym'], front: 'me', crank: 1 }); assert.deepEqual(s, c); });
