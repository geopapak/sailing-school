// The choice of boat. Each game runs alone in the page: when the player goes back it stops completely and gives the 3D memory back.
import { launch as dinghy } from '../../simulator-2026-12/src/main.js';
import { createSound } from '../../simulator-2026-12/src/sound.js';
import { launch as keelboat } from '../../keelboat-2027-01/src/main.js';
import { CRUISER } from '../../keelboat-2027-01/src/view.js';
import * as cruiser from '../../keelboat-2027-01/src/text.js';
import './fast.js';
import * as fast from './fast.text.js';
import { SPORT } from './sport.js';

const app = document.querySelector('#app'), sound = createSound();
const GAMES = {
  small: { page: 'small', run: (env) => dinghy(env) },
  fast: { page: 'keel', run: (env) => keelboat({ ...env, boat: 'fast', words: fast, rig: SPORT }) },
  cruiser: { page: 'keel', run: (env) => keelboat({ ...env, boat: 'cruiser', words: cruiser, rig: CRUISER }) },
};
let game = null, last = 'small';

/** Listeners and timers that end together with the game. */
function scope() {
  let on = true; const off = [];
  return { end() { on = false; for (const f of off) f(); }, env: {
    addEventListener(type, f, o) { window.addEventListener(type, f, o); off.push(() => window.removeEventListener(type, f, o)); },
    requestAnimationFrame: (f) => window.requestAnimationFrame((t) => { if (on) f(t); }),
    setTimeout: (f, ms) => window.setTimeout(() => { if (on) f(); }, ms),
  } };
}
const show = (id) => app.replaceChildren(document.querySelector('#t-' + id).content.cloneNode(true));
function home(focus = true) {
  if (game) { game.stop(); game.scope.end(); game = null; } delete document.body.dataset.band; delete document.body.dataset.buttons;
  show('home'); for (const b of app.querySelectorAll('[data-boat]')) b.onclick = () => start(b.dataset.boat);
  if (focus) app.querySelector(`[data-boat=${last}]`).focus();
}
function start(name) {
  const s = scope(); last = name; show(GAMES[name].page);
  game = { stop() {}, scope: s }; game.stop = GAMES[name].run({ ...s.env, sound, home: () => home() }).stop;
}
home(false);
window.__boats = { start, home, get on() { return !!game; } };
