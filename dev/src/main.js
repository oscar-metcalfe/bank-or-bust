// Controller: wires the screens to the rules, the computer players and storage.
import { newGame, hit, bank, step, chooseTarget, nextRound, canBank, activePlayers, DEFAULT_DECK, validateDeck, deckSize } from './rules.js';
import { decide, chooseTarget as aiTarget, nameFor, STYLE_KEYS } from './ai.js';
import { bustChance, hitEV, recommend, explain } from './odds.js';
import { patternDefs } from './art.js';
import * as ui from './ui.js';
import * as store from './store.js';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const wait = ms => new Promise(r => setTimeout(r, ms));
const PACE = { slow: { think: 1400, step: 1100 }, normal: { think: 800, step: 700 }, fast: { think: 0, step: 0 } };

let settings, stats = {}, decks = [], setups = [];
let draft = { humans: ['Oscar'], n: 3, styles: ['cautious', 'gambler', 'odds', 'cautious', 'gambler'], target: 150, deckId: 'default', setupName: '' };
let screen = 'setup', returnTo = 'setup', deckForm = null, deckMsg = '', flash = '', G = null, wakeLock = null, quitArmed = false;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;

const NAME_DEFAULTS = ['Oscar', 'Val', 'Player 3', 'Player 4'];
const defaultName = i => (settings.humans && settings.humans[i]) || NAME_DEFAULTS[i];
const oddsFor = name => (Object.hasOwn(settings.oddsByName, name) ? settings.oddsByName[name] : settings.odds);
// Keep 2 to 6 seats in all when the number of humans or computers changes.
function fitSeats() {
  const [lo, hi] = ui.computerRange(draft.humans.length);
  draft.n = Math.min(hi, Math.max(lo, draft.n));
}
function setHumans(h) {
  draft.humans = Array.from({ length: h }, (_, i) => draft.humans[i] ?? defaultName(i));
  fitSeats();
}
// A plain sentence about the first problem with the names, or '' when they are fine.
function nameProblem() {
  const names = draft.humans.map(x => x.trim());
  for (const n of names) if (!n) return 'Give every human player a name.';
  const all = [...names, ...Array.from({ length: draft.n }, (_, i) => nameFor(draft.styles[i], i))].map(x => x.toLowerCase());
  if (new Set(all).size !== all.length) return 'Every player needs a different name. A computer may already use one of these.';
  return '';
}

const allDecks = () => [{ id: 'default', name: 'Default deck', cfg: DEFAULT_DECK }, ...decks];
const pace = () => PACE[params.get('speed') || settings.speed] || PACE.normal;

function applyTheme() {
  const t = settings.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
}
function say(text) { flash = text; render(); setTimeout(() => { if (flash === text) { flash = ''; render(); } }, 2500); }

// ---------- painting
function render() {
  document.body.dataset.screen = screen;
  let html = '';
  if (screen === 'setup') html = ui.setupScreen({ draft, decks, setups, settings, install: !isStandalone() });
  else if (screen === 'decks') html = ui.decksScreen({ decks, form: deckForm, msg: deckMsg });
  else if (screen === 'stats') html = ui.statsScreen(stats, [...new Set([...settings.humans, ...Object.keys(stats)])], store.EMPTY_STATS);
  else if (screen === 'order') html = ui.seatOrderScreen(G.s);
  else if (screen === 'table') html = ui.tableScreen(G.s, tableView());
  else if (screen === 'round') html = ui.roundScreen(G.s, G.roundCalls);
  else if (screen === 'game-over') html = ui.gameOverScreen(G.s, G.allCalls);
  app.innerHTML = (flash ? `<p class="flash" role="status">${ui.esc(flash)}</p>` : '') + html;
}
function tableView() {
  const s = G.s;
  // The odds panel belongs to the human whose turn it is; on a computer's turn there is none.
  const subj = s.phase === 'turn' && s.players[s.current].human && s.players[s.current].status === 'active' ? s.players[s.current] : null;
  const oddsOn = !!subj && oddsFor(subj.name);
  let odds = null;
  if (oddsOn) {
    const b = bustChance(s, subj.id), e = explain(s, subj.id);
    odds = { p: b.p, bust: e.bust, ev: e.ev, set: e.set, rec: recommend(s, subj.id) };
  }
  return { msg: G.msg, subject: subj ? subj.name : null, oddsOn, odds, target: G.target, canBank: canBank(s), wake: !!navigator.wakeLock };
}

