// Screens as HTML strings. No DOM access here, so Node can import it.
import { cardArt, cardBack, face, numberCard } from './art.js';
import { STYLES, STYLE_KEYS } from './ai.js';
import { fmtDate } from './format.js';
import { deckSize, deckCounts, DEFAULT_DECK, scoreLine, SET_BONUS } from './rules.js';

export const STATUS_LABELS = { active: 'Active', banked: 'Banked', busted: 'Busted', locked: 'Locked', turn: 'Playing now' };
export const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const cardName = c => c.kind === 'num' ? String(c.n) : c.mod === 'add' ? '+' + c.n : c.mod === 'x2' ? 'x2' : c.act[0].toUpperCase() + c.act.slice(1);

export function deckSummary(cfg) {
  const nums = cfg.max - cfg.min + 1;
  const copies = cfg.copies === 'value' ? 'as many copies as the number' : cfg.copies + ' copies each';
  const mods = Object.entries(cfg.mods).filter(([, c]) => c).map(([k, c]) => (c > 1 ? c + ' x ' : '') + (k === 'x2' ? 'x2' : '+' + k.slice(1))).join(', ') || 'none';
  const acts = Object.entries(cfg.acts).filter(([, c]) => c).map(([k, c]) => c + ' ' + k).join(', ') || 'none';
  return `${deckSize(cfg)} cards. Numbers ${cfg.min} to ${cfg.max} (${nums} numbers, ${copies}). Set of ${cfg.setSize}. Modifiers: ${mods}. Actions: ${acts}.`;
}

const opt = (v, label, sel) => `<option value="${esc(v)}"${String(sel) === String(v) ? ' selected' : ''}>${esc(label)}</option>`;

export function setupScreen({ draft, decks, setups, settings, install }) {
  const allDecks = [{ id: 'default', name: 'Default deck', cfg: DEFAULT_DECK }, ...decks];
  const chosen = allDecks.find(d => d.id === draft.deckId) || allDecks[0];
  const rows = Array.from({ length: draft.n }, (_, i) => `
    <div class="row seat"><span class="faceslot">${face(draft.styles[i], i)}</span>
      <label for="style-${i}">Computer ${i + 1}</label>
      <select id="style-${i}" data-player-style="${i}">${STYLE_KEYS.map(k => opt(k, STYLES[k].label, draft.styles[i])).join('')}</select></div>`).join('');
  const saved = setups.length ? setups.map(x => `
    <li class="row" data-setup-name="${esc(x.name)}"><span class="grow"><strong>${esc(x.name)}</strong><br><small class="muted">${x.n} computer${x.n > 1 ? 's' : ''}, target ${x.target}</small></span>
      <button data-act="load-setup" data-name="${esc(x.name)}">Load</button><button class="quiet" data-act="delete-setup" data-name="${esc(x.name)}">Delete</button></li>`).join('') : '<li class="muted">No saved setups yet.</li>';
  return `
  <header class="hero"><h1>Bank or Bust</h1><p>Push your luck. Learn the odds.</p></header>
  ${install ? '<div class="note" id="install-note">To install: open the browser menu and choose Add to Home screen. After that it plays with no signal.</div>' : ''}
  <section class="card-box"><h2>Players</h2>
    <div class="row"><label for="n-players">Computer players</label>
      <select id="n-players">${[1, 2, 3, 4, 5].map(n => opt(n, n, draft.n)).join('')}</select></div>
    ${rows}
    <div class="row"><label for="target">Target score</label><input id="target" type="number" inputmode="numeric" min="10" max="999" step="10" value="${draft.target}"></div>
  </section>
  <section class="card-box"><h2>Deck</h2>
    <div class="row"><label for="deck">Deck</label><select id="deck">${allDecks.map(d => opt(d.id, d.name, chosen.id)).join('')}</select></div>
    <p class="muted small" id="deck-summary">${esc(deckSummary(chosen.cfg))}</p>
    <button data-act="edit-decks">Edit decks</button>
  </section>
  <section class="card-box"><h2>Saved setups</h2>
    <ul class="list">${saved}</ul>
    <div class="row"><label for="setup-name">Name</label><input id="setup-name" type="text" maxlength="30" value="${esc(draft.setupName || '')}" placeholder="Friday night"></div>
    <button data-act="save-setup">Save setup</button>
  </section>
  <section class="card-box"><h2>Settings</h2>
    <div class="row"><label for="theme">Theme</label><select id="theme">${[['system', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => opt(v, l, settings.theme)).join('')}</select></div>
    <div class="row"><label for="speed">Computer speed</label><select id="speed">${[['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']].map(([v, l]) => opt(v, l, settings.speed)).join('')}</select></div>
    <div class="row"><label for="odds-default">Odds panel</label><select id="odds-default">${[['on', 'Show'], ['off', 'Hide']].map(([v, l]) => opt(v, l, settings.odds ? 'on' : 'off')).join('')}</select></div>
  </section>
  <div class="footer-actions"><button class="primary" data-act="start">Start game</button><button data-act="stats">Stats</button></div>`;
}

