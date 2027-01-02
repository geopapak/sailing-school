import { start, gliding, tick, keep, gap, ghostAt, lesson, pilot, WINDS, LINE, TICK, KN, norm, clamp, idealSheet } from './lap.js';
import { HIKE } from '../../simulator-2026-12/src/sim.js';
import { SAY, SHOW, NOTE, UI } from '../../simulator-2026-12/src/text.js';
import { gustAhead, lee } from '../../simulator-2026-12/src/pilot.js';
import { createSound } from '../../simulator-2026-12/src/sound.js';
import { createRace } from './scene.js';
import { open, meeting, GRACE } from './live.js';
import { advice, calmMind, markAt } from './advice.js';
import { W, PART, HINT, DO, MORE, WHO } from './words.js';
const $ = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)], D = 180 / Math.PI;
const calm = matchMedia('(prefers-reduced-motion:reduce)'), touch = matchMedia('(pointer:coarse)').matches;
const O = { band: 'teens', wind: 'mid', sheet: false, hike: false, hints: true, ghost: true, gap: true, tiller: false, buttons: false, lefty: false, sound: false, quality: 'mid' };
const DEF = { kids: { wind: 'soft', hike: true, hints: true, gap: true }, teens: { wind: 'mid', hike: false, hints: true, gap: true }, adults: { wind: 'mid', hike: false, hints: false, gap: true } };
const I = { rudder: 0, sheet: 0.1, hike: 1, left: false, right: false, up: false, down: false };
let view, L, old, rest = 0, last = 0, state = 'menu', cam = 'chase', wait = 0, hint = '', hintAt = 0, sticky = 0, frames = [], fps = 0, slowFor = 0, dragging = false, note = 0, mind = calmMind;
let auto = null; // the last input of the autopilot while «Δείξε μου» sails, otherwise null
let R = { mode: 'menu', ghost: null }; // this lap: menu, solo, show or friend, and the shadow it is sailed against
let M = null; // the match of two friends on one phone
let V = null; // the meeting with a friend on another device
const noise = createSound(), canvas = $('#sea'), T = (o) => o[O.band];
const nf = new Intl.NumberFormat('el', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const r1 = (t) => Math.round(t * 10) / 10, clock = (t) => { const r = r1(t), m = Math.floor(r / 60); return `${m}:${r - m * 60 < 9.95 ? '0' : ''}${nf.format(r - m * 60)}`; };
const who = (p, cls = '') => `<b class="who ${WHO[p].css} ${cls}">${WHO[p].name} <i aria-hidden="true">${WHO[p].sign}</i></b>`;

// ---------- records: only on this device, and only positions of the boat ----------
const memory = {}, KEY = 'sailing-first-lap-v1:';
const store = { get(k) { try { const t = localStorage.getItem(KEY + k); if (t) return JSON.parse(t); } catch { /* private window or an old browser */ } return memory[k] ?? null; }, set(k, v) { memory[k] = v; try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* stays in memory */ } }, clear() { for (const k in memory) delete memory[k]; try { for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k); } catch { /* nothing kept */ } } };
const mine = (w = O.wind) => `${w}${O.sheet ? '-sheet' : ''}${O.hike ? '-hike' : ''}`;

