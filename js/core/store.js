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
const inTab = k => box(() => sessionStorage.getItem(P + 'key.' + k)) || '',
  inOpen = k => box(() => localStorage.getItem(P + 'key.' + k)) || '';
export const secret = {
  get: k => inTab(k) || inOpen(k),
  /** Returns false when the browser refused to store it. Then everything is as before. */
  set: (k, v, keep) => secret.put({ [k]: v }, keep),
  /**
   * Stores several keys, { name: key or '' }, openly or for this tab: all of them, or none when the browser refuses one. beside: what
   * is kept openly stays there too, and this tab has its own. spare: names whose open copy stays whatever happens, see twins().
   */
  put(keys, keep, { beside = false, spare = [] } = {}) {
    const l = Object.entries(keys).map(([k, v]) => [P + 'key.' + k, v, secret.get(k) === v, k]),
      both = [box(() => localStorage), box(() => sessionStorage)];
    if (!both.every(Boolean)) return l.every(x => !x[1]);
    const was = l.flatMap(([k]) => both.map(s => [s, k, s.getItem(k)])),
      places = n => (keep && !spare.includes(n) ? both : [...both].reverse());
    try {
      for (const [k, v, , n] of l) if (v) places(n)[0].setItem(k, v);
    } catch {
      for (const [s, k, v] of was) box(() => (v === null ? s.removeItem(k) : s.setItem(k, v)));
      return false;
    }
    // the other copy goes only now, when this one is safe
    for (const [k, v, , n] of l) {
      const [to, other] = places(n);
      if (!v) to.removeItem(k);
      if ((!v || !beside) && !spare.includes(n)) other.removeItem(k);
    }
    const own = l.filter(x => !x[2]).map(x => x[3]);
    if (own.length && !unsure()) fromLock(ofLock().filter(k => !own.includes(k)));
    return true;
  },
  kept: k => !!inOpen(k),
  /** The names of which this tab has one key and another one is kept openly, as another tab may have done. */
  twins: () => KEYS.filter(k => inTab(k) && inOpen(k) && inTab(k) !== inOpen(k)),
  anyKept: () => KEYS.some(k => secret.kept(k)),
  /** The keys in use now, by name. */
  all: () => Object.fromEntries(KEYS.map(k => [k, secret.get(k)]).filter(x => x[1])),
};
export const b64 = {
  to(b) {
    const a = new Uint8Array(b),
      step = 24000; // a browser takes no more than some ten thousand at once. A multiple of 3, so that the pieces fit together
    let out = '';
    for (let i = 0; i < a.length; i += step) out += btoa(String.fromCharCode(...a.subarray(i, i + step)));
    return out;
  },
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
/* Which lock the keys of this tab belong to, and which of them are from it. Another tab can have changed them and locked them anew
   since. The others were only meant for this tab, or the browser refused to lock them: they have nothing to do with the lock. */
const FITS = P + 'keylock',
  FROM = P + 'keysof',
  MORE = P + 'keymore', // what a tab wrote before there was the list: one of its keys, whichever, is not in the lock
  mark = v =>
    box(() => {
      if (!v) return sessionStorage.removeItem(FITS);
      sessionStorage.setItem(FITS, v);
      sessionStorage.setItem(USED, Date.now()); // the hours without a touch begin now
    }),
  fits = () => box(() => sessionStorage.getItem(FITS)),
  inUse = () => KEYS.some(k => secret.get(k)),
  fromLock = l =>
    box(() => {
      sessionStorage.removeItem(MORE);
      l ? sessionStorage.setItem(FROM, l.join(' ')) : sessionStorage.removeItem(FROM);
    }),
  /** Whether nobody knows which keys of this tab are in the lock. So it is until it is opened or made anew. */
  unsure = () => !!box(() => fits() && sessionStorage.getItem(FROM) === null && sessionStorage.getItem(MORE)),
  ofLock = () => {
    const l = box(() => sessionStorage.getItem(FROM));
    // a tab from before this was written down has them all from the lock
    return KEYS.filter(k => inTab(k) && (l === null ? fits() : l.split(' ').includes(k)));
  },
  /** This tab forgets what it has from the lock. Says whether there was anything. */
  forgetKeys = () => {
    const l = ofLock();
    for (const k of l) box(() => sessionStorage.removeItem(P + 'key.' + k));
    mark();
    fromLock();
    return l.length > 0;
  },
  /** When another tab has last taken keys away. */
  taken = () => get('keysgone', {}).at,
  /* What other tabs should no longer use: all keys, or only those that they have from the lock that is gone. */
  tellTabs = all => {
    const at = Date.now();
    box(() => sessionStorage.setItem(GONE, at)); // it has done so itself, and what it gets from now on is newer
    put('keysgone', { at, all });
  };
export const vault = {
  exists: () => !!get('vault'),
  /** Whether this tab does not know what is in the lock: nobody has opened it here, or another tab has changed it since. */
  locked: () => vault.exists() && (!inUse() || fits() !== get('vault').iv),
  /**
   * Encrypts the keys that are in use now, or those given, and forgets the open copies. Refuses while an older lock is shut: its keys
   * would be lost. Gives false when it did not work, and then everything is as before. spare: see secret.put().
   */
  async close(pass, keys = secret.all(), { spare = [] } = {}) {
    if (vault.locked()) return false;
    const all = Object.entries(keys).filter(([k, v]) => v && KEYS.includes(k)),
      was = get('vault')?.iv,
      goneAt = taken(),
      before = [...KEYS.map(k => P + 'key.' + k), FROM, MORE].map(k => [k, box(() => sessionStorage.getItem(k))]),
      open = KEYS.map(k => [k, inOpen(k)]);
    // a browser that does not take them could not open the lock either
    if (!all.length || !secret.put(Object.fromEntries(all), false, { beside: true })) return false;
    const made = await lock(Object.fromEntries(all), pass);
    // another tab was faster, or there is no room
    if (get('vault')?.iv !== was || taken() !== goneAt || !put('vault', made)) {
      for (const [k, v] of before) box(() => (v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k)));
      if (was && !vault.exists()) forgetKeys(); // it took the lock away
      if (taken() !== goneAt && get('keysgone').all) for (const k of KEYS) box(() => sessionStorage.removeItem(P + 'key.' + k));
      return false;
    }
    for (const [k, v] of open) {
      if (!all.some(x => x[0] === k)) box(() => sessionStorage.removeItem(P + 'key.' + k));
      // what another tab has put there since is not in the lock
      if (!spare.includes(k) && inOpen(k) === v) box(() => localStorage.removeItem(P + 'key.' + k));
    }
    // another tab may have locked the keys meanwhile, and then this one has forgotten them
    if (!secret.put(Object.fromEntries(all), false, { beside: true })) {
      forgetKeys();
      return true;
    }
    mark(made.iv);
    fromLock(all.map(x => x[0]));
    return true;
  },
  /**
   * Puts the keys back for this tab. False when the passphrase is wrong. A key that this tab has of its own stays, and one of the same
   * name in the lock is only used when which(names) says so. Ends with an error when the browser does not take them, or another tab has
   * taken the lock away meanwhile.
   */
  async open(pass, which) {
    const v = get('vault'),
      keys = await unlock(v, pass);
    if (!keys) return false;
    const from = unsure() ? [] : ofLock(),
      mine = KEYS.filter(k => inTab(k) && !from.includes(k)),
      two = mine.filter(k => keys[k] && keys[k] !== inTab(k)),
      swap = two.length && which ? await which(two) : false,
      now = Object.fromEntries(Object.entries(keys).filter(([k, x]) => KEYS.includes(k) && x && (swap || !two.includes(k))));
    if (!vault.exists()) throw new Error('Another tab has taken the lock away meanwhile, so there is nothing to open.');
    if (get('vault').iv !== v.iv) return vault.open(pass, which); // it has locked others meanwhile
    // another key that is kept openly under one of the names stays: “Keep it” was the answer when these were locked
    const spare = KEYS.filter(k => inOpen(k) && inOpen(k) !== now[k]);
    if (!secret.put(now, false, { spare })) throw new Error('This browser refused to store your keys, so they stay locked.');
    // what this tab had from an older lock and is not in this one was removed in another tab
    for (const k of from) if (!keys[k]) box(() => sessionStorage.removeItem(P + 'key.' + k));
    mark(v.iv);
    fromLock(Object.keys(now));
    return true;
  },
  /** Whether this tab has a key that is not in the lock. It would be gone with the tab. */
  lacks: () => vault.exists() && !vault.locked() && (unsure() || KEYS.some(k => secret.get(k) && !ofLock().includes(k))),
  /** Locks them again: this tab forgets the open copies, and so does every other one (see guard). */
  shut() {
    if (!vault.exists()) return false;
    forgetKeys();
    put('shut', Date.now());
    return true;
  },
  /** The lock goes. Other tabs forget what they have from it: this tab says from now on which keys there are, and where. */
  drop(all = false) {
    const was = vault.exists();
    mark();
    fromLock();
    put('vault', undefined);
    if (was || all) tellTabs(all);
  },
  /** All keys go, in every open tab. */
  clear() {
    secret.put(Object.fromEntries(KEYS.map(k => [k, ''])));
    vault.drop(true);
  },
};
/* Cases and evidence can have a lock of their own (js/core/sealed.js does the work, js/caselock.js asks for the passphrase). What it
   is made of lies here, so that everybody can see at once whether there is one, and in the database beside what it locks: another
   page of the same address may empty this place, and without it nobody could open the cases again. The key lies in this tab only. */
