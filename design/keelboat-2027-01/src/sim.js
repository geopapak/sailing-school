// Pure, deterministic keelboat simulation (docs/games/keelboat.md). No DOM, clock or Math.random.
// Units: metres, seconds, radians, newtons. World: x east, y north. Heading clockwise from north.
// A sail angle has the sign of the wind side it is set for: positive = wind from starboard, sail to port.
export const TICK = 1 / 60, KN = 0.5144, RAD = Math.PI / 180, BAY = 700, MARK_R = 16, GUSTS = 7;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const norm = (a) => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
const lerp = (a, b, k) => a + (b - a) * k, ramp = (v, a, b) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const toward = (v, to, down, up = down) => v + clamp(to - v, -down, up);

function rnd(s) { // mulberry32: [value, next seed]
  const n = (s + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), n | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, n];
}

// Every boat is a set of numbers in BOATS, at the end of its own section. The state keeps only the name of its boat.
// A generic 34-foot cruiser-racer: the sizes and the speeds are the middle of 934 ORC certificates, 2021 to 2024, of boats of 10.0-10.9 m and 5.0-6.5 t (docs/research/2027-01-coach-answers.md).
// The speeds are within 7% of them from 8 knots of wind up, and within 10% in 6 knots (sim.check.mjs); everything else is fitted to that.
const B = { mass: 5800, gm: 1.35, rollI: 21000, rollD: 30000, yawI: 39000, yawD: 12500, keel: 10500, fric: 35, wave: 1150, hull: 3.72, rudder: 9600, hands: 4300, windage: 5 };
/** Front sails. cl, opt: best lift and its angle; min, max: sheet range; from: where the sail starts to fill and is full (apparent); hide: where the mainsail covers it; reach: where it loses its shape, because its sheet cannot go further out; secs: to set; limit: knots of true wind (owner, 2027-01-01); ce: height of its push, if not B.ce. */
export const SAILS = {
  jib: { area: 33, arm: 5.9, fore: 0.9, cl: 1.78, opt: 14, cdm: 1.05, min: 8, max: 62, from: [10, 17], hide: [120, 160, 0.3], reach: [30, 47, 0.2], secs: 4, limit: 99, best: [0, 75] },
  code0: { area: 54, arm: 6.4, fore: 1.3, cl: 1.3, opt: 20, cdm: 1.1, min: 14, max: 78, from: [26, 38], hide: [125, 160, 0.4], secs: 6, limit: 14, best: [60, 115] },
  asym: { area: 88, arm: 9.2, fore: 1.3, ce: 12, cl: 1.1, opt: 27, cdm: 1.15, min: 22, max: 100, from: [42, 62], hide: [138, 172, 0.42], secs: 8, limit: 18, best: [95, 155] },
  sym: { area: 94, arm: 8.8, fore: 1.6, cl: 1.06, opt: 32, cdm: 1.35, min: 25, max: 105, from: [68, 92], hide: [181, 182, 1], secs: 10, limit: 18, best: [130, 180] },
};
const MAIN = { area: 37, arm: 6.6, aft: 0.7, cl: 1.38, opt: 15, cdm: 1.15, min: 3, max: 82 };
/**
 * A second sail at the bow, inside the front one; the crew sets and trims it. with: the front sails it goes with; hide: where the mainsail covers it (apparent);
 * steal: the part of the front sail's wind that it takes, close to the wind and far off it; own: another part for one sail; light: what it takes on top in light air;
 * same: it is the boat's own jib, left up.
 */
const INNER = { area: 9, arm: 4.9, fore: 0.35, cl: 1.35, opt: 18, cdm: 1.05, min: 10, max: 50, hide: [100, 145, 0.15], steal: [0.03, 0.12], own: { jib: 0.22 }, light: 0.13, secs: 4, with: ['jib', 'code0', 'asym', 'sym'] };
/** The jib itself, left up inside a bigger sail. strong: what it takes on top when the wind is up; crowd: how much of the staysail is left behind it. */
const MID = { ...SAILS.jib, cl: 1.1, hide: [85, 135, 0.15], steal: [0.25, 0.25], own: { code0: 0.5 }, light: -0.02, strong: 0.25, crowd: 0.5, secs: 4, with: ['code0', 'asym'], same: true }; // not with the symmetric: its corner stands where the jib is
export const REEF = [1, 0.74, 0.54];
export const kite = (n) => n === 'asym' || n === 'sym';
const holds = (n) => kite(n) ? 4 : 3; // winch: turns that the crew puts on: a big kite pulls more

export const WAVES = [[0, 21, 0.5], [0.45, 12, 0.27], [-0.6, 7.3, 0.15], [1.1, 4.1, 0.08]]; // off the wind, length, share
export const waveHeight = (tws) => clamp(0.0075 * tws * tws, 0.03, 0.85);
export function wave(x, y, t, height, dir) {
  let h = 0;
  for (const [off, len, share] of WAVES) { const k = 2 * Math.PI / len, a = dir + Math.PI + off; h += share * height * Math.sin(k * (x * Math.sin(a) + y * Math.cos(a)) - Math.sqrt(9.81 * k) * t); }
  return h;
}