// ---------- screens ----------
const COMMON = [['hike', 'Βάρος μόνο του'], ['sheet', 'Πανί μόνο του']];
const OWN = [['hints', 'Συμβουλές'], ['lefty', 'Για αριστερόχειρες: τιμόνι δεξιά'], ['tiller', 'Αληθινή λαγουδέρα (στρίβει ανάποδα)'], ['buttons', 'Κουμπιά αντί για συρόμενα'], ['sound', 'Ήχος ανέμου και νερού']];
const SHADE = [['ghost', 'Σκιά του καλύτερου γύρου'], ['gap', 'Διαφορά από τη σκιά, την ώρα που παίζω']];
const options = (list) => `<div class="opts">${list.map(([id, t]) => `<label><input type="checkbox" data-o="${id}" ${O[id] ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
const winds = () => `<fieldset class="winds"><legend>${T(W.wind)}</legend>${[['soft', 'Ήπιος'], ['mid', 'Μέτριος'], ['hard', 'Δυνατός']].map(([w, t]) => `<label><input type="radio" name="wind" value="${w}" ${O.wind === w ? 'checked' : ''}><span><b>${t}</b>${WINDS[w].kn} κόμβοι</span></label>`).join('')}</fieldset>`;
const hands = () => `<ul class="how"><li><b>Τιμόνι:</b> ${O.buttons ? 'κράτα πατημένο ◀ ή ▶' : touch ? 'σύρε αριστερά ή δεξιά' : 'πλήκτρα ← →, ή σύρε'}</li>${O.sheet ? '' : `<li><b>Σκότα:</b> ${O.buttons ? 'κράτα πατημένο Λάσκαρε ή Μάζεψε' : touch ? 'σύρε κάτω για μάζεμα, πάνω για λασκάρισμα' : '↓ μαζεύω, ↑ λασκάρω'}</li>`}${O.hike ? '' : `<li><b>Βάρος:</b> ${touch ? 'τρία κουμπιά' : 'πλήκτρα 1, 2, 3'}</li>`}${touch ? '' : '<li><b>R</b> ξανά, <b>C</b> κάμερα, <b>P</b> παύση</li>'}</ul>`;
function panel(html, cls = '') { const p = $('#panel'); p.innerHTML = `<div class="card ${cls}">${html}</div>`; p.hidden = false; p.scrollTop = 0; $('#hud').hidden = $('#count').hidden = true; const h = p.querySelector('h1'); h.tabIndex = -1; if (navigator.userActivation?.hasBeenActive ?? true) h.focus({ preventScroll: true }); }
function wire(go = {}) {
  for (const c of all('[data-o]')) c.onchange = () => { O[c.dataset.o] = c.checked; sync(); go.change?.(); };
  for (const c of all('[name=wind]')) c.onchange = () => { O.wind = c.value; go.change?.(); };
  for (const id in go) if (id !== 'change' && $('#' + id)) $('#' + id).onclick = go[id];
}
function band(b) { O.band = b; document.body.dataset.band = b; Object.assign(O, { sheet: false, ...DEF[b] }); menu(); }
function bestLine() { const g = store.get(mine()); return g ? `Ρεκόρ: <b>${clock(g.time)}</b> <span class="small">Η επίδειξη κάνει ${clock(WINDS[O.wind].demo)}</span>` : 'Χωρίς ρεκόρ ακόμη'; }
function menu() {
  if (M) { Object.assign(O, M.home); M = null; saveMatch(); } backdrop();
  panel(`<h1>${T(W.title)}</h1><p class="lead">${T(W.lead)}</p>${winds()}<p class="best" id="best">${bestLine()}</p>
    <div class="row"><button class="btn big" id="go">Ξεκίνα</button><button class="btn alt" id="two">Με φίλο</button><button class="btn alt" id="show">Δείξε μου</button></div>
    <details><summary>Χειριστήρια και βοήθειες</summary>${hands()}${options([...COMMON, ...OWN, ...SHADE])}<p class="small">${T(W.keep)}</p><div class="row"><button class="btn alt" id="wipe">Σβήσε τους χρόνους μου</button></div></details>
    <p class="small">${T(W.ghost)}</p><p class="small">${T(W.easy)} ${T(UI.sea)}</p>`);
  wire({ go: () => solo(), two: friend, show, wipe: () => { store.clear(); $('#best').textContent = 'Οι χρόνοι σβήστηκαν'; }, change: () => { $('#best').innerHTML = bestLine(); document.querySelector('.how').outerHTML = hands(); if (L.wind !== O.wind) backdrop(); } });
}
function backdrop() { state = 'menu'; noise.play(false); R = { mode: 'menu', ghost: null }; put(O.wind); auto = pilot(L, null); cam = 'chase'; }
function put(wind) { L = start(wind); old = L.s; rest = 0; view?.reset([[0, L.c.leg]]); view?.setColor(paint()); mind = calmMind; }
const paint = () => R.mode === 'friend' ? WHO[M.turn].color : R.mode === 'live' ? WHO[V.me].color : '#e0552c';
/** How the other boat looks: pale for a shadow, in full colour for somebody who sails now. */
function dress() { const f = R.mode === 'friend' ? WHO[1 - M.turn] : R.mode === 'live' ? WHO[1 - V.me] : null; view.dress(f ? { color: f.color, name: `${f.name} ${f.sign}`, real: R.mode === 'live' } : { color: '#7f99a5', name: 'Σκιά' }); }

function solo(again) { R = { mode: 'solo', ghost: O.ghost ? store.get(mine()) : null }; if (R.ghost) dress(); launch(again ? 2 : 3); }
function show() { R = { mode: 'show', ghost: null }; launch(2); auto = pilot(L, null); sync(); }
/** To the line: the boat glides in while the numbers count, and the player can already set the sail. */
function launch(secs) {
  put(O.wind); auto = null; wait = secs; I.rudder = 0; I.sheet = idealSheet(L.s) + (O.wind === 'hard' ? 0.1 : 0); cam = 'chase'; hint = ''; // in strong wind with the sheet in hand, not hard in
  sticky = note = 0;
  if (secs > 2 && !calm.matches) view.turn(Math.atan2(-L.s.x, L.c.leg) - L.s.psi); // first a look at the mark, then ahead
  const crew = Math.abs(L.s.crew); I.hike = HIKE.reduce((b, h, i) => Math.abs(h - crew) < Math.abs(HIKE[b] - crew) ? i : b, 0);
  sail('count'); say(R.mode === 'show' ? T(SHOW.start) : O.hints || R.mode === 'friend' || R.mode === 'live' || !store.get(mine()) ? T(HINT.up) : '', secs + 0.5); instruments(true);
}
function sail(to = R.was ?? 'play') { state = to; $('#panel').hidden = true; $('#hud').hidden = false; $('#count').hidden = to !== 'count'; sync(); noise.play(O.sound); canvas.focus({ preventScroll: true }); }
function take() { if (!auto || state === 'menu') return; auto = null; R = { mode: 'taken', ghost: null }; I.rudder = 0; hint = ''; sync(); say(T(SAY.yours), 2.5); }
function pause() {
  if (state !== 'play' && state !== 'count') return; if (R.mode === 'live') { letGo(); if (!document.hidden) liveMenu(); return; } R.was = state; state = 'pause'; letGo(); noise.play(false); const f = R.mode === 'friend';
  panel(`<h1>Παύση</h1>${f ? `<p>Παίζει το ${who(M.turn)}. Ο χρόνος έχει σταματήσει.</p>` : ''}<div class="row"><button class="btn" id="go">Συνέχεια</button>${auto ? '<button class="btn alt" id="mine">Παίζω εγώ</button>' : f ? '<button class="btn alt" id="drop">Αφήνω αυτόν τον γύρο</button>' : '<button class="btn alt" id="again">Ξανά</button>'}<button class="btn alt" id="back">${f ? 'Τέλος αγώνα' : 'Μενού'}</button></div>${options(f ? OWN : [...COMMON, ...OWN, ...SHADE])}${f ? '<p class="small">Το βάρος και το πανί είναι ίδια και για τους δύο, γι’ αυτό δεν αλλάζουν στη μέση.</p>' : '<p class="small">Αν αλλάξεις βάρος ή πανί, ο γύρος ξεκινά από την αρχή.</p>'}`);
  const helps = mine(); wire({ go: () => (!f && !auto && mine() !== helps ? solo() : sail()), again: () => solo(true), back: menu, mine: () => { sail(); take(); }, drop: () => done(Infinity), change: keepGrip });
}

// ---------- the end of a lap ----------
const diff = (a, b) => { const d = r1(r1(a) - r1(b)); return d === 0 ? 'ίσα' : `${d < 0 ? '−' : '+'}${nf.format(Math.abs(d))}″`; };
function table(cols, race) { // columns: [heading, lap]. Against the record: the difference. Between friends: a tick on the faster
  const ok = cols.every(([, l]) => isFinite(l.time)), two = cols.length > 1 && !race, win = (f, i) => race && ok && r1(f(cols[i][1])) < r1(f(cols[1 - i][1])), row = (t, f) => `<tr><th scope="row">${t}</th>${cols.map(([, l], i) => `<td ${win(f, i) ? 'class="win"' : ''}>${isFinite(l.time) ? clock(f(l)) : '–'}</td>`).join('')}${two ? `<td>${diff(f(cols[0][1]), f(cols[1][1]))}</td>` : ''}</tr>`;
  return `<div class="times" role="region" aria-label="Χρόνοι" tabindex="0"><table><thead><tr><td></td>${cols.map(([h]) => `<th scope="col">${h}</th>`).join('')}${two ? '<th scope="col">Διαφορά</th>' : ''}</tr></thead><tbody>${row(T(PART)[0], (l) => l.up)}${row(T(PART)[1], (l) => l.time - l.up)}${row(T(PART)[2], (l) => l.time)}</tbody></table></div>`;
}
const picture = (key) => `<canvas id="map" width="640" height="470" role="img" aria-label="Η πορεία από ψηλά"></canvas><p class="key">${key}<i class="wind"></i> άνεμος</p>`;
function done(time) {
  const lap = { ...keep(L), time }; letGo(); noise.play(false); $('#count').hidden = true;
  if (R.mode === 'friend') { lapOf(lap); return; } if (R.mode === 'live') { lapLive(lap); return; }
  state = 'end';
  if (R.mode === 'show' || R.mode === 'taken') {
    panel(`<h1>${R.mode === 'show' ? `Έτσι γίνεται: ${clock(lap.time)}` : clock(lap.time)}</h1><p class="lead">${R.mode === 'show' ? 'Αυτόν τον γύρο τον έκανε το παιχνίδι.' : 'Ξεκίνησε το παιχνίδι και συνέχισες εσύ, γι’ αυτό δεν μετρά για ρεκόρ.'}</p><div class="row"><button class="btn big" id="go">Παίζω εγώ</button><button class="btn alt" id="back">Μενού</button></div>${picture('<i></i> πορεία ')}`);
    map([[L.track, '#0e4f6b', []]]); wire({ go: () => solo(), back: menu }); return;
  }
  const before = store.get(mine()), better = !before || r1(lap.time) < r1(before.time), l = lesson(L), text = T(MORE[l] ?? NOTE[l]);
  if (better) store.set(mine(), lap);
  const d = before ? nf.format(Math.abs(r1(lap.time) - r1(before.time))) : '', line = !before ? T(W.first) : better ? T(W.record)(d) : r1(lap.time) === r1(before.time) ? T(W.same) : T(W.slower)(d);
  panel(`<h1><span class="time">${clock(lap.time)}</span></h1><p class="lead">${line}</p><div class="row"><button class="btn big" id="again">Ξανά</button><button class="btn alt" id="two">Με φίλο</button><button class="btn alt" id="back">Μενού</button></div>
    <p>${l === 'good' ? '' : '<b>Για την επόμενη φορά:</b> '}${text}</p>${table(before ? [['Τώρα', lap], ['Ρεκόρ', before]] : [['Τώρα', lap]])}${picture(`<i></i> εσύ ${before ? '<i class="sh"></i> το ρεκόρ ' : ''}`)}`);
  map([...(before ? [[before.track, '#7b4a9c', [3, 11]]] : []), [lap.track, '#0e4f6b', []]]);
  wire({ again: () => solo(true), two: friend, back: menu });
}
function map(paths) {
  const x = $('#map').getContext('2d'), { leg } = L.c, pts = paths.flatMap(([t]) => t), xs = [...pts.map((p) => p[0]), -LINE, LINE], ys = [...pts.map((p) => p[1]), leg, 0];
  const x0 = Math.min(...xs) - 5, x1 = Math.max(...xs) + 5, y0 = Math.min(...ys) - 6, y1 = Math.max(...ys) + 6, k = Math.min(600 / (x1 - x0), 440 / (y1 - y0)), px = (p) => [320 + (p[0] - (x0 + x1) / 2) * k, 235 - (p[1] - (y0 + y1) / 2) * k];
  x.fillStyle = '#cfe6ea'; x.fillRect(0, 0, 640, 470); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#fff'; x.lineWidth = 5; x.setLineDash([10, 10]); x.beginPath(); x.moveTo(...px([-LINE, 0])); x.lineTo(...px([LINE, 0])); x.stroke();
  for (const [t, color, dash] of paths) { x.strokeStyle = color; x.lineWidth = 6; x.setLineDash(dash); x.beginPath(); t.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...px(p))); x.stroke(); }
  x.setLineDash([]); const dot = (p, c, r) => { x.fillStyle = c; x.strokeStyle = '#17262f'; x.lineWidth = 3; x.beginPath(); x.arc(...px(p), r, 0, 7); x.fill(); x.stroke(); };
  dot([0, leg], '#ff5a12', 12); dot([-LINE, 0], '#ffc814', 9); dot([LINE, 0], '#ffc814', 9);
  x.strokeStyle = '#17262f'; x.lineWidth = 4; x.beginPath(); x.moveTo(606, 18); x.lineTo(606, 62); x.moveTo(595, 50); x.lineTo(606, 63); x.lineTo(617, 50); x.stroke();
}