const CASEKEY = P + 'casekey';
let theLock = null, // for browsers that store no settings
  caseKey = box(() => sessionStorage.getItem(CASEKEY)) || ''; // the mark of the lock that it fits, and the key
export const caseLock = {
  ID: '~lock', // its place among the cases
  lock: () => get('caselock') || theLock,
  on: () => !!caseLock.lock(),
  key: () => caseKey.split(' ')[1],
  /** Whether there is a lock and this tab does not have the key to it. */
  shut: () => caseLock.on() && caseKey.split(' ')[0] !== caseLock.lock().mark,
  /** The same, after a look into the database too. A key that is being put away at this moment opens nothing any more. */
  closed: async () => (leaving.size || (await forgetting), await found(), caseLock.shut()),
  /** This tab forgets the key, and so does every other one (see guard). */
  shutAll() {
    put('caseshut', Date.now());
    return forgetCases();
  },
  over: false, // this page has put everything away and is about to start anew
};
/** What this tab remembers of half-written text: of the last second, and of forms. It is about cases, so it is locked with them. */
export const TYPED = [P + 'draft', P + 'drafts'];
export function setLock(l) {
  theLock = l || null;
  return put('caselock', l);
}
export function holdKey(mark, k) {
  caseKey = k ? `${mark} ${k}` : '';
  box(() => {
    if (!k) return sessionStorage.removeItem(CASEKEY);
    sessionStorage.setItem(CASEKEY, caseKey);
    sessionStorage.setItem(USED, Date.now()); // the hours without a touch begin now
  });
}
/** Whoever has cases in memory adds a function here that saves them. It gives false when that failed. */
export const leaving = new Set();
/* A case that is on the screen or in memory would still be there, so the page starts anew. */
let forgetting;
const forgetCases = () =>
  (forgetting ||= (async () => {
    if (caseLock.key()) {
      // what was changed in the last second is saved first, as long as that does not hang
      await Promise.race([Promise.allSettled([...leaving].map(f => f())), new Promise(r => setTimeout(r, 5000))]);
      await import('./sealed.js').then(S => S.stow()).catch(console.error);
      for (const k of TYPED) box(() => sessionStorage.removeItem(k));
      caseLock.over = leaving.size > 0;
    }
    holdKey();
    if (!leaving.size) return;
    location.reload();
    // a browser may drop the reload when the address changes right after it
    addEventListener('hashchange', () => location.reload());
  })().finally(() => (forgetting = null)));