export function decksScreen({ decks, form, msg }) {
  const f = form;
  const num = (id, label, v, min, max) => `<div class="row"><label for="${id}">${label}</label><input id="${id}" type="number" inputmode="numeric" min="${min}" max="${max}" value="${v}"></div>`;
  const list = decks.length ? decks.map(d => `<li class="row" data-deck-name="${esc(d.name)}"><span class="grow"><strong>${esc(d.name)}</strong><br><small class="muted">${deckSize(d.cfg)} cards, set of ${d.cfg.setSize}</small></span>
    <button data-act="edit-deck" data-id="${esc(d.id)}">Edit</button><button class="quiet" data-act="delete-deck" data-id="${esc(d.id)}">Delete</button></li>`).join('') : '<li class="muted">No custom decks yet.</li>';
  return `
  <header class="bar"><button data-act="back">Back</button><h1>Decks</h1></header>
  <section class="card-box"><h2>Your decks</h2><ul class="list">${list}</ul></section>
  <section class="card-box"><h2>${f.id ? 'Edit deck' : 'New deck'}</h2>
    <div class="row"><label for="d-name">Name</label><input id="d-name" type="text" maxlength="30" value="${esc(f.name)}"></div>
    ${num('d-min', 'Lowest number', f.cfg.min, 1, 12)}${num('d-max', 'Highest number', f.cfg.max, 1, 12)}
    <div class="row"><label for="d-copies">Copies of each number</label><select id="d-copies">${opt('value', 'Same as the number', f.cfg.copies)}${[1, 2, 3, 4, 5, 6].map(n => opt(n, n, f.cfg.copies)).join('')}</select></div>
    ${num('d-setsize', 'Set size (different numbers)', f.cfg.setSize, 2, 12)}
    <h3>Modifiers</h3>
    ${num('d-a2', '+2 cards', f.cfg.mods.a2, 0, 4)}${num('d-a4', '+4 cards', f.cfg.mods.a4, 0, 4)}${num('d-a6', '+6 cards', f.cfg.mods.a6, 0, 4)}${num('d-x2', 'x2 cards', f.cfg.mods.x2, 0, 4)}
    <h3>Actions</h3>
    ${num('d-lock', 'Lock cards', f.cfg.acts.lock, 0, 6)}${num('d-triple', 'Triple cards', f.cfg.acts.triple, 0, 6)}${num('d-shield', 'Shield cards', f.cfg.acts.shield, 0, 6)}
    <p class="muted small" id="d-summary">${esc(deckSummary(f.cfg))}</p>
    ${msg ? `<p class="problem" role="alert">${esc(msg)}</p>` : ''}
    <button class="primary" data-act="save-deck">Save deck</button>
  </section>`;
}

export function statsScreen(st) {
  const avg = st.rounds ? (st.points / st.rounds).toFixed(1) : '0.0';
  const match = st.calls ? Math.round(100 * st.matched / st.calls) + '%' : 'No calls yet';
  return `
  <header class="bar"><button data-act="back">Back</button><h1>Stats</h1></header>
  <section class="card-box"><table class="table"><tbody>
    <tr><th scope="row">Games played</th><td class="num" data-stat="games">${st.games}</td></tr>
    <tr><th scope="row">Games won</th><td class="num" data-stat="wins">${st.wins}</td></tr>
    <tr><th scope="row">Rounds played</th><td class="num" data-stat="rounds">${st.rounds}</td></tr>
    <tr><th scope="row">Average round score</th><td class="num" data-stat="avg">${avg}</td></tr>
    <tr><th scope="row">Calls that matched the odds</th><td class="num" data-stat="match">${match}</td></tr>
    <tr><th scope="row">Calls made</th><td class="num" data-stat="calls">${st.calls}</td></tr>
    <tr><th scope="row">Last game</th><td class="num" data-stat="last">${st.last ? fmtDate(st.last) : 'None yet'}</td></tr>
  </tbody></table></section>
  <p class="muted small pad">A call is a Hit or Bank choice you made. It matches when it is the same as the odds engine's advice: hit only when one more card is expected to beat banking now.</p>`;
}