// ---------- two friends ----------
function friend() {
  backdrop(); const old = O.band !== 'kids';
  panel(`<h1>Με φίλο</h1><div class="list"><button id="hot"><b>Στο ίδιο κινητό</b><span>Με τη σειρά. Ο δεύτερος κυνηγά τη σκιά του πρώτου.</span></button>${old ? '<button id="net"><b>Ζωντανά, σε δύο συσκευές</b><span>Ξεκινάτε μαζί, ο καθένας στη δική του.</span></button>' : ''}</div><div class="row"><button class="btn alt" id="back">Πίσω</button></div>${old ? '' : '<p class="small">Ζωντανά, σε δύο συσκευές, παίζουμε από 13 ετών.</p>'}`);
  wire({ hot, net: live, back: menu });
}
function hot() {
  const old = savedMatch();
  panel(`<h1>Στο ίδιο κινητό</h1>${old ? `<div class="row"><button class="btn" id="more">Συνεχίστε τον αγώνα, ${old.M.score.join('–')}</button></div>` : ''}<p class="lead">${T(W.friend)}</p><p>Ο ένας είναι το ${who(0)}, ο άλλος το ${who(1)}. Πρώτο παίζει το ${who(0)}.</p>${winds()}
    <div class="row"><button class="btn big" id="go">Ξεκινάμε</button><button class="btn alt" id="back">Πίσω</button></div><ul class="how">${T(W.rules).map((t) => `<li>${t}</li>`).join('')}</ul><details><summary>Βοήθειες, ίδιες και για τους δύο</summary>${options(COMMON)}</details>`);
  wire({ back: friend, change: () => { if (L.wind !== O.wind) backdrop(); }, go: () => { M = { score: [0, 0], round: 1, first: 0, turn: 0, laps: [null, null], best: [null, null], holds: 0, own: [grip(), grip()], home: grip() }; seat(0); ready(); }, more: () => { Object.assign(O, old.set); M = old.M; seat(M.turn); hand(`${score(M.score)}<p>Συνεχίζετε από εκεί που μείνατε.</p>`); } });
}
function ready() { // this player's lap
  const other = M.laps[1 - M.turn]; R = { mode: 'friend', ghost: other && isFinite(other.time) ? other : null };
  if (R.ghost) dress(); M.holds = M.turn; launch(3);
}
const HANDS = ['hints', 'lefty', 'tiller', 'buttons'], grip = () => Object.fromEntries(HANDS.map((k) => [k, O[k]]));
/** This player sits at the tiller, with their own controls. */
function seat(p) { M.turn = p; Object.assign(O, M.own[p]); sync(); }
const keepGrip = () => { if (M) M.own[M.turn] = grip(); };
// The match stays in this tab, so that a reload or a phone call does not end it.
const MATCH = 'sailing-first-lap-match';
function saveMatch() { try { if (M) sessionStorage.setItem(MATCH, JSON.stringify({ M, set: { band: O.band, wind: O.wind, sheet: O.sheet, hike: O.hike } })); else sessionStorage.removeItem(MATCH); } catch { /* a private window: the match lives as long as the page */ } }
function savedMatch() { try { const k = JSON.parse(sessionStorage.getItem(MATCH)); return k?.M?.score && k.set.band === O.band ? k : null; } catch { return null; } }
/** «Give the phone to …»: always before somebody else's lap. */
function hand(text = '') {
  const q = M.turn; state = 'hand'; put(O.wind);
  panel(`<h1>Δώσε το κινητό στο ${who(q)}</h1>${text}<div class="row"><button class="btn big ${WHO[q].css}" id="go">Είμαι το ${WHO[q].name}, πάμε</button><button class="btn alt" id="back">Τέλος αγώνα</button></div><details><summary>Τα δικά μου χειριστήρια</summary>${options(OWN)}</details><p class="small">Γύρος ${M.round}. Χωρίς βιασύνη: ο χρόνος ξεκινά στη γραμμή.</p>`, WHO[q].css);
  wire({ go: ready, back: menu, change: keepGrip });
}
const score = (n) => `<p class="score" aria-label="Σκορ: Πορτοκαλί ${n[0]}, Μπλε ${n[1]}">${who(0)} <span>${n[0]} – ${n[1]}</span> ${who(1)}</p>`;
function lapOf(lap) {
  const p = M.turn, q = 1 - p; M.laps[p] = lap; state = 'hand'; const out = !isFinite(lap.time);
  if (!M.laps[q]) { // the other one has not sailed this round
    seat(q); saveMatch();
    hand(`<p class="lead">${out ? `Το ${who(p)} δεν τερμάτισε. Αρκεί ένας ολόκληρος γύρος.` : `Στόχος: <span class="time">${clock(lap.time)}</span>`}</p>${out ? '' : `<p>Η σκιά δείχνει πού ήταν το ${who(p)}. Είναι χρονόμετρο: δεν σε ακουμπά και δεν σου κόβει τον άνεμο.</p>`}`); return;
  }
  const a = r1(M.laps[0].time), b = r1(M.laps[1].time), tie = a === b, w = a < b ? 0 : 1, l = 1 - w;
  if (!tie) M.score[w]++; const was = [...M.score], over = M.score[w] === 2, kind = tie ? '' : kindly(w, l), laps = M.laps; for (const i of [0, 1]) if (isFinite(laps[i].time) && !(M.best[i]?.time <= laps[i].time)) M.best[i] = laps[i];
  const next = tie ? M.first : w; if (!tie) { M.first = w; M.round++; } seat(next); M.laps = [null, null]; if (over) Object.assign(M, { score: [0, 0], round: 1, best: [null, null] }); saveMatch();
  panel(`<h1>${tie ? (isFinite(a) ? 'Ισοπαλία! Ο γύρος ξαναπαίζεται' : 'Κανείς δεν τερμάτισε. Ο γύρος ξαναπαίζεται') : over ? `Νίκη για το ${who(w)}` : `Ο γύρος πάει στο ${who(w)}`}</h1>${score(was)}${kind ? `<p class="lead">${kind}</p>` : ''}
    <div class="row">${over ? `<button class="btn big" id="go">Ρεβάνς</button><button class="btn alt" id="back">Μενού</button>` : `<button class="btn big ${WHO[next].css}" id="go">${M.holds === next ? 'Επόμενος γύρος' : `Είμαι το ${WHO[next].name}, πάμε`}</button><button class="btn alt" id="back">Τέλος αγώνα</button>`}</div>
    ${over ? '' : `<p>${M.holds === next ? `Το ${who(next)} ξεκινά πρώτο και κρατά ήδη το κινητό.` : `Δώσε το κινητό στο ${who(next)}: ξεκινά πρώτο.`}</p>`}${table([[`${WHO[0].name} ${WHO[0].sign}`, laps[0]], [`${WHO[1].name} ${WHO[1].sign}`, laps[1]]], true)}${picture(`<i class="o"></i> ${WHO[0].name} <i class="b"></i> ${WHO[1].name} `)}`);
  map([[laps[0].track, '#c2410c', []], [laps[1].track, '#2456a6', [3, 11]]]);
  wire({ back: menu, go: () => { if (over && M.holds !== next) hand('<p class="lead">Ξεκινά όποιος κέρδισε.</p>'); else ready(); } });
}
/** Something true and good about the lap of the one who came second. Never invented. */
function kindly(w, l) {
  const a = M.laps[l], b = M.laps[w], was = M.best[l]; if (!isFinite(a.time)) return '';
  if (was && r1(a.time) < r1(was.time)) return `Το ${who(l)} βελτίωσε τον χρόνο του κατά ${nf.format(r1(was.time) - r1(a.time))}″.`;
  if (r1(a.up) < r1(b.up)) return `Το ${who(l)} έφτασε πρώτο στη σημαδούρα.`; if (r1(a.time - a.up) < r1(b.time - b.up)) return `Το ${who(l)} ήταν πιο γρήγορο στον γυρισμό.`;
  return r1(a.time) - r1(b.time) < 3 ? `Σας χώρισαν μόλις ${nf.format(r1(a.time) - r1(b.time))}″.` : '';
}