/** Waits until the cases are open: asks for the passphrase if they are locked. Ends with an error when the reader does not open them. */
export const casesOpen = async () => {
  if (await caseLock.closed()) await (await import('../caselock.js')).ask();
};
export class Locked extends Error {
  constructor(words = 'Your cases are locked.') {
    super(words);
    this.name = 'Locked';
  }
}
/* What a passphrase has opened does not stay open for weeks, as a tab on a phone does: after some hours without a touch it is
   locked again, and a tab that wakes up looks first. */
export const IDLE = 4; // hours
const USED = P + 'used',
  GONE = P + 'gone'; // the last time that keys were taken away which this tab knows of
let guarding = false;
export function guard(onShut) {
  if (guarding) return;
  guarding = true;
  const used = () => +box(() => sessionStorage.getItem(USED)) || 0,
    touch = () => box(() => sessionStorage.setItem(USED, Date.now())),
    gone = () => {
      const { at, all } = get('keysgone', {}),
        seen = +box(() => sessionStorage.getItem(GONE)) || 0;
      if (!(at > seen)) return;
      box(() => sessionStorage.setItem(GONE, at));
      // a tab that is new has nothing to forget
      if (!seen && !used()) return;
      // Kept without a lock since: those are the new ones, and only the copies in this tab are old. What it has of its own stays,
      // unless all keys are to go
      const had = all && KEYS.some(inTab);
      if (all) for (const k of KEYS) box(() => sessionStorage.removeItem(P + 'key.' + k));
      const own = unsure(); // then they may be its own, and stay
      if (own) {
        mark();
        fromLock();
      }
      if ((!own && forgetKeys()) || had) dispatchEvent(new Event('hb:keys'));
    },
    look = () => {
      gone();
      const keys = vault.exists() && ofLock().length > 0,
        cases = caseLock.on() && !caseLock.shut();
      if (!keys && !cases) return;
      const at = used(),
        late = Date.now() - at > IDLE * 36e5;
      if (!at) return touch();
      if (keys && (late || get('shut', 0) > at) && forgetKeys()) onShut(!late);
      if (!cases) return;
      // pressed in another tab, or a long sleep
      if (late || get('caseshut', 0) > at) forgetCases();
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
  addEventListener('storage', e => {
    if ([P + 'shut', P + 'caseshut', P + 'keysgone'].includes(e.key)) look();
    // locked in another tab: what this one shows was open until now
    if (e.key === P + 'caselock' && e.newValue && !e.oldValue && caseLock.shut()) forgetCases();
    if (e.key === P + 'caselock' && !e.newValue) lockGone().catch(console.error);
  });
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
/**
 * st: the store, or several of them. f gets the first one and the transaction, and may return a request (its result is returned) or an
 * object { out } filled in later.
 */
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
    q = f(t.objectStore([st].flat()[0]), t);
  });
};
/* A private window in Safari refuses to store files, but it does store their bytes. */
const whole = v => (v?.bytes ? { ...v, blob: new Blob([v.bytes], { type: v.type || '' }), bytes: undefined } : v);
/** Writes a record the way f(store, record, transaction) does, and if the browser takes no files, once more with the bytes of its file. */
async function stow(s, v, f) {
  try {
    return await run(s, 'readwrite', (o, t) => f(o, v, t));
  } catch (e) {
    const k = ['blob', 'body'].find(k => v[k] instanceof Blob);
    if (!k || e?.name === 'QuotaExceededError') throw e;
    const bytes = await v[k].arrayBuffer();
    return run(s, 'readwrite', (o, t) => f(o, k === 'blob' ? { ...v, blob: undefined, bytes } : { ...v, body: bytes }, t));
  }
}
const unchanged = (a, b) =>
  !a || !b ? !a === !b : a.iv || b.iv ? a.iv === b.iv : ['rev', 'saved', 'note', 'dropped'].every(k => a[k] === b[k]);
