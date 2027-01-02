// The exercises of the five wind lessons. Pure logic: no screen, no clock, no chance.
// The sail physics are the app's own (src/games/wind/physics.ts). The wind blows from the top (0°) unless said.
import { NO_GO, clamp, drive, idealBoom, norm, sailState } from '../../../src/games/wind/physics.ts';
export { NO_GO, clamp, idealBoom, norm, sailState };

const TURN = 75, SHEET = 45, HOLD = 1.2;

/* ---------- W1: an arrow and three signs ---------- */
// `to` is the way a sign streams. `odd` marks the sign that tells something else.
const SIGNS = {
  kids: { wind: 0, at: 60, signs: [['flag', 180], ['water', 180], ['feel', 180]] },
  teens: { wind: 180, at: 150, signs: [['flag', 50, 1], ['water', 0], ['feel', 0]] },
  adults: { wind: 45, at: 75, signs: [['flag', 225], ['water', 225], ['vane', 190, 1]] },
};
export const SIGN_RANGE = 22.5;
export function arrow(band) {
  const { wind, at, signs } = SIGNS[band];
  return { wind, at, done: false, signs: signs.map(([id, to, odd]) => ({ id, to, odd: !!odd })) };
}
export const agrees = (s, sign) => Math.abs(norm(s.at - sign.to)) <= SIGN_RANGE;
/** Called when a turn is over (a button, or the slider let go), so passing by never counts. */
export function settle(s) {
  if (!s.done && s.signs.every((x) => x.odd || agrees(s, x))) {
    s.at = (s.wind + 180) % 360;
    s.done = true;
  }
  return s;
}

/* ---------- W2 and W3 for adults: a full circle ---------- */
export const point = (twa) => (twa < NO_GO ? 'zone' : twa < 67.5 ? 'close' : twa < 112.5 ? 'beam' : twa < 157.5 ? 'broad' : 'run');
/** Wind from the right of the boat: starboard tack. Dead downwind the boom decides, so the last side stays. */
export const tackOf = (h, last) => { const a = norm(h); return a === 0 || Math.abs(a) === 180 ? last : a < 0 ? 'starboard' : 'port'; };
export function circle() { return { h: 90, seen: new Set(), done: false }; }
export function turnCircle(s, to) {
  const from = s.h, d = norm(to - from), n = Math.max(1, Math.ceil(Math.abs(d) / 15));
  for (let i = 0; i <= n; i++) s.seen.add(Math.floor((((from + (d * i) / n) % 360) + 360) % 360 / 15));
  s.h = ((to % 360) + 360) % 360;
  const inside = [...s.seen].filter((i) => Math.abs(norm(i * 15 + 7.5)) < NO_GO).length;
  s.done ||= inside >= 4 && s.seen.size - inside >= 6;
  return s;
}
export function sides() { return { h: 90, side: 'port', seen: new Set(['port beam']), done: false }; }
export function turnSides(s, to) {
  const from = s.h, d = norm(to - from), n = Math.max(1, Math.ceil(Math.abs(d) / 5));
  for (let i = 1; i <= n; i++) {
    const h = from + (d * i) / n, p = point(Math.abs(norm(h)));
    s.side = tackOf(h, s.side);
    if (p !== 'zone') s.seen.add(`${s.side} ${p}`);
  }
  s.h = ((to % 360) + 360) % 360;
  s.done ||= s.seen.size === 8;
  return s;
}

