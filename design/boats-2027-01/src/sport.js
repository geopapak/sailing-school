// The fast boat, its sails and its four people, drawn by code. three: x starboard, y up, z aft. 6.4 metres, open transom, tiller, no winches.
import * as THREE from 'three';
import { V, mat, between, sheetOf, weld } from '../../keelboat-2027-01/src/bay.js';
import { kite } from '../../keelboat-2027-01/src/sim.js';
import { seams, fan, rope, sailPlan } from '../../keelboat-2027-01/src/sails.js';
import { person } from '../../keelboat-2027-01/src/yacht.js';
const { clamp, lerp, damp } = THREE.MathUtils, PI = Math.PI;
const MZ = -0.72, BOOM = 1.62, E = 2.95, P = 7.2, FLOOR = 0.3;
const SPRIT = V(0, 0.84, -4.55), STEM = V(0, 0.86, -3.0), MASTHEAD = V(0, 8.75, MZ), HOUNDS = V(0, 7.5, MZ), SPREAD = 4.3;
const shroud = (y) => y < SPREAD ? lerp(1.0, 0.6, (y - 0.7) / (SPREAD - 0.7)) : 0.6 * Math.max(0, HOUNDS.y - y) / (HOUNDS.y - SPREAD);
const PAINT = {
  main: (x, w, h) => { x.fillStyle = '#eef1f0'; x.fillRect(0, 0, w, h); seams(x, w, h, 9, 26); x.fillStyle = 'rgba(30,45,60,.45)'; for (const y of [0.1, 0.26, 0.44, 0.62, 0.8]) x.fillRect(w * (y < 0.2 ? 0 : 0.35), h * y, w, 5); // battens
    x.fillStyle = '#17324a'; x.fillRect(0, h * 0.9, w, h * 0.1); x.font = 'bold 70px system-ui,sans-serif'; x.textAlign = 'center'; x.fillText('7', w * 0.5, h * 0.4); },
  jib: (x, w, h) => { x.fillStyle = '#eef1f0'; x.fillRect(0, 0, w, h); seams(x, w, h, 8, 30); x.fillStyle = '#17324a'; x.fillRect(0, h * 0.9, w, h * 0.1); },
  asym: (x, w, h) => { fan(x, w, h, ['#17324a', '#f5b81f', '#17324a', '#ffffff', '#17324a', '#f5b81f', '#17324a'], 0.55); },
};

