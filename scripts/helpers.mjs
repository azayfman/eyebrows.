// Shared by the jobs in build-data.mjs: asking sources gently, reading their formats, tidying text and numbers.
import { AsyncLocalStorage } from 'node:async_hooks';
import { setTimeout as wait } from 'node:timers/promises';
import zlib from 'node:zlib';

export const HOUR = 3600e3,
  DAY = 24 * HOUR;
const UA = 'public-data-dashboard/1.0 (static site build; feed reader)';

/* ---------- asking ---------- */
/** The job a request belongs to: { signal }. When its time is up, every wait and request inside the job stops. */
export const running = new AsyncLocalStorage();
const stopSign = () => running.getStore()?.signal;
/** Waits are multiplied by this. Tests set it to 0. */
export const pace = { factor: 1 };
export const sleep = ms =>
  wait(ms * pace.factor, undefined, { signal: stopSign() }).catch(e => {
    throw e.cause || e;
  });

/** At most two requests at a time to one address, however many parts a job has. */
const lanes = new Map();
async function turn(host) {
  const l = lanes.get(host) || lanes.set(host, { busy: 0, queue: [] }).get(host);
  if (l.busy >= 2) await new Promise(ok => l.queue.push(ok));
  else l.busy++;
  return () => {
    const next = l.queue.shift();
    if (next) next();
    else l.busy--;
  };
}
/** What the source itself asks us to wait, in ms: "Retry-After: 30" or a date. */
export function retryAfter(value, now = Date.now()) {
  if (!value) return null;
  const ms = /^\s*\d+\s*$/.test(value) ? +value * 1000 : Date.parse(value) - now;
  return Number.isFinite(ms) ? Math.max(0, ms) : null;
}
const PATIENCE = 2 * 60e3;
/** opts: as json|text|buffer, timeout ms, tries, first (ms before the second try; later ones wait three times longer each), plus fetch options */
export async function get(url, { as = 'json', timeout = 60e3, tries = 3, first = 2000, ...init } = {}) {
  const host = new URL(url).host,
    stop = stopSign();
  for (let i = 1; ; i++) {
    let fault,
      pause = first * 3 ** (i - 1) * (1 + Math.random() / 4),
      again = true;
    const free = await turn(host);
    try {
      stop?.throwIfAborted();
      const late = AbortSignal.timeout(timeout),
        r = await fetch(url, {
          ...init,
          headers: { 'user-agent': UA, ...init.headers },
          signal: stop ? AbortSignal.any([stop, late]) : late,
        });
      if (r.ok) return as === 'buffer' ? Buffer.from(await r.arrayBuffer()) : as === 'text' ? await r.text() : await r.json();
      await r.body?.cancel();
      fault = `${host} answered with error ${r.status}`;
      // "not found" or "not allowed" will not change by asking again
      again = r.status >= 500 || [408, 425, 429].includes(r.status);
      const asked = retryAfter(r.headers.get('retry-after'));
      if (asked > PATIENCE) again = false;
      else if (asked) pause = Math.max(pause, asked);
    } catch (e) {
      if (stop?.aborted) throw stop.reason;
      fault =
        e.name === 'TimeoutError'
          ? `${host} did not answer in ${Math.round(timeout / 1000)} seconds`
          : e instanceof SyntaxError
            ? `${host} sent something other than data`
            : `${host} could not be reached`;
    } finally {
      free();
    }
    if (!again || i >= tries) throw new Error(fault);
    await sleep(pause);
  }
}
export const settle = async list =>
  (await Promise.allSettled(list))
    .map((x, i) => {
      if (x.status === 'rejected') console.warn('   part', i, x.reason.message);
      return x.value;
    })
    .filter(Boolean);
/**
 * For a job made of several sources. parts: [[name, () => rows], ...]. A part that fails or comes back empty is taken from the
 * older copy with older(name), for at most `days`, and named in extra.late; extra.parts holds the date of each part.
 */
export async function inParts(parts, { prev, extra, older, days = 14, empty = false }) {
  const now = new Date().toISOString(),
    late = [];
  extra.parts = {};
  const out = await Promise.all(
    parts.map(async ([name, run]) => {
      try {
        const rows = await run();
        if (!rows.length && !empty) throw new Error('nothing came back');
        extra.parts[name] = now;
        return rows;
      } catch (e) {
        if (stopSign()?.aborted) throw e;
        console.warn(`     ${name}: ${e.message}`);
        late.push(name);
        const from = prev?.parts?.[name] || prev?.updated;
        extra.parts[name] = from || null;
        return from && Date.now() - Date.parse(from) < days * DAY ? older(name) : [];
      }
    }),
  );
  if (late.length === parts.length) throw new Error('none of the sources answered');
  if (late.length) extra.late = late.sort();
  return out;
}

/* ---------- numbers and text ---------- */
/** A rounded number. Blank and missing stay null: they must never turn into zero. */
export const r = (n, d = 3) =>
  n == null || (typeof n === 'string' && !n.trim()) || !Number.isFinite(+n) ? null : Math.round(+n * 10 ** d) / 10 ** d;
/** Whether two numbers are a real place on Earth. Exactly 0, 0 is an empty field, not a place. */
export const placed = (la, lo) =>
  la != null && lo != null && Math.abs(la) <= 90 && Math.abs(lo) <= 180 && !(la === 0 && lo === 0);
