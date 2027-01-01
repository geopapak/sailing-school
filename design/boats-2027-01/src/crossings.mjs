// Do two sails, as drawn, go through each other? The same geometry as in ../../keelboat-2027-01/src/sails.check.mjs, for any boat.
const sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]], dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
function hit(p, q, a, e1, e2) { const d = sub(q, p), h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-9) return false; const s = sub(p, a), u = dot(s, h) / det; if (u < 0 || u > 1) return false; const k = cross(s, e1), v = dot(d, k) / det; if (v < 0 || u + v > 1) return false; const t = dot(e2, k) / det; return t > 0 && t < 1; }
const N = 17, tris = (g) => { const o = []; for (let i = 0; i + N < g.length; i++) if (i % N < N - 1) for (const [x, y, z] of [[i, i + 1, i + N], [i + 1, i + N + 1, i + N]]) o.push([g[x], sub(g[y], g[x]), sub(g[z], g[x])]); return o; };
const edges = (g) => { const o = []; for (let i = 0; i < g.length; i++) { if (i % N < N - 1) o.push([g[i], g[i + 1]]); if (i + N < g.length) o.push([g[i], g[i + N]]); } return o; };
/** Points of a sail in the boat's own axes. */
export const gridOf = (boat, mesh) => { boat.all.updateMatrixWorld(true); const inv = boat.all.matrixWorld.clone().invert(), p = mesh.geometry.attributes.position, v = mesh.position.clone(), out = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv); out.push([v.x, v.y, v.z]); } return out; };
/** Heights where two sails cross. */
export function crossings(a, c) { const ys = []; for (const [e, t] of [[edges(a), tris(c)], [edges(c), tris(a)]]) for (const [p, q] of e) for (const [o, e1, e2] of t) if (hit(p, q, o, e1, e2)) ys.push(p[1]); return ys; }
/** How many straight lines go through a sail. */
export const throughs = (g, lines) => { const t = tris(g); return lines.filter(([p, q]) => t.some(([o, e1, e2]) => hit(p, q, o, e1, e2))).length; };