/* ---------- W3: harbours ---------- */
export const HARBOURS = {
  kids: [{ id: 'lighthouse', at: 50 }, { id: 'rock', at: -90 }, { id: 'pier', at: 180 }],
  teens: [{ id: 'lighthouse', at: 50 }, { id: 'rock', at: -90 }, { id: 'mill', at: 135 }, { id: 'pier', at: 180 }],
};
export function harbours(band) { return { list: HARBOURS[band], h: 0, going: null, p: 0, at: null, seen: new Set(), say: null, done: false }; }
export function turnTo(s, to) { if (s.going) return s; s.h = norm(to); s.at = null; s.p = 0; s.say = Math.abs(s.h) < NO_GO ? 'zone' : null; return s; }
export function go(s) {
  if (s.going) return s;
  const target = s.list.find((x) => Math.abs(norm(s.h - x.at)) <= 12);
  if (!target) s.say = Math.abs(norm(s.h)) < NO_GO ? 'zone' : 'off';
  else { s.h = norm(target.at); s.going = target; s.p = 0; s.say = null; }
  return s;
}
export function sail(s, dt) {
  if (!s.going) return s;
  s.p = Math.min(1, s.p + dt / 1.6);
  if (s.p === 1) {
    s.at = s.going; s.going = null; s.seen.add(s.at.id); s.say = point(Math.abs(s.at.at));
    s.done = s.seen.size === s.list.length;
  }
  return s;
}

/* ---------- W4: trim, then stop from a run ---------- */
export function trim() { return { h: 90, boom: 18, speed: 0.35, luffed: false, hold: 0, done: false }; }
export function stepTrim(s, dt, sheet) {
  s.boom = clamp(s.boom + sheet * SHEET * dt, 8, 85);
  s.speed += (drive(s.h, s.boom) - s.speed) * dt;
  const state = sailState(s.h, s.boom);
  s.luffed ||= state === 'luff';
  s.hold = s.luffed && !sheet && state === 'good' ? s.hold + dt : 0;
  s.done ||= s.hold > HOLD;
  return s;
}
export const trimSay = (s) => ({ good: 'right', luff: 'luffing', tight: 'tight' })[sailState(s.h, s.boom)];

export function stop() { return { h: 172, boom: 82, speed: 0.75, way: 0, eased: false, done: false }; }
export function stepStop(s, dt, steer, sheet) {
  s.h = clamp(s.h + steer * 50 * clamp(s.speed / 0.35, 0, 1) * dt, 20, 179);
  s.boom = clamp(s.boom + sheet * SHEET * dt, 8, 85);
  const target = drive(s.h, s.boom);
  s.speed += (target - s.speed) * (target > s.speed ? 1 : 0.7) * dt;
  s.way += s.speed * dt;
  if (sheet > 0 && s.h > 120) s.eased = true;
  if (s.h <= 120) s.eased = false;
  // Stopped the right way: outside the no-go zone, with a sail that has let the wind go.
  s.done ||= s.h >= NO_GO && s.speed < 0.12 && sailState(s.h, s.boom) === 'luff';
  return s;
}
export const stopSay = (s) => (s.h < NO_GO ? 'zone' : s.eased ? 'pushing' : sailState(s.h, s.boom) === 'luff' ? 'slowing' : null);

/* ---------- W5, third: before the gybe ---------- */
// Telling the others comes first. Sheet and ducking may come in either order: the coach decides if one is better.
export function calls() { const s = new Set(); s.swing = 0; s.say = null; return s; }
export function call(s, k) { s.say = k !== 'shout' && !s.has('shout') ? 'first' : null; if (!s.say) s.add(k); return s; }

