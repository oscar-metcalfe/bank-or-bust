// Odds engine for Bank or Bust. No DOM, works from count maps keyed by card key.
// Only face-up cards (every player's numbers, mods, shield) and the discard pile are
// treated as known; the deck's contents and order are never read, only its length
// (an empty deck means the discard pile is the next pool, as after a reshuffle).
// Approximations in hitEV: one more card, then bank. Lock and Triple are assumed to be
// played on an opponent (your score unchanged) and a drawn Shield is kept (unchanged).
// setChance ignores modifiers, actions and Shields and only looks at unseen number cards.
import { deckCounts, scoreOf, SET_BONUS } from './rules.js';

const countsCache = new WeakMap();
function baseCounts(cfg) {
  let c = countsCache.get(cfg);
  if (!c) { c = deckCounts(cfg); countsCache.set(cfg, c); }
  return c;
}

function addCards(map, cards, sign) {
  for (let i = 0; i < cards.length; i++) {
    const k = cards[i].key;
    map[k] = (map[k] || 0) + sign;
  }
}

export function unseenCounts(s) {
  const out = {};
  if (s.deck.length === 0) { addCards(out, s.discard, 1); return out; }
  const base = baseCounts(s.cfg);
  for (const k in base) out[k] = base[k];
  const ps = s.players;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    addCards(out, p.numbers, -1);
    addCards(out, p.mods, -1);
    if (p.shield) out[p.shield.key] = (out[p.shield.key] || 0) - 1;
  }
  addCards(out, s.discard, -1);
  for (const k in out) if (out[k] < 0) out[k] = 0;
  return out;
}

// Small per-key decoder, cached so hot loops do no string parsing.
const keyInfo = Object.create(null);
function info(k) {
  let i = keyInfo[k];
  if (!i) {
    const c = k.charCodeAt(0);
    if (c === 110 /* n */) i = { t: 0, v: +k.slice(1) };
    else if (k === 'x2') i = { t: 2, v: 0 };
    else if (c === 97 /* a */ && /^a\d+$/.test(k)) i = { t: 1, v: +k.slice(1) };
    else i = { t: 3, v: 0 };
    keyInfo[k] = i;
  }
  return i;
}

function heldMap(p) {
  const h = {};
  for (let i = 0; i < p.numbers.length; i++) h[p.numbers[i].n] = true;
  return h;
}

export function bustChance(s, pid) {
  const p = s.players[pid], pool = unseenCounts(s), held = heldMap(p);
  let bad = 0, total = 0;
  const matches = [];
  for (const k in pool) {
    const c = pool[k];
    if (!c) continue;
    total += c;
    const i = info(k);
    if (i.t === 0 && held[i.v]) { bad += c; matches.push(i.v); }
  }
  matches.sort((a, b) => a - b);
  // matching/matchP: unseen cards that match a held number. bad: cards that would actually
  // bust you on the next draw, so 0 while you hold a Shield (it cancels the bust).
  const matching = bad;
  const matchP = total ? matching / total : 0;
  const shielded = !!p.shield;
  return { bad: shielded ? 0 : matching, matching, total, p: shielded ? 0 : matchP, matchP, shielded, matches };
}

export function hitEV(s, pid) {
  const p = s.players[pid];
  const canBank = p.numbers.length + p.mods.length > 0;
  let sum = 0, adds = 0, x2 = false;
  for (let i = 0; i < p.numbers.length; i++) sum += p.numbers[i].n;
  for (let i = 0; i < p.mods.length; i++) {
    const m = p.mods[i];
    if (m.mod === 'x2') x2 = true; else if (m.mod === 'add') adds += m.n;
  }
  const lineScore = scoreOf(p.numbers, p.mods);
  const bank = canBank ? lineScore : 0;
  const pool = unseenCounts(s), held = heldMap(p);
  const mult = x2 ? 2 : 1;
  const completes = p.numbers.length + 1 >= s.cfg.setSize;
  const shielded = !!p.shield;
  let total = 0, acc = 0;
  for (const k in pool) {
    const c = pool[k];
    if (!c) continue;
    total += c;
    const i = info(k);
    let v;
    if (i.t === 0) {
      if (held[i.v]) v = shielded ? lineScore : 0;
      else v = (sum + i.v) * mult + adds + (completes ? SET_BONUS : 0);
    } else if (i.t === 1) v = lineScore + i.v;
    else if (i.t === 2) v = sum * 2 + adds;
    else v = lineScore;
    acc += c * v;
  }
  const ev = total ? acc / total : bank;
  const gain = ev - bank;
  return { ev, bank, gain, hitBetter: gain > 0 };
}

export function setChance(s, pid) {
  const p = s.players[pid];
  const held = heldMap(p);
  let distinct = 0;
  for (const _ in held) distinct++;
  const need = s.cfg.setSize - distinct;
  if (need <= 0) return { need, p: 1 };
  const pool = unseenCounts(s);
  const fresh = [];
  let dup = 0;
  for (const k in pool) {
    const c = pool[k];
    if (!c) continue;
    const i = info(k);
    if (i.t !== 0) continue;
    if (held[i.v]) dup += c; else fresh.push(c);
  }
  const n = fresh.length;
  if (n < need) return { need, p: 0 };
  let freshTotal = 0;
  for (let i = 0; i < n; i++) freshTotal += fresh[i];
  // State = set of fresh values already collected (bitmask); memoised.
  const memo = n <= 20 ? new Float64Array(1 << n).fill(-1) : null;
  const memoMap = memo ? null : new Map();
  function f(mask, left, freshLeft, dupNow) {
    if (left === 0) return 1;
    const tot = freshLeft + dupNow;
    if (freshLeft === 0 || tot === 0) return 0;
    if (memo) { if (memo[mask] >= 0) return memo[mask]; }
    else if (memoMap.has(mask)) return memoMap.get(mask);
    let r = 0;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) continue;
      const c = fresh[i];
      r += (c / tot) * f(mask | (1 << i), left - 1, freshLeft - c, dupNow + c - 1);
    }
    if (memo) memo[mask] = r; else memoMap.set(mask, r);
    return r;
  }
  return { need, p: f(0, need, freshTotal, dup) };
}

export function recommend(s, pid) {
  const p = s.players[pid];
  if (p.numbers.length + p.mods.length === 0) return 'hit';
  const e = hitEV(s, pid);
  return e.ev > e.bank ? 'hit' : 'bank';
}

const pct = x => Math.round(100 * x) + '%';

export function explain(s, pid) {
  const p = s.players[pid];
  const b = bustChance(s, pid), e = hitEV(s, pid), sc = setChance(s, pid);
  let bust;
  if (!p.numbers.length) bust = 'You have no numbers yet, so the next card cannot bust you.';
  else {
    bust = `${b.matching} of the ${b.total} cards left match a number you have = ${pct(b.matchP)}`;
    if (b.shielded) bust += ' Your Shield would cancel one bust.';
  }
  const g = e.gain.toFixed(1);
  const ev = `One more hit: expected ${e.ev.toFixed(1)} points against ${e.bank} if you bank now (${e.gain >= 0 ? '+' : ''}${g}).`;
  let set;
  if (sc.need <= 0) set = 'Your set is already full.';
  else set = `You need ${sc.need} more different number${sc.need === 1 ? '' : 's'} for a full set. Chance to finish the set before a repeat: ${pct(sc.p)}.`;
  return { bust, ev, set };
}
