// Drawings. Everything is seen from above, so a flag, hair and ripples stream the same way as the wind arrow.
import { NO_GO, SIGN_RANGE, CHART, agrees, idealBoom, manoeuvre, norm, path, sailState } from './tries.js';

const f = (n) => +n.toFixed(1);
export const at = (x, y, s) => `<g transform="translate(${f(x)} ${f(y)})">${s}</g>`;
export const lbl = (x, y, s, cls = '') => `<text class="lbl halo ${cls}" x="${f(x)}" y="${f(y)}">${s}</text>`;
export const defs = '<defs><pattern id="hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V9" stroke="var(--hot)" stroke-width="3"/></pattern></defs>';
export function sector(r, from, to) {
  const p = (d) => `${f(Math.sin((d * Math.PI) / 180) * r)} ${f(-Math.cos((d * Math.PI) / 180) * r)}`;
  return `M0 0L${p(from)}A${r} ${r} 0 0 1 ${p(to)}Z`;
}
/** The one wind arrow of the app: it flies with the wind, its tail is where the wind comes from. */
export const windArrow = (x, y, w = 0, word = 'Άνεμος') =>
  at(x, y, `<g transform="rotate(${w})"><path d="M0-20V14M-9 4L0 17 9 4" fill="none" stroke="var(--deep)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>${word ? (x > 300 ? lbl(352 - x, 40, word, 'end') : lbl(0, 38, word)) : ''}`);

const topWind = windArrow(180, 24, 0, '') + lbl(197, 26, 'Άνεμος', 'start');
/** `rot` sets the boom by hand (manoeuvres). `sheet` shows the rope. */
export function boat(h, w, boom, o = {}) {
  const a = norm(h - w), s = a < 0 ? -1 : 1, twa = Math.abs(a);
  const state = o.noSail ? 'good' : sailState(twa, boom), luff = o.flap ?? (o.rot === undefined && (state === 'dead' || state === 'luff'));
  const rot = o.rot ?? -s * Math.min(boom, Math.max(twa, 2)), q = o.rot === undefined ? s : -Math.sign(o.rot) || 1, r = (rot * Math.PI) / 180;
  const sail = luff ? `M0 0Q${q * 7} 5 ${-q * 1} 10T0 19T0 27Z` : `M0 0Q${q * (o.tight ? 4 : 8)} 12 0 27Z`;
  const lines = luff ? `<path class="puff" d="M${q * 9} 8l${q * 5} 2M${q * 9} 15l${q * 6} 2M${q * 8} 22l${q * 5} 2" stroke="var(--ink)" stroke-width="1.6" fill="none"/>` : '';
  const rope = o.sheet ? `<path d="M${f(-Math.sin(r) * 23)} ${f(-7 + Math.cos(r) * 23)}L0 13" stroke="var(--hot)" stroke-width="1.6" fill="none"/>` : '';
  return `<g transform="rotate(${f(h)}) scale(${o.k || 1})"><path d="M0-22C9-12 10 4 7 18H-7C-10 4-9-12 0-22Z" fill="var(--hull)" stroke="var(--ink)" stroke-width="2"/>${rope}` +
    (o.noSail ? '' : `<g transform="translate(0 -7) rotate(${f(rot)})"><g class="${luff ? 'flap' : ''}"><path d="${sail}" fill="var(--sail)" stroke="var(--ink)" stroke-width="2"/></g>${lines}<path d="M0 0V27" stroke="var(--ink)" stroke-width="2.5"/></g>`) + '</g>';
}
export const buoyArt = (face) => `<svg viewBox="0 0 64 72" aria-hidden="true"><path d="M32 4V14" stroke="var(--ink)" stroke-width="3"/><path d="M32 4L46 9 32 14Z" fill="#f2b705" stroke="var(--ink)" stroke-width="2"/><path d="M32 14C50 18 54 40 52 54H12C10 40 14 18 32 14Z" fill="#e0552b" stroke="var(--ink)" stroke-width="3"/><path d="M12 44H52" stroke="#fff" stroke-width="8"/>${face ? '<circle cx="25" cy="31" r="3.5"/><circle cx="39" cy="31" r="3.5"/><path d="M25 37Q32 42 39 37" fill="none" stroke="#000" stroke-width="2.5" stroke-linecap="round"/>' : ''}<path d="M4 58Q14 52 24 58T44 58T62 58" fill="none" stroke="var(--deep)" stroke-width="4" stroke-linecap="round"/></svg>`;
export const mark = (x, y, text, done, next) =>
  at(x, y, `<circle r="11" fill="${done ? 'var(--go)' : '#f2b705'}" stroke="var(--ink)" stroke-width="${next ? 3.5 : 2}"/><text class="lbl num" y="5" style="fill:${done ? 'var(--ongo)' : '#12313a'}">${done ? '✓' : text}</text>`);
