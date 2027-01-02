// node --test design/first-lap-2027-01/src/live.check.mjs : two devices over a slow line that loses messages
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { clean, watcher, tally, meeting, sampleOf, GRACE } from './live.js';
import * as Q from './lap.js';

/** A room like the one of the page: everybody hears the latest state of everybody, `ms` late, sometimes never. */
export function fakeRoom({ ms = 120, loss = 0.2, rand = Math.random } = {}) {
  const docs = new Map(); let n = 0;
  return { docs, enter(id = `p${n++}`) {
    const me = { id, mine: {}, seen: new Map(), fn: null, on: true }; docs.set(id, me); const fire = () => me.fn?.({ peers: room.peers() });
    const push = (to) => { const copy = JSON.parse(JSON.stringify(me.mine)); setTimeout(() => { if (to.on && me.on && docs.has(id) && docs.has(to.id)) { to.seen.set(id, copy); to.fire(); } }, ms * (0.6 + rand() * 0.8)); };
    me.fire = fire; me.push = push; for (const d of docs.values()) if (d !== me) { d.push(me); push(d); }
    const again = setInterval(() => { for (const d of docs.values()) if (d !== me) push(d); }, 1000); // the real one also repairs what was lost
    const room = { connected: () => me.on, peers: () => [{ peer: id, sameTab: true, kind: 'viewer', presence: me.mine }, ...[...me.seen].filter(([k]) => docs.has(k) && docs.get(k).on && me.on).map(([k, p]) => ({ peer: k, sameTab: false, kind: 'viewer', presence: p }))], onPeers(f) { me.fn = f; setTimeout(fire, 0); return () => { me.fn = null; }; },
      async presence(p) { for (const k in p) if (p[k] === null) delete me.mine[k]; else me.mine[k] = p[k]; for (const d of docs.values()) if (d !== me && rand() > loss) push(d); fire(); }, async leave() { clearInterval(again); docs.delete(id); for (const d of docs.values()) { d.seen.delete(id); d.fire(); } }, cut(v) { me.on = !v; fire(); for (const d of docs.values()) d.fire?.(); } };
    return room;
  } };
}
const timers = (t) => t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
const settle = async (t, ms) => { for (let i = 0; i < ms; i += 50) { t.mock.timers.tick(50); await null; await null; await null; } };
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

