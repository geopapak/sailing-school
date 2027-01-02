// node --test design/keelboat-2027-01/src/sails.check.mjs : do the sails, as drawn, go through each other, the boom or the shrouds?
import test from 'node:test'; import assert from 'node:assert/strict';
import { rolldown } from 'rolldown'; import { fileURLToPath } from 'node:url';
import { create, step, highFor } from './sim.js';
const at = (p) => fileURLToPath(new URL(p, import.meta.url)), lib = '../../simulator-2026-12/vendor/';
// three and the yacht are bundled in memory; the only thing they ask from a browser is a canvas to paint the cloth on
const ctx = new Proxy({}, { get: () => () => {}, set: () => true }); globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
const b = await rolldown({ input: at('yacht.js'), plugins: [{ name: 'three', resolveId: (id) => id === 'three' ? at(lib + 'three.module.min.js') : id === './three.core.js' ? at(lib + 'three.core.min.js') : null }] });
const { output } = await b.generate({ format: 'esm' }); const { yacht } = await import('data:text/javascript;base64,' + Buffer.from(output[0].code).toString('base64'));
const D = 180 / Math.PI, boat = yacht();
/** Grid of a sail in the boat's own axes: x starboard, y up, z aft. */
const grid = (mesh) => { boat.all.updateMatrixWorld(true); const inv = boat.all.matrixWorld.clone().invert(), p = mesh.geometry.attributes.position, v = mesh.position.clone(), out = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv); out.push([v.x, v.y, v.z]); } return out; };
const sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]], dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
function hit(p, q, a, e1, e2) { const d = sub(q, p), h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-9) return false; const s = sub(p, a), u = dot(s, h) / det; if (u < 0 || u > 1) return false; const k = cross(s, e1), v = dot(d, k) / det; if (v < 0 || u + v > 1) return false; const t = dot(e2, k) / det; return t > 0 && t < 1; }
const N = 17, tris = (g) => { const o = []; for (let i = 0; i + N < g.length; i++) if (i % N < N - 1) for (const [x, y, z] of [[i, i + 1, i + N], [i + 1, i + N + 1, i + N]]) o.push([g[x], sub(g[y], g[x]), sub(g[z], g[x])]); return o; };
const edges = (g) => { const o = []; for (let i = 0; i < g.length; i++) { if (i % N < N - 1) o.push([g[i], g[i + 1]]); if (i + N < g.length) o.push([g[i], g[i + N]]); } return o; };
/** How many times two surfaces cross, and at which heights. */
export function crossings(a, c) { const ys = []; for (const [e, t] of [[edges(a), tris(c)], [edges(c), tris(a)]]) for (const [p, q] of e) for (const [o, e1, e2] of t) if (hit(p, q, o, e1, e2)) ys.push(p[1]); return ys; }
const pose = (sail, psi, wind, secs = 40) => { let s = create({ wind, gusty: 0 }); const l = -Math.sign(psi); s.psi = psi / D; s.course = psi; s.fore = s.want = sail; s.front.lead = s.front.pole = l; for (let i = 0; i < secs * 60; i++) s = step(s, {}); boat.reset(); boat.pose(s, s.t, 1 / 60); return s; };
const wires = (s) => { const q = Math.sign(-s.main.angle) || 1; return [[[q * 1.38, 1.2, -0.75], [q * 0.92, 5.66, -0.8]], [[q * 0.92, 5.66, -0.8], [q * 0.92, 9.66, -0.8]], [[q * 0.92, 9.66, -0.8], [0, 13.3, -1.1]], [[0, 5.6, -1.1], [q * 0.92, 5.66, -0.8]], [[0, 9.6, -1.1], [q * 0.92, 9.66, -0.8]]]; };
const CASES = { jib: [42, 60, 90, 120], code0: [55, 60, 70, 80, 90, 100, 115, 130], asym: [90, 100, 115, 130, 150], sym: [110, 130, 150, 175] };
for (const [sail, angles] of Object.entries(CASES)) test(`${sail}: clear of the mainsail and of the rigging`, () => {
  const bad = []; for (const side of [1, -1]) for (const wind of [6, 12]) for (const a of angles) { const s = pose(sail, a * side, wind), m = grid(boat.main), f = grid(boat.front(sail)), c = crossings(m, f), t = tris(f), w = [[[0, 1.4, -1.1], [0, 14.2, -1.1]], ...wires(s)].filter(([p, q]) => t.some(([o, e1, e2]) => hit(p, q, o, e1, e2))).length, boom = boat.boom().map((p) => p), hb = t.some(([o, e1, e2]) => hit(boom[0], boom[1], o, e1, e2));
    if (c.length || w || hb) bad.push(`${a * side}°/${wind}kn main ${c.length}${c.length ? ` y ${Math.min(...c).toFixed(1)}-${Math.max(...c).toFixed(1)}` : ''} mast and wires ${w} boom ${hb} (main ${(s.main.angle * D).toFixed(0)} sail ${(s.front.angle * D).toFixed(0)})`); }
  assert.deepEqual(bad, []);
});
// The staysail hangs between the front sail and the mast: it must stay out of both, and out of the mainsail.
const PAIRS = { jib: [42, 50, 70, 100], code0: [55, 75, 100, 125], asym: [90, 115, 140], sym: [115, 150, 172] };
for (const [sail, angles] of Object.entries(PAIRS)) test(`staysail inside ${sail}: touches nothing`, () => {
  const bad = []; for (const side of [1, -1]) for (const wind of [7, 14]) for (const a of angles) { let s = create({ wind, gusty: 0 }); s.psi = a * side / D; s.course = a * side; s.fore = s.want = sail; s.front.lead = s.front.pole = -side; s.inner.want = true; for (let i = 0; i < 1800; i++) s = step(s, {}); boat.reset(); boat.pose(s, s.t, 1 / 60);
    const g = grid(boat.front('stay')), t = tris(g), w = [[[0, 1.4, -1.1], [0, 14.2, -1.1]], ...wires(s), boat.boom()].filter(([p, q]) => t.some(([o, e1, e2]) => hit(p, q, o, e1, e2))).length, n = [crossings(g, grid(boat.front(sail))).length, crossings(g, grid(boat.main)).length, w]; if (n.some(Boolean) || !boat.front('stay').visible) bad.push(`${a * side}° ${wind} kn: front ${n[0]} main ${n[1]} lines ${n[2]}`); }
  assert.deepEqual(bad, []);
});
// Free choice of sails (owner, 2027-01-01): the jib stays up inside a big sail, alone or with the staysail.
const settled = (sail, psi, wind, change = {}) => { let s = create({ wind, gusty: 0 }); const q = -Math.sign(psi); s.psi = psi / D; s.course = psi; s.fore = s.want = sail; s.front.lead = s.front.pole = s.mid.lead = s.inner.lead = q; change.set?.(s); for (let i = 0; i < 1800; i++) { s = step(s, change.input ?? {}); change.each?.(s); } boat.reset(); boat.pose(s, s.t, 1 / 60); return s; };
const lines = (s) => [[[0, 1.4, -1.1], [0, 14.2, -1.1]], ...wires(s), boat.boom()], through = (g, s) => { const t = tris(g); return lines(s).filter(([p, q]) => t.some(([o, e1, e2]) => hit(p, q, o, e1, e2))).length; };
const WITH = { code0: [60, 75, 95, 115], asym: [95, 115, 140] };
for (const [sail, angles] of Object.entries(WITH)) for (const all of [false, true]) test(`jib${all ? ' and staysail' : ''} inside ${sail}: nothing touches`, () => {
  const bad = []; for (const side of [1, -1]) for (const wind of [7, 13]) for (const a of angles) { const s = settled(sail, a * side, wind, { set: (s) => { s.mid.want = true; s.inner.want = all; } }), main = grid(boat.main), big = grid(boat.front(sail)), jib = grid(boat.front('jib')), stay = all && grid(boat.front('stay'));
    const n = [crossings(jib, big).length, crossings(jib, main).length, through(jib, s), crossings(big, main).length, ...(all ? [crossings(stay, jib).length, crossings(stay, main).length, through(stay, s)] : [])]; if (n.some(Boolean) || !boat.front('jib').visible) bad.push(`${a * side}° ${wind} kn: jib/big ${n[0]} jib/main ${n[1]} jib/lines ${n[2]} big/main ${n[3]} stay ${n.slice(4)}`); }
  assert.deepEqual(bad, []);
});
test('without the vang, and with the pole at any height, nothing touches either', () => {
  const bad = []; for (const side of [1, -1]) { for (const [sail, a] of [['asym', 105], ['asym', 130], ['sym', 150]]) { const s = settled(sail, a * side, 14, { each: (s) => { s.main.tight = false; s.main.calm = 0; } }); const n = crossings(grid(boat.main), grid(boat.front(sail))).length; if (n || s.main.vang > 0.1) bad.push(`vang ${sail} ${a * side}: ${n}`); }
    for (const high of [0, 1]) for (const a of [130, 165]) { const s = settled('sym', a * side, 10, { input: { front: 'me', line: 'guy' }, each: (s) => { s.front.high = high; } }), g = grid(boat.front('sym')), n = [crossings(g, grid(boat.main)).length, through(g, s)]; if (n.some(Boolean)) bad.push(`pole ${high} ${a * side}: ${n}`); } }
  assert.deepEqual(bad, []);
});
test('the corners of the kite are level when the pole is at the right height, and not when it is not', () => { const low = (high) => { settled('sym', 155, 10, { input: { front: 'me', line: 'guy' }, each: (s) => { if (high !== undefined) s.front.high = high; else s.front.high = highFor(Math.abs(s.aw.angle) * D, s.aw.speed); } }); const g = grid(boat.front('sym')), row = g.slice(-N); return row[N - 1][1] - row[0][1]; }; assert.ok(Math.abs(low()) < 0.08, `${low()}`); assert.ok(low(0) > 0.3 && low(1) < -0.15, `${low(0)} ${low(1)}`); });
test('a kite sheeted far too hard lies against the mainsail, it does not go through it', () => {
  const bad = []; for (const [sail, angles] of [['asym', [110, 125, 140]], ['sym', [140, 165]]]) for (const a of angles) for (const line of [0, 0.25]) for (const side of [1, -1]) { const s = settled(sail, a * side, 9, { input: { front: 'me' }, each: (s) => { s.front.line = line; } }), n = crossings(grid(boat.front(sail)), grid(boat.main)).length; if (n) bad.push(`${sail} ${a * side} line ${line}: ${n}`); }
  assert.deepEqual(bad, []);
});
