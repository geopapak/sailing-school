import { BOATS, create, step, TICK, KN, norm, clamp, kite, guyFor, grips, highFor, lineFor as lineOf, mainFor as mainOf, sailFor as sailOf } from './sim.js';
import { pilot, hands } from './pilot.js';
import { createView } from './view.js';

/**
 * Starts the game in the page and gives back how to stop it. boat: a name in BOATS; words: a file like text.js; rig: sizes for the camera; sound: from createSound;
 * home: back to the choice of boat, or nothing. The listeners and timers come from outside, so that they can all be stopped.
 */
export function launch({ boat = 'cruiser', words, rig, sound, home, addEventListener = window.addEventListener.bind(window), requestAnimationFrame = window.requestAnimationFrame.bind(window), setTimeout = window.setTimeout.bind(window) }) {
const { ORDER, NAME, BRIEF, SAIL, WHEN, TWO, STATION, SAY, SHOW, END, NOTE, GOAL, UI } = words, { MISSIONS, SAILS, INNER, MID, hand, zone, vang, tie } = BOATS[boat];
const lineFor = (n, a) => lineOf(n, a, boat), mainFor = (a, h) => mainOf(a, h, boat), sailFor = (a, k) => sailOf(a, k, boat);
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)], D = 180 / Math.PI;
const calm = matchMedia('(prefers-reduced-motion:reduce)'), canvas = $('#sea'), noise = sound;
const O = { mission: 'tack', wind: 10, hints: true, steady: true, buttons: false, sound: false, quality: 'mid' };
const I = { rudder: 0, sheet: 0.4, line: 'sheet', left: false, right: false, pull: false, ease: false, crank: false, out: false, in: false, turned: 0, acts: [] };
let view, s, old, rest = 0, last = 0, state = 'menu', cam = 'chase', helm = false, station = 'winch', track = [], hint = '', hintAt = 0, sticky = 0, frames = [], fps = 0, slowFor = 0, seed = 1, dragging = false, note = 0, arm = 0, was = 0, lastSlip = 0;
// helm: the player has the wheel; station: the sheet in the player's other hand, 'winch', 'main' or ''
let auto = null; // the memory of the crew that sails «Δείξε μου», otherwise null
const CAMS = ['chase', 'deck', 'top'], CAM = { chase: 'Από πίσω', deck: 'Κόκπιτ', top: 'Από ψηλά' };

