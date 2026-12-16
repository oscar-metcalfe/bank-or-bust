// Everything the app keeps lives in IndexedDB on this phone. Nothing is sent anywhere.
// The database is separate from the offline file cache, so an app update never touches it.
// To change the shape later: bump DB_VERSION and add a step to migrate().
const DB_NAME = 'bank-or-bust';
const DB_VERSION = 2;

export const DEFAULT_HUMANS = ['Oscar', 'Val'];
export const DEFAULT_SETTINGS = { theme: 'system', speed: 'normal', odds: true, oddsByName: { Oscar: true, Val: true }, humans: DEFAULT_HUMANS, draft: null };
export const EMPTY_STATS = { games: 0, wins: 0, rounds: 0, points: 0, calls: 0, matched: 0, last: null };

// Version 1 kept one flat stats record (it was always one person, now Oscar), one odds switch,
// and setups and a draft without human names. These pure steps turn them into the version 2 shape.
export function upgradeStats(v) {
  if (v && v.byName) return v;
  if (v && typeof v.games === 'number') return { v: 2, byName: { Oscar: { ...EMPTY_STATS, ...v } } };
  return { v: 2, byName: {} };
}
export function upgradeSettings(v) {
  if (!v) return v;
  const on = v.odds !== false;
  return { ...v, oddsByName: v.oddsByName || { Oscar: on, Val: on }, humans: v.humans || DEFAULT_HUMANS.slice(),
    draft: v.draft ? { ...v.draft, humans: v.draft.humans || ['Oscar'] } : null };
}
export const upgradeSetup = x => ({ ...x, humans: x.humans || ['Oscar'] });

function migrate(db, oldVersion, tx) {
  if (oldVersion < 1) {
    db.createObjectStore('kv');
    db.createObjectStore('decks', { keyPath: 'id' });
    db.createObjectStore('setups', { keyPath: 'name' });
  }
  if (oldVersion < 2) {                       // runs inside the upgrade transaction; nothing is deleted
    const kv = tx.objectStore('kv');
    kv.get('stats').onsuccess = e => { if (e.target.result) kv.put(upgradeStats(e.target.result), 'stats'); };
    kv.get('settings').onsuccess = e => { if (e.target.result) kv.put(upgradeSettings(e.target.result), 'settings'); };
    tx.objectStore('setups').openCursor().onsuccess = e => { const c = e.target.result; if (c) { c.update(upgradeSetup(c.value)); c.continue(); } };
  }
  // if (oldVersion < 3) { ... }   keep every earlier step, never delete a store
}

let dbp;
function open() {
  dbp ||= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = e => migrate(r.result, e.oldVersion, r.transaction);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => resolve(out && 'result' in out ? out.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
const get = (store, key) => tx(store, 'readonly', s => s.get(key));
const all = store => tx(store, 'readonly', s => s.getAll());
const put = (store, val, key) => tx(store, 'readwrite', s => s.put(val, key));
const del = (store, key) => tx(store, 'readwrite', s => s.delete(key));

export async function keepStorage() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch { /* optional */ }
}
export const getSettings = async () => {
  const v = { ...DEFAULT_SETTINGS, ...upgradeSettings(await get('kv', 'settings')) };
  v.oddsByName = { ...v.oddsByName }; v.humans = v.humans.slice();
  return v;
};
export const putSettings = v => put('kv', v, 'settings');
// Stats are kept per player name: { Oscar: { games, wins, ... }, Val: { ... } }
export const getStats = async () => {
  const by = upgradeStats(await get('kv', 'stats')).byName, out = {};
  for (const k of Object.keys(by)) out[k] = { ...EMPTY_STATS, ...by[k] };
  return out;
};
export const putStats = byName => put('kv', { v: 2, byName }, 'stats');
export const listDecks = async () => (await all('decks')).sort((a, b) => a.name.localeCompare(b.name));
export const putDeck = d => put('decks', d);
export const deleteDeck = id => del('decks', id);
export const listSetups = async () => (await all('setups')).map(upgradeSetup).sort((a, b) => a.name.localeCompare(b.name));
export const putSetup = x => put('setups', x);
export const deleteSetup = name => del('setups', name);
