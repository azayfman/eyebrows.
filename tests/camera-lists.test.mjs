// How the lists of cameras are checked before they are published: which streams are on, which pictures show nothing, and what the
// cameras are called. The answers of the owners are made up; nothing is downloaded.
import { readFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { dated, pictures, signature, silent } from '../scripts/camera-check.mjs';
import {
  byPlace,
  california,
  indiana,
  indianaView,
  iowa,
  iowaView,
  isCode,
  keelung,
  looking,
  newYork,
  numbered,
  oregonView,
  reads,
  roadSide,
  thai,
  toldApart,
  vancouverView,
} from '../scripts/camera-names.mjs';
import { ROADS, onePicture, oneStream, stateFinder, strayStream, tidy } from '../scripts/cameras.mjs';
import { blackness, doubtful, drawn, empty, makeup, squares } from '../scripts/picture.mjs';
import { pace } from '../scripts/helpers.mjs';
import { checks } from './lib.mjs';
const { check, done } = checks('camera lists');
const same = (what, got, want) => check(what, JSON.stringify(got) === JSON.stringify(want), got);
const realFetch = globalThis.fetch;
pace.factor = 0; // no waiting between two looks
/** answer(url) gives { status, body, headers, after } or 'never'. */
async function during(answer, run) {
  const asked = [];
  let most = 0,
    now = 0;
  globalThis.fetch = async (url, { signal, headers } = {}) => {
    asked.push([String(url), headers]);
    most = Math.max(most, ++now);
    try {
      const a = answer(String(url), headers?.range);
      await new Promise((ok, no) => {
        if (a !== 'never') setTimeout(ok, a.after || 0);
        signal?.addEventListener('abort', () => no(signal.reason), { once: true });
      });
      return new Response(a.body ?? null, { status: a.status || 200, headers: a.headers });
    } finally {
      now--;
    }
  };
  try {
    return { ...(await run()), asked, most };
  } finally {
    globalThis.fetch = realFetch;
  }
}
// the time limits inside the checks do not keep the program alive by themselves
const alive = setInterval(() => {}, 1000);
const cam = (name, pic, by, video) => [name, 40, -80, pic, by, video];

/* ---------- streams ---------- */
{
  const url = n => `https://${n}.example/a.m3u8`,
    rows = ['on', 'slow', 'gone', 'unreachable', 'refused', 'wasoff', 'hangs'].map(n => cam(n, '', 0, url(n))),
    says = {
      on: {},
      slow: { after: 120 },
      gone: { status: 404 },
      unreachable: { status: 504 },
      refused: { status: 403 },
      wasoff: { status: 403 },
      hangs: 'never',
    },
    a = await during(
      u => says[new URL(u).host.split('.')[0]],
      () => silent(rows, { known: new Set([url('wasoff'), url('slow')]), wait: 300 }),
    );
  const names = set =>
    [...set]
      .map(u => new URL(u).host.split('.')[0])
      .sort()
      .join();
  same('a stream that needs its time is on, even if it was off the last time', names(a.on), 'on,slow');
  same(
    '"not found" and "cannot be reached" are off, and so is one that was off and whose server says nothing now',
    names(a.off),
    ['gone,unreachable,wasoff'].join(),
  );
  const b = await during(
    () => ({ status: 404 }),
    () => silent(rows),
  );
  same('an owner whose streams all seem to be off is left alone', b.off.size, 0);
  const many = Array.from({ length: 300 }, (_, i) => cam('c' + i, '', 0, `https://no.example/${i}.m3u8`)),
    c = await during(
      () => ({ status: 403 }),
      () => silent(many, { lanes: 10 }),
    );
  check('a server that refuses is not asked any further', c.asked.length < 60 && c.most <= 10, [c.asked.length, c.most]);
}

/* ---------- pictures ---------- */
/** A JPEG file with some head, a drawing that begins with `start`, and `length` bytes. */
const jpeg = (start, length, head = 'time') => {
  const h = Buffer.from(head),
    b = Buffer.alloc(length, 7);
  Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xfe, 0, h.length + 2]),
    h,
    Buffer.from([0xff, 0xda, 0, 4, 1, 2]),
    Buffer.from(start.repeat(Math.ceil(1200 / start.length))),
  ]).copy(b);
  return b;
};
{
  check(
    'the same drawing is known again although its file holds another time',
    signature(jpeg('sign', 9000, '10:00')).sign === signature(jpeg('sign', 9000, '10:01')).sign &&
      signature(jpeg('sign', 9000)).sign !== signature(jpeg('road', 9000)).sign,
  );
  const h = x => new Headers(x),
    hex = Math.floor(Date.UTC(2026, 5, 1) / 1000).toString(16);
  same(
    'the date of a picture is read from its server',
    [
      dated(h({ 'last-modified': 'Mon, 01 Jun 2026 00:00:00 GMT' }), 1),
      dated(h({ etag: `"${hex}-bed2"` }), 0xbed2),
      dated(h({ etag: `"${hex}-bed2"` }), 5),
      dated(h({ 'last-modified': 'Thu, 01 Jan 1970 00:00:00 GMT' }), 1),
    ],
    [Date.UTC(2026, 5, 1), Date.UTC(2026, 5, 1), null, null],
  );
  const ago = d => ({ 'last-modified': new Date(Date.now() - d * 864e5).toUTCString() }),
    full = (b, headers) => ({
      body: b.subarray(0, 8192),
      status: 206,
      headers: { 'content-range': `bytes 0-8191/${b.length}`, ...headers },
    }),
    list = {
      fine: full(file(40, 40, (x, y) => [60 + (x * y) / 20, 1])),
      'sign-1': full(jpeg('sorry', 12805)),
      'sign-2': full(jpeg('sorry', 12805)),
      'sign-3': full(jpeg('sorry', 12830)),
      // the same bar at the top, but different below
      'bar-1': full(jpeg('bar', 15000)),
      'bar-2': full(jpeg('bar', 21000)),
      'bar-3': full(jpeg('bar', 27000)),
      yesterday: full(jpeg('two days', 30000), ago(2)),
      old: full(jpeg('last summer', 30000), ago(90)),
      missing: { status: 404 },
      stored: { status: 403, body: '<Error><Code>AccessDenied</Code></Error>' },
      page: { body: '<html>Sorry</html>' },
      empty: { body: '' },
      refused: { status: 403 },
      hangs: 'never',
    },
    rows = Object.keys(list).map(n => cam(n, `https://a.example/${n}`, 0)),
    a = await during(
      u => list[u.split('/').pop()],
      () => pictures(rows, { wait: 300 }),
    ),
    last = u => u.split('/').pop();
  same('pictures that show nothing are found: signs, errors, old ones and pages', [...a.dark].map(last).sort(), [
    'empty',
    'missing',
    'old',
    'page',
    'sign-1',
    'sign-2',
    'sign-3',
    'stored',
  ]);
  check(
    'a picture that is some days old has its date',
    last([...a.day.keys()][0]) === 'yesterday' && /^\d{4}-\d\d-\d\d$/.test([...a.day.values()][0]),
    [...a.day],
  );
  const times = n => a.asked.filter(x => last(x[0]) === n).length;
  check(
    'only the first part of each picture is asked for, once, and again only where it showed nothing',
    a.asked.slice(0, rows.length).every(x => x[1].range) &&
      ['fine', 'refused'].every(n => times(n) === 1) &&
      times('missing') === 2 &&
      times('page') === 3,
    Object.keys(list).map(n => [n, times(n)]),
  );
  let looks = 0;
  const c = await during(
    () => (++looks < 3 ? { body: Buffer.alloc(9000) } : full(jpeg('a road', 30000))),
    () => pictures([cam('being written', 'https://a.example/now', 0), cam('fine', 'https://b.example/fine', 1)]),
  );
  const late = { slow: 0, closed: 0 },
    d = await during(
      u => {
        const n = u.includes('closed') ? 'closed' : 'slow';
        if (n === 'closed') return ++late[n] < 3 ? 'never' : { status: 403 };
        return ++late[n] < 3 ? 'never' : { status: 404 };
      },
      () =>
        pictures(
          [
            cam('slow', 'https://slow.example/a', 0),
            cam('no answer', 'https://closed.example/a', 1),
            cam('no answer', 'https://closed.example/b', 1),
            cam('not allowed', 'https://closed.example/c', 1),
          ],
          { wait: 100, from: 0 },
        ),
    );
  same(
    'a server that gives no answer at first is asked again, one that refuses is not',
    [[...d.dark], late],
    [['https://slow.example/a'], { slow: 3, closed: 3 }],
  );
  check('a picture that its server was only just writing is not left out', !c.dark.size && looks > 2, [looks, ...c.dark]);
  const b = await during(
    () => ({ status: 404 }),
    () => pictures(rows),
  );
  same('an owner whose pictures all fail is left alone', b.dark.size, 0);
}