/** start: degrees off the wind (+ right of it); sail: front sail at the start; to: wind in the end, over `over` seconds. */
export const MISSIONS = {
  tack: { wind: 10, start: 45, sail: 'jib', goal: 3, marks: [], station: 'winch' },
  reef: { wind: 12, to: 20, over: 50, start: 45, sail: 'jib', goal: 40, marks: [], station: 'main' },
  light: { wind: 6, start: 80, sail: 'jib', goal: 30, marks: [], station: 'winch' },
  asym: { wind: 10, start: 120, sail: 'jib', goal: 2, marks: [], station: 'winch' },
  sym: { wind: 10, start: 150, sail: 'jib', goal: 40, marks: [], station: 'winch' },
  broach: { wind: 15, start: 102, sail: 'asym', goal: 3, marks: [], station: 'winch', hard: 1.1, from: [-430, 430] },
  which: { wind: 9, start: 50, sail: 'jib', goal: 4, marks: [[60, 190], [-170, 130], [-190, -130], [20, -30]], station: 'helm' },
  free: { wind: 10, start: 70, sail: 'jib', goal: 0, marks: [], station: 'helm' },
};
/**
 * even: the crew's helmsman carries what the sails ask from the rudder, so that the course asked is the course sailed; flat: how much flatter the crew makes the sails in a strong wind; vang: degrees of heel, with a kite up, where the crew lets the boom vang go; tie: the boat has a preventer.
 * Other boats add themselves here (see design/boats-2027-01/src/fast.js). Optional: MID (the jib left up, when INNER is another sail), hand (sheets by hand, no winch), ease (heel from which the crew eases, 19),
 * up (closest course, 43), deep (course after a gybe), resist(u) in newtons, plane (knots), B.ce (7.5), B.skeg (15), B.out (degrees of heel for the crew to be fully out, 10), B.turn (helmsman's damping, 3.4).
 */
export const BOATS = { cruiser: { B, MAIN, SAILS, INNER, MID, MISSIONS, vang: 18, tie: true, flat: 0.2, even: true } };
export const boatOf = (s) => BOATS[s.boat];
/** Knots that mean «fast enough for code zero» in the light-wind mission: the jib alone does not reach it. */
export const LIGHT = 6;

function spawn(s, i, first) {
  let seed = s.seed, a, b, c, d, e; [a, seed] = rnd(seed); [b, seed] = rnd(seed); [c, seed] = rnd(seed); [d, seed] = rnd(seed); [e, seed] = rnd(seed); s.seed = seed;
  const near = s.mission === 'broach', up = first ? lerp(near ? 90 : -90, near ? 260 : 300, (i + a) / GUSTS) : near ? lerp(120, 260, a) : lerp(190, 310, a), side = near ? up / (0.8 * s.tws0) * 4.4 * Math.sin(s.course * RAD) + lerp(-22, 22, b) : lerp(-90, 90, b); // near: on its way to meet the boat
  return { id: first ? i : s.nextGust++, r: lerp(28, 50, c), k: lerp(0.2, 0.42, d) * s.hard, turn: lerp(-9, 9, e) * RAD, x: s.x + up * Math.sin(s.windBase) + side * Math.cos(s.windBase), y: s.y + up * Math.cos(s.windBase) - side * Math.sin(s.windBase) };
}

export function create({ boat = 'cruiser', mission = 'free', wind, seed = 1, gusty = 1 }) {
  const { MISSIONS, MAIN } = BOATS[boat], m = MISSIONS[mission], w = wind ?? m.wind, side = Math.sign(m.start);
  const s = {
    boat, mission, seed: seed | 0, gusty, hard: (m.hard ?? 1) * gusty, windBase: 0, wind0: w * KN, tws0: w * KN, t: 0, x: 0, y: 0, psi: m.start * RAD, u: Math.min(2.6, w * 0.26), v: 0, r: 0, heel: 0, p: 0, rudder: 0,
    inner: { want: false, set: 0, angle: 0, line: 0.6, lead: -side, wrong: 0, gain: 0 }, mid: { want: false, set: 0, angle: 0, line: 0.6, lead: -side, wrong: 0, gain: 0 },
    course: m.start, via: 'bow', // degrees off the wind that the crew's helmsman keeps, and how to get there
    main: { angle: 0, sheet: 0.3, reef: 0, want: 0, left: 0, tight: true, vang: 1, calm: 0, tie: false, rope: 0, held: false, aback: false }, fore: m.sail, want: m.sail, set: 1,
    front: { lead: -side, line: 0.4, turns: holds(m.sail), guy: 0.3, high: 0.5, pole: -side, poleT: 0, jam: false, help: 0, over: 0, full: 1, angle: 0, load: 0, luff: false, stall: false, wrong: 0, backed: false },
    nextGust: GUSTS, gusts: [], aw: { angle: -side, speed: 5 }, twa: -m.start * RAD, grip: 1, luff: false, stall: false,
    next: 0, progress: 0, pending: null, done: false, out: false, broach: false, fight: 0, passing: null,
    stats: { maxHeel: 0, tacks: 0, gybes: 0, slams: 0, broaches: 0, rides: 0, slips: 0, skids: 0, over: 0, high: 0, dist: 0, top: 0 }, events: [],
  };
  if (m.from) [s.x, s.y] = m.from;
  for (let i = 0; i < GUSTS; i++) s.gusts.push(spawn(s, i, true));
  s.wind = windAt(s, s.x, s.y);
  const aw = Math.abs(m.start) * 0.72; s.front.line = lineFor(s.fore, aw, boat); s.main.sheet = clamp((aw - MAIN.opt - MAIN.min) / (MAIN.max - MAIN.min), 0, 1); s.main.angle = -side * 20 * RAD;
  return s;
}

