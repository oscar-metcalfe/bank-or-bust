// G4: the three styles must play differently.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, hit, bank, chooseTarget, nextRound, canBank, DEFAULT_DECK } from '../app/src/rules.js';
import { decide, chooseTarget as aiTarget, STYLES } from '../app/src/ai.js';

test('G4 there are three styles with names', () => {
  assert.deepEqual(Object.keys(STYLES).sort(), ['cautious', 'gambler', 'odds']);
});

test('G4 1,000 games: Cautious busts least and the Odds player scores most, with a 10% gap', () => {
  const styles = ['cautious', 'gambler', 'odds'];
  const st = Object.fromEntries(styles.map(k => [k, { rounds: 0, busts: 0, points: 0, wins: 0 }]));
  for (let g = 0; g < 1000; g++) {
    const order = styles.slice(g % 3).concat(styles.slice(0, g % 3));
    const s = newGame({ players: order.map((k, i) => ({ name: k + i, style: k, human: false })), target: 150, deck: DEFAULT_DECK }, 1000 + g);
    let guard = 0;
    while (s.phase !== 'gameEnd' && guard++ < 5000) {
      if (s.phase === 'turn') {
        const p = s.players[s.current];
        if (decide(s, p.id) === 'bank' && canBank(s)) bank(s); else hit(s);
      } else if (s.phase === 'target') chooseTarget(s, aiTarget(s, s.pending.by, s.pending.card));
      else if (s.phase === 'roundEnd') {
        for (const p of s.players) { const x = st[p.style]; x.rounds++; x.points += p.roundScore; if (p.status === 'busted') x.busts++; }
        nextRound(s);
      }
    }
    assert.equal(s.phase, 'gameEnd');
    for (const p of s.players) { const x = st[p.style]; x.rounds++; x.points += p.roundScore; if (p.status === 'busted') x.busts++; }
    st[s.players[s.winner].style].wins++;
  }
  const rate = k => st[k].busts / st[k].rounds, avg = k => st[k].points / st[k].rounds;
  for (const k of styles) console.log(k.padEnd(9), 'bust', (rate(k) * 100).toFixed(1) + '%', 'avg round', avg(k).toFixed(2), 'wins', st[k].wins);
  assert.ok(rate('cautious') < rate('gambler') && rate('cautious') < rate('odds'), 'Cautious busts least');
  assert.ok(avg('odds') > avg('cautious') && avg('odds') > avg('gambler'), 'Odds player scores most');
  const second = Math.max(avg('cautious'), avg('gambler'));
  assert.ok(avg('odds') >= second * 1.10, 'score gap of 10% or more');
  const other = Math.min(rate('gambler'), rate('odds'));
  assert.ok(rate('cautious') <= other * 0.9, 'bust gap of 10% or more');
});
