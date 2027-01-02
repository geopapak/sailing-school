// The keelboat, its sails, ropes and crew, drawn by code. three: x starboard, y up, z aft. About 10 metres.
import * as THREE from 'three';
import { V, mat, between, sheetOf, weld } from './bay.js';
import { kite } from './sim.js';
import { PAINT, rope, sailPlan } from './sails.js';

const { clamp, lerp, damp } = THREE.MathUtils, PI = Math.PI;
const MZ = -1.1, BOOM = 2.55, E = 4.25, P = 11.9;
const SPRIT = V(0, 1.42, -6.05), STEM = V(0, 1.45, -4.8), MASTHEAD = V(0, 14.35, MZ), HOUNDS = V(0, 13.3, MZ), POLE = 3.9, STAY = V(0, 1.36, -3.2), HIGH = V(0, 9.1, MZ); // the inner stay, set up only for the staysail
export function person(shirt, hat) { // everyone wears a lifejacket; the origin is at the hips, looking forward
  const all = new THREE.Group(), skin = mat('#d99a6c', 0.8), suit = mat('#1d3f5a', 0.8), vest = mat('#ff6a1a', 0.8), cloth = mat(shirt, 0.8); // one surface, so that weld() joins them
  const torso = new THREE.Group(); all.add(torso);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.32, 4, 10), vest); chest.position.y = 0.32; chest.scale.x = 1.15;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), skin); head.position.y = 0.79; const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 7, 0, 6.2832, 0, 1.5), mat(hat, 0.8)); cap.position.y = 0.805; const peak = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.015, 0.14), cap.material); peak.position.set(0, 0.82, -0.15);
  torso.add(chest, head, cap, peak);
  const arms = [-1, 1].map((q) => { const a = new THREE.Group(); a.position.set(q * 0.22, 0.52, 0); a.add(between(V(0, 0, 0), V(q * 0.03, -0.28, -0.06), 0.05, cloth), between(V(q * 0.03, -0.28, -0.06), V(0, -0.38, -0.3), 0.042, skin)); torso.add(a); return a; });
  const legs = [-1, 1].map((q) => { const l = new THREE.Group(), low = new THREE.Group(); l.position.set(q * 0.1, 0.04, 0); low.position.y = -0.42; l.add(between(V(0, 0, 0), V(0, -0.42, 0), 0.075, suit), low); low.add(between(V(0, 0, 0), V(0, -0.42, 0), 0.06, suit)); all.add(l); return { l, low }; });
  return { all, /** sit 0..1, lean forward in radians, arms up in radians */ pose(sit, lean, arm, swing = 0) { torso.rotation.x = -lean; for (const { l, low } of legs) { l.rotation.x = sit * 1.45; low.rotation.x = -sit * 1.4; } arms[0].rotation.x = arm + swing; arms[1].rotation.x = arm - swing; } };
}