export function sport() {
  const all = new THREE.Group(), two = { side: THREE.DoubleSide }, yellow = mat('#f2b01e', 0.3, two), deckM = mat('#dfe3e2', 0.8, two), navy = mat('#17324a', 0.45, two), grip = mat('#8d989c', 0.95), carbon = mat('#20272c', 0.35, { metalness: 0.2 }), metal = mat('#cdd5da', 0.3, { metalness: 0.6 }), dark = mat('#222c33', 0.5);
  const add = (...m) => all.add(...m), box = (w, h, d, m, x, y, z) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(x, y, z); add(k); return k; };
  // hull: upright bow, wide flat stern with a hard edge low on the side
  const st = (t) => ({ b: t < 0.68 ? 0.02 + 1.09 * Math.sin(PI / 2 * (t / 0.68)) ** 0.82 : 1.11 - 0.05 * ((t - 0.68) / 0.32) ** 2, h: 0.78 - 0.13 * t, d: 0.2 * Math.sin(PI * clamp(0.06 + t * 0.9, 0, 1)) ** 0.7, z: -3.15 + t * 6.3 });
  const N = 26, M = 9, hull = [], band = [];
  for (let i = 0; i <= N; i++) { const t = i / N, { b, h, d, z } = st(t), low = lerp(0.35, 0.93, clamp(t * 1.5, 0, 1)), row = [];
    for (let j = -M; j <= M; j++) { const a = Math.abs(j) / M, q = Math.sign(j); row.push(a < 0.6 ? [q * b * low * (a / 0.6), -d + (d + 0.07) * (a / 0.6) ** 1.8, z] : [q * lerp(b * low, b, ((a - 0.6) / 0.4) ** 0.8), lerp(0.07, h, (a - 0.6) / 0.4), z]); }
    hull.push(row); band.push([[-b * 1.004, h - 0.2, z], [-b * 1.008, h - 0.07, z]]); }
  add(sheetOf(hull, yellow), sheetOf(band, navy), sheetOf(band.map((r) => r.map(([x, y, z]) => [-x, y, z])), navy));
  const end = st(1), tr = hull[N]; add(sheetOf([tr.slice(3, -3), tr.slice(3, -3).map(([x]) => [x, FLOOR, end.z])], yellow)); // open transom
  // foredeck, then a long open cockpit with side decks to sit on
  const deck = [], row = (t, open) => { const { b, h, z } = st(t), c = Math.max(0.1, b - 0.34), y = h + 0.02; deck.push(open ? [[-b, h, z], [-b + 0.05, y, z], [-c, y, z], [-c + 0.04, FLOOR, z], [-c * 0.5, FLOOR, z], [c * 0.5, FLOOR, z], [c - 0.04, FLOOR, z], [c, y, z], [b - 0.05, y, z], [b, h, z]] : [-1, -0.94, -0.7, -0.5, -0.2, 0.2, 0.5, 0.7, 0.94, 1].map((k) => [b * k, h + 0.1 * (1 - k * k), z])); };
  for (let i = 0; i <= 12; i++) row(i / 12 * 0.42, false); for (let i = 0; i <= 12; i++) row(0.4205 + i / 12 * 0.5795, true);
  const top = sheetOf(deck, deckM); add(top);
  for (const q of [-1, 1]) { for (let i = 0; i < 4; i++) box(0.24, 0.012, 0.72, grip, q * 0.93, 0.752 - i * 0.0175, -0.05 + i * 0.84); box(0.06, 0.07, 3.0, dark, q * 0.3, FLOOR + 0.04, 1.25); } // non-slip pads, and a bar for the feet
  box(0.62, 0.05, 0.5, dark, 0, 0.87, -1.35).rotation.x = -0.02; box(0.2, 0.4, 0.34, dark, 0, FLOOR + 0.2, 0.95); // hatch, and the post that holds the mainsheet
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 0.5), navy); keel.position.set(0, -0.7, 0); const bulb = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.95, 4, 10).rotateX(PI / 2), navy); bulb.position.set(0, -1.28, 0.05); add(keel, bulb);
  const rud = new THREE.Group(); rud.position.set(0, 0.55, 3.18); const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 0.32), navy); blade.position.set(0, -0.55, 0.16); rud.add(blade, between(V(0, 0.12, 0.1), V(0, 0.28, -1.05), 0.022, carbon)); add(rud);
  const stick = rope(all, 2, '#20272c'); // from the tiller to the hand of the helm
  // mast, boom, wires, bowsprit
  const mast = between(V(0, 0.8, MZ), V(0, 9.1, MZ), 0.055, carbon); mast.scale.z = 1.4; add(mast, between(V(0, 0.8, -2.9), SPRIT, 0.042, carbon), between(STEM, HOUNDS, 0.008, metal));
  for (const q of [-1, 1]) { const tip = V(q * 0.6, SPREAD + 0.03, MZ + 0.24); add(between(V(0, SPREAD, MZ), tip, 0.018, carbon), between(V(q * 1.0, 0.72, MZ + 0.3), tip, 0.007, metal), between(tip, HOUNDS, 0.007, metal), between(V(q * 0.98, 0.72, MZ + 0.28), V(0, SPREAD - 0.1, MZ), 0.006, metal)); }
  const rig = new THREE.Group(); rig.position.set(0, 0, MZ); add(rig); rig.add(between(V(0, BOOM, 0.05), V(0, BOOM - 0.02, E + 0.12), 0.045, carbon), between(V(0, 0.98, 0.06), V(0, BOOM - 0.04, 0.85), 0.018, dark));

  const plan = sailPlan({ all, rig, poleG: null, paint: PAINT, inner: { name: 'jib', T: STEM, H: HOUNDS, foot: 2.15, hollow: 0.2 }, dims: { MZ, BOOM, E, P, roach: 0.55, head: 0.95, JIB: 2.15, ASYM: 4.7, k0: 0.64, SPRIT, STEM, MASTHEAD, HOUNDS, shroud } }), { clew, clew2 } = plan;
  const tail = rope(all, 3, '#e2502b'), lazy = rope(all, 3, '#a54a30'), mainR = rope(all, 3, '#e9edf0'), sheet2 = rope(all, 3, '#9fb0b8'), vane = new THREE.Group(); vane.position.set(0, 9.25, MZ); vane.add(new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.5, 6).rotateX(-PI / 2), mat('#e2502b', 0.6, { emissive: '#5a1600' }))); add(vane);
  const crew = [person('#f4f7f8', '#17324a'), person('#3c9a8f', '#f2b632'), person('#7c93a3', '#f4f7f8'), person('#f2b632', '#e2502b')]; for (const c of crew) { c.all.scale.setScalar(0.97); add(c.all); }
  all.rotation.order = 'YXZ'; all.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); top.castShadow = false; for (const c of [plan.main, ...Object.values(plan.cloths)]) c.mesh.receiveShadow = false;
  weld(all);

  const S = { side: 0, run: 0, aft: 0, back: 0 }, a = V(0, 0, 0), yAxis = V(0, 1, 0); let first = true;
  return {
    all, reset() { first = true; }, main: plan.main.mesh, front: (n) => plan.cloths[n].mesh, boom: plan.boom, glow: (eye) => plan.glow(eye),
    /** For the check of the drawing: mast and leeward rigging as straight lines. */
    wires: (q) => [[[0, 1, MZ], [0, 9, MZ]], [[q, 0.72, MZ + 0.3], [q * 0.6, SPREAD, MZ + 0.24]], [[q * 0.6, SPREAD, MZ + 0.24], [0, HOUNDS.y, MZ]], [[0, SPREAD, MZ], [q * 0.6, SPREAD, MZ + 0.24]]],
    pose(s, time, dt, aboard) {
      const F = s.front, k = first ? 1e3 : dt, ease = (key, to, speed) => { S[key] = damp(S[key], to, speed, k); return S[key]; }, side = Math.sign(s.aw.angle) || 1, big = kite(s.fore), set = s.set, lee = -F.lead;
      const w = ease('side', side, 3), run = ease('run', big && set > 0.5 ? 1 : 0, 2), aft = ease('aft', clamp((s.u - 3.6) / 1.6, 0, 1), 1.5), hik = ease('back', clamp(Math.abs(s.heel) * 5, 0, 1), 3);
      rud.rotation.y = s.rudder * 0.55; vane.rotation.y = -s.aw.angle; rig.rotation.y = -s.main.angle;
      plan.pose(s, time, k);
      // people: legs inside, weight on the high side; with the big sail up and little heel one sits low, and all move aft when she planes
      const [helm, trim, mst, bow] = crew, low = run * (1 - hik), across = 1 - Math.min(1, Math.abs(w)), sit = (c, x, z, turn, lean, arm, swing = 0) => { c.all.position.set(x, 0.78 - across * 0.18, z + aft * 0.35); c.all.rotation.y = turn; c.pose(1 - across * 0.5, lean, arm, swing); };
      helm.all.visible = !aboard; sit(helm, w * 0.93, 2.05, w * 1.15, -hik * 0.28, 0.75, s.rudder * 0.25);
      sit(mst, w * 0.93, 1.32, w * 1.25, -hik * 0.3, 0.8);
      sit(trim, w * 0.93, 0.62 + run * 0.1, w * lerp(1.3, 0.75, run), -hik * 0.3, 0.95, F.luff ? Math.sin(time * 9) * 0.25 : 0);
      if (set < 1 && set > 0.02) { bow.all.position.set(w * 0.2, 1.28, -0.15); bow.all.rotation.y = 0; bow.pose(0.25, 0.1, 2.4, Math.sin(time * 7) * 0.5); } else sit(bow, lerp(w, -w, low) * 0.93, -0.02 + run * 0.1, lerp(w, -w, low) * 1.35, -hik * 0.3 * (1 - low), 0.5);
      // ropes: everything ends in somebody's hands
      const hand = V(trim.all.position.x - w * 0.3, 1.12, trim.all.position.z - 0.1), block = big ? V(lee * 0.98, 0.8, 2.75) : V(lee * 0.52, 0.86, -0.35);
      if (set > 0.5) { tail([clew, block, hand]); lazy(big ? [clew, V(0, 1.0, -3.3), V(-lee * 0.98, 0.8, 2.75)] : [clew, V(-lee * 0.1, 0.95, MZ - 0.25), V(-lee * 0.52, 0.86, -0.35)]); } else { tail(null); lazy(null); }
      const q2 = -s.inner.lead; sheet2(s.inner.set > 0.5 ? [clew2, V(q2 * 0.52, 0.86, -0.35), V(q2 * 0.62, 0.8, 0.5)] : null); // the jib that stays up is made fast
      a.set(0, BOOM - 0.05, E * 0.62).applyAxisAngle(yAxis, -s.main.angle); mainR([V(a.x, a.y, a.z + MZ), V(0, 0.74, 0.95), V(mst.all.position.x - w * 0.3, 1.1, mst.all.position.z - 0.1)]);
      a.set(0, 0.28, -1.05).applyAxisAngle(yAxis, rud.rotation.y); stick(aboard ? [V(a.x, 0.55 + a.y, 3.18 + a.z), V(w * 0.6, 1.0, 2.5)] : [V(a.x, 0.55 + a.y, 3.18 + a.z), V(helm.all.position.x - w * 0.3, 1.14, helm.all.position.z - 0.05)]);
      first = false;
    },
  };
}
/** What the cameras and the water need to know about this boat. */
export const SPORT = { make: sport, k: 0.64, stern: 2.8, wake: 0.42, eye: [0.5, 2.2, 3.7], back: [13.5, 15.5], up: [4.1, 4.6], look: [3.3, 2.3, 3.1], ahead: 2.6, top: [95, 135] };