/* ---------- signs that are never the same file twice ---------- */
/**
 * A small JPEG file. of(x, y) gives for every 8 x 8 points [grey, how rough it is, blue, red]. small: colour is stored at half the size,
 * as most cameras do; every: the count begins anew after so many parts, as some do.
 */
function file(wide, high, of, { small = false, every = 0, name = '' } = {}) {
  const part = (kind, ...data) => [0xff, kind, ...[data.length + 2].flatMap(n => [n >> 8, n & 255]), ...data],
    n = small ? 2 : 1,
    size = [high * 8, wide * 8].flatMap(x => [x >> 8, x & 255]);
  let bits = '';
  const out = [],
    put = (v, long) => (bits += v.toString(2).padStart(long, '0')),
    flush = () => {
      bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '1');
      for (let i = 0; i < bits.length; i += 8) {
        const v = parseInt(bits.slice(i, i + 8), 2);
        out.push(v, ...(v === 255 ? [0] : []));
      }
      bits = '';
    },
    number = v => {
      const long = v ? Math.floor(Math.log2(Math.abs(v))) + 1 : 0;
      return [long, v < 0 ? v + (1 << long) - 1 : v];
    },
    square = (last, k, v, rough) => {
      const [long, x] = number(v - last[k]);
      last[k] = v;
      put(long, 4);
      if (long) put(x, long);
      if (rough) {
        put(1, 2); // one wave across the square, 3 bits long
        put(7, 3);
      }
      put(0, 2);
    };
  let last = [0, 0, 0],
    done = 0;
  for (let y = 0; y < high; y += n)
    for (let x = 0; x < wide; x += n) {
      if (every && done && done % every === 0) {
        flush();
        out.push(0xff, 0xd0 + ((done / every - 1) % 8));
        last = [0, 0, 0];
      }
      done++;
      for (let k = 0; k < n * n; k++) {
        const [grey, rough] = of(x + (k % n), y + (k >> 1));
        square(last, 0, Math.round(grey - 128), rough);
      }
      const [, , blue = 0, red = 0] = of(x, y);
      square(last, 1, blue);
      square(last, 2, red);
    }
  flush();
  return Buffer.from([
    0xff,
    0xd8,
    ...part(0xfe, ...Buffer.from(name)),
    ...part(0xc0, 8, ...size, 3, 1, n * 17, 0, 2, 17, 0, 3, 17, 0),
    ...part(0xdb, 0, ...Array(64).fill(8)),
    ...part(0xc4, 0, 0, 0, 0, 12, ...Array(12).fill(0), ...Array(12).keys()),
    ...part(0xc4, 16, 0, 2, ...Array(14).fill(0), 0, 3),
    ...(every ? part(0xdd, 0, every) : []),
    ...part(0xda, 3, 1, 0, 2, 0, 3, 0, 0, 63, 0),
    ...out,
    0xff,
    0xd9,
  ]);
}
{
  const noise = (x, y) => (((x * 7919 + y * 104729) % 97) / 97 - 0.5) * 30,
    road = (x, y) => [(y < 12 ? 200 : 110) + noise(x, y), 1],
    /** A sign with a head that names the camera, a line of letters and a foot, as Oregon draws it. */
    sign = (ground, n) => (x, y) =>
      y < 4
        ? [235 - ((x * n) % 5) * 40, 1]
        : y > 35
          ? [10, x % 3]
          : (y === 18 || y === 20) && x > 8 && x < 32
            ? [60 + ((x * 37) % 90), 1]
            : ground,
    look = (of, o) => makeup(squares(file(40, 40, of, o))),
    says = (of, day = true, o) => empty(look(of, o), day);
  const exact = squares(file(40, 40, road)),
    wanted = Array.from({ length: 1600 }, (_, i) => Math.round(road(i % 40, Math.floor(i / 40))[0]));
  check(
    'the average of every square of a picture is read, however its colour is stored',
    exact.wide === 40 &&
      exact.high === 40 &&
      [{}, { small: true }, { every: 3 }, { small: true, every: 7 }].every(o => {
        const s = squares(file(40, 40, road, o));
        return wanted.every((v, i) => s.grey[i] === v && !s.plain[i]);
      }),
    [...exact.grey.slice(0, 5)],
  );
  check(
    'the start of a file is read as far as it goes, a broken one not at all',
    (() => {
      const s = squares(file(40, 40, road).subarray(0, 900));
      return s.grey[0] === wanted[0] && Number.isNaN(s.grey[1599]) && makeup(s).done < 0.5 && !squares(Buffer.from('<html>'));
    })(),
  );
  same(
    'signs are told from pictures: white, grey, yellow and blue ones, and black ones by day',
    [
      says(sign([255, 0], 1)),
      says(sign([255, 0], 2), false, { small: true }),
      says(sign([128, 0], 3)),
      says(sign([196, 0, -110, 20], 3)),
      says(sign([40, 0, 100, -20], 3)),
      says(sign([12, 0], 3), true),
    ],
    Array(6).fill(true),
  );
  const half = (x, y) => (y < 22 ? [255, 0] : road(x, y)),
    beside = (x, y) => (Math.abs(x - 20) < 8 ? road(x, y) : [73, 0]),
    // headlights in the rain: nearly half of it almost white, but hardly two squares alike
    bright = (x, y) => (Math.abs(x - y) < 12 ? [244 + noise(x, y) / 4, 1] : [185 + noise(x, y), 1]);
  same(
    'a road, a white sky, a grey cover beside the road, headlights in the rain, plain fog and a black night are pictures',
    [says(road), says(half), says(beside), says(bright), says(() => [227, 0]), says(sign([12, 0], 3), false)],
    Array(6).fill(false),
  );
  check('a white sky makes one look at the whole picture, a road does not', doubtful(look(half)) && !doubtful(look(road)));
  /** A PNG file whose points have the grey of(x, y); its rows are stored in all five ways in turn. */
  const png = (w, h, of = () => 0) => {
    const part = (kind, data) => {
        const head = Buffer.alloc(8);
        head.writeUInt32BE(data.length);
        head.write(kind, 4);
        return Buffer.concat([head, data, Buffer.alloc(4)]);
      },
      size = Buffer.alloc(13),
      at = (x, y) => (x < 0 || y < 0 ? 0 : of(x, y)),
      near = (a, b, c) => [a, b, c].sort((p, q) => Math.abs(a + b - c - p) - Math.abs(a + b - c - q))[0],
      rows = Array.from({ length: h }, (_, y) => [
        y % 5,
        ...Array.from({ length: w }, (_, x) => {
          const [a, b, c] = [at(x - 1, y), at(x, y - 1), at(x - 1, y - 1)],
            v = (of(x, y) - [0, a, b, (a + b) >> 1, near(a, b, c)][y % 5]) & 255;
          return [v, v, v];
        }).flat(),
      ]);
    size.writeUInt32BE(w, 0);
    size.writeUInt32BE(h, 4);
    size.set([8, 2], 8);
    return Buffer.concat([
      Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
      part('IHDR', size),
      part('IDAT', deflateSync(Buffer.from(rows.flat()))),
      part('IEND', Buffer.alloc(0)),
    ]);
  };
  same(
    'a PNG file that holds hardly anything is a sign',
    [drawn(png(192, 108), 211), drawn(png(32, 24), 500), drawn(file(40, 40, road), 20), drawn(png(0, 0), 0)],
    [true, false, false, false],
  );
  const light = (x, y) => Math.round(Math.max((x * x + y) % 7, 200 - 20 * Math.hypot(x - 90, y - 70))),
    lamp = png(300, 200, light),
    grey = png(300, 200, (x, y) => light(x, y) + 50);
  check(
    'the black part of a PNG file is measured',
    Math.abs(blackness(lamp) - (1 - (Math.PI * 8.8 ** 2) / 6e4)) < 0.001 && blackness(grey) === 0,
    [blackness(lamp), blackness(grey)],
  );
  same(
    'a black PNG file is a sign by day; at night only if it is as even as letters on one ground',
    [
      [lamp, 4400, true],
      [lamp, 4400, false],
      [lamp, 1200, false],
      [grey, 4400, false],
      [lamp.subarray(0, 80), 4400, false],
    ].map(a => drawn(...a)),
    [true, false, true, true, true],
  );

  // the lights of a car fill most of the picture: a white spot that fades out
  const lights = (x, y) => [Math.max(60, Math.min(255, 255 - (Math.hypot(x - 20, y - 20) - 14) * 9)), 0];
  for (const [what, size, left] of [
    ['a camera that is blinded goes on making new pictures and stays', () => Math.round(Math.random() * 1e6), 0],
    ['what stays white and always the same is left out', () => 5000, 1],
  ]) {
    const a = await during(
      u =>
        /glare/.test(u) ? { body: file(40, 40, lights), headers: { 'content-length': size() } } : { body: file(40, 40, road) },
      () => pictures(['glare', 'b', 'c'].map(n => cam(n, `https://${n}.example/a`, 0))),
    );
    check(what, says(lights) && a.dark.size === left, [...a.dark]);
  }

  // the whole check: each sign has its own name and time in it, so that no two are equal
  const list = {
      road: file(40, 40, road),
      'sign-1': file(40, 40, sign([255, 0], 1), { name: 'I-84 at 102nd' }),
      'sign-2': file(40, 40, sign([255, 0], 2), { name: 'Cape Kiwanda' }),
      'sign-3': file(40, 40, sign([255, 0], 3), { name: 'Notes of a program. '.repeat(600) }),
      sky: file(40, 40, half),
      night: file(40, 40, sign([12, 0], 3)),
      lamp,
    },
    at = { status: 206, headers: { 'last-modified': new Date().toUTCString() } },
    rows = Object.keys(list).map(n => cam(n, `https://o.example/${n}`, 0));
  // on the equator, where it is noon now and where it is midnight
  const noon = 180 - (Date.now() % 864e5) / 240e3;
  for (const [what, lon, dark] of [
    ['by day', noon, 'lamp,night,sign-1,sign-2,sign-3'],
    ['at night', noon > 0 ? noon - 180 : noon + 180, 'sign-1,sign-2,sign-3'],
  ]) {
    const a = await during(
      (u, range) => ({ ...at, body: list[u.split('/').pop()].subarray(0, range ? 8192 : Infinity) }),
      () => pictures(rows.map(x => [x[0], 0, lon, ...x.slice(3)])),
    );
    same(
      `signs are left out though no two are equal, pictures stay, ${what}`,
      [...a.dark]
        .map(u => u.split('/').pop())
        .sort()
        .join(),
      dark,
    );
  }
}