export function yacht() {
  const all = new THREE.Group(), two = { side: THREE.DoubleSide }, white = mat('#f8f6ef', 0.28, two), deckM = mat('#e6e1d3', 0.75, two), blue = mat('#0e4a68', 0.4, two), teak = mat('#b98b5a', 0.8, two);
  const metal = mat('#cdd5da', 0.3, { metalness: 0.6 }), dark = mat('#222c33', 0.5), glass = mat('#16303e', 0.15, { metalness: 0.3 }), drumM = mat('#8f9ba3', 0.25, { metalness: 0.8 });
  const add = (...m) => all.add(...m), box = (w, h, d, m, x, y, z) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(x, y, z); add(k); return k; };
  // hull
  const st = (t) => ({ b: t < 0.64 ? 0.03 + 1.64 * Math.sin(PI / 2 * (t / 0.64)) ** 0.86 : 1.67 - 0.27 * ((t - 0.64) / 0.36) ** 1.7, h: 1.06 + 0.32 * (1 - t) ** 2, d: 0.46 * Math.sin(PI * clamp(0.1 + t * 0.93, 0, 1)) ** 0.8, z: -5.05 + t * 10.1 });
  const N = 30, hull = [], band = [], boot = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, { b, h, d, z } = st(t), rake = (1 - Math.min(1, t * 7)) * 0.16 - Math.max(0, t - 0.9) * 2.6, row = [];
    for (let j = -10; j <= 10; j++) { const a = Math.abs(j) / 10; row.push([Math.sign(j) * b * Math.sin(a * PI / 2) ** 0.66, -d + (h + d) * a ** 2.3, z + rake * (1 - a)]); }
    hull.push(row); band.push([[-b * 1.003, h - 0.16, z], [-b * 1.006, h - 0.06, z]]); const y0 = 0.02, a = ((y0 + d) / (h + d)) ** (1 / 2.3), y1 = 0.13, a1 = ((y1 + d) / (h + d)) ** (1 / 2.3); boot.push([[-b * Math.sin(a * PI / 2) ** 0.66 * 1.006, y0, z + rake * (1 - a)], [-b * Math.sin(a1 * PI / 2) ** 0.66 * 1.006, y1, z + rake * (1 - a1)]]);
  }
  const mirror = (r) => r.map((q) => q.map(([x, y, z]) => [-x, y, z]));
  add(sheetOf(hull, white)); for (const r of [band, boot]) add(sheetOf(r, blue), sheetOf(mirror(r), blue));
  const end = st(1), tr = hull[N]; add(sheetOf([tr, tr.map(([x]) => [x, end.h, end.z])], white));
  // deck with a cockpit, side decks and a cabin
  const FLOOR = 0.62, deck = [], row = (t, open) => { const { b, h, z } = st(t), c = Math.min(open ? 0.98 : 0.3, b * 0.68), top = h + 0.07; deck.push(open ? [[-b, h, z], [-c - 0.16, top, z], [-c - 0.1, top + 0.2, z], [-c, top + 0.2, z], [-c, 0.98, z], [-0.5, 0.96, z], [-0.47, FLOOR, z], [0.47, FLOOR, z], [0.5, 0.96, z], [c, 0.98, z], [c, top + 0.2, z], [c + 0.1, top + 0.2, z], [c + 0.16, top, z], [b, h, z]] : [-1, -0.72, -0.6, -0.5, -0.4, -0.3, -0.1, 0.1, 0.3, 0.4, 0.5, 0.6, 0.72, 1].map((k) => [b * k, h + 0.07 * (1 - k * k), z])); };
  for (let i = 0; i <= 16; i++) row(i / 16 * 0.635, false); for (let i = 0; i <= 9; i++) row(0.636 + i / 9 * 0.3, true); row(0.937, false); row(1, false);
  const top = sheetOf(deck, deckM); add(top);
  for (const q of [-1, 1]) { box(0.44, 0.03, 2.9, teak, q * 0.74, 0.99, 2.9); } box(0.86, 0.02, 2.9, teak, 0, FLOOR + 0.02, 2.9);
  const cab = [], cs = (z, w, h) => cab.push([[-w, 1.1, z], [-w * 0.93, 1.1 + h * 0.8, z], [-w * 0.78, 1.1 + h, z], [0, 1.1 + h * 1.12, z], [w * 0.78, 1.1 + h, z], [w * 0.93, 1.1 + h * 0.8, z], [w, 1.1, z]]);
  cs(-2.9, 0.42, 0.06); cs(-2.3, 0.72, 0.28); cs(-1.2, 0.98, 0.44); cs(0.2, 1.06, 0.52); cs(1.34, 1.04, 0.54); cs(1.36, 1.03, 0); add(sheetOf(cab, white));
  for (const q of [-1, 1]) for (const [z, l, x] of [[-1.1, 0.8, 0.985], [0.1, 1.0, 1.035]]) { const w = box(0.03, 0.16, l, glass, q * x, 1.34, z); w.rotation.z = q * 0.12; w.rotation.y = q * 0.05 * (z < -1 ? 2 : 0.6); }
  box(0.62, 0.05, 0.9, glass, 0, 1.69, 0.85); box(0.56, 0.62, 0.04, dark, 0, 1.2, 1.375); box(0.5, 0.05, 0.5, glass, 0, 1.33, -3.1);
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.5, 1.5), blue); keel.position.set(0, -1.1, 0.1); const bulb = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.6, 4, 10).rotateX(PI / 2), blue); bulb.position.set(0, -1.85, 0.2); add(keel, bulb);
  const rud = new THREE.Group(); rud.position.set(0, -0.1, 4.1); const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 0.55), blue); blade.position.set(0, -0.8, 0.1); rud.add(blade); add(rud);
  // rails
  for (const q of [-1, 1]) { let prev = null; for (const t of [0.07, 0.2, 0.34, 0.48, 0.62, 0.76, 0.9, 0.985]) { const { b, h, z } = st(t), a = V(q * (b - 0.06), h, z), c = V(q * (b - 0.06), h + 0.62, z); add(between(a, c, 0.014, metal)); if (prev) { add(between(prev, c, 0.008, metal)); const half = V(0, -0.3, 0); add(between(prev.clone().add(half), c.clone().add(half), 0.006, metal)); } prev = c; } }
  add(between(V(-0.5, 1.95, -4.35), V(0, 2.02, -5.1), 0.016, metal), between(V(0.5, 1.95, -4.35), V(0, 2.02, -5.1), 0.016, metal), between(V(0, 1.35, -5), V(0, 2.02, -5.1), 0.016, metal), between(V(0, 1.36, -4.6), SPRIT, 0.05, dark));
  // mast, boom, wires
  const mast = between(V(0, 1.3, MZ), V(0, 14.6, MZ), 0.075, metal); mast.scale.z = 1.4; add(mast);
  for (const y of [5.6, 9.6]) { add(between(V(0, y, MZ), V(-0.92, y + 0.06, MZ + 0.3), 0.025, metal), between(V(0, y, MZ), V(0.92, y + 0.06, MZ + 0.3), 0.025, metal)); }
  for (const q of [-1, 1]) add(between(V(q * 1.38, 1.2, MZ + 0.35), V(q * 0.92, 5.66, MZ + 0.3), 0.011, metal), between(V(q * 0.92, 5.66, MZ + 0.3), V(q * 0.92, 9.66, MZ + 0.3), 0.011, metal), between(V(q * 0.92, 9.66, MZ + 0.3), V(0, 13.3, MZ), 0.011, metal), between(V(q * 1.36, 1.2, MZ + 0.3), V(0, 5.5, MZ), 0.01, metal));
  add(between(STEM.clone().add(V(0, -0.1, 0)), HOUNDS, 0.014, metal), between(V(0, 1.1, 4.95), V(0, 14.5, MZ), 0.01, metal));
  const roll = between(STEM.clone().add(V(0, 0.15, 0.04)), HOUNDS.clone().add(V(0, -0.5, 0)), 0.075, mat('#0b5672', 0.8)); add(roll);
  const rig = new THREE.Group(); rig.position.set(0, 0, MZ); add(rig); rig.add(between(V(0, BOOM, 0.05), V(0, BOOM - 0.02, E + 0.2), 0.07, metal), between(V(0, 1.75, 0.08), V(0, BOOM - 0.05, 1.3), 0.025, dark));
  const pole = between(V(0, 0, 0), V(0, 0, -POLE), 0.05, metal), poleG = new THREE.Group(); poleG.position.set(0, 2.5, MZ - 0.1); poleG.rotation.order = 'YXZ'; poleG.add(pole); add(poleG);
  // wheel and winches: two for the jib, two for the big sails
  const wheel = new THREE.Group(); wheel.position.set(0, 1.5, 3.55); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.022, 8, 36), dark); wheel.add(rim); for (let i = 0; i < 5; i++) { const a = i * PI * 0.4; wheel.add(between(V(0, 0, 0), V(Math.sin(a) * 0.52, Math.cos(a) * 0.52, 0), 0.012, metal)); } add(wheel, box(0.2, 0.9, 0.2, white, 0, 1.06, 3.4));
  const winch = (x, z, k) => { const g = new THREE.Group(); g.position.set(x, 1.36, z); const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * k, 0.14 * k, 0.06, 18), dark), drum = new THREE.Mesh(new THREE.CylinderGeometry(0.085 * k, 0.105 * k, 0.16, 18), drumM), cap = new THREE.Mesh(new THREE.CylinderGeometry(0.115 * k, 0.1 * k, 0.05, 18), drumM); base.position.y = 0.03; drum.position.y = 0.14; cap.position.y = 0.24; g.add(base, drum, cap);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.108 * k, 0.112 * k, 0.03, 18), mat('#e7b325', 0.8)); line.position.y = 0.1; g.add(line); add(g); return { g, line, at: V(x, 1.48, z) }; };
  const W = { jib: { '-1': winch(-1.13, 2.3, 1.15), 1: winch(1.13, 2.3, 1.15) }, big: { '-1': winch(-1.13, 1.62, 1), 1: winch(1.13, 1.62, 1) } };
  const handle = new THREE.Group(); handle.add(between(V(0, 0, 0), V(0, 0, 0.27), 0.018, dark), between(V(0, 0, 0.27), V(0, 0.15, 0.27), 0.022, mat('#e2502b', 0.6))); add(handle);

  const plan = sailPlan({ all, rig, poleG, paint: PAINT, inner: { name: 'stay', T: STAY, H: HIGH, foot: 2.2, hollow: 0.24 }, mid: { name: 'jib', T: STEM, H: HOUNDS, foot: 3.75, hollow: 0.2 }, dims: { MZ, BOOM, E, P, roach: 0.75, head: 0.14, JIB: 3.75, ASYM: 6.5, k0: 1, SPRIT, STEM, MASTHEAD, HOUNDS, POLE, shroud: (y) => y < 5.66 ? lerp(1.38, 0.92, (y - 1.2) / 4.46) : y < 9.66 ? 0.92 : 0.92 * (13.3 - y) / 3.64 } }), { clew, clew2, clew3 } = plan;
  const tail = rope(all, 4, '#e7b325'), lazy = rope(all, 3, '#9a7a24'), guy = rope(all, 4, '#c2331e'), mainR = rope(all, 3, '#1b2a33'), lift = rope(all, 2, '#1b2a33'), sheet2 = rope(all, 4, '#d9dfe2'), sheet3 = rope(all, 4, '#9a7a24'), stop = rope(all, 3, '#e2502b'), wire2 = between(STAY, HIGH, 0.011, metal); add(wire2);
  const vane = new THREE.Group(); vane.position.set(0, 14.75, MZ); vane.add(new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.7, 6).rotateX(-PI / 2), mat('#ffcf33', 0.6, { emissive: '#7a5a00' }))); add(vane);
  const crew = [person('#f4f7f8', '#f4f7f8'), person('#3c9a8f', '#e2502b'), person('#f2b632', '#17324a'), person('#7c93a3', '#f2b632')]; for (const c of crew) add(c.all);
  all.rotation.order = 'YXZ'; all.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); top.castShadow = false; for (const c of [plan.main, ...Object.values(plan.cloths)]) c.mesh.receiveShadow = false;
  weld(all, [roll, wire2, ...[W.jib, W.big].flatMap((g) => [g[-1].line, g[1].line])]);

  // smoothed values, only for the picture
  const S = { spin: 0, line: 0, side: 0 }, a = V(0, 0, 0), yAxis = V(0, 1, 0);
  let first = true;
  return {
    all, reset() { first = true; },
    // for sails.check.mjs: the drawn surfaces
    main: plan.main.mesh, front: (n) => plan.cloths[n].mesh, boom: plan.boom,
    glow: (eye) => plan.glow(eye),
    pose(s, time, dt, aboard) {
      const F = s.front, k = first ? 1e3 : dt, ease = (key, to, speed) => { S[key] = damp(S[key], to, speed, k); return S[key]; }, va = s.aw.speed, side = Math.sign(s.aw.angle) || 1, off = Math.abs(s.aw.angle) * 180 / PI;
      ease('side', side, 2.5);
      wheel.rotation.z = -s.rudder * 2.4; rud.rotation.y = s.rudder * 0.5; vane.rotation.y = -s.aw.angle; rig.rotation.y = -s.main.angle; roll.visible = s.fore !== 'jib' && s.mid.set < 0.02; roll.scale.x = roll.scale.z = 1;
      const tip = plan.pose(s, time, k), big = kite(s.fore), lead = F.lead, set = s.set;
      // ropes: sail, block, winch
      const N = s.inner, q2 = -N.lead, free = (big || s.fore === 'code0' ? W.jib : W.big)[q2]; wire2.visible = N.want || N.set > 0; sheet2(N.set > 0.5 ? [clew2, V(q2 * 0.86, 1.5, -0.55), V(q2 * 1.06, 1.36, 0.9), s.mid.set > 0.5 ? V(q2 * 1.06, 1.36, 0.9) : free.at] : null); // the staysail goes to the winch that is not in use, unless the jib needs it
      const q3 = -s.mid.lead; sheet3(s.mid.set > 0.5 ? [clew3, V(q3 * 1.02, 1.22, 0.2), W.jib[q3].at, V(q3 * 0.75, 1.02, 2.8)] : null);
      const sheetSide = -lead, wk = big || s.fore === 'code0' ? W.big : W.jib, mine = wk[sheetSide], other = wk[-sheetSide], block = V(sheetSide * (big ? 1.36 : 1.02), 1.22, big || s.fore === 'code0' ? 4.2 : 0.2);
      if (set > 0.5) { tail([clew, block, mine.at, V(sheetSide * 0.75, 1.02, mine.at.z + 0.5)]); if (big) lazy(null); else lazy([clew, V(-sheetSide * 0.9, 1.3, MZ - 0.5), other.at]); } else { tail(null); lazy(null); }
      guy(poleG.visible && set > 0.5 ? [tip, V(F.pole * 1.6, 1.2, 1.2), V(F.pole * 1.4, 1.22, 4.1), W.jib[F.pole].at] : null); lift(poleG.visible ? [V(0, 8.6, MZ), tip.clone().lerp(V(0, 2.5, MZ), 0.35)] : null);
      a.set(0, BOOM - 0.05, E * 0.8).applyAxisAngle(yAxis, -s.main.angle); mainR([V(a.x, a.y, a.z + MZ), V(0, 1.72, 1.15), V(0.5, 1.68, 1.25)]);
      a.set(0, BOOM - 0.06, E * 0.98).applyAxisAngle(yAxis, -s.main.angle); const q4 = Math.sign(a.x) || 1; stop(s.main.rope > 0.35 ? [V(a.x, a.y, a.z + MZ), V(q4 * 0.62, 1.34, -3.7), V(q4 * 1.5, 1.3, 2.4)] : null); // the preventer: from the end of the boom to the bow, outside everything, and back to the cockpit
      // handle: turns as the line comes in
      const now = s.hand ?? F.line, came = S.line - now; if (Math.abs(came) < 0.2 && came > 0) S.spin += came * 180; S.line = now; const at = s.onGuy ? W.jib[F.pole] : mine; handle.visible = F.turns > 2; handle.position.set(at.at.x, at.at.y + 0.14, at.at.z); handle.rotation.y = S.spin;
      for (const g of [W.jib, W.big]) for (const q of [-1, 1]) g[q].line.visible = false; mine.line.visible = F.turns > 0; mine.line.scale.y = F.turns; mine.line.position.y = 0.07 + F.turns * 0.015; if (poleG.visible) W.jib[F.pole].line.visible = true;
      // crew: wheel, winch, mainsheet, rail. They sit to windward when she heels.
      const w = S.side, heel = Math.abs(s.heel), grind = came > 1e-5 && F.turns > 2, [helm, trim, mst, bow] = crew;
      helm.all.visible = !aboard; helm.all.position.set(w * 0.34, 1.56, 4.18); helm.all.rotation.y = -w * 0.12; helm.pose(0, 0.16, 0.75, s.rudder * 0.3);
      trim.all.position.set(sheetSide * 0.68, 1.5, Math.max(1.66, mine.at.z - 0.42)); trim.all.rotation.y = -sheetSide * 2.1; // forward of the winch, so it stays in sight from the wheel
      trim.pose(0.12, 0.62, 0.45, grind ? Math.sin(S.spin) * 0.35 : 0);
      mst.all.position.set(w * 0.86, 1.1, 1.75 + 0.1); mst.all.rotation.y = w * 1.2; mst.pose(1, 0.05, 0.7);
      const busy = s.fore === 'sym' && F.poleT || (s.set < 1 && s.set > 0.02); if (busy) { bow.all.position.set(0.3 * w, 2.1, MZ - 1.0); bow.all.rotation.y = 0; bow.pose(0, 0.1, 2.5, Math.sin(time * 5) * 0.4); } else { bow.all.position.set(w * lerp(1.0, 1.5, clamp(heel * 4, 0, 1)), 1.28, 0.1); bow.all.rotation.y = -w * 1.35; bow.pose(1, 0.1, 0.5); }
      first = false;
    },
  };
}
