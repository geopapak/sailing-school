// The wind island: screens that no earlier prototype had (S-007, task U1). Nothing is stored or sent.
import kids from '../../../content/el/kids/wind.json';
import teens from '../../../content/el/teens/wind.json';
import adults from '../../../content/el/adults/wind.json';
import { wind, offWind, STUCK_AFTER } from '../../../src/games/wind/index.ts';
import { advance } from '../../../src/games/clock.ts';
import * as T from './tries.js';
import * as D from './draw.js';
import { PICTURE, TEXT } from './text.js';

const PACK = { kids, teens, adults }, BANDS = ['kids', 'teens', 'adults'];
const IDS = kids.lessons.map((l) => l.conceptId);
const OLD = { kids: [0, 'K1a', 'K1b', 'K2b', 'K3b'], teens: [0, 'T1a', 'T1b', 'T2b', 'T3a'], adults: [0, 'A1a', 'A1b', 'A2a', 'A3a'] };
const MODES = ['steer', 'trim', 'full'], SKILLS = ['steer', 'trim', 'tack', 'gybe', 'route'];
const S = { band: 'kids', brief: true, sound: false, concepts: {}, skills: new Set(), best: 0, round: 0 };
const root = document.documentElement, app = document.querySelector('#app');
const $ = (s) => app.querySelector(s), $$ = (s) => [...app.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const t = (k, v = {}) => TEXT[k][BANDS.indexOf(S.band)].replace(/\{(\w+)\}/g, (_, n) => v[n]);
const pack = () => PACK[S.band], lesson = (n) => pack().lessons[n], short = () => S.band === 'kids' && S.brief;
const said = (step) => (short() && step.brief ? step.brief : step);
const word = (k) => (short() && pack().game.brief?.[k]) || pack().game.texts[k];
const clamp = T.clamp;

/* ---------- the frame ---------- */
let stop = () => {};
const btn = (text, go, alt, more = '') => `<button class="btn${alt ? ' alt' : ''}" data-go="${go}" ${more}>${text}</button>`;
const guide = (text) => (S.band === 'kids' ? `<div class="guide">${D.buoyArt(true)}<p>${text}</p></div>` : `<p>${text}</p>`);
const coach = (x) => (x.review === 'coach' ? `<span class="tag">${t('coach')}</span>` : '');
const top = (back, to, right = '') => `<div class="row between">${btn(back, to, 1)}${right}</div>`;
const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h6v18H4zM14 3h6v18h-6z"/></svg>', PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2L21 12 5 22Z"/></svg>';
const actions = {}; let shown = false; // the reviewer's bar stays just above the screen
function show(html, name) {
  stop(); stop = () => {};
  delete root.dataset.play; delete root.dataset.paused; root.dataset.band = S.band;
  app.className = name; app.innerHTML = html; app.dataset.sail = 'yellow';
  for (const b of $$('[data-go]')) b.onclick = () => open(b.dataset.go);
  shrink.disconnect(); for (const e of $$('.sea')) shrink.observe(e);
  const h = $('h1'); h.tabIndex = -1; h.focus({ preventScroll: true }); if (shown) app.scrollIntoView(); shown = true;
}
const shrink = new ResizeObserver((list) => { for (const { target: e, contentRect: r } of list) { const v = e.viewBox.baseVal; e.style.setProperty('--z', clamp(Math.min(r.width / v.width, r.height / v.height), 0.4, 1)); } });
const open = (go) => { const [name, ...rest] = go.split('/'); (actions[name] ?? SCREENS[name])(...rest.map((x) => (/^\d+$/.test(x) ? +x : x))); };
/** One live line, changed only when the words change. */
const say = (text) => { const e = $('#say'); if (e && e.textContent !== text) e.textContent = text; };
let ac;
function beep(good) {
  if (!S.sound) return;
  try { ac ??= new AudioContext(); ac.resume(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = good ? 660 : 260; g.gain.setValueAtTime(0.12, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.25); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.25); } catch { /* no sound here */ }
}
/** At the first touch, not at the click: a phone sends no click from a second finger while the first one steers. */
function tap(b, go) { let done = false; b.addEventListener('pointerdown', (e) => { if (e.button) return; done = true; go(); }); b.onclick = (e) => { if (e.detail && done) { done = false; return; } go(); }; }
/** Buttons that work while held, by touch, mouse or keyboard. Several at once. */
function holds(input, keys, busy) {
  const set = (k, v) => { input[k] = v; $(`[data-k="${k}"]`)?.classList.toggle('held', !!v); if (v) busy?.(); };
  for (const b of $$('[data-k]')) {
    const k = b.dataset.k;
    b.onpointerdown = (e) => { try { b.setPointerCapture(e.pointerId); } catch { /* old browser */ } set(k, 1); };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => set(k, 0);
    b.oncontextmenu = (e) => e.preventDefault();
    b.onclick = (e) => { if (e.detail === 0) { set(k, 1); setTimeout(() => set(k, 0), 180); } }; // Enter, Space, a switch or a screen reader
  }
  const down = (e) => { if (keys[e.key] && !e.target.matches('input,select')) { e.preventDefault(); set(keys[e.key], 1); } };
  const up = (e) => { if (keys[e.key]) set(keys[e.key], 0); };
  const clear = () => { for (const k in input) set(k, 0); };
  addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', clear);
  return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', clear); };
}
function loop(frame) {
  let id = 0, last = 0, on = true;
  const tick = (n) => { if (!on) return; const dt = clamp((n - last) / 1000 || 0, 0, 0.05); last = n; frame(dt); if (on) id = requestAnimationFrame(tick); };
  id = requestAnimationFrame(tick);
  return () => { on = false; cancelAnimationFrame(id); };
}

/* ---------- map ---------- */
const isDone = () => IDS.every((id) => id in S.concepts);
const nextLesson = () => IDS.findIndex((id) => !(id in S.concepts));
const canCount = () => SKILLS.filter((k) => S.skills.has(k)).length;
function home(net = 'on') {
  const learned = IDS.filter((id) => id in S.concepts).length;
  const state = isDone() ? `${t('cardDone')}${canCount() ? ` · ${t('cardCan', { n: canCount() })}` : ''}` : canCount() ? t('cardCan', { n: canCount() }) : learned ? t('cardLessons', { n: learned }) : t('cardNew');
  const where = net === 'on' ? '' : `<span class="soft">${net === 'have' ? t('onDevice') : t('needsNet')}</span>`;
  const later = (art, name) => `<div class="isle later">${D.round(D.ART[art])}<span><strong>${name}</strong><span class="soft">${t('coming')}</span></span></div>`;
  const skills = SKILLS.filter((k) => S.skills.has(k));
  show(`<div class="row end">${btn(t('settings'), 'settings', 1)}</div><h1>${t('home')}</h1>
    <div class="isles"><button class="isle open" data-go="${net === 'miss' ? 'message/alone' : 'island'}">${D.round(D.ART.wind)}<span><strong>${t('island')}</strong><span class="soft">${state}</span>${where}</span></button>
    ${later('boat', 'Το σκάφος')}${later('knots', 'Κόμποι')}${later('anchor', 'Αγκυροβολία')}${later('safety', 'Ασφάλεια')}</div>
    ${skills.length ? `<div class="card"><h2>${t('shown')}</h2><ul class="can">${skills.map((k) => `<li>★ ${word(`skill.${k}`)}</li>`).join('')}</ul></div>` : ''}`, 'home');
}

/* ---------- island ---------- */
const stagesDone = () => ['steer', 'trim', 'route'].filter((k) => S.skills.has(k)).length;
const chart = (next) => `<svg class="sea" viewBox="0 0 360 144" aria-hidden="true">${D.course([...IDS.map((id, i) => ({ text: i + 1, done: id in S.concepts })), { art: D.ART.game }, { art: D.ART.quiz }], next)}</svg>`;
function island() {
  const n = nextLesson(), started = IDS.some((id) => id in S.concepts), all = n < 0;
  const row = (go, art, title, state, extra, flag) => `<li><button class="isle stop ${extra}" data-go="${go}">${D.round(D.ART[art])}<span><strong>${title}</strong><span class="soft">${state}</span></span>${flag ? `<span class="flag">${t('next')}</span>` : ''}</button></li>`;
  const list = pack().lessons.map((l, i) => {
    const c = S.concepts[l.conceptId];
    return row(`lesson/${i}`, l.conceptId, `${i + 1}. ${l.title}`, c ? t(c.ok ? 'done' : 'again') : t('lesson', { n: i + 1 }), `${c ? 'done' : ''} ${i === n ? 'next' : ''}`, i === n);
  });
  const after = all && stagesDone() < 3;
  list.push(row('stages', 'game', word('title'), stagesDone() ? t('stages', { n: stagesDone() }) : t('game'), after ? 'next' : '', after));
  list.push(row('final', 'quiz', t('quiz'), t('quizHint'), '', false));
  show(`${top(t('toMap'), 'home')}<h1>${t('island')}</h1><div class="two"><div>${chart(all ? (stagesDone() < 3 ? 5 : 6) : n)}<div style="height:12px"></div>
    ${guide(t(all ? 'introDone' : started ? 'introSome' : 'introNew'))}<div class="row" style="margin-top:12px">${all ? btn(t('afterGame'), 'stages') : btn(t('goNext', { name: lesson(n).title }), `lesson/${n}`)}</div></div>
    <ol class="stops">${list.join('')}</ol></div>`, 'island');
}

/* ---------- lesson: try, see, explain ---------- */
function lessonScreen(n, k = 0) {
  const l = lesson(n), step = l.steps[k], text = said(step), many = l.steps.length > 1;
  const part = many ? ` <small><span class="sr">${t('exercise')} </span>${t('part', { n: k + 1, all: l.steps.length })}</small>` : '';
  const head = `${k === 0 && l.why ? why(l) : ''}`;
  const view = EXERCISE[step.exercise](step);
  const hold = view.pause ? `<button class="btn alt icon" id="pause" aria-label="${t('pause')}">${PAUSE}</button>` : '';
  show(`${top(t('toIsland'), 'island', `<span class="row"><button class="btn alt" id="help" hidden>${t('showMe')}</button>${coach(l)}${hold}</span>`)}<h1>${n + 1}. ${l.title}${part}</h1><div class="two try"><div class="task">${head}${guide(text.task)}</div><div class="pic"><svg class="sea" id="pic" viewBox="${view.box}" role="img" aria-label="${view.alt}"></svg></div>
    <div class="card"><p class="say" id="say" aria-live="polite"></p>${view.controls}</div></div>`, 'lesson');
  const pic = $('#pic'), paint = (html) => { pic.innerHTML = html; };
  let finished = false;
  const found = () => {
    if (finished) return;
    finished = true; beep(true); quit();
    if (view.after) paint(view.after());
    explain(n, k);
  };
  const quit = view.run(paint, found);
  const help = setTimeout(() => { if (view.demo && !finished && $('#help')) $('#help').hidden = false; }, root.dataset.fast ? 0 : 30000);
  if ($('#help')) $('#help').onclick = () => { $('#help').hidden = true; view.demo(); };
  stop = () => { clearTimeout(help); quit(); };
}
function explain(n, k) {
  const l = lesson(n), step = l.steps[k], text = said(step), card = $('.try .card');
  const pages = [...text.explain.map((x) => ({ x })), ...(text.safety ?? []).map((x) => ({ x, safe: 1 }))];
  $('.task').remove(); $('#pause')?.remove(); $('#help').remove();
  const turn = (i) => {
    const p = pages[i], last = i === pages.length - 1, more = k + 1 < l.steps.length;
    card.className = `card${p.safe ? ' safe' : ''}`;
    card.innerHTML = `${!k && !i ? why(l) : ''}${pages.length > 1 ? `<p class="soft">${t('count', { n: i + 1, all: pages.length })}</p>` : ''}<h2 tabindex="-1">${p.safe ? `<span class="ring">${D.round(D.ART.safety)}${t('safety')}</span>` : i === 0 ? `✓ ${step.found ?? t('tryDone')}` : l.title}</h2><p class="lines">${p.x}</p>
      <div class="row"><button class="btn" id="on">${!last ? t('more') : more ? t('nextTry') : t('toQuestions')}</button>${i ? `<button class="btn alt" id="bk">${t('back')}</button>` : `<button class="btn alt" id="re">${t('tryAgain')}</button>`}</div>`;
    card.querySelector('h2').focus({ preventScroll: true });
    if (card.getBoundingClientRect().bottom > innerHeight) card.scrollIntoView({ block: card.offsetHeight > innerHeight ? 'start' : 'end' });
    $('#on').onclick = () => (!last ? turn(i + 1) : more ? lessonScreen(n, k + 1) : questions(n));
    if (i) $('#bk').onclick = () => turn(i - 1); else $('#re').onclick = () => lessonScreen(n, k);
  };
  turn(0);
}

const turnPad = (label) => `<div class="turn"><button class="btn alt icon" id="lf" aria-label="${label}: ${t('left').slice(2)}">↺</button><input id="sl" type="range" min="0" max="359" aria-label="${label}"><button class="btn alt icon" id="rt" aria-label="${label}: ${t('right').slice(2)}">↻</button></div>`;
const WAYS = ['βορρά', 'βορειοανατολικά', 'ανατολικά', 'νοτιοανατολικά', 'νότο', 'νοτιοδυτικά', 'δυτικά', 'βορειοδυτικά'];
const why = (l) => (l.why ? `<p class="soft why">${t('why', { why: l.why })}</p>` : '');
/** A thing that turns with a slider or two buttons. `set(angle, over)`: over when the turn has ended. */
function turning(mid, value, set, words = (v) => `${Math.round(v)}°`) {
  const sl = $('#sl'), put = (v, over) => { const a = ((v % 360) + 360) % 360; sl.value = a; set(a, over); sl.setAttribute('aria-valuetext', words(a)); };
  sl.value = value(); sl.setAttribute('aria-valuetext', words(value()));
  sl.oninput = () => put(+sl.value, false); sl.onchange = () => put(+sl.value, true);
  $('#lf').onclick = () => put(value() - 15, true); $('#rt').onclick = () => put(value() + 15, true);
  // The thing itself turns too: it follows a finger that goes round its middle.
  const pic = $('#pic'); let was = null;
  const at = (e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(pic.getScreenCTM().inverse()); return (Math.atan2(p.x - mid[0], mid[1] - p.y) * 180) / Math.PI; };
  pic.classList.add('turns');
  pic.onpointerdown = (e) => { if (e.button) return; pic.setPointerCapture(e.pointerId); was = at(e); };
  pic.onpointermove = (e) => { if (was === null) return; const a = at(e), d = T.norm(a - was); was = a; if (d) put(value() + d, false); };
  pic.onpointerup = pic.onpointercancel = () => { if (was !== null) { was = null; put(value(), true); } };
  return put;
}
const meter = () => `<div class="speed"><span class="soft">${t('speed')}</span><div class="meter"><i id="sp"></i></div><span id="spt"></span></div>`;
const speed = (v) => { const p = Math.round(clamp(v, 0, 1) * 100); $('#sp').style.width = `${p}%`; $('#spt').textContent = `${p}%`; };
const pads = (list) => `<div class="pad">${list.map(([k, text, alt]) => `<button class="btn${alt ? ' alt' : ''}" data-k="${k}">${text}</button>`).join('')}</div>`;
const STEER = [['l', t2('left')], ['r', t2('right')]], SHEET = [['in', t2('sheetIn'), 1], ['out', t2('sheetOut'), 1]];
function t2(k) { return () => t(k); }
const filled = (list) => list.map(([k, f, alt]) => [k, f(), alt]);
const ARROWS = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'out', ArrowDown: 'in' };

