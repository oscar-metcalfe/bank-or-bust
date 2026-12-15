// Renders the SVG app icon to PNG with the local Chromium. Run: node scripts/make-icons.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { appIcon } from '../app/src/art.js';
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['maskable-512', 512]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<body style="margin:0">${appIcon(size)}</body>`);
  fs.writeFileSync(`app/icons/${name}.png`, await p.screenshot());
}
fs.writeFileSync('app/icons/icon.svg', appIcon(512));
await b.close();