// ---------- panels ----------
function panel(html) { const p = $('#panel'); p.innerHTML = `<div class="card">${html}</div>`; p.hidden = false; p.scrollTop = 0; $('#hud').hidden = true; sails(false); const h = p.querySelector('h1'); h.tabIndex = -1; if (navigator.userActivation?.hasBeenActive ?? true) h.focus({ preventScroll: true }); }
const assists = [['hints', 'Συμβουλές και κίτρινα σημάδια'], ['steady', UI.steady], ['buttons', hand ? 'Κουμπιά αντί για σύρσιμο' : 'Κράτημα αντί για κύκλους και σύρσιμο'], ['sound', 'Ήχος ανέμου και νερού']];
const options = () => `<div class="opts">${assists.map(([id, t]) => `<label><input type="checkbox" data-o="${id}" ${O[id] ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
const wire = () => { for (const c of $$('[data-o]')) c.onchange = () => { O[c.dataset.o] = c.checked; sync(); }; };
function menu() {
  state = 'menu'; auto = null; noise.play(false);
  panel(`${home ? '<button class="home" id="home">← Σκάφη</button>' : ''}<h1>${UI.title}</h1><p class="lead">${UI.lead}</p><div class="list">${ORDER.map((m) => `<button data-m="${m}"><b>${NAME[m]}</b><span>${BRIEF[m]}</span></button>`).join('')}</div>
    <section><h2>${NAME.free}</h2><p>${BRIEF.free}</p><div class="row">${[[6, 'Ήπιος'], [10, 'Μέτριος'], [16, 'Δυνατός']].map(([w, t]) => `<button class="btn alt" data-w="${w}">${t} · ${w} κόμβοι</button>`).join('')}</div></section>
    <details><summary>Βοήθειες</summary>${options()}</details><p class="small">${UI.sea} ${UI.easy} Τα ναυτικά δεν τα έχει ελέγξει ακόμη προπονητής.</p>`);
  if (home) $('#home').onclick = home;
  for (const b of $$('[data-m]')) b.onclick = () => brief(b.dataset.m);
  for (const b of $$('[data-w]')) b.onclick = () => { O.wind = +b.dataset.w; begin('free'); };
  wire(); fresh('free', 9);
}
function brief(m) {
  const touch = matchMedia('(pointer:coarse)').matches, st = MISSIONS[m].station, how = {
    winch: hand ? [['Μετά τον ελιγμό', 'πατάτε «Άσε!» και φεύγει η παλιά σκότα'], ['Σκότα', touch ? 'σύρσιμο κάτω τραβά, πάνω λασκάρει' : '↓ τραβά, ↑ λασκάρει'], ['Πορεία', 'εντολές στον τιμονιέρη: Όρτσα, Πόδισε, Τακ, Πόντζα']] : [['Βίντζι', '«3 βόλτες», «Τράβα» όσο είναι ελαφριά, μετά μανέλα'], ['Μανέλα', O.buttons ? 'κρατήστε πατημένο το τύμπανο' : touch ? 'κύκλοι με τον αντίχειρα πάνω στο τύμπανο' : 'κύκλοι με το ποντίκι πάνω στο τύμπανο, ή κρατήστε K'], ['Πορεία', 'εντολές στον τιμονιέρη: Όρτσα, Πόδισε, Τακ, Πόντζα']],
    main: [['Σκότα μαΐστρας', touch ? 'σύρσιμο πάνω λασκάρει, κάτω μαζεύει' : '↑ λασκάρει, ↓ μαζεύει'], ['Μούδες', '«+ Μούδα» και «− Μούδα»'], ['Στα πρύμα', '«Άσε vang» όταν γέρνει με μπαλόνι, «Preventer» για να μη γυρίσει η μάτσα μόνη της']],
    helm: [[STATION.helm, (touch ? 'σύρσιμο αριστερά ή δεξιά' : '← →') + (O.steady ? '. Όταν αφήνετε, το σκάφος κρατά τη γωνία' : '')], ['Πανί', 'κουμπί «Πανιά» πάνω δεξιά']] }[st].concat([['Και τα δύο μαζί', `πατήστε «${STATION.helm}» και μία σκότα. Ξανά στο ίδιο κουμπί, και το αφήνετε στο πλήρωμα`]]);
  panel(`<h1>${NAME[m]}</h1><p class="lead">${BRIEF[m]}</p><ul class="how">${how.map(([a, b]) => `<li><b>${a}:</b> ${b}</li>`).join('')}</ul><div class="row"><button class="btn" id="go">Ξεκίνα</button><button class="btn alt" id="show">Δείξε μου</button><button class="btn alt" id="back">Πίσω</button></div>`);
  $('#go').onclick = () => begin(m); $('#show').onclick = () => begin(m, true); $('#back').onclick = menu;
}
function fresh(mission, wind) { s = old = create({ boat, mission, wind, seed }); rest = 0; track = [[s.x, s.y, 0]]; view?.reset(MISSIONS[mission].marks); }
function begin(m, show = false) {
  O.mission = m; seed = show ? 1 : (Date.now() & 0xffff) + 1; fresh(m, m === 'free' ? O.wind : undefined); auto = show ? {} : null; cam = 'chase'; hint = ''; sticky = note = 0; I.line = 'sheet'; letGo(); take(MISSIONS[m].station, true);
  sail(); say(show ? SHOW.start : m === 'free' ? SAY.both : SAY.start, 3.5);
}
function sail() { state = 'play'; $('#panel').hidden = true; $('#hud').hidden = false; sync(); place(); noise.play(O.sound); canvas.focus({ preventScroll: true }); }
/** What is in the player's hands: the wheel, one sheet, or both. The crew does the rest. */
function hold(wheel, line, quiet) {
  const mine = auto && !quiet; if (mine) { auto = null; s = { ...s, course: -s.twa * D, via: 'bow' }; }
  if (helm && !wheel && !quiet) I.acts.push('keep');
  if (quiet || mine || line !== station) I.sheet = hand && line === 'winch' ? s.front.line : s.main.sheet; if (!wheel || !helm) I.rudder = 0; // what the other hand does goes on
  helm = wheel; station = line; I.acts = I.acts.filter((a) => a === 'keep'); hint = ''; sync(); if (quiet) return;
  const held = [wheel && STATION.helm, line && (line === 'winch' ? place2() : STATION[line])].filter(Boolean).join(' + '); say(mine ? SAY.yours : `Στα χέρια σας: ${held}.`, 1.8);
}
/** One thing only. */
const take = (st, quiet) => hold(st === 'helm', st === 'helm' ? '' : st, quiet);
/** The three buttons: the wheel goes with either sheet, and a second press gives it back to the crew. Something always stays with the player. */
function press(st) {
  if (auto) take(st); else if (st === 'helm') { if (helm && !station) say(SAY.last, 2.5); else hold(!helm, station); } else if (st !== station) hold(helm, st); else if (helm) hold(true, ''); else say(SAY.last, 2.5);
}
const place2 = () => hand && kite(s.fore) ? 'Μπαλόνι' : STATION.winch;
function touch() { if (auto && state === 'play') hold(helm, station); }
function pause() {
  if (state !== 'play') return; state = 'pause'; letGo(); noise.play(false);
  panel(`<h1>Παύση</h1>${options()}<div class="row"><button class="btn" id="go">Συνέχεια</button>${auto ? '<button class="btn alt" id="mine">Παίζω εγώ</button>' : s.mission === 'free' ? '' : '<button class="btn alt" id="show">Δείξε μου</button>'}<button class="btn alt" id="again">Από την αρχή</button><button class="btn alt" id="stop">Τέλος</button></div>`);
  $('#go').onclick = sail; $('#again').onclick = () => begin(O.mission, !!auto); $('#stop').onclick = () => auto ? menu() : finish('stop'); wire();
  if ($('#mine')) $('#mine').onclick = () => { sail(); touch(); }; if ($('#show')) $('#show').onclick = () => begin(O.mission, true);
}
function lesson() { const t = s.stats; return t.broaches ? 'broach' : t.slams ? 'slam' : t.rides ? 'rides' : t.over > 8 ? 'over' : t.high > 12 ? 'high' : t.slips > 4 ? 'slips' : t.skids > 2 ? 'skids' : t.maxHeel > 25 ? 'lean' : 'good'; }
function finish(how) {
  state = 'end'; letGo(); noise.play(false); const nextM = ORDER[ORDER.indexOf(O.mission) + 1], shown = !!auto, on = how === 'done' && nextM && !shown, t = s.stats, f = nf.format;
  panel(`<h1>${END[shown ? 'show' : how]}</h1>${shown ? `<p class="lead">${END.showText}</p>` : ''}<canvas id="map" width="640" height="400" role="img" aria-label="Η πορεία σας από ψηλά"></canvas><p class="key"><i></i> πορεία <i class="hot"></i> κλίση πάνω από 25° <i class="wind"></i> άνεμος</p>
    ${shown ? '' : `<p class="lead">${NOTE[lesson()]}</p><p class="small">Μέγιστη ταχύτητα ${f(t.top)} κόμβοι · μέγιστη κλίση ${Math.round(t.maxHeel)}° · τακ ${t.tacks} · πόντζες ${t.gybes}</p>`}
    <div class="row">${on ? '<button class="btn" id="next">Επόμενη αποστολή</button>' : ''}<button class="btn ${on ? 'alt' : ''}" id="again">${shown ? 'Παίζω εγώ' : 'Ξανά'}</button><button class="btn alt" id="back">Αποστολές</button></div>`);
  map($('#map')); if ($('#next')) $('#next').onclick = () => brief(nextM); $('#again').onclick = () => begin(O.mission); $('#back').onclick = menu;
}
function map(c) {
  const x = c.getContext('2d'), marks = MISSIONS[s.mission].marks, all = [...track, ...marks], xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), x0 = Math.min(...xs) - 20, x1 = Math.max(...xs) + 20, y0 = Math.min(...ys) - 20, y1 = Math.max(...ys) + 20, k = Math.min(600 / (x1 - x0), 360 / (y1 - y0), 5);
  const px = (p) => [320 + (p[0] - (x0 + x1) / 2) * k, 200 - (p[1] - (y0 + y1) / 2) * k]; x.fillStyle = '#cfe6ea'; x.fillRect(0, 0, 640, 400); x.lineCap = 'round'; x.lineWidth = 5;
  for (let i = 1; i < track.length; i++) { const hot = track[i][2] > 25; x.beginPath(); x.moveTo(...px(track[i - 1])); x.lineTo(...px(track[i])); x.strokeStyle = hot ? '#d8480f' : '#0e4f6b'; x.setLineDash(hot ? [2, 8] : []); x.stroke(); }
  x.setLineDash([]); x.font = 'bold 17px system-ui,sans-serif'; x.textAlign = 'center'; marks.forEach((m, i) => { const [a, b] = px(m); x.fillStyle = '#ff5a12'; x.beginPath(); x.arc(a, b, 13, 0, 7); x.fill(); x.fillStyle = '#17262f'; x.fillText(i + 1, a, b + 6); });
  const [a, b] = px(track[0]); x.fillStyle = '#17262f'; x.beginPath(); x.arc(a, b, 7, 0, 7); x.fill(); x.strokeStyle = '#17262f'; x.lineWidth = 4; x.beginPath(); x.moveTo(605, 18); x.lineTo(605, 62); x.moveTo(594, 50); x.lineTo(605, 63); x.lineTo(616, 50); x.stroke();
}
const ANGLE = '<p class="now">Γωνία ανέμου τώρα <b id="angnow"></b></p>';
/** The sail locker: a front sail, a second one with it if the player wants, and the reefs. */
function sails(open) {
  const p = $('#sails'); p.hidden = !open; $('#sailb').setAttribute('aria-expanded', open); if (!open) return;
  if (MID) { locker(p); return; }
  p.innerHTML = `${ANGLE}<h2>Πανί μπροστά</h2>${Object.keys(SAIL).map((n) => `<button data-set="${n}" aria-pressed="${s.want === n && !(INNER.same && n !== 'jib' && s.inner.want)}"><b>${SAIL[n]}</b><span>${WHEN[n]}</span></button>`).join('')}<h2>${TWO.title}</h2><button id="two" aria-pressed="${s.inner.want && INNER.with.includes(s.want)}"><b>${TWO.name}</b><span>${TWO.when}</span></button>${hand ? '' : '<h2>Μαΐστρα</h2>'}<div class="reefs">${hand ? '' : ['Ολόκληρη', '1 μούδα', '2 μούδες'].map((t, i) => `<button data-reef="${i}" aria-pressed="${s.main.want === i}">${t}</button>`).join('')}</div>`;
  for (const b of $$('[data-set]')) b.onclick = () => { touch(); const n = b.dataset.set; I.acts.push('set:' + n); if (INNER.same && n !== 'jib') I.acts.unshift('inner-'); if (s.want !== n) say(SAY.down, 2); sails(false); $('#sailb').focus(); };
  $('#two').onclick = () => { touch(); const on = INNER.same ? !(s.inner.want && s.want !== 'jib') : !s.inner.want; I.acts.push(on ? 'inner+' : 'inner-'); if (on && !INNER.with.includes(s.want)) I.acts.push('set:' + INNER.with[0]); say(on ? SAY.innerUp : SAY.innerDown, 3); sails(false); $('#sailb').focus(); };
  for (const b of $$('[data-reef]')) b.onclick = () => { touch(); const d = b.dataset.reef - s.main.want; for (let i = 0; i < Math.abs(d); i++) I.acts.push(d > 0 ? 'reef+' : 'reef-'); if (d) say(SAY.reefing, 3); sails(false); $('#sailb').focus(); };
  p.querySelector('button').focus({ preventScroll: true });
}