export function windAt(s, x, y) {
  let k = 1 + 0.03 * Math.sin(s.t / 9) * s.gusty, turn = 3 * RAD * Math.sin(s.t / 29 + 1) * s.gusty, gust = 0;
  for (const g of s.gusts) { const f = Math.exp(-((x - g.x) ** 2 + (y - g.y) ** 2) / (g.r * g.r)); k += g.k * f; turn += g.turn * f; gust = Math.max(gust, f * g.k); }
  return { dir: s.windBase + turn, speed: s.tws0 * Math.min(k, 1.5), gust: Math.min(gust, 0.5) };
}

const lift = (a, cl, opt) => a < opt ? cl * Math.sin(Math.PI / 2 * a / opt) : a < opt * 1.7 ? lerp(cl, cl * 0.68, (a - opt) / (opt * 0.7)) : cl * 0.68 * Math.max(0, Math.cos((a - opt * 1.7) / (90 - opt * 1.7) * Math.PI / 2));
/** Force of one sail. attack in degrees with sign, flow = direction the air goes (forward, starboard). */
function force(q, d, attack, df, ds) {
  let a = Math.abs(attack), side = Math.sign(attack) || 1, back = 1; if (a > 90) { a = 180 - a; back = -1; }
  const cl = lift(a, d.cl, d.opt) * back, cd = 0.05 + 0.062 * cl * cl + d.cdm * Math.sin(a * RAD) ** 2;
  return { f: q * (cd * df - side * cl * ds), s: q * (cd * ds + side * cl * df), total: q * Math.hypot(cl, cd) };
}
/** Sheet of a front sail, 0 in and 1 out, for an apparent angle in degrees. */
export const lineFor = (name, awa, boat = 'cruiser') => { const d = BOATS[boat].SAILS[name]; return clamp((awa - d.opt - d.min) / (d.max - d.min), 0, 1); };
export const mainFor = (awa, heel, boat = 'cruiser', { MAIN } = BOATS[boat]) => clamp((awa - MAIN.opt + Math.max(0, heel - (BOATS[boat].ease ?? 19)) * 1.5 - MAIN.min) / (MAIN.max - MAIN.min), 0, 1);
/** The pole stands square to the apparent wind. 0 on the forestay, 1 far back. */
export const guyFor = (awa) => clamp((awa - 92) / 72, 0, 1);
/** How high the pole stands, 0 low and 1 high, so that both lower corners of the kite are level: low on a reach and in light air, higher on a run and in more wind (apparent angle, m/s). */
export const highFor = (awa, va) => clamp(0.1 + 0.55 * ramp(awa, 95, 160) + 0.35 * ramp(va / KN, 4, 12), 0, 1);
export const grips = (turns) => 220 * Math.exp(0.94 * turns); // what one hand holds with so many turns on the drum

/**
 * input: { helm, front, main: 'crew' or 'me', rudder -1..1 (1 turns right), mainSheet 0..1, line: 'sheet' | 'guy', pull, ease (held), crank (radians of the handle this tick),
 *          assist: the wheel already carries what the boat needs to go straight, so that a small touch turns her the way it points; steady: the hand is off it and it keeps the angle to the wind,
 *          sheetTo 0..1: where the player's hands want the sheet, on a boat without winches,
 *          acts: ['turn+', 'turn-', 'release', 'tack', 'gybe', 'up', 'down', 'reef+', 'reef-', 'set:jib', 'inner+', 'inner-', 'mid+', 'mid-', 'vang+', 'vang-', 'tie+', 'tie-', 'pole+', 'pole-' ...] }
 */
