// node design/first-lap-2027-01/build.mjs  -> index.html, one file that opens without internet
import { rolldown } from 'rolldown';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
const at = (p) => fileURLToPath(new URL(p, import.meta.url)), read = (p) => readFileSync(at(p), 'utf8');
const SIM = '../simulator-2026-12/', VIEW = at(SIM + 'src/view.js');
const swap = (text, list, what) => list.reduce((t, [a, b]) => { if (t.split(a).length !== 2) throw new Error(`${what} changed: ${a}`); return t.replace(a, () => b); }, text);
const between = (t, a, b) => { const i = t.indexOf(a), j = t.indexOf(b, i); if (i < 0 || j < 0) throw new Error(`Not found: ${a}`); return t.slice(i + a.length, j); };

// The approved bay is used as it is. These differences are made here, not in its folder: room for a second boat and the line, a sign on the sail, and a mark that is easier to see from far away.
const view = (code) => swap(code, [
  ['function boat() {', "const SIGN = { '#e0552b': '●', '#2456a6': '▲' };\nexport function boat() {"],
  ["x.fillText('29', 112, 240)", "x.fillText(SIGN[color] ?? '29', 112, 240)"],
  ['export function createView(canvas, quality, kept) {', 'export function createView(canvas, quality, kept, more) {'],
  ["m.k.scale.setScalar(mode === 'top' ? 2 : 1)", "m.k.scale.setScalar(mode === 'top' ? 2 : THREE.MathUtils.clamp(Math.hypot(m.x - s.x, m.y - s.y) / 32, 1, 2))"], // far away a mark is only a few pixels on a phone
  ['scene.add(sea, dome, b.all, wk.mesh);', 'scene.add(sea, dome, b.all, wk.mesh); more(scene);'],
], 'view.js');
const base = read(SIM + 'src/page.html');
const hud = swap(between(base, '<div id="hud" hidden>', '<div id="panel">'), [
  ['<div class="glass" id="goal"><span id="gt"></span><div><span id="bar"></span></div></div>', '<div class="glass" id="goal"><b id="clock">0:00,0</b><span id="gap"></span><span id="gt"></span></div>'],
  ['<div class="tools">', '<div class="tools"><button class="glass" id="redo" aria-label="Ξανά από τη γραμμή"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12a7.5 7.5 0 1 0 2.6-5.7M4 3.5v4.8h4.8"/></svg></button>'],
  ['<button class="glass" id="pause">Παύση</button>', '<button class="glass" id="pause" aria-label="Παύση"><span>Παύση</span><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg></button>'],
], 'page.html');

const b = await rolldown({ input: at('src/main.js'), plugins: [{ name: 'lap',
  resolveId: (id) => id === 'three' ? at(SIM + 'vendor/three.module.min.js') : id === './three.core.js' ? at(SIM + 'vendor/three.core.min.js') : null,
  transform: (code, id) => id === VIEW ? { code: view(code), map: null } : null }] });
const { output } = await b.generate({ format: 'iife', minify: true });
const js = output[0].code.replace(/<\/script/gi, '<\\/script');
const licence = '/* Includes three.js 0.188.0, MIT licence, (c) 2010-2026 three.js authors. See design/simulator-2026-12/vendor/LICENSE. */\n';
const html = swap(read('src/page.html'), [['/*BASE*/', between(base, '<style>', '</style>')], ['<!--HUD-->', `<div id="hud" hidden>${hud}`], ['/*APP*/', licence + js]], 'page.html of the lap');
writeFileSync(process.argv[2] ?? at('index.html'), html); // another place for a trial build
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB, gzip ${(gzipSync(html).length / 1024).toFixed(0)} KB`);
