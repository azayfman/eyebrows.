// Which cameras of a list really show something: streams that are off, pictures that are missing, old, or only a sign that says
// "not available". One light request each, a few at a time for every server.
import { createHash } from 'node:crypto';
import { sun } from '../js/core/geo.js';
import { DAY, HOUR, sleep, stopSign } from './helpers.mjs';
import { doubtful, drawn, empty, makeup, squares } from './picture.mjs';

const UA = 'public-data-dashboard/1.0 (static site build)',
  PART = 8192, // so much of a picture is enough to tell it from others
  MINUTE = 60e3,
  MANY = 40; // after so many answers it is clear whether a server wants to be asked

/**
 * Asks addresses, at most `lanes` at a time for each server. see(url) gives 'refused' for "not allowed" or "too busy". A server that
 * mostly refuses is not asked any further, and after `time` ms nobody is.
 */
async function ask(urls, see, { lanes, time }) {
  const end = Date.now() + time;
  await Promise.all(
    [...Map.groupBy(new Set(urls), u => new URL(u).host).values()].flatMap(queue => {
      let answers = 0,
        refused = 0;
      return Array.from({ length: Math.min(lanes, queue.length) }, async () => {
        while (queue.length && Date.now() < end && !stopSign()?.aborted) {
          if ((await see(queue.shift())) === 'refused') refused++;
          if (++answers >= MANY && refused > answers / 2) queue.length = 0;
        }
      });
    }),
  );
}
const signal = ms => {
  const stop = stopSign(),
    late = AbortSignal.timeout(ms);
  return stop ? AbortSignal.any([stop, late]) : late;
};

/**
 * Asks every live stream whether it is on. Many owners list cameras that have been off for months. Gives { off, on }, addresses that
 * are certainly off and certainly on. Some servers start a camera only when somebody asks for it, which takes up to 15 seconds, and
 * say after 30 that they cannot reach it: so they get their time, and one that still does not answer is unknown, not off.
 * known: addresses that were off the last time; they stay off if the server does not say anything about them now. An owner with hardly
 * any answers is left alone, because then this computer is more likely to be unwelcome than all of its cameras to be off.
 */
export async function silent(rows, { known = new Set(), lanes = 24, wait = 35e3, time = 9 * 60e3, from = 0.15 } = {}) {
  const state = new Map(),
    asked = rows.filter(x => x[5] && !/\.mp4/.test(x[5]));
  await ask(
    asked.map(x => x[5]),
    async url => {
      try {
        const a = await fetch(url, { headers: { 'user-agent': UA }, signal: signal(wait) });
        await a.body?.cancel();
        if (a.status === 200) state.set(url, true);
        else if ([204, 404, 410, 504].includes(a.status)) state.set(url, false);
        else return 'refused';
      } catch {
        // no answer says nothing about the camera
      }
    },
    { lanes, time },
  );
  const off = new Set(),
    on = new Set();
  for (const own of Map.groupBy(asked, x => x[4]).values()) {
    const good = own.filter(x => state.get(x[5])),
      bad = own.filter(x => state.get(x[5]) === false);
    for (const x of good) on.add(x[5]);
    if (good.length >= from * (good.length + bad.length)) for (const x of bad) off.add(x[5]);
    for (const x of own) if (!state.has(x[5]) && known.has(x[5])) off.add(x[5]);
  }
  return { off, on };
}

/* ---------- pictures ---------- */
/**
 * What makes a picture the same as another: { sign, start }, from the first 1 KB of the drawing itself in a JPEG file (its head may hold
 * a time), and from only the first 256 bytes, which stay the same when a sign is drawn with other numbers further down.
 */
export function signature(b) {
  const md5 = x => createHash('md5').update(x).digest('hex').slice(0, 12),
    of = x => (x.length > 200 ? { sign: md5(x.subarray(0, 1024)), start: md5(x.subarray(0, 256)) } : { sign: '', start: '' });
  for (let i = 2; b[0] === 0xff && b[1] === 0xd8 && i < b.length - 4 && b[i] === 0xff;) {
    const kind = b[i + 1];
    i += 2 + b.readUInt16BE(i + 2);
    if (kind === 0xda) return of(b.subarray(i));
  }
  return of(b);
}
const isPicture = b =>
  (b[0] === 0xff && b[1] === 0xd8) ||
  /^(\x89PNG|GIF8|RIFF)/.test(b.toString('latin1', 0, 4)) ||
  b.toString('latin1', 4, 8) === 'ftyp';
/** When a picture was made, as the server tells it, in ms: "Last-Modified", or the time and size that some servers write into the ETag. */
export function dated(headers, size) {
  const said = Date.parse(headers.get('last-modified') || ''),
    [, s, n] = headers.get('etag')?.match(/^(?:W\/)?"([0-9a-f]{8})-([0-9a-f]+)"$/) || [],
    ms = said || (s && parseInt(n, 16) === size ? parseInt(s, 16) * 1000 : NaN);
  return ms > Date.UTC(2001, 0) && ms < Date.now() + DAY ? ms : null;
}
/** Whether it was light at a camera when its picture was made, and an hour ago, in case the picture is not quite new. */
const light = ([, la, lo], at) => [at ?? Date.now(), Date.now() - HOUR].every(t => sun(new Date(t), la, lo).alt > 3);
/**
 * Looks at the first part of every picture. rows: [name, latitude, longitude, picture, owner, ...]. Gives { dark, day }: the addresses
 * that show nothing (an error, no picture, one older than `days`, a sign, or the same as other cameras of this owner), and the date of
 * those older than a day. What shows nothing is looked at twice more, as a whole, because a server may be writing that file just now and
 * a car may blind a camera for a moment; so is what only begins like a sign, and what gave no answer, which says nothing about the camera. An owner whose pictures
 * nearly all look dark is left alone: then something else is wrong.
 */
