// P1 pass-and-play games, P5 Lock rule, seat order, per-name storage helpers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mk } from './helpers.js';
import { rngFrom } from './sampler.js';
import { newGame, hit, bank, chooseTarget, nextRound, canBank, scoreLine, deckSize, DEFAULT_DECK, activePlayers, startRound } from '../app/src/rules.js';
import { decide, chooseTarget as aiTarget } from '../app/src/ai.js';
import { parseCard } from '../app/src/rules.js';
import * as store from '../app/src/store.js';
import { describe } from '../app/src/ui.js';

const STYLES = ['cautious', 'gambler', 'odds'];
const NAMES = ['Oscar', 'Val', 'Sam', 'Kim'];

function seats(h, c) {
  const p = [];
  for (let i = 0; i < h; i++) p.push({ name: NAMES[i], style: 'human', human: true });
  for (let i = 0; i < c; i++) p.push({ name: ['Ada', 'Dex', 'Mabel', 'Otis', 'Wren'][i], style: STYLES[i % 3], human: false });
  return p;
}
// A simple human: bank at 12 points or more, otherwise hit; Locks and Triples go to the biggest other line.
const humanPolicy = (s, p) => (canBank(s) && scoreLine(p) >= 12 ? 'bank' : 'hit');
const humanTarget = (s, by) => { const o = activePlayers(s).filter(p => p.id !== by); return (o.length ? o : activePlayers(s)).reduce((a, b) => (scoreLine(b) > scoreLine(a) ? b : a)).id; };

function held(s) { let n = 0; for (const p of s.players) n += p.numbers.length + p.mods.length + (p.shield ? 1 : 0); return n; }

function playGame(s, onTurn) {
  let guard = 0;
  while (s.phase !== 'gameEnd' && guard++ < 6000) {
    if (s.phase === 'turn') {
      const p = s.players[s.current];
      onTurn?.(s, p);
      const a = p.human ? humanPolicy(s, p) : decide(s, p.id);
      if (a === 'bank' && canBank(s)) bank(s); else hit(s);
    } else if (s.phase === 'target') {
      const by = s.pending.by;
      chooseTarget(s, s.players[by].human ? humanTarget(s, by) : aiTarget(s, by, s.pending.card));
    } else if (s.phase === 'roundEnd') {
      assert.equal(s.deck.length + s.discard.length, deckSize(DEFAULT_DECK), 'cards conserved at round end');
      nextRound(s);
    } else throw new Error('stuck in ' + s.phase);
  }
  return guard;
}

test('P1 200 pass-and-play games with 2, 3 and 4 humans end correctly and turns follow seat order', () => {
  const r = rngFrom(99);
  let moved = 0;
  for (let g = 0; g < 200; g++) {
    const h = 2 + (g % 3), c = Math.floor(r() * (7 - h));          // 2 to 6 seats in all
    const s = newGame({ players: seats(h, c), target: 60, shuffleSeats: true }, 5000 + g);
    assert.equal(s.players.length, h + c);
    if (s.players[0].name !== 'Oscar') moved++;
    assert.deepEqual(s.players.map(p => p.id), s.players.map((_, i) => i), 'ids follow seat order');
    assert.equal(s.players.filter(p => p.human).length, h);
    let prev = null;
    playGame(s, (st, p) => {
      assert.equal(p.status, 'active', 'only an active player gets a turn');
      const n = st.players.length;
      if (prev !== null && prev.round === st.round) {
        let want = null;
        for (let i = 1; i <= n; i++) if (st.players[(prev.pid + i) % n].status === 'active') { want = (prev.pid + i) % n; break; }
        assert.equal(st.current, want, 'next turn is the next active seat');
      } else {
        let want = null;
        for (let i = 1; i <= n; i++) if (st.players[(st.dealer + i) % n].status === 'active') { want = (st.dealer + i) % n; break; }
        assert.equal(st.current, want, 'a round starts left of the dealer');
      }
      assert.equal(st.deck.length + st.discard.length + held(st), deckSize(DEFAULT_DECK), 'cards conserved on a turn');
      prev = { pid: st.current, round: st.round };
    });
    assert.equal(s.phase, 'gameEnd');
    assert.ok(s.winner !== null && s.players[s.winner]);
    const top = Math.max(...s.players.map(p => p.total));
    assert.equal(s.players[s.winner].total, top);
    assert.ok(top >= s.target);
    assert.equal(s.deck.length + s.discard.length, deckSize(DEFAULT_DECK), 'cards conserved at game end');
  }
  assert.ok(moved > 80, 'seats are shuffled: Oscar was not first in ' + moved + ' of 200 games');
});

