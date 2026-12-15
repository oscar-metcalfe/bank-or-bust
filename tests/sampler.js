// Shared by the odds tests: plays random games and snapshots real decision points.
import { newGame, hit, bank, chooseTarget, nextRound, canBank, DEFAULT_DECK, cloneState, activePlayers } from '../app/src/rules.js';

export function rngFrom(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Random-policy games; returns up to `count` states where player `current` must choose.
export function sampleStates(count, { seed = 1, minActive = 1, cfgs = [DEFAULT_DECK] } = {}) {
  const r = rngFrom(seed), out = [];
  let guard = 0;
  while (out.length < count && guard++ < 100000) {
    const np = 2 + Math.floor(r() * 4);
    const cfg = cfgs[Math.floor(r() * cfgs.length)];
    const s = newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i, style: 'odds', human: i === 0 })), target: 150, deck: cfg }, Math.floor(r() * 1e9));
    for (let step = 0; step < 400 && s.phase !== 'gameEnd' && out.length < count; step++) {
      if (s.phase === 'turn') {
        if (activePlayers(s).length >= minActive && s.deck.length > 0 && s.players[s.current].status === 'active' && r() < 0.35) out.push(cloneState(s));
        if (canBank(s) && r() < 0.3) bank(s); else hit(s);
      } else if (s.phase === 'target') {
        const act = activePlayers(s);
        chooseTarget(s, act[Math.floor(r() * act.length)].id);
      } else if (s.phase === 'roundEnd') nextRound(s);
    }
  }
  return out;
}