/** Shortens at the end of a word and says so. */
export function cut(s, max) {
  if (s.length <= max) return s;
  const t = s.slice(0, max - 1),
    i = t.lastIndexOf(' ');
  return (i > max * 0.6 ? t.slice(0, i) : t).replace(/[\s,;:.–-]+$/, '') + '…';
}
const ENT = {
  ...{
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    shy: '',
    deg: '°',
    middot: '·',
    bull: '•',
    copy: '©',
    reg: '®',
  },
  ...{ rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', ndash: '–', mdash: '—', laquo: '«', raquo: '»', euro: '€' },
  ...{
    pound: '£',
    eacute: 'é',
    egrave: 'è',
    ecirc: 'ê',
    aacute: 'á',
    agrave: 'à',
    acirc: 'â',
    iacute: 'í',
    oacute: 'ó',
    uacute: 'ú',
  },
  ...{ ntilde: 'ñ', ccedil: 'ç', auml: 'ä', ouml: 'ö', uuml: 'ü', szlig: 'ß', aring: 'å', oslash: 'ø' },
};
const entities = s =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, k) => {
    if (k[0] !== '#') return ENT[k] ?? ENT[k.toLowerCase()] ?? m;
    const n = k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : +k.slice(1);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
/** Plain text out of XML or HTML. Feeds often escape twice ("&amp;nbsp;"), so entities are read twice, with the tags taken out in between. */
export const plain = s =>
  entities(entities((s || '').replace(/<!\[CDATA\[|\]\]>/g, '')).replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
export const tag = (s, t) => plain((s.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'i')) || [])[1]);
export const items = xml => xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/g) || [];
/** "SociÃ©te" was saved as UTF-8 and read as Latin-1. Turned back only when that gives clean text. */
export function unscramble(s) {
  if (!/[ÃÂâ][\u0080-\u00bf€™œžŸ“”]/.test(s)) return s;
  const t = Buffer.from(s, 'latin1').toString('utf8');
  return t.includes('\ufffd') ? s : t;
}

/* ---------- file formats ---------- */
export function csv(text) {
  const rows = [];
  let row = [],
    cur = '',
    q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(cur);
      cur = '';
    } else if (c === '\n') {
      row.push(cur.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cur = '';
    } else cur += c;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}
export function csvObjects(text) {
  const [head, ...rows] = csv(text.replace(/^\uFEFF/, ''));
  return rows.filter(x => x.length > 1).map(x => Object.fromEntries(head.map((k, i) => [k, x[i] ?? ''])));
}
export function unzipFirst(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('the download is not a complete ZIP file');
  const cd = buf.readUInt32LE(e + 16),
    size = buf.readUInt32LE(cd + 20),
    off = buf.readUInt32LE(cd + 42);
  const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
  const body = buf.subarray(start, start + size);
  return buf.readUInt16LE(cd + 10) === 0 ? body : zlib.inflateRawSync(body);
}
/** A list of texts that rows point into by number. */
export const table = list => {
  const m = new Map(),
    out = [];
  const id = v => {
    v = v || '';
    if (!m.has(v)) {
      m.set(v, out.length);
      out.push(v);
    }
    return m.get(v);
  };
  list?.forEach(id);
  return { out, id };
};

/* ---------- OpenStreetMap ---------- */
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
let calm = 0; // the server that answered last
/**
 * Asks the free Overpass servers. They are often busy, so each is tried a few times with longer and longer waits.
 * A busy server takes a question sooner when it asks for little memory: [maxsize] in the query.
 */
export async function overpass(query, { as = 'json', timeout = 100e3, rounds = 4 } = {}) {
  let last;
  for (let i = 0; i < rounds * OVERPASS.length; i++) {
    const n = (calm + i) % OVERPASS.length;
    try {
      const t = await get(OVERPASS[n], {
        as: 'text',
        tries: 1,
        timeout,
        method: 'POST',
        body: new URLSearchParams({ data: query }),
      });
      if (/^\s*<(html|\?xml)/i.test(t.slice(0, 200)) || /runtime error/i.test(t.slice(-400)))
        throw new Error(`${new URL(OVERPASS[n]).host} was too busy to finish`);
      calm = n;
      return as === 'json' ? JSON.parse(t).elements : t;
    } catch (e) {
      last = e;
      if (i + 1 < rounds * OVERPASS.length) await sleep((i + 1) % OVERPASS.length ? 2000 : 15e3 * ((i + 1) / OVERPASS.length));
    }
  }
  throw last;
}

/* ---------- IMF PortWatch ---------- */
/** Rows of one PortWatch table. It gives 1,000 rows at a time and now and then says its quota is used up for a moment. */
export async function portwatch(name, fields, { order = 'ObjectId', most = Infinity } = {}) {
  const rows = [];
  for (let tries = 0; rows.length < most;) {
    const q = new URLSearchParams({
        where: '1=1',
        outFields: fields,
        orderByFields: order,
        resultOffset: rows.length,
        resultRecordCount: Math.min(1000, most - rows.length),
        returnGeometry: false,
        f: 'json',
      }),
      j = await get(`https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/${name}/FeatureServer/0/query?${q}`);
    if (!j.features) {
      if (++tries > 6) throw new Error('PortWatch has used up its quota for now');
      await sleep(10e3 * tries);
      continue;
    }
    rows.push(...j.features.map(f => f.attributes));
    if (!j.features.length || (!j.exceededTransferLimit && j.features.length < 1000)) break;
  }
  return rows;
}
