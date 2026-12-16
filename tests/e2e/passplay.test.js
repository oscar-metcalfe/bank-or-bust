// P2 turn banner and enabled buttons, P3 odds panel per player, P4 stats and call review per name.
import test from "node:test";
import assert from 'node:assert/strict';
import path from 'node:path';
import { serve, launch, phone, setup, begin, playToEnd } from './util.js';

const state = page => page.evaluate(() => {
  const b = document.querySelector('#turn-banner'), h = document.querySelector('[data-act="hit"]');
  return { screen: document.body.dataset.screen, turn: b?.dataset.turn || null, hitOn: !!h && !h.disabled, bankOn: !!document.querySelector('[data-act="bank"]:not([disabled])'), target: !!document.querySelector('[data-act="target"]') };
});

// Plays other humans at random until it is `name`'s turn with Hit enabled.
async function playUntilTurn(page, name, max = 4000) {
  const click = sel => page.click(sel, { timeout: 1500 }).catch(() => {});
  for (let i = 0; i < max; i++) {
    const st = await state(page);
    if (st.screen === 'order') await click('[data-act="deal"]');
    else if (st.screen === 'round') await click('[data-act="next-round"]');
    else if (st.screen === 'game-over') await click('[data-act="play-again"]');
    else if (st.target) await click('[data-act="target"]');
    else if (st.hitOn && st.turn === name) return;
    else if (st.hitOn) await click(st.bankOn && Math.random() < 0.5 ? '[data-act="bank"]' : '[data-act="hit"]');
    else await page.waitForTimeout(20);
  }
  throw new Error('never reached ' + name + "'s turn");
}

test('P2 banner names whose turn it is and only the current human can Hit or Bank', async () => {
  const web = await serve(path.resolve('app'));
  const browser = await launch();
  const page = await (await browser.newContext({ ...phone })).newPage();
  await page.goto(web.url + '?speed=fast');
  await setup(page, { humans: ['Oscar', 'Val'], n: 2, target: 40 });
  await page.click('[data-act="start"]');
  await page.waitForSelector('[data-screen="order"]');
  const order = await page.$$eval('#seat-order li', els => els.map(e => e.dataset.name));
  assert.equal(order.length, 4);
  await page.evaluate(() => {
    window.__snaps = [];
    const snap = () => {
      const b = document.querySelector('#turn-banner'); if (!b) return;
      const hit = document.querySelector('[data-act="hit"]'), bank = document.querySelector('[data-act="bank"]'), now = document.querySelector('[data-player].now');
      window.__snaps.push({ turn: b.dataset.turn || null, text: b.textContent.trim(), hitOn: !!hit && !hit.disabled, bankOn: !!bank && !bank.disabled, now: now?.dataset.name || null });
    };
    new MutationObserver(snap).observe(document.getElementById('app'), { childList: true, subtree: true, attributes: true });
  });
  // A short random game can end before both humans get a choice (locked, busted or out-scored first),
  // so play up to 3 games until each human has had Hit or Bank enabled at least once.
  for (let game = 0; game < 3; game++) {
    assert.equal(await playToEnd(page), true);
    const both = await page.evaluate(() => ['Oscar', 'Val'].every(n => window.__snaps.some(s => s.turn === n && (s.hitOn || s.bankOn))));
    if (both) break;
    await page.click('[data-act="play-again"]');
    await page.waitForSelector('[data-screen="order"]');
  }
  const snaps = await page.evaluate(() => window.__snaps);
  assert.ok(snaps.length > 20);
  const humans = ['Oscar', 'Val'], seen = {};
  for (const s of snaps) {
    if (!s.turn) continue;
    assert.ok(order.includes(s.turn), 'banner names a seated player: ' + s.turn);
    assert.equal(s.text, `${s.turn}'s turn`);
    assert.equal(s.now, s.turn, 'the marked seat is the banner player');
    if (s.hitOn || s.bankOn) { assert.ok(humans.includes(s.turn), 'buttons on during ' + s.turn); seen[s.turn] = 'on'; }
    if (!humans.includes(s.turn)) { assert.equal(s.hitOn, false); assert.equal(s.bankOn, false); seen[s.turn] = seen[s.turn] || 'computer'; }
  }
  assert.equal(seen.Oscar, 'on'); assert.equal(seen.Val, 'on');
  assert.ok(order.filter(n => !humans.includes(n)).some(n => seen[n] === 'computer'), 'a computer turn was seen with buttons off');
  await browser.close(); web.close();
});

test('P3 the odds panel can be turned off for Val, survives a reload, and Oscar keeps his', async () => {
  const web = await serve(path.resolve('app'));
  const browser = await launch();
  const page = await (await browser.newContext({ ...phone })).newPage();
  await page.goto(web.url + '?speed=fast');
  const cfg = { humans: ['Oscar', 'Val'], n: 1, target: 60 };
  await setup(page, cfg); await begin(page);
  await playUntilTurn(page, 'Val');
  assert.equal(await page.locator('#odds').count(), 1, 'odds on for Val by default');
  await page.click('[data-act="toggle-odds"]');
  assert.equal(await page.locator('#odds').count(), 0);
  assert.match(await page.textContent('[data-act="toggle-odds"]'), /^Show odds$/);
  await page.reload();
  await setup(page, cfg); await begin(page);
  await playUntilTurn(page, 'Val');
  assert.equal(await page.locator('#odds').count(), 0, 'Val: still off after reload');
  await playUntilTurn(page, 'Oscar');
  assert.equal(await page.locator('#odds').count(), 1, 'Oscar: still on');
  const saved = await page.evaluate(() => new Promise(res => { const r = indexedDB.open('bank-or-bust'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('settings'); q.onsuccess = () => res(q.result.oddsByName); }; }));
  assert.equal(saved.Val, false); assert.equal(saved.Oscar, true);
  await browser.close(); web.close();
});