test('two pages find each other, a third one waits and then takes the free place', async (t) => {
  timers(t); const f = fakeRoom({ rand: seeded(7) }), make = (id) => { const room = f.enter(id); return { room, ...meeting(room, { change: () => {} }) }; };
  const a = make('aaa'); await settle(t, 2000); assert.equal(a.N.paired, false); const b = make('bbb'); await settle(t, 4000); const c = make('ccc'); await settle(t, 4000);
  assert.ok(a.N.paired && b.N.paired && !c.N.paired); assert.ok(a.N.host && !b.N.host); assert.equal(a.N.ep, b.N.ep); assert.ok(c.N.full);
  b.leave(); await settle(t, (GRACE + 4) * 1000); assert.ok(a.N.paired && c.N.paired, 'the third one came in'); assert.equal(a.N.ep, c.N.ep); a.leave(); c.leave();
});
test('whole matches come out the same on both sides, for thirty bad lines', async (t) => {
  timers(t);
  for (let seed = 1; seed <= 30; seed++) {
    const rand = seeded(seed * 97), f = fakeRoom({ ms: 60 + rand() * 500, loss: rand() * 0.5, rand }), was = {}, a = meeting(f.enter(rand() > 0.5 ? 'x' : 'a'), { change: (N) => { const k = `${N.ep}:${N.m}`; assert.ok(was.k !== k || N.theirs.length >= was.n, 'a round was taken back'); was.k = k; was.n = N.theirs.length; } }), b = meeting(f.enter('m'), { change: () => {} }); await settle(t, 6000);
    for (let match = 0; match < 2; match++) {
      let n = 0; while (Math.max(...a.score().w) < 2 && n++ < 6) {
        a.ready(); await settle(t, 2500 + rand() * 2000); assert.equal(b.N.theirReady, b.key(), 'the other one sees that somebody waits'); b.ready(); await settle(t, 5000); assert.equal(a.N.go, a.key(), `seed ${seed}`); assert.equal(b.N.go, b.key(), `seed ${seed}`); assert.deepEqual(a.N.set, b.N.set);
        a.lap(rand() > 0.9 ? Infinity : 70 + rand() * 20); await settle(t, rand() * 3000); b.lap(70 + rand() * 20); await settle(t, 5000); assert.ok(a.settled() && b.settled(), `seed ${seed}`); assert.deepEqual(a.score().w, [...b.score().w].reverse(), `seed ${seed}`);
      }
      assert.equal(Math.max(...a.score().w), 2); a.again(); a.ready(); await settle(t, 1500); assert.ok(b.settled(), 'the other can still see the result'); b.again();
    }
    a.leave(); b.leave();
  }
});
test('a short cut is forgiven, a long one ends the match for both', async (t) => {
  timers(t); const f = fakeRoom({ rand: seeded(3) }), ra = f.enter('a'), rb = f.enter('b'), a = meeting(ra, { change: () => {} }), b = meeting(rb, { change: () => {} }); await settle(t, 4000); const ep = a.N.ep;
  rb.cut(true); await settle(t, 8000); assert.ok(a.N.paired && a.N.lost); rb.cut(false); await settle(t, 3000); assert.ok(a.N.paired && !a.N.lost && a.N.ep === ep);
  rb.cut(true); await settle(t, (GRACE + 2) * 1000); assert.ok(!a.N.paired && a.N.gone); rb.cut(false); await settle(t, 5000); assert.ok(a.N.paired && b.N.paired && a.N.ep === b.N.ep && a.N.ep !== ep, 'they meet again from zero'); a.leave(); b.leave();
});
/** A lap that is heard late: what the friend shows at the same moment of the race. */
function laps(hands) { let L = Q.start('mid'), a = null; const all = []; while (!L.done && L.time < 300) { a = Q.pilot(L, a); L = Q.tick(L, hands({ ...a, autoHike: true })); all.push(L); } return all; }
test('the other boat is drawn within half a boat length, 10 samples a second, up to 0.4 s late, one in five lost', () => {
  const all = laps((i) => i), rand = seeded(11), w = watcher(), line = []; all.forEach((L, i) => { if (i % 6 === 0 && rand() > 0.2) line.push({ at: L.time + 0.15 + rand() * 0.25, s: sampleOf(L) }); }); line.sort((a, b) => a.at - b.at);
  let worst = 0, sum = 0, n = 0; for (const L of all) { while (line.length && line[0].at <= L.time) w.hear(line.shift().s); const p = w.at(L.time); if (!p || L.time < 1) continue; const d = Math.hypot(p.x - L.s.x, p.y - L.s.y); worst = Math.max(worst, d); sum += d; n++; }
  assert.ok(worst < 2.1, `worst ${worst.toFixed(2)} m`); assert.ok(sum / n < 0.25, `mean ${(sum / n).toFixed(2)} m`);
});
test('the live gap agrees with the finish, ahead and behind', () => {
  const fast = laps((i) => i), slow = laps((i) => ({ ...i, sheet: i.sheet + 0.09 })); const run = (me, he) => { const w = watcher(); let g = 0; me.forEach((L, i) => { const o = he[Math.min(i, he.length - 1)]; if (i % 6 === 0 || o.done) w.hear(sampleOf(o)); g = w.gap(L); }); return g; }, d = slow.at(-1).time - fast.at(-1).time; assert.ok(d > 2);
  assert.ok(Math.abs(run(slow, fast) - d) < 0.3, `behind ${run(slow, fast)} of ${d}`); const half = Math.floor(fast.length / 2), w = watcher(); for (let i = 0; i <= half; i += 6) w.hear(sampleOf(slow[i])); assert.ok(w.gap(fast[half]) < 0, 'ahead half way');
});
test('nonsense from the other side does not get in', () => {
  for (const p of [null, 5, 'x', [], {}, { v: 2 }]) assert.equal(clean(p), null);
  const p = clean({ v: 1, mate: { a: 1 }, ready: 'x', s: [1, 2, NaN, 4, 5, 6, 7, 8, 9], laps: { ep: 5, m: 'a', t: ['<b>', 70, -3, 1e9] }, h: { ep: 5, wind: '<img>', go: 1 } });
  assert.deepEqual(p, { mate: '', ready: 0, s: null, laps: { ep: 5, m: 1, t: [-1, 70, -1, -1], prev: [] }, h: null }); assert.equal(clean({ v: 1, s: [1, 2, 3] }).s, null);
});
test('the score: best time takes the round, equal or unfinished by both gives nothing', () => {
  assert.deepEqual(tally([70, 80, -1], [71, 79.5, -1]), { w: [1, 1], each: [0, 1, -1], n: 3 }); assert.deepEqual(tally([70.01], [70.04]).w, [0, 0]); assert.deepEqual(tally([-1], [90]).w, [0, 1]); assert.equal(tally([1, 2], [1]).n, 1);
});
void mock;