/** Longer than the picture on both sides: a wide screen shows more sea. */
export const waves = (rows) => `<path d="${rows.map((y) => `M-360 ${y}q45-8 90 0${'t90 0'.repeat(11)}`).join('')}" fill="none" stroke="var(--deep)" opacity=".22" stroke-width="2"/>`;

/* ---------- small round pictures for lists ---------- */
const S = 'fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"';
export const round = (art) => `<svg viewBox="-36 -36 72 72" aria-hidden="true"><circle r="34" fill="var(--sea)"/>${art}</svg>`;
export const ART = {
  'wind.direction': at(0, 3, '<path d="M0-26V16M-12 4L0 19 12 4" fill="none" stroke="var(--deep)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'),
  'wind.no-go': `<path d="${sector(33, -45, 45)}" fill="url(#hatch)"/>` + at(0, 8, boat(0, 0, 12, { k: 0.9 })),
  'wind.points-of-sail': at(-15, -6, boat(50, 0, 14, { k: 0.72 })) + at(15, 8, boat(180, 0, 85, { k: 0.72 })),
  'wind.trim': at(0, -2, boat(90, 0, 45, { k: 1.15, sheet: 1 })),
  'wind.manoeuvres': `<path d="M-14 26L14 4L-10-20" ${S} stroke-dasharray="1 8"/>` + at(-8, -17, boat(-45, 0, 12, { k: 0.62 })),
  game: '<path d="M-12 24V-22M-12-20L16-11L-12-2" fill="#f2b705" stroke="var(--ink)" stroke-width="4" stroke-linejoin="round"/><path d="M-26 25Q-13 17 0 25T26 25" fill="none" stroke="var(--deep)" stroke-width="4"/>',
  quiz: '<path d="M-10-10Q-10-22 1-22T12-10Q12-2 1 2V9" fill="none" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"/><circle cx="1" cy="20" r="3.6" fill="var(--ink)"/>',
  boat: boat(0, 0, 0, { noSail: 1 }),
  knots: `<path d="M-22 10C-22-18 8-18 8 2S-14 20-8 2 24-14 22 12" ${S}/>`,
  anchor: `<path d="M0-12V20M-9-4H9M-18 6Q-14 20 0 20Q14 20 18 6" ${S}/><circle cy="-17" r="5" ${S}/>`,
  safety: '<circle r="17" fill="none" stroke="var(--hull)" stroke-width="10"/>',
  wind: boat(60, 0, 25),
};

/**
 * The island as a beat to windward: each lesson is a tack on a true 45° zigzag towards the wind.
 * `stops` is [{text, done}], `next` the one to go to.
 */
export function course(stops, next) {
  const x = (i) => 46 + i * 42, y = (i) => (i % 2 ? 48 : 90);
  let s = defs + waves([24, 72, 120]) + `<path d="M${x(0) - 26} ${y(0) + 26}L${stops.map((_, i) => `${x(i)} ${y(i)}`).join('L')}" fill="none" stroke="var(--deep)" stroke-width="2.5" stroke-dasharray="2 7" stroke-linecap="round"/>`;
  stops.forEach((p, i) => { s += p.art ? at(x(i), y(i), `<circle r="14" fill="var(--card)" stroke="var(--ink)" stroke-width="${i === next ? 3.5 : 2}"/><g transform="scale(.36)">${p.art}</g>`) : mark(x(i), y(i), p.text, p.done, i === next); });
  const i = Math.max(0, next), up = i % 2; // the leg that leads to the next stop
  s += at(x(i) - 21, y(i) + (up ? 21 : i ? -21 : 21), boat(up || !i ? 45 : 135, 90, 12, { k: 0.72 }));
  return s + windArrow(334, 70, 90, '');
}

