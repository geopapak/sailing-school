// node --test design/boats-2027-01/src/fast.check.mjs : the fast boat, in numbers and as drawn
import test from 'node:test'; import assert from 'node:assert/strict';
import { rolldown } from 'rolldown'; import { fileURLToPath } from 'node:url';
import { create, step, KN } from '../../keelboat-2027-01/src/sim.js'; import { pilot, hands } from '../../keelboat-2027-01/src/pilot.js'; import { MISSIONS } from './fast.js';
import { crossings, throughs, gridOf } from './crossings.mjs';
const D = 180 / Math.PI;
const settle = (w, a, sail, secs = 60) => { let s = create({ boat: 'fast', wind: w, gusty: 0 }), n = 0, kn = 0; s.psi = a / D; s.course = a; s.fore = s.want = sail; s.front.lead = -Math.sign(a); for (let i = 0; i < secs * 60; i++) { s = step(s, {}); if (i > secs * 40) { kn += s.u / KN; n++; } } return { s, kn: kn / n }; };
const play = (mission, seed, mine) => { let s = create({ boat: 'fast', mission, seed }), p, h; const ev = {}; for (let i = 0; i < 18000 && !s.done; i++) { const q = pilot(s, p); p = q.p; s.course = q.course; const w = mine ? hands(s, h) : null; h = w?.h; s = step(s, { ...w?.input, acts: [...q.acts, ...(w?.input.acts ?? [])] }); for (const e of s.events) ev[e] = (ev[e] ?? 0) + 1; } return { s, ev }; };

// Published figures for this size of boat, from search summaries: close-hauled 5.6 and beam reach 7.4 in 12 knots; beam reach 9.1 and about 12 downwind in 20. Room for 15%.
test('speeds are near the published ones', () => { for (const [w, a, n, want] of [[12, 46, 'jib', 5.6], [12, 90, 'jib', 7.4], [12, 154, 'asym', 6.2], [20, 100, 'asym', 9.1], [20, 135, 'asym', 12]]) { const v = settle(w, a, n).kn; assert.ok(Math.abs(v / want - 1) < 0.15, `${w} kn ${a}° ${n}: ${v.toFixed(1)}, published ${want}`); } });
test('in 12 knots it planes at one angle only: not higher, not lower', () => { assert.ok(settle(12, 118, 'asym').kn > 9); for (const a of [95, 135, 150]) assert.ok(settle(12, a, 'asym').kn < 8, `${a}`); assert.ok(settle(12, 118, 'jib').kn < 8); });
test('the crew finishes every mission, also with the hands of the player', () => { for (const m of Object.keys(MISSIONS).filter((k) => k !== 'free')) for (const seed of [1, 2, 3, 4]) for (const mine of [false, true]) { const { s, ev } = play(m, seed, mine); assert.ok(s.done && !ev.slam && !ev.broach, `${m} ${seed} ${mine}: ${s.progress} ${JSON.stringify(ev)}`); } });
test('planing is not won with the jib, nor at a wrong angle', () => { for (const [sail, c] of [['jib', 118], ['asym', 95], ['asym', 135]]) for (const seed of [1, 2, 3]) { let s = create({ boat: 'fast', mission: 'plane', seed }); s.course = c; for (let i = 0; i < 7200 && !s.done; i++) s = step(s, { acts: i === 60 ? ['set:' + sail] : [] }); assert.ok(!s.done, `${sail} ${c}`); } });
test('a big sail held tight, carried too high in a strong wind, takes the rudder away', () => { let n = 0; for (const seed of [1, 2, 3, 4, 5]) { let s = create({ boat: 'fast', wind: 18, seed }); s.fore = s.want = 'asym'; s.psi = 105 / D; s.course = 105; s.front.lead = -1; for (let i = 0; i < 5400; i++) s = step(s, i < 600 ? {} : { front: 'me' }); n += s.stats.broaches; } assert.ok(n > 2, `${n}`); });
test('after a tack nothing happens until the old sheet is let go', () => { let s = settle(10, 45, 'jib', 20).s; s = step(s, { acts: ['tack'] }); for (let i = 0; i < 600; i++) s = step(s, { front: 'me', sheetTo: 0 }); assert.ok(s.front.backed); s = step(s, { front: 'me', sheetTo: 1, acts: ['release'] }); assert.ok(!s.front.backed); });

// the drawing
const at = (p) => fileURLToPath(new URL(p, import.meta.url)), lib = '../../simulator-2026-12/vendor/';
const ctx = new Proxy({}, { get: () => () => {}, set: () => true }); globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
const b = await rolldown({ input: at('sport.js'), plugins: [{ name: 'three', resolveId: (id) => id === 'three' ? at(lib + 'three.module.min.js') : id === './three.core.js' ? at(lib + 'three.core.min.js') : null }] });
const { output } = await b.generate({ format: 'esm' }); const { sport } = await import('data:text/javascript;base64,' + Buffer.from(output[0].code).toString('base64')); const boat = sport();
for (const [sail, angles] of [['jib', [42, 50, 60, 75, 90, 110]], ['asym', [90, 100, 115, 130, 150, 165]]]) test(`${sail}: clear of mainsail, mast, boom and rigging`, () => {
  const bad = []; for (const side of [1, -1]) for (const w of [6, 12]) for (const a of angles) { const { s } = settle(w, a * side, sail, 30); boat.reset(); boat.pose(s, s.t, 1 / 60);
    const m = gridOf(boat, boat.main), f = gridOf(boat, boat.front(sail)), c = crossings(m, f), lines = [...boat.wires(Math.sign(-s.main.angle) || 1), boat.boom()], n = throughs(f, lines); if (c.length || n) bad.push(`${a * side}° ${w} kn: mainsail ${c.length}${c.length ? ` at ${Math.min(...c).toFixed(1)}-${Math.max(...c).toFixed(1)} m` : ''}, lines ${n}`); }
  assert.deepEqual(bad, []);
});