/** The locker of a boat with free choice: one big sail outside or none, jib and staysail inside it in any mix. It stays open, until the player has chosen everything. */
function locker(p, focus = '') {
  const row = (id, on, name, when) => `<button data-k="${id}" aria-pressed="${on}"><b>${on ? '✓ ' : ''}${name}</b><span>${when}</span></button>`, alone = s.want === 'jib';
  p.innerHTML = `${ANGLE}<h2>${TWO.big}</h2>${Object.keys(SAIL).filter((n) => n !== 'jib').map((n) => row(n, s.want === n, SAIL[n], WHEN[n])).join('')}<h2>${TWO.title}</h2>${row('jib', alone || s.mid.want && MID.with.includes(s.want), SAIL.jib, TWO.jib)}${row('two', s.inner.want, TWO.name, TWO.when)}<h2>Μαΐστρα</h2><div class="reefs">${['Ολόκληρη', '1 μούδα', '2 μούδες'].map((t, i) => `<button data-k="r${i}" aria-pressed="${s.main.want === i}">${t}</button>`).join('')}</div><button class="shut" data-k="shut">${TWO.shut}</button>`;
  for (const b of p.querySelectorAll('button')) b.onclick = () => {
    touch(); const k = b.dataset.k;
    if (k === 'shut') { sails(false); $('#sailb').focus(); return; }
    if (k === 'jib') { if (alone || !MID.with.includes(s.want)) { say(alone ? SAY.midOnly : SAY.midSym, 3); return; } I.acts.push(s.mid.want ? 'mid-' : 'mid+'); say(s.mid.want ? SAY.midDown : SAY.midUp, 2.5); }
    else if (k === 'two') { I.acts.push(s.inner.want ? 'inner-' : 'inner+'); say(s.inner.want ? SAY.innerDown : SAY.innerUp, 2.5); }
    else if (k[0] === 'r') { const d = k[1] - s.main.want; for (let i = 0; i < Math.abs(d); i++) I.acts.push(d > 0 ? 'reef+' : 'reef-'); if (d) say(SAY.reefing, 3); }
    else { I.acts.push('mid-', 'set:' + (s.want === k ? 'jib' : k)); say(SAY.down, 2); } // a big sail comes alone: the crew furls the jib, unless the player asks for it too
    setTimeout(() => { if (!p.hidden) locker(p, k); }, 60);
  };
  p.querySelector(focus ? `[data-k="${focus}"]` : 'button').focus({ preventScroll: true });
}

