// The lock on cases and evidence. While it is on, only sealed records get into the database: js/core/store.js asks here, and
// everybody else reads and writes plain ones as before. The key is made once and never changes. It lies in the database twice, locked
// with the passphrase and with a spare code that is shown once, and open only in a tab that was given one of the two.
import { b64, caseLock, damaged, TYPED, holdKey, leaving, lock, Locked, put, raw, setLock, unlock } from './store.js';

const PIECE = 1 << 22, // evidence is sealed 4 MB at a time, so that a long video does not have to fit into memory twice
  IV = 12,
  TAG = 16,
  text = new TextEncoder(),
  STORES = ['cases', 'files'];

let held = {}; // the key as text, and ready for use
const key = async () => {
  const k = caseLock.key();
  if (held.k !== k) held = { k, ready: crypto.subtle.importKey('raw', b64.from(k), 'AES-GCM', false, ['encrypt', 'decrypt']) };
  return held.ready;
};
/* about: what the piece belongs to. It is not stored with it, but must be the same when it is opened, so that no piece can be passed
   off as another. */
const seal = async (bytes, about) => {
  const iv = crypto.getRandomValues(new Uint8Array(IV));
  return [iv, await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(about) }, await key(), bytes)];
};
const unseal = async (iv, bytes, about) =>
  crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: text.encode(about) }, await key(), bytes);

async function sealFile(blob, id) {
  const n = Math.ceil(blob.size / PIECE),
    out = [];
  for (let i = 0; i < n; i++)
    out.push(...(await seal(await blob.slice(i * PIECE, (i + 1) * PIECE).arrayBuffer(), `file ${id} ${i} ${n}`)));
  return new Blob(out);
}
async function openFile(body, id, type) {
  const b = body instanceof Blob ? body : new Blob([body]),
    step = IV + PIECE + TAG,
    n = Math.ceil(b.size / step),
    out = [];
  for (let i = 0; i < n; i++) {
    const x = await b.slice(i * step, (i + 1) * step).arrayBuffer();
    out.push(await unseal(new Uint8Array(x, 0, IV), new Uint8Array(x, IV), `file ${id} ${i} ${n}`));
  }
  return new Blob(out, { type: type || '' });
}
/** A record as it goes into the database: its number, for evidence that of its case, and the rest sealed. */
async function close(s, whole) {
  if (!caseLock.on() || caseLock.lock().off) return whole; // the lock is being taken off
  const { blob, ...v } = whole;
  const [iv, data] = await seal(text.encode(JSON.stringify(v)), `${s} ${v.id}`);
  return {
    id: v.id,
    iv: b64.to(iv),
    data,
    ...(s === 'files' && { case: v.case }),
    ...(blob && { body: await sealFile(blob, v.id) }),
  };
}
/** A plain record. bare: without the file itself. What was not sealed yet is given as it is. */
async function open(s, r, bare) {
  if (!r?.iv) return r;
  const v = JSON.parse(new TextDecoder().decode(await unseal(b64.from(r.iv), r.data, `${s} ${r.id}`)));
  return r.body && !bare ? { ...v, blob: await fileOf(r, v.type) } : v;
}
/* The files of the case one works on are opened once, not each time its list is drawn. */
const opened = new Map();
function fileOf(r, type) {
  const had = opened.get(r.id);
  if (had?.iv === r.iv) return had.blob;
  if (had || [...opened.values()][0]?.of !== r.case) opened.clear();
  const blob = openFile(r.body, r.id, type);
  opened.set(r.id, { iv: r.iv, of: r.case, blob });
  blob.catch(() => opened.delete(r.id));
  return blob;
}
/** The records that can be read. One that is damaged does not take the others with it. */
export async function all(s, l, bare) {
  const out = [];
  for (const r of l)
    try {
      out.push(await open(s, r, bare));
    } catch (e) {
      if (!caseLock.key()) throw new Locked(); // locked while this was going on
      damaged.add(`${s} ${r.id}`);
      console.error(`${s} ${r.id} cannot be opened`, e);
    }
  return out;
}
export const one = (s, r) => open(s, r);
/** Tries until f() gives something: it gives nothing when another tab was quicker. */
async function until(f) {
  for (let i = 0; i < 40; i++) {
    const r = await f();
    if (r) return r;
    await new Promise(ok => setTimeout(ok, 5 * i));
    // the database was emptied under a tab that is still open
    if (i === 20 && caseLock.on()) await raw.add('cases', { id: caseLock.ID, lock: caseLock.lock() });
  }
  throw new Error('Another tab keeps changing it');
}
export const write = (s, v) => until(async () => raw.swap(s, 'any', await close(s, v)));
/**
 * Reads a record and writes f(record) back. Opening and sealing take a moment, in which the database cannot be held, so it is only
 * written when nobody else has changed it meanwhile. Otherwise f gets to see the newer one.
 */
export const change = async (s, id, f) =>
  (
    await until(async () => {
      const was = await raw.get(s, id),
        out = f(await open(s, was));
      return (!out || (await raw.swap(s, was, await close(s, out)))) && { out };
    })
  ).out;

