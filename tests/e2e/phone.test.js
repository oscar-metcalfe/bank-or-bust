// B1 (every state has a label), B4 (fits a phone), wake lock, B5 on screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { serve, launch, phone, setup, begin } from './util.js';

async function audit(page, name) {
  const r = await page.evaluate(() => {
    const small = [...document.querySelectorAll('button, select, input:not([type=hidden]), [data-tap]')].filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').map(e => ({ t: (e.textContent || e.id || e.name).trim().slice(0, 20), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width })).filter(e => e.h < 43.5 || e.w < 43.5);
    const buttons = [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(t => /[^A-Za-z0-9 ,.'+-]/.test(t));
    return { sw: document.documentElement.scrollWidth, small, buttons };
  });
  assert.ok(r.sw <= 390, `${name}: scrollWidth ${r.sw}`);
  assert.deepEqual(r.small, [], `${name}: small tap targets`);
  assert.deepEqual(r.buttons, [], `${name}: button text has symbols`);
}

test('B4 fits 390 px on every screen, bar fixed to the bottom, B1 every state labelled', async () => {
  const web = await serve(path.resolve('app'));
  const browser = await launch();
  const ctx = await browser.newContext({ ...phone });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.__wake = 0; Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.__wake++; return { release: async () => {}, addEventListener() {} }; } }, configurable: true }); });
  await page.goto(web.url + '?speed=fast');
  await audit(page, 'setup');
  await page.click('[data-act="edit-decks"]'); await audit(page, 'decks'); await page.click('[data-act="back"]');
  await page.click('[data-act="stats"]'); await audit(page, 'stats'); await page.click('[data-act="back"]');
  await setup(page, { humans: ['Oscar', 'Val'], n: 4, target: 40 });
  await audit(page, 'setup with two humans');
  assert.equal(await page.locator('[id^="human-"]').count(), 2, 'a name box for each human');
  await page.click('[data-act="start"]');
  await page.waitForSelector('[data-screen="order"]');
  await audit(page, 'seat order');
  const seatText = await page.textContent('#seat-order');
  assert.match(seatText, /1\s/); assert.match(seatText, /Oscar/); assert.match(seatText, /Val/);
  assert.match(await page.textContent('[data-act="deal"]'), /^Deal$/);
  await page.click('[data-act="deal"]');
  await page.waitForSelector('[data-screen="table"]');
  await audit(page, 'table');
  const banner = await page.evaluate(() => { const b = document.querySelector('#turn-banner'); return { text: b.textContent.trim(), size: parseFloat(getComputedStyle(b).fontSize) }; });
  assert.ok(banner.size >= 22, 'large banner ' + banner.size);
  assert.ok(banner.text.length > 3);
  assert.ok(await page.evaluate(() => window.__wake) >= 1, 'asked to keep the screen awake');
  const bar = await page.evaluate(() => { const b = document.querySelector('#action-bar'); const s = getComputedStyle(b); const r = b.getBoundingClientRect(); return { pos: s.position, bottom: Math.round(innerHeight - r.bottom), hit: !!b.querySelector('[data-act="hit"]'), bank: !!b.querySelector('[data-act="bank"]') }; });
  assert.deepEqual(bar, { pos: 'fixed', bottom: 0, hit: true, bank: true });
  // every player on the table shows a status word
  const badges = await page.$$eval('[data-player]', els => els.map(e => (e.querySelector('[data-status]')?.textContent || '').trim()));
  assert.equal(badges.length, 6, 'two humans and four computers, all on the table');
  assert.ok(badges.every(t => /^[A-Za-z ]+$/.test(t) && t.length > 2), JSON.stringify(badges));
  // play until the round summary
  for (let i = 0; i < 400 && (await page.getAttribute('body', 'data-screen')) === 'table'; i++) {
    const tgt = page.locator('[data-act="target"]').first();
    if (await tgt.count()) { await tgt.click(); continue; }
    const hb = page.locator('[data-act="hit"]');
    if (await hb.count() && await hb.isEnabled()) await ((await page.locator('[data-act="bank"]').isEnabled()) ? page.click('[data-act="bank"]') : hb.click()); else await page.waitForTimeout(40);
  }
  // With a target of 40 the first round can also end the game, so accept either summary screen.
  await page.waitForSelector('[data-screen="round"], [data-screen="game-over"]');
  await audit(page, await page.getAttribute('body', 'data-screen'));
  const dates = await page.evaluate(() => document.body.innerText.match(/\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g) || []);
  for (const d of dates) assert.ok(await page.evaluate(x => /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} /.test(document.body.innerText), d));
  await browser.close(); web.close();
});

test('B4 without Wake Lock the app says so and still plays', async () => {
  const web = await serve(path.resolve('app'));
  const browser = await launch();
  const ctx = await browser.newContext({ ...phone });
  const page = await ctx.newPage();
  await page.addInitScript(() => { Object.defineProperty(navigator, 'wakeLock', { value: undefined, configurable: true }); });
  await page.goto(web.url + '?speed=fast');
  await setup(page, { n: 1, target: 30 });
  await begin(page);
  assert.match(await page.textContent('#wake-note'), /screen/i);
  await browser.close(); web.close();
});