/* ---------- names ---------- */
const each = (what, f, list) =>
  same(
    what,
    list.map(x => f(x[0])),
    list.map(x => x[1]),
  );
each('Indiana: the road and the mile instead of the number of the device', indiana, [
  ['1-065-116-5-_-_-cam-1 I-65/116.5 PEDESTRIAN OVERPASS', 'I-65 at mile 116.5, PEDESTRIAN OVERPASS'],
  ['1-069-208-0-1 N OF 126TH ST', 'I-69 at mile 208, N OF 126TH ST'],
  ['1-065-231-0-SB1rp RP ROSELAWN SB', 'I-65 at mile 231, RP ROSELAWN SB'],
  ['01-045-095-cam1 US30 @ Hart St', 'US30 at Hart St'],
  ['sigcam-01-045-090 US12/20 @ SR53', 'US12/20 at SR53'],
  ['Any other name', 'Any other name'],
]);
each('New York: its short codes are written out', newYork, [
  ['C3-WSE-11-SB_at_Edwrd_Crry_Ave-Ex9', 'West Shore Expressway southbound at Edward Curry Ave, exit 9'],
  ['C1-CBE-03_N_NB_at_Nelson_Ave-Ex02A', 'Cross Bronx Expressway northbound at Nelson Ave, exit 2A'],
  ['C5-LIE-08-EB_48th_St_LL-Ex16', 'Long Island Expressway eastbound at 48th St, lower level, exit 16'],
  ['C3-SIE-12-WB_Btwn_Clove_Road_and_Richmond_Road', 'Staten Island Expressway westbound between Clove Road and Richmond Road'],
  ['BB-21 North Rdwy @ Above South St', 'Brooklyn Bridge, North roadway above South St'],
  ['MHB-19 Manh N URDW @ Anch', 'Manhattan Bridge, Manhattan north upper roadway at anchorage'],
  ['WBB - 11  NIR-5 @ East of Manhattan Tower', 'Williamsburg Bridge, north inner roadway east of Manhattan Tower'],
  ['QBB UL CM @ York Ave', 'Queensboro Bridge, upper level at York Ave'],
  ['QBB @ Crescent St', 'Queensboro Bridge at Crescent St'],
  ['Sands St @ Jay St - quad - ptz - 149.26', 'Sands St @ Jay St'],
  ['7 Ave @ 43 St - 64.186 - PTZ', '7 Ave @ 43 St'],
  ['1 st Camera South Bound BPU-148.55', 'Battery Park Underpass southbound, camera 1'],
  ['Broadway @ 42 St', 'Broadway @ 42 St'],
]);
each('California and Iowa: without the number of the device or the office', x => iowa(california(x)), [
  ['TV102 -- I-580 : West of SR-24', 'I-580: West of SR-24'],
  ['SR-91 : (561) Brookhurst St', 'SR-91: Brookhurst St'],
  ['SR-20 : At SR-1 - Looking East (C020)', 'SR-20: At SR-1 - Looking East'],
  ['(C 086 )I-15 : West Bernardo Drive', 'I-15: West Bernardo Drive'],
  ['FRE-99-JSO SHAW AVE', 'Highway 99, just south of SHAW AVE, Fresno County'],
  ['DM - I-35/80 @ MM 127.2 (IA 141W Flyover)', 'I-35/80 at mile 127.2 (IA 141W Flyover)'],
  ['RWIS - US 61 MM 159 @ Maquoketa', 'US 61 at mile 159, Maquoketa'],
]);
each('Thailand and Taiwan: in letters that everybody can read', x => keelung(thai(x)), [
  ['PER-11-030 ทิศทางมุ่งหน้ากรุงเทพ', 'Camera PER-11-030, towards Bangkok'],
  ['PER-19-002 ทิศทางมุ่งหน้าเข้า อ.พนมสารคาม จ.ฉะเชิงเทรา', 'Camera PER-19-002, towards Phanom Sarakham, Chachoengsao'],
  ['(กรุงเทพมหานคร) แยกประชานิเวศน์', 'Pracha Niwet junction, Bangkok'],
  ['(กรุงเทพมหานคร) ทางพิเศษศรีรัชด้านใต้ถนนกำแพงเพชร', 'Si Rat Expressway, south of Kamphaeng Phet Road, Bangkok'],
  ['(กรุงเทพมหานคร) ถ.พระราม4 แยกทางด่วนพระราม4', 'Rama IV Road, junction with the expressway, Bangkok'],
  ['(จ.ชลบุรี) ATC4-15 แยกปริญญา', 'ATC4-15 แยกปริญญา, Chonburi'],
  ['中正路 祥豐街', 'Zhongzheng Rd, Xiangfeng St'],
  ['明德一路 光明路 (往台北)', 'Mingde 1st Rd, Guangming Rd, towards Taipei'],
  ['台62甲 孝東路(東)', 'Highway 62A, Xiaodong Rd, looking east'],
]);
same(
  'a name that is only a code is told from a real one',
  ['713023', 'C-42A', 'MC130', 'WPL C-516A', 'US 50 AT MD 424', 'I-70 E'].map(isCode),
  [true, true, true, true, false, false],
);
same(
  'cameras of one owner that still have one name are numbered, also where they stand apart',
  numbered([cam('A', '1', 0), ['A', 41, -81, '2', 0], cam('A', '3', 1), cam('B', '4', 0)]).map(x => x[0]),
  ['A (1 of 2)', 'A (2 of 2)', 'A', 'B'],
);
each('the side of the road, as Caltrans and Michigan write it', roadSide, [
  ['West', 'westbound side'],
  ['Traffic closest to camera is traveling north.', 'northbound side'],
  ['Camera is in the median', 'middle of the road'],
  ['Intersection', 'at the crossing'],
  ['', ''],
]);
each('where a camera looks', looking, [
  ['N', 'looking north'],
  ['Camera Looking East', 'looking east'],
  ['B', ''],
  [undefined, ''],
]);
each('what Iowa says about a view', iowaView, [
  ['R28: West View', 'west view'],
  ['Rest Area: I-80 WB @ Adair - Truck Parking 2', 'truck parking 2'],
  ['R14: Deck', 'deck'],
  ['DS80EB115: Entry', 'entry'],
  ['JS80WB151 - EXIT', 'exit'],
  ['RA380SB11-01-Center', 'center'],
  ['Parking Only: I-35 NB MM 196 near Clear Lk-Truck Parking 2', 'truck parking 2'],
  ['CR - I-380 @ MM 19.8 (1st Ave SW)-Q', 'four views in one'],
  ['D2 - US 18 @ MM 190.1 (74Q)', 'four views in one'],
  ['WWD - I-380 @ MM 26.5 (Tower Terrace Rd)', 'looking for wrong-way drivers'],
  // the name of the place once more says nothing about the view
  ['BN - US 30 @ MM 134 (Story St)', ''],
  ['Nothing', ''],
  [undefined, ''],
]);
each('Indiana, the number of the camera in the code of the device', indianaView, [
  ['1-065-000-9-2 10TH ST', 'camera 2'],
  ['1-070-107-0-eb-ra-cam-2 REST PARK GREENFIELD EB', 'camera 2'],
  ['1-065-231-0-NB1rp RP ROSELAWN NB', 'camera 1'],
  ['1-465-037-0-1-cam @ I-69/BINFORD', 'camera 1'],
  ['1-465-001-2 I-465/1.2', ''],
  ['US31 at mile 140', ''],
]);
each('what Vancouver writes over a picture', vancouverView, [
  ['North', 'looking north'],
  ['South East', 'looking south-east'],
  ['Northeast', 'looking north-east'],
  ['South - Main St', 'Main St, looking south'],
  ['Georgia St east', 'Georgia St, looking east'],
  ['West Approach', 'west approach'],
  ['', ''],
]);
same(
  'Vancouver: where the file and the words for the blind agree against the words over a picture, they win',
  [
    vancouverView('East', 'cameraimages/ArbutusLahbSouth.jpg', 'Arbutus St and W Lahb Ave - South'),
    vancouverView('South', 'cameraimages/ArbutusLahbWest.jpg', 'Arbutus St and W Lahb Ave - West'),
    // only one of the two says something else: the words over the picture stay
    vancouverView('East', 'cameraimages/TerminalEast_Main.jpg', 'Main St and Terminal Ave - North'),
    vancouverView('North', 'cameraimages/GranvilleNorth_Nelson_South.jpg', 'Granville St and Nelson St - North'),
    vancouverView('South West', 'cameraimages/AWest.jpg', 'A - West'),
    vancouverView('', 'cameraimages/clark1north.jpg', 'Clark Drive'),
  ],
  ['looking south', 'looking west', 'looking east', 'looking north', 'looking south-west', 'looking north'],
);
same(
  'what Oregon says in the name of a file',
  [
    oregonView('I-84 at Pendleton 215.85 WB_pid4934.jpg', 'I-84 at Pendleton'),
    oregonView('Exit162 162 NB_pid1.jpg', 'I-5 at Exit 162'),
    oregonView('I-84 at Pendleton 215.69W_pid4942.jpg', 'I-84 at Pendleton MP215.69'),
    oregonView('I-84 at LaddCrk270E_pid4511.jpg', 'I-84 at Ladd Creek'),
    oregonView('I-5 at Siskiyou MP6.87NB_pid4698.jpg', 'I-5 at Siskiyou'),
    oregonView('I-5 at Siskiyou 10S_pid4702.jpg', 'I-5 at Siskiyou'),
    oregonView('I-5 at Hoefer Dr South_pid5189.jpg', 'I-5 at Dever Conner'),
    oregonView('ORE22 at Butler HillWB_pid1.jpg', 'OR22 at Butler Hill'),
    oregonView('MyrtleCreekN_pid2.JPG', 'I-5 at Myrtle Creek'),
    oregonView('I-5 at OR_pid3.jpg', 'I-5'),
    oregonView('plain.jpg', 'I-5'),
    // over these three stands another side than the letter
    oregonView('Lava Butte S_pid1923.JPG', 'US97 at Lava Butte'),
    oregonView('US101 at Bullards Bridge N_pid2908.JPG', 'US101 at Bullards Bridge'),
    oregonView('US101 at Bullards Bridge W_pid2912.JPG', 'US101 at Bullards Bridge'),
  ],
  [
    'mile 215.85, westbound',
    'northbound',
    'looking west',
    'mile 270, looking east',
    'mile 6.87, northbound',
    'mile 10, looking south',
    'looking south',
    'westbound',
    'looking north',
    '',
    '',
    'looking north',
    'looking south',
    'looking north',
  ],
);
{
  // pairs as their owners write them; each of the second list is two places
  const pair = ([a, b]) => reads(a) === reads(b),
    one = [
      ['US-131 @ I196', 'US-131 @ I-196'],
      ['I-65 at EXIT 164 (US31), Montgomery', 'I-65 at EXIT 164 (US 31), Montgomery'],
      ['AL210 at US231, Dothan', 'AL 210 at US 231, Dothan'],
      ['141 AT I-44 EB RAMPS', '141 @ I-44 EB Ramps'],
      ['Broadway @ 46 St', 'Broadway @ 46 Street'],
      ['SR-91: Harbor Boulevard', 'SR-91: Harbor Blvd'],
      ['I-84 at Meacham WB', 'I-84 at Meacham, westbound'],
      ['US-101: at SR-116', 'US-101: SR-116'],
    ],
    two = [
      ['A-6 km 3.5', 'A-6 km 35'],
      ['I-74 at mile 52', 'I-74 at mile 5.2'],
      ['Lane 1, 2nd St', 'Lane 12, nd St'],
      ['I-5 NB', 'I-5 SB'],
      ['constructor', ''],
    ];
  same(
    'names that a reader takes for one are one, however they are spelt',
    [one.filter(x => !pair(x)), two.filter(pair)],
    [[], []],
  );
}
{
  const say = { 1: 'looking north', 2: 'looking south', 3: 'deck', 4: 'deck', 5: 'looking east' };
  same(
    'cameras of one name get the words of their owner, where these tell them apart',
    toldApart([cam('A', '1', 0), cam('A', '2', 0), cam('B', '3', 0), cam('B', '4', 0), cam('C', '5', 0)], x => say[x[3]]).map(
      x => x[0],
    ),
    ['A, looking north', 'A, looking south', 'B', 'B', 'C'],
  );
  const more = {
    1: ['looking north', 'mile 1'],
    2: ['looking north', 'mile 2'],
    3: ['looking south', 'mile 3'],
    4: [undefined, 'mile 4'],
    5: [undefined, 'mile 5'],
  };
  same(
    'the second thing an owner says is only used where the first one is not enough',
    toldApart(['1', '2', '3'].map(n => cam('A', n, 0)).concat(['4', '5'].map(n => cam('B', n, 0))), x => more[x[3]]).map(
      x => x[0],
    ),
    ['A, looking north, mile 1', 'A, looking north, mile 2', 'A, looking south', 'B, mile 4', 'B, mile 5'],
  );
  same(
    'names that differ only in capitals, points and spaces are one name to a reader',
    numbered(
      toldApart(
        [
          cam('I-280: Just south of Cesar Chavez', '1', 0),
          cam('I-280: Just South Of Cesar Chavez', '2', 0),
          cam('US 30 (Quill Ave)', '3', 0),
          cam('US 30 (Quill Ave.)', '4', 0),
          cam('US 30 mile 1.5', '5', 0),
          cam('US 30 mile 15', '6', 0),
        ],
        x => say[x[3]],
      ),
    ).map(x => x[0]),
    [
      'I-280: Just south of Cesar Chavez, looking north',
      'I-280: Just South Of Cesar Chavez, looking south',
      'US 30 (Quill Ave) (1 of 2)',
      'US 30 (Quill Ave.) (2 of 2)',
      'US 30 mile 1.5',
      'US 30 mile 15',
    ],
  );
}
{
  const at = (name, la, lo, by = 0) => [name, la, lo, `${la} ${lo}`, by];
  same(
    'two of one name that stand apart are told by where they stand, others keep their name',
    byPlace([
      at('A', 43.6508, -79.387),
      at('A', 43.6507, -79.3862),
      at('B', 30.2477, -97.804),
      at('B', 30.2511, -97.8066),
      at('C', 40, -80),
      at('C', 40.0001, -80),
      at('D', 40, -80),
      at('D', 41, -80),
      at('D', 42, -80),
      at('A', 50, -80, 1),
    ]).map(x => x[0]),
    ['A, the western one', 'A, the eastern one', 'B, the southern one', 'B, the northern one', 'C', 'C', 'D', 'D', 'D', 'A'],
  );
  same(
    'so are two of one name that are spelt differently, and a bare name next to one with words',
    byPlace([
      at('I-65 at EXIT 164 (US31)', 32.2656, -86.3547),
      at('I-65 at EXIT 164 (US 31)', 32.2665, -86.3567),
      at('US-131 @ I196, middle of the road', 42.9721, -85.6779),
      at('US-131 @ I-196', 42.9736, -85.6777),
      // words for both, or the same spot: nothing to add
      at('E, looking north', 40, -80),
      at('E, looking south', 41, -80),
      at('F', 40, -80),
      at('F, looking south', 40, -80),
      at('G', 40, -80),
      at('G, looking north', 41, -80),
      at('G, looking south', 42, -80),
    ]).map(x => x[0]),
    [
      'I-65 at EXIT 164 (US31), the eastern one',
      'I-65 at EXIT 164 (US 31), the western one',
      'US-131 @ I196, middle of the road, the southern one',
      'US-131 @ I-196, the northern one',
      'E, looking north',
      'E, looking south',
      'F',
      'F, looking south',
      'G',
      'G, looking north',
      'G, looking south',
    ],
  );
}
{
  // what is published: no two of one owner whose names a reader takes for one
  const { by, rows } = JSON.parse(await readFile(new URL('../data/cams.json', import.meta.url))).data;
  same(
    'in the list itself no two cameras of an owner have one name',
    [...Map.groupBy(rows, x => `${x[4]} ${reads(x[0])}`).values()]
      .filter(l => l.length > 1)
      .map(l => [by[l[0][4]], ...l.map(x => x[0])]),
    [],
  );
}
same(
  'a picture of one owner is there once; a camera with a video of its own stays with that',
  onePicture([
    cam('First', 'https://p.example/1.jpg', 0),
    cam('Again', 'https://p.example/1.jpg', 0),
    cam('Again with video', 'https://p.example/1.jpg', 0, 'https://p.example/1.m3u8'),
    cam('Of another owner', 'https://p.example/1.jpg', 1),
  ]).map(x => [x[0], x[3]]),
  [
    ['First', 'https://p.example/1.jpg'],
    ['Again with video', ''],
    ['Of another owner', 'https://p.example/1.jpg'],
  ],
);
same(
  'a folder is no picture: such a camera stays only with its video',
  tidy([
    ['Real', 40, -80, 'https://p.example/cams/1.jpg', '', 0],
    ['Folder', 40, -80, 'https://p.example/cams', '', 0],
    ['Folder and video', 40, -80, 'https://p.example/cams', 'https://p.example/2.m3u8', 0],
  ]),
  [
    ['Real', 40, -80, 'https://p.example/cams/1.jpg', 0],
    ['Folder and video', 40, -80, '', 0, 'https://p.example/2.m3u8'],
  ],
);
check(
  'owners of pictures have a pace: from the fastest, New York, to every ten minutes',
  ROADS.filter(o => o.pace).length > 25 && ROADS.every(o => !o.pace || (o.pace >= 10 && o.pace <= 600)),
  ROADS.map(o => [o.name, o.pace]),
);
same(
  'a stream belongs to the camera whose number is in its address',
  oneStream([
    cam('Camera PER-11-010, towards Roi Et', '', 0, 'https://t.example/PER_11_008.stream/a.m3u8'),
    cam('Camera PER-11-008, towards Bangkok', '', 0, 'https://t.example/PER_11_008.stream/a.m3u8'),
    cam('Another', '', 1, 'https://t.example/PER_11_008.stream/a.m3u8'),
  ]).map(x => x[0]),
  ['Camera PER-11-008, towards Bangkok', 'Another'],
);

