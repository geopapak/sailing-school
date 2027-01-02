// Pure, deterministic sailing simulation (docs/games/simulator.md). No DOM, clock or Math.random.
// Units: metres, seconds, radians. World: x east, y north. Heading clockwise from north.
// Boat frame: forward, starboard. A positive heel leans to starboard.
export const TICK = 1 / 60;
export const KN = 0.5144;
const RAD = Math.PI / 180;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const norm = (a) => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
const lerp = (a, b, k) => a + (b - a) * k;

function rnd(s) { // mulberry32: [value, next seed]
  const n = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(n ^ (n >>> 15), n | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, n];
}

// A generic small dinghy with one sail and one sailor.
const B = {
  mass: 135, crew: 58, sail: 6.2, arm: 2.25, rollI: 170, yawI: 150,
  drag: 11, dragWave: 26, hullSpeed: 2.7, keel: 540, rudder: 110, bite: 0.5, brake: 22, yawDamp: 180, windage: 0.9,
  hikeMax: 1.12, sheetMin: 8 * RAD, sheetMax: 88 * RAD,
};
export const CAPSIZE = 75 * RAD;
export const HIKE = [0.12, 0.6, B.hikeMax];
export const GUSTS = 7;

export const WAVES = [ // direction off the wind, length m, share of the height
  [0, 13, 0.5], [0.45, 7.3, 0.27], [-0.6, 4.4, 0.15], [1.1, 2.7, 0.08],
];
export const waveHeight = (tws) => clamp(0.035 * tws * tws * 0.22, 0.03, 0.5);
/** Water height at a point. The water shader uses the same sum, so the boat sits on what you see. */
export function wave(x, y, t, height, dir) {
  let h = 0;
  for (const [off, len, share] of WAVES) {
    const k = 2 * Math.PI / len, a = dir + Math.PI + off;
    h += share * height * Math.sin(k * (x * Math.sin(a) + y * Math.cos(a)) - Math.sqrt(9.81 * k) * t);
  }
  return h;
}

export const MARK_R = 9;
export const MISSIONS = {
  flat: { start: [0, 0, 90], marks: [], goal: 30 },
  gusts: { start: [0, 0, 80], marks: [], goal: 3 },
  upwind: { start: [0, 0, 60], marks: [[0, 110]], goal: 1 },
  lap: { start: [-20, 0, 80], marks: [[90, 15], [20, 125], [-70, 20]], goal: 3 },
  free: { start: [0, 0, 90], marks: [], goal: 0 },
};
/** Sailing area. Past it the game says turn back, and a little further the boat goes no further. */
export const BAY = 260;

function spawn(s, i, first) {
  let seed = s.seed, a, b, c, d, e;
  [a, seed] = rnd(seed); [b, seed] = rnd(seed); [c, seed] = rnd(seed); [d, seed] = rnd(seed); [e, seed] = rnd(seed);
  const up = first ? lerp(-60, 170, (i + a) / GUSTS) : lerp(110, 190, a), side = lerp(-58, 58, b);
  const w = s.windBase;
  s.seed = seed;
  return {
    id: first ? i : s.nextGust++, r: lerp(17, 30, c), k: lerp(0.28, 0.6, d) * s.gusty, turn: lerp(-13, 13, e) * RAD * s.gusty,
    x: s.x + up * Math.sin(w) + side * Math.cos(w), y: s.y + up * Math.cos(w) - side * Math.sin(w),
  };
}

/** config: { mission, wind (knots), gusty 0..1, seed } */
export function create({ mission = 'free', wind = 10, gusty = 1, seed = 1 }) {
  const m = MISSIONS[mission];
  const s = {
    mission, seed: seed | 0, gusty, windBase: 0, tws0: wind * KN, t: 0, x: m.start[0], y: m.start[1],
    psi: m.start[2] * RAD, u: 1.4, v: 0, r: 0, heel: 0, p: 0, boom: 40 * RAD, sheet: 45 * RAD, crew: 0, need: 0.6, rudder: 0,
    nextGust: GUSTS, gusts: [], wind: { dir: 0, speed: wind * KN, gust: 0 }, aw: { angle: 1, speed: 0 }, alpha: 0,
    luff: false, stall: false, off: 0, irons: 0, stuck: false, slamAt: -99, gybeAt: -99, gustAt: -99, fell: '', capsized: false, next: 0, progress: 0, passing: null, done: false, out: false,
    stats: { maxHeel: 0, irons: 0, tacks: 0, gybes: 0, slams: 0, luff: 0, stall: 0, dist: 0, top: 0 }, events: [],
  };
  for (let i = 0; i < GUSTS; i++) s.gusts.push(spawn(s, i, true));
  s.wind = windAt(s, s.x, s.y);
  s.side = Math.sign(norm(s.wind.dir - s.psi)) || 1;
  s.boom *= s.side; s.crew = 0.3 * s.side;
  return s;
}