// ---------- words ----------
function say(text, secs = 0) { if (text === hint) return; hint = text; hintAt = performance.now(); if (secs) sticky = hintAt + secs * 1000; const h = $('#hint'); h.textContent = text; h.hidden = !text; }
/** 0 no gust near, 1 one is coming, 2 it is about to arrive: this is when one bears away (owner, 2027-01-01). */
const gustNear = () => s.gusts.reduce((n, g) => { const d = Math.hypot(g.x - s.x, g.y - s.y); return g.k > 0.2 && d > g.r && d < g.r + 50 && norm(Math.atan2(g.x - s.x, g.y - s.y) - s.wind.dir) ** 2 < 1.1 ? Math.max(n, d < g.r + 24 ? 2 : 1) : n; }, 0);
function narrate() {
  const now = performance.now(), e = s.events.find((n) => ['tack', 'gybe', 'hoist', 'pole', 'mark', 'vang', 'tied', 'untied'].includes(n)); if (e) { say(SHOW[e], 2.4); return; }
  if (now < sticky || now - hintAt < 1700) return; const d = auto.h?.doing; say(s.main.left ? SHOW.reef : s.mission === 'plane' && s.set === 1 ? (s.u / KN > BOATS[boat].plane ? SHOW.plane : SHOW.find) : d === 'turn+' && s.front.turns > 2 ? SHOW.fourth : d && SHOW[d] ? SHOW[d] : s.mission === 'broach' && gustNear() ? SHOW.gust : SHOW.steady);
}
function advise() {
  if (auto) { narrate(); return; }
  const now = performance.now(), F = s.front, awa = Math.abs(s.aw.angle) * D, twa = Math.abs(s.twa) * D, heel = Math.abs(s.heel) * D, big = kite(s.fore);
  for (const e of s.events) {
    if (e === 'broach' || e === 'slam') say(SAY[e], 5); else if (['gustOk', 'gustMiss', 'clean', 'pole', 'back', 'mark'].includes(e)) say(SAY[e], 2.8); else if (e === 'trimmed') say(SAY.trimmed2, 2); else if (e === 'hoist') say(big ? (INNER.same && s.inner.set > 0 ? SAY.sockTwo : SAY.sock) : s.set === 1 ? SAY.set : SAY.hoist, 2.5); else if (e === 'reefed') say(SAY.reefed, 3.5); else if (e === 'released' && hand) I.sheet = 1; else if (e === 'ride' || e === 'unjam' || e === 'tieNo') say(SAY[e], 4); else if (e === 'held') say(station === 'main' ? SAY.held : SAY.heldCrew, 6); else if (e === 'vang') say(SAY.vangCrew, 3); else if ((e === 'tied' || e === 'untied') && O.hints) say(SAY[e], 2.8); else if (e === 'tieHolds' && now > sticky) say(SAY.tieHolds, 2.5);
    else if (e === 'slip' && now - lastSlip > 2500 && s.t > 1 && F.turns > 0) { lastSlip = now; say(SAY.slip, 1.6); } else if (e === 'skid') say(SAY.skid, 1.6); else if (e === 'heavy') say(SAY.heavy, 1.2);
  }
  const more = (N, jib) => !N.set || N.set < 1 || s.set < 1 || s.fore === 'jib' && jib ? '' : N.gain > 12 ? (jib ? SAY.midGood : SAY.innerGood) : N.gain < -12 ? (jib ? (twa > 138 ? SAY.midDeep : SAY.midWind) : s.tws0 / KN < 8 ? SAY.innerLight : SAY.innerDeep) : '', GOOD = [SAY.midGood, SAY.innerGood], all = [more(s.mid, true), more(s.inner, INNER.same)], two = all.find((m) => m && !GOOD.includes(m)) || all.find(Boolean) || ''; if (O.hints && two && (old.inner.set < 1 || old.mid.set < 1) && (s.inner.set === 1 && old.inner.set < 1 || s.mid.set === 1 && old.mid.set < 1 || old.set < 1)) say(two, 5); // what the second sail gives, as soon as it is up
  if (now < sticky) return;
  const fits = s.set === 1 && !s.pending, k = s.tws0 / KN, line = station === 'winch' ? winchWords(F, awa, twa) : station === 'main' ? mainWords(awa, heel) : '', fix = !CALM.has(line) ? line : ''; let m = ''; // with both in hand, a sheet that needs work comes first
  if (s.out) m = SAY.out; else if (s.broach) m = SAY.broach; else if (!O.hints) m = '';
  else if (F.poleT) m = SAY.poling;
  else if (big && vang && station === 'main' && heel > vang + 2 && s.main.tight) m = SAY.vangYou;
  else if (heel > 26) m = big ? (station === 'main' && s.main.sheet < mainFor(awa, heel) - 0.05 ? SAY.mainKite : SAY.heelKite) : station === 'main' ? SAY.heelMain : !hand && s.main.want < 2 ? (s.main.want ? SAY.reef2 : SAY.heel) : SAY.heel;
  else if (s.main.left) m = SAY.reefing; else if (s.mission === 'plane' && s.want === 'asym' && s.set === 1 && !fix) m = s.u / KN > BOATS[boat].plane ? (twa > zone[0] && twa < zone[1] ? SAY.planing : SAY.lucky) : twa > zone[1] ? SAY.lower : twa < zone[0] || heel > 21 ? SAY.higher : SAY.catching;
  else if (s.mission === 'light' && s.want === 'jib' && s.t > 6) m = SAY.useLight; else if ((s.mission === 'asym' || s.mission === 'plane') && s.want !== 'asym') m = SAY.useAsym; else if (s.mission === 'sym' && s.want !== 'sym') m = SAY.useSym;
  else if (s.mission === 'reef' && k > 14.5 && s.main.want === 0) m = SAY.reefNow; else if (fits && k > SAILS[s.fore].limit * 1.15) m = SAY.strong;
  else if (fits && s.fore !== 'jib' && awa < SAILS[s.fore].from[1] && F.power < 0.4) m = SAY.tooHigh[s.fore]; else if (fits && s.mission === 'broach' && gustNear() && Math.abs(s.course) < 135) m = gustNear() < 2 ? SAY.gustSoon : helm ? SAY.gustTurn : SAY.gustKite;
  else if (fix) m = fix; else if (two && !GOOD.includes(two)) m = two; else if (!helm) m = line;
  else {
    const best = sailFor(twa, k), turning = Math.abs(s.r) > 0.06 && (twa < 60 || twa > 140);
    m = turning ? '' : twa < 36 ? SAY.noGo : fits && s.mission === 'tack' && twa < 62 && s.u > 1.5 ? SAY.tackTurn : fits && s.mission === 'asym' && s.fore === 'asym' && twa > 110 ? (station === 'main' ? SAY.gybeMain : SAY.gybeTurn)
      : fits && s.mission === 'sym' && s.fore === 'sym' && twa < 147 ? SAY.deeper : s.mission === 'broach' && !s.passing && twa > 128 ? SAY.upTurn : fits && best !== s.want && s.mission !== 'free' ? SAY.fits(SAIL[best]) : fits && awa > SAILS[s.fore].hide[1] ? SAY.covered : gustNear() ? (big && gustNear() > 1 ? SAY.gustTurn : SAY.gust) : two || SAY.good; }
  if (m !== hint && (now - hintAt > 900 || m === SAY.release)) say(m); // «let go» cannot wait
}
const CALM = new Set(['', SAY.trimmed, SAY.mainOk, SAY.guyOk, SAY.tackGo, SAY.gybeGo, SAY.deeper, SAY.up, SAY.covered]); // nothing to do with this sheet now
/** The bow is on its way through the wind: a sail that shakes now is right, and the sheet has to wait. */
const crossing = () => Math.abs(s.r) > 0.06 && Math.abs(s.twa) * D < (s.pending ? (s.front.line < 0.5 ? 12 : 0) : 45);
function mainWords(awa, heel) {
  if (crossing()) return ''; const M = s.main; if (M.aback) return SAY.held; if (tie && M.tie && !M.held) return SAY.tying; if (tie && !M.tie && s.set === 1 && Math.abs(s.twa) * D > 150 && M.sheet > 0.6 && Math.abs(s.r) < 0.03) return SAY.tieNow; if (!M.tight && heel < vang - 6) return SAY.vangOn;
  const to = mainFor(awa, heel); return s.luff ? SAY.mainIn : s.main.sheet < to - 0.13 ? SAY.mainOut : SAY.mainOk; }