export function step(prev, input, dt = TICK) {
  if (prev.done) return prev.events.length ? { ...prev, events: [] } : prev;
  const s = { ...prev, main: { ...prev.main }, front: { ...prev.front }, inner: { ...prev.inner }, mid: { ...prev.mid }, stats: { ...prev.stats }, events: [], gusts: prev.gusts.map((g) => ({ ...g })) };
  const K = BOATS[s.boat], { B, MAIN, SAILS, MISSIONS } = K, say = (e) => s.events.push(e), M = MISSIONS[s.mission], F = s.front, acts = input.acts ?? [];
  s.t += dt;
  if (M.to) s.tws0 = lerp(s.wind0, M.to * KN, clamp(s.t / M.over, 0, 1));
  const wx = -Math.sin(s.windBase), wy = -Math.cos(s.windBase);
  s.gusts.forEach((g, i) => { g.x += wx * s.tws0 * 0.8 * dt; g.y += wy * s.tws0 * 0.8 * dt; const al = (g.x - s.x) * wx + (g.y - s.y) * wy, ac = (g.x - s.x) * wy - (g.y - s.y) * wx; if (al > (s.mission === 'broach' ? 70 : 150) || Math.abs(ac) > 200) s.gusts[i] = spawn(s, i, false); });
  const w = s.wind = windAt(s, s.x, s.y), sin = Math.sin(s.psi), cos = Math.cos(s.psi);
  const ex = -Math.sin(w.dir) * w.speed, ey = -Math.cos(w.dir) * w.speed, af = ex * sin + ey * cos - s.u, as = ex * cos - ey * sin - s.v;
  const va = Math.hypot(af, as) || 1e-6, beta = Math.atan2(-as, -af), awa = Math.abs(beta) / RAD, df = af / va, ds = as / va, hc = Math.cos(s.heel), heel = Math.abs(s.heel) / RAD;
  s.aw = { angle: beta, speed: va };
  const q0 = 0.5 * 1.225 * va * va * hc, off = -norm(w.dir - s.psi) / RAD, side = Math.sign(beta) || 1; // off: heading, degrees off the wind, + right of it

  // orders
  for (const a of acts) {
    if (a === 'inner+' || a === 'inner-') { s.inner.want = a === 'inner+'; continue; } if (a === 'mid+' || a === 'mid-') { s.mid.want = a === 'mid+'; continue; }
    if (a === 'vang+' || a === 'vang-') { s.main.tight = a === 'vang+'; continue; } if (a === 'tie+' || a === 'tie-') { s.main.tie = a === 'tie+' && !!K.tie && s.main.sheet > 0.5; if (a === 'tie+' && !s.main.tie) say('tieNo'); continue; }
    if (a === 'pole+' || a === 'pole-') { F.high = clamp(F.high + (a === 'pole+' ? 0.12 : -0.12), 0, 1); continue; }
    if (F.jam && ['turn+', 'turn-', 'release'].includes(a)) { if (a === 'turn-') F.help ||= 0.01; else say('jam'); continue; } // a riding turn: nothing moves, until someone takes the load off it
    const now = Math.sign(s.course) || 1;
    if (a === 'tack') { s.course = -now * (kite(s.fore) ? 125 : K.up ?? 43); s.via = Math.abs(off) > 130 ? 'stern' : 'bow'; } else if (a === 'gybe') { s.course = -now * (s.fore === 'sym' ? 165 : K.deep ?? 140); s.via = 'stern'; }
    else if (a === 'up' || a === 'down') s.course = now * clamp(Math.abs(s.course) + (a === 'up' ? -5 : 5), 38, 178);
    else if (a === 'reef+') s.main.want = Math.min(2, s.main.want + 1); else if (a === 'reef-') s.main.want = Math.max(0, s.main.want - 1);
    else if (a === 'turn+') F.turns = F.turns ? Math.min(4, F.turns + 1) : 3; // three from the start (owner, 2027-01-01)
    else if (a === 'turn-') F.turns = Math.max(0, F.turns - 1);
    else if (a === 'release') { if (F.backed || F.lead !== side) { F.lead = side; F.line = 1; F.turns = 0; say('released'); } }
    else if (a === 'keep') { s.course = clamp(Math.abs(off), 38, 178) * (Math.sign(off) || 1); s.via = 'bow'; } // the player leaves the wheel: the crew holds this angle
    else if (a.startsWith('set:')) s.want = a.slice(4);
  }
  if (input.helm === 'me' && !input.steady) { const to = norm((off + s.r / RAD * 0.5) * RAD) / RAD; s.course = clamp(Math.abs(to), 38, 178) * (Math.sign(to) || 1); s.via = 'bow'; } // whoever steers sets the course: no old order may keep the boom hauled in, and a steady hand keeps it

  // change of sail: the crew takes one in and sets the other
  const [J, JQ] = K.INNER?.same ? [s.inner, K.INNER] : [s.mid, K.MID]; // the jib that can stay up
  if (JQ && J.want && s.fore === 'jib' && s.want !== 'jib' && s.set === 1) { Object.assign(J, { set: 1, line: F.line, angle: F.angle, lead: F.lead, wrong: 0 }); s.set = 0; } // the jib stays where it is and the other goes up around it
  if (s.want !== s.fore) { s.set -= dt / SAILS[s.fore].secs; if (s.set <= 0) { s.set = 0; s.fore = s.want; F.lead = F.pole = side; F.turns = holds(s.fore); F.line = Math.min(1, lineFor(s.fore, awa, s.boat) + 0.15); F.guy = guyFor(awa); F.high = highFor(awa, va); F.full = 0; F.jam = false; say('hoist'); if (JQ && s.fore === 'jib' && J.set > 0) { s.set = J.set; J.set = 0; F.line = J.line; F.lead = J.lead; } } }
  else if (s.set < 1) { s.set = Math.min(1, s.set + dt / SAILS[s.fore].secs); if (s.set === 1) say('set'); }

  // mainsail
  const flat = K.flat ? 1 - K.flat * ramp(va, 9, 14) : 1; // in a strong apparent wind the crew makes mainsail and jib flatter
  const G = s.main; if (G.want !== G.reef) { G.left = (G.left || 7) - dt; if (G.left <= 0) { G.reef += Math.sign(G.want - G.reef); G.left = 0; say('reefed'); } } else G.left = 0;
  const gybing = Math.abs(off) > 125 && ((s.via === 'stern' && Math.sign(off) !== Math.sign(s.course)) || (Math.sign(s.main.angle) !== side && s.main.angle !== 0) || (input.helm === 'me' && Math.abs(off) > 152 && s.r * Math.sign(off) > 0.03)); // the crew hauls the boom in before it crosses
  const hold = input.main === 'me', big = kite(s.fore);
  if (!hold) { // the crew: with a kite up, the vang goes first and the sheet after it (owner, 2027-01-01)
    if (K.vang && big && heel > K.vang) { G.calm = 0; if (G.tight) { G.tight = false; say('vang'); } } else if (!G.tight && (G.calm += heel < K.vang - 5 || !big ? dt : 0) > 4) G.tight = true;
    if (K.tie) G.tie = gybing ? G.held && lerp(MAIN.min, MAIN.max, G.sheet) > 30 : G.sheet > 0.6 && Math.abs(off) > (G.tie ? 138 : 146) && s.set === 1 && (G.tie || Math.abs(s.r) < 0.02); // on a run the boom is tied forward; in a gybe one eases it while the other hauls
  }
  G.vang = toward(G.vang, G.tight ? 1 : 0, 1.5 * dt, 0.4 * dt); G.rope = clamp(G.rope + (G.tie ? dt / 3 : -dt / 1.5), 0, 1);
  if (G.rope === 1 && !G.held) { G.held = true; say('tied'); } else if (!G.rope && G.held) { G.held = G.aback = false; say('untied'); }
  let mainTo = hold ? clamp(input.mainSheet, 0, 1) : gybing ? 0.1 : Math.abs(off) < 36 && s.u < 1.8 ? 0.45 : mainFor(awa, K.vang && big && G.vang > 0.3 ? 0 : heel, s.boat); if (hold && G.held && !G.aback && mainTo < G.sheet) { if (G.sheet - mainTo > 0.06) say('tieHolds'); mainTo = G.sheet; } G.sheet = toward(G.sheet, mainTo, (gybing ? (K.hand ? 0.45 : 0.26) : 0.16) * dt, 0.4 * dt);
  const lim = lerp(MAIN.min, MAIN.max, G.sheet), was = Math.sign(G.angle) || side; let rel = beta / RAD * was; if (rel < -166) rel += 360; // by the lee: holds a little before it slams
  if (G.held && rel < 0 && awa > 90 && !G.aback) { G.aback = true; say('held'); } else if (G.aback && rel > 0) G.aback = false; // the wind got behind the sail, and the preventer holds the boom
  const before = G.angle; G.angle = toward(G.angle / RAD, clamp(rel, G.held ? lim - 4 : -lim, lim) * was, (40 + va * 9) * dt) * RAD;
  if (Math.abs(G.angle) > lim * RAD) G.angle = Math.sign(G.angle) * lim * RAD;
  let jolt = 0; if (before && Math.sign(G.angle) !== Math.sign(before) && awa > 90) { s.stats.gybes++; const hard = lim > 32 && w.speed > 3; if (hard) { s.stats.slams++; jolt = Math.sign(before) * 0.16; } say(hard ? 'slam' : 'gybe'); }
  const mAtt = norm(beta - G.angle) / RAD, open = (1 - G.vang) * ramp(G.sheet, 0.2, 0.5), mf = force(q0 * MAIN.area * REEF[G.reef] * (G.left ? 0.55 : 1) * (1 - 0.3 * open) * flat, MAIN, mAtt, df, ds); // open: without the vang the top of the sail lets the wind out
  s.luff = Math.abs(mAtt) < 5 && awa < 150; s.stall = Math.abs(mAtt) > 36 && awa < 105;

  // front sail and its winch
  const d = SAILS[s.fore], mine = input.front === 'me', ideal = lineFor(s.fore, awa, s.boat);
  let fr = beta / RAD * F.lead; if (fr < -150) fr += 360; F.backed = fr < -4;
  if (!mine) { // the crew: lets go when the sail fills from the wrong side, then sheets in
    F.turns = holds(s.fore); F.jam = false; F.help = F.over = 0; F.wrong = F.backed ? F.wrong + dt : 0; if (F.wrong > 0.7) { F.lead = side; F.line = 0.9; F.wrong = 0; }
    F.line = toward(F.line, clamp(ideal + Math.max(0, heel - (K.ease ? K.ease + 4 : 23)) * (kite(s.fore) ? 0.035 : 0.012), 0, 1), 0.15 * dt, 0.5 * dt); F.guy = toward(F.guy, guyFor(awa), 0.2 * dt); F.high = toward(F.high, highFor(awa, va), 0.15 * dt);
  } else if (K.hand) { // hand over hand: a loaded sheet comes in slowly
    F.line = toward(F.line, clamp(input.sheetTo ?? F.line, 0, 1), 0.55 / (1 + F.load / 500) * dt, 0.9 * dt);
  } else {
    const guy = input.line === 'guy' && s.fore === 'sym'; if (!guy && s.fore === 'sym' && input.crewGuy) { F.guy = toward(F.guy, guyFor(awa), 0.2 * dt); F.high = toward(F.high, highFor(awa, va), 0.15 * dt); }
    if (guy) F.line = toward(F.line, ideal, 0.15 * dt, 0.5 * dt);
    const k = guy ? 'guy' : 'line', dir = guy ? -1 : 1, L = guy ? F.load * 0.8 : F.load; let move = 0; // the guy pulls the pole back: in is +
    F.over = !guy && !F.jam && F.turns > 3 && L < 250 && input.pull ? F.over + dt : 0; if (F.over > 1.2) { F.jam = true; F.over = F.help = 0; s.stats.rides++; say('ride'); } // four turns and a slack line: one climbs over the other
    if (F.jam && !guy) { if (F.help && (F.help += dt) > (L < 320 ? 0.6 : 6)) { F.jam = false; F.help = 0; F.turns = 3; say('unjam'); } else if (!F.help && (input.pull || input.ease || input.crank)) say('jam'); } // a second line to another winch takes the load
    else {
    if (!guy && L > grips(F.turns)) { move += clamp((L - grips(F.turns)) / 1500, 0.1, 0.9) * dt; s.stats.slips += dt; say('slip'); }
    if (input.pull) { if (L < 320) move -= 0.3 * dt * (1 - L / 420); else say('heavy'); }
    if (input.crank) { const turn = Math.abs(input.crank) / (2 * Math.PI) * 0.034 / (1 + L / 5000); if (F.turns >= 3 || guy) move -= turn; else { move -= turn * 0.15; s.stats.skids += dt; say('skid'); } }
    if (input.ease) move += (L > 80 ? 0.3 : 0.16) * dt;
    F[k] = clamp(F[k] + move * dir, 0, 1);
    }
  }
  // the pole changes side in a gybe; the bow crew needs four seconds
  if (s.fore === 'sym' && F.pole !== side && awa > 120) { F.poleT += dt; if (F.poleT > 4) { F.pole = F.lead = side; F.poleT = 0; say('pole'); } } else F.poleT = 0;
  const sheet = lerp(d.min, d.max, F.line), set = F.backed ? sheet : Math.min(sheet, Math.max(0, fr)); F.angle = F.lead * set * RAD;
  const fAtt = F.backed ? norm(beta - F.angle) / RAD : fr - set; F.attack = fAtt; F.luff = !F.backed && fAtt < (kite(s.fore) ? 9 : 5); F.stall = fAtt > d.opt * 1.75 && awa < d.best[1] + 10;
  F.full = clamp(F.full + (kite(s.fore) && (fAtt < 7 || awa < d.from[0]) ? -1.6 : 0.8) * dt, 0, 1);
  const pole = s.fore === 'sym' ? clamp(1.08 - Math.abs(F.guy - guyFor(awa)) * 1.3, 0.35, 1) * (1 - 0.5 * Math.max(0, Math.abs(F.high - highFor(awa, va)) - 0.12)) * (F.poleT ? 0.6 : 1) : 1;
  // the sails inside it: each fills a gap, and takes some of its wind
  let take = 0; const more = [];
  for (const [N, Q] of [[s.mid, K.MID], [s.inner, K.INNER]]) {
    if (!Q || !N.set && !N.want) continue;
    N.set = clamp(N.set + (N.want && Q.with.includes(s.fore) && (N.set > 0 || s.set === 1) ? 1 : -1) * dt / Q.secs, 0, 1);
    let g = beta / RAD * N.lead; if (g < -150) g += 360; const wrong = g < -4; N.wrong = wrong ? N.wrong + dt : 0; if (N.wrong > 0.8 || !N.set) { N.lead = side; N.line = 0.6; N.wrong = 0; }
    N.line = toward(N.line, clamp((awa - Q.opt - Q.min) / (Q.max - Q.min), 0, 1), 0.15 * dt, 0.5 * dt); const at = lerp(Q.min, Q.max, N.line), to = wrong ? at : Math.min(at, Math.max(0, g)); N.angle = N.lead * to * RAD;
    const room = N === s.inner && K.MID ? 1 - K.MID.crowd * s.mid.set : 1, kn = s.tws0 / KN, fills = N.set * room * (wrong ? 1 : ramp(awa, 12, 21)) * lerp(1, Q.hide[2], ramp(awa, Q.hide[0], Q.hide[1]));
    const f = force(q0 * Q.area * fills, Q, wrong ? norm(beta - N.angle) / RAD : Math.max(0, g - to) * N.lead, df, ds), part = N.set * room * ((Q.own?.[s.fore] ?? lerp(Q.steal[0], Q.steal[1], ramp(awa, 85, 140))) + Q.light * (1 - ramp(kn, 5, 11)) + (Q.strong ?? 0) * ramp(kn, 7, 12));
    more.push({ N, Q, f, part }); take += part;
  }
  const cover = lerp(1, d.hide[2], ramp(awa, d.hide[0], d.hide[1])) * (d.reach ? lerp(1, d.reach[2], ramp(awa, d.reach[0], d.reach[1])) * flat : 1), power = s.set * (F.backed ? 1 : ramp(awa, ...d.from)) * cover * pole * (kite(s.fore) ? F.full : 1) * (1 - take);
  const ff = force(q0 * d.area * power, d, F.backed ? fAtt : Math.max(0, fAtt) * F.lead, df, ds);
  F.load = F.luff ? ff.total * 0.1 + 25 * s.set : ff.total * 0.72 * s.set;
  F.power = power;
  const flog = kite(s.fore) ? q0 * d.area * s.set * 0.42 * ramp(awa, 30, 50) * (1 - ramp(awa, ...d.from)) * -side : 0; // carried too high, a kite pulls sideways and heels

  // hull, keel, rudder
  const hgt = waveHeight(s.tws0), chop = 1 + hgt * 0.28 * Math.max(0, Math.cos(s.psi - s.windBase)), n = Math.abs(s.u) / B.hull;
  const drag = Math.sign(s.u) * (K.resist ? K.resist(Math.abs(s.u)) : B.fric * s.u * s.u + B.wave * n ** 6) * (1 + (heel / 42) ** 2 * 0.5) * chop, grip = B.keel * (0.12 + Math.abs(s.u)) * (0.3 + 0.7 * hc);
  const alone = ff.f / (1 - take); for (const { N, f, part } of more) N.gain = f.f - alone * part; // what the boat wins or loses with each, in newtons
  for (const { f } of more) ff.f += f.f; ff.s += flog; const sum = (k) => more.reduce((n, m) => n + m.f.s * (k ? m.Q[k] : 1), 0), is = sum(), turnIn = sum('fore'), tiltIn = sum('arm');
  const drive = mf.f + ff.f - Math.abs(flog) * 0.15 + 0.61 * B.windage * af * Math.abs(af) * 0.5, push = mf.s + ff.s + is + 0.61 * B.windage * as * Math.abs(as);
  const ce = d.ce ?? B.ce ?? 7.5; // how high the sails push: heeled, this turns her into the wind
  s.grip = clamp(1 - (heel - 24) / 26, 0.1, 1); // a heeled rudder comes out of the water
  const pull = mf.s * MAIN.aft * -1 + ff.s * d.fore + turnIn - drive * ce * Math.sin(s.heel) * 0.9, bite = B.rudder / 9 * s.u * Math.abs(s.u) * s.grip; // how the sails turn her, and what a full rudder can do
  let want = clamp(input.rudder ?? 0, -1, 1); if (input.helm !== 'me' || input.steady) want = helmsman(s, off); if ((input.helm === 'me' ? input.assist : K.even) && s.u > 0.8) want = clamp(want - clamp(pull / bite, -0.9, 0.9), -1, 1);
  s.rudder = toward(s.rudder, want, 1.6 * dt);
  const yaw = B.rudder / 9 * s.rudder * s.u * Math.abs(s.u) * s.grip + mf.s * MAIN.aft * -1 + ff.s * d.fore + turnIn - drive * ce * Math.sin(s.heel) * 0.9;
  const r = s.r, lee = Math.abs(grip * s.v) * Math.abs(s.v) / Math.max(0.8, Math.abs(s.u)) * 0.5;
  s.u += ((drive - drag - lee * Math.sign(s.u) - Math.abs(s.rudder) * (B.skeg ?? 15) * s.u * Math.abs(s.u)) / B.mass + r * s.v) * dt;
  s.v += (push / B.mass - r * s.u - grip * s.v / B.mass) * dt;
  s.r += (yaw - B.yawD * r * (0.3 + Math.abs(s.u))) / B.yawI * dt;
  const phi = Math.abs(s.heel), gz = phi < 1.05 ? B.gm * Math.sin(phi) * (1 - 0.28 * phi) : Math.max(0.1, B.gm * 0.61 - (phi - 1.05) * 0.5);
  const tilt = (wave(s.x + cos * 1.6, s.y - sin * 1.6, s.t, hgt, s.windBase) - wave(s.x - cos * 1.6, s.y + sin * 1.6, s.t, hgt, s.windBase)) / 3.2, crew = B.hands * clamp(-s.heel / ((B.out ?? 10) * RAD), -1, 1);
  const arm = (mf.s * (MAIN.arm * (1 - 0.16 * open) - G.reef * 1.0) + ff.s * d.arm + tiltIn) * hc;
  s.p += (arm + crew - B.mass * 9.81 * (gz * Math.sign(s.heel) + 0.3 * tilt) - B.rollD * s.p) / B.rollI * dt + jolt; s.heel = clamp(s.heel + s.p * dt, -1.25, 1.25);

  // move
  const hd = Math.sign(off); s.psi = norm(s.psi + s.r * dt); s.x += (s.u * Math.sin(s.psi) + s.v * Math.cos(s.psi)) * dt; s.y += (s.u * Math.cos(s.psi) - s.v * Math.sin(s.psi)) * dt;
  s.twa = norm(w.dir - s.psi); const now = -Math.sign(s.twa);
  if (now && hd && now !== hd && Math.abs(s.twa) < Math.PI / 2) { s.stats.tacks++; say('tack'); s.pending = { kind: 'tack', t: 0 }; }
  if (now && hd && now !== hd && Math.abs(s.twa) > Math.PI / 2) s.pending = { kind: 'gybe', t: 0 };
  const st = s.stats, kn = s.u / KN, tw = Math.abs(s.twa) / RAD; st.dist += Math.abs(s.u) * dt; st.top = Math.max(st.top, kn); st.maxHeel = Math.max(st.maxHeel, heel); if (heel > 27) st.high += dt; if (w.speed / KN > d.limit * 1.15 && s.set > 0.5) st.over += dt;
  s.fight = s.rudder * hd > 0.9 && s.r * hd < 0.01 && heel > 17 && (kite(s.fore) || heel > 30) && s.set > 0.5 ? s.fight + dt : 0; // helm hard over and she still turns up into the wind
  if (!s.broach && s.fight > 0.8) { s.broach = true; st.broaches++; say('broach'); } else if (s.broach && heel < 18 && s.fight === 0) { s.broach = false; say('back'); }
  const far = Math.hypot(s.x, s.y); s.out = far > BAY; if (far > BAY + 50) { const k = (BAY + 50) / far; s.x *= k; s.y *= k; }

  // missions: what the player must see happen, not how
  const pulls = !F.backed && !F.luff && !F.stall && s.set > 0.95 && F.power > 0.5 && Math.abs(F.line - ideal) < 0.16;
  if (s.pending) { s.pending = { ...s.pending, t: s.pending.t + dt, ok: pulls && (s.pending.kind === 'tack' ? tw < 60 : tw > 90) ? (s.pending.ok ?? 0) + dt : 0 };
    if (s.pending.ok > 1.5) { const good = (s.mission === 'tack' && s.pending.kind === 'tack') || (s.mission === 'asym' && s.pending.kind === 'gybe' && s.fore === 'asym'); if (good) s.progress++; say(good ? 'clean' : 'trimmed'); s.pending = null; } else if (s.pending.t > 60) s.pending = null; }
  if (s.mission === 'reef' && s.tws0 > 17 * KN && heel < 25 && kn > 4) s.progress += dt;
  if (s.mission === 'light' && kn > LIGHT) s.progress += dt;
  if (s.mission === 'plane' && kn > K.plane && kite(s.fore) && !s.broach) s.progress += dt;
  if (s.mission === 'sym' && s.fore === 'sym' && s.set === 1 && F.full > 0.9 && tw > 145) s.progress += dt;
  if (s.mission === 'broach') {
    const hot = s.gusts.find((g) => Math.hypot(g.x - s.x, g.y - s.y) < g.r * 0.9);
    if (s.passing) { s.passing = { ...s.passing, t: s.passing.t + dt, bad: s.passing.bad || s.broach || heel > 25 || F.full < 0.4 || !kite(s.fore) }; if (!s.gusts.some((g) => g.id === s.passing.id && Math.hypot(g.x - s.x, g.y - s.y) < g.r)) { if (s.passing.t > 3) { if (!s.passing.bad) s.progress++; say(s.passing.bad ? 'gustMiss' : 'gustOk'); } s.passing = null; } } else if (hot) s.passing = { id: hot.id, t: 0, bad: false };
  }
  const mark = M.marks[s.next]; if (mark && Math.hypot(mark[0] - s.x, mark[1] - s.y) < MARK_R) { s.next++; s.progress++; say('mark'); }
  if (M.goal && s.progress >= M.goal) { s.done = true; say('done'); }
  return s;
}