// ---------- screen wake lock (with a visible note when the browser cannot do it)
async function wake(on) {
  try {
    if (on && navigator.wakeLock && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener?.('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { wakeLock = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && G && screen === 'table') wake(true); });

// ---------- game flow
function startGame() {
  const deck = (allDecks().find(d => d.id === draft.deckId) || allDecks()[0]).cfg;
  draft.humans = draft.humans.map(x => x.trim());
  const players = draft.humans.map(name => ({ name, style: 'you', human: true }));
  for (let i = 0; i < draft.n; i++) {
    const k = draft.styles[i];
    players.push({ name: nameFor(k, i), style: k, human: false });
  }
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  // Seats are shuffled with the game's seed; the opening deal is shown card by card after the order is read out.
  const s = newGame({ players, target: draft.target, deck, dealer: seed % players.length, play: false, shuffleSeats: true }, seed);
  G = { s, token: 0, msg: '', target: null, roundCalls: [], allCalls: [], rounds: 0, points: {} };
  settings.draft = draft;
  draft.humans.forEach((n, i) => { settings.humans[i] = n; if (!Object.hasOwn(settings.oddsByName, n)) settings.oddsByName[n] = settings.odds; });
  store.putSettings(settings);
  wake(true);
  screen = 'order'; render(); window.scrollTo(0, 0);
}
function mark(events) {
  for (const e of events) if (e.card) e.card._new = true;
}
function clearMarks(s) { for (const p of s.players) { for (const c of [...p.numbers, ...p.mods]) delete c._new; if (p.shield) delete p.shield._new; } }

async function advance() {
  const tok = ++G.token, g = G, D = pace();
  const alive = () => G === g && g.token === tok;
  for (;;) {
    const s = g.s;
    if (screen === 'table') render();
    if (s.phase === 'turn') {
      const p = s.players[s.current];
      if (p.human) { render(); return; }
      g.msg = `${p.name} is deciding.`; render();
      await wait(D.think); if (!alive()) return;
      clearMarks(s);
      if (canBank(s) && decide(s, p.id) === 'bank') { bank(s); g.msg = ui.describe(s, s.events); }
      else hit(s, { play: false });
    } else if (s.phase === 'busy') {
      await wait(D.step); if (!alive()) return;
      clearMarks(s); step(s); mark(s.events);
      g.msg = ui.describe(s, s.events) || g.msg;
    } else if (s.phase === 'target') {
      const by = s.players[s.pending.by];
      if (by.human) { g.target = s.pending; g.msg = `${by.name} drew ${ui.cardName(s.pending.card)}. Pick a player.`; render(); return; }
      g.msg = `${by.name} drew ${ui.cardName(s.pending.card)} and is choosing.`; render();
      await wait(D.think); if (!alive()) return;
      chooseTarget(s, aiTarget(s, by.id, s.pending.card), { play: false });
      mark(s.events); g.msg = ui.describe(s, s.events);
    } else { // roundEnd or gameEnd
      render();
      await wait(Math.max(D.step * 2, 0)); if (!alive()) return;
      await endRound();
      return;
    }
  }
}

async function endRound() {
  const s = G.s, humans = s.players.filter(p => p.human);
  G.rounds++; for (const h of humans) G.points[h.name] = (G.points[h.name] || 0) + h.roundScore;
  G.allCalls.push(...G.roundCalls);
  if (s.phase === 'gameEnd') {
    stats = { ...stats };
    for (const h of humans) {
      const old = stats[h.name] || store.EMPTY_STATS, mine = G.allCalls.filter(c => c.name === h.name);
      stats[h.name] = { games: old.games + 1, wins: old.wins + (s.winner === h.id ? 1 : 0), rounds: old.rounds + G.rounds, points: old.points + G.points[h.name],
        calls: old.calls + mine.length, matched: old.matched + mine.filter(c => c.action === c.rec).length, last: Date.now() };
    }
    await store.putStats(stats);
    wake(false);
    screen = 'game-over';
  } else screen = 'round';
  render(); window.scrollTo(0, 0);
}

function myCall(action) {
  const s = G.s, me = s.players[s.current];
  if (me.numbers.length + me.mods.length === 0) return;      // forced first card is not a choice
  const b = bustChance(s, me.id), e = hitEV(s, me.id);
  G.roundCalls.push({ name: me.name, round: s.round, action, risk: b.p, rec: recommend(s, me.id), ev: e.ev, bank: e.bank });
}

// ---------- clicks
const acts = {
  hit() { const s = G?.s; if (!s || s.phase !== 'turn' || !s.players[s.current].human) return; myCall('hit'); clearMarks(s); G.msg = ''; hit(s, { play: false }); advance(); },
  bank() { const s = G?.s; if (!s || !canBank(s) || !s.players[s.current].human) return; myCall('bank'); clearMarks(s); bank(s); G.msg = ui.describe(s, s.events); advance(); },
  target(el) { const s = G.s; G.target = null; clearMarks(s); chooseTarget(s, +el.dataset.pid, { play: false }); mark(s.events); G.msg = ui.describe(s, s.events); advance(); },
  deal() { screen = 'table'; render(); advance(); },
  async 'toggle-odds'() {
    const s = G.s, p = s.players[s.current];
    if (s.phase !== 'turn' || !p.human) return;
    settings.oddsByName[p.name] = !oddsFor(p.name); render();
    await store.putSettings(settings);
  },
  quit(el) {
    if (!quitArmed) { quitArmed = true; el.textContent = 'Tap again to quit'; setTimeout(() => { quitArmed = false; if (el.isConnected) el.textContent = 'Quit'; }, 3000); return; }
    quitArmed = false; G.token++; G = null; wake(false); screen = 'setup'; render();
  },
  'next-round'() { nextRound(G.s, { play: false }); G.msg = ''; G.roundCalls = []; screen = 'table'; render(); advance(); },
  'play-again'() { startGame(); },
  home() { G = null; wake(false); screen = 'setup'; render(); },
  stats() { returnTo = screen === 'game-over' ? 'game-over' : 'setup'; screen = 'stats'; render(); },
  back() { screen = returnTo === 'game-over' && G ? 'game-over' : 'setup'; returnTo = 'setup'; render(); },
  start() {
    draft.target = Math.min(999, Math.max(10, Math.round(+document.getElementById('target').value) || 150));
    const problem = nameProblem();
    if (problem) return say(problem);
    startGame();
  },
  'edit-decks'() { deckForm = { id: null, name: '', cfg: structuredClone(DEFAULT_DECK) }; deckMsg = ''; screen = 'decks'; render(); },
  'edit-deck'(el) { const d = decks.find(x => x.id === el.dataset.id); deckForm = { id: d.id, name: d.name, cfg: structuredClone(d.cfg) }; deckMsg = ''; render(); },
  async 'delete-deck'(el) { await store.deleteDeck(el.dataset.id); decks = await store.listDecks(); if (draft.deckId === el.dataset.id) draft.deckId = 'default'; render(); },
  async 'save-deck'() {
    const f = readDeckForm();
    const problem = !f.name.trim() ? 'Give the deck a name.' : validateDeck(f.cfg);
    if (problem) { deckMsg = problem; render(); return; }
    const id = deckForm.id || 'd' + Date.now();
    await store.putDeck({ id, name: f.name.trim(), cfg: f.cfg });
    decks = await store.listDecks(); draft.deckId = id;
    deckForm = { id: null, name: '', cfg: structuredClone(DEFAULT_DECK) }; deckMsg = ''; flash = 'Deck saved.'; render();
    setTimeout(() => { flash = ''; if (screen === 'decks') render(); }, 2500);
  },
  async 'save-setup'() {
    const name = (document.getElementById('setup-name').value || '').trim();
    if (!name) return say('Type a name for this setup first.');
    draft.target = Math.min(999, Math.max(10, Math.round(+document.getElementById('target').value) || 150));
    await store.putSetup({ name, humans: draft.humans.map(x => x.trim()), n: draft.n, styles: draft.styles.slice(), target: draft.target, deckId: draft.deckId });
    setups = await store.listSetups(); draft.setupName = ''; say('Setup saved.');
  },
  'load-setup'(el) {
    const x = setups.find(v => v.name === el.dataset.name); if (!x) return;
    draft = { ...draft, humans: x.humans.slice(), n: x.n, styles: x.styles.slice(), target: x.target, deckId: allDecks().some(d => d.id === x.deckId) ? x.deckId : 'default', setupName: x.name };
    fitSeats(); render();
  },
  async 'delete-setup'(el) { await store.deleteSetup(el.dataset.name); setups = await store.listSetups(); render(); },
  reload() { location.reload(); },
};
function readDeckForm() {
  const v = id => document.getElementById(id).value;
  const n = id => (v(id) === '' ? NaN : Number(v(id)));
  return {
    name: v('d-name'),
    cfg: { min: n('d-min'), max: n('d-max'), copies: v('d-copies') === 'value' ? 'value' : Number(v('d-copies')), setSize: n('d-setsize'),
      mods: { a2: n('d-a2'), a4: n('d-a4'), a6: n('d-a6'), x2: n('d-x2') }, acts: { lock: n('d-lock'), triple: n('d-triple'), shield: n('d-shield') } },
  };
}

app.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled && acts[el.dataset.act]) acts[el.dataset.act](el);
});
document.getElementById('update').addEventListener('click', e => { if (e.target.closest('[data-act="reload"]')) location.reload(); });
app.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'n-humans') { setHumans(+t.value); render(); }
  else if (t.id === 'n-players') { draft.n = +t.value; render(); }
  else if (t.dataset.playerStyle !== undefined) { draft.styles[+t.dataset.playerStyle] = t.value; render(); }
  else if (t.id === 'deck') { draft.deckId = t.value; render(); }
  else if (t.id === 'theme') { settings.theme = t.value; applyTheme(); await store.putSettings(settings); }
  else if (t.id === 'speed') { settings.speed = t.value; await store.putSettings(settings); }
  else if (t.id === 'odds-default') { settings.odds = t.value === 'on'; await store.putSettings(settings); }
});
app.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'target') draft.target = +t.value;
  else if (t.id && t.id.startsWith('human-')) draft.humans[+t.id.slice(6)] = t.value;
  else if (t.id === 'setup-name') draft.setupName = t.value;
  else if (t.id && t.id.startsWith('d-') && t.id !== 'd-name') {
    const f = readDeckForm(), sum = document.getElementById('d-summary');
    if (sum) sum.textContent = validateDeck(f.cfg) || ui.deckSummary(f.cfg);
  }
});

// ---------- start
async function boot() {
  document.getElementById('defs').innerHTML = patternDefs();
  try {
    [settings, stats, decks, setups] = await Promise.all([store.getSettings(), store.getStats(), store.listDecks(), store.listSetups()]);
  } catch {
    settings = { ...store.DEFAULT_SETTINGS, oddsByName: { ...store.DEFAULT_SETTINGS.oddsByName }, humans: store.DEFAULT_HUMANS.slice() }; stats = {};
    flash = 'Saving is not available in this browser, so setups and stats will not be kept.';
  }
  store.keepStorage();
  if (settings.draft && settings.draft.styles) draft = { ...draft, ...settings.draft, setupName: '' };
  if (!Array.isArray(draft.humans) || !draft.humans.length || draft.humans.length > 4) draft.humans = ['Oscar'];
  draft.humans = draft.humans.map(String); fitSeats();
  if (!allDecks().some(d => d.id === draft.deckId)) draft.deckId = 'default';
  applyTheme();
  render();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) document.getElementById('update').hidden = false; });
      });
    }).catch(() => {});
  }
}
boot();