function winchWords(F, awa, twa) {
  if (s.set < 1) return ''; if (I.line === 'guy' && s.fore === 'sym') { const d = F.guy - guyFor(awa), h = F.high - highFor(awa, s.aw.speed); return d < -0.1 ? SAY.guyBack : d > 0.1 ? SAY.guyOut : h < -0.13 ? SAY.poleUp : h > 0.13 ? SAY.poleDown : SAY.guyOk; }
  if (F.jam) return F.help ? SAY.unjamming : SAY.ride; if (I.ease && !hand && F.load > 300) return SAY.palm;
  const d = F.line - lineFor(s.fore, awa); if (F.backed) return SAY.release; if (crossing()) return SAY.wait; if (hand && d > 0.07) return SAY.pull; if (!hand && F.turns < 3) return SAY.wraps; if (!hand && F.turns > 3 && F.load < 260 && d > 0.07) return SAY.wraps4off; if (!hand && F.turns < 4 && F.load > grips(3) * 0.7) return SAY.wraps4;
  if (d > 0.07) return F.load < 320 ? SAY.pull : F.turns < 3 ? SAY.wraps3 : SAY.crank; if (d < -0.09 || F.stall) return SAY.easeIt;
  if (s.mission === 'tack' && !s.pending) return SAY.tackGo; if (s.mission === 'asym' && s.fore === 'asym' && !s.pending) return SAY.gybeGo; if (s.mission === 'sym' && twa < 147) return SAY.deeper;
  if (s.mission === 'broach' && !s.passing && Math.abs(s.course) > 128) return SAY.up; if (awa > SAILS[s.fore].hide[1]) return SAY.covered; return F.luff ? SAY.luff : SAY.trimmed;
}

// ---------- controls ----------
const tiller = $('#tiller'), sheet = $('#sheet'), dial = $('#dial'), HOLD = ['left', 'right', 'pull', 'ease', 'crank', 'in', 'out'];
function letGo() { I.rudder = 0; for (const k of HOLD) I[k] = false; I.turned = 0; dragging = false; }
function drag(el, move, end, free) {
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.dataset.on = 1; if (!free) touch(); move(e, true); });
  el.addEventListener('pointermove', (e) => { if (el.dataset.on) move(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => { if (el.dataset.on) { delete el.dataset.on; end?.(); } });
}
drag(tiller, (e) => { const r = tiller.getBoundingClientRect(); I.rudder = clamp(((e.clientX - r.left) / r.width * 2 - 1) / 0.72, -1, 1); }, () => { I.rudder = 0; });
drag(sheet, (e) => { const r = sheet.getBoundingClientRect(); I.sheet = clamp(1 - (e.clientY - r.top - 22) / (r.height - 44), 0, 1); });
drag(dial, (e, first) => { // circles around the drum, in either direction: both gears bring the line in
  if (O.buttons) { I.crank = true; return; } const r = dial.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; if (Math.hypot(x, y) < r.width * 0.1) return;
  const a = Math.atan2(x, -y); if (!first) { const d = norm(a - was); if (Math.abs(d) < 1.6) { I.turned += Math.abs(d); arm += d; } } was = a;
}, () => { I.crank = false; });
dial.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { touch(); I.crank = true; e.preventDefault(); } }); dial.addEventListener('keyup', () => { I.crank = false; });
for (const b of $$('[data-hold]')) { const k = b.dataset.hold;
  drag(b, (e, first) => { if (!first) return; if (k === 'ease' && s.front.backed) I.acts.push('release'); else I[k] = true; }, () => { I[k] = false; });
  b.onclick = (e) => { if (e.detail === 0) { touch(); if (k === 'ease' && s.front.backed) I.acts.push('release'); else { I[k] = true; setTimeout(() => { I[k] = false; }, 350); } } }; }
