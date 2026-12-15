// G5 works offline after install; B7 sends nothing out.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { serve, launch, phone, setup, playToEnd } from './util.js';

test('G5 plays a whole game offline after one load; B7 no request leaves the app', async () => {
  const web = await serve(path.resolve('app'));
  const browser = await launch();
  const ctx = await browser.newContext({ ...phone });
  const page = await ctx.newPage();
  const outside = [];
  page.on('request', r => { if (!r.url().startsWith(web.url) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()); });
  await page.goto(web.url + '?speed=fast');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await page.goto(web.url + '?speed=fast');
  await setup(page, { n: 3, target: 30 });
  await page.click('[data-act="start"]');
  assert.equal(await playToEnd(page), true, 'game reached the end offline');
  assert.deepEqual(outside, [], 'no request left the app');
  const manifest = await page.evaluate(() => fetch('manifest.webmanifest').then(r => r.ok));
  assert.equal(manifest, true);
  await browser.close(); web.close();
});
