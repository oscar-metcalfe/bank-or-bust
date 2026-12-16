// P6 the root copy and the /dev/ copy keep separate offline caches.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve, launch, phone } from './util.js';

test('P6 updating the /dev/ copy leaves the root cache (and the old shared cache) alone, and the root still loads offline', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-two-'));
  fs.cpSync(path.resolve('app'), dir, { recursive: true });
  fs.cpSync(path.resolve('app'), path.join(dir, 'dev'), { recursive: true });
  const web = await serve(dir);
  const browser = await launch();
  const ctx = await browser.newContext({ ...phone });
  const page = await ctx.newPage();
  const keys = () => page.evaluate(() => caches.keys());

  await page.goto(web.url + '?speed=fast');
  await page.waitForFunction(async () => (await caches.keys()).includes('bob-root-v2'));
  await page.evaluate(() => caches.open('bob-v1'));              // the old shared cache another copy may still use

  await page.goto(web.url + 'dev/?speed=fast');
  await page.waitForFunction(async () => (await caches.keys()).includes('bob-dev-v2'));
  let k = await keys();
  assert.ok(k.includes('bob-root-v2') && k.includes('bob-dev-v2') && k.includes('bob-v1'), JSON.stringify(k));

  const swPath = path.join(dir, 'dev', 'sw.js');
  assert.match(fs.readFileSync(swPath, 'utf8'), /const VERSION = 'v2'/);
  fs.writeFileSync(swPath, fs.readFileSync(swPath, 'utf8').replace(/const VERSION = '[^']*'/, "const VERSION = 'v3'"));
  await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(location.href); await r.update(); });
  await page.waitForFunction(async () => { const k = await caches.keys(); return k.includes('bob-dev-v3') && !k.includes('bob-dev-v2'); }, null, { timeout: 15000 });
  k = await keys();
  assert.ok(k.includes('bob-root-v2'), 'the root cache survived the dev update: ' + JSON.stringify(k));
  assert.ok(k.includes('bob-v1'), 'the legacy shared cache was not deleted: ' + JSON.stringify(k));

  await ctx.setOffline(true);
  await page.goto(web.url + '?speed=fast');
  await page.waitForSelector('[data-screen="setup"]');
  assert.match(await page.textContent('h1'), /Bank or Bust/);
  await browser.close(); web.close();
});
