// G1: one test per rule, written before the build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mk, nums } from './helpers.js';
import { DEFAULT_DECK, makeDeckCards, scoreLine, hit, bank, chooseTarget, canBank, nextRound, parseCard, newGame } from '../app/src/rules.js';

const two = (a, b, extra = {}) => mk({ players: [a, b], ...extra });

test('default deck has 68 cards: 55 numbers, 4 modifiers, 9 actions', () => {
  const d = makeDeckCards(DEFAULT_DECK);
  assert.equal(d.length, 68);
  assert.equal(d.filter(c => c.kind === 'num').length, 55);
  assert.equal(d.filter(c => c.kind === 'num' && c.n === 7).length, 7);
  assert.equal(d.filter(c => c.kind === 'mod').length, 4);
  for (const a of ['lock', 'triple', 'shield']) assert.equal(d.filter(c => c.act === a).length, 3);
});

test('G1 bust: a second card with a number already in your line busts you for 0', () => {
  const s = two({ n: [3, 5] }, { n: [4] }, { deck: ['n5'] });
  hit(s);
  assert.equal(s.players[0].status, 'busted');
  bank(s);                       // other player banks, round ends
  assert.equal(s.players[0].roundScore, 0);
  assert.equal(s.players[0].total, 0);
  assert.equal(s.players[1].total, 4);
});

test('G1 a new number joins your line and the turn passes', () => {
  const s = two({ n: [3] }, { n: [4] }, { deck: ['n5'] });
  hit(s);
  assert.deepEqual(nums(s.players[0]), [3, 5]);
  assert.equal(s.players[0].status, 'active');
  assert.equal(s.current, 1);
});

test('G1 set bonus: a full set ends the round at once and scores +15', () => {
  const s = two({ n: [1, 2, 3, 4, 5] }, { n: [7, 8] }, { deck: ['n6', 'n9'] });
  hit(s);
  assert.equal(s.phase, 'roundEnd');
  assert.equal(s.players[0].roundScore, 21 + 15);
  assert.equal(s.players[1].roundScore, 15);     // others keep what they hold
  assert.equal(s.deck.length, 1);                // nothing else was drawn
});

test('G1 set size comes from the deck setup', () => {
  const cfg = { ...DEFAULT_DECK, setSize: 3 };
  const s = two({ n: [1, 2] }, { n: [7] }, { cfg, deck: ['n3'] });
  hit(s);
  assert.equal(s.phase, 'roundEnd');
  assert.equal(s.players[0].roundScore, 6 + 15);
});

test('G1 x2 doubles the number sum before the adds', () => {
  const s = two({ n: [3, 4], m: ['x2', 'a4'] }, { n: [1] });
  assert.equal(scoreLine(s.players[0]), (3 + 4) * 2 + 4);
  const t = two({ n: [3, 4], m: ['a6', 'a2'] }, { n: [1] });
  assert.equal(scoreLine(t.players[0]), 7 + 8);
  bank(s);
  assert.equal(s.players[0].status, 'banked');
});

test('G1 modifiers cannot bust you and do not count toward the set', () => {
  const s = two({ n: [1, 2, 3, 4, 5], m: ['a2'] }, { n: [9] }, { deck: ['a2'] });
  hit(s);
  assert.equal(s.players[0].status, 'active');
  assert.equal(s.players[0].mods.length, 2);
  assert.equal(s.phase, 'turn');
});

test('G1 Lock: the target banks now and is out of the round', () => {
  const s = mk({ players: [{ n: [1] }, { n: [6, 2] }, { n: [3] }], deck: ['lock'] });
  hit(s);
  assert.equal(s.phase, 'target');
  assert.equal(s.pending.by, 0);
  chooseTarget(s, 1);
  assert.equal(s.players[1].status, 'locked');
  assert.equal(s.discard.some(c => c.act === 'lock'), true);
  assert.equal(s.current, 2);                    // locked player is skipped
});