/** At the first touch, not at the click: a phone sends no click from a second finger while the first holds the wheel. */
function tap(b, go) { let done = false; b.addEventListener('pointerdown', (e) => { if (e.button) return; done = true; go(); }); b.onclick = (e) => { if (e.detail && done) { done = false; return; } go(); }; }
const order = (a) => { touch(); if (a === 'vang' || a === 'tie') { I.acts.push(a + (s.main[a === 'vang' ? 'tight' : 'tie'] ? '-' : '+')); return; } if (I.line === 'guy' && s.fore === 'sym' && /^turn/.test(a)) a = 'pole' + a[4]; if (helm && ['tack', 'gybe', 'up', 'down'].includes(a)) { say(SAY.steer, 2.5); return; } I.acts.push(a); if (a === 'tack' || a === 'gybe') { say(a === 'tack' ? 'Τακ! Στρίβουμε.' : 'Πόντζα! Μαΐστρα μέσα, κεφάλια χαμηλά.', 2); } else if (a === 'reef+' && s.main.want < 2) say(SAY.reefing, 3); };
for (const b of $$('[data-act]')) tap(b, () => order(b.dataset.act));
for (const b of $$('[data-st]')) tap(b, () => press(b.dataset.st));
for (const b of $$('[data-line]')) tap(b, () => { touch(); I.line = b.dataset.line; sync(); });
let px = 0; drag(canvas, (e, first) => { if (first) sails(false); if (state !== 'play') return; if (!first) view.turn((e.clientX - px) * 0.006); px = e.clientX; dragging = true; }, () => { dragging = false; }, true);
$('#pause').onclick = pause; tap($('#sailb'), () => sails($('#sails').hidden)); tap($('#cam'), flip); $('#snd').onclick = () => { O.sound = !O.sound; noise.play(O.sound); sync(); heard(); };
function heard() { // says if the device really plays, so silence is not a riddle
  if (!O.sound) { say('Ήχος κλειστός.', 1.5); return; } const from = noise.played;
  setTimeout(() => { if (O.sound && state === 'play') say(noise.state === 'running' && noise.played > from ? 'Ήχος ανοιχτός. Δεν ακούτε; Δυναμώστε την ένταση.' : 'Η συσκευή δεν αφήνει τον ήχο να παίξει.', 5); }, 700);
}
function flip() { cam = CAMS[(CAMS.indexOf(cam) + 1) % 3]; sync(); say(`Κάμερα: ${CAM[cam].toLowerCase()}.`, 1.2); }
function sync() {
  const h = helm; $('#orders').hidden = h; tiller.hidden = !h || O.buttons; $('#tbtns').hidden = !h || !O.buttons; $('#winch').hidden = hand || station !== 'winch'; $('#mainbox').hidden = !(station === 'main' || hand && station === 'winch'); $('#free').hidden = !hand || station !== 'winch'; $('#reef1').hidden = $('#reef2').hidden = !!hand; $('#vang').hidden = !vang || station !== 'main'; $('#tie').hidden = !tie; $('#out').hidden = $('#in').hidden = !O.buttons; sheet.setAttribute('aria-label', station === 'winch' ? 'Σκότα μπροστινού πανιού' : 'Σκότα μαΐστρας');
  $('#knob').textContent = STATION.helm; for (const n of [tiller, $('#tbtns')]) n.setAttribute('aria-label', STATION.helm); for (const b of $$('[data-st]')) b.textContent = b.dataset.st === 'winch' ? place2() : STATION[b.dataset.st]; $('#snd').setAttribute('aria-pressed', O.sound); $('#cam').setAttribute('aria-label', `Κάμερα: ${CAM[cam]}. Αλλαγή`);
  for (const b of $$('[data-st]')) b.setAttribute('aria-pressed', b.dataset.st === 'helm' ? helm : b.dataset.st === station); for (const b of $$('[data-line]')) b.setAttribute('aria-pressed', b.dataset.line === I.line);
}
/** On a tall phone the hint sits under the gauges, whatever their height. */
function place() { if (state === 'gone') return; const g = $('#goal').hidden ? $('.top') : $('#goal'), r = g.getBoundingClientRect(), t = $('.tools').getBoundingClientRect(), o = $('#stage').getBoundingClientRect().top; if (r.height) $('#stage').style.setProperty('--hintTop', `${Math.round(Math.max(r.bottom, t.bottom) - o + 8)}px`); }
const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'out', ArrowDown: 'in' }, CODE = { KeyK: 'crank', KeyJ: 'pull', KeyL: 'ease' }, ACT = { KeyT: 'tack', KeyG: 'gybe', BracketLeft: 'turn-', BracketRight: 'turn+', KeyQ: 'up', KeyE: 'down', KeyV: 'vang', KeyB: 'tie' };
addEventListener('keydown', (e) => {
  if (state === 'pause' && (e.code === 'KeyP' || e.code === 'Escape')) { sail(); return; } if (state !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Escape' && !$('#sails').hidden) { sails(false); $('#sailb').focus(); return; }
  if (KEYS[e.key]) { touch(); I[KEYS[e.key]] = true; e.preventDefault(); } else if (CODE[e.code]) { touch(); if (e.code === 'KeyL' && s.front.backed) I.acts.push('release'); else I[CODE[e.code]] = true; } else if (ACT[e.code] && !e.repeat) { if (!/^Key[VB]$/.test(e.code) || station === 'main') order(ACT[e.code]); }
  else if (/^[123]$/.test(e.key)) { if (!e.repeat) press(['helm', 'winch', 'main'][e.key - 1]); } else if (e.code === 'KeyC') flip(); else if (e.code === 'KeyP' || e.code === 'Escape') pause();
});
addEventListener('keyup', (e) => { if (KEYS[e.key]) I[KEYS[e.key]] = false; if (CODE[e.code]) I[CODE[e.code]] = false; });
addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); addEventListener('blur', () => { if (state === 'play') pause(); });

