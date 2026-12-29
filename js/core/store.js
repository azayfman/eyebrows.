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
    } catch {
      /* storage blocked */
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
// IndexedDB: cases (one record each) and evidence files.
let dbp;
function db() {
  return (dbp ||= new Promise((res, rej) => {
    const q = indexedDB.open('highbrow', 1);
    q.onupgradeneeded = () => {
      q.result.createObjectStore('cases', { keyPath: 'id' });
      q.result.createObjectStore('files', { keyPath: 'id' });
    };
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  }));
}
const run = (st, mode, f) =>
  db().then(
    d =>
      new Promise((res, rej) => {
        const t = d.transaction(st, mode),
          q = f(t.objectStore(st));
        t.oncomplete = () => res(q?.result);
        t.onerror = () => rej(t.error);
      }),
  );
export const idb = {
  all: s => run(s, 'readonly', o => o.getAll()),
  get: (s, id) => run(s, 'readonly', o => o.get(id)),
  put: (s, v) => run(s, 'readwrite', o => o.put(v)),
  del: (s, id) => run(s, 'readwrite', o => o.delete(id)),
};
