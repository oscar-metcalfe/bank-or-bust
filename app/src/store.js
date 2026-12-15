// Everything the app keeps lives in IndexedDB on this phone. Nothing is sent anywhere.
// The database is separate from the offline file cache, so an app update never touches it.
// To change the shape later: bump DB_VERSION and add a step to migrate().
const DB_NAME = 'bank-or-bust';
const DB_VERSION = 1;

export const DEFAULT_SETTINGS = { theme: 'system', speed: 'normal', odds: true, draft: null };
export const EMPTY_STATS = { games: 0, wins: 0, rounds: 0, points: 0, calls: 0, matched: 0, last: null };

function migrate(db, oldVersion) {
  if (oldVersion < 1) {
    db.createObjectStore('kv');
    db.createObjectStore('decks', { keyPath: 'id' });
    db.createObjectStore('setups', { keyPath: 'name' });
  }
  // if (oldVersion < 2) { ... }   keep every earlier step, never delete a store
}

let dbp;
function open() {
  dbp ||= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = e => migrate(r.result, e.oldVersion);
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
export const getSettings = async () => ({ ...DEFAULT_SETTINGS, ...(await get('kv', 'settings')) });
export const putSettings = v => put('kv', v, 'settings');
export const getStats = async () => ({ ...EMPTY_STATS, ...(await get('kv', 'stats')) });
export const putStats = v => put('kv', v, 'stats');
export const listDecks = async () => (await all('decks')).sort((a, b) => a.name.localeCompare(b.name));
export const putDeck = d => put('decks', d);
export const deleteDeck = id => del('decks', id);
export const listSetups = async () => (await all('setups')).sort((a, b) => a.name.localeCompare(b.name));
export const putSetup = x => put('setups', x);
export const deleteSetup = name => del('setups', name);
