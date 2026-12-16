// Game rules for Bank or Bust. No DOM here, so Node can test it.
// A card is an immutable object { id, kind: 'num'|'mod'|'act', key, ... }.

export const SET_BONUS = 15;
export const DEFAULT_DECK = {
  min: 1, max: 10, copies: 'value', setSize: 6,
  mods: { a2: 1, a4: 1, a6: 1, x2: 1 },
  acts: { lock: 3, triple: 3, shield: 3 },
};

let uid = 0;
export function parseCard(str) {
  const id = ++uid;
  if (/^n\d+$/.test(str)) return { id, kind: 'num', n: +str.slice(1), key: str };
  if (/^a\d+$/.test(str)) return { id, kind: 'mod', mod: 'add', n: +str.slice(1), key: str };
  if (str === 'x2') return { id, kind: 'mod', mod: 'x2', key: 'x2' };
  if (str === 'lock' || str === 'triple' || str === 'shield') return { id, kind: 'act', act: str, key: str };
  throw new Error('Unknown card ' + str);
}

// How many of each card key the deck setup holds.
export function deckCounts(cfg) {
  const out = {};
  for (let v = cfg.min; v <= cfg.max; v++) out['n' + v] = cfg.copies === 'value' ? v : cfg.copies;
  for (const [k, c] of Object.entries(cfg.mods)) if (c > 0) out[k] = c;
  for (const [k, c] of Object.entries(cfg.acts)) if (c > 0) out[k] = c;
  return out;
}
export function makeDeckCards(cfg) {
  const cards = [];
  for (const [k, c] of Object.entries(deckCounts(cfg))) for (let i = 0; i < c; i++) cards.push(parseCard(k));
  return cards;
}
export const deckSize = cfg => Object.values(deckCounts(cfg)).reduce((a, b) => a + b, 0);