test('G1 Lock on yourself when you are the only active player', () => {
  const s = mk({ players: [{ n: [4] }, { n: [2], status: 'banked' }, { n: [5], status: 'busted' }], deck: ['lock'] });
  hit(s);
  assert.notEqual(s.phase, 'target');
  assert.equal(s.players[0].status, 'locked');
  assert.equal(s.phase, 'roundEnd');
});

test('G1 Triple: the target takes the next 3 cards', () => {
  const s = mk({ players: [{ n: [9] }, { n: [] }, { n: [8] }], deck: ['triple', 'n1', 'n2', 'n3', 'n4'] });
  hit(s);
  chooseTarget(s, 1);
  assert.deepEqual(nums(s.players[1]), [1, 2, 3]);
  assert.equal(s.deck.length, 1);
  assert.equal(s.current, 1);                    // play moves on from the player who drew it
});

test('G1 Triple stops early on a bust', () => {
  const s = mk({ players: [{ n: [9] }, { n: [1] }, { n: [8] }], deck: ['triple', 'n2', 'n1', 'n5', 'n6'] });
  hit(s);
  chooseTarget(s, 1);
  assert.equal(s.players[1].status, 'busted');
  assert.equal(s.deck.length, 2);
});

test('G1 Triple stops early on a full set', () => {
  const cfg = { ...DEFAULT_DECK, setSize: 3 };
  const s = mk({ cfg, players: [{ n: [9] }, { n: [1, 2] }, { n: [8] }], deck: ['triple', 'n3', 'n4', 'n5'] });
  hit(s);
  chooseTarget(s, 1);
  assert.equal(s.phase, 'roundEnd');
  assert.equal(s.deck.length, 2);
});

test('G1 Triple: Lock or Triple drawn during it waits until the 3 are done', () => {
  const s = mk({ players: [{ n: [9] }, { n: [] }, { n: [8] }], deck: ['triple', 'lock', 'n1', 'n2', 'n3'] });
  hit(s);
  chooseTarget(s, 1);
  assert.equal(s.players[1].numbers.length, 2);  // lock was one of the 3 cards
  assert.equal(s.phase, 'target');
  assert.equal(s.pending.card.act, 'lock');
  assert.equal(s.pending.by, 1);
  chooseTarget(s, 2);
  assert.equal(s.players[2].status, 'locked');
});

test('G1 Triple: a waiting action is dropped if the target busts', () => {
  const s = mk({ players: [{ n: [9] }, { n: [1] }, { n: [8] }], deck: ['triple', 'lock', 'n1', 'n7'] });
  hit(s);
  chooseTarget(s, 1);
  assert.equal(s.players[1].status, 'busted');
  assert.notEqual(s.phase, 'target');
  assert.equal(s.players[2].status, 'active');
  assert.equal(s.discard.some(c => c.act === 'lock'), true);
});

test('G1 Triple: a Shield drawn during it can be kept', () => {
  const s = mk({ players: [{ n: [9] }, { n: [] }, { n: [8] }], deck: ['triple', 'shield', 'n1', 'n2', 'n4'] });
  hit(s);
  chooseTarget(s, 1);
  assert.ok(s.players[1].shield);
  assert.deepEqual(nums(s.players[1]), [1, 2]);
});

test('G1 Shield cancels one bust, discarding itself and the duplicate', () => {
  const s = two({ n: [3], shield: true }, { n: [4] }, { deck: ['n3'] });
  hit(s);
  const p = s.players[0];
  assert.equal(p.status, 'active');
  assert.equal(p.shield, null);
  assert.deepEqual(nums(p), [3]);
  assert.equal(s.discard.length, 2);
});

test('G1 Shield: one per player, a second goes to the next active player without one', () => {
  const s = mk({ players: [{ n: [1], shield: true }, { n: [2], shield: true }, { n: [3] }], deck: ['shield'] });
  hit(s);
  assert.ok(s.players[2].shield);
  assert.equal(s.discard.length, 0);
});

test('G1 Shield: discarded if every active player already has one', () => {
  const s = two({ n: [1], shield: true }, { n: [2], shield: true }, { deck: ['shield'] });
  hit(s);
  assert.equal(s.discard.length, 1);
});