// ---------- instruments ----------
const el = { main: $('#dboat'), fore: $('#dfore'), tw: $('#dtw'), aw: $('#daw'), sp: $('#sp'), wd: $('#wd'), he: $('#he'), hb: $('#hb'), ang: $('#awline'), knob: $('#knob'), sk: $('#sk'), ideal: $('#ideal'), goal: $('#goal'), bar: $('#bar'), gt: $('#gt'), lk: $('#lk'), li: $('#li'), load: $('#load'), wraps: $('#wraps'), arm: $('#arm'), tn: $('#tn'), palm: $('#palm'), ease: $('#ease'), pull: $('#pull'), lines: $('#lines'), strip: $('#strip'), sweet: $('#sweet'), pin: $('#pin') };
const nf = new Intl.NumberFormat('el', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); let lineWas = 0;
function instruments() {
  const F = s.front, awa = Math.abs(s.aw.angle) * D, guy = I.line === 'guy' && s.fore === 'sym', val = guy ? 1 - F.guy : F.line, to = guy ? 1 - guyFor(awa) : lineFor(s.fore, awa), rot = (e, a) => e.setAttribute('transform', `rotate(${a.toFixed(1)})`);
  rot(el.tw, norm(s.wind.dir - s.psi) * D); rot(el.aw, s.aw.angle * D); rot(el.main, s.main.angle * D); rot(el.fore, F.angle * D * (s.set > 0.5 ? 1 : 0)); rot(el.hb, clamp(s.heel * D, -80, 80));
  el.knob.style.transform = `translateX(${(I.rudder * 90).toFixed(1)}%)`; el.sk.style.bottom = `calc(${I.sheet * 100}% - ${I.sheet * 44}px)`; const front = hand && station === 'winch', mi = front ? to : mainFor(awa, Math.abs(s.heel) * D); el.ideal.hidden = el.li.hidden = !O.hints; el.ideal.style.bottom = `calc(${mi * 100}% - ${mi * 44 - 19}px)`;
  el.lk.style.bottom = val * 100 + '%'; el.li.style.bottom = to * 100 + '%';
  if (auto || O.buttons || I.crank) { const came = lineWas - val; if (came > 0 && came < 0.05 && F.turns > 2) arm += came * 180; } lineWas = val; rot(el.arm, arm * D % 360); el.arm.setAttribute('opacity', F.turns > 2 || guy ? 1 : 0.3);
  // the strip for planing: where the wind angle is and where the boat lifts. It moves the way the boat turns.
  const strip = s.mission === 'plane' && O.hints; el.strip.hidden = !strip; if (strip) { const a = Math.abs(s.twa) * D, left = s.twa < 0, pos = (x) => { const p = clamp((x - 85) / 70, 0.02, 0.98); return left ? p : 1 - p; }; el.strip.dataset.flip = left ? '' : 1; el.pin.style.left = pos(a) * 100 + '%'; const [p, q] = zone.map(pos); el.sweet.style.left = Math.min(p, q) * 100 + '%'; el.sweet.style.width = Math.abs(p - q) * 100 + '%'; el.pin.dataset.in = a > zone[0] && a < zone[1] ? 1 : ''; }
  if ((note = (note + 1) % 6)) return;
  noise.set(s.aw.speed, s.u); const heel = Math.round(Math.abs(s.heel) * D), m = MISSIONS[s.mission], mark = m.marks[s.next], twa = Math.abs(s.twa) * D;
  el.sp.textContent = nf.format(Math.max(0, s.u / KN)); el.wd.textContent = Math.round(s.wind.speed / KN); el.ang.textContent = Math.round(twa) + '°'; if (!$('#sails').hidden) $('#angnow').textContent = el.ang.textContent; el.he.textContent = heel + '°'; $('#heel').dataset.hot = heel > 25 ? 1 : '';
  if (hand) { const b = $('#free'), n = $('[data-st=winch]'); b.disabled = !F.backed; b.dataset.call = F.backed ? 1 : ''; if (n.textContent !== place2()) n.textContent = place2(); }
  const L = guy ? F.load * 0.8 : F.load, slip = !guy && L > grips(F.turns); el.load.setAttribute('stroke-dasharray', `${Math.min(100, L / 45).toFixed(0)} 100`); el.load.setAttribute('stroke', slip ? '#ff8a5c' : '#ffd23c'); const n = guy ? 3 : F.turns;
  if (el.tn.textContent !== String(n)) { el.tn.textContent = n; el.wraps.innerHTML = Array.from({ length: n }, (_, i) => `<circle r="${26 + i * 5.4}"/>`).join(''); }
  el.ease.textContent = F.backed && !guy ? 'Άσε!' : 'Λάσκαρε'; el.ease.dataset.call = F.backed && !guy ? 1 : ''; el.ease.dataset.lit = auto?.h?.doing === 'ease' ? 1 : ''; el.pull.dataset.lit = auto?.h?.doing === 'pull' ? 1 : ''; el.lines.hidden = s.fore !== 'sym';
  const tip = guy ? F.high - highFor(awa, s.aw.speed) : 0; for (const b of $$('#winch [data-act]')) { const more = b.dataset.act === 'turn+', t = guy ? (more ? 'Ξύλο ▲' : 'Ξύλο ▼') : F.jam ? (more ? '+ Βόλτα' : 'Λύσε') : more ? (F.turns ? '+ Βόλτα' : '3 βόλτες') : '− Βόλτα';
    if (b.textContent !== t) { b.textContent = t; if (guy) b.setAttribute('aria-label', more ? 'Σπινακόξυλο πιο ψηλά' : 'Σπινακόξυλο πιο χαμηλά'); else b.removeAttribute('aria-label'); }
    b.disabled = guy ? (more ? F.high >= 1 : F.high <= 0) : F.jam ? more || F.help > 0 : more ? F.turns > 3 : F.turns < 1; b.dataset.call = guy ? (O.hints && (more ? tip < -0.13 : tip > 0.13) ? 1 : '') : !more && F.jam && !F.help || more && !F.turns && !F.backed ? 1 : ''; }
  el.palm.toggleAttribute('hidden', !(!guy && L > 80 && !F.jam && (I.ease || auto?.h?.doing === 'ease')));
  if (vang) { const v = $('#vang'), t = s.main.tight ? 'Άσε vang' : 'Πάρε vang'; if (v.textContent !== t) v.textContent = t; v.dataset.call = O.hints && s.main.tight && kite(s.fore) && heel > vang + 2 ? 1 : ''; } if (tie) $('#tie').setAttribute('aria-pressed', s.main.tie); $('[data-act="reef+"]').disabled = s.main.want > 1; $('[data-act="reef-"]').disabled = s.main.want < 1;
  sheet.setAttribute('aria-valuenow', Math.round(I.sheet * 100)); tiller.setAttribute('aria-valuenow', Math.round(I.rudder * 100)); $('#lg').setAttribute('aria-label', `${guy ? 'Μπράτσο' : 'Σκότα'}: ${Math.round(100 - val * 100)}% μαζεμένη`);
  el.goal.hidden = !m.goal; el.bar.style.width = Math.min(100, s.progress / (m.goal || 1) * 100) + '%'; const c = Math.floor(s.progress);
  if (mark) { const dist = Math.round(Math.hypot(mark[0] - s.x, mark[1] - s.y)), b = norm(Math.atan2(mark[0] - s.x, mark[1] - s.y) - (cam === 'top' ? 0 : s.psi)) * D; el.gt.innerHTML = `<i style="transform:rotate(${b.toFixed(0)}deg)">↑</i> Σημαδούρα ${s.next + 1} · ${dist} μ. · ${SAIL[s.want]}`; }
  else el.gt.textContent = GOAL(s.mission, c);
}