/** The exercises that run in time: same loop, pause and «show me». */
function running({ state, step, draw, line, pilot, done }) {
  return (paint, found) => {
    const s = state, input = { l: 0, r: 0, in: 0, out: 0 };
    let paused = false, demo = false, end = 0;
    const off = holds(input, ARROWS, () => { demo = false; });
    running.demo = () => { demo = true; paused = false; };
    const frame = (dt) => {
      if (paused || document.hidden) return;
      const auto = demo ? pilot(s) : null;
      step(s, dt, auto?.steer ?? input.r - input.l, auto?.sheet ?? input.out - input.in, auto);
      draw(s, paint); say(line(s) ?? '');
      if (s.done && (end += dt) > (done ?? 0.5)) found();
    };
    const quit = loop(frame);
    if ($('#pause')) $('#pause').onclick = () => { paused = !paused; const b = $('#pause'); b.innerHTML = paused ? PLAY : PAUSE; b.setAttribute('aria-label', t(paused ? 'resume' : 'pause')); };
    draw(s, paint);
    window.__try = s;
    return () => { quit(); off(); };
  };
}
const EXERCISE = {
  arrow(step) {
    const s = T.arrow(S.band);
    let put;
    const line = () => { const ok = s.signs.filter((x) => T.agrees(s, x)).map((x) => `✓ ${step.live[x.id]}`); return ok.length ? ok.join(' · ') : step.live.off ?? ''; };
    return {
      box: '0 0 360 316', alt: 'Ένα βέλος ανέμου στη μέση και τρία σημάδια γύρω του', controls: turnPad(t('arrow')),
      run(paint, found) {
        const draw = () => { paint(D.drawArrow(s, step.live, s.done)); say(line()); };
        put = turning([212, 220], () => s.at, (a, over) => { s.at = a; if (over) T.settle(s); draw(); if (s.done) { $('#sl').value = s.at; setTimeout(found, still.matches ? 0 : 500); } }, (a) => `προς ${WAYS[Math.round(a / 45) % 8]}`);
        draw(); window.__try = s;
        return () => {};
      },
      demo() { const go = () => { if (s.done || !$('#sl')) return; put(s.at + Math.sign(T.norm(s.wind + 180 - s.at)) * 15, true); setTimeout(go, 220); }; go(); },
    };
  },
  circle(step) {
    const s = T.circle(); let put;
    return {
      box: '0 0 360 312', alt: 'Σκάφος με τον άνεμο από πάνω', controls: turnPad(t('bow')),
      run(paint, found) {
        const draw = () => { paint(D.drawCircle(s)); say(step.live[Math.abs(T.norm(s.h)) < T.NO_GO ? 'inside' : 'outside']); if (s.done) setTimeout(found, still.matches ? 0 : 400); };
        put = turning([180, 178], () => s.h, (a) => { T.turnCircle(s, a); draw(); });
        draw(); window.__try = s; return () => {};
      },
      demo() { const go = () => { if (s.done || !$('#sl')) return; put(s.h + 15, true); setTimeout(go, 160); }; go(); },
    };
  },
  sides(step) {
    const s = T.sides(); let put;
    const line = () => { const p = T.point(Math.abs(T.norm(s.h))); return p === 'zone' ? step.live.zone : `${step.live[s.side]} · ${step.live[p]}`; };
    return {
      box: '0 0 360 312', alt: 'Σκάφος που στρέφεται, με τον άνεμο από πάνω', controls: turnPad(t('bow')),
      run(paint, found) {
        const draw = () => { paint(D.drawSides(s, step.live)); say(line()); if (s.done) setTimeout(found, still.matches ? 0 : 400); };
        put = turning([180, 176], () => s.h, (a) => { T.turnSides(s, a); draw(); }, () => line());
        draw(); window.__try = s; return () => {};
      },
      demo() { const go = () => { if (s.done || !$('#sl')) return; put(s.h + 15, true); setTimeout(go, 160); }; go(); },
    };
  },
  harbours(step) {
    const s = T.harbours(S.band); let put, sailOn;
    const points = Object.fromEntries(s.list.map((x) => [x.at, { close: 'όρτσα', beam: S.band === 'kids' ? 'πλάγια' : 'πλαγιοδρομία', broad: 'δευτερόπρυμα', run: 'πρίμα' }[T.point(Math.abs(x.at))]]));
    return {
      box: '0 0 360 352', alt: 'Σκάφος στη μέση και λιμάνια γύρω του, με τον άνεμο από πάνω', controls: `${turnPad(t('bow'))}<button class="btn" id="gogo">${t('go')}</button>`,
      run(paint, found) {
        let quit = () => {};
        const draw = () => { paint(D.drawHarbours(s, PICTURE, points)); if (s.say) say(step.live[s.say]); };
        put = turning([180, 176], () => (s.h + 360) % 360, (a) => { if (s.going) return; T.turnTo(s, a); if (!s.say) say(''); draw(); });
        sailOn = () => {
          T.go(s); draw();
          if (!s.going) return;
          quit(); quit = loop((dt) => { T.sail(s, still.matches ? 9 : dt); draw(); if (!s.going) { quit(); if (s.done) setTimeout(found, still.matches ? 0 : 900); } });
        };
        $('#gogo').onclick = sailOn;
        draw(); window.__try = s; return () => quit();
      },
      demo() { const x = s.list.find((y) => !s.seen.has(y.id)); if (!x || s.going) return; put(x.at, true); setTimeout(() => $('#gogo') && sailOn(), 500); setTimeout(() => $('#help') && ($('#help').hidden = s.done), 2600); },
    };
  },
  trim(step) {
    const s = T.trim(); s.way = 0;
    const words = S.band === 'kids' ? [['όρτσα:', 'μαζεμένο'], ['πλάγια:', 'μισό'], ['πρίμα:', 'ανοιχτό']] : [['παίζει'], ['σωστό'], ['πολύ', 'μαζεμένο']];
    return {
      box: '0 0 360 290', alt: 'Σκάφος με τον άνεμο από το πλάι. Το πανί ανοίγει και κλείνει', controls: pads(filled(SHEET)) + meter(), pause: true,
      run: running({ state: s, step: (x, dt, _, sheet) => { T.stepTrim(x, dt, sheet); x.way += x.speed * dt; }, draw: (x, paint) => { paint(D.drawTrim(x, T.trimSay(x) === 'tight')); speed(x.speed); }, line: (x) => step.live[T.trimSay(x)], pilot: T.pilot.trim }),
      demo: () => running.demo(), after: () => D.sails(S.band === 'kids' ? 'points' : 'trim', words),
    };
  },
  stop(step) {
    return {
      box: '0 0 360 300', alt: 'Σκάφος στα πρίμα, με τον άνεμο από πίσω', controls: pads(filled([...STEER, ...SHEET])) + meter(), pause: true,
      run: running({ state: T.stop(), step: (x, dt, steer, sheet) => T.stepStop(x, dt, steer, sheet), draw: (x, paint) => { paint(D.drawStop(x)); speed(x.speed); }, line: (x) => step.live[T.stopSay(x)], pilot: T.pilot.stop }),
      demo: () => running.demo(),
    };
  },
  upwind(step) {
    const line = (s) => { const k = T.upwindSay(s), b = $('#un'); if (b) b.hidden = k !== 'stuck'; return k === 'edge' ? word('edge') : k === 'stuck' && short() ? word('stuck') : step.live[k]; };
    const s = T.upwind();
    return {
      box: `0 0 ${T.CHART.w} ${T.CHART.h}`, alt: 'Χάρτης με σκάφος κάτω και σημαδούρα κόντρα στον άνεμο', pause: true,
      controls: `${pads(filled(STEER))}<button class="btn" id="un" hidden>${t('unstick')}</button>`,
      run(paint, found) {
        tap($('#un'), () => T.unstick(s));
        return running({ state: s, step: (x, dt, steer, _, auto) => { if (auto?.unstick) T.unstick(x); else T.stepUpwind(x, dt, steer); }, draw: (x, p) => p(D.drawUpwind(x)), line, pilot: T.pilot.upwind, done: 0.8 })(paint, found);
      },
      demo: () => running.demo(),
    };
  },
  compare(step) {
    const seen = new Set();
    return {
      box: '0 0 360 300', alt: 'Σκάφος που αλλάζει πλευρά', controls: `<div class="pad"><button class="btn" data-m="tack">${t('showTack')}</button><button class="btn" data-m="gybe">${t('showGybe')}</button></div>`,
      run(paint, found) {
        let quit = () => {};
        paint(D.drawCompare('tack', 0, PICTURE));
        for (const b of $$('[data-m]')) b.onclick = () => {
          const kind = b.dataset.m; let p = still.matches ? 1 : 0;
          quit(); say(step.live[kind]);
          const end = () => { paint(D.drawCompare(kind, 1, PICTURE)); seen.add(kind); b.classList.add('done'); if (seen.size === 2 && !$('#both')) { $('.pad').insertAdjacentHTML('afterend', `<button class="btn" id="both">${t('more')}</button>`); $('#both').onclick = found; } };
          if (p === 1) return end();
          quit = loop((dt) => { p = Math.min(1, p + dt / 3.2); paint(D.drawCompare(kind, p, PICTURE)); if (p === 1) { quit(); end(); } });
        };
        return () => quit();
      },
    };
  },
  calls(step) {
    const s = T.calls(), keys = ['shout', 'duck', 'sheet'].map((k) => [Math.random(), k]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    return {
      box: '0 0 360 290', alt: 'Σκάφος από πίσω. Η μάτσα είναι στο ύψος του κεφαλιού', controls: `<div class="pad three">${keys.map((k) => `<button class="btn" data-c="${k}">${step.live[k]}</button>`).join('')}</div>`,
      run(paint, found) {
        let quit = () => {};
        const draw = () => paint(D.drawCalls(s, PICTURE, S.band === 'kids'));
        for (const b of $$('[data-c]')) b.onclick = () => {
          T.call(s, b.dataset.c); b.classList.toggle('no', !!s.say); say(s.say ? step.live[s.say] : '');
          if (s.say) { beep(false); return; }
          for (const x of $$('[data-c]')) x.classList.remove('no');
          b.classList.add('done'); b.textContent = `✓ ${step.live[b.dataset.c]}`; draw();
          if (s.size === 3 && !s.swing) quit = loop((dt) => { s.swing = still.matches ? 1 : Math.min(1, s.swing + dt / 0.9); draw(); if (s.swing === 1) { quit(); setTimeout(found, still.matches ? 0 : 500); } });
        };
        draw(); return () => quit();
      },
    };
  },
};

/* ---------- questions ---------- */
function ask(list, { back, title, last, end }) {
  let i = 0; const first = [];
  const one = () => {
    const q = list[i]; let tries = 0;
    const opts = [{ text: q.right, ok: 1 }, ...q.wrong].map((o) => [Math.random(), o]).sort((a, b) => a[0] - b[0]).map((o) => o[1]);
    show(`${top(...back, coach(q))}<h1>${title}</h1><div class="two">${q.image ? `<svg class="sea" id="pic" viewBox="0 0 320 185" aria-hidden="true">${D.defs}${D.PICS[q.image.ask]()}</svg>` : ''}<div class="card"><p class="soft">${t('count', { n: i + 1, all: list.length })}</p><h2>${q.text}</h2>
      <div class="opts">${opts.map((o, n) => `<button class="opt" data-n="${n}">${o.text}</button>`).join('')}</div><p class="say" id="say" aria-live="polite"></p><button class="btn" id="nx" hidden>${i + 1 < list.length ? t('nextQuestion') : last}</button></div></div>`, 'quiz');
    for (const b of $$('.opt')) b.onclick = () => {
      const o = opts[b.dataset.n];
      if (o.ok) {
        first.push([q.conceptId, !tries]); beep(true); b.classList.add('ok'); b.textContent = `✓ ${o.text}`;
        $$('.opt').forEach((x) => { x.disabled = true; }); say(q.rightWhy); $('#nx').hidden = false; $('#nx').focus();
      } else if (!b.classList.contains('no')) {
        tries++; beep(false); b.classList.add('no'); b.textContent = `✗ ${o.text}`;
        if (q.image?.show) $('#pic').innerHTML = D.defs + D.PICS[q.image.show]();
        say(short() ? t('look') : `${o.why} ${t('retry')}`);
      }
    };
    $('#nx').onclick = () => { i++; if (i < list.length) one(); else end(first); };
  };
  one();
}
const find = (id) => pack().questions.find((q) => q.id === id);
function questions(n) {
  const id = IDS[n], list = pack().questions.filter((q) => q.conceptId === id);
  if (n) list.push(find(OLD[S.band][n]));
  ask(list, { back: [t('toIsland'), 'island'], title: `${n + 1}. ${lesson(n).title}`, last: t('finish'), end: (first) => {
    S.concepts[id] = { ok: first.filter((x) => x[0] === id).every((x) => x[1]) };
    after(n);
  } });
}
function after(n) {
  const l = lesson(n), ok = S.concepts[IDS[n]]?.ok, next = nextLesson(), to = next >= 0 ? next : -1;
  show(`${top(t('toIsland'), 'island')}<h1>${t('afterTitle', { n: n + 1 })}</h1><div class="two">${chart(to >= 0 ? to : 5)}<div class="card">
    <p><strong>${ok ? `✓ ${t('afterCan', { can: l.can })}` : `↻ ${t('afterAgain', { can: l.can })}`}</strong></p>${guide(t('rest'))}<div class="row" style="margin-top:12px">${to >= 0 ? btn(t('afterNext', { name: lesson(to).title }), `lesson/${to}`) : btn(t('afterGame'), 'stages')}${btn(t('afterIsland'), 'island', 1)}</div></div></div>`, 'after');
}

/* ---------- game: the real logic of the app ---------- */
const stageDone = (m) => S.skills.has(m === 'full' ? 'route' : m);
function stages() {
  if (S.band === 'kids') return game(MODES.find((m) => !stageDone(m)) ?? 'full');
  show(`${top(t('toIsland'), 'island', coach(pack().game))}<h1>${word('title')}</h1><p>${t('pickStage')}</p><div class="isles">${MODES.map((m, i) => `<button class="isle open" data-go="game/${m}">${D.round(D.boat([90, 60, -50][i], 0, [45, 70, 15][i]))}<span><strong>${stageDone(m) ? '★ ' : ''}${word(`stage.${m}`)}</strong><span class="soft">${word(`intro.${m}`)}</span></span></button>`).join('')}</div>${btn(t('toQuiz'), 'final', 1)}`, 'stages');
}
function game(mode) {
  const i = MODES.indexOf(mode), name = t('step', { n: i + 1, name: word(`stage.${mode}`) });
  show(`${top(t('toIsland'), 'island', coach(pack().game))}<h1>${name}</h1><div class="two"><svg class="sea" viewBox="0 0 360 300" aria-hidden="true">${D.defs}${mode === 'trim' ? D.at(170, 150, D.boat(90, 0, 45, { k: 3, sheet: 1 })) : D.mark(280, 90, '1', false, true) + D.mark(90, 60, '2', false, false) + D.at(120, 210, D.boat(60, 0, 20, { k: 2 }))}${D.windArrow(330, 34, 0)}</svg><div class="card">${guide(word(`intro.${mode}`))}<p class="soft" style="margin-top:10px">${word('simple')}</p>${btn(t('start'), `play/${mode}`)}</div></div>`, 'intro');
}
function play(mode) {
  const keys = { l: 0, r: 0, in: 0, out: 0 }, seed = 7;
  let run = { state: wind.create({ band: S.band, mode }, seed), rest: 0 }, on = true, hold = 0, call, free = false;
  const g = () => run.state;
  const list = filled([...(mode === 'trim' ? [] : STEER), ...(mode === 'steer' ? [] : SHEET)]);
  show(`<h1 class="sr">${word(`stage.${mode}`)}</h1><div class="play"><svg class="sea" id="pic" viewBox="0 0 360 440" role="img" aria-label="Χάρτης με σκάφος, άνεμο και σημαδούρες"></svg><div class="hand"><p class="say" id="say" aria-live="polite"></p>
    <div class="gybe" id="gy" hidden><p>${word('gybeQ')}</p><div class="pad three">${[0, 1, 2].map((n) => `<button class="btn" data-s="${n}">${n + 1}. ${word(`call.${n}`)}</button>`).join('')}</div></div>
    ${pads(list)}${meter()}<div class="toolrow"><button class="btn" id="qz" hidden>${t('resume')}</button><button class="btn alt" id="ps">${t('pause')}</button><button class="btn" id="un" hidden>${t('unstick')}</button><button class="btn alt" id="re" hidden>${t('restart')}</button><button class="btn alt" id="sk" hidden>${t('skip')}</button><button class="btn alt" id="ex" hidden>${t('toIsland')}</button></div></div></div>`, 'game');
  root.dataset.play = '';
  const speak = (text, seconds) => { hold = seconds; say(text); };
  let sail = '', since = 0; // the line says what the sail does, and what to do about it only after a while
  const draw = () => {
    const s = g(), c = s.course;
    let out = D.defs + D.waves([110, 235, 355]);
    if (mode !== 'trim') c.buoys.forEach((b, n) => { out += D.at(b[0], b[1], `<circle r="24" fill="none" stroke="var(--ink)" stroke-width="${n === s.next ? 2.5 : 1}" stroke-dasharray="5 4" opacity="${n < s.next ? 0.3 : 1}"/>`) + D.mark(b[0], b[1], n + 1, n < s.next, n === s.next); });
    const [x, y, k] = mode === 'trim' ? [180, 220, 2.4] : [s.x, s.y, 1.1];
    if (S.band === 'kids' || (S.band === 'teens' && s.t < 15)) out += D.at(x, y, `<path d="${D.sector(mode === 'trim' ? 130 : 70, s.wind - T.NO_GO, s.wind + T.NO_GO)}" fill="url(#hatch)" opacity=".5"/>`);
    $('#pic').innerHTML = out + D.at(x, y, D.boat(s.heading, s.wind, s.boom, { k, sheet: 1 })) + D.windArrow(326, 34, s.wind);
    speed(s.speed);
  };
  const talk = (events) => {
    const s = g(), twa = Math.abs(offWind(s));
    for (const e of events) {
      for (const k of s.shown) S.skills.add(k);
      beep(e !== 'crash');
      let text = word(e === 'done' && mode === 'trim' ? 'done.trim' : e);
      if (e === 'done' && mode === 'full' && S.band === 'teens') { S.best = S.best ? Math.min(S.best, s.t) : s.t; text = t('time', { text, t: s.t.toFixed(0) }); }
      speak(text, e === 'crash' ? 6 : e === 'done' ? 1e9 : 2.5);
    }
    $('#gy').hidden = !(mode !== 'trim' && twa > 145 && !s.done);
    for (const b of $$('[data-s]')) b.classList.toggle('done', s.prep[b.dataset.s]);
    $('#un').hidden = !(s.stuck > STUCK_AFTER) || s.done;
    if (hold <= 0) {
      const st = T.sailState(twa, s.boom), b = s.course.buoys[s.next];
      if (st !== sail) { sail = st; since = s.t; }
      const up = b && Math.abs(T.norm((Math.atan2(b[0] - s.x, s.y - b[1]) * 180) / Math.PI - s.wind)) < T.NO_GO - 3;
      say(s.stuck > STUCK_AFTER ? word('stuck') : s.edge ? word('edge') : st === 'good' && mode !== 'trim' && up && S.band !== 'adults' ? word('zig') : word((st === 'luff' || st === 'tight') && s.t - since > 4 ? `${st}.do` : st));
    }
    if (s.done) { on = false; $('#qz').hidden = false; for (const k of ['#ps', '#sk']) $(k).hidden = true; $('#re').hidden = $('#ex').hidden = false; $('#qz').focus(); }
  };
  const off = holds(keys, ARROWS);
  const pause = (v) => { if (g().done) return; on = !v; if (v) root.dataset.paused = ''; else delete root.dataset.paused; $('#ps').textContent = t(v ? 'resume' : 'pause'); for (const k of ['#re', '#sk', '#ex']) $(k).hidden = !v; };
  const quit = loop((dt) => {
    if (!on) return;
    hold -= dt;
    run = advance(wind, run, { steer: keys.r - keys.l, sheet: keys.out - keys.in, ...(call === undefined ? {} : { call }), ...(free ? { unstick: true } : {}) }, dt);
    if (run.passed.length) { call = undefined; free = false; }
    talk(run.passed.flatMap((s) => s.events)); draw();
  });
  for (const b of $$('[data-s]')) tap(b, () => { call = +b.dataset.s; });
  const hide = () => { if (document.hidden) pause(true); }, blur = () => pause(true);
  document.addEventListener('visibilitychange', hide); addEventListener('blur', blur);
  $('#ps').onclick = () => pause(on); tap($('#un'), () => { free = true; });
  $('#re').onclick = () => play(mode); $('#ex').onclick = island;
  $('#qz').onclick = $('#sk').onclick = () => (S.band !== 'kids' ? stages() : mode === 'full' ? final() : game(MODES[MODES.indexOf(mode) + 1]));
  stop = () => { quit(); off(); document.removeEventListener('visibilitychange', hide); removeEventListener('blur', blur); };
  window.__g = { get: g, set: (s) => { run = { state: s, rest: 0 }; } };
  draw(); $('[data-k]').focus({ preventScroll: true });
}

/* ---------- quiz and «now I can» ---------- */
function final() {
  const list = IDS.map((id) => { const q = pack().questions.filter((x) => x.conceptId === id); return q[S.round % q.length]; });
  S.round++;
  ask(list, { back: [t('toIsland'), 'island'], title: t('quiz'), last: t('finish'), end: (first) => { for (const [id, ok] of first) S.concepts[id] = { ok }; can(first); } });
}
function can(first = IDS.map((id) => [id, S.concepts[id]?.ok ?? true])) {
  const line = (ok) => first.filter((x) => x[1] === ok).map((x) => `<li>${ok ? '✓' : '↻'} ${lesson(IDS.indexOf(x[0])).can}</li>`).join('');
  const skills = SKILLS.filter((k) => S.skills.has(k));
  show(`${top(t('toIsland'), 'island')}<h1>${t('canTitle')}</h1><div class="two"><div class="card"><ul class="can">${line(true) || `<li>${t('canAll')}</li>`}</ul>${line(false) ? `<h2>${t('canAgain')}</h2><ul class="can">${line(false)}</ul>` : ''}</div>
    <div class="card">${skills.length ? `<h2>${t('shown')}</h2><ul class="can">${skills.map((k) => `<li>★ ${word(`skill.${k}`)}</li>`).join('')}</ul>` : ''}${guide(t('end'))}<div class="row" style="margin-top:14px">${btn(t('otherQuestions'), 'final')}${btn(t('playAgain'), 'stages', 1)}${btn(t('toMap'), 'home', 1)}</div></div></div>`, 'now');
}

/* ---------- messages on the island ---------- */
const ICON = { net: 'M8 26Q28 8 48 26M16 36Q28 25 40 36M28 46V47M8 10L48 52', turn: 'M46 24A20 20 0 1 0 48 40M46 10V24H32', warn: 'M28 12L50 52H6ZM28 28V38M28 45V46' };
function message(kind) {
  const note = (icon, title, body, row, hot) => show(`${top(t('toMap'), 'home/miss')}<h1>${t('island')}</h1><section class="note${hot ? ' hot' : ''}" aria-labelledby="nt">${S.band === 'kids' && !hot ? D.buoyArt(true) : `<svg viewBox="0 0 56 63" aria-hidden="true"><path class="line" d="${ICON[icon]}"/></svg>`}<div><h2 id="nt">${title}</h2><p>${body}</p>${row ? `<div class="row">${row}</div>` : ''}</div></section>`, 'message');
  const other = btn(t('other'), 'home/miss', 1);
  if (kind === 'offline') note('net', t('offTitle'), t('offBody'), btn(t('tryNet'), 'message/offline') + other);
  if (kind === 'alone') note('net', t('offTitle'), t('offAlone'), btn(t('tryNet'), 'message/alone'));
  if (kind === 'stale') note('turn', t('staleTitle'), t('staleBody'), btn(t('reopen'), 'message/stale2'));
  if (kind === 'stale2') note('net', t('stale2Title'), t('stale2Body'), '');
  if (kind === 'unsaved') note('warn', t('lostTitle'), t('lostBody'), btn(t('keep'), 'message/unsaved') + btn(t('reopenLose'), 'island', 1), true);
}
function settings() {
  show(`${top(t('toMap'), 'home')}<h1>${t('settings')}</h1><div class="card"><div class="switch"><strong id="sn">${t('sound')}</strong><button class="btn alt" id="snd" role="switch" aria-checked="${S.sound}" aria-labelledby="sn">${t(S.sound ? 'on' : 'off')}</button></div><p class="soft">${t('soundHint')}</p></div>`, 'settings');
  $('#snd').onclick = () => { S.sound = !S.sound; beep(true); $('#snd').textContent = t(S.sound ? 'on' : 'off'); $('#snd').setAttribute('aria-checked', S.sound); };
}
const SCREENS = { home, island, lesson: lessonScreen, questions, after, stages, game, play, final, can, message, settings };

/* ---------- the reviewer's bar ---------- */
const JUMPS = [
  ['Χάρτης και νησί', [['home', 'Χάρτης'], ['home/have', 'Χάρτης χωρίς δίκτυο: στη συσκευή'], ['home/miss', 'Χάρτης χωρίς δίκτυο: θέλει ίντερνετ'], ['island', 'Το νησί']]],
  ['Μαθήματα', [['lesson/0', '1. Από πού φυσάει'], ['lesson/1', '2. Η νεκρή ζώνη'], ['lesson/2', '3. Οι πλεύσεις'], ['lesson/3', '4. Ρυθμίζω το πανί'], ['lesson/3/1', '4β. Σταματώ από πρίμα'], ['lesson/4', '5. Κόντρα στον άνεμο'], ['lesson/4/1', '5β. Αναστροφή και υποστροφή'], ['lesson/4/2', '5γ. Τα τρία βήματα'], ['questions/2', 'Ερωτήσεις μαθήματος'], ['after/0', 'Μετά το μάθημα']]],
  ['Παιχνίδι και κουίζ', [['stages', 'Επιλογή ή εισαγωγή'], ['play/steer', 'Παιχνίδι: τιμόνι'], ['play/trim', 'Παιχνίδι: πανί'], ['play/full', 'Παιχνίδι: και τα δύο'], ['final', 'Κουίζ'], ['can', 'Μπορώ πια να…']]],
  ['Μηνύματα', [['message/offline', 'Δεν κατέβηκε'], ['message/alone', 'Δεν κατέβηκε, χωρίς άλλο νησί'], ['message/stale', 'Το νησί άλλαξε'], ['message/stale2', 'Δεν άνοιξε ούτε τώρα'], ['message/unsaved', 'Το νησί άλλαξε, χωρίς σωσμένη πρόοδο'], ['settings', 'Ρυθμίσεις: ήχος']]],
];
const bar = (id) => document.querySelector(id);
bar('#rGo').innerHTML = '<option value="">διάλεξε…</option>' + JUMPS.map(([g, list]) => `<optgroup label="${g}">${list.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</optgroup>`).join('');
let last = 'home';
const jump = (v) => { last = v; open(v); };
function preset(v) {
  S.concepts = {}; S.skills = new Set();
  if (v === 'some') { S.concepts = { [IDS[0]]: { ok: true }, [IDS[1]]: { ok: false } }; S.skills.add('steer'); }
  if (v === 'done') { IDS.forEach((id, i) => { S.concepts[id] = { ok: i !== 3 }; }); S.skills = new Set(['steer', 'trim', 'tack', 'route']); }
}
bar('#rGo').onchange = (e) => { if (!e.target.value) return; jump(e.target.value); bar('.review').open = false; e.target.value = ''; };
bar('#rBand').onchange = (e) => { S.band = e.target.value; open(last); };
bar('#rBrief').onchange = (e) => { S.brief = !!e.target.value; open(last); };
bar('#rState').onchange = (e) => { preset(e.target.value); open(last === 'home' ? 'home' : 'island'); };
bar('#rSize').onchange = (e) => { root.style.fontSize = `${e.target.value}%`; };
window.__p = { S, T, open: jump, preset, IDS, JUMPS };
home();
