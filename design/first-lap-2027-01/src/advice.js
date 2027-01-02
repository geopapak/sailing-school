// What to say on the water. Pure, so that a check can play somebody who does only what is said: see advice.check.mjs.
import { norm, lee, idealSheet, gustComing, NEAR, LOOSE } from './lap.js';

const D = 180 / Math.PI, OUT = 41, FREE = 43; // degrees from the wind: the sail fills after a tack, and the boat is out of the dead zone
export const calmMind = { turn: 0, stuck: 0, until: 0, last: '' };
/** Where the yellow mark of the sheet stands. Stuck head to wind: eased, or the boat never gets going (a third out can still hang near the edge). In a strong gust the simulator eases it by the heel. */
export const markAt = (s, mind) => Math.min(1, mind?.stuck ? 0.5 : idealSheet(s));
/**
 * `mind` is what was going on a tick before. Gives [the key of the words, the new mind]. A key ends in R or L where the words name a side.
 * `rudder` is where the boat is being steered, above zero to the right; `hike` the place of the weight, or null when the boat takes care of it.
 */
export function advice(L, mind, rudder, hike = null) {
  const s = L.s, t = L.time, twa = norm(s.wind.dir - s.psi) * D, a = Math.abs(twa), m = { ...mind }, leg = L.c.leg, side = (right) => (right ? 'R' : 'L');
  const give = (key) => { m.last = key; return [key, m]; };
  if (s.capsized) { m.turn = m.stuck = 0; return give(''); }
  if (s.out) return give('out');
  // stuck head to wind: hold the tiller over until the bow is well out, then straighten
  if (s.irons > 1.2 && !m.stuck) { m.stuck = 1; m.turn = 0; m.to = twa > 0 ? 1 : -1; } // the way back turns the other way: tiller towards the wind
  if (m.stuck) { if (a < FREE && s.u < 1.2) return give('stuck' + side(m.to > 0)); m.stuck = 0; m.go = t + 2.5; }
  if (t < (m.go ?? 0)) return give('go');
  // through the wind: keep turning until the sail fills on the other side
  if (L.events.includes('tack')) m.turn = t;
  if (m.turn) { if (a < OUT && t - m.turn < 6) return give('hold'); m.turn = 0; m.straight = t + 1.8; }
  if (t < (m.straight ?? 0)) return give('straight');
  if (lee(s) > (m.last === 'heel' ? 18 : 24)) return give('heel'); // said until the boat is flatter, so that there is time to read it
  if (lee(s) < (m.last === 'windward' ? -7 : -13)) return give('windward'); // leaning towards the wind: easing would make it worse
  if (hike !== null && hike < 2 && lee(s) > (m.last === 'sit' ? 8 : 13)) return give('sit');
  const into = rudder * twa > 0 && Math.abs(rudder) > 0.4 && s.u > 0.5; // turning into the wind with half the tiller or more: on purpose
  if (into && t < (m.told ?? 0)) return give('hold');
  if (!L.leg) {
    const to = norm(s.wind.dir - Math.atan2(-s.x, leg + 3 - s.y)) * D; // the mark, from the wind
    if (s.y > leg - 6 && Math.abs(s.x) < 14) return give('turn');
    if (twa * to < 0 && Math.abs(to) > 54) { m.told = t + 6; return give((s.u > 1.2 ? 'tack' : 'speed') + side(twa > 0)); }
    if (s.y > leg - 2 && a < Math.abs(to) - 15) return give('turn'); // too high already: down to the mark
    if (a > (m.last.startsWith('closer') ? 58 : 68)) return give('closer' + side(twa > 0));
    if (into) return give('');
    if (a < (m.last.startsWith('noGo') ? 47 : 41)) return give('noGo' + side(twa < 0)); // said until there is speed again, not until the limit
  } else if (a < 36) return give('noGo' + side(twa < 0));
  // almost dead downwind the boom may come over by itself: once on the way back
  if (L.leg && a > 160 && s.sheet > LOOSE && !m.boom) m.boom = t; if (L.leg && m.boom && t - m.boom < 5) return give('boom');
  const g = gustComing(s); if (g && g.id !== m.gust) { m.gust = g.id; m.seen = t; } if (g && t - m.seen < 4) return give(hike === null ? 'gustAuto' : 'gust'); // each gust once
  if (s.luff && s.off > NEAR) return give('luff'); if (s.stall && s.off < -NEAR) return give('stall'); if (a > 115 && s.off < -NEAR) return give('open');
  return give(s.u > 1.2 && Math.abs(s.off) <= NEAR ? 'good' : '');
}
