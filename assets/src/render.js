// Rebuild the social card and icon PNGs from their sources:
//   node assets/src/render.js
// Needs Playwright with Chromium installed.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const dir = path.resolve(__dirname, '..');
const svg = fs.readFileSync(path.join(dir, 'favicon.svg'), 'utf8');
// Full-bleed square for phones, which round the corners themselves.
const square = svg.replace(/rx="7"/, 'rx="0"');

(async () => {
  const b = await chromium.launch();
  const card = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await card.goto('file://' + path.join(__dirname, 'social-card.html'));
  await card.screenshot({ path: path.join(dir, 'social-card.png') });
  for (const [name, size, src] of [['favicon-32.png', 32, svg], ['apple-touch-icon.png', 180, square], ['icon-192.png', 192, square], ['icon-512.png', 512, square]]) {
    const p = await b.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await p.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${src}`);
    await p.screenshot({ path: path.join(dir, name), omitBackground: true });
  }
  await b.close();
})();