const LINE = /^(Matched|Differed) (Oscar|Val) (hit|banked) at a \d+% bust chance; the odds (agreed|said (hit|bank))\.$/;

test('P4 call review and stats are kept per name across a reload', async () => {
  const web = await serve(path.resolve('app'));
  const browser = await launch();
  const page = await (await browser.newContext({ ...phone })).newPage();
  await page.goto(web.url + '?speed=fast');
  await setup(page, { humans: ['Oscar', 'Val'], n: 1, target: 25 }); await begin(page);
  assert.equal(await playToEnd(page), true);
  const winner = (await page.textContent('h1')).replace(/ wins$/, '');
  const lines = await page.$$eval('details .calls li', els => els.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
  for (const l of lines) assert.match(l, LINE);
  const count = n => lines.filter(l => l.split(' ')[1] === n).length;
  assert.ok(lines.length >= 2);
  const reviewHeads = await page.$$eval('[data-calls-name]', els => els.map(e => e.dataset.callsName));
  assert.deepEqual(reviewHeads.sort(), ['Oscar', 'Val']);
  await page.reload();
  await page.click('[data-act="stats"]');
  for (const n of ['Oscar', 'Val']) {
    const g = k => page.textContent(`[data-stats-name="${n}"] [data-stat="${k}"]`).then(t => t.trim());
    assert.equal(await g('games'), '1', n + ' games');
    assert.equal(await g('calls'), String(count(n)), n + ' calls');
    assert.equal(await g('wins'), n === winner ? '1' : '0', n + ' wins');
    assert.notEqual(await g('rounds'), '0');
  }
  await browser.close(); web.close();
});

test('P4 stats saved before this update (version 1, flat) show up under Oscar', async () => {
  const web = await serve(path.resolve('app'));
  const browser = await launch();
  const page = await (await browser.newContext({ ...phone })).newPage();
  await page.goto(web.url + 'manifest.webmanifest');
  await page.evaluate(() => new Promise((res, rej) => {
    const r = indexedDB.open('bank-or-bust', 1);
    r.onupgradeneeded = () => { const db = r.result; db.createObjectStore('kv'); db.createObjectStore('decks', { keyPath: 'id' }); db.createObjectStore('setups', { keyPath: 'name' }); };
    r.onsuccess = () => {
      const db = r.result, t = db.transaction(['kv', 'setups'], 'readwrite');
      t.objectStore('kv').put({ games: 7, wins: 3, rounds: 40, points: 400, calls: 50, matched: 30, last: 1700000000000 }, 'stats');
      t.objectStore('kv').put({ theme: 'system', speed: 'fast', odds: false, draft: { n: 2, styles: ['odds', 'gambler', 'cautious', 'odds', 'odds'], target: 40, deckId: 'default' } }, 'settings');
      t.objectStore('setups').put({ name: 'Quick', n: 2, styles: ['odds', 'cautious'], target: 25, deckId: 'default' });
      t.oncomplete = () => { db.close(); res(); }; t.onerror = () => rej(t.error);
    };
    r.onerror = () => rej(r.error);
  }));
  await page.goto(web.url + '?speed=fast');
  await page.waitForSelector('[data-screen="setup"]');
  assert.equal(await page.inputValue('#n-humans'), '1');
  assert.equal(await page.inputValue('#human-0'), 'Oscar');
  assert.equal(await page.inputValue('#n-players'), '2');
  assert.equal(await page.inputValue('#target'), '40');
  assert.ok(await page.locator('[data-setup-name="Quick"]').count(), 'old saved setup kept');
  await page.click('[data-act="stats"]');
  const g = k => page.textContent(`[data-stats-name="Oscar"] [data-stat="${k}"]`).then(t => t.trim());
  assert.equal(await g('games'), '7'); assert.equal(await g('wins'), '3'); assert.equal(await g('rounds'), '40');
  assert.equal(await g('avg'), '10.0'); assert.equal(await g('calls'), '50'); assert.equal(await g('match'), '60%');
  assert.equal(await page.textContent('[data-stats-name="Val"] [data-stat="games"]').then(t => t.trim()), '0');
  await page.click('[data-act="back"]');
  await page.click('[data-act="load-setup"][data-name="Quick"]');
  assert.equal(await page.inputValue('#human-0'), 'Oscar');
  assert.equal(await page.inputValue('#n-players'), '2');
  await begin(page);
  await playUntilTurn(page, 'Oscar');
  assert.equal(await page.locator('#odds').count(), 0, 'the old odds setting (off) carried over to Oscar');
  await browser.close(); web.close();
});