test('seat order: over 1,000 new games with 4 seats each setup seat comes first 200 to 300 times', () => {
  const first = {};
  for (let i = 0; i < 1000; i++) {
    const s = newGame({ players: seats(2, 2), target: 100, shuffleSeats: true, play: false }, (Math.imul(i + 1, 2654435761) >>> 0));
    first[s.players[0].name] = (first[s.players[0].name] || 0) + 1;
    assert.deepEqual(s.players.map(p => p.name).sort(), ['Ada', 'Dex', 'Oscar', 'Val']);
  }
  console.log('seat-order first-seat counts', JSON.stringify(first));
  for (const n of ['Oscar', 'Val', 'Ada', 'Dex']) assert.ok(first[n] >= 200 && first[n] <= 300, `${n} came first ${first[n]} times`);
});

test('seat order: the same seed gives the same order, and no shuffle keeps the setup order', () => {
  const a = newGame({ players: seats(2, 3), shuffleSeats: true, play: false }, 4242);
  const b = newGame({ players: seats(2, 3), shuffleSeats: true, play: false }, 4242);
  assert.deepEqual(a.players.map(p => p.name), b.players.map(p => p.name));
  const c = newGame({ players: seats(2, 3), play: false }, 4242);
  assert.deepEqual(c.players.map(p => p.name), ['Oscar', 'Val', 'Ada', 'Dex', 'Mabel']);
});

test('Lock rule: hadChoice is set by Hit and Bank and reset each round', () => {
  const s = mk({ players: [{ n: [3] }, { n: [4] }, { n: [5] }], deck: ['n9', 'n8', 'n7'] });
  for (const p of s.players) assert.equal(!!p.hadChoice, false);
  hit(s);
  assert.equal(s.players[0].hadChoice, true);
  assert.equal(!!s.players[1].hadChoice, false);
  bank(s);
  assert.equal(s.players[1].hadChoice, true);
  startRound(s);
  for (const p of s.players) assert.equal(!!p.hadChoice, false);
});

// ---- the computer Lock rule
const lockTable = (players, seed = 11) => {
  const s = mk({ players, seed });
  players.forEach((p, i) => { s.players[i].human = !!p.human; s.players[i].hadChoice = !!p.had; });
  return s;
};
const lock = () => parseCard('lock');

test('Lock rule: a computer locks other computers before a human who has not had a first choice', () => {
  const s = lockTable([{ n: [1] }, { human: true, n: [10, 9, 8] }, { n: [2] }]);
  assert.equal(aiTarget(s, 0, lock()), 2);
});
test('Lock rule: a human who has had a first choice is a fair target', () => {
  const s = lockTable([{ n: [1] }, { human: true, had: true, n: [10, 9] }, { human: true, n: [8, 7, 6] }]);
  assert.equal(aiTarget(s, 0, lock()), 1);
});
test('Lock rule: when only humans without a choice are left it still picks one of them', () => {
  const s = lockTable([{ n: [1] }, { human: true, n: [4] }, { human: true, n: [9, 8], status: 'banked' }]);
  assert.equal(aiTarget(s, 0, lock()), 1);
});
test('Lock rule: an empty line is chosen only if nothing else is left', () => {
  const s = lockTable([{ n: [1] }, { n: [] }, { n: [2] }]);
  assert.equal(aiTarget(s, 0, lock()), 2);
  const t = lockTable([{ n: [1] }, { n: [] }, { n: [], m: [] }]);
  assert.ok([1, 2].includes(aiTarget(t, 0, lock())));
  const u = lockTable([{ n: [1] }, { n: [] }, { n: [], m: ['a2'] }]);
  assert.equal(aiTarget(u, 0, lock()), 2, 'a modifier makes the line non-empty');
});
test('Lock rule: the biggest line wins, then the highest game total', () => {
  const a = lockTable([{ n: [1] }, { n: [3, 4] }, { n: [10, 5] }, { n: [2, 2 + 1] }]);
  assert.equal(aiTarget(a, 0, lock()), 2);
  const b = lockTable([{ n: [1] }, { n: [5, 4], total: 30 }, { n: [9], total: 80 }, { n: [3], total: 99 }]);
  assert.equal(aiTarget(b, 0, lock()), 2, 'line 9 each for 1 and 2, higher total wins');
});
test('Lock rule: full ties are broken at random, not by the first seat', () => {
  const got = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const s = lockTable([{ n: [1] }, { n: [5], total: 10 }, { n: [5], total: 10 }, { n: [5], total: 10 }], seed);
    got.add(aiTarget(s, 0, lock()));
  }
  assert.ok(got.size >= 3);
  const s1 = lockTable([{ n: [1] }, { n: [5], total: 10 }, { n: [5], total: 10 }], 77), s2 = lockTable([{ n: [1] }, { n: [5], total: 10 }, { n: [5], total: 10 }], 77);
  assert.equal(aiTarget(s1, 0, lock()), aiTarget(s2, 0, lock()), 'same seed, same pick');
});
test('Lock rule: with no other active player the old fallback stays', () => {
  const s = lockTable([{ n: [1] }, { n: [5], status: 'banked' }]);
  assert.equal(aiTarget(s, 0, lock()), 0);
});

