/* Tiny IndexedDB key-value wrapper. All data stays on the device. */
const DB = (() => {
  const NAME = 'myday-db', VERSION = 1, STORE = 'data';
  let dbPromise;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function tx(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      let result;
      if (req) req.onsuccess = () => { result = req.result; };
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }

  return {
    async get(key) { const row = await tx('readonly', s => s.get(key)); return row ? row.value : undefined; },
    set(key, value) { return tx('readwrite', s => s.put({ key, value })); },
    async all() {
      const rows = await tx('readonly', s => s.getAll());
      const out = {};
      (rows || []).forEach(r => { out[r.key] = r.value; });
      return out;
    },
    clear() { return tx('readwrite', s => s.clear()); }
  };
})();