// ---------- two friends, two devices ----------
const PASS = 'Τα σκάφη περνούν το ένα μέσα από το άλλο και δεν κόβουν τον άνεμο. Κερδίζει ο καλύτερος χρόνος.', LIMIT = 90;
const other = () => 1 - V.me, tag = (p) => `${WHO[p].name} ${WHO[p].sign}`;
async function live() {
  const own = { wind: O.wind, sheet: O.sheet, hike: O.hike }, ask = {}; V = { ask, own, page: 'open', me: 0 };
  panel(`<h1>Ζωντανά με φίλο</h1><p class="lead">Συνδέομαι…</p><div class="row"><button class="btn alt" id="back">Πίσω</button></div>`); wire({ back: () => quit(friend) });
  const room = await open(); if (V?.ask !== ask) return;
  if (!room) { panel(`<h1>Ζωντανά με φίλο</h1><p class="lead">Εδώ δεν γίνεται σύνδεση.</p><p>Η δοκιμή δουλεύει μόνο μέσα από την ιδιωτική σελίδα, με λογαριασμό Claude και στις δύο συσκευές. Αν είσαι ήδη εκεί, δοκίμασε ξανά σε λίγο.</p><div class="row"><button class="btn" id="go">Δοκίμασε ξανά</button><button class="btn alt" id="back">Πίσω</button></div>`); wire({ go: live, back: () => quit(friend) }); return; }
  V.page = 'lobby'; V.meet = meeting(room, { change: (N) => { if (V?.ask === ask) met(N); } }); V.meet.look();
}
function quit(to = menu) { V?.meet?.leave(); if (V) Object.assign(O, V.own); V = null; R = { mode: 'menu', ghost: null }; to(); }
/** Every time something changes in the room, and twice a second. */
function met(N) {
  const { meet } = V; if (!meet) return; V.me = N.host ? 0 : 1;
  if (N.failed) { V.page = 'broken'; panel(`<h1>Η σύνδεση έκλεισε</h1><p class="lead">Η σελίδα δεν μπορεί να μιλήσει με την άλλη συσκευή.</p><div class="row"><button class="btn" id="go">Δοκίμασε ξανά</button><button class="btn alt" id="back">Μενού</button></div>`); wire({ go: () => { quit(live); }, back: () => quit() }); return; }
  if (['lap', 'wait', 'result'].includes(V.page) && (!N.paired || N.ep !== V.ep)) { const mid = V.page !== 'result'; V.page = 'broken'; state = 'hand'; letGo(); noise.play(false); panel(`<h1>${N.online ? 'Ο φίλος σου έφυγε' : 'Κόπηκε η σύνδεση'}</h1><p class="lead">${mid ? 'Ο γύρος δεν μετρά για κανέναν.' : 'Ο αγώνας σταμάτησε εδώ.'}</p><div class="row"><button class="btn" id="go">Περίμενέ τον ξανά</button><button class="btn alt" id="back">Μενού</button></div>`); wire({ go: () => { V.page = 'lobby'; V.sig = ''; met(N); }, back: () => quit() }); return; }
  if (N.paired && N.go === meet.key() && V.started !== `${N.ep}:${N.go}`) { V.started = `${N.ep}:${N.go}`; V.ep = N.ep; V.page = 'lap'; Object.assign(O, N.set); R = { mode: 'live', ghost: null }; dress(); launch(4); return; }
  if (V.page === 'lobby') lobby(N); else if (V.page === 'wait') { if (meet.settled()) roundLive(N); else waitLine(N); } else if (V.page === 'result') readyLine(N);
  else if (V.page === 'lap') { if (N.lost && V.cut !== N.lost && Date.now() - N.lost > 2000) { V.cut = N.lost; say(`Κόπηκε η σύνδεση με τον φίλο σου. Περιμένουμε ως ${GRACE} δευτερόλεπτα.`, 4); } /* shorter breaks are normal */ const t = N.theirs[N.mine.length]; if (state === 'play' && t > 0) { const left = t + LIMIT - L.time; if (left <= 0) done(Infinity); else if (left < 30 && V.warned !== V.started) { V.warned = V.started; say('Ο φίλος σου τερμάτισε. Έχεις ακόμη μισό λεπτό.', 4); } } }
}
function lobby(N) {
  const sig = [N.online, N.paired, N.host, N.full, N.gone, N.ep, N.set.wind, N.set.hike, N.set.sheet, N.ready, N.theirReady].join(); if (sig === V.sig) return; V.sig = sig; if (N.paired && L.wind !== N.set.wind) { O.wind = N.set.wind; backdrop(); }
  const back = '<button class="btn alt" id="back">Πίσω</button>', hold = document.activeElement?.closest?.('[name=wind],[data-o]')?.value;
  if (!N.paired) { panel(`<h1>Ζωντανά με φίλο</h1><p class="lead">${!N.online ? 'Συνδέομαι…' : N.full ? 'Παίζουν ήδη δύο. Μόλις φύγει κάποιος, μπαίνεις εσύ.' : 'Περιμένω τον φίλο σου…'}</p><ol class="how"><li>Άνοιξε την ίδια σελίδα και στη δεύτερη συσκευή.</li><li>Πάτα κι εκεί «Με φίλο» και «Ζωντανά, σε δύο συσκευές».</li></ol><div class="row">${back}</div><p class="small">Στην άλλη συσκευή πάνε μόνο η θέση του σκάφους και ο χρόνος. Όχι όνομα, όχι μηνύματα.</p>`); wire({ back: () => quit(friend) }); return; }
  Object.assign(O, N.set); const waits = N.ready === V.meet.key();
  panel(`<h1>Βρεθήκατε!</h1><p class="lead">Είσαι το ${who(V.me)}. Ο φίλος σου είναι το ${who(other())}.</p>${N.host && !waits ? winds() : `<p>Άνεμος: <b>${{ soft: 'Ήπιος', mid: 'Μέτριος', hard: 'Δυνατός' }[N.set.wind]}, ${WINDS[N.set.wind].kn} κόμβοι</b>${N.host ? '' : '. Τον διαλέγει ο φίλος σου.'}</p>`}
    <div class="row"><button class="btn big ${WHO[V.me].css}" id="go" ${waits ? 'disabled' : ''}>${waits ? 'Περιμένω τον φίλο σου…' : 'Είμαι εδώ, πάμε'}</button>${back}</div>${N.theirReady === V.meet.key() && !waits ? '<p><b>Ο φίλος σου περιμένει.</b></p>' : ''}<p class="small">Κερδίζει όποιος πάρει δύο γύρους. ${PASS} Παύση δεν υπάρχει.</p>${N.host && !waits ? `<details><summary>Βοήθειες, ίδιες και για τους δύο</summary>${options(COMMON)}</details>` : ''}`);
  wire({ back: () => quit(friend), go: () => V.meet.ready(), change: () => { V.meet.choose({ wind: O.wind, sheet: O.sheet, hike: O.hike }); } }); if (hold) document.querySelector(`[name=wind][value="${hold}"]`)?.focus();
}
function liveMenu() { // the race goes on behind it
  panel(`<h1>Ο αγώνας τρέχει</h1><p>Στον ζωντανό αγώνα δεν υπάρχει παύση.</p><div class="row"><button class="btn big" id="go">Πίσω στο τιμόνι</button><button class="btn alt" id="drop">Αφήνω αυτόν τον γύρο</button><button class="btn alt" id="back">Τέλος αγώνα</button></div>${options(OWN)}`);
  wire({ go: () => { $('#panel').hidden = true; $('#hud').hidden = false; $('#count').hidden = state !== 'count'; sync(); noise.play(O.sound); canvas.focus({ preventScroll: true }); }, drop: () => done(Infinity), back: () => quit() });
}
function lapLive(lap) { state = 'hand'; V.page = 'wait'; V.lap = lap; V.track = L; panel(`<h1>${isFinite(lap.time) ? `<span class="time">${clock(lap.time)}</span>` : 'Άφησες τον γύρο'}</h1><p class="lead" id="wait" role="status"></p><div class="row"><button class="btn alt" id="back">Τέλος αγώνα</button></div>`); wire({ back: () => quit() }); V.meet.lap(lap.time); }
function waitLine(N) { const s = N.other.last, e = $('#wait'); if (!e) return; const left = s ? Math.max(0, Math.round(N.go && s[8] >= L.c.leg ? s[2] : L.c.leg * 2 - s[8])) : 0; e.textContent = N.lost ? 'Κόπηκε η σύνδεση με τον φίλο σου. Περιμένουμε λίγο.' : `Το ${tag(other())} είναι ακόμα στο νερό${s ? `, περίπου ${left} μ. από τη γραμμή` : ''}.`; }
function roundLive(N) {
  V.page = 'result'; const { w, each } = V.meet.score(), e = each[each.length - 1], me = V.me, a = N.mine[N.mine.length - 1], b = N.theirs[N.mine.length - 1], over = Math.max(...w) === 2, was = Math.min(...N.mine.slice(0, -1).filter((t) => t > 0), Infinity); V.over = over;
  const line = e === 1 && a > 0 && a < was && was < Infinity ? `Βελτίωσες τον χρόνο σου κατά ${nf.format(r1(was) - r1(a))}″.` : e >= 0 && a > 0 && b > 0 ? `Διαφορά: ${nf.format(Math.abs(r1(a) - r1(b)))}″.` : '';
  panel(`<h1>${e < 0 ? (a > 0 ? 'Ισοπαλία! Κανείς δεν παίρνει τον γύρο' : 'Κανείς δεν τερμάτισε') : over ? (e === 0 ? 'Κέρδισες τον αγώνα!' : `Νίκη για το ${who(other())}`) : e === 0 ? 'Πήρες τον γύρο!' : `Ο γύρος πάει στο ${who(other())}`}</h1><p class="score">${who(me)} <span>${w[0]} – ${w[1]}</span> ${who(other())}</p>${line ? `<p class="lead">${line}</p>` : ''}
    <div class="row"><button class="btn big ${WHO[me].css}" id="go">${over ? 'Ρεβάνς' : 'Επόμενος γύρος'}</button><button class="btn alt" id="back">Τέλος αγώνα</button></div><p id="wait" role="status"></p>
    <div class="times" role="region" aria-label="Χρόνοι" tabindex="0"><table><thead><tr><th scope="col">Εσύ, ${WHO[me].name}</th><th scope="col">${WHO[other()].name}</th></tr></thead><tbody><tr><td>${a > 0 ? clock(a) : '–'}</td><td>${b > 0 ? clock(b) : '–'}</td></tr></tbody></table></div>${picture('<i></i> εσύ ')}`);
  map([[V.track.track, '#0e4f6b', []]]); wire({ back: () => quit(), go: () => { if (V.over) { V.over = false; V.meet.again(); } V.meet.ready(); readyLine(V.meet.N); } }); readyLine(N);
}
function readyLine(N) { const b = $('#go'), e = $('#wait'); if (!b || !e) return; const key = V.over ? (N.m + 1) * 100 + 1 : V.meet.key(), me = N.ready === key; b.disabled = me; e.textContent = me ? 'Περιμένω τον φίλο σου…' : N.theirReady === key ? 'Ο φίλος σου περιμένει για τον επόμενο.' : ''; }