/* ---------- W1 ---------- */
const streams = {
  flag: '<circle cy="14" r="3.5" fill="var(--ink)"/><path d="M-1 13C-9 5 6-4-3-14S-4-30 2-33C12-25 4-16 10-6S4 7 1 13Z" fill="var(--hull)" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/>',
  water: [-22, -6, 10, 26].map((y, i) => `<path d="M${i % 2 ? -26 : -18} ${y}Q${i % 2 ? -13 : -5} ${y - 9} ${i % 2 ? 0 : 8} ${y}T${i % 2 ? 26 : 32} ${y}" fill="none" stroke="var(--deep)" stroke-width="3.5" stroke-linecap="round"/>`).join(''),
  feel: '<ellipse cy="6" rx="24" ry="12" fill="#f2811d" stroke="var(--ink)" stroke-width="2.5"/><path d="M-5-4V18M5-4V18" stroke="var(--ink)" stroke-width="2"/><path d="M-9-3Q-15-16-8-27M-3-6Q-7-20 0-31M4-6Q3-19 9-27M9-2Q12-13 17-20" fill="none" stroke="#5a3a1c" stroke-width="5" stroke-linecap="round"/><circle cy="4" r="11" fill="#e8b98e" stroke="var(--ink)" stroke-width="2.5"/><path d="M-3 14L0 19L3 14" fill="#e8b98e" stroke="var(--ink)" stroke-width="2"/>',
  vane: '<path d="M0 6C-7-2 5-9-2-18S-2-30 2-33C10-26 3-18 7-10S3 1 1 6Z" fill="#f2b705" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/><circle cy="7" r="4" fill="var(--ink)"/>',
};
const PLACES = [[60, 62], [300, 62], [60, 222]];
export function drawArrow(s, words, done) {
  let out = defs;
  s.signs.forEach((x, i) => {
    const [cx, cy] = PLACES[i], ok = agrees(s, x), odd = done && x.odd;
    const behind = x.id === 'vane' ? boat(315, 45, 45, { k: 1.5 }) : x.odd ? '<rect x="-40" y="-2" width="26" height="34" fill="var(--line)" stroke="var(--ink)" stroke-width="2"/><path d="M-34 6h5M-26 6h5M-34 16h5M-26 16h5" stroke="var(--ink)" stroke-width="3"/>' : '';
    const word = odd ? `${words[x.id]}: ${words.odd}` : ok ? `✓ ${words[x.id]}` : words[x.id];
    out += at(cx, cy, `<circle r="46" fill="var(--card)" stroke="${ok && !odd ? 'var(--go)' : 'var(--line)'}" stroke-width="${ok && !odd ? 5 : 3}" ${odd ? 'stroke-dasharray="7 6" style="stroke:var(--hot)"' : ''}/>${behind}<g transform="rotate(${x.to})">${streams[x.id]}</g>`);
    const lines = word.length > 17 ? [word.slice(0, word.lastIndexOf(' ', 17)), word.slice(word.lastIndexOf(' ', 17) + 1)] : [word];
    lines.forEach((t, n) => { out += lbl(cx, cy + 64 + n * 17, t); });
  });
  const c = [['Β', 0, -66], ['Α', 68, 5], ['Ν', 0, 76], ['Δ', -68, 5]].map(([t, x, y]) => lbl(x, y, t)).join('');
  return out + at(212, 220, `<circle r="52" fill="var(--card)" stroke="var(--ink)" stroke-width="2.5"/>${c}${done ? `<path d="M0 0L${f(Math.sin((s.wind * Math.PI) / 180) * 52)} ${f(-Math.cos((s.wind * Math.PI) / 180) * 52)}" stroke="var(--go)" stroke-width="10" opacity=".4"/>` : ''}<g transform="rotate(${s.at})"><path d="M0 40V-34M-15-20L0-40 15-20" fill="none" stroke="var(--deep)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></g>`);
}