same(
  'Thailand: a camera with the stream of another number is left out, the second one at a place is not',
  [
    ['PER-11-010 ทิศทางมุ่งหน้าเข้า จ.ร้อยเอ็ด', 'https://t.example/PER-11/PER_11_008.stream/a.m3u8'],
    ['PER-12-001 ทิศทาง', 'https://t.example/PER-11/PER_11_001.stream/a.m3u8'],
    ['PER-11-010 ทิศทาง', 'https://t.example/PER-11/PER_11_010_IN.stream/a.m3u8'],
    ['PER-11-123 ทิศทาง', 'https://t.example/PER-11/PER_11_023.stream/a.m3u8'],
    ['(กรุงเทพมหานคร) แยกประชานิเวศน์', 'https://t.example/other.stream/a.m3u8'],
  ].map(x => strayStream(...x)),
  [true, true, false, false, false],
);

/* ---------- states ---------- */
{
  const of = await stateFinder();
  same(
    'every place in the United States has its state, islands and coasts too',
    [
      of(37.71, -119.7),
      of(44.5, -110.8, 'WY,MT,ID'),
      of(34.0, -119.8),
      of(58.55, -155.8),
      of(46.2, -122.2),
      of(19.4, -155.3),
      of(18.3, -64.7, 'VI'),
      of(null, null, 'CA'),
      of(51.5, 0),
    ],
    ['California', 'Wyoming', 'California', 'Alaska', 'Washington State', 'Hawaii', 'US Virgin Islands', 'California', ''],
  );
}
clearInterval(alive);
done();
