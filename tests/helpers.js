import { newGame, parseCard, DEFAULT_DECK } from '../app/src/rules.js';

// Build a table in an exact state. Deck lists the cards top first.
// players: [{ n:[numbers], m:['a2','x2'], shield:bool, status }]
export function mk({ players, deck = [], discard = [], cfg = DEFAULT_DECK, target = 150, current = 0, seed = 7 }) {
  const s = newGame({
    players: players.map((p, i) => ({ name: p.name || 'P' + i, style: p.style || 'odds', human: i === 0 })),
    target, deck: cfg,
  }, seed);
  // newGame has already dealt round 1 from a shuffled deck: put the table back to a clean start.
  Object.assign(s, { round: 1, todo: [], deferred: [], pending: null, setBy: null, noCards: false, winner: null, log: [], events: [] });
  players.forEach((p, i) => {
    const q = s.players[i];
    Object.assign(q, { status: 'active', roundScore: null, total: 0 });
    q.numbers = (p.n || []).map(v => parseCard('n' + v));
    q.mods = (p.m || []).map(parseCard);
    q.shield = p.shield ? parseCard('shield') : null;
    if (p.status) q.status = p.status;
    if (p.total) q.total = p.total;
  });
  s.deck = deck.map(parseCard).reverse();   // engine draws from the end
  s.discard = discard.map(parseCard);
  s.current = current;
  s.phase = 'turn';
  return s;
}
export const nums = p => p.numbers.map(c => c.n);