/* ---------- W2, W3 ---------- */
export function drawCircle(s) {
  let ring = '';
  for (const i of s.seen) {
    const dead = Math.abs(norm(i * 15 + 7.5)) < NO_GO;
    ring += `<path d="${sector(125, i * 15, i * 15 + 15)}" fill="${dead ? 'url(#hatch)' : 'var(--go)'}" opacity="${dead ? 0.75 : 0.28}" stroke="var(--bg)" stroke-width="2"/>`;
  }
  return defs + at(180, 178, ring + '<circle r="128" fill="none" stroke="var(--deep)" stroke-width="2" stroke-dasharray="4 6"/>' + boat(s.h, 0, idealBoom(Math.abs(norm(s.h))), { k: 2 })) + topWind;
}
const POINTS = [['zone', -45, 45], ['close', 45, 67.5], ['beam', 67.5, 112.5], ['broad', 112.5, 157.5], ['run', 157.5, 180]];
export function drawSides(s, words) {
  let ring = `<path d="${sector(120, -45, 45)}" fill="url(#hatch)" opacity=".55"/>`, names = '';
  for (const [id, a, b] of POINTS.slice(1)) for (const sign of [1, -1]) {
    const seen = s.seen.has(`${sign > 0 ? 'port' : 'starboard'} ${id}`), m = (sign * (id === 'run' ? 166 : (a + b) / 2) * Math.PI) / 180;
    ring += `<path d="${sign > 0 ? sector(120, a, b) : sector(120, -b, -a)}" fill="var(--go)" opacity="${seen ? 0.3 : 0.05}" stroke="var(--deep)" stroke-width="1.5"/>`;
    if (seen) names += `<text class="lbl" x="${f(Math.sin(m) * 98)}" y="${f(-Math.cos(m) * 98 + 5)}">✓</text>`;
  }
  return defs + at(180, 176, ring + names + boat(s.h, 0, idealBoom(Math.abs(norm(s.h))), { k: 1.8, rot: -(s.side === 'port' ? 1 : -1) * Math.min(idealBoom(Math.abs(norm(s.h))), Math.max(2, Math.abs(norm(s.h)))), flap: Math.abs(norm(s.h)) < NO_GO })) +
    topWind + lbl(66, 40, words.starboard, 'sm') + lbl(296, 62, words.port, 'sm');
}
const HARBOUR = {
  lighthouse: '<path d="M-9 20L-5-16H5L9 20Z" fill="#fff" stroke="var(--ink)" stroke-width="2.5"/><path d="M-7 8H7M-6-4H6" stroke="#c43d16" stroke-width="5"/><path d="M-7-16H7L4-26H-4Z" fill="#f2b705" stroke="var(--ink)" stroke-width="2.5"/>',
  rock: '<path d="M-24 18L-15-6L-5-14L3-3L12-10L24 18Z" fill="#8b9298" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/>',
  pier: '<path d="M-26 4H26V12H-26ZM-19 12V22M0 12V22M19 12V22" fill="#a8713a" stroke="var(--ink)" stroke-width="2.5"/>',
  mill: '<path d="M-10 20L-7-6H7L10 20Z" fill="#fff" stroke="var(--ink)" stroke-width="2.5"/><path d="M-8-6L0-16L8-6Z" fill="#a8713a" stroke="var(--ink)" stroke-width="2.5"/><path d="M-16-22L16 6M16-22L-16 6M0-28V12M-20-8H20" stroke="var(--ink)" stroke-width="2"/>',
};
export const spot = (deg, r) => [180 + Math.sin((deg * Math.PI) / 180) * r, 176 - Math.cos((deg * Math.PI) / 180) * r];
export function drawHarbours(s, names, points) {
  let out = defs + waves([60, 130, 200, 270, 330]) + at(180, 176, `<path d="${sector(92, -45, 45)}" fill="url(#hatch)" opacity=".5"/>`) + lbl(180, 108, 'Νεκρή ζώνη', 'sm');
  for (const x of s.list) {
    const [hx, hy] = spot(x.at, 132), seen = s.seen.has(x.id), side = x.at === 180 ? -66 : 0;
    if (seen) out += `<path d="M180 176L${f(hx)} ${f(hy)}" stroke="var(--go)" stroke-width="3" stroke-dasharray="3 7" stroke-linecap="round"/>`;
    out += at(hx, hy, HARBOUR[x.id]) + lbl(hx + side, hy + (side ? 6 : 38), (seen ? '✓ ' : '') + names[x.id]) + (seen ? lbl(hx + side, hy + (side ? 24 : 55), points[x.at], 'sm') : '');
  }
  const r = (s.going ? s.p * s.p * (3 - 2 * s.p) : s.at ? 1 : 0) * 88, [bx, by] = spot(s.h, r), twa = Math.abs(norm(s.h));
  return out + at(bx, by, boat(s.h, 0, idealBoom(twa), { k: 1.35 })) + topWind;
}