// ---------- what is said on the water ----------
function say(text, secs = 0) { if (text === hint) return; hint = text; hintAt = performance.now(); if (secs) sticky = hintAt + secs * 1000; const h = $('#hint'); h.textContent = text; h.hidden = !text; }
function split() { if (R.mode === 'live') { const d = r1(V.meet.N.other.gap(L)); return d ? ` ${nf.format(Math.abs(d))}″ ${d < 0 ? 'μπροστά' : 'πίσω'} από το ${tag(other())}.` : ''; } const g = R.ghost; return g ? ` ${diff(L.up, g.up) === 'ίσα' ? 'Ίσα με τη σκιά.' : `${nf.format(Math.abs(r1(r1(L.up) - r1(g.up))))}″ ${L.up < g.up ? 'μπροστά από τη σκιά' : 'πίσω από τη σκιά'}.`}` : ''; }
function narrate() {
  const now = performance.now(), e = L.events.find((n) => ['tack', 'gybe'].includes(n)); if (L.events.includes('round')) { say(T(HINT.down), 3.5); return; }
  if (e && now > sticky - 2000) { say(T(SHOW[e]), 3); return; } if (now < sticky || now - hintAt < 2400) return;
  const s = L.s, l = lee(s), m = l > 14 ? 'ease' : gustAhead(s) ? 'gust' : Math.abs(s.twa) * D < 62 ? 'close' : Math.abs(s.twa) * D > 115 ? 'run' : 'steady'; say(T(SHOW[m]));
}
function advise() {
  if (auto) { narrate(); return; } const now = performance.now(), s = L.s;
  const learner = O.hints || (R.mode === 'solo' && !store.get(mine())), rudder = O.tiller ? -I.rudder : I.rudder; let key; [key, mind] = advice(L, mind, rudder, O.hike ? null : I.hike);
  for (const e of L.events) {
    if (e === 'round') say(`${clock(L.up)}.${split()} ${T(HINT.down)}`, 5); else if (e === 'capsize') say(T(HINT.flip), 5.5); else if (e === 'righted') { I.sheet = 0.7; if (!tiller.dataset.on) I.rudder = 0; // a finger that is still there keeps steering
      say(T(HINT.back), 4); }
    else if (e === 'wide') say(T(HINT.wide), 6); else if (e === 'slam') say(T(SAY.slam), 5); else if (learner && (e === 'gybe' || e === 'gybeLoose')) say(T(SAY[e]), 2.6);
  }
  const side = /[RL]$/.test(key) ? key.slice(-1) : '', word = side ? key.slice(0, -1) : key, urgent = ['stuck', 'go', 'hold', 'straight', 'heel', 'windward', 'tack'].includes(word);
  if (s.capsized || (now < sticky && !(urgent && learner))) return; if (!learner && !['out', 'stuck', 'go'].includes(word)) { if (hint) say(''); return; }
  const right = (side === 'R') !== (word === 'stuck' && O.tiller); // where the words name the tiller, the side of the finger
  const text = !word ? '' : word === 'windward' && O.hike ? T(SAY.windwardAuto) : DO[word] ? T(DO[word])(right ? 'δεξιά' : 'αριστερά') : word === 'turn' ? T(HINT.turn) : T(SAY[word]);
  if (text !== hint && now - hintAt > (urgent ? 300 : 1300)) { say(text); sticky = Math.min(sticky, now); }
}