// ---- random numbers: one 32-bit seed kept in the state so a game can be replayed
export function rnd(s) {
  s.seed = (s.seed + 0x6D2B79F5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(s, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// The seat order for a new game: a seeded shuffle of every seat, humans and computers alike.
export const seatOrder = (players, seed) => shuffle({ seed: seed >>> 0 }, players);
const ev = (s, e) => { s.events.push(e); s.log.push(e); };

// ---- setup
// `play: false` leaves the opening deal to be stepped through (the screen shows it card by card).
export function newGame({ players, target = 150, deck = DEFAULT_DECK, dealer = 0, play = true, shuffleSeats = false }, seed = Date.now() >>> 0) {
  const s = {
    cfg: deck, target, seed: seed >>> 0, round: 0, dealer, current: 0, phase: 'turn',
    players: [],
    deck: [], discard: [], todo: [], deferred: [], pending: null, setBy: null, noCards: false, winner: null, log: [], events: [],
  };
  const seated = shuffleSeats ? shuffle(s, players) : players;      // the seed gives the seat order, then the deck
  s.players = seated.map((p, i) => ({ id: i, name: p.name, style: p.style, human: !!p.human, total: 0, numbers: [], mods: [], shield: null, status: 'active', roundScore: null, hadChoice: false }));
  s.deck = shuffle(s, makeDeckCards(deck));
  startRound(s, { play });
  return s;
}
// Each round opens with a deal: one card face up to each player in turn, left of the dealer
// first, before anyone may Hit or Bank. A card dealt is applied as in play (an action is
// resolved at once, a modifier counts as normal); a player already out is not dealt. Then
// normal turns begin left of the dealer.
export function startRound(s, { play = true } = {}) {
  s.round++;
  for (const p of s.players) { p.numbers = []; p.mods = []; p.shield = null; p.status = 'active'; p.roundScore = null; p.hadChoice = false; }
  s.deferred = []; s.pending = null; s.setBy = null; s.noCards = false; s.log = []; s.events = [];
  const n = s.players.length;
  s.todo = [...Array.from({ length: n }, (_, i) => ({ t: 'deal', pid: (s.dealer + 1 + i) % n })), { t: 'dealt' }];
  s.current = (s.dealer + 1) % n;
  s.phase = 'busy';
  if (play) run(s);
}
export function nextRound(s, { play = true } = {}) {
  if (s.phase !== 'roundEnd') return;
  s.dealer = (s.dealer + 1) % s.players.length;
  startRound(s, { play });
}
export function cloneState(s) {
  return {
    ...s,
    players: s.players.map(p => ({ ...p, numbers: p.numbers.slice(), mods: p.mods.slice() })),
    deck: s.deck.slice(), discard: s.discard.slice(),
    todo: s.todo.map(t => ({ ...t })), deferred: s.deferred.slice(),
    pending: s.pending ? { ...s.pending } : null, log: [], events: [],
  };
}

// ---- scoring
export function scoreOf(numbers, mods) {
  let sum = 0;
  for (const c of numbers) sum += c.n;
  if (mods.some(m => m.mod === 'x2')) sum *= 2;          // x2 first
  for (const m of mods) if (m.mod === 'add') sum += m.n;  // then the adds
  return sum;
}
export const scoreLine = p => scoreOf(p.numbers, p.mods);
export const isSet = (s, p) => p.numbers.length >= s.cfg.setSize;
export function projectedScore(s, p) {
  if (p.roundScore !== null) return p.roundScore;
  if (p.status === 'busted') return 0;
  return scoreLine(p) + (s.setBy === p.id ? SET_BONUS : 0);
}
export const activePlayers = s => s.players.filter(p => p.status === 'active');
export function canBank(s) {
  if (s.phase !== 'turn') return false;
  const p = s.players[s.current];
  return p.status === 'active' && p.numbers.length + p.mods.length > 0;
}

// ---- drawing and resolving cards
function drawCard(s) {
  if (!s.deck.length) {
    if (!s.discard.length) return null;
    s.deck = shuffle(s, s.discard);                       // cards in front of players stay where they are
    s.discard = [];
    ev(s, { t: 'reshuffle', size: s.deck.length });
  }
  return s.deck.pop();
}
function giveShield(s, p, card) {
  if (!p.shield) { p.shield = card; ev(s, { t: 'shield', pid: p.id }); return; }
  const n = s.players.length;
  for (let i = 1; i < n; i++) {
    const q = s.players[(p.id + i) % n];
    if (q.status === 'active' && !q.shield) { q.shield = card; ev(s, { t: 'shield', pid: q.id, from: p.id }); return; }
  }
  s.discard.push(card);
  ev(s, { t: 'shield-lost', pid: p.id });
}
function applyCard(s, p, c, deferring) {
  if (c.kind === 'num') {
    if (p.numbers.some(x => x.n === c.n)) {
      if (p.shield) {
        s.discard.push(p.shield, c); p.shield = null;
        ev(s, { t: 'shield-used', pid: p.id, card: c });
      } else {
        p.numbers.push(c); p.status = 'busted';          // stays in front of the player until the round ends
        ev(s, { t: 'bust', pid: p.id, card: c });
      }
      return;
    }
    p.numbers.push(c);
    if (p.numbers.length >= s.cfg.setSize) { s.setBy = p.id; ev(s, { t: 'set', pid: p.id }); }
  } else if (c.kind === 'mod') p.mods.push(c);
  else if (c.act === 'shield') giveShield(s, p, c);
  else if (deferring) s.deferred.push({ card: c, by: p.id });
  else s.todo.unshift({ t: 'play', card: c, by: p.id });
}
function drawFor(s, p, deferring) {
  const c = drawCard(s);
  if (!c) { s.noCards = true; ev(s, { t: 'no-cards' }); return; }
  ev(s, { t: 'draw', pid: p.id, card: c });
  applyCard(s, p, c, deferring);
}
function resolvePlay(s, task, targetId) {
  const t = s.players[targetId], c = task.card;
  s.discard.push(c);
  if (c.act === 'lock') { t.status = 'locked'; ev(s, { t: 'lock', pid: targetId, by: task.by }); }
  else { ev(s, { t: 'triple', pid: targetId, by: task.by }); s.todo.unshift({ t: 'triple', pid: targetId, left: 3 }); }
}

function endTurn(s) {
  const n = s.players.length;
  for (let i = 1; i <= n; i++) {
    const idx = (s.current + i) % n;
    if (s.players[idx].status === 'active') { s.current = idx; s.phase = 'turn'; return; }
  }
  finishRound(s);
}
function finishRound(s) {
  for (const p of s.players) {
    p.roundScore = p.status === 'busted' ? 0 : scoreLine(p) + (s.setBy === p.id ? SET_BONUS : 0);
    p.total += p.roundScore;
    s.discard.push(...p.numbers, ...p.mods);
    if (p.shield) s.discard.push(p.shield);               // all Shields go at the end of the round
    p.numbers = []; p.mods = []; p.shield = null;
  }
  s.discard.push(...s.deferred.map(d => d.card));
  for (const k of s.todo) if (k.card) s.discard.push(k.card);   // a queued Lock or Triple is not lost
  s.todo = []; s.deferred = []; s.pending = null;
  const top = Math.max(...s.players.map(p => p.total));
  const leaders = s.players.filter(p => p.total === top);
  if (top >= s.target && leaders.length === 1) { s.phase = 'gameEnd'; s.winner = leaders[0].id; }
  else s.phase = 'roundEnd';
  ev(s, { t: 'round-end' });
}

// One small action at a time, so the screen can show cards one by one.
export function step(s) {
  if (s.phase !== 'busy') return;
  s.events = [];
  const t = s.todo[0];
  if (!t) return endTurn(s);
  if (t.t === 'dealt') { s.todo.shift(); s.current = s.dealer; return endTurn(s); }   // deal done: first turn is left of the dealer
  if (t.t === 'deal') { s.todo.shift(); s.current = t.pid; if (s.players[t.pid].status === 'active') drawFor(s, s.players[t.pid], false); }
  else if (t.t === 'draw') { s.todo.shift(); drawFor(s, s.players[t.pid], false); }
  else if (t.t === 'triple') {
    const p = s.players[t.pid];
    drawFor(s, p, true);
    t.left--;
    if (t.left <= 0 || p.status !== 'active' || s.setBy !== null || s.noCards) {
      s.todo.shift();
      const waiting = s.deferred; s.deferred = [];
      if (p.status === 'active' && s.setBy === null && !s.noCards) s.todo.unshift(...waiting.map(d => ({ t: 'play', card: d.card, by: d.by })));
      else s.discard.push(...waiting.map(d => d.card));
    }
  } else if (t.t === 'play') {
    const act = activePlayers(s);
    if (act.length === 0) { s.todo.shift(); s.discard.push(t.card); }
    else if (act.length === 1) { s.todo.shift(); resolvePlay(s, t, act[0].id); }
    else { s.phase = 'target'; s.pending = { card: t.card, by: t.by }; return; }
  }
  if (s.setBy !== null || s.noCards) return finishRound(s);
  if (!s.todo.length) endTurn(s);
}
export function run(s) { while (s.phase === 'busy') step(s); }

export function hit(s, { play = true } = {}) {
  if (s.phase !== 'turn') throw new Error('Not waiting for a choice');
  s.players[s.current].hadChoice = true;
  s.todo = [{ t: 'draw', pid: s.current }];
  s.phase = 'busy';
  if (play) run(s);
}
export function bank(s) {
  if (!canBank(s)) throw new Error('Cannot bank now');
  const p = s.players[s.current];
  p.hadChoice = true;
  p.status = 'banked';
  s.events = []; ev(s, { t: 'bank', pid: p.id });
  endTurn(s);
}
export function chooseTarget(s, pid, { play = true } = {}) {
  if (s.phase !== 'target') throw new Error('No target to choose');
  if (!s.players[pid] || s.players[pid].status !== 'active') throw new Error('Pick an active player');
  const t = s.todo.shift();
  s.pending = null;
  s.events = [];
  resolvePlay(s, t, pid);
  s.phase = 'busy';
  if (play) run(s);
}

// Returns a plain sentence describing the first problem with a deck setup, or '' when it is fine.
export function validateDeck(cfg) {
  const ints = [cfg.min, cfg.max, cfg.setSize];
  if (ints.some(v => !Number.isInteger(v))) return 'Use whole numbers for the number range and the set size.';
  if (cfg.min < 1 || cfg.max > 12) return 'Numbers must run between 1 and 12.';
  if (cfg.max < cfg.min) return 'The highest number must not be lower than the lowest.';
  if (cfg.copies !== 'value' && !(cfg.copies >= 1 && cfg.copies <= 6)) return 'Copies of each number must be between 1 and 6.';
  if (cfg.setSize < 2) return 'A set needs at least 2 different numbers.';
  if (cfg.setSize > cfg.max - cfg.min + 1) return 'The set is bigger than the number of different numbers in the deck.';
  const counts = [...Object.values(cfg.mods), ...Object.values(cfg.acts)];
  if (counts.some(c => !Number.isInteger(c) || c < 0 || c > 6)) return 'Modifier and action counts must be whole numbers from 0 to 6.';
  if (deckSize(cfg) < 12) return 'A deck needs at least 12 cards.';
  return '';
}
