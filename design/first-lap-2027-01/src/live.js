// Two boats at the same time, each on its own device. A device sails only its own boat; positions and times travel, never names or text.
// Transport: the `room` of the private page. Everything heard is untrusted, so only checked numbers get through.
import { norm, clamp } from './lap.js';

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const WIND = ['soft', 'mid', 'hard'];
const times = (a) => a.slice(0, 40).map((n) => (num(n, 5, 3600) ? n : -1));
/** What another page says about itself, or null when it makes no sense. */
export function clean(p) {
  if (!p || p.v !== 1) return null; const h = p.h && typeof p.h === 'object' ? p.h : null, s = Array.isArray(p.s) && p.s.length === 9 && p.s.every((n) => num(n, -2000, 2000)) ? p.s : null;
  return { mate: typeof p.mate === 'string' ? p.mate.slice(0, 64) : '', ready: num(p.ready, 0, 1e9) ? p.ready : 0, s,
    laps: p.laps && num(p.laps.ep, 1, 1e6) && Array.isArray(p.laps.t) ? { ep: p.laps.ep, m: num(p.laps.m, 1, 999) ? p.laps.m : 1, t: times(p.laps.t), prev: Array.isArray(p.laps.prev) ? times(p.laps.prev) : [] } : null,
    h: h && num(h.ep, 1, 1e6) && WIND.includes(h.wind) ? { ep: h.ep, wind: h.wind, sheet: h.sheet === true, hike: h.hike === true, go: num(h.go, 0, 1e9) ? h.go : 0 } : null };
}
export const sampleOf = (L) => [L.time, L.s.x, L.s.y, L.s.psi, L.s.heel, L.s.boom, L.s.crew, L.s.alpha, L.p].map((n) => Math.round(n * 1000) / 1000);

/** The other boat, from samples that come late, unevenly or not at all. */
export function watcher() {
  let buf = [], rungs = [0];
  return {
    reset() { buf = []; rungs = [0]; }, get last() { return buf[buf.length - 1] ?? null; }, rungs: () => rungs,
    hear(s) {
      const l = buf[buf.length - 1]; if (!s || (l && s[0] <= l[0])) return;
      if (l && s[8] > l[8]) for (let i = rungs.length; i <= Math.floor(s[8]) && i < 400; i++) rungs.push(l[0] + (s[0] - l[0]) * clamp((i - l[8]) / (s[8] - l[8]), 0, 1));
      buf.push(s); if (buf.length > 40) buf.shift();
    },
    /** Where it is at my moment of the race: between two samples, or a guess of at most a second and a half after the last one. */
    at(t) {
      const n = buf.length; if (!n) return null; let i = n - 1; while (i > 0 && buf[i - 1][0] > t) i--;
      const b = buf[i], a = buf[Math.max(0, i - 1)], dt = b[0] - a[0], k = dt > 0 ? clamp((t - a[0]) / dt, 0, 1 + 1.5 / dt) : 1, v = (j) => a[j] + (b[j] - a[j]) * k, hold = Math.min(k, 1), h = (j) => a[j] + (b[j] - a[j]) * hold;
      return { x: v(1), y: v(2), psi: a[3] + norm(b[3] - a[3]) * Math.min(k, 1 + 0.4 / (dt || 1)), heel: h(4), boom: h(5), crew: h(6), alpha: h(7), late: t - buf[n - 1][0] };
    },
    /** Seconds I am behind (above zero) or ahead at the same rung. `mine` is my lap. */
    gap(mine) {
      const l = buf[buf.length - 1]; if (!l || mine.p < 2) return 0; const at = (r, p) => { const i = Math.floor(p), a = r[i], b = r[i + 1]; return a === undefined ? null : b === undefined ? a : a + (b - a) * (p - i); };
      const then = mine.p <= l[8] ? at(rungs, mine.p) : null; if (then !== null) return mine.time - then;
      const me = at(mine.rungs, l[8]); return me === null ? 0 : -(l[0] - me);
    },
  };
}

/** Rounds won by [me, the other]; a lap of −1 was not finished. Equal to a tenth, or nobody finished: nobody scores. */
export function tally(a, b) {
  const w = [0, 0], each = []; for (let i = 0; i < Math.min(a.length, b.length); i++) { const x = a[i] < 0 ? Infinity : Math.round(a[i] * 10), y = b[i] < 0 ? Infinity : Math.round(b[i] * 10); each.push(x === y ? -1 : x < y ? 0 : 1); if (x !== y) w[x < y ? 0 : 1]++; } return { w, each, n: each.length };
}
export const GRACE = 20; // seconds we wait for somebody who was cut off

