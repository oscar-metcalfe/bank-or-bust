// Computer players. Three styles; all of them see only what a careful player could see.
import { activePlayers, scoreLine, canBank } from './rules.js';
import { bustChance, recommend } from './odds.js';

export const STYLES = {
  cautious: { label: 'Cautious', blurb: 'Banks as soon as a bust gets likely.', names: ['Mabel', 'Otis', 'Hazel', 'Wren', 'Pip'] },
  gambler: { label: 'Gambler', blurb: 'Pushes for the full set, even at long odds.', names: ['Dex', 'Roxy', 'Jinx', 'Rafa', 'Vega'] },
  odds: { label: 'Odds player', blurb: 'Hits only when one more card pays more than banking.', names: ['Ada', 'Ned', 'Iris', 'Sol', 'Kit'] },
};
export const STYLE_KEYS = Object.keys(STYLES);

// Names are picked by seat so no two computers share one.
export const nameFor = (style, seat) => STYLES[style].names[seat % STYLES[style].names.length];

export function decide(s, pid) {
  const p = s.players[pid];
  if (p.numbers.length + p.mods.length === 0) return 'hit';
  const risk = bustChance(s, pid).p;
  if (p.style === 'cautious') return risk >= 0.14 ? 'bank' : 'hit';
  if (p.style === 'gambler') return risk >= 0.5 ? 'bank' : 'hit';
  return recommend(s, pid);
}

// Who gets a Lock or Triple the computer drew.
export function chooseTarget(s, pid, card) {
  const act = activePlayers(s);
  const others = act.filter(p => p.id !== pid);
  if (!others.length) return act.length ? act[0].id : pid;
  const me = s.players[pid];
  const meActive = me.status === 'active';
  if (card.act === 'lock') {
    // Lock yourself to keep a big line safe; otherwise stop the player with the least banked up.
    if (meActive && scoreLine(me) >= 15 && bustChance(s, pid).p >= 0.2) return pid;
    return others.reduce((a, b) => (scoreLine(b) < scoreLine(a) ? b : a)).id;
  }
  // Triple: force the most points to risk three cards, preferring players with no Shield.
  const worth = q => scoreLine(q) - (q.shield ? 100 : 0);
  return others.reduce((a, b) => (worth(b) > worth(a) ? b : a)).id;
}

export { canBank };