/** Seals what still lies open, or opens everything when the lock is being taken off. Gives how many records it could not do. */
let settling = null;
export const settle = () =>
  (settling ||= (async () => {
    let left = 0;
    for (let turn = 0; turn < 5; turn++) {
      let did = 0;
      left = 0;
      for (const s of STORES)
        for (const id of await raw.keys(s))
          try {
            const off = caseLock.lock()?.off,
              r = await raw.get(s, id);
            if (!r || !!r.iv === !off) continue;
            did++;
            const v = off ? await open(s, r) : r,
              next = off ? v : await close(s, r);
            // nothing is written over before it is sure that it can be read again
            if (!off && !same(r, await open(s, next))) throw new Error('It does not open again');
            await raw.swap(s, r, next); // if somebody was quicker, the next turn looks at it again
            opened.clear(); // these were only looked at
          } catch (e) {
            console.error(`${s} ${id} stays as it was`, e);
            left++;
          }
      if (did === left) break; // a turn in which nothing was left to do: whatever other tabs wrote meanwhile is done too
    }
    return left;
  })().finally(() => (settling = null)));
const same = ({ blob: a, ...x }, { blob: b, ...y }) => a?.size === b?.size && JSON.stringify(x) === JSON.stringify(y);

/* Half-written text stays in this tab, and is there again when the cases are open. Both places hold a list. */
const SHUT = '.shut';
export const stow = () =>
  Promise.all(
    TYPED.map(async k => {
      const t = sessionStorage.getItem(k);
      if (!t) return;
      sessionStorage.removeItem(k);
      sessionStorage.setItem(k + SHUT, (await seal(text.encode(t), k)).map(b64.to).join(' '));
    }),
  );
const unstow = () =>
  Promise.all(
    TYPED.map(async k => {
      const t = sessionStorage.getItem(k + SHUT);
      if (!t) return;
      sessionStorage.removeItem(k + SHUT);
      const was = JSON.parse(new TextDecoder().decode(await unseal(...t.split(' ').map(b64.from), k)));
      sessionStorage.setItem(k, JSON.stringify([...was, ...(JSON.parse(sessionStorage.getItem(k)) || [])]));
    }),
  ).catch(console.error);

/* ---- the spare code ---- */
const SIGNS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // without letters that look like numbers
const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(24)), x => SIGNS[x % 32])
    .join('')
    .replace(/.{4}(?=.)/g, '$&-');
/** The code as it was made, however it was typed. */
const bare = t =>
  t
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/[^0-9A-Z]/g, '');

/* ---- putting it on, opening it, taking it off ---- */
const calm = async () => {
  for (const r of await Promise.all([...leaving].map(f => f())))
    if (r === false) throw new Error('The open case could not be saved. Save a copy of it in a file first.');
};
/** Locks all cases and evidence. Gives { code: the spare code, left: how many records stay open because there was no room }. */
export async function start(pass) {
  if (caseLock.on()) throw new Error('Your cases are locked already.');
  await calm();
  const k = b64.to(crypto.getRandomValues(new Uint8Array(32))),
    code = newCode(),
    l = { mark: newCode().slice(0, 9), pass: await lock(k, pass), code: await lock(k, bare(code)) };
  if (!(await raw.add('cases', { id: caseLock.ID, lock: l }))) throw new Error('Your cases are being locked in another tab.');
  holdKey(l.mark, k);
  if (!setLock(l)) {
    holdKey();
    setLock();
    await raw.del('cases', caseLock.ID);
    throw new Error('This browser refused to store the lock. Nothing was changed.');
  }
  put('draft');
  return { code, left: await settle() };
}
/** Opens the cases in this tab with the passphrase or the spare code. Gives 'pass' or 'code', or '' when it fits neither. */
export async function enter(typed) {
  const l = caseLock.lock(),
    code = bare(typed);
  let how = 'pass',
    k = await unlock(l.pass, typed);
  if (!k && code.length === 24) [how, k] = ['code', await unlock(l.code, code)];
  if (!k) return '';
  holdKey(l.mark, k);
  await unstow();
  await raw.put('cases', { id: caseLock.ID, lock: l }); // should it be missing there
  const done = settle(); // what was cut off the last time goes on
  if (!l.off) done.catch(console.error);
  else if (!(await done) && (await end())) return how;
  dispatchEvent(new Event('hb:cases'));
  return how;
}
const keepLock = async l => {
  await raw.put('cases', { id: caseLock.ID, lock: l });
  setLock(l);
};
/** Another passphrase, or another spare code, for the same key. */
export const newPass = async pass => keepLock({ ...caseLock.lock(), pass: await lock(caseLock.key(), pass) });
export async function newSpare() {
  const code = newCode();
  await keepLock({ ...caseLock.lock(), code: await lock(caseLock.key(), bare(code)) });
  return code;
}
const end = async () => {
  if (!(await raw.unlock())) return false;
  setLock();
  holdKey();
  dispatchEvent(new Event('hb:cases')); // they can be read in this tab, whatever was before
  return true;
};
/** Takes the lock off: everything lies open again. */
export async function stop() {
  await calm();
  const l = caseLock.lock();
  await keepLock({ ...l, off: true });
  for (let i = 0; i < 5; i++) if (!(await settle()) && (await end())) return;
  await keepLock(l);
  settle().catch(console.error);
  throw new Error(
    'There was not enough room to open everything, so the lock stays on. Delete something you do not need and try again.',
  );
}
/** Shuts the cases in every tab. Those that have a case open start anew and ask for the passphrase. */
export async function shut() {
  await calm();
  await caseLock.shutAll();
}
/** How many cases and files there are, without opening any. */
export const count = async () => {
  const [c, f] = await Promise.all(STORES.map(s => raw.keys(s)));
  return { cases: c.length, files: f.length };
};
/** Passphrase and code are both lost: deletes what nobody can open any more, so that one can start anew. */
export async function giveUp() {
  for (const s of STORES) for (const id of await raw.keys(s)) await raw.del(s, id);
  for (const k of TYPED) sessionStorage.removeItem(k + SHUT);
  await end();
}