const notLock = l => l.filter(x => (x.id ?? x) !== caseLock.ID);
/** The records as they lie in the database, sealed or not. Only js/core/sealed.js works with these. */
export const raw = {
  get: async (s, id) => whole(await run(s, 'readonly', o => o.get(id))),
  all: async s => notLock(await run(s, 'readonly', o => o.getAll())),
  keys: async s => notLock(await run(s, 'readonly', o => o.getAllKeys())),
  put: (s, v) => stow(s, v, (o, v) => o.put(v)),
  /** False when there is one with this number already. */
  add: (s, v) =>
    run(s, 'readwrite', o => o.add(v)).then(
      () => true,
      () => false,
    ),
  del: (s, id) => run(s, 'readwrite', o => o.delete(id)),
  /**
   * Writes v in the place of was, or of anything when was is 'any'. False when what is there has changed. A sealed record is only written
   * while the lock is in the database, and unlock() takes that away only when nothing sealed is left, or a tab that was slow could leave
   * something behind that nobody can open any more.
   */
  swap: (s, was, v) =>
    stow(v.iv ? [s, 'cases'] : s, v, (o, v, t) => {
      const box = { out: false },
        write = () => {
          const q = o.get(v.id);
          q.onsuccess = () => {
            box.out = was === 'any' || unchanged(was, q.result);
            if (box.out) o.put(v);
          };
        };
      if (v.iv) {
        const l = t.objectStore('cases').get(caseLock.ID);
        l.onsuccess = () => l.result && !l.result.lock.off && write();
      } else write();
      return box;
    }),
  /** Takes the lock out of the database. False when something sealed is left. */
  unlock: () =>
    run(['cases', 'files'], 'readwrite', (o, t) => {
      const box = { out: false },
        cases = o.getAll(),
        files = t.objectStore('files').getAll();
      files.onsuccess = () => {
        box.out = ![...cases.result, ...files.result].some(x => x.iv);
        if (box.out) o.delete(caseLock.ID);
      };
      return box;
    }),
};
let looked;
/** Whether the database knows of a lock that the settings of this browser have lost. Looked up once. */
const found = () =>
  (looked ||= raw.get('cases', caseLock.ID).then(
    r => r?.lock && JSON.stringify(r.lock) !== JSON.stringify(get('caselock')) && setLock(r.lock),
    () => (looked = null),
  ));