test('G1 all Shields are discarded at the end of the round', () => {
  const s = two({ n: [1, 2], shield: true }, { n: [2], shield: true });
  bank(s);
  bank(s);
  assert.equal(s.phase, 'roundEnd');
  assert.equal(s.players[0].shield, null);
  assert.equal(s.players[1].shield, null);
  assert.equal(s.discard.filter(c => c.act === 'shield').length, 2);
});

test('G1 reshuffle mid-round: discards form a new deck, lines stay put', () => {
  const s = two({ n: [3] }, { n: [4] }, { deck: ['n1'], discard: ['n5', 'n6', 'n7'] });
  hit(s);                                        // takes the last deck card
  assert.equal(s.deck.length, 0);
  hit(s);                                        // deck empty: reshuffle, then draw
  assert.equal(s.discard.length, 0);
  assert.equal(s.deck.length, 2);
  assert.deepEqual(nums(s.players[0]), [3, 1]);  // still in front of player 0
  assert.equal(s.players[1].numbers.length, 2);
  assert.ok(s.events.some(e => e.t === 'reshuffle') || s.log.some(e => e.t === 'reshuffle'));
});

test('G1 empty line: you must hit, you cannot bank', () => {
  const s = two({ n: [] }, { n: [1] });
  assert.equal(canBank(s), false);
  const t = two({ n: [2] }, { n: [1] });
  assert.equal(canBank(t), true);
});

test('G1 banked and busted players are skipped; round ends when nobody is active', () => {
  const s = mk({ players: [{ n: [2] }, { n: [3] }, { n: [4] }] });
  bank(s); assert.equal(s.current, 1);
  bank(s); assert.equal(s.current, 2);
  bank(s);
  assert.equal(s.phase, 'roundEnd');
  assert.deepEqual(s.players.map(p => p.total), [2, 3, 4]);
});

test('G1 game ends at the end of a round where someone reaches the target; highest wins', () => {
  const s = mk({ target: 20, players: [{ n: [9, 8, 7] , total: 10 }, { n: [10], total: 14 }] });
  bank(s); bank(s);
  assert.equal(s.phase, 'gameEnd');
  assert.equal(s.winner, 0);                      // 34 against 24
});

test('G1 the round finishes even if the target is passed mid-round: others still score', () => {
  const s = mk({ target: 20, players: [{ n: [10, 9, 8], total: 0 }, { n: [10], total: 15 }] });
  bank(s);
  assert.equal(s.phase, 'turn');                  // game does not stop mid-round
  bank(s);
  assert.equal(s.phase, 'gameEnd');
  assert.equal(s.winner, 0);
});

test('G1 a tie at the top plays another round', () => {
  const s = mk({ target: 10, players: [{ n: [10] }, { n: [10] }] });
  bank(s); bank(s);
  assert.equal(s.phase, 'roundEnd');
});

test('G1 the dealer passes left each round', () => {
  const s = mk({ players: [{ n: [2] }, { n: [3] }, { n: [4] }] });
  assert.equal(s.dealer, 0);
  bank(s); bank(s); bank(s);
  nextRound(s);
  assert.equal(s.dealer, 1);
  assert.equal(s.current, 2);                     // first to act sits left of the dealer
  assert.equal(s.round, 2);
  assert.ok(s.players.every(p => p.numbers.length === 1 && p.status === 'active'));   // the opening deal gave each one card
});

test('G1 card counts hold: every card is in the deck, the discard or a line', () => {
  const s = mk({ players: [{ n: [1] }, { n: [2] }], deck: ['n3', 'n4', 'lock'] });
  const total = () => s.deck.length + s.discard.length + s.players.reduce((a, p) => a + p.numbers.length + p.mods.length + (p.shield ? 1 : 0), 0);
  const before = total();
  hit(s); hit(s);
  if (s.phase === 'target') chooseTarget(s, 1);
  assert.equal(total(), before);
});

