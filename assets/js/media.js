/* ==========================================================================
   SageAI — generated media store (IndexedDB). Images and video stay local.
   ========================================================================== */

const DB_NAME = 'sage-media-v1';
const DB_VERSION = 1;
const STORE = 'media';

let dbPromise = null;
const memory = [];

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('owner', 'owner', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open media store'));
  }).catch((err) => {
    console.warn('[sage] media store unavailable, using memory', err);
    return null;
  });
  return dbPromise;
}

async function tx(mode, run) {
  const db = await openDb();
  if (!db) return run(null);
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const store = transaction.objectStore(STORE);
    let result;
    try {
      result = run(store);
    } catch (err) {
      reject(err);
      return;
    }
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function saveMedia(item) {
  const db = await openDb();
  const record = { ...item, createdAt: item.createdAt || Date.now() };
  if (!db) {
    memory.unshift(record);
    return record;
  }
  await tx('readwrite', (store) => store.put(record));
  return record;
}

export async function listMedia(owner = 'guest') {
  const db = await openDb();
  if (!db) return memory.filter((i) => i.owner === owner).sort((a, b) => b.createdAt - a.createdAt);
  return new Promise((resolve) => {
    db.transaction(STORE, 'readonly').objectStore(STORE).getAll().onsuccess = (event) => {
      const all = event.target.result || [];
      resolve(all.filter((i) => i.owner === owner).sort((a, b) => b.createdAt - a.createdAt));
    };
  });
}

export async function removeMedia(id) {
  const db = await openDb();
  if (!db) {
    const idx = memory.findIndex((i) => i.id === id);
    if (idx >= 0) memory.splice(idx, 1);
    return;
  }
  await tx('readwrite', (store) => store.delete(id));
}

export async function clearMedia(owner) {
  const db = await openDb();
  if (!db) {
    for (let i = memory.length - 1; i >= 0; i -= 1) if (memory[i].owner === owner) memory.splice(i, 1);
    return;
  }
  const items = await listMedia(owner);
  await tx('readwrite', (store) => {
    items.forEach((item) => store.delete(item.id));
  });
}

export async function countMedia(owner) {
  return (await listMedia(owner)).length;
}
