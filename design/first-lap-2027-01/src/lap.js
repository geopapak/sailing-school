// One lap: up to the mark, around it, back through the line. Pure and deterministic, on top of the approved dinghy.
// World: x east, y north, metres. The wind comes from the north.
import { create, step, upright, TICK, KN, HIKE, GUSTS, MISSIONS, norm, clamp, idealSheet } from '../../simulator-2026-12/src/sim.js';
import { NEAR, LOOSE } from '../../simulator-2026-12/src/sim.js';
import { steer, lee, gustAhead, gustComing } from '../../simulator-2026-12/src/pilot.js';
export { TICK, KN, NEAR, LOOSE, norm, clamp, idealSheet, steer, lee, gustAhead, gustComing };
const RAD = Math.PI / 180, D = 180 / Math.PI;
MISSIONS.round = { start: [0, 0, 0], marks: [], goal: 0 };

/** Three winds. Each is the same every time and for everyone, and the mark is as far as makes a lap of 60–90 seconds. */
export const WINDS = {
  soft: { kn: 7, leg: 45, seed: 21, demo: 78.1 }, mid: { kn: 10, leg: 60, seed: 34, demo: 71.8 }, hard: { kn: 13, leg: 70, seed: 55, demo: 74.8 }, // demo: seconds of «Δείξε μου», kept right by a check
};
export const LINE = 18; // half the start line: nine boat lengths in all, for beginners
const FROM = [11, -48 * RAD]; // where on the line, and the heading: close to the wind, which comes from the right
const DOWN = 6; // seconds a capsized boat needs to come up again; the clock runs
const TOP = 155, SPAN = 225; // the strip of water the gusts cross, from above the mark to below the line

