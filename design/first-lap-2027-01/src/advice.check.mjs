// node --test design/first-lap-2027-01/src/advice.check.mjs : a beginner who knows nothing and does only what is said
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Q from './lap.js';
import { advice, calmMind, markAt } from './advice.js';
import { readFileSync } from 'node:fs';

const D = 180 / Math.PI;
/** Steers straight at the mark at first, reads slowly, keeps the sheet near the yellow mark, and changes the helm only when told. */
export function beginner(wind, { lag = 1, autoHike = true, hike = 1, max = 240, turn = 0.6, seen } = {}) {
  let L = Q.start(wind), mind = calmMind, rudder = 0, sheet = Q.idealSheet(L.s) + 0.08, queue = [], doing = 'aim', said = '', course = 0;
  while (!L.done && L.time < max) {
    let key; [key, mind] = advice(L, mind, rudder, autoHike ? null : hike); if (key !== said) { said = key; queue.push([L.time + (key.startsWith('straight') || key === 'go' ? lag * 0.7 : lag), key]); seen?.(L, key); }
    while (queue.length && queue[0][0] <= L.time) { const k = queue.shift()[1]; if (k && !['good', 'gust', 'luff', 'stall', 'heel', 'windward', 'hold', 'sit', 'gustAuto', 'boom', 'open'].includes(k)) { doing = k; course = L.s.psi; } if (k === 'heel') sheet = Math.min(1, sheet + 0.25); if (k === 'sit') hike = Math.min(2, hike + 1); if (k === 'windward') { hike = Math.max(0, hike - 1); sheet = Math.max(0, sheet - 0.1); } }
    const s = L.s, at = (x, y) => Math.atan2(x - s.x, y - s.y) * D, right = doing.endsWith('R') ? 1 : -1; let r = 0;
    if (doing === 'aim') r = Q.steer(s, at(0, L.c.leg)); // the mistake everybody makes
    else if (/^stuck[RL]$/.test(doing)) r = right; else if (/^tack[RL]$/.test(doing)) r = turn * right; else if (/^(noGo|closer)[RL]$/.test(doing)) { r = 0.45 * right; if (!said.startsWith(doing.slice(0, 4))) { doing = 'keep'; course = s.psi; } }
    else if (doing === 'turn') r = s.y < L.c.leg + 2 ? Q.steer(s, course * D) : Q.steer(s, at(s.x > 0 ? -4 : 4, L.c.leg + 1)); else if (L.leg) r = Q.steer(s, at(0, -4));
    else r = Math.max(-0.4, Math.min(0.4, Q.steer(s, course * D))); // holds the course it has
    if (['straight', 'go', 'speedR', 'speedL'].includes(doing)) { doing = 'keep'; course = s.psi + s.r * 0.3; }
    if (L.leg && doing !== 'down') doing = 'down';
    rudder = r; const to = markAt(s, mind); sheet += Math.max(-0.5, Math.min(0.5, (to - sheet) * 2)) * Q.TICK; L = Q.tick(L, { rudder, sheet, hike, autoHike });
    if (L.events.includes('righted')) { sheet = 0.7; doing = 'keep'; course = L.s.psi; }
  }
  return L;
}
const LAGS = [0.4, 0.7, 1, 1.3, 1.6, 2.5];
for (const wind of ['soft', 'mid', 'hard']) test(`who does only what is said finishes in every way: ${wind}`, () => {
  for (const own of [null, 0, 1, 2]) for (const lag of LAGS) { const L = beginner(wind, own === null ? { lag } : { lag, autoHike: false, hike: own }); assert.ok(L.done && L.time < 200, `weight ${own}, ${lag} s late: ${L.done} ${L.time.toFixed(0)} s`); }
  for (const turn of [0.45, 1]) for (const lag of LAGS) { const L = beginner(wind, { lag, turn }); assert.ok(L.done && L.time < 200, `tiller ${turn}, ${lag} s late: ${L.done} ${L.time.toFixed(0)} s`); }
});
test('children, with the help they have at first: no capsize, and not much later than the demonstration', () => {
  for (const wind of ['soft', 'mid']) for (const lag of LAGS) { const L = beginner(wind, { lag }); assert.equal(L.flips, 0); assert.ok(L.time < Q.WINDS[wind].demo + 25, `${wind} ${lag}: ${L.time.toFixed(0)}`); }
});
test('«straighten» is never said while the bow still looks into the wind', () => {
  for (const wind of ['soft', 'mid', 'hard']) beginner(wind, { seen: (L, k) => { if (k === 'straight' || k === 'go') assert.ok(Math.abs(Q.norm(L.s.wind.dir - L.s.psi)) * D > 40 || L.leg, `${wind} ${L.time}`); } });
});
test('stuck: the yellow mark asks for an eased sheet, and the words name the side that frees the boat', () => {
  for (const wind of ['soft', 'mid', 'hard']) for (const nose of [-8, 8]) for (const auto of [true, false]) {
    let L = Q.start(wind), mind = calmMind, free = 0; L = { ...L, s: { ...L.s, psi: Q.norm(L.s.wind.dir + nose / D), u: 0, v: 0, r: 0, heel: 0, p: 0, irons: 0 } };
    while (L.time < 30 && !free) { let k; [k, mind] = advice(L, mind, 0); if (k.startsWith('stuck')) assert.ok(markAt(L.s, mind) > 0.25); if (k === 'go') free = L.time; L = Q.tick(L, { rudder: k.startsWith('stuck') ? (k.endsWith('R') ? 1 : -1) : 0, sheet: markAt(L.s, mind), hike: 1, autoHike: auto }); }
    assert.ok(free && free < 14, `${wind} ${nose}: ${free}`);
  }
});
test('the boom on the wind dial lies on the side away from the wind', () => {
  const turn = readFileSync(new URL('./main.js', import.meta.url), 'utf8').match(/el\.boat\.setAttribute\('transform', `rotate\(\$\{\((-?)s\.boom/)[1] ? -1 : 1; // the boom is drawn down from the mast
  for (const off of [60, 100, 150, -60, -100, -150]) { let L = Q.start('mid'); L = { ...L, s: { ...L.s, psi: Q.norm(L.s.wind.dir - off / D), side: Math.sign(off) } }; for (let i = 0; i < 180; i++) L = Q.tick(L, { rudder: 0, sheet: 0.6, hike: 1, autoHike: true });
    const tip = -Math.sin(turn * L.s.boom), wind = Math.sin(Q.norm(L.s.wind.dir - L.s.psi)); assert.ok(Math.abs(L.s.boom) > 0.1 && tip * wind < 0, `wind ${off}: boom ${(L.s.boom * D).toFixed(0)}`); }
});