export function windAt(s, x, y) {
  let k = 1 + 0.05 * Math.sin(s.t / 7) * s.gusty, turn = 4 * RAD * Math.sin(s.t / 23 + 1) * s.gusty, gust = 0;
  for (const g of s.gusts) {
    const f = Math.exp(-((x - g.x) ** 2 + (y - g.y) ** 2) / (g.r * g.r));
    k += g.k * f; turn += g.turn * f; gust = Math.max(gust, f * g.k);
  }
  return { dir: s.windBase + turn, speed: s.tws0 * k, gust };
}

const TRIM = 19 * RAD, FLAT = 10 * RAD; // best angle of the sail to the wind, and the lean from which the sheet is eased
export const FLAP = 15 * RAD; // below this angle the sail is seen to flap, so «just stops flapping» is close to the best trim
export const NEAR = 6 * RAD; // this close to the yellow mark is good trim
export const LOOSE = 40 * RAD; // in a gybe the boom should have less than this to run
/** Lean away from the wind, in radians. Below zero the boat leans towards the wind, and easing would make it worse.
 *  With the wind from behind the side of the sail decides: the bow may swing past the wind while the sail stays. */
export const leeward = (s) => { const w = norm(s.wind.dir - s.psi); return -s.heel * (Math.sign(Math.abs(w) > 120 * RAD && s.boom ? s.boom : w) || 1); };
/** Where the sheet belongs. Stuck head to wind it is eased: a sail that is hard in keeps the boat there. */
const trim = (s) => s.stuck ? 48 * RAD : clamp(Math.abs(s.aw.angle) - TRIM + Math.max(0, leeward(s) - FLAT) * 1.6, B.sheetMin, B.sheetMax);

const lift = (a) => a < 25 * RAD ? 1.4 * Math.sin(Math.PI / 2 * a / (25 * RAD))
  : a < 40 * RAD ? lerp(1.4, 1, (a - 25 * RAD) / (15 * RAD)) : Math.cos((a - 40 * RAD) / (50 * RAD) * Math.PI / 2);

