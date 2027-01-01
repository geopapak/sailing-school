// node design/boats-2027-01/build.mjs  -> index.html, one file that opens without internet: a choice of three boats
import { rolldown } from 'rolldown';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
const at = (p) => fileURLToPath(new URL(p, import.meta.url)), read = (p) => readFileSync(at(p), 'utf8');
const DINGHY = at('../simulator-2026-12/src/main.js'), vendor = '../simulator-2026-12/vendor/';

// The approved dinghy game is used as it is. These are the only differences, made here and not in its folder: it can be started, stopped, and it has a way back.
const CHANGES = [
  ["import { createSound } from './sound.js';\n", ''],
  ['const noise = createSound();', 'const noise = env.sound;'],
  ["document.addEventListener('visibilitychange'", "addEventListener('visibilitychange'"],
  ['panel(`<h1>${T(UI.title)}</h1>', 'panel(`<button class="home" id="home">← Σκάφη</button><h1>${T(UI.title)}</h1>'],
  ['  wire(); demo();\n', "  $('#home').onclick = env.home; wire(); demo();\n"],
  ['  requestAnimationFrame(frame);\n', "  if (state === 'gone') return; requestAnimationFrame(frame);\n"],
];
function dinghy(code) {
  for (const [a, b] of CHANGES) { if (code.split(a).length !== 2) throw new Error(`The dinghy game changed: ${a}`); code = code.replace(a, () => b); }
  const cut = code.lastIndexOf('\n', code.indexOf('const $ =')) + 1;
  return `${code.slice(0, cut)}export function launch(env) { const { addEventListener, requestAnimationFrame, setTimeout } = env;\n${code.slice(cut)}
return { stop() { noise.play(false); state = 'gone'; const gl = view?.clear(); view = null; gl?.dispose(); gl?.forceContextLoss(); } }; }`;
}
/** The page of a game as a template: its styles and what is inside its body. */
function template(id, file) {
  const html = read(file), style = html.slice(html.indexOf('<style>'), html.indexOf('</style>') + 8), body = html.slice(html.indexOf('>', html.indexOf('<body')) + 1, html.indexOf('<script>'));
  return `<template id="t-${id}">${style.replace('</style>', '.home{min-height:44px;margin:-8px 0 4px -10px;padding:4px 10px;border:0;border-radius:var(--rad);background:none;color:var(--act);font-weight:650}</style>')}${body}</template>`;
}

const b = await rolldown({ input: at('src/main.js'), plugins: [{ name: 'boats',
  resolveId: (id) => id === 'three' ? at(vendor + 'three.module.min.js') : id === './three.core.js' ? at(vendor + 'three.core.min.js') : null,
  transform: (code, id) => id === DINGHY ? { code: dinghy(code), map: null } : null }] });
const { output } = await b.generate({ format: 'iife', minify: true });
const js = output[0].code.replace(/<\/script/gi, '<\\/script');
const licence = '/* Includes three.js 0.188.0, MIT licence, (c) 2010-2026 three.js authors. See design/simulator-2026-12/vendor/LICENSE. */\n';
const html = read('src/page.html').replace('<!--GAMES-->', () => template('small', '../simulator-2026-12/src/page.html') + template('keel', '../keelboat-2027-01/src/page.html')).replace('/*APP*/', () => licence + js);
writeFileSync(at('index.html'), html);
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB, gzip ${(gzipSync(html).length / 1024).toFixed(0)} KB`);