export async function pictures(rows, { lanes = 8, wait = 20e3, time = 10 * 60e3, days = 7, from = 0.15, same = 3 } = {}) {
  const seen = new Map(),
    all = rows.filter(x => x[3]),
    camera = new Map(all.map(x => [x[3], x])),
    end = Date.now() + time;
  /** What a file or its start looks like: { empty, glare, doubt }. Only JPEG files are read, and a broken one says nothing. */
  const judge = (b, url, at) => {
    try {
      const s = squares(b);
      // in some files the drawing begins only after many notes of the program that made them
      if (!s) return { doubt: b[0] === 0xff };
      const m = makeup(s);
      return { empty: empty(m, light(camera.get(url), at)), glare: m.glare, doubt: doubtful(m) };
    } catch {
      return {};
    }
  };
  const waiting = new Set(camera.keys()), // those whose last look gave no answer
    closed = new Set(); // servers that do not want to be asked
  const look = async (url, whole) => {
    const was = seen.get(url),
      most = whole && !(was?.size > 4e6) ? Infinity : PART,
      headers = { 'user-agent': UA, ...(most === PART && { range: `bytes=0-${PART - 1}` }) };
    waiting.add(url);
    try {
      const a = await fetch(url, { headers, signal: signal(wait) });
      if (!a.ok) {
        const text = [401, 403].includes(a.status) ? await a.text() : void (await a.body?.cancel());
        // the stores of Amazon say "access denied" for a file that is not there
        if (![404, 410, 416, 500, 502, 503, 504].includes(a.status) && !text?.includes('<Code>AccessDenied</Code>')) {
          closed.add(new URL(url).host);
          return 'refused';
        }
        waiting.delete(url);
        seen.set(url, { dark: true, gone: a.status < 500 });
        return;
      }
      const parts = [];
      let n = 0;
      if (a.body)
        for await (const x of a.body) {
          parts.push(x);
          if ((n += x.length) >= most) break;
        }
      const b = Buffer.concat(parts).subarray(0, most),
        size =
          +(a.headers.get('content-range')?.split('/')[1] || (a.status === 200 && a.headers.get('content-length'))) ||
          (n < most ? n : 0),
        at = dated(a.headers, size),
        { empty, glare, doubt } = judge(b, url, at),
        sizes = [...(was?.sizes || []), ...(size ? [size] : [])],
        // a sign stays the same, a camera that is blinded goes on making new pictures
        blinded = glare && new Set(sizes).size > 1;
      waiting.delete(url);
      seen.set(url, {
        ...signature(b.subarray(0, PART)),
        dark: !isPicture(b) || drawn(b, size, light(camera.get(url), at)) || (empty && !blinded),
        doubt,
        size,
        sizes,
        at,
      });
    } catch {
      return 'refused'; // a server that hardly ever answers would take all the time
    }
  };
  await ask([...camera.keys()], url => look(url), { lanes, time });
  let again = [...seen].filter(([, x]) => x.dark || x.doubt).map(x => x[0]);
  for (const pause of [0, MINUTE]) {
    again = [...new Set([...again, ...[...waiting].filter(u => !closed.has(new URL(u).host))])];
    if (!again.length || end - Date.now() < pause) break;
    await sleep(pause);
    await ask(again, url => look(url, true), { lanes, time: end - Date.now() });
    again = again.filter(u => seen.get(u)?.dark && !seen.get(u).gone);
  }
  const dark = new Set(),
    day = new Map();
  for (const own of Map.groupBy(all, x => x[4]).values()) {
    const urls = [...new Set(own.map(x => x[3]))].filter(u => seen.has(u)),
      bad = new Set(urls.filter(u => seen.get(u).dark || Date.now() - (seen.get(u).at ?? Date.now()) > days * DAY));
    // The same picture at several cameras is a sign. Pictures that only begin alike, with the same bar at the top, differ in size.
    const signs = [];
    for (const [sign, alike] of Map.groupBy(urls, u => seen.get(u).sign)) {
      if (!sign || alike.length < same) continue;
      const sizes = alike
          .map(u => seen.get(u).size)
          .filter(Boolean)
          .sort((a, b) => a - b),
        middle = sizes[sizes.length >> 1],
        near = sizes.filter(s => Math.abs(s - middle) <= (sizes.length < 6 ? 40 : 80));
      if (sizes.length < same || near.length < 0.9 * sizes.length) continue;
      for (const u of alike) bad.add(u);
      signs.push([seen.get(alike[0]).start, middle]);
    }
    for (const u of urls)
      if (signs.some(([start, middle]) => start === seen.get(u).start && Math.abs(seen.get(u).size - middle) <= 100)) bad.add(u);
    if (urls.length - bad.size >= from * urls.length) for (const u of bad) dark.add(u);
    for (const u of urls)
      if (Date.now() - (seen.get(u).at ?? Date.now()) > DAY) day.set(u, new Date(seen.get(u).at).toISOString().slice(0, 10));
  }
  return { dark, day, seen };
}