test('P5 2,000 four-player games (1 human, 3 computers): the human misses a first choice in at most 8% of first rounds', () => {
  let none = 0, total = 0;
  for (let g = 0; g < 2000; g++) {
    const s = newGame({ players: [{ name: 'Oscar', style: 'human', human: true }, ...[0, 1, 2].map(i => ({ name: 'C' + i, style: STYLES[(i + g) % 3], human: false }))], target: 100, shuffleSeats: true }, 9000 + g);
    const me = s.players.find(p => p.human);
    let guard = 0;
    while (s.phase !== 'roundEnd' && s.phase !== 'gameEnd' && guard++ < 500) {
      if (s.phase === 'turn') {
        const p = s.players[s.current];
        const a = p.human ? humanPolicy(s, p) : decide(s, p.id);
        if (a === 'bank' && canBank(s)) bank(s); else hit(s);
      } else if (s.phase === 'target') {
        const by = s.pending.by;
        chooseTarget(s, s.players[by].human ? humanTarget(s, by) : aiTarget(s, by, s.pending.card));
      }
    }
    total++; if (!me.hadChoice) none++;
  }
  const share = none / total;
  console.log(`P5 share of first rounds with no Hit/Bank choice for the human: ${(share * 100).toFixed(2)}% (${none} of ${total})`);
  assert.ok(share <= 0.08, 'share ' + share);
});

test('names replace You in the text (describe)', () => {
  const s = newGame({ players: seats(2, 1), play: false }, 3);
  const text = describe(s, [{ t: 'draw', pid: 0, card: parseCard('n4') }, { t: 'bank', pid: 1 }, { t: 'lock', pid: 1 }, { t: 'shield', pid: 0 }]);
  assert.ok(!/\bYou\b|\bYour\b/.test(text), text);
  assert.match(text, /Oscar drew 4\./); assert.match(text, /Val banked\./); assert.match(text, /Oscar now holds a Shield\./);
});

test('per-name storage: old flat stats become Oscar, old odds seeds Oscar and Val, old setups get Oscar', () => {
  const flat = { games: 7, wins: 3, rounds: 40, points: 400, calls: 50, matched: 30, last: 1700000000000 };
  const st = store.upgradeStats(flat);
  assert.deepEqual(st.byName.Oscar, flat);
  assert.deepEqual(Object.keys(st.byName), ['Oscar']);
  assert.deepEqual(store.upgradeStats(st), st, 'already new: unchanged');
  assert.deepEqual(store.upgradeStats(undefined).byName, {});
  const se = store.upgradeSettings({ theme: 'dark', speed: 'fast', odds: false, draft: { n: 2, styles: ['odds', 'gambler', 'cautious', 'odds', 'odds'], target: 40, deckId: 'default' } });
  assert.deepEqual(se.oddsByName, { Oscar: false, Val: false });
  assert.deepEqual(se.humans, ['Oscar', 'Val']);
  assert.deepEqual(se.draft.humans, ['Oscar']);
  assert.equal(se.draft.n, 2); assert.equal(se.theme, 'dark');
  assert.deepEqual(store.upgradeSetup({ name: 'Q', n: 2, styles: ['odds', 'odds'], target: 25, deckId: 'default' }).humans, ['Oscar']);
});
