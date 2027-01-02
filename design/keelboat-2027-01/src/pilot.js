// Sails a mission with orders only; the crew does the rest. Used by «Δείξε μου» and by the checks.
import { BOATS, KN, norm, sailFor, kite, lineFor, grips, TICK } from './sim.js';
const D = 180 / Math.PI;
/** Orders for this tick. `p` is the pilot's own memory. */
export function pilot(s, p = { next: 3 }) {
  const acts = [], K = BOATS[s.boat], m = K.MISSIONS[s.mission], mark = m.marks[s.next], kn = s.wind.speed / KN; const side = Math.sign(s.course) || 1; let want = Math.abs(s.course), next = p.next;
  const calm = s.t > next && !s.pending && s.want === s.fore && s.set === 1 && s.u > Math.min(2.1, s.tws0 * 0.4);
  const reef = K.hand ? 0 : s.tws0 / KN > 19.5 ? 2 : s.tws0 / KN > 15.5 && !kite(s.fore) ? 1 : 0; if (reef > s.main.want && !s.main.left) acts.push('reef+');
  if (s.mission === 'tack' && calm) { acts.push('tack'); next = s.t + 6; }
  if (s.mission === 'light' && s.fore === 'jib' && s.want === 'jib' && s.t > 3) acts.push('set:code0');
  if (s.mission === 'asym') { if (s.want !== 'asym' && s.t > 3) { acts.push('set:asym'); next = s.t + 16; } else if (calm && s.fore === 'asym') { acts.push('gybe'); next = s.t + 12; } want = 135; }
  if (s.mission === 'sym') { if (s.want !== 'sym' && s.t > 3) acts.push('set:sym'); want = 165; }
  if (s.mission === 'broach') want = s.gusts.some((g) => Math.hypot(g.x - s.x, g.y - s.y) < g.r + 24) ? 140 : 112; // a little before it arrives
  if (s.mission === 'plane') { if (s.want !== 'asym' && s.t > 3) acts.push('set:asym'); want = Math.abs(s.heel) * D > 17 || s.gusts.some((g) => Math.hypot(g.x - s.x, g.y - s.y) < g.r * 1.1) ? K.hot[1] : K.hot[0]; }
  if (mark) {
    const b = norm(Math.atan2(mark[0] - s.x, mark[1] - s.y) - s.wind.dir) * D, a = Math.abs(b), now = Math.sign(s.course);
    if (a < 43) { want = 43; if (a > 38 && Math.sign(b) !== now && calm) { acts.push('tack'); next = s.t + 14; } } else { want = Math.min(a, 172); if (Math.sign(b) !== now && calm) { acts.push(a < 90 ? 'tack' : 'gybe'); next = s.t + 14; } }
    const sail = sailFor(a < 43 ? 43 : a, s.tws0 / KN, s.boat); if (sail !== s.want && calm && Math.abs(s.twa) * D > 40 && Math.hypot(mark[0] - s.x, mark[1] - s.y) > 60) { acts.push('set:' + sail); next = s.t + 14; }
  }
  return { acts, course: side * want, p: { next } };
}

/** A pair of hands on the winch, with the same inputs a player has: let go, turns, pull while light, handle when heavy. `h` is its memory. */
export function hands(s, h = { at: 0 }) {
  const F = s.front; if (BOATS[s.boat].hand) { const to = lineFor(s.fore, Math.abs(s.aw.angle) * D, s.boat); return { input: { front: 'me', sheetTo: to, acts: F.backed && s.set === 1 ? ['release'] : [] }, h: { at: 0, doing: s.set < 1 ? '' : F.backed ? 'release' : F.line - to > 0.05 ? 'pull' : F.line - to < -0.05 ? 'ease' : '' } }; }
  const d = F.line - lineFor(s.fore, Math.abs(s.aw.angle) * D), busy = s.t < h.at, out = { front: 'me', line: 'sheet', crewGuy: true, acts: [] }; let at = h.at, doing = '';
  const act = (a) => { doing = a; if (!busy) { out.acts.push(a); at = s.t + 0.55; } };
  if (s.set < 1) doing = ''; else if (F.backed) act('release');
  else if (F.jam) act('turn-'); // clear a riding turn
  else if (F.turns < 3) act('turn+');
  else if (F.turns > 3 && F.load < 260 && d > 0.05) act('turn-'); // four turns on a slack sheet would ride over each other
  else if (F.turns === 3 && F.load > grips(3) * 0.7) act('turn+'); // a big kite asks for a fourth turn
  else if (d > (h.in ? 0.01 : 0.05)) { if (F.load < 300) { out.pull = true; doing = 'pull'; } else { out.crank = 7.5 * TICK; doing = 'crank'; } }
  else if (d < -0.04) { out.ease = true; doing = 'ease'; }
  return { input: out, h: { at, in: doing === 'pull' || doing === 'crank' || (/^turn/.test(doing) && d > 0.05), doing } };
}
