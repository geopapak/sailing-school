// Draws the PNG icons from public/icon.svg. Run by hand when the drawing changes.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('public/icon.svg', 'utf8');
const BLUE = '#0e5a6b';
// Phones cut their own shape: full colour to the edge, and the drawing inside the safe circle.
const full = (scale) =>
  svg
    .replace(/<rect[^>]*>/, `<rect width="64" height="64" fill="${BLUE}"/><g transform="translate(32 32) scale(${scale}) translate(-32 -32)">`)
    .replace('</svg>', '</g></svg>');
const icons = { 'icon-192': [192, svg], 'icon-512': [512, svg], 'icon-maskable': [512, full(0.72)], 'icon-180': [180, full(0.85)] };

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, [size, source]] of Object.entries(icons)) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${source}`);
  writeFileSync(`public/${name}.png`, await page.screenshot({ omitBackground: true }));
}
await browser.close();
