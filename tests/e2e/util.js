import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };

export function serve(dir) {
  const hits = [];
  const srv = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x'); hits.push(url.pathname);
    let f = path.join(dir, decodeURIComponent(url.pathname)); if (f.endsWith('/')) f += 'index.html';
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end('no'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, hits, url: 'http://127.0.0.1:' + srv.address().port + '/', close: () => srv.close() })));
}

export const launch = () => chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
export const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

// humans: names of the human players (1 to 4); n: how many computers.
export async function setup(page, { n = 3, target = 30, humans } = {}) {
  await page.waitForSelector('[data-screen="setup"]');
  if (humans) {
    await page.selectOption('#n-humans', String(humans.length));
    for (let i = 0; i < humans.length; i++) await page.fill('#human-' + i, humans[i]);
  }
  await page.selectOption('#n-players', String(n));
  await page.fill('#target', String(target));
}
// Start the game, look at the seat order, press Deal.
export async function begin(page) {
  await page.click('[data-act="start"]');
  await page.waitForSelector('[data-screen="order"]');
  await page.click('[data-act="deal"]');
  await page.waitForSelector('[data-screen="table"]');
}

// Plays every human seat to the end of the game with a simple random rule.
export async function playToEnd(page, { maxSteps = 6000 } = {}) {
  for (let i = 0; i < maxSteps; i++) {
    const screen = await page.getAttribute('body', 'data-screen');
    if (screen === 'game-over') return true;
    if (screen === 'order') { await page.click('[data-act="deal"]'); continue; }
    if (screen === 'round') { await page.click('[data-act="next-round"]'); continue; }
    const tgt = page.locator('[data-act="target"]').first();
    if (await tgt.count()) { await tgt.click(); continue; }
    const hitBtn = page.locator('[data-act="hit"]');
    if (screen === 'table' && await hitBtn.count() && await hitBtn.isEnabled()) {
      const bank = page.locator('[data-act="bank"]');
      if (await bank.isEnabled() && Math.random() < 0.45) await bank.click(); else await hitBtn.click();
    } else await page.waitForTimeout(30);
  }
  return false;
}