/* ---------- W4 ---------- */
/** The boat stays in the middle and the water runs past it, so speed is seen. */
function runningWater(h, way) {
  const r = (h * Math.PI) / 180, sx = -Math.sin(r), sy = Math.cos(r);
  let d = '';
  for (let i = 0; i < 26; i++) {
    const x = (((i * 0.618 * 760 + sx * way * 90) % 760) + 760) % 760 - 200, y = ((((i * 340) / 26 + sy * way * 90) % 340) + 340) % 340 - 10;
    d += `M${f(x)} ${f(y)}q7-5 14 0t14 0`;
  }
  return `<path d="${d}" fill="none" stroke="var(--deep)" opacity=".35" stroke-width="2"/>`;
}
const wake = (h, speed) => `<g transform="rotate(${f(h)})"><path d="M-10 46Q-14 ${f(52 + speed * 30)}-22 ${f(56 + speed * 62)}M10 46Q14 ${f(52 + speed * 30)} 22 ${f(56 + speed * 62)}M0 48V${f(50 + speed * 46)}" fill="none" stroke="#fff" opacity="${f(Math.min(0.9, speed * 1.6))}" stroke-width="3" stroke-linecap="round"/></g>`;
export function drawTrim(s, tight) {
  return defs + runningWater(s.h, s.way ?? 0) + at(180, 158, wake(s.h, s.speed) + boat(s.h, 0, s.boom, { k: 2.5, sheet: 1, tight })) + topWind;
}
export const drawStop = (s) => defs + runningWater(s.h, s.way) + (s.h < 75 ? at(180, 158, `<path d="${sector(120, -45, 45)}" fill="url(#hatch)" opacity=".4"/>`) : '') + at(180, 158, wake(s.h, s.speed) + boat(s.h, 0, s.boom, { k: 2.2, sheet: 1 })) + topWind;
/** What stays after W4: where the sail goes. */
export function sails(kind, words) {
  const b = kind === 'points' ? [[50, 14], [90, 45], [180, 85]] : [[90, 80], [90, 45], [90, 14]];
  return defs + waves([40, 250]) + topWind + b.map(([h, boom], i) => at(62 + i * 118, 142, boat(h, 0, boom, { k: 1.75, sheet: 1, tight: kind !== 'points' && i === 2 })) + words[i].map((w, n) => lbl(62 + i * 118, 218 + n * 18, w)).join('')).join('');
}

