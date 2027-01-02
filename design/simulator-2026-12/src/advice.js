// What to say on the water, as a pure function, so that it can be checked without a screen.
import { norm, leeward, NEAR, LOOSE } from './sim.js';
import { gustComing } from './pilot.js';

const D = 180 / Math.PI;
export const calmMind = { key: '', turn: -99, boom: -99, free: true, gust: -1, seen: -99 };
/**
 * `mind` is what was going on a tick before. Gives [the key of the words in SAY, the new mind].
 * Order of the review: edge of the bay, stuck, lean, boom downwind, gust, and then the rest.
 * The edge, being stuck and the boom are said to everybody, the others only with the hints on.
 */
export function advice(s, mind, { rudder = 0, hints = true, autoHike = false, autoSheet = false } = {}) {
  const m = { ...mind }, give = (key) => { m.key = key; return [key, m]; }, was = (key) => mind.key.startsWith(key);
  const twa = norm(s.wind.dir - s.psi) * D, off = Math.abs(twa), lean = leeward(s) * D, auto = autoHike ? 'Auto' : '';
  if (s.events.includes('tack')) m.turn = s.t;
  if (s.out) return give('out');
  // a slow boat that still answers the tiller is turning, not stuck
  const round = rudder * s.r > 0 && Math.abs(s.r) * D > 4 && s.u > 0.1, into = rudder * twa > 0.25 || s.r * twa > 0 && Math.abs(s.r) * D > 8;
  if (s.stuck && !round) { m.turn = -99; return give('irons'); }
  if (hints && lean > (was('heel') ? 17 : 24)) return give('heel' + auto);
  if (hints && lean < (was('windward') ? -8 : -13)) return give('windward' + auto); // easing and hanging out would make this lean worse
  // through the wind: turn on until the sail fills on the other side
  if (s.t - m.turn < (round ? 12 : 6)) { if (off < 41) return give(hints ? 'tack' : ''); m.turn = -99; }
  // almost dead downwind with the sheet out the boom may come over by itself
  if (off < 150 || s.t - m.boom > 25) m.free = true;
  if (off > 160 && s.sheet > LOOSE && m.free) { m.free = false; m.boom = s.t; }
  if (off > 155 && s.sheet > LOOSE && s.t - m.boom < 7) return give('boom');
  if (!hints) return give('');
  const g = gustComing(s); if (g && g.id !== m.gust) { m.gust = g.id; m.seen = s.t; }
  if (g && s.t - m.seen < 4) return give('gust' + auto); // each gust once, and then room for the rest
  if (off < (was('noGo') ? 41 : 36)) return give(into ? '' : 'noGo');
  if (s.luff && s.off > NEAR) return give('luff');
  if (!autoSheet && s.stall && s.off < -NEAR) return give('stall');
  if (!autoSheet && off > 115 && s.off < -NEAR) return give('open');
  return give(s.u > 1.2 && Math.abs(s.off) <= NEAR ? 'good' : '');
}