const rand = (...n) => { let h = 2166136261; for (const k of n) { h = Math.imul(h ^ (k + 1013), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; } return (h >>> 0) / 4294967296; };
const mix = (a, b, k) => a + (b - a) * k;
/** The gusts at a moment. They belong to the map, not to the boat: two boats on two sides meet the same wind. */
export function gustsAt({ kn, seed }, t) {
  return Array.from({ length: GUSTS }, (_, i) => {
    const gone = (i + rand(seed, i) * 0.7) / GUSTS * SPAN + kn * KN * 0.8 * t, n = Math.floor(gone / SPAN), at = gone - n * SPAN, r = (k) => rand(seed, i, n, k);
    return { id: n * GUSTS + i, x: mix(-52, 52, r(0)), y: TOP - at, r: mix(17, 30, r(1)), k: mix(0.28, 0.6, r(2)) * clamp(Math.min(at, SPAN - at) / 18, 0, 1), turn: mix(-13, 13, r(3)) * RAD };
  });
}

/** The boat at the gun: sailing at its own speed, close to the wind, on the line. */
function atGun(c) {
  let s = create({ mission: 'round', wind: c.kn, gusty: 0, seed: 1 });
  s.psi = FROM[1]; s.side = 1; s.boom = Math.abs(s.boom); s.crew = Math.abs(s.crew);
  for (let i = 0; i < 900; i++) s = step(s, { rudder: steer(s, FROM[1] * D), sheet: 0, hike: 0, autoSheet: true, autoHike: true });
  return { ...s, x: FROM[0], y: 0, t: 0, gusty: 1, events: [], gusts: gustsAt(c, 0), stats: { maxHeel: 0, irons: 0, tacks: 0, gybes: 0, slams: 0, luff: 0, stall: 0, dist: 0, top: 0 } };
}

export function start(wind) {
  const c = WINDS[wind], s = atGun(c);
  return { wind, c, s, n: 0, time: 0, leg: 0, up: 0, done: false, down: 0, flips: 0, p: 0, high: 0, rungs: [0], track: [sample(s)], events: [] };
}
/** Before the gun the boat glides to the line, so that it crosses it at zero. `t` is below zero. */
export function gliding(L, t) {
  const { s } = L, vx = s.u * Math.sin(s.psi) + s.v * Math.cos(s.psi), vy = s.u * Math.cos(s.psi) - s.v * Math.sin(s.psi);
  return { ...s, t, x: s.x + vx * t, y: s.y + vy * t, gusts: gustsAt(L.c, t) };
}

const r3 = (n) => Math.round(n * 1000) / 1000;
const sample = (s) => [r3(s.x), r3(s.y), r3(s.psi), r3(s.heel), r3(s.boom), r3(s.crew), r3(s.alpha)];
const EVERY = 6; // ticks between two samples of the shadow

/** One tick. The input is the one of the simulator. */
export function tick(L, input) {
  if (L.done) return L;
  const n = L.n + 1, t = n * TICK, out = { ...L, n, time: t, events: [] }, was = L.s;
  let s;
  if (was.capsized) {
    out.down = L.down + TICK; s = { ...was, t, events: [], gusts: gustsAt(L.c, t) };
    if (out.down >= DOWN) { s = { ...upright(s), t }; out.down = 0; out.events.push('righted'); }
  } else {
    s = step({ ...was, t: L.n * TICK, gusts: gustsAt(L.c, L.n * TICK) }, input);
    s = { ...s, t, gusts: gustsAt(L.c, t) };
    out.events.push(...s.events); if (s.capsized) { out.flips = L.flips + 1; out.fell = s.fell; }
  }
  out.s = s;
  const { leg } = L.c, at = (a, b) => (L.n + a / (a - b)) * TICK; // the moment between two ticks
  if (L.leg === 0) {
    out.high = Math.max(L.high, s.y);
    if (s.y > leg && was.x && Math.sign(s.x) !== Math.sign(was.x)) { out.leg = 1; out.up = at(was.x, s.x); out.events.push('round'); climb(out, leg, out.up); } else climb(out, Math.min(s.y, leg - 0.01), t);
  } else {
    out.high = Math.max(L.high, s.y);
    climb(out, leg + clamp(leg - s.y, 0, leg - 0.01), t);
    if (was.y > 0 && s.y <= 0) {
      if (Math.abs(s.x) <= LINE) { out.done = true; out.time = at(was.y, s.y); climb(out, leg * 2, out.time); out.events.push('done'); } else out.events.push('wide');
    }
  }
  if (n % EVERY === 0 || out.done) out.track = [...L.track, sample(s)];
  return out;
}
/** Progress like the rungs of a ladder: metres gained to windward on the way up, and to leeward on the way down. */
function climb(L, p, t) {
  if (p <= L.p) return;
  L.p = p; if (Math.floor(p) >= L.rungs.length) { L.rungs = [...L.rungs]; while (L.rungs.length <= Math.floor(p)) L.rungs.push(Math.round(t * 1000) / 1000); }
}
/** What is kept of a finished lap: positions, not inputs, until we know that two phones compute the same. */
export const keep = (L) => ({ wind: L.wind, time: L.time, up: L.up, rungs: L.rungs, track: L.track, tacks: L.s.stats.tacks });
/** Seconds behind the shadow (above zero) or ahead of it, at the same rung. */
export function gap(L, ghost) {
  const i = Math.floor(L.p), a = ghost.rungs[i], b = ghost.rungs[i + 1];
  if (a === undefined || L.p < 2) return 0;
  return L.time - (b === undefined ? a : a + (b - a) * (L.p - i));
}
/** The shadow at a moment. After its finish it waits at its last place. */
export function ghostAt(ghost, t) {
  const f = clamp(t / (EVERY * TICK), 0, ghost.track.length - 1), i = Math.floor(f), a = ghost.track[i], b = ghost.track[Math.min(i + 1, ghost.track.length - 1)], k = f - i;
  const v = (n) => a[n] + (b[n] - a[n]) * k;
  return { x: v(0), y: v(1), psi: a[2] + norm(b[2] - a[2]) * k, heel: v(3), boom: v(4), crew: v(5), alpha: v(6), over: t > ghost.time };
}

/** What cost the most, from what was measured. */
export function lesson(L) {
  const st = L.s.stats, time = Math.max(10, L.time);
  if (L.flips) return L.fell === 'slam' || L.fell === 'windward' ? L.fell : 'flip'; if (st.slams) return 'slam'; if (st.irons > 3) return 'irons'; if (L.high - L.c.leg > 16) return 'over';
  if (st.maxHeel * D > 27) return 'heel'; if (st.luff / time > 0.2) return 'luff'; if (st.stall / time > 0.2) return 'stall'; return 'good';
}

/** The player's own controls in the hands of the game: «Δείξε μου», the picture behind the menu, and the checks. */
export function pilot(L, was) {
  const { s, c } = L, p = was ?? { tack: -1, sheet: idealSheet(s), hike: 1, held: 9, need: 0.6 };
  const now = norm(s.psi - s.wind.dir) * D, wind = s.wind.dir * D; let tack = p.tack, h;
  if (L.leg === 0) { // sail past the mark on its right or left, a boat's width away, then around
    const tx = tack < 0 ? 2.5 : -2.5, off = norm(Math.atan2(tx - s.x, c.leg + 4 - s.y) - s.wind.dir) * D;
    if (tack < 0 ? off > 55 : off < -55) tack = -tack; else if (tack * s.x > 24) tack = -tack; // the mark is abeam, or the side is far enough
    h = s.y > c.leg + 1.5 && Math.abs(s.x) < 9 ? wind + tack * 75 : wind + tack * 52;
  } else {
    h = Math.atan2(clamp(s.x, -9, 9) - s.x, -8 - s.y) * D; const then = norm(h / D - s.wind.dir) * D;
    if (now * then < 0 && Math.abs(then) < 169) h = wind + Math.sign(now) * 178; // straight downwind on this side: no gybe
  }
  const crossing = now * norm(h / D - s.wind.dir) < 0 && Math.abs(now) < 46;
  const need = p.need + (clamp(s.need, -0.5, 2) - p.need) * TICK / 0.35, l = lee(s), rate = -s.p * Math.sign(s.twa || 1) * D;
  const feel = need + (gustAhead(s, 6) ? 0.2 : 0), up = HIKE[p.hike + 1], low = HIKE[p.hike - 1], at = HIKE[p.hike];
  const hike = crossing ? 0 : p.held < 0.7 ? p.hike : up && feel > (at + up) / 2 - 0.05 ? p.hike + 1 : low !== undefined && feel < (at + low) / 2 - 0.12 ? p.hike - 1 : p.hike;
  const to = clamp(idealSheet(s) + clamp((l - 10) * 0.014 + rate * 0.007, 0, 0.4), 0, 1);
  return { rudder: clamp(steer(s, h), -0.6, 0.6), sheet: p.sheet + clamp(to - p.sheet, -0.45 * TICK, 1.2 * TICK), hike, held: crossing || hike === p.hike ? p.held + TICK : 0, need, tack };
}
