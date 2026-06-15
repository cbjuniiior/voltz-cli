/**
 * Builds Electron app icons matching the in-app LogoMark.
 * Produces:
 *   build/icon.png  — 512×512, white logo on terracota gradient rounded square
 *   build/icon.ico  — multi-resolution (256/128/64/48/32/16) for Windows .exe
 *
 * Run: node scripts/build-icons.mjs   (or npm run build:icons)
 *
 * NOTE: After updating this script, re-run `npm run dist` to embed the new
 * icon into the NSIS installer and the .exe resource. Windows aggressively
 * caches shortcut icons — if the desktop / start-menu icon still shows the
 * old one after reinstall, refresh the icon cache (Win+R → "ie4uinit -show").
 */

import { Resvg } from '@resvg/resvg-js';
import pngToIco from 'png-to-ico';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const buildDir = path.join(root, 'build');
fs.mkdirSync(buildDir, { recursive: true });

// ---- Composed SVG: rounded terracota-gradient square + brand mark in white ----
// Colours match the app's --accent / --accent-hover tokens (see src/index.css).
function composedIconSvg(size) {
  const radius = Math.round(size * 0.22);     // app-icon style rounding
  const inset = Math.round(size * 0.18);      // mark inset
  const markSize = size - inset * 2;
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#d97757"/>
      <stop offset="100%" stop-color="#e08868"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="url(#bg)"/>
  <g transform="translate(${inset} ${inset}) scale(${markSize / 216})">
    <rect x="32.1112" y="151.422" width="58.2224" height="58.2224" transform="rotate(-30 32.1112 151.422)" fill="#FFFFFF"/>
    <rect x="82.5334" y="122.311" width="58.2224" height="58.2224" transform="rotate(-30 82.5334 122.311)" fill="#FFFFFF"/>
    <rect x="53.4222" y="71.8888"  width="58.2224" height="58.2224" transform="rotate(-30 53.4222 71.8888)"  fill="#FFFFFF"/>
    <rect x="103.844" y="42.7776"  width="58.2224" height="58.2224" transform="rotate(-30 103.844 42.7776)"  fill="#FFFFFF"/>
  </g>
</svg>`;
}

function renderPng(svg, width) {
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: width } });
  return r.render().asPng();
}

// 1) Master 512×512 PNG (BrowserWindow icon)
const masterSvg = composedIconSvg(512);
const masterPng = renderPng(masterSvg, 512);
fs.writeFileSync(path.join(buildDir, 'icon.png'), masterPng);
console.log('✓ build/icon.png  (512×512)');

// Save the composed SVG too for reference / future tweaks.
fs.writeFileSync(path.join(buildDir, 'icon.svg'), masterSvg.trim());

// 2) Multi-resolution ICO for Windows .exe
const sizes = [256, 128, 64, 48, 32, 16];
const pngBuffers = sizes.map((s) => renderPng(composedIconSvg(s), s));
const ico = await pngToIco(pngBuffers);
fs.writeFileSync(path.join(buildDir, 'icon.ico'), ico);
console.log(`✓ build/icon.ico  (${sizes.join(', ')})`);

console.log('\nIcons ready in build/.');
