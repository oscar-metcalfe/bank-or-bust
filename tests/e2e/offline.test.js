// G5 works offline after install; B7 sends nothing out.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { serve, launch, phone, setup, begin, playToEnd } from './util.js';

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
  await begin(page);
  assert.equal(await playToEnd(page), true, 'game reached the end offline');
  assert.deepEqual(outside, [], 'no request left the app');
  const manifest = await page.evaluate(() => fetch('manifest.webmanifest').then(r => r.ok));
  assert.equal(manifest, true);
  await browser.close(); web.close();
});

test('P7 a whole pass-and-play game (2 humans, 1 computer) plays to the end offline', async () => {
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
  await setup(page, { humans: ['Oscar', 'Val'], n: 1, target: 30 });
  await page.click('[data-act="start"]');
  await page.waitForSelector('[data-screen="order"]');
  const order = await page.$$eval('#seat-order li', els => els.map(e => e.dataset.name));
  assert.equal(order.length, 3);
  assert.ok(order.includes('Oscar') && order.includes('Val'));
  assert.equal(await playToEnd(page), true, 'pass-and-play game reached the end offline');
  assert.match(await page.textContent('h1'), /^(Oscar|Val|\w+) wins$/);
  assert.deepEqual(outside, [], 'no request left the app');
  await browser.close(); web.close();
});