/** The crew's helmsman keeps an angle to the wind, and turns through the side that was ordered. */
export function helmsman(s, off) {
  const want = Math.abs(s.course) < 52 && s.u < Math.min(2, s.tws0 * 0.42) ? Math.sign(s.course) * 54 : s.course, cross = Math.sign(off) !== Math.sign(want) && Math.abs(Math.abs(off) - Math.abs(want)) < 175;
  let e; if (cross && s.via === 'bow' && Math.abs(off) < 150) e = -Math.sign(off) * 60; else if (cross && s.via === 'stern' && Math.abs(off) > 5) e = Math.abs(off) < 164 || s.main.sheet < 0.33 ? Math.sign(off) * 20 : norm((Math.sign(off) * 168 - off) * RAD) / RAD; else e = norm((want - off) * RAD) / RAD;
  return clamp(e * 0.075 - s.r * (BOATS[s.boat].B.turn ?? 3.4), -1, 1) * (s.u < -0.05 ? -1 : 1);
}
/** What an experienced crew would set for this angle and wind (true wind, degrees and knots). */
export const sailFor = (twa, kn, boat = 'cruiser') => BOATS[boat].sailFor ? BOATS[boat].sailFor(twa, kn) : twa < 62 || kn > 21 ? 'jib' : twa < (kn < 8 ? 112 : 98) ? (kn < 14 ? 'code0' : 'jib') : twa < 152 ? (kn < 18 ? 'asym' : 'jib') : kn < 18 ? 'sym' : 'jib';