/** The meeting of two pages. `room` is the room of the page; `now` and `change` come from the game. */
export function meeting(room, { now = () => Date.now(), change }) {
  const other = watcher(), N = { mate: '', paired: false, host: false, full: false, ep: 0, m: 1, prev: [], mine: [], theirs: [], ready: 0, go: 0, set: { wind: 'mid', sheet: false, hike: false }, lost: 0, gone: false, online: true, other };
  let stop = () => {}, over = false; const say = (p) => room.presence(p).catch(() => {});
  const round = () => N.mine.length + 1, key = () => N.m * 100 + round(), tell = () => say({ laps: N.ep ? { ep: N.ep, m: N.m, t: N.mine, prev: N.prev } : null, ready: N.ready }), lead = () => N.host && N.ep && say({ h: { ep: N.ep, ...N.set, go: N.go } });
  const fresh = (ep) => { N.ep = ep; N.m = 1; N.prev = []; N.mine = []; N.theirs = []; N.ready = N.go = 0; N.gone = false; other.reset(); tell(); lead(); };
  function look() {
    if (over) return; const all = room.peers(), me = all.find((p) => p.sameTab); if (!me) return; N.online = room.connected?.() ?? true; const them = !N.online ? [] : all.filter((p) => !p.sameTab && p.kind === 'viewer').map((p) => ({ id: p.peer, ...(clean(p.presence) ?? { bad: true }) })).filter((p) => !p.bad);
    let m = them.find((p) => p.id === N.mate);
    if (N.paired && !m) { N.lost ||= now(); if (now() - N.lost < GRACE * 1000) { change(N); return; } N.paired = false; N.gone = true; N.mate = ''; say({ mate: '', h: null, s: null }); }
    if (m) N.lost = 0; if (m && N.paired && m.mate !== me.peer) { N.paired = false; N.gone = true; } if (m && m.mate && m.mate !== me.peer) m = undefined;
    if (!m) { const free = them.filter((p) => p.mate === me.peer).concat(them.filter((p) => !p.mate)).sort((a, b) => (b.mate === me.peer) - (a.mate === me.peer) || (a.id < b.id ? -1 : 1))[0]; const id = free?.id ?? ''; if (id !== N.mate) { N.mate = id; say({ mate: id }); } m = free; N.full = !free && them.length > 1; }
    if (!m) { change(N); return; }
    if (!N.paired && m.mate === me.peer) { N.paired = true; N.host = me.peer < m.id; if (N.host) fresh(1 + Math.floor(Math.random() * 999998)); else { N.ep = 0; N.gone = false; } }
    if (N.paired) {
      if (!N.host && m.h) { if (m.h.ep !== N.ep) fresh(m.h.ep); N.set = { wind: m.h.wind, sheet: m.h.sheet, hike: m.h.hike }; if (m.h.go === key() && N.ready === key() && N.go !== key()) { N.go = key(); other.reset(); } }
      if (m.laps && m.laps.ep === N.ep) { const t = m.laps.m === N.m ? m.laps.t : m.laps.m === N.m + 1 ? m.laps.prev : []; if (t.length > N.theirs.length) N.theirs = t; }
      N.theirReady = m.ready; // `prev` above: already asked for the next match. A late old message never takes a round back
      if (N.host && N.ready === key() && m.ready === key() && N.go !== key()) { N.go = key(); other.reset(); lead(); }
      if (N.go && m.s) other.hear(m.s);
    }
    change(N);
  }
  const clock = setInterval(look, 500); stop = room.onPeers(look, () => { over = true; N.failed = true; change(N); }); say({ v: 1, mate: '', ready: 0, s: null, laps: null, h: null }).then(look);
  return { N, key, round, look,
    choose(set) { if (N.host) { Object.assign(N.set, set); lead(); change(N); } }, ready() { N.ready = key(); tell(); look(); },
    send(L) { say({ s: sampleOf(L) }); }, lap(t) { N.mine = [...N.mine, Number.isFinite(t) ? Math.round(t * 1000) / 1000 : -1]; N.ready = 0; say({ s: null }); tell(); look(); },
    /** Both have a time for the last round. */
    settled: () => N.mine.length > 0 && N.theirs.length >= N.mine.length, score: () => tally(N.mine, N.theirs), again() { N.m++; N.prev = N.mine; N.mine = []; N.theirs = []; N.ready = 0; tell(); },
    leave() { over = true; clearInterval(clock); stop(); say({ v: 0, mate: '', h: null, s: null, laps: null }); } };
}
const hall = (() => { try { return globalThis.window?.claude?.use?.('room') ?? null; } catch { return null; } })(); // asked for once, early: the answer can take a while
/** The room of this page, or null where there is none: a file, an old app, no account. Everybody is in the same one, so nobody waits in the wrong place. */
export async function open(ms = 25000) { try { return (await Promise.race([hall, new Promise((r) => { setTimeout(() => r(null), ms); })])) ?? null; } catch { return null; } }