/* ---------- W5: upwind, and the two manoeuvres ---------- */
export const CHART = { w: 360, h: 340, buoy: [180, 52], start: [180, 304, 60], speed: 62, near: 26 };
export function upwind() {
  const [x, y, h] = CHART.start;
  return { x, y, h, speed: 0.45, side: h, track: [[x, y]], stuck: 0, tacks: 0, note: 0, edge: false, done: false };
}
export function stepUpwind(s, dt, steer) {
  if (s.done) return s;
  s.h = norm(s.h + steer * TURN * clamp(s.speed / 0.35, 0, 1) * dt);
  const twa = Math.abs(s.h);
  if (s.h && Math.sign(s.h) !== Math.sign(s.side) && Math.abs(s.side) < 90) { s.tacks++; s.note = 2; }
  if (s.h) s.side = s.h;
  s.note = Math.max(0, s.note - dt);
  const target = drive(twa, idealBoom(twa));
  s.speed += (target - s.speed) * (target > s.speed ? 1 : twa < NO_GO ? 0.45 : 0.7) * dt;
  if (s.speed < 0.015) s.speed = 0;
  const r = (s.h * Math.PI) / 180, v = s.speed * CHART.speed * dt;
  const x = s.x + Math.sin(r) * v, y = s.y - Math.cos(r) * v;
  // The edge holds the boat where it is. Sliding along it would carry a boat straight into the wind.
  s.edge = x < 16 || x > CHART.w - 16 || y < 24 || y > CHART.h - 16;
  if (s.edge) s.speed = Math.min(s.speed, 0.35); else { s.x = x; s.y = y; }
  s.stuck = twa < NO_GO && s.speed < 0.08 ? s.stuck + dt : 0;
  const last = s.track.at(-1);
  if (Math.hypot(s.x - last[0], s.y - last[1]) > 5) s.track.push([s.x, s.y]);
  s.done = Math.hypot(s.x - CHART.buoy[0], s.y - CHART.buoy[1]) < CHART.near;
  return s;
}
export function unstick(s) { const side = Math.sign(s.side) || 1; s.h = s.side = side * 62; s.speed = 0.15; s.stuck = 0; return s; }
const bearing = (s) => norm((Math.atan2(CHART.buoy[0] - s.x, s.y - CHART.buoy[1]) * 180) / Math.PI);
export const upwindSay = (s) =>
  s.stuck > HOLD ? 'stuck' : s.note > 0 ? 'tack' : s.edge ? 'edge' : Math.abs(s.h) < NO_GO ? 'zone' : Math.abs(bearing(s)) < NO_GO - 3 ? 'straight' : null;

/** One manoeuvre from 0 to 1: heading, sail angle on screen, and the way sailed. */
export function manoeuvre(kind, p) {
  const e = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2, from = kind === 'tack' ? 50 : 135;
  const h = kind === 'tack' ? from - 2 * from * e : from + (360 - 2 * from) * e;
  const twa = Math.abs(norm(h)), s = norm(h) < 0 || h > 180 ? -1 : 1;
  // Tack: the sail empties and drifts over. Gybe: the boom stays out until the stern is through, then flies.
  const open = kind === 'tack' ? Math.min(idealBoom(twa), twa) : idealBoom(twa);
  const fly = clamp((p - 0.47) / 0.06, 0, 1);
  return { h, boom: kind === 'tack' ? -s * open : -open + 2 * open * fly, flap: kind === 'tack' && twa < NO_GO };
}
export function path(kind, n = 40) {
  let x = 0, y = 0;
  const all = [];
  for (let i = 0; i <= n; i++) {
    const m = manoeuvre(kind, i / n), r = (m.h * Math.PI) / 180;
    all.push([x, y]); x += Math.sin(r) * 5; y -= Math.cos(r) * 5;
  }
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return all.map(([a, b]) => [a - cx, b - cy]);
}

/* ---------- «Show me»: plays an exercise once ---------- */
export const pilot = {
  trim: (s) => ({ sheet: !s.luffed ? 1 : sailState(s.h, s.boom) === 'luff' || s.boom > 50 ? -1 : 0 }),
  stop: (s) => ({ steer: s.h > 88 ? -0.6 : 0, sheet: s.h > 100 ? 0 : 1 }),
  upwind: (s) => {
    if (s.stuck > HOLD) return { unstick: true };
    const b = bearing(s), other = -Math.sign(s.side) * 52, lay = Math.abs(norm(b - other)) < 6 || Math.sign(b) === Math.sign(other) && Math.abs(b) >= 50;
    if (s.goal === undefined) s.goal = Math.sign(s.side) * 52;
    if (Math.sign(s.goal) === Math.sign(s.side) && (lay || Math.abs(s.x - 180) > 95 && Math.sign(s.x - 180) === Math.sign(s.side))) s.goal = -s.goal;
    const aim = Math.abs(b) >= 48 && Math.sign(b) === Math.sign(s.goal) ? b : s.goal;
    return { steer: clamp(norm(aim - s.h) / 8, -1, 1) };
  },
};
