// G6 and B6: setups, decks and stats survive a reload and an app update.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve, launch, phone, setup, begin, playToEnd } from './util.js';

test('B6/G6 setups, a custom deck and stats survive a reload and a service worker update', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-'));
  fs.cpSync(path.resolve('app'), dir, { recursive: true });
  const web = await serve(dir);
  const browser = await launch();
  const ctx = await browser.newContext({ ...phone });
  const page = await ctx.newPage();
  await page.goto(web.url + '?speed=fast');
  await page.evaluate(() => navigator.serviceWorker.ready);

  // my own deck
  await page.click('[data-act="edit-decks"]');
  await page.fill('#d-name', 'Short deck');
  await page.fill('#d-min', '1'); await page.fill('#d-max', '6');
  await page.selectOption('#d-copies', '3');
  await page.fill('#d-setsize', '4');
  await page.fill('#d-lock', '1'); await page.fill('#d-triple', '0'); await page.fill('#d-shield', '2');
  await page.click('[data-act="save-deck"]');
  await page.click('[data-act="back"]');

  // a saved setup using it
  await setup(page, { humans: ['Oscar', 'Val'], n: 1, target: 25 });
  await page.selectOption('#deck', { label: 'Short deck' });
  await page.fill('#setup-name', 'Quick two');
  await page.click('[data-act="save-setup"]');

  // play a game so there are stats
  await begin(page);
  assert.equal(await playToEnd(page), true);
  await page.click('[data-act="home"]');

  const check = async p => {
    await p.waitForSelector('[data-screen="setup"]');
    assert.ok(await p.locator('#deck option', { hasText: 'Short deck' }).count(), 'custom deck kept');
    assert.ok(await p.locator('[data-setup-name="Quick two"]').count(), 'saved setup kept');
    assert.equal(await p.inputValue('#human-1'), 'Val', 'saved player names kept');
    await p.click('[data-act="stats"]');
    assert.equal((await p.textContent('[data-stats-name="Oscar"] [data-stat="games"]')).trim(), '1', 'stats kept under the name');
    await p.click('[data-act="back"]');
  };
  await page.reload(); await check(page);

  // ship a new version of the app: change the service worker and let it take over
  const swPath = path.join(dir, 'sw.js');
  fs.writeFileSync(swPath, fs.readFileSync(swPath, 'utf8').replace(/const VERSION = '[^']*'/, "const VERSION = 'update-test-" + Date.now() + "'"));
  const cachesBefore = await page.evaluate(() => caches.keys());
  await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
  await page.waitForFunction(async (before) => (await caches.keys()).some(k => !before.includes(k)), cachesBefore, { timeout: 15000 });
  await page.reload(); await check(page);
  await browser.close(); web.close();
});