// ---------- loop ----------
function tick() {
  let input;
  if (state === 'menu') { const far = Math.hypot(s.x, s.y) > 260; s = { ...s, course: far ? clamp(norm(Math.atan2(-s.x, -s.y)) * D, -160, 160) || 90 : s.course }; if (Math.abs(s.course) < 45) s.course = 45 * (Math.sign(s.course) || 1); input = {}; }
  else if (auto) { const q = pilot(s, auto.p), w = station === 'winch' ? hands(s, auto.h) : null; auto = { p: q.p, h: w?.h }; s = { ...s, course: q.course }; input = { ...w?.input, acts: [...q.acts, ...(w?.input.acts ?? [])] }; I.sheet = hand && station === 'winch' ? s.front.line : s.main.sheet; I.rudder = s.rudder; }
  else {
    const most = 11 * TICK, c = I.crank ? 7.5 * TICK : Math.min(most, I.turned); I.turned = Math.min(I.turned - (I.crank ? 0 : c), 0.5);
    input = { helm: helm ? 'me' : 'crew', assist: O.steady, steady: O.steady && !tiller.dataset.on && !I.left && !I.right, front: station === 'winch' ? 'me' : 'crew', main: station === 'main' ? 'me' : 'crew', rudder: I.rudder, mainSheet: I.sheet, sheetTo: I.sheet, line: I.line, crewGuy: I.line !== 'guy', pull: I.pull, ease: I.ease, crank: c, acts: I.acts }; I.acts = [];
  }
  old = s; s = step(s, input); if (hand && s.events.includes('hoist') && station === 'winch') { I.sheet = s.front.line; }
}
/**
 * Fewer pixels help only when the graphics are slow. A phone that saves battery gives 30 frames whatever we draw (WebKit bug 215745), and there is no way to ask it:
 * so one short try with half the detail. No faster: it is the limit of the device, and the picture stays sharp.
 */
let trial = null, capped = 0, able = false;
function pace() {
  const pr = view.info().pr; if (fps > 50) able = false; if (capped && fps > capped * 1.25) capped = 0;
  if (trial) { const won = fps > trial.fps * 1.15; able = won; capped = won ? 0 : trial.fps; view.pixels(won ? trial.pr * 0.8 : trial.pr); trial = null; slowFor = 0; return; }
  slowFor = fps < 38 && !capped ? slowFor + 1 : 0; if (slowFor < 2 || pr <= 0.75) return; slowFor = 0;
  if (able) view.pixels(pr * 0.8); else { trial = { fps, pr }; view.pixels(pr * 0.5); }
}
function frame(now) {
  if (state === 'gone') return; requestAnimationFrame(frame); const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; if (!view) return;
  frames.push(dt); if (frames.length >= 45) { fps = frames.length / frames.reduce((a, b) => a + b); frames = []; pace(); $('#fps').textContent = `${Math.round(fps)} καρέ${capped ? ', όριο συσκευής' : ''} · ×${view.info().pr.toFixed(2)}`; }
  if (state === 'play' || state === 'menu') {
    const key = (I.right ? 1 : 0) - (I.left ? 1 : 0); if (!auto) { if (key) I.rudder += (key - I.rudder) * Math.min(1, dt * 4); else if (!tiller.dataset.on) I.rudder *= Math.exp(-dt * 7); I.sheet = clamp(I.sheet + ((I.out ? 1 : 0) - (I.in ? 1 : 0)) * dt * 0.4, 0, 1); }
    rest += dt; while (rest >= TICK) { tick(); rest -= TICK; if (state === 'play') { const p = track[track.length - 1]; if (Math.hypot(p[0] - s.x, p[1] - s.y) > 2.5) track.push([s.x, s.y, Math.abs(s.heel) * D]); advise(); if (s.done) { instruments(); finish('done'); break; } } }
    if (state === 'play') instruments();
  }
  if (!dragging) view.release(dt);
  const k = clamp(rest / TICK, 0, 1), mix = { ...s }; for (const n of ['x', 'y', 'heel', 't']) mix[n] = old[n] + (s[n] - old[n]) * k; mix.psi = old.psi + norm(s.psi - old.psi) * k; if (I.line === 'guy' && s.fore === 'sym') { mix.hand = 1 - s.front.guy; mix.onGuy = true; }
  view.render(mix, state === 'play' || state === 'pause' ? cam : 'chase', calm.matches, dt, state !== 'play');
}
function mount(gl) {
  try { view = createView(canvas, O.quality, gl, rig); } catch (e) { console.error(e); $('#panel').innerHTML = '<div class="card"><h1>Η συσκευή δεν ανοίγει 3D</h1><p>Ο προσομοιωτής χρειάζεται γραφικά WebGL 2. Αν μόλις έκλεισε, περιμένετε λίγο και ανοίξτε τον ξανά. Αλλιώς δοκιμάστε άλλον browser ή άλλη συσκευή.</p></div>'; return false; }
  view.resize(canvas.clientWidth, canvas.clientHeight); return true;
}
const box = new ResizeObserver(place); box.observe($('#goal')); box.observe($('.top'));
new ResizeObserver(() => { view?.resize(canvas.clientWidth, canvas.clientHeight); place(); }).observe(canvas);
let waiting = 0; // a device short of memory takes the graphics away; usually it gives them back by itself
canvas.addEventListener('webglcontextlost', () => { if (state === 'play') pause(); clearTimeout(waiting); waiting = setTimeout(() => { state = 'lost'; panel('<h1>Τα γραφικά σταμάτησαν</h1><p>Η συσκευή έκλεισε το 3D, συνήθως επειδή πιέστηκε. Ανοίξτε το ξανά με ελαφριά γραφικά.</p><div class="row"><button class="btn" id="again">Άνοιγμα ξανά</button></div>'); $('#again').onclick = () => { location.hash = 'low'; location.reload(); }; }, 4000); });
canvas.addEventListener('webglcontextrestored', () => { clearTimeout(waiting); if (state === 'lost') menu(); });
$('#rQ').onchange = (e) => { if (state === 'lost') return; if (state === 'play') pause(); O.quality = e.target.value; const gl = view?.clear(); view = null; if (mount(gl)) { view.reset(MISSIONS[s.mission].marks); frames = []; slowFor = capped = 0; trial = null; able = false; } };
const q = new URLSearchParams(location.search), level = q.get('q') ?? location.hash.slice(1); O.quality = ['low', 'mid', 'high'].includes(level) ? level : 'mid'; $('#rQ').value = O.quality;
if (hand) $('#stage').dataset.hand = 1; if (UI.canvas) canvas.setAttribute('aria-label', UI.canvas);
if (mount()) { menu(); requestAnimationFrame((t) => { last = t; frame(t); }); }
window.__sim = { get auto() { return auto; }, get s() { return s; }, set: (p) => { s = old = { ...s, ...p }; }, I, O, begin, take, hold, flip, tick, info: () => ({ ...view.info(), fps, capped }), pace: (f) => { fps = f; pace(); }, get state() { return state; }, get station() { return station || 'helm'; }, get helm() { return helm; }, set cam(c) { cam = c; sync(); } };
return { /** Everything off, and the graphics memory back to the device. */ stop() { noise.play(false); state = 'gone'; box.disconnect(); const gl = view?.clear(); view = null; gl?.dispose(); gl?.forceContextLoss(); } };
}
