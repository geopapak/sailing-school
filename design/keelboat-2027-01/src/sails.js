// Sails as cloth, for any boat of this family: the shapes come from the sizes that each boat gives. three: x starboard, y up, z aft.
import * as THREE from 'three';
import { SUN, V } from './bay.js';
import { kite, highFor } from './sim.js';
const { clamp, lerp, damp } = THREE.MathUtils, PI = Math.PI, NU = 16, NV = 22;
export const canvas = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
export const seams = (x, w, h, n, tilt) => { x.strokeStyle = 'rgba(40,60,80,.17)'; x.lineWidth = 2; for (let i = 1; i < n; i++) { x.beginPath(); x.moveTo(0, i * h / n); x.lineTo(w, i * h / n - tilt); x.stroke(); } };
export const PAINT = {
  main: (x, w, h) => { x.fillStyle = '#fbfaf5'; x.fillRect(0, 0, w, h); seams(x, w, h, 11, 16); x.fillStyle = 'rgba(40,60,80,.25)'; for (const y of [0.2, 0.4, 0.6, 0.8]) x.fillRect(w * 0.3, h * y, w * 0.7, 5); // battens
    x.fillStyle = '#0b5672'; for (const y of [0.86, 0.73]) for (let i = 0; i < 9; i++) x.fillRect(w * (0.04 + i * 0.115), h * y, 9, 5); // reef points
    x.fillStyle = '#17324a'; x.font = 'bold 54px system-ui,sans-serif'; x.textAlign = 'center'; x.fillText('34', w * 0.42, h * 0.34); },
  jib: (x, w, h) => { x.fillStyle = '#f6f5ee'; x.fillRect(0, 0, w, h); seams(x, w, h, 10, 20); x.fillStyle = '#0b5672'; x.fillRect(w - 12, 0, 12, h); x.fillRect(0, h - 16, w, 16); },
  code0: (x, w, h) => { x.fillStyle = '#e4e9ea'; x.fillRect(0, 0, w, h); seams(x, w, h, 14, 40); x.fillStyle = '#3c9a8f'; x.fillRect(0, h * 0.44, w, h * 0.07); x.fillRect(w - 14, 0, 14, h); },
  asym: (x, w, h) => { const c = ['#e2502b', '#f6f1e4', '#e2502b', '#f2b632', '#e2502b', '#f6f1e4', '#e2502b']; fan(x, w, h, c, 0.5); },
  stay: (x, w, h) => { x.fillStyle = '#f6f5ee'; x.fillRect(0, 0, w, h); seams(x, w, h, 7, 24); x.fillStyle = '#e2502b'; x.fillRect(w - 16, 0, 16, h); x.fillRect(0, h - 24, w, 24); },
  sym: (x, w, h) => { const c = ['#1d5fa8', '#ffffff', '#1d5fa8', '#ffffff', '#1d5fa8', '#ffffff', '#1d5fa8']; fan(x, w, h, c, 0.5); x.fillStyle = '#f2b632'; x.fillRect(0, h * 0.56, w, h * 0.07); },
};
export function fan(x, w, h, colors, mid) { // rays from the head, level panels below
  const n = colors.length; x.fillStyle = colors[0]; x.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { x.fillStyle = colors[i]; x.fillRect(w * i / n, 0, w / n + 1, h * mid); }
  for (let i = 0; i < 5; i++) { x.fillStyle = colors[(i + 1) % n]; x.fillRect(0, h * (mid + i * (1 - mid) / 5), w, h * (1 - mid) / 5 + 1); }
  seams(x, w, h, 12, 0);
}
function cloth(paint, group) {
  const map = canvas(256, 512, paint), g = new THREE.PlaneGeometry(1, 1, NU, NV);
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.2 });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.castShadow = true; group.add(mesh); const p = g.attributes.position;
  return { mesh, m, /** at(u, v, out): u from the luff, v up */ shape(at) { const o = V(0, 0, 0); for (let j = 0, i = 0; j <= NV; j++) for (let k = 0; k <= NU; k++, i++) { at(k / NU, 1 - j / NV, o); p.setXYZ(i, o.x, o.y, o.z); } p.needsUpdate = true; g.computeVertexNormals(); } };
}
export function rope(group, n, color) {
  const pts = Array.from({ length: n }, () => V(0, 0, 0)), l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color })); l.frustumCulled = false; group.add(l);
  return (list) => { l.visible = !!list; if (!list) return; const p = l.geometry.attributes.position; list.forEach((q, i) => p.setXYZ(i, q.x, q.y, q.z)); p.needsUpdate = true; };
}


