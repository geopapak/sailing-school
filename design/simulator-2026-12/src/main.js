import { create, step, upright, TICK, KN, MISSIONS, norm, idealSheet, clamp } from './sim.js';
import { ORDER, NAME, BRIEF, LIGHT, SAY, SHOW, END, NOTE, UI, SET, WORDS } from './text.js';
import { advice, calmMind } from './advice.js';
import { pilot, gustAhead, lee, SHOW_SEED } from './pilot.js';
import { createSound } from './sound.js';
import { createView } from './view.js';
const $ = (s) => document.querySelector(s), D = 180 / Math.PI;
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const O = { band: 'teens', mission: 'flat', wind: 10, sheet: false, hike: false, hints: true, tiller: false, buttons: false, sound: false, quality: 'mid' };
const I = { rudder: 0, sheet: 0.42, hike: 1, left: false, right: false, up: false, down: false };
let view, s, old, rest = 0, last = 0, state = 'menu', cam = 'chase', track = [], hint = '', hintAt = 0, sticky = 0, frames = [], fps = 0, slowFor = 0, seed = 1, dragging = false, note = 0, mind = calmMind;
let auto = null; // the last input of the autopilot while «Δείξε μου» sails, otherwise null
const noise = createSound();
const T = (o) => o[O.band];
const known = new Set(); // words already explained, for as long as the page is open
/** The first time a hard word is shown, its meaning comes with it. */
function explain(text) { for (const [word, means] of WORDS[O.band]) if (!known.has(means) && word.test(text)) { known.add(means); return text.replace(word, (w) => `${w} (${means})`); } return text; }
const canvas = $('#sea');

