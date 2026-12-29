const P = 'hb.';
export const get = (k, d) => {
  try {
    const v = localStorage.getItem(P + k);
    return v == null ? d : JSON.parse(v);
  } catch {
    return d;
  }
};
export const put = (k, v) => {
  try {
    v === undefined ? localStorage.removeItem(P + k) : localStorage.setItem(P + k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
export const secret = {
  get(k) {
    try {
      return sessionStorage.getItem(P + 'key.' + k) || localStorage.getItem(P + 'key.' + k) || '';
    } catch {
      return '';
    }
  },
  set(k, v, keep) {
    try {
      sessionStorage.removeItem(P + 'key.' + k);
      localStorage.removeItem(P + 'key.' + k);
      if (v) (keep ? localStorage : sessionStorage).setItem(P + 'key.' + k, v);
      return true;
    } catch {
      return !v; // storage blocked
    }
  },
  kept(k) {
    try {
      return !!localStorage.getItem(P + 'key.' + k);
    } catch {
      return false;
    }
  },
};
/** Asks the browser not to clear this site's data when space runs low. Asked once, after the first save. */
let asked;
export const persist = () =>
  (asked ||= (async () => {
    try {
      return (await navigator.storage.persisted()) || (await navigator.storage.persist());
    } catch {
      return false;
    }
  })());
// IndexedDB: cases (one record each) and evidence files.
let dbp;
function db() {
  return (dbp ||= new Promise((res, rej) => {
    const q = indexedDB.open('highbrow', 1);
    q.onupgradeneeded = () => {
      q.result.createObjectStore('cases', { keyPath: 'id' });
      q.result.createObjectStore('files', { keyPath: 'id' });
    };
    q.onsuccess = () => {
      const d = q.result;
      d.onversionchange = d.onclose = () => {
        d.close();
        dbp = null;
      };
      res(d);
    };
    q.onerror = () => rej(q.error);
  }).catch(e => {
    dbp = null; // try again next time
    throw e;
  }));
}
/** f gets the store and may return a request (its result is returned) or an object { out } filled in later. */
const run = async (st, mode, f) => {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(st, mode);
    let q;
    t.oncomplete = () => res(q && 'out' in q ? q.out : q?.result);
    // a full disk ends in "abort" without "error", so both have to be heard
    t.onerror = t.onabort = () => rej(t.error || new DOMException('The browser stopped the save', 'AbortError'));
    q = f(t.objectStore(st));
  });
};
export const idb = {
  all: s => run(s, 'readonly', o => o.getAll()),
  get: (s, id) => run(s, 'readonly', o => o.get(id)),
  put: (s, v) => run(s, 'readwrite', o => o.put(v)),
  del: (s, id) => run(s, 'readwrite', o => o.delete(id)),
  /** Reads a record and writes f(record) back with nothing able to get in between. */
  change: (s, id, f) =>
    run(s, 'readwrite', o => {
      const box = { out: undefined },
        q = o.get(id);
      q.onsuccess = () => {
        box.out = f(q.result);
        if (box.out) o.put(box.out);
      };
      return box;
    }),
};
/** A sentence for a failed save. */
export const saveError = e =>
  e?.name === 'QuotaExceededError' || /quota|full/i.test(e?.message || '')
    ? 'This browser has no room left. Delete old cases or evidence, or free up space on the device.'
    : 'This browser would not save it' + (e?.message ? ` (${e.message.slice(0, 120)})` : '') + '.';