// ---------- controls: the same as in the approved simulator ----------
const tiller = $('#tiller'), sheet = $('#sheet'), afloat = () => state === 'play' || state === 'count';
function letGo() { I.rudder = 0; I.left = I.right = I.up = I.down = dragging = false; }
function drag(el, move, end, free) {
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.dataset.on = 1; if (!free) take(); move(e, true); });
  el.addEventListener('pointermove', (e) => { if (el.dataset.on) move(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => { if (el.dataset.on) { delete el.dataset.on; end?.(); } });
}
drag(tiller, (e) => { const r = tiller.getBoundingClientRect(); I.rudder = clamp(((e.clientX - r.left) / r.width * 2 - 1) / 0.72, -1, 1); }, () => { I.rudder = 0; });
drag(sheet, (e) => { const r = sheet.getBoundingClientRect(); I.sheet = clamp(1 - (e.clientY - r.top - 22) / (r.height - 44), 0, 1); });
for (const b of all('[data-hold]')) { const k = b.dataset.hold; drag(b, () => { I[k] = true; }, () => { I[k] = false; }); b.onclick = (e) => { if (e.detail === 0) { take(); I[k] = true; setTimeout(() => { I[k] = false; }, 350); } }; }
let px = 0; drag(canvas, (e, first) => { if (!afloat()) return; if (!first) view.turn((e.clientX - px) * 0.006); px = e.clientX; dragging = true; }, () => { dragging = false; }, true);
/** At the first touch, not at the click: a phone sends no click from a second finger while the first one steers. */
function tap(b, go) { let fired = false; b.addEventListener('pointerdown', (e) => { if (e.button) return; fired = true; go(); }); b.onclick = (e) => { if (e.detail && fired) { fired = false; return; } go(); }; }
for (const b of all('[data-hike]')) tap(b, () => { take(); I.hike = +b.dataset.hike; sync(); });
tap($('#pause'), pause); tap($('#redo'), () => solo(true)); const mute = () => { O.sound = !O.sound; noise.play(O.sound); sync(); heard(); }; $('#snd').onclick = mute; $('#snd').addEventListener('pointerup', (e) => { if (!e.isPrimary) mute(); }); // a second finger makes no click tap($('#cam'), flip);
function heard() {
  if (!O.sound) { say('Ήχος κλειστός.', 1.5); return; } const from = noise.played;
  setTimeout(() => { if (O.sound && afloat()) say(noise.state === 'running' && noise.played > from ? 'Ήχος ανοιχτός. Δεν ακούς; Δυνάμωσε την ένταση.' : 'Η συσκευή δεν αφήνει τον ήχο να παίξει.', 4); }, 700);
}
function flip() { cam = cam === 'top' ? 'chase' : 'top'; sync(); }
function sync() {
  const b = O.buttons; document.body.dataset.buttons = b ? 1 : ''; document.body.dataset.lefty = O.lefty ? 1 : ''; tiller.hidden = b; $('#tbtns').hidden = !b; $('#sheetbox').hidden = O.sheet || b; $('#sbtns').hidden = O.sheet || !b; $('#hike').hidden = O.hike || !!auto; $('#snd').setAttribute('aria-pressed', O.sound); $('#redo').hidden = R.mode !== 'solo';
  $('#knob').textContent = auto ? 'Πιάσε' : 'Τιμόνι'; for (const [k, a, c] of [['left', 'αριστερά', 'δεξιά'], ['right', 'δεξιά', 'αριστερά']]) $(`[data-hold=${k}]`).setAttribute('aria-label', O.tiller ? `Λαγουδέρα ${a}, στρίβει ${c}` : `Τιμόνι ${a}`);
  for (const h of all('[data-hike]')) h.setAttribute('aria-pressed', +h.dataset.hike === I.hike); $('#cam').textContent = cam === 'top' ? 'Από πίσω' : 'Από ψηλά'; document.body.dataset.turn = R.mode === 'friend' ? WHO[M.turn].css : R.mode === 'live' ? WHO[V.me].css : ''; const stop = R.mode === 'live' ? 'Μενού' : 'Παύση'; $('#pause').setAttribute('aria-label', stop); $('#pause span').textContent = stop;
}
const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
addEventListener('keydown', (e) => {
  if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey && ((afloat() && R.mode === 'solo') || (state === 'end' && $('#again')))) { solo(true); return; }
  if (state === 'pause' && (e.code === 'KeyP' || e.code === 'Escape')) { $('#go').click(); return; } if (!afloat()) return;
  if (KEYS[e.key]) { take(); I[KEYS[e.key]] = true; e.preventDefault(); } else if (/^[123]$/.test(e.key)) { take(); I.hike = +e.key - 1; sync(); } else if (e.code === 'KeyC') flip(); else if (e.code === 'KeyP' || e.code === 'Escape') pause();
});
addEventListener('keyup', (e) => { if (KEYS[e.key]) I[KEYS[e.key]] = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); addEventListener('blur', () => { if (R.mode === 'live') letGo(); else pause(); });

// ---------- instruments ----------
const el = { boat: $('#dboat'), tw: $('#dtw'), aw: $('#daw'), sp: $('#sp'), wd: $('#wd'), he: $('#he'), hb: $('#hb'), knob: $('#knob'), sk: $('#sk'), ideal: $('#ideal'), clock: $('#clock'), gap: $('#gap'), gt: $('#gt'), fps: $('#fps'), aws: $('#awline'), gk: $('#gk'), gi: $('#gi'), holds: all('[data-hold]'), count: $('#count'), rel: $('#rel'), ra: $('#rel i'), rn: $('#rel span') };
let gapAt = 0;
function instruments(now) {
  const s = L.s, rel = norm(s.wind.dir - s.psi) * D, ideal = markAt(s, mind); el.tw.setAttribute('transform', `rotate(${rel.toFixed(1)})`); el.aw.setAttribute('transform', `rotate(${(s.aw.angle * D).toFixed(1)})`); el.boat.setAttribute('transform', `rotate(${(s.boom * D).toFixed(1)})`);
  el.knob.style.transform = `translateX(${(I.rudder * 100).toFixed(1)}%)`; el.sk.style.bottom = `calc(${I.sheet * 100}% - ${I.sheet * 44}px)`; el.ideal.hidden = el.gi.hidden = !O.hints; el.ideal.style.bottom = `calc(${ideal * 100}% - ${ideal * 44 - 19}px)`;
  el.gk.style.bottom = I.sheet * 100 + '%'; el.gi.style.bottom = ideal * 100 + '%'; el.hb.setAttribute('transform', `rotate(${clamp(s.heel * D, -80, 80).toFixed(1)})`);
  if ((note = (note + 1) % 6) && !now) return;
  noise.set(s.aw.speed, s.u); const pull = I.sheet - (el.was ?? I.sheet); el.was = I.sheet;
  for (const b of el.holds) { const k = b.dataset.hold; b.dataset.lit = (k === 'left' ? I.rudder < -0.2 : k === 'right' ? I.rudder > 0.2 : k === 'up' ? pull > 0.01 : pull < -0.01) ? 1 : ''; }
  const heel = Math.round(Math.abs(s.heel) * D); el.sp.textContent = nf.format(Math.max(0, s.u / KN)); el.wd.textContent = Math.round(s.wind.speed / KN); el.he.textContent = heel + '°'; $('#heel').dataset.hot = heel > 25 ? 1 : ''; el.aws.textContent = Math.round(s.aw.speed / KN);
  sheet.setAttribute('aria-valuenow', Math.round(I.sheet * 100)); tiller.setAttribute('aria-valuenow', Math.round(I.rudder * 100)); el.clock.textContent = clock(Math.max(0, L.time));
  const net = R.mode === 'live' ? V.meet.N.other : null, g = net?.last ?? R.ghost, t = performance.now(); el.gap.hidden = !g || !O.gap; if (g && O.gap && (now || t - gapAt > 450)) { gapAt = t; const d = r1(net ? net.gap(L) : gap(L, g)); el.gap.textContent = L.time < 2 ? (net ? '' : 'Σκιά') : Math.abs(d) < (O.band === 'kids' ? 0.4 : 0.15) ? '＝ δίπλα' : `${d < 0 ? '▲' : '▼'} ${O.band === 'kids' ? '' : `${nf.format(Math.abs(d))}″ `}${d < 0 ? 'μπροστά' : 'πίσω'}`; el.gap.dataset.ahead = d < 0 ? 1 : ''; }
  const to = L.leg ? [clamp(s.x, 4 - LINE, LINE - 4), 0] : [0, L.c.leg], far = Math.round(Math.hypot(to[0] - s.x, to[1] - s.y)), b = norm(Math.atan2(to[0] - s.x, to[1] - s.y) - (cam === 'top' ? 0 : s.psi)) * D;
  el.gt.innerHTML = `<i style="transform:rotate(${b.toFixed(0)}deg)">↑</i> ${L.leg ? 'Γραμμή' : 'Σημαδούρα'} · ${far} μ.`;
}

function controls(dt) {
  const key = (I.right ? 1 : 0) - (I.left ? 1 : 0);
  if (auto) { I.rudder = O.tiller ? -auto.rudder : auto.rudder; I.sheet = auto.sheet; } else if (key) I.rudder += (key - I.rudder) * Math.min(1, dt * 5); else if (!tiller.dataset.on) I.rudder *= Math.exp(-dt * 7);
  I.sheet = clamp(I.sheet + ((I.up ? 1 : 0) - (I.down ? 1 : 0)) * dt * 0.55, 0, 1); return { rudder: O.tiller ? -I.rudder : I.rudder, sheet: O.sheet ? markAt(L.s, mind) : I.sheet, hike: I.hike, autoSheet: O.sheet && !mind.stuck, autoHike: O.hike }; // stuck head to wind, a sheet that pulls itself in would keep the boat there
}
let sent = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(R.mode === 'live' ? 60 : 0.1, Math.max(0, (now - last) / 1000)); last = now; if (!view) return; // a live race goes on while the page sleeps
  frames.push(dt); if (frames.length >= 45) { const avg = frames.reduce((a, b) => a + b) / frames.length; fps = 1 / avg; frames = []; slowFor = fps < 38 ? slowFor + 1 : 0; if (slowFor > 1) { view.lighter(); slowFor = 0; } el.fps.textContent = `${Math.round(fps)} καρέ`; }
  let s, t = L.time;
  if (state === 'count') {
    controls(dt); wait -= dt; const n = Math.ceil(wait); if (n > 0 && el.count.textContent !== String(n)) el.count.textContent = n;
    if (wait <= 0) { state = 'play'; rest = R.mode === 'live' ? -wait : 0; el.count.textContent = 'Πάμε!'; setTimeout(() => { if (state !== 'count') el.count.hidden = true; }, 700); } else instruments();
  }
  if (state === 'play' || state === 'menu') {
    const input = state === 'menu' ? null : controls(dt); rest += dt;
    while (rest >= TICK && (state === 'play' || state === 'menu')) {
      if (auto) auto = pilot(L, auto); const move = auto ? { ...auto, autoHike: true } : input; old = L.s; L = tick(L, move); rest -= TICK;
      if (state === 'menu') { if (L.done) backdrop(); } else { advise(); if (L.done) { state = 'over'; wait = 0; instruments(true); el.count.hidden = false; el.count.textContent = clock(L.time); say('', 2); letGo(); } }
    }
    if (state === 'play') { instruments(); if (R.mode === 'live' && now - sent > 95) { sent = now; V.meet.send(L); } }
  } else if (state === 'over') { wait += dt; if (wait > 1) { done(L.time); } } // the boat sails on over the line for a moment
  if (!dragging && !(state === 'count' && wait > 1.7)) view.release(state === 'count' ? dt * 2 : dt);
  if (state === 'count') s = gliding(L, -wait); else if (state === 'over' || (L.done && state !== 'play')) { const f = Math.min(wait, 1.2), a = L.s; s = { ...a, x: a.x + (a.u * Math.sin(a.psi) + a.v * Math.cos(a.psi)) * f, y: a.y + (a.u * Math.cos(a.psi) - a.v * Math.sin(a.psi)) * f, t: a.t + f }; }
  else { const k = clamp(rest / TICK, 0, 1), a = L.s; s = { ...a }; for (const n of ['x', 'y', 'heel', 't']) s[n] = old[n] + (a[n] - old[n]) * k; s.psi = old.psi + norm(a.psi - old.psi) * k; t = L.time - TICK + rest; }
  const foe = R.mode === 'live' && (state === 'play' || state === 'over') ? V.meet.N.other.at(Math.max(0, t)) : null;
  const place = view.render({ ...s, next: L.leg }, foe ?? (R.ghost && state !== 'end' && state !== 'hand' ? ghostAt(R.ghost, Math.max(0, t)) : null), afloat() || state === 'pause' || state === 'over' ? cam : 'chase', calm.matches, dt, state !== 'play' && state !== 'count' && state !== 'over');
  const away = state === 'play' && place?.out; if (el.rel.hidden === !!away) el.rel.hidden = !away; if (away) { el.rel.dataset.side = place.x < 0 ? 'l' : 'r'; el.ra.style.transform = `rotate(${place.angle.toFixed(0)}deg)`; const n = R.mode === 'live' ? tag(other()) : R.mode === 'friend' ? tag(1 - M.turn) : 'Σκιά'; if (el.rn.textContent !== n) el.rn.textContent = n; }
}
function mount(gl) {
  try { view = createRace(canvas, O.quality, gl); } catch (e) { console.error(e); $('#panel').innerHTML = '<div class="card"><h1>Η συσκευή δεν ανοίγει 3D</h1><p>Ο γύρος χρειάζεται γραφικά WebGL 2. Αν μόλις έκλεισε, περίμενε λίγο και άνοιξέ τον ξανά. Αλλιώς δοκίμασε άλλον browser ή άλλη συσκευή.</p></div>'; return false; }
  view.resize(canvas.clientWidth, canvas.clientHeight); return true;
}
new ResizeObserver(() => view?.resize(canvas.clientWidth, canvas.clientHeight)).observe(canvas);
let waiting = 0;
canvas.addEventListener('webglcontextlost', () => { pause(); clearTimeout(waiting); waiting = setTimeout(() => { state = 'lost'; panel('<h1>Τα γραφικά σταμάτησαν</h1><p>Η συσκευή έκλεισε το 3D, συνήθως επειδή πιέστηκε. Άνοιξέ το ξανά με ελαφριά γραφικά.</p><div class="row"><button class="btn" id="again">Άνοιξέ το ξανά</button></div>'); $('#again').onclick = () => { location.hash = 'low'; location.reload(); }; }, 4000); });
canvas.addEventListener('webglcontextrestored', () => { clearTimeout(waiting); if (state === 'lost') menu(); });
function graphics(level) { if (state === 'lost') return; pause(); O.quality = level; const gl = view?.clear(); view = null; if (mount(gl)) { view.reset([[0, L.c.leg]]); view.setColor(paint()); if (R.ghost || R.mode === 'live') dress(); frames = []; slowFor = 0; } }
const q = new URLSearchParams(location.search), level = q.get('q') ?? location.hash.slice(1); O.quality = ['low', 'mid', 'high'].includes(level) ? level : 'mid'; $('#rQ').value = O.quality; $('#rQ').onchange = (e) => graphics(e.target.value);
$('#rBand').onchange = (e) => band(e.target.value); const b0 = ['kids', 'teens', 'adults'].includes(q.get('b')) ? q.get('b') : 'teens'; $('#rBand').value = b0; put(O.wind);
if (mount()) { band(b0); requestAnimationFrame((t) => { last = t; frame(t); }); }
window.__lap = { get L() { return L; }, get R() { return R; }, get M() { return M; }, get V() { return V; }, get state() { return state; }, get auto() { return auto; }, I, O, pilot, store, mine, info: () => ({ ...view.info(), fps }), set: (p) => { L = { ...L, ...p }; }, jump(n, input) { for (let i = 0; i < n && state === 'play' && !L.done; i++) { const a = input(L); old = L.s; L = tick(L, a); } } };