/* The lock is gone from the settings: taken off in another tab, or another page of this address deleted it. The database knows. */
const lockGone = async () => {
  const r = await raw.get('cases', caseLock.ID);
  if (r?.lock) return setLock(r.lock);
  theLock = null; // or this tab would go on locking what it writes
  holdKey();
  dispatchEvent(new Event('hb:cases'));
};
/** What opens and closes the records, when cases are locked and this tab has the key. Nothing when there is no lock. */
async function sealing() {
  if (await caseLock.closed()) throw new Locked();
  return caseLock.on() ? import('./sealed.js') : null;
}
/** Sealed records that turned out to be damaged, as "store id". */
export const damaged = new Set();
async function read(s, l, bare) {
  const S = await sealing();
  if (S) return S.all(s, l, bare);
  if (l.some(x => x.iv)) throw new Locked(); // being locked in another tab at this moment
  return l.map(whole);
}
export const idb = {
  all: async s => read(s, await raw.all(s)),
  /** The evidence of one case. */
  files: async id =>
    read(
      'files',
      (await raw.all('files')).filter(f => f.case === id),
    ),
  /** What is known about all evidence, without the files themselves if they would have to be opened first. */
  list: async () => read('files', await raw.all('files'), true),
  async get(s, id) {
    const r = await raw.get(s, id);
    if (!r?.iv) return (await sealing(), r);
    const S = await sealing();
    if (!S) throw new Locked(); // as above
    return S.one(s, r);
  },
  async put(s, v) {
    const S = await sealing();
    return S ? S.write(s, v) : raw.put(s, v);
  },
  async del(s, id) {
    await sealing();
    return raw.del(s, id);
  },
  /** Reads a record and writes f(record) back with nothing able to get in between. */
  async change(s, id, f) {
    const S = await sealing();
    if (S) return S.change(s, id, f);
    return run(s, 'readwrite', o => {
      const box = { out: undefined },
        q = o.get(id);
      q.onsuccess = () => {
        if (q.result?.iv) return o.transaction.abort(); // as above
        box.out = f(q.result);
        if (box.out) o.put(box.out);
      };
      return box;
    });
  },
};
/** A sentence for a failed save. */
export const saveError = e =>
  e?.name === 'Locked'
    ? 'Your cases are locked.'
    : e?.name === 'QuotaExceededError' || /quota|full/i.test(e?.message || '')
      ? 'This browser has no room left. Delete old cases or evidence, or free up space on the device.'
      : 'This browser would not save it' + (e?.message ? ` (${e.message.slice(0, 120)})` : '') + '.';
