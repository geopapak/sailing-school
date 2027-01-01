// node design/keelboat-2027-01/build.mjs  -> index.html, one file that opens without internet
import { rolldown } from 'rolldown';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const b = await rolldown({ input: at('src/solo.js'), plugins: [{ name: 'three', resolveId: (id) => id === 'three' ? at('../simulator-2026-12/vendor/three.module.min.js') : id === './three.core.js' ? at('../simulator-2026-12/vendor/three.core.min.js') : null }] });
const { output } = await b.generate({ format: 'iife', minify: true });
const js = output[0].code.replace(/<\/script/gi, '<\\/script');
const licence = '/* Includes three.js 0.188.0, MIT licence, (c) 2010-2026 three.js authors. See design/simulator-2026-12/vendor/LICENSE. */\n';
const html = readFileSync(at('src/page.html'), 'utf8').replace('/*APP*/', () => licence + js);
writeFileSync(at('index.html'), html);
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB, gzip ${(gzipSync(html).length / 1024).toFixed(0)} KB`);
