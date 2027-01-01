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
/** Everything that was stored with put(), by name. */
export const everything = () => {
  try {
    return Object.fromEntries(
      Object.keys(localStorage)
        .filter(k => k.startsWith(P))
        .map(k => [k.slice(P.length), get(k.slice(P.length))])
        .filter(x => x[1] !== undefined),
    );
  } catch {
    return {}; // storage blocked
  }
};
/* Keys. Three places: this tab only (sessionStorage), kept openly (localStorage), or kept behind a passphrase ("vault").
   Openly kept keys can be read by any other page on the same web address, and every GitHub Pages site of one account shares its
   address, so Settings recommends the passphrase. */
const KEYS = ['claude', 'shodan', 'relay'];
const box = f => {
  try {
    return f();
  } catch {
    return null; // storage blocked
  }
};
export const secret = {
  get: k => box(() => sessionStorage.getItem(P + 'key.' + k) || localStorage.getItem(P + 'key.' + k)) || '',
  /** Returns false when the browser refused to store it. */
  set: (k, v, keep) =>
    box(() => {
      sessionStorage.removeItem(P + 'key.' + k);
      localStorage.removeItem(P + 'key.' + k);
      if (v) (keep ? localStorage : sessionStorage).setItem(P + 'key.' + k, v);
      return true;
    }) ?? !v,
  kept: k => !!box(() => localStorage.getItem(P + 'key.' + k)),
  anyKept: () => KEYS.some(k => secret.kept(k)),
  /** The keys in use now, by name. */
  all: () => Object.fromEntries(KEYS.map(k => [k, secret.get(k)]).filter(x => x[1])),
};
const b64 = {
  to: b => btoa(String.fromCharCode(...new Uint8Array(b))),
  from: s => Uint8Array.from(atob(s), c => c.charCodeAt(0)),
};
const keyFrom = async (pass, salt) =>
  crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
/** Something locked with a passphrase, as plain text parts: { salt, iv, data }. */
export async function lock(x, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12)),
    data = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      await keyFrom(pass, salt),
      new TextEncoder().encode(JSON.stringify(x)),
    );
  return { salt: b64.to(salt), iv: b64.to(iv), data: b64.to(data) };
}
/** What was locked, or null when the passphrase does not fit. */
export async function unlock(v, pass) {
  try {
    const raw = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64.from(v.iv) },
      await keyFrom(pass, b64.from(v.salt)),
      b64.from(v.data),
    );
    return JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return null;
  }
}
export const vault = {
  exists: () => !!get('vault'),
  locked: () => vault.exists() && !KEYS.some(k => secret.get(k)),
  /** Encrypts the keys that are in use now and forgets the open copies. Refuses while an older lock is shut: its keys would be lost. */
  async close(pass) {
    if (vault.locked()) return false;
    const keys = secret.all();
    if (!put('vault', await lock(keys, pass))) return false;
    for (const [k, v] of Object.entries(keys)) secret.set(k, v, false);
    return true;
  },
  /** Puts the keys back for this tab. False when the passphrase is wrong. */
  async open(pass) {
    const keys = await unlock(get('vault'), pass);
    if (!keys) return false;
    for (const [k, x] of Object.entries(keys)) if (KEYS.includes(k)) secret.set(k, x, false);
    return true;
  },
  /** Locks them again: this tab forgets the open copies, and so does every other one (see guard). */
  shut() {
    if (!vault.exists()) return false;
    for (const k of KEYS) secret.set(k);
    put('shut', Date.now());
    return true;
  },
  drop: () => put('vault', undefined),
};
/* What a passphrase has opened does not stay open for weeks, as a tab on a phone does: after some hours without a touch it is
   locked again, and a tab that wakes up looks first. */
export const IDLE = 4; // hours
const USED = P + 'used';
let guarding = false;
export function guard(onShut) {
  if (guarding) return;
  guarding = true;
  const used = () => +box(() => sessionStorage.getItem(USED)) || 0,
    touch = () => box(() => sessionStorage.setItem(USED, Date.now())),
    look = () => {
      if (!vault.exists() || vault.locked()) return;
      const at = used(),
        elsewhere = get('shut', 0) > at; // pressed in another tab
      if (at && (elsewhere || Date.now() - at > IDLE * 36e5)) {
        for (const k of KEYS) secret.set(k);
        onShut(elsewhere);
      } else if (!at) touch();
    };
  look();
  let noted = 0;
  const here = () => {
    if (Date.now() - noted < 3e4) return;
    look(); // before the touch counts, or the first one after a week would keep it open
    noted = Date.now();
    touch();
  };
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, here, true);
  addEventListener('hb:keys', touch);
  addEventListener('storage', e => e.key === P + 'shut' && look());
  document.addEventListener('visibilitychange', () => document.hidden || look());
  setInterval(look, 6e4);
}
/** How much this site stores, and whether the browser promised to keep it. */
export async function room() {
  try {
    const { usage, quota } = await navigator.storage.estimate();
    return { usage, quota, kept: await navigator.storage.persisted() };
  } catch {
    return null;
  }
}
/** Asks the browser not to clear this site's data when space runs low. Asked once, after the first save. */
let asked;
export const persist = again =>
  (asked =
    (!again && asked) ||
    (async () => {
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
const run = (st, mode, f) =>
  attempt(st, mode, f).catch(async e => {
    // no room left: the files of the Universe can be fetched again, somebody's work cannot
    if (e?.name !== 'QuotaExceededError' || !(await globalThis.caches?.delete('highbrow-universe-1').catch(() => false))) throw e;
    return attempt(st, mode, f);
  });
const attempt = async (st, mode, f) => {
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
/* A private window in Safari refuses to store files, but it does store their bytes. */
const whole = v => (v?.bytes ? { ...v, blob: new Blob([v.bytes], { type: v.type || '' }), bytes: undefined } : v);
export const idb = {
  all: async s => (await run(s, 'readonly', o => o.getAll())).map(whole),
  get: async (s, id) => whole(await run(s, 'readonly', o => o.get(id))),
  async put(s, v) {
    try {
      return await run(s, 'readwrite', o => o.put(v));
    } catch (e) {
      if (!(v.blob instanceof Blob) || e?.name === 'QuotaExceededError') throw e;
      const bytes = await v.blob.arrayBuffer();
      return run(s, 'readwrite', o => o.put({ ...v, blob: undefined, bytes }));
    }
  },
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