function band(b) {
  O.band = b; document.body.dataset.band = b; O.sheet = SET[b].sheet; O.hike = SET[b].hike; O.hints = SET[b].hints;
  menu();
}
const assists = [['hike', 'Βάρος μόνο του'], ['sheet', 'Πανί μόνο του'], ['hints', 'Συμβουλές'], ['tiller', 'Αληθινή λαγουδέρα (στρίβει ανάποδα)'], ['buttons', 'Κουμπιά αντί για συρόμενα'], ['sound', 'Ήχος ανέμου και νερού']];
function panel(html) { const p = $('#panel'); p.innerHTML = `<div class="card">${html}</div>`; p.hidden = false; p.scrollTop = 0; $('#hud').hidden = true; const h = p.querySelector('h1'); h.tabIndex = -1; if (navigator.userActivation?.hasBeenActive ?? true) h.focus({ preventScroll: true }); }
function options() { return `<div class="opts">${assists.map(([id, t]) => `<label><input type="checkbox" data-o="${id}" ${O[id] ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`; }
function wire() { for (const c of document.querySelectorAll('[data-o]')) c.onchange = () => { O[c.dataset.o] = c.checked; sync(); }; }
function menu() {
  state = 'menu'; auto = null; noise.play(false);
  const free = [[6, 'Ήπιος'], [10, 'Μέτριος'], [15, 'Δυνατός']];
  panel(`<h1>${T(UI.title)}</h1><p class="lead">${T(UI.lead)}</p>
    <div class="list">${ORDER.map((m) => `<button data-m="${m}"><b>${T(NAME[m])}</b><span>${T(BRIEF[m])}</span></button>`).join('')}</div>
    <section><h2>${T(NAME.free)}</h2><p>${T(BRIEF.free)}</p><div class="row">${free.map(([w, t]) => `<button class="btn alt" data-w="${w}">${t} · ${w} κόμβοι</button>`).join('')}</div></section>
    <details><summary>Βοήθειες</summary>${options()}</details><p class="small">${T(UI.sea)} ${T(UI.easy)}</p><p class="small">${O.tiller ? '' : T(UI.tiller)} ${O.sheet ? '' : T(UI.sheet)}</p>`);
  for (const b of document.querySelectorAll('[data-m]')) b.onclick = () => brief(b.dataset.m);
  for (const b of document.querySelectorAll('[data-w]')) b.onclick = () => { O.wind = +b.dataset.w; begin('free'); };
  wire(); demo();
}
function brief(m) {
  const touch = matchMedia('(pointer:coarse)').matches, b = O.buttons, wind = SET[O.band].wind[m];
  panel(`<h1>${T(NAME[m])}</h1><p class="lead">${O.hike && O.band === 'teens' && LIGHT[m] || T(BRIEF[m])}</p><ul class="how"><li><b>Τιμόνι:</b> ${b ? 'κράτα πατημένο ◀ ή ▶' : touch ? 'σύρε αριστερά ή δεξιά' : 'πλήκτρα ← →, ή σύρε'}</li><li><b>${explain('Σκότα')}:</b> ${b ? 'κράτα πατημένο Λάσκαρε ή Μάζεψε' : touch ? 'σύρε κάτω για μάζεμα, πάνω για λασκάρισμα' : '↓ μαζεύω, ↑ λασκάρω'}</li>${O.hike ? '' : `<li><b>Βάρος:</b> ${touch ? 'τρία κουμπιά' : 'πλήκτρα 1, 2, 3'}</li>`}</ul>
    <div class="row"><button class="btn" id="go">Ξεκίνα</button><button class="btn alt" id="show">Δείξε μου</button><button class="btn alt" id="back">Πίσω</button></div>`);
  $('#go').onclick = () => { O.wind = wind; begin(m); }; $('#show').onclick = () => { O.wind = wind; begin(m, true); }; $('#back').onclick = menu;
}
function fresh(mission, wind) {
  s = old = create({ mission, wind, gusty: 1, seed }); rest = 0; track = [[s.x, s.y, 0]]; view?.reset(MISSIONS[mission].marks);
}
function demo() { fresh('free', 9); I.rudder = 0; }
function begin(m, show = false) {
  O.mission = m; seed = show ? SHOW_SEED[m] : (Date.now() & 0xffff) + 1; fresh(m, O.wind); auto = show ? pilot(s, null) : null; I.rudder = 0; I.sheet = 0.42; I.hike = 1; cam = 'chase'; hint = ''; sticky = note = 0; mind = calmMind;
  sail(); say(T(show ? SHOW.start : SAY.start), 4);
}
function sail() { state = 'play'; $('#panel').hidden = true; $('#hud').hidden = false; sync(); noise.play(O.sound); canvas.focus({ preventScroll: true }); }
/** «Δείξε μου» starts from here, and any touch of a control gives the boat back. */
function show() { auto = pilot(s, null); mind = calmMind; hint = ''; sail(); say(T(SHOW.start), 4); }
function take() { if (!auto || state !== 'play') return; auto = null; I.rudder = 0; hint = ''; sync(); say(T(SAY.yours), 2.5); }
/** After a capsize: same place, same marks, with the coach's help. */
function carryOn() { s = old = upright(s); rest = 0; view.reset(MISSIONS[s.mission].marks); I.rudder = 0; I.sheet = 0.8; I.hike = 1; hint = ''; mind = calmMind; sail(); say(T(SAY.righted), 5); }
function pause() {
  if (state !== 'play') return; state = 'pause'; letGo(); noise.play(false);
  panel(`<h1>Παύση</h1>${options()}<div class="row"><button class="btn" id="go">Συνέχεια</button>${auto ? '<button class="btn alt" id="mine">Παίζω εγώ</button>' : s.mission === 'free' ? '' : '<button class="btn alt" id="show">Δείξε μου</button>'}<button class="btn alt" id="again">Από την αρχή</button><button class="btn alt" id="stop">Τέλος</button></div>`);
  $('#go').onclick = sail; $('#again').onclick = () => begin(O.mission, !!auto); $('#stop').onclick = () => auto ? menu() : finish('stop'); wire();
  if ($('#mine')) $('#mine').onclick = () => { sail(); take(); }; if ($('#show')) $('#show').onclick = show;
}
function lesson() {
  const t = s.stats, time = Math.max(10, s.t);
  if (t.slams) return 'slam'; if (t.irons > 5) return 'irons'; if (t.maxHeel * D > 25) return 'heel';
  if (t.luff / time > 0.22) return 'luff'; if (t.stall / time > 0.22) return 'stall'; return 'good';
}
function finish(how) {
  state = 'end'; letGo(); noise.play(false);
  const nextM = ORDER[ORDER.indexOf(O.mission) + 1], shown = !!auto, over = how === 'capsize', on = how === 'done' && nextM && !shown;
  panel(`<h1>${T(END[shown ? 'show' : how])}</h1>${over || shown ? `<p class="lead">${T(over ? END.capText : END.showText)}</p>` : ''}<canvas id="map" width="640" height="400" role="img" aria-label="Η πορεία σου από ψηλά"></canvas>
    <p class="key"><i></i> πορεία <i class="hot"></i> κλίση πάνω από 25° <i class="wind"></i> άνεμος</p>${shown ? '' : `<p class="lead">${T(NOTE[over ? s.fell || 'heel' : lesson()])}</p>`}
    <div class="row">${over ? '<button class="btn" id="carry">Συνέχισε από εδώ</button>' : on ? '<button class="btn" id="next">Επόμενη αποστολή</button>' : ''}<button class="btn ${over || on ? 'alt' : ''}" id="again">${shown ? 'Παίζω εγώ' : over ? 'Από την αρχή' : 'Ξανά'}</button><button class="btn alt" id="back">Αποστολές</button></div>`);
  map($('#map')); if ($('#next')) $('#next').onclick = () => brief(nextM); if ($('#carry')) $('#carry').onclick = carryOn; $('#again').onclick = () => begin(O.mission); $('#back').onclick = menu;
}
function map(c) {
  const x = c.getContext('2d'), marks = MISSIONS[s.mission].marks, all = [...track, ...marks], xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const x0 = Math.min(...xs) - 12, x1 = Math.max(...xs) + 12, y0 = Math.min(...ys) - 12, y1 = Math.max(...ys) + 12, k = Math.min(600 / (x1 - x0), 360 / (y1 - y0), 8);
  const px = (p) => [320 + (p[0] - (x0 + x1) / 2) * k, 200 - (p[1] - (y0 + y1) / 2) * k];
  x.fillStyle = '#cfe6ea'; x.fillRect(0, 0, 640, 400); x.lineCap = 'round'; x.lineWidth = 5;
  for (let i = 1; i < track.length; i++) { x.beginPath(); x.moveTo(...px(track[i - 1])); x.lineTo(...px(track[i])); x.strokeStyle = track[i][2] > 25 ? '#d8480f' : '#0e4f6b'; x.setLineDash(track[i][2] > 25 ? [2, 8] : []); x.stroke(); }
  x.setLineDash([]); x.font = 'bold 17px system-ui,sans-serif'; x.textAlign = 'center';
  marks.forEach((m, i) => { const [a, b] = px(m); x.fillStyle = '#ff5a12'; x.beginPath(); x.arc(a, b, 13, 0, 7); x.fill(); x.fillStyle = '#17262f'; x.fillText(i + 1, a, b + 6); });
  const [a, b] = px(track[0]); x.fillStyle = '#17262f'; x.beginPath(); x.arc(a, b, 7, 0, 7); x.fill();
  x.strokeStyle = '#17262f'; x.lineWidth = 4; x.beginPath(); x.moveTo(605, 18); x.lineTo(605, 62); x.moveTo(594, 50); x.lineTo(605, 63); x.lineTo(616, 50); x.stroke();
}

function say(text, secs = 0) { if (text === hint) return; hint = text; hintAt = performance.now(); if (secs) sticky = hintAt + secs * 1000; const h = $('#hint'); h.textContent = explain(text); h.hidden = !text; }
/** While the game sails by itself it says what it does and why. */
function narrate() {
  const now = performance.now(), e = s.events.find((n) => ['mark', 'gustOk', 'tack', 'gybe'].includes(n));
  if (e && now > sticky - 2000) { say(T((SHOW[e] ?? SAY[e])), 3); return; }
  if (now < sticky || now - hintAt < 2400) return;
  const l = lee(s), m = l > 14 ? 'ease' : gustAhead(s) ? 'gust' : auto.hike === 2 && !O.hike ? 'hike' : Math.abs(s.twa) * D < 62 ? 'close' : Math.abs(s.twa) * D > 115 ? 'run' : 'steady';
  say(T(SHOW[m]));
}
function advise() {
  if (auto) { narrate(); return; }
  const now = performance.now(); let key; [key, mind] = advice(s, mind, { rudder: O.tiller ? -I.rudder : I.rudder, hints: O.hints, autoHike: O.hike, autoSheet: O.sheet });
  for (const e of s.events) {
    if (e === 'slam') say(T(SAY.slam), 6); else if (['mark', 'gustOk', 'gustMiss', 'gustSlow'].includes(e)) say(T(SAY[e]), 3);
    else if (O.hints && (e === 'gybe' || e === 'gybeLoose')) say(T(SAY[e]), 2.6);
  }
  const urgent = ['out', 'irons', 'heel', 'heelAuto', 'windward', 'windwardAuto', 'tack'].includes(key);
  if (now < sticky && !(urgent && now - hintAt > 1600)) return;
  const text = key ? T(SAY[key]) : ''; if (text !== hint && now - hintAt > (urgent ? 300 : 1300)) { say(text); sticky = Math.min(sticky, now); }
}

// ---------- controls ----------
const tiller = $('#tiller'), sheet = $('#sheet');
function letGo() { I.rudder = 0; I.left = I.right = I.up = I.down = dragging = false; }
const look = (el, move, end) => drag(el, move, end, true);
function drag(el, move, end, free) {
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.dataset.on = 1; if (!free) take(); move(e, true); });
  el.addEventListener('pointermove', (e) => { if (el.dataset.on) move(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => { if (el.dataset.on) { delete el.dataset.on; end?.(); } });
}
drag(tiller, (e) => { const r = tiller.getBoundingClientRect(); I.rudder = clamp(((e.clientX - r.left) / r.width * 2 - 1) / 0.72, -1, 1); }, () => { I.rudder = 0; });
drag(sheet, (e) => { const r = sheet.getBoundingClientRect(); I.sheet = clamp(1 - (e.clientY - r.top - 22) / (r.height - 44), 0, 1); });
for (const b of document.querySelectorAll('[data-hold]')) { // buttons do what the arrow keys do
  const k = b.dataset.hold; drag(b, () => { I[k] = true; }, () => { I[k] = false; });
  b.onclick = (e) => { if (e.detail === 0) { take(); I[k] = true; setTimeout(() => { I[k] = false; }, 350); } }; // Enter, space or a screen reader
}
let px = 0; look(canvas, (e, first) => { if (state !== 'play') return; if (!first) view.turn((e.clientX - px) * 0.006); px = e.clientX; dragging = true; }, () => { dragging = false; });
/** At the first touch, not at the click: a phone sends no click from a second finger while the first one steers. */
function tap(b, go) { let done = false; b.addEventListener('pointerdown', (e) => { if (e.button) return; done = true; go(); }); b.onclick = (e) => { if (e.detail && done) { done = false; return; } go(); }; }
for (const b of document.querySelectorAll('[data-hike]')) tap(b, () => { take(); I.hike = +b.dataset.hike; sync(); });
/** A second finger makes no click: its lift counts. The first finger keeps the click, so that nothing under the new panel is pressed. */
function press(b, go) { b.onclick = go; b.addEventListener('pointerup', (e) => { if (!e.isPrimary) go(); }); }
press($('#pause'), pause); press($('#snd'), () => { O.sound = !O.sound; noise.play(O.sound); sync(); heard(); }); tap($('#cam'), flip);
/** Says if the device really plays, so silence is not a riddle. */
function heard() {
  if (!O.sound) { say('Ήχος κλειστός.', 1.5); return; }
  const from = noise.played;
  setTimeout(() => { if (O.sound && state === 'play') say(noise.state === 'running' && noise.played > from ? 'Ήχος ανοιχτός. Δεν ακούς; Δυνάμωσε την ένταση.' : 'Η συσκευή δεν αφήνει τον ήχο να παίξει.', 5); }, 700);
}
function flip() { cam = cam === 'top' ? 'chase' : 'top'; $('#cam').textContent = cam === 'top' ? 'Από πίσω' : 'Από ψηλά'; }
function sync() {
  const b = O.buttons; document.body.dataset.buttons = b ? 1 : ''; tiller.hidden = b; $('#tbtns').hidden = !b; $('#sheetbox').hidden = O.sheet || b; $('#sbtns').hidden = O.sheet || !b; $('#hike').hidden = O.hike; $('#snd').setAttribute('aria-pressed', O.sound);
  $('#knob').textContent = auto ? 'Πιάσε' : 'Τιμόνι'; for (const [k, a, c] of [['left', 'αριστερά', 'δεξιά'], ['right', 'δεξιά', 'αριστερά']]) $(`[data-hold=${k}]`).setAttribute('aria-label', O.tiller ? `Λαγουδέρα ${a}, στρίβει ${c}` : `Τιμόνι ${a}`);
  document.querySelectorAll('[data-hike]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.hike === I.hike)); $('#cam').textContent = cam === 'top' ? 'Από πίσω' : 'Από ψηλά'; }
const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
addEventListener('keydown', (e) => {
  if (state === 'pause' && (e.code === 'KeyP' || e.code === 'Escape')) { sail(); return; }
  if (state !== 'play') return;
  if (KEYS[e.key]) { take(); I[KEYS[e.key]] = true; e.preventDefault(); }
  else if (/^[123]$/.test(e.key)) { take(); I.hike = +e.key - 1; sync(); } else if (e.code === 'KeyC') flip(); else if (e.code === 'KeyP' || e.code === 'Escape') pause();
});
addEventListener('keyup', (e) => { if (KEYS[e.key]) I[KEYS[e.key]] = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('blur', () => { if (state === 'play') pause(); });

// ---------- instruments ----------
const el = { boat: $('#dboat'), tw: $('#dtw'), aw: $('#daw'), sp: $('#sp'), wd: $('#wd'), he: $('#he'), hb: $('#hb'), knob: $('#knob'), sk: $('#sk'), ideal: $('#ideal'), goal: $('#goal'), bar: $('#bar'), gt: $('#gt'), fps: $('#fps'), aws: $('#awline'), gk: $('#gk'), gi: $('#gi'), holds: [...document.querySelectorAll('[data-hold]')] };
const nf = new Intl.NumberFormat('el', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
function instruments() {
  const rel = norm(s.wind.dir - s.psi) * D; el.tw.setAttribute('transform', `rotate(${rel.toFixed(1)})`); el.aw.setAttribute('transform', `rotate(${(s.aw.angle * D).toFixed(1)})`); el.boat.setAttribute('transform', `rotate(${(s.boom * D).toFixed(1)})`);
  el.knob.style.transform = `translateX(${(I.shown * 100).toFixed(1)}%)`; el.sk.style.bottom = `calc(${I.sheet * 100}% - ${I.sheet * 44}px)`;
  el.ideal.hidden = !O.hints; el.ideal.style.bottom = `calc(${idealSheet(s) * 100}% - ${idealSheet(s) * 44 - 19}px)`;
  el.gk.style.bottom = I.sheet * 100 + '%'; el.gi.hidden = !O.hints; el.gi.style.bottom = idealSheet(s) * 100 + '%';
  el.hb.setAttribute('transform', `rotate(${clamp(s.heel * D, -80, 80).toFixed(1)})`);
  if ((note = (note + 1) % 8)) return;
  noise.set(s.aw.speed, s.u); const pull = I.sheet - (el.was ?? I.sheet); el.was = I.sheet; // a pressed look, also when the game sails
  for (const b of el.holds) { const k = b.dataset.hold; b.dataset.lit = (k === 'left' ? I.shown < -0.2 : k === 'right' ? I.shown > 0.2 : k === 'up' ? pull > 0.01 : pull < -0.01) ? 1 : ''; }
  const heel = Math.round(Math.abs(s.heel) * D), m = MISSIONS[s.mission], mark = m.marks[s.next];
  el.sp.textContent = nf.format(Math.max(0, s.u / KN)); el.wd.textContent = Math.round(s.wind.speed / KN); el.he.textContent = heel + '°'; $('#heel').dataset.hot = heel > 25 ? 1 : ''; el.aws.textContent = Math.round(s.aw.speed / KN);
  sheet.setAttribute('aria-valuenow', Math.round(I.sheet * 100)); tiller.setAttribute('aria-valuenow', Math.round(I.rudder * 100));
  el.goal.hidden = !m.goal; el.bar.style.width = Math.min(100, s.progress / (m.goal || 1) * 100) + '%';
  if (mark) { const dist = Math.round(Math.hypot(mark[0] - s.x, mark[1] - s.y)), b = norm(Math.atan2(mark[0] - s.x, mark[1] - s.y) - (cam === 'top' ? 0 : s.psi)) * D; el.gt.innerHTML = `<i style="transform:rotate(${b.toFixed(0)}deg)">↑</i> Σημαδούρα ${s.next + 1} · ${dist} μ.`; }
  else el.gt.textContent = s.mission === 'gusts' ? `Σπιλιάδες: ${s.progress} από 3` : s.mission === 'flat' ? `Ίσιο: ${Math.floor(s.progress)} από 30 δευτ.` : '';
}

function drift() { // the boat behind the menu sails itself
  const h = Math.hypot(s.x, s.y) > 120 ? Math.atan2(-s.x, -s.y) : 1.7; return { rudder: clamp(norm(h - s.psi) * 2 - s.r, -1, 1), sheet: 0.5, hike: 0, autoSheet: true, autoHike: true };
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; if (!view) return;
  frames.push(dt); if (frames.length >= 45) { const avg = frames.reduce((a, b) => a + b) / frames.length; fps = 1 / avg; frames = []; slowFor = fps < 38 ? slowFor + 1 : 0; if (slowFor > 1) { view.lighter(); slowFor = 0; } el.fps.textContent = `${Math.round(fps)} καρέ · ανάλυση ×${view.info().pr.toFixed(2)}`; }
  if (state === 'play' || state === 'menu') {
    const key = (I.right ? 1 : 0) - (I.left ? 1 : 0);
    if (auto) { I.rudder = O.tiller ? -auto.rudder : auto.rudder; I.sheet = auto.sheet; if (I.hike !== auto.hike) { I.hike = auto.hike; sync(); } }
    else if (key) I.rudder += (key - I.rudder) * Math.min(1, dt * 5); else if (!tiller.dataset.on) I.rudder *= Math.exp(-dt * 7);
    I.sheet = clamp(I.sheet + ((I.up ? 1 : 0) - (I.down ? 1 : 0)) * dt * 0.55, 0, 1); I.shown = I.rudder;
    const input = state === 'menu' ? drift() : { rudder: O.tiller ? -I.rudder : I.rudder, sheet: I.sheet, hike: I.hike, autoSheet: O.sheet, autoHike: O.hike };
    rest += dt;
    while (rest >= TICK) {
      if (auto) Object.assign(input, { rudder: (auto = pilot(s, auto)).rudder, sheet: auto.sheet, hike: auto.hike });
      old = s; s = step(s, input); rest -= TICK;
      if (state === 'play') { const p = track[track.length - 1]; if (Math.hypot(p[0] - s.x, p[1] - s.y) > 1.2) track.push([s.x, s.y, Math.abs(s.heel) * D]); advise(); }
      else if (s.capsized) demo();
      if (state === 'play' && (s.done || s.capsized)) { instruments(); if (auto && s.capsized) begin(O.mission, true); else finish(s.done ? 'done' : 'capsize'); break; }
    }
    if (state === 'play') instruments();
  }
  if (!dragging) view.release(dt);
  const k = clamp(rest / TICK, 0, 1), mix = { ...s }; for (const n of ['x', 'y', 'heel', 't']) mix[n] = old[n] + (s[n] - old[n]) * k; mix.psi = old.psi + norm(s.psi - old.psi) * k;
  view.render(mix, state === 'play' || state === 'pause' ? cam : 'chase', calm.matches, dt, state !== 'play');
}
function mount(gl) {
  try { view = createView(canvas, O.quality, gl); } catch (e) { console.error(e); $('#panel').innerHTML = '<div class="card"><h1>Η συσκευή δεν ανοίγει 3D</h1><p>Ο προσομοιωτής χρειάζεται γραφικά WebGL 2. Αν μόλις έκλεισε, περίμενε λίγο και άνοιξέ τον ξανά. Αλλιώς δοκίμασε άλλον browser ή άλλη συσκευή. Τα μαθήματα δουλεύουν κανονικά.</p></div>'; return false; }
  view.resize(canvas.clientWidth, canvas.clientHeight); return true;
}
new ResizeObserver(() => view?.resize(canvas.clientWidth, canvas.clientHeight)).observe(canvas);
let waiting = 0; // a device short of memory takes the graphics away; usually it gives them back by itself
canvas.addEventListener('webglcontextlost', () => {
  if (state === 'play') pause();
  clearTimeout(waiting); waiting = setTimeout(() => { state = 'lost'; panel('<h1>Τα γραφικά σταμάτησαν</h1><p>Η συσκευή έκλεισε το 3D, συνήθως επειδή πιέστηκε. Άνοιξέ το ξανά με ελαφριά γραφικά· τα αλλάζεις όποτε θέλεις από τη μπάρα πάνω.</p><div class="row"><button class="btn" id="again">Άνοιξέ το ξανά</button></div>'); $('#again').onclick = () => { location.hash = 'low'; location.reload(); }; }, 4000);
});
canvas.addEventListener('webglcontextrestored', () => { clearTimeout(waiting); if (state === 'lost') menu(); });
/** Another graphics level, in place: the boat stays where it is. */
function graphics(level) {
  if (state === 'lost') return;
  if (state === 'play') pause();
  O.quality = level; const gl = view?.clear(); view = null;
  if (mount(gl)) { view.reset(MISSIONS[s.mission].marks); frames = []; slowFor = 0; }
}
$('#rBand').onchange = (e) => band(e.target.value);
const q = new URLSearchParams(location.search); const level = q.get('q') ?? location.hash.slice(1); O.quality = ['low', 'mid', 'high'].includes(level) ? level : 'mid'; $('#rQ').value = O.quality;
$('#rQ').onchange = (e) => graphics(e.target.value);
const b0 = ['kids', 'teens', 'adults'].includes(q.get('b')) ? q.get('b') : 'teens'; $('#rBand').value = b0;
if (mount()) { band(b0); requestAnimationFrame((t) => { last = t; frame(t); }); }
window.__sim = { get auto() { return auto; }, get sound() { return noise.state; }, show, get s() { return s; }, set: (p) => { s = { ...s, ...p }; }, I, O, info: () => ({ ...view.info(), fps }), begin, get marks() { return MISSIONS[s.mission].marks; }, get state() { return state; } };