function cards(p, cls) {
  const all = [...p.numbers, ...p.mods];
  const sh = p.shield ? [p.shield] : [];
  if (!all.length && !sh.length) return `<div class="cards ${cls} empty"><span class="muted small">No cards yet</span></div>`;
  return `<div class="cards ${cls}">${[...all, ...sh].map(c => `<span class="slot${c._new ? ' deal' : ''}${p.status === 'busted' && c.kind === 'num' && p.numbers.indexOf(c) === p.numbers.length - 1 ? ' bust' : ''}">${cardArt(c)}</span>`).join('')}</div>`;
}
const badge = (p, s) => {
  const turn = s.phase !== 'roundEnd' && s.phase !== 'gameEnd' && p.status === 'active' && (s.phase === 'turn' ? s.current === p.id : (s.todo[0] && (s.todo[0].pid === p.id || s.todo[0].by === p.id)));
  const key = turn ? 'turn' : p.status;
  return `<span class="badge st-${key}" data-status>${STATUS_LABELS[key]}</span>`;
};

function oppRow(s, p, newIds) {
  const st = STYLES[p.style];
  return `<section class="opp${s.current === p.id && s.phase === 'turn' ? ' now' : ''}" data-player="${p.id}">
    <div class="who">${face(p.style, p.id)}<div><strong>${esc(p.name)}</strong><br><small class="muted">${st.label}</small></div>
      <div class="pts"><div>${badge(p, s)}</div><div class="num small">Round ${scoreLine(p)} · Total ${p.total}</div></div></div>
    ${cards(p, 'mini')}${p.shield ? '<small class="has-shield">Holds a Shield</small>' : ''}</section>`;
}

export function oddsPanel(o) {
  if (!o) return '';
  if (o.out) return `<section class="odds" id="odds"><h2>Odds</h2><p class="muted">${esc(o.out)}</p></section>`;
  const w = Math.round(o.p * 100);
  return `<section class="odds" id="odds"><h2>Odds</h2>
    <p class="bust-line"><strong>${w}% chance to bust</strong> on the next card</p>
    <div class="meter" role="img" aria-label="${w} percent bust chance"><span style="width:${w}%"></span></div>
    <p class="work">${esc(o.bust)}</p>
    <p><span class="chip">Odds say: ${o.rec === 'hit' ? 'Hit' : 'Bank'}</span></p>
    <p class="work">${esc(o.ev)}</p>
    <p class="work">${esc(o.set)}</p>
    <p class="muted small">Counted only from cards face up and in the discard pile.</p></section>`;
}

export function tableScreen(s, v) {
  const me = s.players.find(p => p.human);
  const opps = s.players.filter(p => !p.human);
  const myTurn = s.phase === 'turn' && s.current === me.id && me.status === 'active';
  const sheet = v.target ? `<div class="sheet" role="dialog" aria-label="Choose a player"><h2>Play ${esc(cardName(v.target.card))} on</h2>
      ${s.players.filter(p => p.status === 'active').map(p => `<button data-act="target" data-pid="${p.id}">${p.human ? 'You' : esc(p.name)}</button>`).join('')}</div>` : '';
  return `
  <header class="top"><div class="num"><strong>Round ${s.round}</strong> · Target ${s.target}</div>
    <div class="num small">Deck ${s.deck.length} · Discard ${s.discard.length}</div>
    <button class="quiet" data-act="quit">Quit</button></header>
  <div class="opps">${opps.map(p => oppRow(s, p)).join('')}</div>
  <section class="me${myTurn ? ' now' : ''}" data-player="${me.id}">
    <div class="who">${face('you', 0)}<div><strong>You</strong><br><small class="muted">Round ${scoreLine(me)} · Total ${me.total}</small></div>
      <div class="pts">${badge(me, s)}</div></div>
    ${cards(me, 'big')}${me.shield ? '<small class="has-shield">You hold a Shield. It cancels one bust.</small>' : ''}</section>
  <p class="msg" role="status" aria-live="polite">${esc(v.msg || '')}</p>
  ${v.oddsOn ? oddsPanel(v.odds) : ''}
  <div class="row center"><button class="quiet" data-act="toggle-odds">${v.oddsOn ? 'Hide odds' : 'Show odds'}</button></div>
  <p class="note" id="wake-note"${v.wake ? ' hidden' : ''}>This browser cannot keep the screen awake. Turn off screen timeout in your phone settings while you play.</p>
  ${sheet}
  <div id="action-bar"><button class="primary" data-act="hit"${myTurn ? '' : ' disabled'}>Hit</button><button class="bankbtn" data-act="bank"${myTurn && v.canBank ? '' : ' disabled'}>Bank</button></div>`;
}

