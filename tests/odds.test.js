// G2 (exact bust chance) and G3 (expected value against a simulation), plus the wording of the working.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mk } from './helpers.js';
import { sampleStates } from './sampler.js';
import { cloneState, hit, chooseTarget, activePlayers, projectedScore, DEFAULT_DECK } from '../app/src/rules.js';
import { bustChance, hitEV, setChance, explain } from '../app/src/odds.js';

// Brute force: put each card of the real deck on top, let the engine take it, count busts.
function bruteBust(s) {
  const me = s.current; let bad = 0;
  for (let i = 0; i < s.deck.length; i++) {
    const card = s.deck[i];
    if (card.kind === 'act') continue;           // actions cannot bust you on this card
    const t = cloneState(s);
    t.deck[i] = t.deck[t.deck.length - 1]; t.deck[t.deck.length - 1] = card;
    hit(t);
    if (t.players[me].status === 'busted') bad++;
  }
  return { bad, total: s.deck.length };
}

test('G2 bust chance is exact in 500 random table states', () => {
  const states = sampleStates(500, { seed: 11 });
  assert.equal(states.length, 500);
  let withBust = 0;
  for (const s of states) {
    const b = bruteBust(s), o = bustChance(s, s.current);
    assert.equal(o.total, b.total, 'cards left');
    assert.equal(o.bad, b.bad, 'busting cards');
    assert.equal(o.p, b.total ? b.bad / b.total : 0);
    if (b.bad) withBust++;
  }
  assert.ok(withBust > 100, 'sample includes real risk');
});

test('G2 the working reads like a careful player would say it', () => {
  const s = mk({ players: [{ n: [9, 10] }, { n: [1] }], deck: ['n1'] });
  assert.equal(explain(s, 0).bust, '17 of the 65 cards left match a number you have = 26%');
});

test('G2 a Shield makes the next card safe, and the working says so', () => {
  const s = mk({ players: [{ n: [9, 10], shield: true }, { n: [1] }] });
  const o = bustChance(s, 0);
  assert.equal(o.p, 0);
  assert.match(explain(s, 0).bust, /Shield/);
});

test('G2 counts use only face-up cards and the discard pile', () => {
  const s = mk({ players: [{ n: [9] }, { n: [9] }], deck: ['n1'], discard: ['n9', 'n9'] });
  // 9 has 9 copies: 4 are face up or discarded, so 5 remain among 64 unseen cards
  const o = bustChance(s, 0);
  assert.equal(o.total, 64);
  assert.equal(o.bad, 5);
});

test('G2 after a reshuffle the discards are the new pool', () => {
  const s = mk({ players: [{ n: [9] }, { n: [2] }], deck: [], discard: ['n9', 'n4', 'n4'] });
  const o = bustChance(s, 0);
  assert.equal(o.total, 3); assert.equal(o.bad, 1);
});

test('G3 expected value for one more hit is within 0.2 of a 100,000-deal simulation in 200 states', () => {
  const states = sampleStates(200, { seed: 5, minActive: 2 })
    .filter(s => activePlayers(s).length >= 2);
  assert.equal(states.length, 200);
  let worst = 0;
  for (const s of states) {
    const me = s.current, n = s.deck.length;
    let sum = 0;
    for (let k = 0; k < 100000; k++) {
      const i = Math.floor(Math.random() * n);
      const t = cloneState(s);
      const card = t.deck[i]; t.deck[i] = t.deck[n - 1]; t.deck[n - 1] = card;
      hit(t);
      while (t.phase === 'target') {                 // play Lock and Triple on someone else
        const other = activePlayers(t).find(p => p.id !== me);
        chooseTarget(t, other.id);
      }
      sum += projectedScore(t, t.players[me]);
    }
    const sim = sum / 100000, ev = hitEV(s, me).ev;
    worst = Math.max(worst, Math.abs(sim - ev));
    assert.ok(Math.abs(sim - ev) < 0.5, `EV ${ev.toFixed(2)} vs sim ${sim.toFixed(2)}`);
  }
  console.log('G3 worst gap', worst.toFixed(3));
  assert.ok(worst < 0.2, 'Good level: within 0.2, got ' + worst);
});

test('G3 hit-or-bank comparison and the set chance', () => {
  const s = mk({ players: [{ n: [1, 2, 3, 4, 5] }, { n: [1] }], deck: ['n6'] });
  const e = hitEV(s, 0);
  assert.equal(e.bank, 15);
  const sc = setChance(s, 0);
  assert.equal(sc.need, 1);
  // any of 6..10 finishes the set (6+7+8+9+10 = 40 copies); repeats of 1..5 left: 0+1+2+3+4 = 10
  assert.ok(Math.abs(sc.p - 40 / 50) < 1e-9);
  assert.match(explain(s, 0).set, /1 more/);
});