/**
 * all: the boat; rig: turns with the boom; poleG: the spinnaker pole or nothing; paint: a picture for 'main' and for each front sail.
 * inner: how the second sail at the bow hangs { name of its cloth, T tack, H head, foot, hollow }.
 * mid: the same for the jib, on a boat where it can stay up together with another inner sail, or nothing.
 * dims: MZ mast, BOOM height, E foot of the mainsail, P its luff, roach, head, JIB foot, ASYM width, k0 size against the 10 m boat, the corners SPRIT, STEM, MASTHEAD, HOUNDS, and shroud(y), half the width of the rigging.
 */
export function sailPlan({ all, rig, poleG, paint, inner, mid, dims }) {
  const { MZ, BOOM, E, P, roach, head, JIB, ASYM, k0, SPRIT, STEM, MASTHEAD, HOUNDS, POLE, shroud } = dims;
  const cloths = {}; for (const n of Object.keys(paint)) if (n !== 'main') cloths[n] = cloth(paint[n], all); const main = cloth(paint.main, rig);
  for (const c of [main, ...Object.values(cloths)]) c.mesh.receiveShadow = false;
  const S = { reef: 0, fore: 0, pole: 0, high: 0.5, free: 0.5, open: 0, full: 1, inner: null, mid: null }, clew = V(0, 0, 0), clew2 = V(0, 0, 0), clew3 = V(0, 0, 0), q1 = new THREE.Quaternion(), face = V(0, 0, 0), yAxis = V(0, 1, 0), a = V(0, 0, 0);
  return {
    main, cloths, clew, clew2, clew3,
    /** For sails.check.mjs: both ends of the boom. */
    boom: () => [0.3, E + 0.2].map((z) => { a.set(0, BOOM, z).applyAxisAngle(yAxis, rig.rotation.y); return [a.x, a.y, a.z + MZ]; }),
    /** Light through a sail when the sun is behind it. */
    glow(eye) { all.getWorldQuaternion(q1); for (const [c, ang] of [[main, S.mainA], ...Object.entries(cloths).filter(([, c]) => c.mesh.visible).map(([n, c]) => [c, n === inner.name && S.inner !== null ? S.inner : n === mid?.name && S.mid !== null ? S.mid : S.foreA])]) { face.set(1, 0, 0).applyAxisAngle(yAxis, -ang).applyQuaternion(q1); const sun = face.dot(SUN), my = face.dot(eye) / eye.length(); c.m.emissiveIntensity = clamp(0.2 - Math.sign(my) * sun * Math.min(1, Math.abs(my) * 6) * 0.34, 0.08, 0.46); } },
    /** Shapes every sail; gives back the end of the pole. */
    pose(s, time, k) {
      const F = s.front, ease = (key, to, speed) => { S[key] = damp(S[key], to, speed, k); return S[key]; }, va = s.aw.speed, side = Math.sign(s.aw.angle) || 1;
      ease('reef', [0, 0.14, 0.27][s.main.reef] + (s.main.left ? 0.05 : 0), 1.5); S.mainA = s.main.angle; S.foreA = ease('fore', F.angle, 7); ease('full', F.full, 5); ease('open', (1 - s.main.vang) * clamp(s.main.sheet * 3 - 0.6, 0, 1), 4);
      // mainsail
      { const rel = Math.abs(THREE.MathUtils.euclideanModulo(s.aw.angle - s.main.angle + PI, 2 * PI) - PI), pw = clamp(rel / 0.2, 0, 1), lee = -Math.sign(s.main.angle || side), v0 = S.reef, flap = (1 - pw) * 0.42 + (s.main.left ? 0.3 : 0);
        main.shape((u, v, o) => { const w = v0 + (1 - v0) * v, chord = E * (1 - w) + roach * Math.sin(PI * w ** 0.8) + head * w, tw = lee * pw * (0.02 + (0.22 + 0.3 * S.open) * v), si = Math.sin(tw), co = Math.cos(tw), y = BOOM + 0.1 + (w - v0) * P, along = u * chord;
          const b = lee * pw * chord * (0.085 + 0.05 * Math.sin(PI * Math.min(1, v * 0.9 + 0.1))) * u * (1 - u) ** 1.35 * 4.97 + flap * u * (Math.sin(time * (5 + va * 0.7) - u * 5 + v * 5) + 0.35 * Math.sin(time * (9 + va) - u * 11)) * (0.35 + v);
          o.set(along * si + b * co, y, along * co - b * si + 0.1); }); }
      // A front sail bends around what stands to leeward of the mast: the mast itself, the belly of the mainsail and, outside the shrouds, the rigging.
      const mc = Math.cos(s.main.angle), ms = Math.sin(s.main.angle), step01 = (x, lo, hi) => { const k = clamp((x - lo) / (hi - lo), 0, 1); return k * k * (3 - 2 * k); };
      const clear = (o, q, outside, gap = 0.2) => { // q: +1 or -1, the leeward side; gap: metres of air
        if (outside && o.y < HOUNDS.y + 0.1) { const wire = shroud(o.y), need = (wire + 0.1) * step01(o.z, MZ - 2.6 * k0, MZ + 0.1) * (1 - step01(o.z, MZ + 0.6, MZ + 0.6 + 1.6 * k0)); if (q * o.x < need) o.x = q * need; }
        const z = o.z - MZ, along = z * mc - o.x * ms, over = o.x * mc + z * ms, v = clamp((o.y - BOOM - 0.1) / P, 0, 1), ch = E * (1 - v) + roach * Math.sin(PI * v ** 0.8) + (head > 0.14 ? head * v : 0.14), u = clamp((along - 0.1) / ch, 0, 1); // in the axes of the boom
        const need = (gap + ch * (0.16 * u * (1 - u) ** 1.35 * 4.97 + 0.24 * v * u)) * step01(along, -1.3 * k0, 0) * (1 - step01(along, ch, ch + 0.8 * k0)), push = need - q * over;
        if (push > 0) { o.x += q * push * mc; o.z += q * push * ms; }
      };
      // front sail
      const N = s.inner, J = s.mid, two = N.set > 0.02, jib = !!mid && J.set > 0.02; for (const n in cloths) cloths[n].mesh.visible = n === s.fore && s.set > 0.02 || two && n === inner.name || jib && n === mid.name;
      const big = kite(s.fore), lead = F.lead, A = S.foreA, cx = -Math.sin(A), cz = Math.cos(A), nx = -lead * Math.cos(A), nz = -lead * Math.sin(A), set = s.set, fl = F.luff || F.backed ? 1 : 0; // c: along the foot, n: to leeward
      if (poleG) { const poleA = F.pole * lerp(0.2, 1.42, F.guy) * (F.poleT ? 1 - clamp(F.poleT / 4, 0, 1) : 1); ease('pole', poleA, 4); poleG.visible = s.fore === 'sym' && set > 0.02; poleG.rotation.y = -S.pole; ease('high', F.high, 4); ease('free', highFor(Math.abs(s.aw.angle) * 180 / PI, va), 2); poleG.rotation.x = Math.atan2(lerp(2.25, 3.35, S.high) - poleG.position.y, POLE); }
      const tip = poleG ? V(Math.sin(S.pole) * POLE, lerp(2.25, 3.35, S.high), MZ - 0.1 - Math.cos(S.pole) * POLE) : null;
      /** A sail on a stay from T to H. A: its angle, q: +1 or -1 to leeward, fl: how much it shakes, roll: 0..1 how far it is unrolled, up: 0..1 how far it is hoisted. */
      const hang = (c, T, H, foot, hollow, deep, lift, roll0, up, A, q, fl, stall, outside, free, end, gap) => {
        const cx = -Math.sin(A), cz = Math.cos(A), nx = q * Math.cos(A), nz = q * Math.sin(A);
        const at = (u, v, o) => { const w = 0.03 + 0.95 * v * up, chord = (foot * (1 - w) + 0.06 - hollow * Math.sin(PI * w)) * roll0, tw = -q * 0.24 * w, si = Math.sin(-tw), co = Math.cos(tw), X = cx * co - cz * si, Z = cx * si + cz * co, along = u * chord, calm = 1 - fl;
          const b = (chord * deep * calm * u * (1 - u) ** 1.2 * 4.4) + (fl * 0.34 + stall) * u * (Math.sin(time * (6 + va * 0.7) - u * 5 + v * 6) + 0.4 * Math.sin(time * (11 + va) - u * 12)) * (1 - 0.6 * v) * roll0;
          o.set(lerp(T.x, H.x, w) + X * along + nx * b, lerp(T.y, H.y, w) + 0.1 + lift * u * (1 - w), lerp(T.z, H.z, w) + Z * along + nz * b); if (!free) clear(o, q, outside, gap); };
        c.shape(at); at(1, 0, end);
      };
      if (jib) { const in3 = big || J.wrong || F.backed ? J.angle : J.lead * Math.min(Math.abs(J.angle), Math.max(0.05, Math.abs(F.angle) - 0.05)); S.mid = S.mid === null ? in3 : damp(S.mid, in3, 7, k);
        const wrong = J.wrong > 0; hang(cloths[mid.name], mid.T, mid.H, mid.foot, mid.hollow, 0.1, 0.5, 1, J.set, S.mid, -J.lead, wrong || Math.abs(s.aw.angle) < 0.35 ? 1 : 0, 0, false, wrong, clew3, two ? 0.3 : 0.16); } else S.mid = null;
      const around = jib ? J.angle : F.angle; // the sail right outside the smallest one
      if (two) { const in2 = (big && !jib) || N.wrong || F.backed ? N.angle : N.lead * Math.min(Math.abs(N.angle), Math.max(0.05, Math.abs(around) - 0.05)); S.inner = S.inner === null ? in2 : damp(S.inner, in2, 7, k); // inside the front sail, never across it
        const rel = Math.abs(s.aw.angle) * 180 / PI, wrong = N.wrong > 0; hang(cloths[inner.name], inner.T, inner.H, inner.foot, inner.hollow, 0.115, 0.5, 1, N.set, S.inner, -N.lead, wrong || rel < 20 ? 1 : 0, 0, false, wrong, clew2, 0.13); } else S.inner = null;
      if (!big) {
        const zero = s.fore === 'code0', T = zero ? SPRIT : STEM, H = zero ? MASTHEAD : HOUNDS, foot = zero ? 6.2 : JIB, hollow = zero ? 0.85 : 0.2, deep = zero ? 0.15 : 0.115, roll0 = zero ? set : 1, up = zero ? 1 : set;
        hang(cloths[s.fore], T, H, foot, hollow, deep, zero ? 0.35 : 0.5, roll0, up, A, -lead, fl, F.stall ? 0.03 : 0, zero, F.backed, clew, 0.2 + 0.2 * Math.max(N.set, jib ? J.set * 1.6 : 0));
      } else {
        const sym = s.fore === 'sym', T = sym ? tip : SPRIT, H = MASTHEAD, W0 = sym ? 6.0 : ASYM, full = S.full, loose = 1 - full;
        const at = (u, v, o) => { // the luff curves out; the sock covers the sail from the top down
          const open = v > set ? 0.06 : Math.min(1, (set - v) * 6 + 0.06), prof = sym ? (0.94 + 0.34 * v - 0.2 * v * v) * (1 - v ** 3.2) ** 0.62 + 0.03 : (1 + 0.12 * v - 0.35 * v * v) * (1 - v ** 2.4) ** 0.8 + 0.03, w = W0 * prof * open * (1 - loose * 0.35), m = Math.sin(PI * v ** 0.85), c = sym ? (u - 0.5) * w + (1 - v) * W0 * 0.5 : u * w - m * 0.9 * k0 * open;
          const arc = 1 - (2 * u - 1) ** 2, b = (arc * w * 0.27 * (0.55 + 0.45 * m) + m * (sym ? 1.9 : 1.5) * k0) * (1 - loose * 0.8) * open + (loose * 0.6 + fl * 0.3) * u * Math.sin(time * (4 + va * 0.6) - u * 6 + v * 7) * open;
          o.set(lerp(T.x, H.x, v) + cx * c + nx * b, lerp(T.y, H.y, v) + (sym ? 0.1 + u * (lerp(2.25, 3.35, S.free) - T.y) : 0.75 * k0 * u) * (1 - v) + arc * (1 - v) * 0.4, lerp(T.z, H.z, v) + cz * c + nz * b - 0.12 * v); clear(o, -lead, false, 0.12); }; // sheeted too hard, a kite lies against the mainsail
        cloths[s.fore].shape(at); at(1, 0, clew);
      }
      return tip;
    },
  };
}