const reviewLine = c => `You ${c.action === 'hit' ? 'hit' : 'banked'} at a ${Math.round(c.risk * 100)}% bust chance; the odds ${c.action === c.rec ? 'agreed' : 'said ' + c.rec}.`;
export const callReview = calls => calls.length
  ? `<ul class="calls">${calls.map(c => `<li class="${c.action === c.rec ? 'match' : 'differ'}"><span class="tag">${c.action === c.rec ? 'Matched' : 'Differed'}</span> ${esc(reviewLine(c))}</li>`).join('')}</ul>`
  : '<p class="muted">You made no Hit or Bank calls this round.</p>';

function resultTable(s) {
  return `<table class="table"><thead><tr><th scope="col">Player</th><th scope="col" class="num">Round</th><th scope="col" class="num">Total</th></tr></thead><tbody>
    ${s.players.map(p => `<tr><th scope="row">${p.human ? 'You' : esc(p.name)} <small class="muted">${STATUS_LABELS[p.status]}${s.setBy === p.id ? ', full set +' + SET_BONUS : ''}</small></th><td class="num">${p.roundScore}</td><td class="num">${p.total}</td></tr>`).join('')}</tbody></table>`;
}
export function roundScreen(s, calls) {
  return `<header class="bar"><h1>Round ${s.round} finished</h1></header>
  <section class="card-box">${resultTable(s)}</section>
  <section class="card-box"><h2>Your calls</h2>${callReview(calls)}</section>
  <div class="footer-actions"><button class="primary" data-act="next-round">Next round</button></div>`;
}
export function gameOverScreen(s, allCalls, matched) {
  const w = s.players[s.winner];
  const total = allCalls.length;
  return `<header class="bar"><h1>${w.human ? 'You win' : esc(w.name) + ' wins'}</h1></header>
  <section class="card-box">${resultTable(s)}</section>
  <section class="card-box"><h2>Your calls this game</h2>
    <p><strong class="num">${total ? Math.round(100 * matched / total) + '%' : 'None'}</strong> of your ${total} calls matched the odds.</p>
    <details><summary>Show every call</summary>${callReview(allCalls)}</details></section>
  <div class="footer-actions"><button class="primary" data-act="play-again">Play again</button><button data-act="home">Home</button><button data-act="stats">Stats</button></div>`;
}

export function describe(s, events) {
  const nm = id => s.players[id].human ? 'You' : s.players[id].name;
  const poss = id => s.players[id].human ? 'Your' : s.players[id].name + "'s";
  const out = [];
  for (const e of events) {
    if (e.t === 'draw') out.push(`${nm(e.pid)} drew ${cardName(e.card)}.`);
    else if (e.t === 'bust') out.push(`${nm(e.pid)} busted.`);
    else if (e.t === 'shield-used') out.push(`${poss(e.pid)} Shield cancelled a bust.`);
    else if (e.t === 'shield') out.push(`${nm(e.pid)} now ${e.pid === 0 && s.players[0].human ? 'hold' : 'holds'} a Shield.`);
    else if (e.t === 'shield-lost') out.push('A spare Shield was discarded.');
    else if (e.t === 'set') out.push(`${nm(e.pid)} completed the set. +${SET_BONUS}.`);
    else if (e.t === 'lock') out.push(`${nm(e.pid)} ${s.players[e.pid].human ? 'are' : 'is'} locked and banks now.`);
    else if (e.t === 'triple') out.push(`${nm(e.pid)} must take 3 cards.`);
    else if (e.t === 'bank') out.push(`${nm(e.pid)} banked.`);
    else if (e.t === 'reshuffle') out.push('The discards were shuffled into a new deck.');
    else if (e.t === 'no-cards') out.push('No cards left. The round ends.');
  }
  return out.join(' ');
}
