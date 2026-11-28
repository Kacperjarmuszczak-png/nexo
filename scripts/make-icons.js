// Generuje ikony PWA (ekran początkowy) z monogramu Nexo: node scripts/make-icons.js
// Wymaga Playwrighta (Chromium) – rysuje SVG i zapisuje PNG do assets/web/.
const { chromium } = require('playwright');
const path = require('path');

const svg = (padding) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="100%" height="100%">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF7DB0"/><stop offset="1" stop-color="#FFB38A"/></linearGradient>
    <radialGradient id="glow" cx="15%" cy="10%" r="90%"><stop offset="0" stop-color="#B0306A" stop-opacity="0.55"/><stop offset="1" stop-color="#B0306A" stop-opacity="0"/></radialGradient>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d0810"/><stop offset="1" stop-color="#120408"/></linearGradient>
  </defs>
  <rect width="120" height="120" fill="url(#bg)"/>
  <rect width="120" height="120" fill="url(#glow)"/>
  <g transform="translate(${padding} ${padding}) scale(${(120 - 2 * padding) / 84})" fill="none" stroke="url(#g)" stroke-width="2.4" stroke-linecap="round">
    <rect x="2" y="2" width="36" height="36" rx="10"/><rect x="46" y="2" width="36" height="36" rx="10"/>
    <rect x="2" y="46" width="36" height="36" rx="10"/><rect x="46" y="46" width="36" height="36" rx="10"/>
    <g transform="translate(0.25 -2.5)"><path d="M14 29 V17 M14 21 C14 18 16.5 16 19.5 16 C22.8 16 25.5 18 25.5 21.5 V29"/></g>
    <g transform="translate(0.75 -2.8)"><path d="M57 23 H69.5 C69.5 19 66.8 16 63.2 16 C59.5 16 57 19 57 23 C57 26.8 59.6 29.6 63.4 29.6 C65.9 29.6 67.9 28.6 69 26.8"/></g>
    <g transform="translate(0 -3)"><path d="M14.5 60 L25.5 74 M25.5 60 L14.5 74"/></g>
    <circle cx="64" cy="64" r="7"/>
  </g>
</svg>`;

const out = path.join(__dirname, '..', 'assets', 'web');
const icons = [
  ['apple-touch-icon.png', 180, 20],
  ['icon-192.png', 192, 20],
  ['icon-512.png', 512, 20],
  ['icon-maskable-512.png', 512, 30], // większy margines: Android przycina ikony do koła
];

(async () => {
  const browser = await chromium.launch();
  for (const [name, size, padding] of icons) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<html><body style="margin:0">${svg(padding)}</body></html>`);
    await page.screenshot({ path: path.join(out, name) });
    await page.close();
  }
  await browser.close();
  console.log('ikony zapisane w', out);
})();
