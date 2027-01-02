// node design/wind-island-2027-01/build.mjs  -> index.html, one file that opens without internet.
// It uses the real style, content and game logic of the app, so nothing here is a copy that can go stale.
import { rolldown } from 'rolldown';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const b = await rolldown({ input: at('src/main.js') });
const { output } = await b.generate({ format: 'iife', minify: true });
const html = readFileSync(at('src/page.html'), 'utf8')
  .replace('/*APPCSS*/', () => readFileSync(at('../../src/ui/style.css'), 'utf8'))
  .replace('/*APP*/', () => output[0].code.replace(/<\/script/gi, '<\\/script'));
writeFileSync(at('index.html'), html);
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB, gzip ${(gzipSync(html).length / 1024).toFixed(0)} KB`);