/* ---------- W5 ---------- */
export function drawUpwind(s) {
  const [bx, by] = CHART.buoy;
  return defs + waves([110, 210, 310, 380]) + `<polyline points="${s.track.map((p) => p.map(f).join(',')).join(' ')} ${f(s.x)},${f(s.y)}" fill="none" stroke="var(--deep)" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>` +
    at(bx, by, `<circle r="${CHART.near}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-dasharray="5 4"/>`) + mark(bx, by, '1', s.done, true) +
    at(s.x, s.y, `<path d="${sector(78, -NO_GO, NO_GO)}" fill="url(#hatch)" opacity=".5"/>`) + (s.y > 120 ? lbl(Math.max(58, Math.min(302, s.x)), s.y - 84, 'Νεκρή ζώνη', 'sm') : '') +
    at(s.x, s.y, boat(s.h, 0, idealBoom(Math.abs(s.h)), { k: 1.15 })) + windArrow(330, 34, 0);
}
const PATHS = { tack: path('tack'), gybe: path('gybe') };
const GHOSTS = { tack: [0.06, 0.5, 0.94], gybe: [0.06, 0.44, 0.94] };
export function drawCompare(kind, p, words) {
  const all = PATHS[kind], k = 1.15, cy = kind === 'tack' ? 168 : 150;
  const pose = (q, o) => { const m = manoeuvre(kind, q), [x, y] = all[Math.round(q * (all.length - 1))]; return `<g opacity="${o}">${at(180 + x * k, cy + y * k, boat(m.h, 0, 0, { k: 1.25, rot: m.boom, flap: m.flap }))}</g>`; };
  let s = defs + waves([70, 150, 230]) + `<path d="M${all.map(([x, y]) => `${f(180 + x * k)} ${f(cy + y * k)}`).join('L')}" fill="none" stroke="var(--deep)" stroke-width="2.5" stroke-dasharray="2 7" stroke-linecap="round"/>`;
  if (p >= 1) s += GHOSTS[kind].map((q) => pose(q, 1)).join(''); else s += pose(p, 1);
  if (kind === 'gybe' && p > 0.46) s += lbl(180, 286, words.fast);
  return s + topWind;
}
/** From behind: the boom is at head height until you duck. */
export function drawCalls(s, words, kids) {
  const duck = s.has('duck'), over = s.swing ?? 0, bx = 182 + (-96 + 192 * over), headY = duck ? 168 : 116;
  const person = `<path d="M${duck ? 206 : 212} 196L${duck ? 214 : 222} ${headY + 20}H${duck ? 252 : 244}L250 196Z" fill="#f2811d" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/><path d="M${duck ? 222 : 226} ${headY + 24}V192M${duck ? 240 : 238} ${headY + 24}V192M${duck ? 212 : 218} ${headY + 40}H250" stroke="var(--ink)" stroke-width="2"/>${kids ? '<path d="M222 196Q231 206 240 196" fill="none" stroke="var(--ink)" stroke-width="2.5"/>' : ''}<circle cx="233" cy="${headY}" r="16" fill="#e8b98e" stroke="var(--ink)" stroke-width="2.5"/><path d="M218 ${headY - 5}Q233 ${headY - 24} 248 ${headY - 5}" fill="#5a3a1c" stroke="var(--ink)" stroke-width="2.5"/>`;
  return defs + `<path d="M182 24V196" stroke="var(--ink)" stroke-width="5"/><path d="M182 30L${f(bx)} 126L182 122Z" fill="var(--sail)" stroke="var(--ink)" stroke-width="2.5"/><path d="M182 124L${f(bx)} 128" stroke="var(--ink)" stroke-width="7" stroke-linecap="round"/>` +
    (s.has('sheet') ? `<path d="M${f(182 + (bx - 182) * 0.6)} 127L196 190" stroke="var(--hot)" stroke-width="3"/>` : '') + person +
    `<path d="M104 192H262L244 236H122Z" fill="var(--hull)" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/><path d="M-180 232q22-10 45 0t45 0t45 0t45 0t45 0t45 0t45 0t45 0t45 0t45 0t45 0t45 0t45 0t45 0t45 0t45 0V900H-180Z" fill="var(--sea)" stroke="var(--deep)" stroke-width="3"/>` +
    (s.has('shout') ? `<path d="M262 62H350Q356 62 356 68V92Q356 98 350 98H284L262 108L266 98Q258 97 258 90V68Q258 62 264 62Z" fill="var(--card)" stroke="var(--ink)" stroke-width="2"/>` + lbl(307, 85, words.shout, 'sm flat') : '') + lbl(182, 268, words.boom);
}

