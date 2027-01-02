// Sails a mission with the player's own three controls. Used by «Δείξε μου» and by the checks.
import { MISSIONS, HIKE, TICK, norm, clamp, idealSheet, leeward } from './sim.js';
const D = 180 / Math.PI;
export const lee = (s) => leeward(s) * D; // heel away from the wind
const GENTLE = 0.6; // the demonstration never needs all the tiller
export const steer = (s, h) => clamp(norm(h / D - s.psi) * 2.4 - s.r * 0.9, -1, 1) * (s.u < -0.05 ? -1 : 1); // drifting back, the rudder works the other way
/** Dark water upwind, close enough to act on. */
export const gustComing = (s, near = 24) => s.gusts.find((g) => g.k > 0.33 && Math.hypot(g.x - s.x, g.y - s.y) < g.r + near && (g.x - s.x) * Math.sin(s.windBase) + (g.y - s.y) * Math.cos(s.windBase) > g.r * 0.6);
export const gustAhead = (s, near) => !!gustComing(s, near);
/** Gusts of each demonstration, picked so that it is short and shows what the mission teaches. */
export const SHOW_SEED = { flat: 5, gusts: 2, upwind: 8, lap: 12 };

/** The next input. `was` is the previous one (null at first); the hands move no faster than a person's. */
export function pilot(s, was) {
  const p = was ?? { tack: Math.sign(norm(s.psi - s.wind.dir)) || 1, sheet: 0.42, hike: 1, held: 9, need: 0.6 };
  const m = MISSIONS[s.mission].marks[s.next], wind = s.wind.dir * D, from = (h) => norm(h / D - s.wind.dir) * D; // degrees off the wind, right is positive
  let tack = p.tack, h;
  if (m) {
    const b = Math.atan2(m[0] - s.x, m[1] - s.y) * D, off = from(b);
    if (Math.abs(off) < 50) { // straight upwind is not possible: zigzag
      if (Math.abs(off) > 44) tack = Math.sign(off);
      if (tack * (s.x - m[0]) > 32) tack = -tack;
      h = wind + tack * 50;
    } else h = b;
  } else h = Math.abs(s.x) > 100 ? (s.x > 0 ? 270 : 90) : Math.sin(s.psi) >= 0 ? 90 : 270;
  const now = from(s.psi * D), then = from(h), crossing = now * then < 0 && Math.abs(now) < 46; // weight comes in for the turn
  if (now * then < 0 && Math.abs(then) > 60) h = wind + Math.sign(then) * 55; // to the other side always through the wind, never with a gybe
  // weight follows the pull of the sail, not the lean: a sailor who waits for the lean is always late. Out first, sheet after: the sail stays full longer
  const need = p.need + (clamp(s.need, -0.5, 2) - p.need) * TICK / 0.35, l = lee(s), rate = -s.p * Math.sign(s.twa || 1) * D;
  const feel = need + (gustAhead(s, 6) ? 0.2 : 0), up = HIKE[p.hike + 1], down = HIKE[p.hike - 1], at = HIKE[p.hike];
  const hike = crossing ? 0 : p.held < 0.7 ? p.hike : up && feel > (at + up) / 2 - 0.05 ? p.hike + 1 : down !== undefined && feel < (at + down) / 2 - 0.12 ? p.hike - 1 : p.hike;
  const to = clamp(idealSheet(s) + clamp((l - 10) * 0.014 + rate * 0.007, 0, 0.4), 0, 1); // the sheet does the rest, early
  return { rudder: clamp(steer(s, h), -GENTLE, GENTLE), sheet: p.sheet + clamp(to - p.sheet, -0.45 * TICK, 1.2 * TICK), hike, held: crossing || hike === p.hike ? p.held + TICK : 0, need, tack };
}