/** input: { rudder -1..1 (1 turns right), sheet 0..1 (0 in, 1 out), hike 0..2, autoSheet, autoHike } */
export function step(prev, input, dt = TICK) {
  if (prev.done || prev.capsized) return prev.events.length ? { ...prev, events: [] } : prev;
  const s = { ...prev, stats: { ...prev.stats }, events: [], gusts: prev.gusts.map((g) => ({ ...g })) };
  s.t += dt;
  // gusts drift downwind and come back ahead of the boat
  const wx = -Math.sin(s.windBase), wy = -Math.cos(s.windBase);
  s.gusts.forEach((g, i) => {
    g.x += wx * s.tws0 * 0.8 * dt; g.y += wy * s.tws0 * 0.8 * dt;
    const along = (g.x - s.x) * wx + (g.y - s.y) * wy, across = (g.x - s.x) * wy - (g.y - s.y) * wx;
    if (along > 90 || Math.abs(across) > 130) s.gusts[i] = spawn(s, i, false);
  });
  const w = s.wind = windAt(s, s.x, s.y);
  const sin = Math.sin(s.psi), cos = Math.cos(s.psi);
  // apparent wind in the boat frame: where the air goes
  const ex = -Math.sin(w.dir) * w.speed, ey = -Math.cos(w.dir) * w.speed;
  const af = ex * sin + ey * cos - s.u, as = ex * cos - ey * sin - s.v;
  const va = Math.hypot(af, as) || 1e-6, beta = Math.atan2(-as, -af);
  s.aw = { angle: beta, speed: va };

  // sail: the boom lies downwind until the sheet stops it
  let sheetTo = B.sheetMin + clamp(input.sheet, 0, 1) * (B.sheetMax - B.sheetMin);
  if (input.autoSheet) sheetTo = trim(s);
  s.sheet += clamp(sheetTo - s.sheet, -1.1 * dt, 1.6 * dt);
  const was = Math.sign(s.boom) || s.side;
  let rel = beta * was;
  if (rel < -(Math.PI - 14 * RAD)) rel += 2 * Math.PI; // by the lee: holds a little before it slams
  const free = clamp(rel, -s.sheet, s.sheet) * was;
  const swing = (1.2 + va * 0.45) * dt;
  const before = s.boom;
  s.boom += clamp(free - s.boom, -swing, swing);
  if (Math.abs(s.boom) > s.sheet) s.boom = clamp(s.boom, -s.sheet, s.sheet);
  if (before && Math.sign(s.boom) !== Math.sign(before) && Math.abs(beta) > Math.PI / 2) {
    const loose = s.sheet > LOOSE, hard = loose && w.speed > 3.3;
    s.stats.gybes++; s.gybeAt = s.t; s.events.push(hard ? 'slam' : loose ? 'gybeLoose' : 'gybe');
    if (hard) { s.stats.slams++; s.slamAt = s.t; s.p += Math.sign(before) * 0.35; }
  }
  const attack = norm(beta - s.boom), a = Math.abs(attack), side = Math.sign(attack) || 1;
  const aa = a > Math.PI / 2 ? Math.PI - a : a;
  s.alpha = attack;
  s.luff = aa < FLAP && Math.abs(beta) < 160 * RAD;
  s.stall = aa > 34 * RAD && Math.abs(beta) < 115 * RAD;
  const q = 0.5 * 1.225 * va * va * B.sail * Math.cos(s.heel);
  const cl = lift(aa) * clamp(aa / (4 * RAD), 0, 1) * (a > Math.PI / 2 ? -1 : 1), cd = 0.06 + 0.1 * cl * cl + 1.15 * Math.sin(aa) ** 2;
  const df = af / va, ds = as / va;
  const drive = q * (cd * df - side * cl * ds) + 0.61 * B.windage * af * Math.abs(af);
  const push = q * (cd * ds + side * cl * df) + 0.61 * B.windage * 2 * as * Math.abs(as);

  // hull and foils
  const hgt = waveHeight(s.tws0), over = Math.max(0, Math.abs(s.u) - B.hullSpeed), hc = Math.cos(s.heel);
  const chop = 1 + hgt * 0.9 * Math.max(0, Math.cos(s.psi - s.windBase));
  const drag = (B.drag * s.u * Math.abs(s.u) * (1 + Math.abs(s.heel) * 0.5) + B.dragWave * over * over * Math.sign(s.u)) * chop;
  const grip = B.keel * (0.5 + Math.abs(s.u)) * (0.35 + 0.65 * hc);
  s.rudder += clamp(clamp(input.rudder, -1, 1) - s.rudder, -5 * dt, 5 * dt);
  // the blade turns best a little before the end of its travel; past that it mostly brakes
  const helm = B.rudder * s.rudder * (1 + B.bite * (1 - s.rudder * s.rudder)) * s.u * Math.abs(s.u) * (0.3 + 0.7 * hc);
  const luffing = -drive * B.arm * Math.sin(s.heel) * 0.62; // a heeled boat turns up into the wind
  const r = s.r;
  s.u += ((drive - drag - B.brake * s.rudder * s.rudder * s.u * Math.abs(s.u)) / B.mass + r * s.v) * dt;
  s.v += (push / B.mass - r * s.u - grip * s.v / B.mass) * dt;
  s.r += (helm + luffing - B.yawDamp * r * (0.1 + Math.abs(s.u) + 0.35 * s.u * s.u)) / B.yawI * dt;

  // balance: sail against hull and sailor
  const up = Math.sign(norm(w.dir - s.psi)) || 1;
  s.need = -(push * B.arm) / (B.crew * 9.81) * up; // how far out, to windward, the sailor would balance the sail
  let out = HIKE[clamp(Math.round(input.hike || 0), 0, 2)] * up;
  out *= clamp(1 - (s.heel * up - 5 * RAD) / (12 * RAD), 0, 1); // nobody hangs out of a boat that leans on them
  if (input.autoHike) out = clamp((-(push * B.arm) / (B.crew * 9.81) - s.heel * 1.6 - s.p * 0.5) * up, HIKE[0], B.hikeMax) * up;
  s.crew += clamp(out - s.crew, -1.5 * dt, 1.5 * dt);
  const h = Math.abs(s.heel), gz = h < 1.15 ? 0.21 * Math.sin(h / 1.15 * Math.PI) : -0.1 * (h - 1.15);
  const slope = (wave(s.x + cos, s.y - sin, s.t, hgt, s.windBase) - wave(s.x - cos, s.y + sin, s.t, hgt, s.windBase)) / 2;
  const roll = push * B.arm * hc + B.crew * 9.81 * s.crew * hc - B.mass * 9.81 * (gz * Math.sign(s.heel) + 0.1 * slope) - 290 * s.p;
  s.p += roll / B.rollI * dt;
  s.heel += s.p * dt;

  // move
  const tackSide = Math.sign(norm(w.dir - s.psi));
  s.psi = norm(s.psi + s.r * dt);
  const vx = s.u * sin + s.v * cos, vy = s.u * cos - s.v * sin;
  s.x += vx * dt; s.y += vy * dt;
  const twa = norm(w.dir - s.psi), newSide = Math.sign(twa);
  if (newSide && tackSide && newSide !== tackSide && Math.abs(twa) < Math.PI / 2) { s.stats.tacks++; s.events.push('tack'); }
  s.twa = twa;
  const speed = Math.hypot(vx, vy);
  s.irons = Math.abs(twa) < 38 * RAD && s.u < 0.5 ? s.irons + dt : 0;
  s.stuck = s.stuck ? Math.abs(twa) < 43 * RAD && s.u < 1.2 : s.irons > 1.5; // until the bow is well out, not until the limit
  const st = s.stats;
  st.dist += speed * dt; st.top = Math.max(st.top, s.u); st.maxHeel = Math.max(st.maxHeel, Math.abs(s.heel));
  if (s.irons > 1) st.irons += dt;
  s.off = s.sheet - trim(s); // how far the sheet is from where it belongs; above zero it is too loose
  if (s.luff && s.off > NEAR) st.luff += dt; // a sail eased on purpose, to keep the boat flat, also flaps
  if (s.stall && s.off < -NEAR) st.stall += dt;
  const far = Math.hypot(s.x, s.y - 40);
  s.out = far > BAY;
  if (far > BAY + 25) { const k = (BAY + 25) / far; s.x *= k; s.y = 40 + (s.y - 40) * k; }
  if (w.speed > s.tws0 * 1.12) s.gustAt = s.t;
  if (Math.abs(s.heel) > CAPSIZE) { s.capsized = true; s.fell = s.t - s.slamAt < 6 ? 'slam' : s.t - s.gybeAt < 6 ? 'gybe' : leeward(s) < 0 ? 'windward' : s.t - s.gustAt < 3 ? 'heel' : 'lean'; s.events.push('capsize'); return s; }

  // missions
  const m = MISSIONS[s.mission];
  if (s.mission === 'flat' && Math.abs(s.heel) < 15 * RAD && s.u > 2.5 * KN) s.progress += dt;
  if (s.mission === 'gusts') {
    const hot = s.gusts.find((g) => Math.hypot(g.x - s.x, g.y - s.y) < g.r);
    if (s.passing) {
      s.passing = { ...s.passing, heel: Math.max(s.passing.heel, Math.abs(s.heel)), slow: s.passing.slow || s.u < 0.7, t: s.passing.t + dt };
      if (!s.gusts.some((g) => g.id === s.passing.id && Math.hypot(g.x - s.x, g.y - s.y) < g.r * 1.1)) {
        if (s.passing.t > 1.5) {
          const ok = s.passing.heel < 25 * RAD && !s.passing.slow;
          if (ok) s.progress++;
          s.events.push(ok ? 'gustOk' : s.passing.heel < 25 * RAD ? 'gustSlow' : 'gustMiss');
        }
        s.passing = null;
      }
    } else if (hot) s.passing = { id: hot.id, heel: Math.abs(s.heel), slow: false, t: 0 };
  }
  const mark = m.marks[s.next];
  if (mark && Math.hypot(mark[0] - s.x, mark[1] - s.y) < MARK_R) { s.next++; s.progress++; s.events.push('mark'); }
  if (m.goal && s.progress >= m.goal) { s.done = true; s.events.push('done'); }
  return s;
}

/** After a capsize: same place, marks and progress; the boat upright, across the wind, with the sail eased. */
export function upright(s) {
  const side = Math.sign(norm(s.wind.dir - s.psi)) || 1;
  return {
    ...s, capsized: false, events: [], psi: norm(s.wind.dir - side * Math.PI / 2), twa: side * Math.PI / 2, side, u: 1, v: 0, r: 0, heel: 0, p: 0,
    boom: side * 65 * RAD, sheet: 70 * RAD, crew: 0.3 * side, rudder: 0, alpha: 0, aw: { angle: side * 1.3, speed: s.wind.speed }, luff: false, stall: false, irons: 0, stuck: false, slamAt: -99, gybeAt: -99, gustAt: -99, fell: '', passing: null,
  };
}

/** Best sheet for the player's guide, 0..1, the same rule as the automatic sheet. */
export const idealSheet = (s) => (trim(s) - B.sheetMin) / (B.sheetMax - B.sheetMin);