/* ---------- pictures of the questions, ages 8–12: from the approved prototype ---------- */
const cap = (x) => lbl(160, 178, x);
const compass = '<circle cx="160" cy="90" r="58" fill="var(--card)" stroke="var(--ink)" stroke-width="3"/>' + [['Β', 160, 22], ['Ν', 160, 166], ['Α', 234, 96], ['Δ', 86, 96]].map(([t, x, y]) => lbl(x, y, t)).join('') + '<path d="M160 45L172 90 160 135 148 90Z" fill="var(--hull)" stroke="var(--ink)" stroke-width="2"/>';
const flag = '<path d="M120 170V24" stroke="var(--ink)" stroke-width="5"/><path d="M122 28Q160 14 190 34T250 34V84Q220 98 190 82T122 78Z" fill="var(--hull)" stroke="var(--ink)" stroke-width="3"/>';
const w = (x = 60) => windArrow(x, 60);
const arc = (d) => `<path d="${d}" fill="none" stroke="var(--deep)" stroke-width="4"/>`;
const run = w() + at(170, 82, boat(180, 0, 85, { k: 2.1 })), beam = w() + at(170, 92, boat(90, 0, 45, { k: 2.1 })), boom = at(160, 84, boat(172, 0, 70, { k: 2.1 })) + '<path d="M110 60Q160 12 212 60M200 46L213 61 194 64" fill="none" stroke="var(--hot)" stroke-width="4" stroke-dasharray="8 6"/>';
export const PICS = {
  compass: () => compass,
  'compass-north': () => compass + windArrow(160, 62, 0, '') + lbl(226, 24, 'βοριάς'),
  flag: () => flag,
  'flag-wind': () => flag + '<path d="M20 60H95M80 46L96 60 80 74" fill="none" stroke="var(--deep)" stroke-width="6"/>',
  'bow-to-wind': () => w(250) + at(150, 108, boat(0, 0, 12, { noSail: 1, k: 2.2 })),
  luffing: () => w(250) + at(150, 98, boat(0, 0, 12, { k: 2.2 })) + cap('τρεμοπαίζει'),
  stuck: () => w(250) + at(150, 100, boat(0, 0, 20, { k: 2.2 })),
  'stuck-out': () => w(250) + at(150, 98, boat(62, 0, 22, { k: 2.2 })) + cap('στρίψε στο πλάι'),
  beam: () => beam,
  'beam-name': () => beam + cap('από το πλάι: πλάγια'),
  run: () => run,
  'run-name': () => run + cap('από πίσω: πρίμα'),
  'run-bare': () => w() + at(170, 82, boat(180, 0, 85, { k: 2.1, noSail: 1 })),
  'run-open': () => run + cap('ανοιχτό πανί'),
  'beam-eased': () => w() + at(170, 90, boat(90, 0, 82, { k: 2.1 })) + cap('λασκάρω'),
  'turn-then-ease': () => windArrow(50, 60) + at(130, 86, boat(180, 0, 85, { k: 1.5 })) + at(238, 90, boat(80, 0, 78, { k: 1.5 })) + arc('M165 90H188M180 82L189 90 180 98') + cap('στρίψε, μετά λάσκαρε'),
  'bow-stern': () => at(160, 95, boat(0, 0, 12, { noSail: 1, k: 2.4 })) + lbl(160, 24, 'πλώρη') + lbl(160, 170, 'πρύμνη'),
  tack: () => windArrow(60, 50) + at(110, 115, boat(-50, 0, 14, { k: 1.4 })) + at(230, 115, boat(50, 0, 14, { k: 1.4 })) + arc('M135 60Q170 25 205 60M192 48L206 61 188 66') + cap('μπροστά: η πλώρη'),
  'boom-over': () => boom,
  duck: () => boom + cap('σκύβω!'),
};