// ---- G1 opening deal: one card face up to each player, left of the dealer first, before any Hit or Bank.
// A table at the end of a round, with the next round's deck set top first; nextRound deals.
function dealt(players, deck, { dealer = 0, cfg } = {}) {
  const s = mk({ players: players.map(() => ({ n: [] })), deck, ...(cfg ? { cfg } : {}) });
  s.dealer = dealer;
  s.phase = 'roundEnd';
  return s;
}
const draws = s => s.log.filter(e => e.t === 'draw').map(e => e.pid);

test('G1 opening deal: one card to each player in turn, left of the dealer first, then normal turns', () => {
  const s = dealt([0, 1, 2], ['n3', 'n5', 'n7', 'n9']);
  nextRound(s);                                   // dealer becomes 1, so seat 2 is dealt first
  assert.equal(s.dealer, 1);
  assert.deepEqual(draws(s), [2, 0, 1]);
  assert.deepEqual(s.players.map(nums), [[5], [7], [3]]);
  assert.equal(s.phase, 'turn');
  assert.equal(s.current, 2);                     // turns start left of the dealer
  assert.equal(s.deck.length, 1);
  assert.ok(s.players.every(p => p.status === 'active'));
});

test('G1 opening deal: nobody can Hit or Bank until every player has a card', () => {
  const s = dealt([0, 1], ['n3', 'n5']);
  nextRound(s, { play: false });
  assert.equal(s.phase, 'busy');
  assert.throws(() => hit(s));
  assert.throws(() => bank(s));
});

test('G1 opening deal: a modifier counts as normal but is not a number', () => {
  const s = dealt([0, 1], ['a4', 'n5']);
  nextRound(s);                                   // dealer 1: seat 0 first
  const p = s.players[0];
  assert.deepEqual(p.mods.map(m => m.key), ['a4']);
  assert.equal(p.numbers.length, 0);              // still no numbers
  assert.equal(scoreLine(p), 4);
  assert.equal(p.status, 'active');
  assert.deepEqual(nums(s.players[1]), [5]);
});

test('G1 opening deal: a Lock is resolved at once, then the deal goes on', () => {
  const s = dealt([0, 1, 2], ['lock', 'n5', 'n7']);
  nextRound(s);                                   // dealer 1: seat 2 gets the Lock
  assert.equal(s.phase, 'target');
  assert.equal(s.pending.by, 2);
  chooseTarget(s, 0);                             // seat 0 is locked before its card
  assert.equal(s.players[0].status, 'locked');
  assert.equal(s.players[0].numbers.length, 0);   // a locked player is not dealt
  assert.deepEqual(nums(s.players[1]), [5]);
  assert.deepEqual(nums(s.players[2]), []);
  assert.equal(s.phase, 'turn');
  assert.equal(s.current, 2);
});

test('G1 opening deal: a Triple is resolved at once (3 cards), then the deal goes on', () => {
  const s = dealt([0, 1], ['triple', 'n1', 'n2', 'n3', 'n9']);
  nextRound(s);                                   // dealer 1: seat 0 gets the Triple
  assert.equal(s.phase, 'target');
  chooseTarget(s, 1);
  assert.deepEqual(nums(s.players[1]), [1, 2, 3, 9]);   // 3 for the Triple, then its own deal card
  assert.deepEqual(nums(s.players[0]), []);
  assert.equal(s.phase, 'turn');
  assert.equal(s.current, 0);
});

test('G1 opening deal: a Shield dealt is kept', () => {
  const s = dealt([0, 1], ['shield', 'n5']);
  nextRound(s);
  assert.ok(s.players[0].shield);
  assert.deepEqual(nums(s.players[1]), [5]);
  assert.equal(s.phase, 'turn');
});

test('G1 opening deal happens in the first round of a new game too', () => {
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], dealer: 2 }, 99);
  assert.equal(s.round, 1);
  assert.ok(['turn', 'target', 'roundEnd'].includes(s.phase));
  const firstThree = s.log.filter(e => e.t === 'draw').slice(0, 1).map(e => e.pid);
  assert.deepEqual(firstThree, [0]);              // left of dealer 2 is seat 0
  if (s.phase === 'turn') assert.ok(s.players.every(p => p.status !== 'active' || p.numbers.length + p.mods.length + (p.shield ? 1 : 0) > 0));
});
