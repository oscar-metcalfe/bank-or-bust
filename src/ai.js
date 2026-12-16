// Computer players. Three styles; all of them see only what a careful player could see.
import { activePlayers, scoreLine, canBank, rnd } from './rules.js';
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
  if (card.act === 'lock') {
    // A computer locks other computers, or a human who has already had a first choice, before a human who has not.
    let pool = others.filter(p => !p.human || p.hadChoice);
    if (!pool.length) pool = others;
    const filled = pool.filter(p => p.numbers.length + p.mods.length > 0);   // an empty line has nothing to lose
    if (filled.length) pool = filled;
    const key = p => [scoreLine(p), p.total];
    const best = pool.reduce((a, b) => { const [x, y] = [key(a), key(b)]; return y[0] > x[0] || (y[0] === x[0] && y[1] > x[1]) ? b : a; });
    const [bl, bt] = key(best);
    const tied = pool.filter(p => scoreLine(p) === bl && p.total === bt);
    return (tied.length > 1 ? tied[Math.floor(rnd(s) * tied.length)] : best).id;
  }
  // Triple: force the most points to risk three cards, preferring players with no Shield.
  const worth = q => scoreLine(q) - (q.shield ? 100 : 0);
  return others.reduce((a, b) => (worth(b) > worth(a) ? b : a)).id;
}

export { canBank };
