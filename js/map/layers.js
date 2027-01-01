// The layer catalogue. Each layer says where its data comes from and how to describe one item.
//
// A layer: { id, name, color, note, load?, view?, every?, key?, needs? }
//   load()                      data for the whole world
//   view: { from, load(bounds, zoom, { signal }) }   data for the part in view, from that zoom on
//   every                       milliseconds between refreshes while it is on screen
//   key                         [[colour, meaning, some], ...] when colours differ. A meaning can be a function, for words that depend on the units.
//                               some: words for those of a group that have it, "with video", where "9 has video" would be no English
//   mixed                       how many of the first lines of the key are colours of its things, when the others are about something else
//   marks                       for each of these lines the shape of its dots ('worst', 'bad', 'dot') or 'stripes' for an area, for those who do not tell the colours apart (marks.js)
//   what                        what many of them are called in a group, when that is not the name
//   only                        [words, name]: a choice to show only a part. It is kept under that name, and load() looks it up
//   heavy                       true when it needs a file of more than half a megabyte: those start after the others
//   zoomTo                      how near "Go closer" leads at least, when its things have no address: 0 for what is as large as a country or only placed
//                               in the middle of one, then it goes two steps. Without it: 15 for dots, which shows the street, and 0 for areas and lines.
//                               A thing that is placed better or worse than the others says it itself, in what get(i) gives: see nearness() below
//   needs()                     a sentence when something must be set up first, otherwise ''
// What load gives back: { type: 'points' | 'lines' | 'areas' | 'raster' | 'tiles', n, get(i), id?(i), mode, updated, ... } and, when they apply,
//   asOf   date the content is really from      note   what a reader should know about its limits. A function, for words that depend on the units
//   left   how many items have no position      part   what did not load, so that a gap never looks like "nothing here"
//   cut    true when the source had more than it sent      text   shown in place of a count
//   moves  true when things move: the selected one is followed by its id      whole  true when a view load holds the whole world
//   box    [south, west, north, east] a view load covers   frame  which picture this is, so an unchanged one is not drawn again
//   t, frames  when the picture was taken, and those before it, oldest first: [{ t, tiles, tileSize }], for js/map/play.js. tileSize: 512 when they
//          may be half as sharp, for a source that draws each tile when it is asked for and takes long over it
//   brief(i)  only { kind, made, run } of what get(i) gives, for counting thousands of them where get(i) takes long
//   kind  the one kind of its things that is left, when somebody chose one (js/map/only.js), and all: the data with everything
//   twin  { of, is(i), words(n) }: things that another layer has as well, and that are left to it while it is on
//   name, key  in place of those of the layer, when they depend on what there is
//   course  what flownOn() of aloft.js needs to move each point on between two answers, or null for one that stands
//   same(i)  the numbers of all points that belong at the same spot      total  shown in place of n
//   nocluster  true: every point is drawn, however many      ring  true: rings instead of dots      grow  [zoom, radius, ...] of the dots
//   group  up to this zoom near points are one group with a number, however few there are (without it: from 120 on, and up to 13)
//   kinds  what the colours mean, in the form of the layer's key, where that key does not hold for these points
//   parts  [{ color, of }]: how many things of each colour a point with a weight stands for      mean  { of, steps, words }: groups show an average
//   heat   from 0 to 1 for each point: from far away a warmth, and only what has 1 is a dot      glow  a picture of the world to lay under the points
//   paths  shapes under the points, each with the number i of the point it belongs to and its part: cone, past, ahead or time. Or the part rim, which belongs to none: as far as the source tells
//   what  what the points are called in a group, when that is not the layer's name
//   here(l)  words for the points l in view, shown in place of how many they are      many(l)  how many things they stand for, when that is not one each
//   aged   when the source did not answer and its last answer from this device is shown: the time of that one
//   dots   true: areas also get a dot, to be found from far away      attribution  credit that must stand on the map itself
// 'tiles' are vector tiles of the source itself, which nobody has a list of: see js/map/photos.js.
//   faded  true for things that move and are shown where they were some time ago
// An item that get(i) gives can bring reach: how many km around it a faded circle goes. It can bring way(): { seen, usual }, where it has been and where it usually goes, as points [lon, lat]. It can bring own(): an element with a stop(), such as a player, shown under its title.
import { launchState, launchTime } from './launch.js';
import { harbours, portName } from './harbours.js';
import { before } from './play.js';
import { get, snap, manifest, hasRelay, oldAt } from '../core/net.js';
import { byCode, commonName, km, compass, STREET } from '../core/geo.js';
import { num, big, usd, ago, when, day, regionName, serverState, utc, plural, toDate } from '../core/dom.js';
import { area, dense, dist, height, imperial, rain, speed, spot, temp } from '../core/units.js';
import { get as pref } from '../core/store.js';
import { square, unpack } from './packed.js';
import { OTHER, SEVERAL, countriesIn, knownMaker, lower, maker } from './names.js';
import { GROUPS as CRIMES, LIVE } from '../crime/groups.js';
import { isChannel } from '../cams/camera.js';
import { flies, isMilitary, planeType } from './planes.js';
import { aloft, course, pace, REACH } from './aloft.js';
import {
  HIGH,
  askRoute,
  fast,
  isFlight,
  level,
  lines as flightLines,
  note as noteFlown,
  rim,
  routeFacts,
  routeOf,
  upTo as upInAir,
} from './flights.js';
import {
  BEFORE,
  LONGEST,
  SIZE,
  lasted,
  leftOut,
  losses,
  measure,
  percent,
  sizeName,
  sizeStep,
  suspects,
  upTo,
  weakName,
  withOthers,
} from './outages.js';

/* A point set: positions in typed arrays, descriptions made only when asked for. */
export function points(rows, la, lo, describe, meta = {}) {
  const ok = rows.filter(r => Number.isFinite(la(r)) && Number.isFinite(lo(r))),
    n = ok.length;
  const lat = new Float64Array(n),
    lon = new Float64Array(n);
  ok.forEach((r, i) => {
    lat[i] = la(r);
    lon[i] = lo(r);
  });
  return { type: 'points', n, lat, lon, rows: ok, left: rows.length - n, get: i => describe(ok[i]), ...meta };
}
export const fromSnap = s => ({
  mode: 'copy',
  updated: s.updated,
  source: s.source,
  url: s.url,
  asOf: s.asOf,
  note: s.note,
  part: s.late?.length ? `Older copy used for ${s.late.join(', ')}` : '',
});
export const live = (source, url) => ({ mode: 'live', updated: Date.now(), source, url });
const more = (n, shown) => (n > shown ? `\nand ${num(n - shown)} more` : '');
const F = (f, props) => ({ type: 'Feature', geometry: f, properties: props });

/* ---- OpenStreetMap through Overpass, for the area in view ---- */
const OVER = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
let ov = 0;
const PAUSE = 10; // seconds
const later = (ms, signal) =>
  new Promise((ok, no) => {
    const stop = () => (clearTimeout(t), no(new DOMException('Stopped', 'AbortError'))),
      t = setTimeout(() => (signal?.removeEventListener('abort', stop), ok()), ms);
    if (signal?.aborted) return stop();
    signal?.addEventListener('abort', stop, { once: true });
  });
/**
 * Asks OpenStreetMap. Gives an array of elements; its `server` is the host that answered, `partial` is true when it ran out of time.
 * Its servers are run by volunteers and often busy. With say(words) it waits and asks again, twice, and tells so.
 */
export async function overpass(q, { signal, say } = {}) {
  let last;
  for (let turn = 0; turn < (say ? 3 : 1); turn++) {
    if (turn) {
      say(`The server is busy, trying again in ${PAUSE} seconds`);
      await later(PAUSE * 1e3, signal);
      say('');
    }
    for (let i = 0; i < OVER.length; i++) {
      const at = (ov + i) % OVER.length;
      try {
        const j = await get(OVER[at], {
            method: 'POST',
            body: new URLSearchParams({ data: q }),
            src: 'Overpass (OpenStreetMap)',
            ttl: 3e5,
            timeout: 22000,
            signal,
          }),
          partial = /runtime error/i.test(j.remark || '');
        if (partial && !j.elements.length) throw new Error('OpenStreetMap is busy, try again in a minute');
        ov = at;
        return Object.assign(j.elements, { server: new URL(OVER[at]).hostname, partial });
      } catch (e) {
        if (e.name === 'AbortError' || e.status === 400) throw e; // a question it does not understand stays one
        last = e;
      }
    }
  }
  throw last;
}
export const osmLink = e => `https://www.openstreetmap.org/${e.type}/${e.id}`;
/* A little wider than the screen, so that small moves need no new question. */
export const box = b => {
  const h = (b.getNorth() - b.getSouth()) * 0.15,
    w = (b.getEast() - b.getWest()) * 0.15;
  return [
    Math.max(-90, b.getSouth() - h),
    Math.max(-180, b.getWest() - w),
    Math.min(90, b.getNorth() + h),
    Math.min(180, b.getEast() + w),
  ];
};
/* "dome" as "Dome" */
const cap = s => s && s[0].toUpperCase() + s.slice(1);
const ql = b => b.map(x => x.toFixed(4)).join(',');
/* OpenStreetMap puts one of these words in front of a tag when the thing is not standing there. */
const LIFE = {
  planned: 'Planned',
  proposed: 'Planned',
  construction: 'Being built',
  disused: 'Switched off',
  abandoned: 'Switched off',
  removed: 'Removed',
  was: 'Removed',
  demolished: 'Removed',
  razed: 'Removed',
};
const DEVICE = {
  alpr: 'License plate reader',
  gunshot_detector: 'Gunshot microphone',
  guard: 'Guard post',
  camera: 'Security camera',
};
/* What Flock sells under which name, as far as the tags tell them apart. */
const FLOCK = {
  alpr: 'Flock plate reader',
  gunshot_detector: 'Flock gunshot microphone (Raven)',
  camera: 'Flock video camera',
};
export function osmCam(e) {
  const t = e.tags || {},
    life = Object.keys(LIFE).find(k => t[k + ':man_made'] === 'surveillance') || '',
    v = k => t[k] ?? (life ? t[`${life}:${k}`] : undefined),
    word = k => v(k)?.replace(/_/g, ' '), // "traffic_signal"
    type = (v('surveillance:type') || 'camera').toLowerCase(),
    typed = maker(v('manufacturer') || v('brand') || (/\bflock\b/i.test(v('name')) ? 'Flock' : '')),
    made = !typed || knownMaker(typed) ? typed : OTHER,
    dir = v('direction') ?? v('camera:direction'),
    what =
      (made === 'Flock Safety' &&
        (/dock|drone/i.test(`${v('model')} ${v('name')} ${type}`) ? 'Flock drone dock' : FLOCK[type])) ||
      DEVICE[type] ||
      'Surveillance device';
  return {
    id: `${e.type}/${e.id}`,
    title: life ? `${what} (${LIFE[life].toLowerCase()})` : what,
    sub: [made, v('model')].filter(Boolean).join(' ') || 'Maker not recorded',
    made,
    run: v('operator'),
    kind: life ? LIFE[life] : DEVICE[type] || cap(word('camera:type') || type.replace(/_/g, ' ')),
    dir: parseFloat(dir),
    facts: [
      ['State', life && LIFE[life]],
      ['Made by', made === OTHER ? 'A maker that is not on the list here. OpenStreetMap has the name that was typed in' : made],
      ['Model', v('model')],
      ['Run by', v('operator')],
      ['Kind', cap(word('camera:type'))],
      ['Watches', cap(word('surveillance'))],
      ['Area', cap(word('surveillance:zone'))],
      ['Mounted on', cap(word('camera:mount'))],
      ['Direction', dir],
      ['Reference', v('ref')],
      ['Since', v('start_date')],
      ['Until', v('end_date')],
      ['Last checked', v('check_date') || v('survey:date')],
      ['Note', v('note') || v('description')],
      ['Mapped as', `${e.type} ${e.id}`],
    ],
    links: [['See it on OpenStreetMap', osmLink(e)]],
    source: 'OpenStreetMap volunteers',
  };
}
/* Devices as points that look where they look. */
const devicePoints = (l, meta) => ({
  ...points(
    l,
    x => x.lat,
    x => x.lon,
    osmCam,
    meta,
  ),
  dirs: l.map(x => parseFloat(x.tags?.direction ?? x.tags?.['camera:direction'])),
});
/** The devices OpenStreetMap answers with for the area in view. Asking for one more than is wanted shows whether there were more. */
async function devices(q, max, b, { signal, say }) {
  const e = await overpass(`[out:json][timeout:20];${q};out ${max + 1};`, { signal, say });
  return {
    ...devicePoints(e.slice(0, max), live('OpenStreetMap', 'https://www.openstreetmap.org/')),
    box: b,
    cut: e.length > max,
    part: e.partial ? 'OpenStreetMap ran out of time, so some are missing. Move closer' : '',
  };
}
/* A device out of a copy. Once somebody picks it, OpenStreetMap is asked what it says now, with the notes that are not in the copy. */
const copied = s => e => ({
  ...osmCam(e),
  async newest() {
    const [x] = await overpass(`[out:json][timeout:10];node(${e.id});out;`);
    return x
      ? osmCam(x)
      : { sub: 'OpenStreetMap no longer has this one. It was there when this copy was made.', facts: [['Copy from', day(s.asOf || s.updated)], ...osmCam(e).facts] }; // prettier-ignore
  },
});
const pieces = new Map(); // the last few, so that a small move does not read them again
/** The cameras in view, out of the small files of this site, one for each whole degree. Null when this site has no such files. */
async function camerasHere(b, signal) {
  const s = await snap('surv');
  if (!s.data.tiles) return null;
  const has = new Set(s.data.rows.map(r => square(r[0], r[1]))),
    want = [];
  for (let a = Math.floor(b[0]); a <= Math.floor(b[2]); a++)
    for (let o = Math.floor(b[1]); o <= Math.floor(b[3]); o++) if (has.has(`${a}_${o}`)) want.push(`${a}_${o}`);
  const l = await Promise.all(
    want.map(async k => {
      if (!pieces.has(k)) {
        const buf = await get(`data/surv/${k}.json.gz`, { as: 'buffer', ttl: 36e5, src: 'file:surv', signal });
        if (pieces.size > 7) pieces.delete(pieces.keys().next().value);
        pieces.set(k, unpack(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).json()));
      }
      return pieces.get(k);
    }),
  );
  const here = l.flat().filter(x => x.lat >= b[0] && x.lat <= b[2] && x.lon >= b[1] && x.lon <= b[3]);
  return { ...devicePoints(here, fromSnap(s)), get: i => copied(s)(here[i]), box: b };
}
/* One of the two lists of devices for the whole world. */
const deviceList = async k => {
  const s = await snap('devices'),
    l = unpack(s.data[k]);
  return { ...devicePoints(l, fromSnap(s)), get: i => copied(s)(l[i]) };
};
const grid = (id, one, many, text, zoomTo) => async () => {
  const s = await snap(id);
  return {
    ...points(
      s.data.rows,
      r => r[0],
      r => r[1],
      r => ({ title: plural(r[2], one, many), sub: 'in this square', text, zoomTo }),
      fromSnap(s),
    ),
    weight: s.data.rows.map(r => r[2]),
    total: s.data.total,
  };
};

/* ---- plate readers ---- */
const isFlock = b => maker(b) === 'Flock Safety';
/* The makers in a copy of the readers, in the order of its list. Anyone can type one into OpenStreetMap, and some type a joke about
   somebody. So one that is not known here counts only when several readers have it. */
const makersIn = new WeakMap();
export function makersOf(d) {
  if (!makersIn.has(d)) {
    const l = d.brand.map(maker),
      n = new Map();
    for (const r of [...d.rows, ...(d.planned || []), ...(d.gone || [])]) n.set(l[r[3]], (n.get(l[r[3]]) || 0) + 1);
    makersIn.set(
      d,
      l.map(m => (!m || knownMaker(m) || n.get(m) >= SEVERAL ? m : OTHER)),
    );
  }
  return makersIn.get(d);
}
/** One reader as the boards and the map show it. d: the data part of data/alpr.json. */
export function reader(d, r, state = '') {
  const made = makersOf(d)[r[3]],
    run = d.op[r[4]],
    x = r[6] || {},
    faces = (Array.isArray(r[5]) && r[5].length ? r[5] : [r[2]]).filter(a => a >= 0);
  return {
    id: `alpr/${r[0]},${r[1]}`,
    title: state ? `License plate reader (${state.toLowerCase()})` : 'License plate reader',
    sub: made || 'Maker not recorded',
    made,
    run,
    kind: state || 'Plate reader',
    dir: r[2] < 0 ? NaN : r[2],
    text: state ? '' : 'Photographs passing cars and records the plate, time and place.',
    facts: [
      ['State', state],
      ['Made by', made || 'Not recorded'],
      ['Model', x.model],
      ['Run by', run || 'Not recorded'],
      ['Kind of operator', x.type],
      ['Faces', faces.length ? faces.map(a => `${a}° (${compass(a)})`).join(', ') : 'Not recorded'],
      ['Mounted on', x.mount],
      ['Area', x.zone],
      ['Reference', x.ref],
      ['Since', x.start],
      ['Until', x.end],
      ['Last checked', x.checked && day(x.checked)],
      ['Marked on the map', x.noted && day(x.noted)],
    ],
    links: [
      x.id
        ? ['See it on OpenStreetMap', `https://www.openstreetmap.org/node/${x.id}`]
        : ['See it on DeFlock', `https://deflock.me/map#map=17/${r[0]}/${r[1]}`],
    ],
  };
}
/* Every reader. The file is large (about 1.5 MB to download), so from far away the small file with counts is used when there is one. */
async function readers(flock) {
  const s = await snap('alpr'),
    only = flock && new Set(s.data.brand.map((b, i) => (isFlock(b) ? i : -1))),
    use = flock ? s.data.rows.filter(r => only.has(r[3])) : s.data.rows;
  return {
    ...points(
      use,
      r => r[0],
      r => r[1],
      r => reader(s.data, r),
      fromSnap(s),
    ),
    dirs: use.map(r => r[2]),
    whole: true,
  };
}
const alprLayer = flock => ({
  async load() {
    if (!(await manifest(6e5).catch(() => null))?.alprgrid?.updated) return readers(flock);
    const s = await snap('alprgrid'),
      k = flock ? 3 : 2,
      rows = s.data.rows.filter(r => r[k] > 0);
    return {
      ...points(
        rows,
        r => r[0],
        r => r[1],
        r => ({
          title: plural(r[k], 'plate reader'),
          sub: 'in this square',
          text: 'Move closer to see each reader.',
          zoomTo: 11,
        }),
        fromSnap(s),
      ),
      weight: rows.map(r => r[k]),
      total: rows.reduce((n, r) => n + r[k], 0),
    };
  },
  view: { from: 8, load: () => readers(flock) },
});
/* Planned and removed readers from the copy; from close up OpenStreetMap itself, for every kind of device. */
const PLAN = '#ffe066',
  PAST = '#8d99b3',
  /* While nobody has marked anything as planned, the layer is only about what was taken away, and says so. */
  lifeWords = (d, kinds) => {
    const plans = d.colors.includes(PLAN),
      cams = kinds.some(k => !/plate reader/i.test(k));
    return {
      ...d,
      ...(!plans && d.n > 0 && { name: cams ? 'Removed cameras and plate readers' : 'Removed plate readers' }),
      key: [plans && [PLAN, 'Planned or being built'], d.colors.includes(PAST) && [PAST, 'Removed or switched off']].filter(
        Boolean,
      ),
    };
  };
const goneLayer = {
  async load() {
    const [s, d] = await Promise.all([snap('alpr'), snap('devices')]),
      word = r => LIFE[r[6]?.tag] || r.s,
      readers = [
        ...(s.data.planned || []).map(r => Object.assign([...r], { s: 'Planned' })),
        ...(s.data.gone || []).map(r => Object.assign([...r], { s: 'Removed' })),
      ].map(r => ({ lat: r[0], lon: r[1], show: () => reader(s.data, r, word(r)), plan: r.s === 'Planned' })),
      others = unpack(d.data.marked).map(e => {
        const x = copied(d)(e);
        return { lat: e.lat, lon: e.lon, show: () => x, plan: /^(Planned|Being)/.test(x.kind), name: x.title };
      }),
      list = [...readers, ...others];
    return lifeWords(
      {
        ...points(
          list,
          r => r.lat,
          r => r.lon,
          r => r.show(),
          fromSnap(s),
        ),
        colors: list.map(r => (r.plan ? PLAN : PAST)),
        note: 'Only what volunteers have marked, so most are missing.',
      },
      list.map(r => r.name || 'License plate reader'),
    );
  },
};
/* ---- police technology ---- */
const TECH = {
  bwc: 'Body-worn Cameras',
  gun: 'Gunshot Detection',
  alprp: 'Automated License Plate Readers',
  drone: 'Drones',
  face: 'Face Recognition',
  stingray: 'Cell-site Simulator',
  rtcc: 'Real-Time Crime Center',
  fusionc: 'Fusion Center',
  reg: 'Camera Registry',
  predict: 'Software-Directed Policing',
  video: 'Video Analytics',
  search: 'Third-party Investigative Platforms',
};
/** Where a record of data/atlas.json stands on the map, in words, and how near one has to come to see that. */
export const placedIn = r =>
  r[9] === 'county'
    ? { words: 'Middle of the county, not the device', zoomTo: 9 }
    : { words: 'Middle of the town, not the device', zoomTo: 11 };
const tech = k => async () => {
  const s = await snap('atlas'),
    id = s.data.tech.indexOf(TECH[k]),
    rows = s.data.rows.filter(r => r[0] === id);
  return {
    ...points(
      rows,
      r => r[4],
      r => r[5],
      r => ({
        title: r[1],
        sub: `${r[2]}, ${r[3]}`,
        run: r[1],
        made: maker(s.data.vendor[r[6]]),
        kind: TECH[k],
        text: r[7],
        facts: [
          ['Technology', TECH[k]],
          ['Vendor', maker(s.data.vendor[r[6]])],
          ['Place', `${r[2]}, ${r[3]}`],
          ['Position', placedIn(r).words],
        ],
        zoomTo: placedIn(r).zoomTo,
        links: [
          ['Read the source', r[8]],
          ['Atlas of Surveillance', 'https://atlasofsurveillance.org/'],
        ],
        send: ['org', r[1]],
      }),
    ),
    ...fromSnap(s),
  };
};

/* ---- undersea cables ---- */
/* d: the data part of data/cables.json. A cable: id, n(ame), c(olour), g(eometry) and, when its own page has been read: km, y(ear),
   p(lanned), o(wners), m(akers), at: the places where it comes ashore, as numbers in the list of landings. */
const cableSub = c => {
  const last = new Date().getFullYear();
  return [c.p || c.y > last ? `Planned${c.y ? ` for ${c.y}` : ''}` : c.y > 0 && `In use since ${c.y}`, c.km > 0 && dist(c.km)].filter(Boolean).join(', '); // prettier-ignore
};
function cable(d, i) {
  const c = d.cables[i],
    at = c.at || [];
  return {
    id: c.id,
    title: c.n,
    sub: cableSub(c) || 'Undersea internet cable',
    kind: 'Cable',
    lit: c.g,
    facts: [
      ['Length', c.km > 0 && dist(c.km)],
      [c.p || c.y > new Date().getFullYear() ? 'Planned for' : 'In use since', c.y > 0 && c.y],
      [/,/.test(c.o) ? 'Owners' : 'Owner', c.o],
      ['Built by', c.m],
      ['Comes ashore', at.length > 0 && plural(at.length, 'place')],
    ],
    members: at.length > 0 && {
      title: 'Where it comes ashore',
      l: at.map(k => ({
        title: d.landings[k][0],
        open: () => [landing(d, k), [d.landings[k][2], d.landings[k][1]]],
      })),
    },
    links: [['Details on Submarine Cable Map', 'https://www.submarinecablemap.com/submarine-cable/' + c.id]],
    send: ['phrase', c.n],
  };
}
const ashore = new WeakMap(); // the cables of each landing point, worked out once for a copy
function landing(d, k) {
  if (!ashore.has(d)) {
    const m = new Map();
    d.cables.forEach((c, i) => c.at?.forEach(x => m.set(x, [...(m.get(x) || []), i])));
    ashore.set(d, m);
  }
  const [name, , , id] = d.landings[k],
    l = ashore.get(d).get(k) || [];
  return {
    title: name,
    sub: l.length
      ? `${plural(l.length, 'undersea cable')} ${l.length === 1 ? 'comes' : 'come'} ashore here`
      : 'Where undersea cables come ashore',
    kind: 'Landing point',
    lit: l.flatMap(i => d.cables[i].g),
    members: l.length > 0 && {
      title: 'Cables that come ashore here',
      l: l.map(i => ({
        title: d.cables[i].n,
        sub: cableSub(d.cables[i]),
        open: () => [cable(d, i), [d.landings[k][2], d.landings[k][1]]],
      })),
    },
    links: id ? [['Details on Submarine Cable Map', 'https://www.submarinecablemap.com/landing-point/' + id]] : [],
  };
}
/* ---- things known only by country ---- */
/** One point for each country, with its rows. code(row) gives codes or names. Rows without a country are counted in `left`. */
async function byCountry(rows, code, describe, meta) {
  const m = await byCode(),
    g = new Map();
  let placed = 0;
  for (const r of rows) {
    const cs = [code(r)]
      .flat()
      .map(c => m.get(String(c || '').toUpperCase()) || m.get(String(c || '').toLowerCase()))
      .filter(Boolean);
    if (cs.length) placed++;
    for (const k of new Set(cs)) (g.get(k) || g.set(k, []).get(k)).push(r);
  }
  const list = [...g];
  return {
    ...points(
      list,
      x => x[0].y,
      x => x[0].x,
      x => describe(x[0], x[1]),
    ),
    id: i => list[i][0].a2,
    weight: list.map(x => x[1].length),
    total: placed,
    many: l => new Set(l.flatMap(i => list[i][1])).size, // one that names several countries is still one
    left: rows.length - placed,
    leftWhy: 'not tied to one country',
    ...meta,
  };
}
/** Internet Outage Detection and Analysis. Its server keeps one answer for everybody, together with the permission for the site
 * that happened to ask first, so other sites are refused. `for` is a number made from this site's address: it keeps our answers apart. */
const own = [...location.origin].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
export const ioda = (path, o) =>
  get(`https://api.ioda.inetintel.cc.gatech.edu/v2/${path}&for=${own}`, { src: 'IODA (Georgia Tech)', ttl: 6e5, ...o });
/** What IODA listens to, by its own short names. */
export const SIGNALS = {
  bgp: 'Routes announced (BGP)',
  'ping-slash24': 'Networks answering (ping)',
  'merit-nt': 'Background traffic (telescope)',
  gtr: 'Google traffic',
  'gtr-norm': 'Google traffic',
  'gtr-sarima': 'Google traffic',
};
/** Every drop of a whole country that IODA lists for the last four weeks: { rows, from, until }, in seconds. */
async function recentDrops() {
  const until = Math.floor(Date.now() / 6e5) * 600,
    most = 5000, // in one answer, the oldest first
    ask = async days => {
      const from = until - days * 86400,
        j = await ioda(`outages/events?entityType=country&from=${from}&until=${until}&limit=${most}`, { timeout: 45000 });
      return { rows: j.data || [], from, until };
    },
    all = await ask(28); // as many days as it gives for all countries at once
  return all.rows.length < most ? all : ask(8);
}
const HALF = 1800, // half an hour, the step in which the signals are read
  LONG = 99 * 86400; // IODA gives less than 100 days of a signal in one answer
/** These drops with what the signals themselves show of them (see measure), because IODA's list does not say how deep a drop was nor, for some,
 * when it was over. A drop whose signal did not load stays as it was. Fails only when none loaded. */
export async function looked(rows, until) {
  const signals = new Map(),
    jobs = [];
  for (const x of rows) (signals.get(x.datasource) || signals.set(x.datasource, []).get(x.datasource)).push(x);
  for (const [source, l] of signals) {
    const from = Math.floor((Math.min(...l.map(x => x.start)) - BEFORE) / HALF) * HALF,
      codes = [...new Set(l.map(x => x.location.slice(-2)))].sort(),
      parts = Array.from({ length: Math.ceil((until - from) / LONG) }, (_, i) => [
        from + i * LONG,
        Math.min(until, from + (i + 1) * LONG),
      ]);
    // over more than a week it takes no more than 20 countries at once
    for (let i = 0; i < codes.length; i += 20) {
      const some = codes.slice(i, i + 20),
        theirs = l.filter(x => some.includes(x.location.slice(-2))),
        needed = ([a, b]) => theirs.some(x => x.start - BEFORE < b && x.start + Math.min(x.duration, LONGEST) > a);
      jobs.push(
        Promise.all(
          parts
            .filter(needed)
            .map(([a, b]) =>
              ioda(
                `signals/raw/country/${some}?from=${a}&until=${b}&datasource=${source}&maxPoints=${Math.ceil((b - a) / HALF)}`,
                { timeout: 45000 },
              ),
            ),
        ),
      );
    }
  }
  const got = await Promise.allSettled(jobs);
  if (got.length && got.every(x => x.reason)) throw got[0].reason;
  return measure(
    rows,
    got.flatMap(x => x.value || []).flatMap(x => (x.data || []).flat()),
  );
}
/** Every drop of a whole country in the last four weeks, those of the last `days` days looked at in the signals: { rows, from, until }. */
export async function outageDrops(days) {
  const { rows, from, until } = await recentDrops(),
    // the map, the colours and the list of what happens now ask for the same week, so that it is loaded once
    some = new Set(suspects(rows, Math.max(from, until - Math.max(7, days) * 86400), until)),
    seen = await looked([...some], until);
  return { rows: [...rows.filter(x => !some.has(x)), ...seen], from, until };
}
/** Says which signals did not load, so that what fell in them is missing, or nothing. */
export const unreadWords = l =>
  l.length ? `Drops seen in ${[...new Set(l.map(x => SIGNALS[x] || x))].join(' and ')} are missing: the signal did not load` : '';
const WEAK =
  'Only Google traffic or background traffic fell. That happens often without an outage, for example on a holiday, so this is drawn small.';
/** By GDELT's group. Its own words sound like facts ("Armed fighting"), but a machine reading of a news story can only be a possibility. */
const REPORT = {
  14: 'Protest',
  17: 'Possible arrest or seizure',
  18: 'Possible violent crime',
  19: 'Possible fighting',
  20: 'Possible mass killing',
};
/** OONI's cases, the one that began last first. */
export const newestFirst = l => [...l].sort((a, b) => String(b.s || '').localeCompare(String(a.s || '')));
const lines = (rows, f) => rows.slice(0, 12).map(f).join('\n') + more(rows.length, 12);

/* ---- satellites ---- */
let sat;
export async function satellites() {
  sat ||= import('../../vendor/satellite.js');
  const S = await sat;
  const f = await snap('sats'),
    all = f.data.map(o => ({ o, kind: o.kind, rec: S.json2satrec(o) }));
  const at = (x, t) => {
    const p = S.propagate(x.rec, t)?.position;
    if (!p) return null;
    const g = S.eciToGeodetic(p, S.gstime(t));
    return [S.degreesLong(g.longitude), S.degreesLat(g.latitude), g.height];
  };
  const now = new Date(),
    pos = all.map(x => ({ x, p: at(x, now) })).filter(q => q.p);
  return {
    ...points(
      pos,
      q => q.p[1],
      q => q.p[0],
      q => {
        const m = +q.x.o.MEAN_MOTION;
        return {
          title: q.x.o.OBJECT_NAME,
          sub: q.x.kind,
          kind: q.x.kind,
          facts: [
            ['Height', dist(q.p[2], 0)],
            ['One orbit takes', (1440 / m).toFixed(0) + ' min'],
            ['Tilt of orbit', q.x.o.INCLINATION.toFixed(1) + '°'],
            ['Catalogue number', q.x.o.NORAD_CAT_ID],
            ['Launch', q.x.o.OBJECT_ID],
            ['Orbit measured', `${when(utc(q.x.o.EPOCH))} (${ago(utc(q.x.o.EPOCH))})`],
          ],
          text: 'Position worked out from the latest published orbit.',
          links: [['On N2YO', 'https://www.n2yo.com/satellite/?s=' + q.x.o.NORAD_CAT_ID]],
          // worked out only for the one that is picked: it is slow for hundreds
          track: () =>
            Array.from({ length: 96 }, (_, i) => at(q.x, new Date(+now + (i * 6e4 * (1440 / m)) / 95)))
              .filter(Boolean)
              .map(p => [p[0], p[1]]),
        };
      },
    ),
    id: i => pos[i].x.o.NORAD_CAT_ID,
    moves: true,
    // worked out this moment, from orbits that are a little older
    ...fromSnap(f),
    mode: 'live',
    updated: Date.now(),
    source: `${f.source}, orbits from ${ago(f.asOf || f.updated)}`,
  };
}
/* Fine dust, by the limits the United States set for a whole day. */
const AIR = [
  ['#4caf50', 'Good, up to 9 µg/m³'],
  ['#ffd54f', 'Moderate, to 35'],
  ['#ff9800', 'Unhealthy for sensitive people, to 55'],
  ['#f4511e', 'Unhealthy, to 125'],
  ['#b04fd0', 'Very unhealthy, to 225'],
  ['#7e1f3d', 'Hazardous, above 225'],
];
/* What power plants run on: [colour, words, the names in the list]. What is in none of them is the last one. */
const FUELS = [
  ['#ffe14d', 'Solar', 'Solar'],
  ['#7df0dc', 'Wind', 'Wind'],
  ['#3f97ff', 'Water', 'Hydro', 'Wave and Tidal'],
  ['#c86bff', 'Nuclear', 'Nuclear'],
  ['#ff9642', 'Gas', 'Gas'],
  ['#a87b5b', 'Coal', 'Coal'],
  ['#f0483e', 'Oil', 'Oil', 'Oil shale', 'Petroleum coke'],
  ['#6fc24a', 'Plants, wood and waste', 'Biomass', 'Waste', 'Waste heat'],
  ['#c9ccd6', 'Storage, heat of the earth, others'],
];
const SHUT = ['#77738a', 'Shut nuclear plant'];
const fuelColor = f => (FUELS.find(x => x.includes(f, 2)) || FUELS.at(-1))[0];
const STRONG = 100; // megawatts: about the strongest three of a hundred fires
const GIBS = (l, z, t, ext) => [
  `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${l}/default/${t}/GoogleMapsCompatible_Level${z}/{z}/{y}/{x}.${ext}`,
];
/** When NASA's newest picture of a layer was taken, "2026-12-29T19:10:00Z" or, for daily pictures, "2026-12-29". */
async function newestPicture(l, z) {
  const d = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10),
    x = await get(
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/1.0.0/${l}/default/GoogleMapsCompatible_Level${z}/all/${d(-4)}--${d(1)}.xml`,
      { as: 'text', src: 'NASA GIBS', ttl: 24e4 },
    ),
    // "start/end/step, start/end/step": the latest end is the newest picture
    ends = (x.match(/<Domain>([^<]*)</)?.[1] || '')
      .split(',')
      .map(p => p.trim().split('/'))
      .map(p => p[1] || p[0])
      .filter(Boolean)
      .sort();
  if (!ends.length) throw new Error('NASA lists no picture for the last days');
  return ends.at(-1);
}
const picture =
  (layer, maxzoom, source, { opacity = 1, ext = 'png', daily } = {}) =>
  async () => {
    let t = await newestPicture(layer, maxzoom);
    // today's picture is still being put together, strip by strip
    const full = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    if (daily && t > full) t = full;
    return {
      type: 'raster',
      tiles: GIBS(layer, maxzoom, t, ext),
      frame: t,
      maxzoom,
      opacity,
      attribution: source,
      ...live(source, 'https://worldview.earthdata.nasa.gov/'),
      text: daily ? day(t) : when(t),
      ...(!daily && {
        t: Date.parse(t),
        frames: before(Date.parse(t)).map(b => ({ t: b, tiles: GIBS(layer, maxzoom, new Date(b).toISOString().slice(0, 19) + 'Z', ext) })), // prettier-ignore
      }),
    };
  };

/** The newest picture of the European weather satellite above 0 degrees. Its service draws every tile when it is asked for. */
async function meteosat() {
  const x = await get(
      'https://view.eumetsat.int/geoserver/mtg_fd/rgb_geocolour/wms?service=WMS&version=1.3.0&request=GetCapabilities',
      {
        as: 'text',
        src: 'EUMETSAT',
        ttl: 24e4,
      },
    ),
    t = x.match(/<Dimension name="time" default="([\dT:.Z-]+)"/)?.[1];
  if (!t) throw new Error('EUMETSAT names no picture right now');
  const tiles = t => [
    'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&layers=mtg_fd:rgb_geocolour&styles=' +
      `&format=image/png&transparent=true&crs=EPSG:3857&width=256&height=256&bbox={bbox-epsg-3857}&time=${t}`,
  ];
  return {
    type: 'raster',
    tiles: tiles(t),
    t: Date.parse(t),
    frames: before(Date.parse(t)).map(b => ({ t: b, tiles: tiles(new Date(b).toISOString()), tileSize: 512 })),
    frame: t,
    maxzoom: 7,
    opacity: 0.9,
    attribution: 'EUMETSAT',
    ...live('EUMETSAT', 'https://view.eumetsat.int/'),
    text: when(t),
  };
}

/** The newest close-up pictures, with the day the one in the middle of the map was taken. */
const fresh = kind => async (b, z, o) => {
  const { freshView } = await import('./fresh.js'),
    d = await freshView(kind, b, z, o);
  return {
    ...d,
    text: d.taken ? day(d.taken) : d.lost ? 'Date not known' : `None in ${d.days} days`,
  };
};

/* ---- ships and aircraft ---- */
const SHIP = t =>
  ({
    30: 'Fishing boat',
    31: 'Tug',
    32: 'Tug',
    33: 'Dredger',
    35: 'Military ship',
    36: 'Sailing boat',
    37: 'Pleasure boat',
    50: 'Pilot boat',
    51: 'Rescue boat',
    52: 'Tug',
    53: 'Port boat',
    55: 'Police boat',
  })[t] ||
  { 4: 'Fast ferry', 6: 'Passenger ship', 7: 'Cargo ship', 8: 'Tanker' }[Math.floor(t / 10)] ||
  'Ship, type not sent';
const SAILING = [
  'Under way',
  'At anchor',
  'Not under command',
  'Hard to steer',
  'Held by its depth',
  'Moored',
  'Aground',
  'Fishing',
  'Sailing',
];
/* Ships pack the expected arrival into one number: month, day, hour, minute. */
const eta = n => {
  const [mo, d, hr, mi] = [n >> 16, (n >> 11) & 31, (n >> 6) & 31, n & 63];
  return mo && d && hr < 24 && mi < 60
    ? `${d} ${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[mo - 1]} ${hr}:${String(mi).padStart(2, '0')} UTC`
    : '';
};
async function ships() {
  const u = 'https://meri.digitraffic.fi/api/ais/v1/',
    src = 'Digitraffic (ships near Finland)',
    [p, v] = await Promise.all([
      get(u + 'locations', { src, ttl: 45e3 }),
      get(u + 'vessels', { src, ttl: 9e5 }).catch(() => null),
    ]),
    names = new Map((v || []).map(x => [x.mmsi, x])),
    // a ship that has been silent for an hour is no longer where it was
    rows = p.features.filter(f => Date.now() - f.properties.timestampExternal < 36e5);
  return {
    ...points(
      rows,
      f => f.geometry.coordinates[1],
      f => f.geometry.coordinates[0],
      f => {
        const q = f.properties,
          s = names.get(f.mmsi) || {},
          kind = s.shipType ? SHIP(s.shipType) : 'Ship',
          facts = () => {
            const port = portName(s.destination);
            return [
              ['Kind', kind],
              ['State', SAILING[q.navStat]],
              ['Speed', q.sog < 102 ? q.sog.toFixed(1) + ' knots' : 'Not sent'],
              ['Course', q.cog < 360 ? `${q.cog.toFixed(0)}° (${compass(q.cog)})` : 'Not sent'],
              [port.startsWith('between') ? 'Sails' : 'Bound for', port || s.destination],
              ['As the crew typed it', port && s.destination],
              ['Expects to arrive', s.eta ? eta(s.eta) : null],
              [
                'Depth below water',
                s.draught ? (imperial() ? height(s.draught / 10) : `${(s.draught / 10).toFixed(1)} m`) : null,
              ],
              ['Call sign', s.callSign],
              ['IMO number', s.imo || null],
              ['MMSI number', f.mmsi],
              ['Heard', ago(q.timestampExternal)],
            ];
          };
        return {
          id: f.mmsi,
          title: s.name || `Ship ${f.mmsi}`,
          seen: q.timestampExternal,
          sub: `${kind}, ${q.sog < 0.5 ? 'not moving' : q.sog.toFixed(1) + ' knots'}`,
          kind,
          facts: facts(),
          // the codes of ports have their names in a list of their own, which comes when a ship is pressed
          ...(/(?<![A-Z])[A-Z]{2}[ _]?[A-Z2-9]{3}(?![A-Z0-9])/.test(s.destination) &&
            !portName(s.destination) && { newest: () => harbours().then(() => ({ facts: facts() })) }),
          text: 'Name, destination and arrival are typed in by the crew and are not always kept up to date.',
          send: ['vessel', s.imo ? 'IMO ' + s.imo : s.name || 'MMSI ' + f.mmsi],
          links: [['Look it up on MarineTraffic', 'https://www.marinetraffic.com/en/ais/details/ships/mmsi:' + f.mmsi]],
        };
      },
    ),
    id: i => rows[i].mmsi,
    arrows: rows.map(({ properties: q }) => [q.heading < 360 ? q.heading : q.cog < 360 ? q.cog : 0, q.sog < 0.5 ? 0.6 : 0.95]),
    icon: 'ship',
    moves: true,
    ...live('Fintraffic / digitraffic.fi, CC BY 4.0', 'https://www.digitraffic.fi/en/marine-traffic/'),
    part: v ? '' : 'Ship names did not load',
  };
}
/* [address, callsign, registration, type, lat, lon, height, speed, heading, heard]; height, speed and heading are null when not sent */
const plane = a => [
  a.hex,
  (a.flight || '').trim(),
  a.r || '',
  a.t || '',
  a.lat,
  a.lon,
  a.alt_baro === 'ground' ? 0 : (a.alt_baro ?? a.alt_geom ?? null),
  a.gs ?? null,
  a.track ?? a.true_heading ?? null,
  Date.now() - (a.seen_pos || 0) * 1000,
];
/* What is known about an aircraft in a copy: where it was then, and how far it can have come since at the speed it had. */
function planeThen(a, updated) {
  const fact = [a[6] === 0 ? 'Stood here' : 'Was here', `${when(updated)}, ${ago(updated)}`],
    far = ((a[7] || 0) * 1.852 * (Date.now() - toDate(updated))) / 36e5; // from knots
  if (a[6] === 0) return { fact, text: 'It can have taken off since.' };
  if (!far || far > 3000) return { fact, text: 'It can be anywhere by now.' };
  const text = `At the speed it had, it can be up to ${dist(+far.toPrecision(2))} away by now: the faded circle.`;
  return { fact, text, reach: far };
}
const planeLayer = (r, text, meta) => ({
  ...points(
    r,
    a => a[4],
    a => a[5],
    (a, { fact, ...then } = meta.mode === 'copy' ? planeThen(a, meta.updated) : {}) => {
      const sign = (a[1] || '').trim(),
        goes = meta.mode === 'live' && isFlight(sign),
        told = () => routeFacts(routeOf(sign), a[4], a[5]).facts,
        facts = () => [
          ...(fact ? [fact] : []),
          ...told(),
          ['Call sign', a[1]],
          ['Registration', a[2]],
          ['Type', planeType(a[3])],
          ['Height', upInAir(a[6])],
          ['Speed', fast(a[7])],
          ['Heading', a[8] == null ? 'Not sent' : `${Math.round(a[8])}° (${compass(a[8])})`],
          ['Transponder code', a[0]],
        ],
        words = () =>
          [
            told().length && 'Airline and route are the usual ones of this flight number, from adsbdb, which volunteers keep.',
            text,
          ]
            .filter(Boolean)
            .join(' ');
      return {
        id: a[0],
        title: a[1] || a[2] || a[0],
        sub: [planeType(a[3]), a[2]].filter(Boolean).join(', '),
        kind: planeType(a[3]) || 'Type not sent',
        facts: facts(),
        text: words(),
        ...then,
        ...(meta.mode === 'live' && { way: () => flightLines(a[0], sign, a[4], a[5]) }),
        // the route comes from another source, and only for an aircraft that somebody has pressed
        ...(goes &&
          routeOf(sign) === undefined && { newest: () => askRoute(sign).then(() => ({ facts: facts(), text: words() })) }),
        send: a[2] ? ['aircraft', a[2]] : a[1] ? ['flight', a[1]] : null,
        links: [
          [
            `Track on ${meta.source}`,
            meta.source === 'adsb.fi' ? 'https://globe.adsb.fi/?icao=' + a[0] : 'https://adsb.lol/?icao=' + a[0],
          ],
        ],
      };
    },
    meta,
  ),
  id: i => r[i][0],
  // the live ones go on between two answers
  ...(meta.mode === 'live' && { course: r.map(a => course(a[4], a[5], a[6] === 0 ? 0 : a[7], a[8], a[9])) }),
  arrows: r.map(a => [a[8] || 0, 0.9]),
  icon: 'plane',
  faded: meta.mode === 'copy',
  moves: true,
});
/* A question is about a little more than the screen, so that a small move needs no new one. */
async function planesInView(b, z, { signal }) {
  const c = b.getCenter(),
    [south, west, north, east] = box(b),
    far = km(c.lat, c.lng, north, east) / 1.852, // one of the four corners, and the others are as far, or nearly
    wide = Math.max(far, km(c.lat, c.lng, south, west) / 1.852),
    at = {
      lat: Math.max(-89, Math.min(89, c.lat)).toFixed(2),
      lon: (((((c.lng + 180) % 360) + 360) % 360) - 180).toFixed(2),
      far: Math.min(REACH, Math.ceil(wide) + 1),
    },
    f = await aloft(at, signal),
    rows = f.list.filter(a => a.lat != null && flies(a)).map(plane);
  noteFlown(rows);
  return {
    ...planeLayer(
      rows,
      'Heard by volunteers’ receivers. Aircraft that broadcast nothing, and places without a receiver, are missing.',
      live(f.name, f.url),
    ),
    colors: rows.map(a => HIGH[level(a[6])][0]),
    // where the screen is wider than what the feed gives, its edge is drawn: outside of it nothing is known
    paths: wide > REACH ? rim(+at.lat, +at.lon, REACH * 1.852) : [],
    ...(wide <= REACH && { box: [south, west, north, east] }),
    note: () =>
      [wide > REACH && `Only inside the dashed circle, ${dist(460)} around the middle of the map`, f.note]
        .filter(Boolean)
        .join('. '),
  };
}

/** For layers whose last answer is kept on this device: without a connection that one is shown, as the copy it is. */
const aged = (...answers) => {
  const at = Math.min(...answers.map(a => (a && oldAt(a)) || Infinity));
  return at < Infinity ? { mode: 'copy', updated: new Date(at).toISOString(), aged: at } : {};
};
/* ---- disasters ---- */
/** How strong it is, in plain words. GDACS writes "Magnitude 4.7M, Depth:10km" and "Medium impact for agricultural drought in 24432 km2". */
function strength(type, d) {
  const n = +d?.severity,
    deep = /Depth:\s*([\d.]+)/.exec(d?.severitytext || '')?.[1];
  if (!(n > 0)) return null; // for floods and volcanoes it sends 0
  if (type === 'EQ') return `Magnitude ${n.toFixed(1)}${deep ? `, ${dist(+deep)} deep` : ''}`;
  if (type === 'TC') return `Winds up to ${speed(n)}`;
  if (type === 'WF') return `About ${area(n / 100)} burnt`;
  if (type === 'DR') return `Fields in about ${area(n)} are too dry`;
  return d.severitytext;
}
/* In lists of countries a place that belongs to none of them leaves a gap: "Colombia, , Ecuador". */
const named = s => (s || '').split(',').map(x => x.trim().replace(/\s+/g, ' ')).filter(Boolean).join(', '); // prettier-ignore
/**
 * From when until when. What lasts for weeks is looked at again every day or so, and its "end" is only the day of the newest look. Its
 * dates are days and no times: the 21st is the 21st everywhere, and not the evening before in America.
 */
export function lasts(p, from, to, at) {
  const slow = /^(DR|FL|WF)$/.test(p.eventtype),
    [first, last] = [p.fromdate, p.todate].map(t => String(t || '').slice(0, 10));
  if (from === to) return [['When', slow ? day(first) : when(from)]];
  const on = slow && at > Date.now() - 3 * 864e5 && to > Date.now() - 4 * 864e5;
  return [
    ['From', slow ? day(first) : when(from)],
    on
      ? ['Until', `Going on, last assessed ${day(last)}`]
      : [to > Date.now() ? 'Expected until' : 'Until', slow ? day(last) : when(to)],
  ];
}
/**
 * GDACS gives the strong alerts (Red and Orange) of the whole year in one list, and what is going on now, mostly small, in another.
 * Both are read, and everything that ended more than four days ago is left out.
 */
async function disasters() {
  const u = 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/',
    o = { src: 'GDACS', ttl: 5e5 },
    l = await Promise.allSettled([
      get(u + 'SEARCH?eventlist=EQ;TC;FL;VO;DR;WF', { ...o, last: 'gdacs-strong' }),
      get(u + 'EVENTS4APP', { ...o, last: 'gdacs-now' }),
    ]);
  if (l.every(p => p.reason)) throw l[0].reason;
  const seen = new Map();
  for (const p of l)
    for (const f of p.value?.features || []) {
      const q = f.properties;
      if (f.geometry?.type === 'Point' && utc(q.todate) > Date.now() - 4 * 864e5) seen.set(q.eventtype + q.eventid, f);
    }
  return {
    rows: [...seen.values()],
    old: aged(...l.map(p => p.value)),
    part: l[0].reason ? 'The list of strong alerts did not load' : l[1].reason ? 'The list of small alerts did not load' : '',
  };
}
/* ---- weather warnings ---- */
/** Most US warnings name counties or sea areas and carry no outline. The outlines come from a second service, joined by number or by area. */
async function weather() {
  const arc =
      'https://services9.arcgis.com/RHVPKKiFTONKtxq3/arcgis/rest/services/NWS_Watches_Warnings_v1/FeatureServer/6/query?where=1%3D1&outFields=Uid,Affected&f=geojson&geometryPrecision=2&maxAllowableOffset=0.02',
    [a, s] = await Promise.allSettled([
      get('https://api.weather.gov/alerts/active?status=actual', {
        src: 'US National Weather Service',
        ttl: 24e4,
        timeout: 45000,
      }),
      get(arc, { src: 'US warning areas (Esri)', ttl: 9e5, timeout: 45000 }),
    ]);
  if (a.reason) throw a.reason;
  const by = new Map();
  for (const f of s.value?.features || [])
    if (f.geometry) by.set(f.properties.Affected, f.geometry).set(f.properties.Uid, f.geometry);
  const all = a.value.features.map(f => ({
      p: f.properties,
      g: f.geometry || by.get(f.properties.id.split('.840.0.')[1]) || by.get(f.properties.areaDesc),
    })),
    f = all.filter(x => x.g);
  return { f, left: all.length - f.length, part: s.reason ? 'The outlines of counties and sea areas did not load' : '' };
}
/* ---- wind ---- */
/* Each point counts as one question of the 10,000 a day that one address may ask, so few are asked for, and what is known is kept: each
   step is half of the one before, so that the points of a wide view are among those of a closer one. "lat,lon" -> { t, x, at } */
const WIND = new Map(),
  MOST = 60; // points in one view
async function wind(b, z, { signal }) {
  const wide = Math.min(360, b.getEast() - b.getWest()),
    high = b.getNorth() - b.getSouth();
  let step = 32;
  while ((wide / step < 5 || high / step < 4) && (wide / step) * (high / step) * 4 <= MOST) step /= 2;
  const want = [];
  for (let la = Math.ceil(Math.max(-80, b.getSouth()) / step) * step; la <= Math.min(80, b.getNorth()); la += step)
    for (let i = 0, lo = Math.ceil(b.getWest() / step) * step; lo <= b.getEast() && i < 360 / step; lo += step, i++)
      // the view can run past the date line, the service only knows -180 to 180
      want.push(`${la.toFixed(3)},${(((((lo + 180) % 360) + 360) % 360) - 180 || 0).toFixed(3)}`);
  const old = Date.now() - 36e5, // the model is worked out once an hour
    ask = want.filter(k => !(WIND.get(k)?.t > old)).slice(0, MOST);
  let part = '';
  if (ask.length) {
    const col = i => ask.map(k => k.split(',')[i]).join(',');
    try {
      const j = [
        await get(
          `https://api.open-meteo.com/v1/forecast?latitude=${col(0)}&longitude=${col(1)}&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m`,
          { src: 'Open-Meteo', signal },
        ),
      ].flat();
      if (WIND.size > 3000) WIND.clear();
      // drawn where we asked: the service answers with the middle of its own square
      j.forEach((x, i) => x?.current && WIND.set(ask[i], { t: Date.now(), x, at: ask[i].split(',').map(Number) }));
    } catch (e) {
      // what was asked before still says something, unless there is nothing of it here
      if (e.name === 'AbortError' || !want.some(k => WIND.has(k))) throw e;
      part = `Some arrows are missing or older: ${lower(e.message)}`;
    }
  }
  const l = want.map(k => WIND.get(k)).filter(Boolean);
  return {
    ...points(
      l,
      w => w.at[0],
      w => w.at[1],
      ({ x }) => ({
        title: speed(x.current.wind_speed_10m),
        sub: `From the ${compass(x.current.wind_direction_10m)}`,
        kind: 'Wind',
        facts: [
          ['Gusts', speed(x.current.wind_gusts_10m)],
          ['Model time', when(utc(x.current.time), true)],
        ],
      }),
      live('Open-Meteo', 'https://open-meteo.com/'),
    ),
    note: () => `At ${height(10)} above the ground`,
    part,
    nocluster: true,
    arrows: l.map(({ x }) => [(x.current.wind_direction_10m + 180) % 360, Math.min(1.4, 0.5 + x.current.wind_speed_10m / 50)]),
    text: 'on',
  };
}
/* ---- humanitarian ---- */
/**
 * WHO's outbreak notices of the last twelve months, newest first, with the countries each title names. A title such as "Yellow fever - WHO
 * African Region" names none: then those its summary names count, and `told` is missing.
 */
export async function outbreakNotices() {
  // the day, not the moment: an address that stays the same can be answered from memory
  const since = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10),
    [j, names] = await Promise.all([
      get(
        `https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDate%20desc&$top=100&$filter=PublicationDate%20gt%20${since}T00:00:00Z&$select=Title,PublicationDate,ItemDefaultUrl,Summary,DonId`,
        { src: 'WHO', ttl: 36e5, last: 'who' },
      ),
      byCode(),
    ]);
  const list = j.value.map(x => {
    const text = (x.Summary || '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
      told = countriesIn(x.Title, names);
    return {
      id: x.DonId || x.ItemDefaultUrl,
      title: x.Title,
      at: x.PublicationDate,
      text,
      url: 'https://www.who.int/emergencies/disease-outbreak-news/item' + x.ItemDefaultUrl,
      places: told.length ? told : countriesIn(text, names),
      ...(told.length && { told: 1 }),
    };
  });
  return Object.assign(list, { old: aged(j) });
}
/**
 * Red Cross appeals that have not ended yet. Amounts are in Swiss francs. A regional appeal is filed under the country whose office
 * runs it: the one for Ukraine under Hungary. So `at` holds the countries it is for: those of the emergency it belongs to, or those
 * its name tells. `filed` is the name of the country it is filed under, when that is another one. unsure: which countries it is for did
 * not load, so it stands where it is filed.
 */
export async function openAppeals() {
  const go = 'https://goadmin.ifrc.org/api/v2/',
    o = { src: 'IFRC GO', ttl: 36e5 },
    [list, names] = await Promise.all([
      get(`${go}appeal/?limit=500&end_date__gt=${new Date().toISOString().slice(0, 10)}`, o).then(j => j.results),
      byCode(),
    ]),
    code = c => names.get(c?.iso) || names.get(c?.iso3);
  return Promise.all(
    list.map(async x => {
      const home = code(x.country),
        named = countriesIn(x.name, names);
      let at = named.length ? named : home ? [home] : [];
      let unsure = false;
      // only the few large appeals whose name does not settle it are worth a question of their own
      if (x.event && x.atype === 1 && !named.includes(home)) {
        const ask = async (kind, field) => {
          const e = await get(`${go}${kind}/?limit=1&id=${x.event}`, o);
          return [...new Set((e.results?.[0]?.[field] || []).map(code).filter(Boolean))];
        };
        try {
          // the short answer often has more countries than the full one, and sometimes none
          let l = await ask('event/mini', 'countries_for_preview');
          if (!l.length) l = await ask('event', 'countries');
          if (l.length) at = l;
        } catch {
          unsure = !named.length; // it stands where it is filed, which may be the wrong place
        }
      }
      return { ...x, at, filed: home && !at.includes(home) ? commonName(home) : '', unsure };
    }),
  );
}
/** UN aid plans of this year, each with the money that has come in (`got`). In the first weeks of a year few are out yet, so last
 * year's are added and named as such. */
export async function aidPlans() {
  const y = new Date().getFullYear(),
    funds = Promise.allSettled([y, y - 1].map(received)),
    ask = n =>
      get('https://api.hpc.tools/v2/public/plan/year/' + n, { src: 'UN OCHA (HPC)', ttl: 36e5 }).then(j =>
        j.data.map(p => ({ ...p, y: n })),
      );
  let plans = await ask(y),
    years = `${y}`;
  if (plans.length < 15) {
    const had = new Set(plans.map(p => p.id)),
      old = (await ask(y - 1)).filter(p => !had.has(p.id));
    if (old.length) {
      plans = [...plans, ...old];
      years = `${y - 1} and ${y}`;
    }
  }
  const [f, m] = await Promise.all([funds, byCode()]),
    // the app has its own names for them: "Syrian Arab Republic" is Syria everywhere else
    called = l => commonName(m.get(l.iso3) || m.get(l.name.toLowerCase())) || l.name,
    part = f.some(p => p.reason) ? 'What has come in did not load' : '';
  return {
    plans: plans.map(p => ({
      ...p,
      at: [...new Set((p.locations || []).filter(l => l.name).map(called))],
      got: part ? null : f.reduce((n, m) => n + (m.value.get(p.id) || 0), 0),
    })),
    years,
    part,
  };
}
/** Money received by each plan in one year, in US dollars, by the number of the plan. A plan over two years has some in both. */
const received = y =>
  get(`https://api.hpc.tools/v1/public/fts/flow?year=${y}&groupby=plan`, {
    src: 'UN OCHA (HPC)',
    ttl: 36e5,
    timeout: 40000,
  }).then(
    j =>
      new Map(
        (j.data.report3.fundingTotals.objects[0]?.singleFundingObjects || []).filter(x => x.id).map(x => [x.id, x.totalFunding]),
      ),
  );
/** How far a plan is paid for, such as "47%". Blank when either figure is missing. */
export const paidShare = p =>
  p.got != null && p.revisedRequirements > 0 ? Math.round((p.got / p.revisedRequirements) * 100) + '%' : '';

/* Cameras. roadCam: [name, latitude, longitude, picture, owner, video, 1 if that was off when last asked, date of a picture older than
   a day]. viewCam: [..., owner, YouTube video or channel, page, park, volcano or place, area, date of the picture, 1 if it stands only
   somewhere in that park]. pace: after how many seconds each owner makes a new picture. */
const inTurn = r => / in turn$/.test(r[0]); // one film of several cameras, so it has no single place
export const roadCam = (by, r, pace = []) => ({
  id: r[3] || r[5],
  title: r[0],
  named: true, // a name of its own, also where it begins like those of many things: "5th Ave & Union St", "Aurora Ave N"
  sub: by[r[4]],
  run: by[r[4]],
  by: by[r[4]], // the source of it in a case
  la: r[1],
  lo: r[2],
  kind: r[5] && !r[6] ? 'Traffic camera with video' : 'Traffic camera',
  img: r[3],
  liveImg: !!r[3],
  pace: pace[r[4]],
  rough: inTurn(r) ? 'the place is written in the picture' : null,
  ...(inTurn(r) && { zoomTo: 11 }), // it stands somewhere on the way that these cameras look at
  video: r[5],
  dark: !!r[6],
  date: r[7],
  facts: [['Run by', by[r[4]]]],
  links: [r[3] && ['Open the picture', r[3]]].filter(Boolean),
});
const ownPage = r =>
  /explore\.org/.test(r[6])
    ? 'The park’s video has ended. Explore.org, which runs this camera, shows its live cameras on its own page.'
    : 'This camera can only be watched on its own page.';
export const viewCam = (by, r, pace = []) => ({
  id: r[3] || r[5] || r[6],
  title: r[0],
  named: true,
  sub: r[7] || by[r[4]],
  run: by[r[4]],
  by: by[r[4]],
  la: r[1],
  lo: r[2],
  kind: ['Park camera', 'Volcano camera', 'Camera on a buoy', 'Volcano camera'][r[4]] || 'River, harbour or city camera',
  img: r[3],
  liveImg: !!r[3],
  pace: pace[r[4]],
  rough: inTurn(r) ? '' : r[10] ? 'somewhere in this park' : null,
  // of a park, of several rivers, or of the sea around a buoy the closest picture would show a wood, a field or nothing but water
  ...((inTurn(r) && { zoomTo: 9 }) || (r[10] && { zoomTo: 10 }) || (r[4] === 2 && { zoomTo: 0 })),
  yt: r[5],
  date: r[9],
  page: !isChannel(r[5]) && r[6],
  facts: [
    ['Run by', by[r[4]]],
    ['Place', r[10] ? 'Somewhere in ' + r[7] : r[7]],
  ],
  text: r[3] || r[5] ? '' : ownPage(r),
  links: [
    r[6] && !isChannel(r[5]) && ['Its own page', r[6]],
    r[3] && ['Open the picture', r[3]],
    r[5] && ['Open on YouTube', isChannel(r[5]) ? r[6] + '/live' : 'https://www.youtube.com/watch?v=' + r[5]],
  ].filter(Boolean),
});

const G = (id, name, layers) => ({ id, name, layers });
const crime = () => import('../crime/layer.js'); // only fetched when somebody opens that section
const usa = () => import('./usa.js');
const hazards = () => import('./hazards.js');
const conflict = () => import('./conflict.js');
/** "Drought in A, B, C, D, E" as "Drought in A, B and 3 more countries": the full list stands in the panel. */
export const fewPlaces = t => {
  const [, what, list] = /^(.+? in )(.+)$/.exec(t) || [],
    l = (list || '').split(/,\s*/).filter(Boolean);
  return l.length > 3 ? `${what}${l[0]}, ${l[1]} and ${l.length - 2} more countries` : t;
};
export const GROUPS = [
  G('mine', 'My investigation', [
    {
      id: 'mycase',
      name: 'My case',
      color: '#8a4dff',
      what: 'items of your case',
      note: 'What has a position in the open investigation, and the links between the places: full lines are certain, dashed ones are likely or run through another item, such as a company with two offices',
      every: 4000, // it is on this device, and changes while one works on it
      load: async () => (await import('../inv/onmap.js')).caseLayer(),
    },
  ]),
  G('cams', 'Type of camera', [
    {
      id: 'surv',
      name: 'Security cameras',
      color: '#f0b541',
      note: 'From OpenStreetMap. Counts from far away, each camera from close up. Plate readers have their own layer',
      load: async () => {
        const d = await grid('surv', 'camera or sensor', 'cameras and sensors', 'Move closer to see each camera.', 13)();
        // copies made before plate readers were taken out count them here too
        return (await snap('surv')).data.noalpr ? d : { ...d, note: d.note || 'This copy still counts plate readers as well' };
      },
      view: {
        from: 12.5,
        load: async (m, z, { signal, say }) => {
          const b = box(m),
            ask = () =>
              devices(`node["man_made"="surveillance"]["surveillance:type"!="ALPR"](${ql(b)})`, 3000, b, { signal, say });
          try {
            return (await camerasHere(b, signal)) || (await ask());
          } catch (e) {
            if (e.name === 'AbortError' || e.status !== 404) throw e;
            return ask(); // the count is here, but its files are not
          }
        },
      },
    },
    {
      id: 'alpr',
      name: 'License plate readers',
      color: '#ff6b57',
      note: 'Cameras that read number plates, from OpenStreetMap',
      heavy: true,
      ...alprLayer(false),
    },
    {
      id: 'cams',
      heavy: true,
      name: 'Live traffic cameras',
      color: '#4fc3f7',
      note: 'From the road authorities of 35 cities, states, provinces and countries. A new picture is fetched as often as they make one.',
      key: [
        ['#c6ff4d', 'Has video', 'with video'],
        ['#4fc3f7', 'Sends pictures', 'with pictures only'],
      ],
      load: async () => {
        const s = await snap('cams');
        return {
          ...points(
            s.data.rows,
            r => r[1],
            r => r[2],
            r => roadCam(s.data.by, r, s.data.pace),
            fromSnap(s),
          ),
          colors: s.data.rows.map(r => (r[5] && !r[6] ? '#c6ff4d' : '#4fc3f7')),
        };
      },
    },
    {
      id: 'views',
      name: 'Parks, volcanoes and sea',
      what: 'cameras in parks, at volcanoes and at sea',
      color: '#7ddc8a',
      note: 'Cameras of US national parks, volcano observatories in the US and New Zealand, ocean buoys, and rivers and harbours in other countries',
      load: async () => {
        const s = await snap('views');
        return points(
          s.data.rows,
          r => r[1],
          r => r[2],
          r => viewCam(s.data.by, r, s.data.pace),
          fromSnap(s),
        );
      },
    },
    {
      id: 'photos',
      name: 'Street photos',
      color: '#ff8f33',
      note: 'From Panoramax, where people and towns share photos of streets, with faces and plates blurred. No line or dot means that nobody has added any',
      key: [
        ['#ff8f33', 'Photo'],
        ['#b28dff', '360° photo'],
      ],
      view: { from: 12, load: async () => (await import('./photos.js')).streetPhotos() },
    },
  ]),
  G('cell', 'Phone cells', [
    {
      id: 'cells',
      heavy: true,
      name: 'Phone cells',
      color: '#9be564',
      note: 'What phones connect to, from OpenCelliD. One mast has many cells: one for each network, band and direction.',
      load: grid('cells', 'phone cell', 'phone cells', 'Move closer to see each mast.', 12),
      view: { from: 11.5, load: async b => (await import('./cells.js')).cellsHere(b) },
    },
  ]),
  G('flock', 'Flock Safety', [
    {
      id: 'flock',
      name: 'Flock plate cameras',
      color: '#ff8fa3',
      note: 'Plate readers whose maker is recorded as Flock',
      heavy: true,
      ...alprLayer(true),
    },
    {
      id: 'flockother',
      name: 'Other Flock equipment',
      what: 'pieces of Flock equipment',
      color: '#d98cff',
      note: 'Video cameras, gunshot microphones and drone docks on OpenStreetMap',
      load: () => deviceList('flock'),
    },
    {
      id: 'gone',
      name: 'Planned and removed',
      what: 'cameras and plate readers',
      color: '#ffe066',
      note: 'Plate readers and cameras that are not up yet, or no longer there',
      key: [
        ['#ffe066', 'Planned or being built'],
        ['#8d99b3', 'Removed or switched off'],
      ],
      heavy: true,
      ...goneLayer,
    },
  ]),
  G(
    'police',
    'Police technology (US)',
    [
      ['alprp', 'Plate reader programs', '#d6457e'],
      ['face', 'Face recognition', '#7d86ff'],
      ['stingray', 'Fake cell towers', '#d7b9ac'],
      ['drone', 'Police drones', '#82aaff'],
      ['bwc', 'Body cameras', '#7fdbca'],
      ['gun', 'Gunshot detection', '#b98063'],
      ['rtcc', 'Real-time crime centers', '#ff5874'],
      ['fusionc', 'Police fusion centers', '#ffffcc'],
      ['reg', 'Private camera sign-ups', '#3ddc5a'],
      ['predict', 'Predictive policing', '#bd75ae'],
      ['video', 'Video analysis software', '#9eaf5a'],
      ['search', 'Police data-search tools', '#ffd6f5'],
    ].map(([k, name, color]) => ({ id: 'p_' + k, name, color, heavy: true, load: tech(k) })),
  ),
  G('net', 'Internet', [
    {
      id: 'cables',
      name: 'Internet cables',
      color: '#5aa9ff',
      note: 'Undersea cables',
      load: async () => {
        const s = await snap('cables');
        return {
          type: 'lines',
          n: s.data.cables.length,
          fc: {
            type: 'FeatureCollection',
            features: s.data.cables.map((c, i) => F({ type: 'MultiLineString', coordinates: c.g }, { i, color: c.c })),
          },
          get: i => cable(s.data, i),
          ...fromSnap(s),
        };
      },
    },
    {
      id: 'landings',
      name: 'Cable landing points',
      color: '#a9d2ff',
      zoomTo: 11,
      note: 'Where undersea cables come ashore',
      load: async () => {
        const s = await snap('cables');
        return points(
          s.data.landings,
          r => r[1],
          r => r[2],
          r => landing(s.data, s.data.landings.indexOf(r)),
          fromSnap(s),
        );
      },
    },
    {
      id: 'outages',
      name: 'Internet outages',
      color: '#ff5d8f',
      zoomTo: 0,
      note: 'Countries with drops in the last 24 hours. The larger the circle, the more was gone',
      every: 6e5,
      load: async () => {
        const [{ rows, until }, m] = await Promise.all([outageDrops(1), byCode()]),
          { lands, shared, unread } = losses(rows, until - 86400, until),
          line = x => `${upTo(x.deep)} for ${lasted(x.secs)}`,
          dots = points(
            lands.map(x => ({ ...x, c: m.get(x.cc) })),
            x => x.c?.y,
            x => x.c?.x,
            ({ cc, weak, drops }) => {
              const x = drops[0];
              return {
                id: cc,
                title: regionName(cc),
                sub: weak
                  ? `Drop in ${weakName(x).replace('Background', 'background traffic')}`
                  : `${sizeName(x)} drop: ${line(x)}`,
                kind: 'Outage',
                seen: until * 1e3,
                facts: [
                  ['Fell by', upTo(x.deep)],
                  ['Lasted', x.secs > 86000 ? 'All of these 24 hours' : `${lasted(x.secs)} of these 24 hours`],
                  ['Began', when(x.start * 1e3)],
                  ['Seen in', SIGNALS[x.datasource] || x.datasource],
                  ...drops
                    .slice(1, 6)
                    .map(y => ['Also', `${line(y)}, ${when(y.start * 1e3)}, ${SIGNALS[y.datasource] || y.datasource}`]),
                  drops.length > 6 && ['Not listed', plural(drops.length - 6, 'more drop')],
                ].filter(Boolean),
                text: weak ? WEAK : [x.others && withOthers(x.others), SIZE].filter(Boolean).join(' '),
                board: ['outages', cc],
                links: [['Open in IODA', 'https://ioda.inetintel.cc.gatech.edu/country/' + cc]],
              };
            },
            live('IODA', 'https://ioda.inetintel.cc.gatech.edu/'),
          );
        return {
          ...dots,
          note: [leftOut(shared, when), unreadWords(unread)].filter(Boolean).join('. '),
          size: dots.rows.map(x => (x.weak ? 0.12 : [0.12, 0.3, 0.6, 1][sizeStep(x.drops[0])])),
        };
      },
    },
    {
      id: 'censor',
      name: 'Censorship reports',
      color: '#ffb454',
      zoomTo: 0,
      note: 'Written up by OONI',
      load: async () => {
        const s = await snap('ooni');
        return byCountry(
          newestFirst(s.data),
          r => r.cc,
          (c, r) => ({
            title: commonName(c),
            sub: plural(r.length, 'blocking report'),
            kind: 'Censorship',
            text: lines(r, x => `• ${x.t} (from ${day(x.s) || 'an unknown day'}${x.e ? ` to ${day(x.e)}` : ', no end given'})`),
            links: r.slice(0, 12).map(x => [x.t, 'https://explorer.ooni.org/findings/' + (x.slug || x.id)]),
          }),
          fromSnap(s),
        );
      },
    },
    {
      id: 'dcs',
      name: 'Data centres and exchanges',
      color: '#8be9c4',
      note: 'From PeeringDB, where networks write down themselves where they are. An exchange is where networks hand traffic to each other. It stands on the map in each building it has equipment in',
      key: [
        ['#8be9c4', 'Data centre'],
        ['#ffb3f0', 'With an exchange inside', 'with an exchange'],
      ],
      load: async () => {
        // it answers a large question only once an hour for one address, and asks to keep the answer for a day
        const ask = (what, fields) =>
            get(`https://www.peeringdb.com/api/${what}?fields=${fields}`, { src: 'PeeringDB', ttl: 36e5, timeout: 40000, last: 'peeringdb-' + what, young: 864e5 }), // prettier-ignore
          [fac, ix, where] = await Promise.allSettled([
            ask('fac', 'id,name,latitude,longitude,country,city,net_count,org_name'),
            ask('ix', 'id,name,name_long,net_count,website'),
            ask('ixfac', 'ix_id,fac_id'),
          ]);
        if (fac.reason) throw fac.reason;
        const bare = ix.reason || where.reason,
          from = Math.min(...[fac, ix, where].map(x => (x.value && oldAt(x.value)) || Infinity)),
          of = new Map((ix.value?.data || []).map(x => [x.id, x])),
          inside = new Map(); // building -> its exchanges, the largest first
        for (const x of where.value?.data || [])
          if (of.has(x.ix_id)) inside.set(x.fac_id, [...(inside.get(x.fac_id) || []), of.get(x.ix_id)]);
        for (const l of inside.values()) l.sort((a, b) => b.net_count - a.net_count);
        const d = points(
          fac.value.data,
          x => x.latitude || NaN,
          x => x.longitude || NaN,
          x => {
            const l = inside.get(x.id) || [];
            return {
              title: x.name,
              sub: [x.city, regionName(x.country)].filter(Boolean).join(', '),
              run: x.org_name,
              kind: l.length ? 'Data centre with an exchange' : 'Data centre',
              facts: [
                ['Owner', x.org_name],
                ['Networks inside', num(x.net_count)],
                [l.length === 1 ? 'Exchange inside' : 'Exchanges inside', l.length > 0 && l.map(e => `${e.name} (${plural(e.net_count, 'network')})`).join(', ')], // prettier-ignore
              ],
              links: [
                ['PeeringDB page', 'https://www.peeringdb.com/fac/' + x.id],
                ...l.slice(0, 5).map(e => [e.name, 'https://www.peeringdb.com/ix/' + e.id]),
              ],
              send: ['org', x.org_name],
            };
          },
          live('PeeringDB', 'https://www.peeringdb.com/'),
        );
        return {
          ...d,
          // the exchanges can come later than the buildings, and then it is another picture
          ...(from < Infinity && { mode: 'copy', updated: new Date(from).toISOString(), frame: `${from} ${!bare}` }),
          ...(from < Date.now() - 864e5 && { aged: from }), // asked again today, without an answer
          brief: i => ({
            run: d.rows[i].org_name,
            kind: inside.has(d.rows[i].id) ? 'Data centre with an exchange' : 'Data centre',
          }),
          colors: d.rows.map(x => (inside.has(x.id) ? '#ffb3f0' : '#8be9c4')),
          part: bare ? `The list of exchanges did not load, so only the buildings are shown (${lower(bare.message)})` : '',
        };
      },
    },
    {
      id: 'anchors',
      name: 'Measuring stations',
      color: '#c3a6ff',
      zoomTo: 10,
      note: 'RIPE Atlas anchors',
      load: async () => {
        const u = p =>
            get(`https://atlas.ripe.net/api/v2/anchors/?page_size=500&page=${p}&format=json`, { src: 'RIPE Atlas', ttl: 36e5 }),
          a = await u(1),
          rest = await Promise.allSettled(Array.from({ length: Math.min(9, Math.ceil(a.count / 500) - 1) }, (_, i) => u(i + 2))),
          lost = rest.filter(p => p.reason).length;
        return points(
          [a, ...rest.map(p => p.value)]
            .filter(Boolean)
            .flatMap(x => x.results)
            .filter(x => !x.is_disabled && x.geometry),
          x => x.geometry.coordinates[1],
          x => x.geometry.coordinates[0],
          x => ({
            title: x.hostname,
            sub: x.company || 'Measuring station',
            run: x.company,
            kind: 'Measuring station',
            facts: [
              ['City', x.city],
              ['Address', x.ip_v4],
              ['Network', x.as_v4 && 'AS' + x.as_v4],
              ['Since', day(x.date_live)],
            ],
            send: x.ip_v4 && ['ip', x.ip_v4],
            links: [['On RIPE Atlas', 'https://atlas.ripe.net/probes/' + x.probe]],
          }),
          {
            ...live('RIPE Atlas', 'https://atlas.ripe.net/'),
            part: lost ? `${lost} of ${rest.length + 1} parts of the list did not load` : '',
          },
        );
      },
    },
    {
      id: 'devices',
      name: 'Devices you searched',
      color: '#fff27a',
      zoomTo: 10,
      note: 'From the Devices tab',
      load: async () =>
        points(
          pref('devices', []),
          x => x.lat,
          x => x.lon,
          x => ({
            title: x.ip,
            sub: x.org || 'Address',
            seen: x.at,
            kind: 'Device',
            facts: [
              ['Open ports', (x.ports || []).join(', ') || 'None seen'],
              ['Network', x.org],
              ['Looked up', ago(x.at)],
            ],
            text: 'Placed by address, so it shows the area and not the building.',
            send: ['ip', x.ip],
          }),
          { mode: 'yours', source: 'Your searches' },
        ),
    },
  ]),
  G('attack', 'Cyber attacks', [
    {
      id: 'ransom',
      name: 'Ransomware victims',
      color: '#e17177',
      zoomTo: 0,
      note: 'Victims that the gangs name themselves, by country',
      load: async () => {
        const s = await snap('ransomware');
        return byCountry(
          s.data,
          r => r[2],
          (c, r) => ({
            title: commonName(c),
            sub: plural(r.length, 'recent claim'),
            kind: 'Ransomware',
            text: lines(
              r,
              x => `• ${x[0]} (${x[1]}, ${day(x[4])}${x[6] === 'domain' ? ', country guessed from its web address' : ''})`,
            ),
            links: [['ransomware.live', 'https://www.ransomware.live/map']],
          }),
          fromSnap(s),
        );
      },
    },
    {
      id: 'c2',
      name: 'Botnet control servers',
      color: '#ff9d5c',
      zoomTo: 0,
      note: 'Listed by abuse.ch, by country. A short list: often most of them are already offline',
      load: async () => {
        const s = await snap('c2'),
          up = x => serverState(x[2], x[7]) === 'Online',
          last = r => r.map(x => x[7]).filter(Boolean).sort().at(-1); // prettier-ignore
        return byCountry(
          s.data,
          r => r[4],
          (c, r) => ({
            title: commonName(c),
            sub: [
              plural(r.length, 'control server'),
              r.some(up) ? `${r.filter(up).length} online` : last(r) && `last seen online ${day(last(r))}`,
            ]
              .filter(Boolean)
              .join(', '),
            kind: 'Botnet server',
            text: lines(
              r,
              x =>
                `• ${x[0]}:${x[1]} ${x[5]} (${x[3]}, ${up(x) ? 'online, ' : ''}last seen online ${day(x[7]) || 'at an unknown time'})`,
            ),
            send: ['ip', r[0][0]],
          }),
          fromSnap(s),
        );
      },
    },
    {
      id: 'scan',
      name: 'Busiest scanning addresses',
      color: '#e6ff5c',
      zoomTo: 10,
      note: 'Top 20 reported to SANS today',
      load: async () => {
        const a = await get('https://isc.sans.edu/api/topips/records/20?json', { src: 'SANS Internet Storm Center', ttl: 18e5 });
        const g = (
          await Promise.allSettled(
            a.map(x => get('https://ipwho.is/' + x.source, { src: 'ipwho.is', ttl: 864e5 }).then(w => ({ ...x, w }))),
          )
        ).map((x, i) => x.value || a[i]);
        return points(
          g,
          x => x.w?.latitude ?? NaN,
          x => x.w?.longitude ?? NaN,
          x => ({
            title: x.source,
            sub: x.w.connection?.org,
            kind: 'Scanner',
            facts: [
              ['Reports today', num(x.reports)],
              ['Targets', num(x.targets)],
              ['Network', `AS${x.w.connection?.asn} ${x.w.connection?.org}`],
              ['Place', `${x.w.city}, ${x.w.country}`],
            ],
            text: 'Often a hired or hijacked machine. The place is where the address is registered.',
            send: ['ip', x.source],
          }),
          live('SANS ISC', 'https://isc.sans.edu/'),
        );
      },
    },
  ]),
  G('sat', 'Satellite pictures', [
    {
      id: 'viirs',
      name: 'The Earth by day',
      color: '#7dc4ff',
      note: 'Newest full day, true colour, from NOAA-20',
      every: 36e5,
      load: picture('VIIRS_NOAA20_CorrectedReflectance_TrueColor', 9, 'NASA GIBS', { ext: 'jpg', daily: true }),
    },
    {
      id: 'goese',
      name: 'Americas now',
      color: '#56b6c2',
      note: 'GOES-East, a new picture every 10 minutes',
      every: 6e5,
      load: picture('GOES-East_ABI_GeoColor', 7, 'NASA GIBS / NOAA', { opacity: 0.9 }),
    },
    {
      id: 'goesw',
      name: 'Pacific now',
      color: '#5c8df0',
      note: 'GOES-West, a new picture every 10 minutes',
      every: 6e5,
      load: picture('GOES-West_ABI_GeoColor', 7, 'NASA GIBS / NOAA', { opacity: 0.9 }),
    },
    {
      id: 'himawari',
      name: 'Asia clouds now',
      color: '#b8c7e0',
      note: 'Himawari, a new picture every 10 minutes. The colours are how cold the top of a cloud is, not rain or heat on the ground',
      key: [
        ['#c2c2c2', 'Low cloud, or ground without cloud'],
        ['#0086bd', () => `High cloud, ${temp(-20)} to ${temp(-35)} at its top`],
        ['#4dff00', () => `Higher, ${temp(-35)} to ${temp(-50)}`],
        ['#ffc800', () => `Very high, ${temp(-50)} to ${temp(-57)}`],
        ['#e60000', () => `Colder than ${temp(-57)}: the tops of strong storms`],
        ['#f272c3', () => `Black, white and pink, colder than ${temp(-70)}: the strongest storms`],
      ],
      every: 6e5,
      load: picture('Himawari_AHI_Band13_Clean_Infrared', 6, 'NASA GIBS / JMA', { opacity: 0.6 }),
    },
    {
      id: 'meteosat',
      name: 'Europe and Africa now',
      color: '#6fa3e0',
      note: 'Meteosat, with the Middle East, a new picture every 10 minutes. By night, city lights are laid under the clouds',
      every: 6e5,
      load: meteosat,
    },
    {
      id: 'night',
      name: 'City lights',
      color: '#ffe29a',
      note: 'One picture put together from 2016',
      load: async () => ({
        type: 'raster',
        tiles: GIBS('VIIRS_Black_Marble', 8, '2016-01-01', 'png'),
        frame: '2016',
        maxzoom: 8,
        opacity: 1,
        attribution: 'NASA GIBS',
        mode: 'fixed',
        source: 'NASA GIBS',
        text: '2016',
      }),
    },
    {
      id: 'fresh',
      name: 'Newest clear photo',
      color: '#8fd694',
      note: 'Sentinel-2, sharp enough for streets and large ships, new every few days. For close up.',
      view: { from: 8, every: 36e5, load: fresh('photo') },
    },
    {
      id: 'radar',
      name: 'Radar, through clouds',
      color: '#cfd8e6',
      note: 'Sentinel-1 radar also sees at night. It shows how rough things are, not their colours. For close up.',
      key: [
        ['#0b0b0b', 'Smooth: calm water, runways, wet sand'],
        ['#7d7d7d', 'Rough: fields, forest, waves'],
        ['#ffffff', 'Hard and upright: buildings, ships, steep slopes'],
      ],
      view: { from: 7, every: 36e5, load: fresh('radar') },
    },
  ]),
  G('space', 'Space', [
    {
      id: 'sats',
      name: 'Satellites overhead',
      color: '#d6e4ff',
      zoomTo: 0,
      note: 'Stations, science, weather, GPS and bright satellites. Moves every 15 seconds.',
      every: 15e3,
      load: satellites,
    },
    {
      id: 'aurora',
      name: 'Aurora forecast',
      color: '#6dffb0',
      zoomTo: 0, // a grid of 1 by 2 degrees
      note: 'For the next 30 to 90 minutes. The brighter, the more likely, if the sky is dark and clear',
      key: [
        ['#22b27a', '10%'],
        ['#6dffb0', '30%'],
        ['#f6ff8f', '60%'],
        ['#ff82a0', '90%'],
      ],
      every: 6e5,
      load: async () => {
        const { aurora, glow } = await import('./glow.js'),
          f = await aurora(),
          r = f.rows.filter(c => c[2] >= 10 && c[0] % 2 === 0 && Math.abs(c[1]) > 30),
          most = Math.max(0, ...r.map(c => c[2]));
        return {
          ...points(
            r,
            c => c[1],
            c => (c[0] > 180 ? c[0] - 360 : c[0]),
            c => ({
              title: `Aurora chance ${c[2]}%`,
              sub: 'If the sky is dark and clear',
              kind: 'Aurora',
              facts: [
                ['Forecast for', when(f.at, true)],
                ['Kp of the last 3 hours', f.kp == null ? null : `${f.kp.toFixed(1)} on a scale to 9`],
              ],
            }),
            live('NOAA SWPC', 'https://www.swpc.noaa.gov/products/aurora-30-minute-forecast'),
          ),
          nocluster: true,
          glow: glow(f.rows),
          // the number of grid squares says nothing to a reader, the best chance does
          text: most ? `up to ${most}%` : 'none now',
          note:
            f.kp == null
              ? ''
              : `Kp now ${f.kp.toFixed(1)} on a scale to 9. Storms start at 5, and then it is seen further from the poles`,
          here: l => `up to ${Math.max(...l.map(i => r[i][2]))}%`,
          plural: 'places where aurora is likely',
        };
      },
    },
    {
      id: 'launches',
      name: 'Upcoming launches',
      color: '#ff9ecb',
      zoomTo: 13,
      note: 'The next 40',
      every: 36e5,
      load: async () => {
        const j = await get('https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=40&mode=normal', {
          src: 'Launch Library 2',
          ttl: 36e5,
          last: 'launches',
        });
        return points(
          j.results,
          x => (x.pad?.latitude == null ? NaN : +x.pad.latitude),
          x => (x.pad?.longitude == null ? NaN : +x.pad.longitude),
          x => {
            const t = launchTime(x);
            return {
              id: x.id,
              title: x.name,
              at: x.net,
              on: t.on,
              said: t.words,
              loose: t.loose,
              status: launchState(x),
              sub: t.words,
              run: x.launch_service_provider?.name,
              kind: 'Launch',
              img: x.image?.thumbnail_url,
              facts: [
                ['When', t.words + (t.off && ` (${t.off})`)],
                ['State', launchState(x)],
                ['By', x.launch_service_provider?.name],
                ['Pad', x.pad.name],
                ['Site', x.pad.location?.name],
                ['Mission', x.mission?.type],
              ],
              text: x.mission?.description,
            };
          },
          { ...live('The Space Devs', 'https://thespacedevs.com/'), ...aged(j) },
        );
      },
    },
  ]),
  G('trade', 'Trade, travel and power', [
    {
      id: 'choke',
      name: 'Shipping chokepoints',
      color: '#4dd0e1',
      zoomTo: 8,
      note: 'Ships a day, IMF PortWatch',
      load: async () => {
        const s = await snap('chokepoints'),
          // for copies that do not carry the positions themselves
          P = {
            'Suez Canal': [30.6, 32.33],
            'Panama Canal': [9.1, -79.7],
            'Bosporus Strait': [41.12, 29.08],
            'Bab el-Mandeb Strait': [12.6, 43.35],
            'Malacca Strait': [2.6, 101.6],
            'Strait of Hormuz': [26.6, 56.4],
            'Cape of Good Hope': [-34.9, 18.4],
            'Gibraltar Strait': [35.95, -5.6],
            'Dover Strait': [51, 1.45],
            'Oresund Strait': [55.75, 12.75],
            'Taiwan Strait': [24.5, 119.5],
            'Korea Strait': [34.5, 129.6],
            'Tsugaru Strait': [41.4, 140.7],
            'Luzon Strait': [20.3, 121.3],
            'Lombok Strait': [-8.7, 115.75],
            'Ombai Strait': [-8.4, 125.1],
            'Bohai Strait': [38.4, 121],
            'Torres Strait': [-10.4, 142.2],
            'Sunda Strait': [-5.95, 105.85],
            'Makassar Strait': [-1.5, 118],
            'Magellan Strait': [-53.5, -70.7],
            'Yucatan Channel': [21.8, -85.7],
            'Windward Passage': [20, -74],
            'Mona Passage': [18.4, -67.8],
            'Balabac Strait': [7.6, 117],
            'Bering Strait': [65.8, -169],
            'Mindoro Strait': [12.6, 120.7],
            'Kerch Strait': [45.3, 36.6],
          };
        const rows = Object.entries(s.data).map(([n, d]) => ({ n, d, p: s.places?.[n] || P[n] || [NaN, NaN] })),
          avg = (a, i) => (a.length ? a.reduce((q, r) => q + (r[i] || 0), 0) / a.length : 0);
        return {
          ...points(
            rows,
            x => x.p[0],
            x => x.p[1],
            x => {
              const w = avg(x.d.slice(0, 7), 1),
                m = avg(x.d.slice(7, 35), 1);
              return {
                title: x.n,
                sub: `${w.toFixed(0)} ships a day`,
                kind: 'Chokepoint',
                facts: [
                  ['Last 7 days', w.toFixed(1) + ' ships a day'],
                  ['4 weeks before', m.toFixed(1) + ' ships a day'],
                  ['Change', m ? ((w / m) * 100 - 100).toFixed(0) + '%' : null],
                  ['Tankers', avg(x.d.slice(0, 7), 2).toFixed(1) + ' a day'],
                  ['Container ships', avg(x.d.slice(0, 7), 3).toFixed(1) + ' a day'],
                  ['Latest day', day(x.d[0]?.[0])],
                ],
                spark: x.d
                  .slice()
                  .reverse()
                  .map(r => [+toDate(r[0]), r[1]]),
                links: [['IMF PortWatch', 'https://portwatch.imf.org/']],
              };
            },
            fromSnap(s),
          ),
          nocluster: true,
        };
      },
    },
    {
      id: 'ports',
      name: 'Sea ports',
      color: '#80cbc4',
      zoomTo: 13,
      load: async () => {
        const s = await snap('ports');
        return points(
          s.data,
          r => r[1],
          r => r[2],
          r => ({
            title: r[0],
            sub:
              ['', 'Among the busiest sea ports', 'Busy sea port', 'Smaller sea port', 'Quiet sea port'][
                r[6] == null ? 0 : r[3]
              ] || 'Sea port',
            kind: 'Port',
            facts: [
              ['Country', r[6] == null ? '' : regionName(r[4])],
              ['Also called', r[5]],
              ['UN port code', r[6]],
              ['Large ships a year', r[7] && `${num(r[7])}, the average since 2019`],
            ],
            send: ['phrase', 'Port of ' + r[0]],
          }),
          fromSnap(s),
        );
      },
    },
    {
      id: 'airports',
      name: 'Airports',
      color: '#b0c4ff',
      zoomTo: 13,
      load: async () => {
        const s = await snap('airports');
        return points(
          s.data,
          r => r[1],
          r => r[2],
          r => ({
            title: r[0],
            sub: [r[6], regionName(r[5])].filter(Boolean).join(', '),
            kind: r[7] === 'l' ? 'Large airport' : 'Airport',
            facts: [['Codes', [r[3], r[4]].filter(Boolean).join(' / ')]],
            links: [['OurAirports', 'https://ourairports.com/airports/' + r[4] + '/']],
          }),
          fromSnap(s),
        );
      },
    },
    {
      id: 'delays',
      name: 'Airport delays (US)',
      color: '#ffc94d',
      zoomTo: 12,
      note: 'Airports where flights are held or late, or that are closed, drawn as rings. From the US aviation authority (FAA)',
      key: [
        ['#ff5d5d', 'Flights held on the ground, or airport closed'],
        ['#ffc94d', 'Delays'],
        ['#a9b4c8', 'Closed to some aircraft only'],
      ],
      load: async () => (await usa()).airportDelays(),
    },
    {
      id: 'nofly',
      name: 'Temporary no-fly zones (US)',
      color: '#ff4d5e',
      note: 'Where the FAA limits flights for a time, such as around the president, wildfires and rocket launches. Lasting limits are not in it',
      key: [
        ['#ff4d5e', 'In force now'],
        ['#ffb84d', 'Starts later'],
      ],
      load: async () => (await usa()).noFlyZones(),
    },
    {
      id: 'plants',
      heavy: true,
      name: 'Power plants',
      color: '#eacf83',
      zoomTo: 13,
      mixed: 7,
      note: '100 MW and larger. The larger the circle, the more power',
      key: [...FUELS.map(([color, words]) => [color, words]), SHUT],
      load: async () => {
        const s = await snap('plants'),
          kind = f =>
            ({ Storage: 'Power storage', Other: 'Other power', 'Not recorded': 'Fuel not recorded' })[f] || f + ' power',
          kinds = s.data.fuel.map(f => [fuelColor(f), kind(f)]),
          d = points(
            s.data.rows,
            r => r[1],
            r => r[2],
            r => ({
              title: r[0],
              sub: `${s.data.fuel[r[4]]}, ${r[8] ? 'shut down' : num(r[3]) + ' MW'}`,
              run: r[6],
              kind: r[8] ? SHUT[1] : kinds[r[4]][1],
              facts: [
                ['State', r[8]],
                ['Fuel', s.data.fuel[r[4]]],
                [r[8] ? 'Size when it ran' : 'Size', num(r[3]) + ' MW'],
                ['Owner', r[6]],
                ['Data from', r[7] || !s.note ? 'Only in a list from 2021, may have closed' : 'OpenStreetMap, as it is now'],
              ],
              send: r[6] ? ['org', r[6]] : null,
            }),
            fromSnap(s),
          );
        return {
          ...d,
          brief: i => ({ run: d.rows[i][6], kind: d.rows[i][8] ? SHUT[1] : kinds[d.rows[i][4]][1] }),
          colors: d.rows.map(r => (r[8] ? SHUT[0] : kinds[r[4]][0])),
          // the area of a circle is the power, up to the largest dam
          size: d.rows.map(r => Math.min(1, Math.sqrt(r[3] / 22500))),
          nocluster: true,
          note: s.note || 'The list was last updated in 2021, so newer plants are missing',
        };
      },
    },
  ]),
  G('traffic', 'Moving now', [
    {
      id: 'ships',
      name: 'Ships, live (northern Baltic)',
      color: '#3bce85',
      zoomTo: 12,
      note: 'From Finland’s open ship data. No other free source lets web pages read ship positions, so other seas stay empty',
      every: 6e4,
      load: ships,
    },
    {
      id: 'planes',
      name: 'Aircraft, live',
      color: '#ff9ff3',
      zoomTo: 10,
      note: 'Every aircraft in view that broadcasts its position. Asked for once in 45 seconds, and moved on by speed and heading in between',
      mixed: 4,
      key: HIGH,
      needs: () =>
        hasRelay()
          ? ''
          : 'Needs a relay. Free aircraft feeds refuse web pages from other sites, and a small relay of your own fixes that.',
      view: {
        from: 4.5,
        get every() {
          return pace(45e3);
        },
        load: planesInView,
      },
    },
    {
      id: 'trains',
      name: 'Trains, live (US, Canada, Finland)',
      color: '#5ad1c4',
      zoomTo: 13,
      note: 'Passenger trains of Amtrak, VIA Rail, Brightline and Finland. No other railway is asked',
      key: [
        ['#5ad1c4', 'On time, or up to 5 minutes late'],
        ['#ffe08a', 'Up to half an hour late'],
        ['#ff8a5c', 'Later than that'],
        ['#9aa7bd', 'Not known'],
      ],
      every: 12e4,
      load: async () => (await import('./trains.js')).trains(),
    },
  ]),
  G('env', 'Environment', [
    {
      id: 'air',
      name: 'Air quality sensors',
      color: '#8bd450',
      note: 'Fine dust (PM2.5) from volunteers’ home sensors. A number on the map is the average of the sensors there',
      key: AIR,
      every: 6e5,
      load: async () => (await import('./air.js')).sensors(),
    },
    {
      id: 'cityair',
      name: 'Air quality in cities',
      color: '#3f8f6b',
      zoomTo: 11,
      note: 'Fine dust (PM2.5) in the large cities of every country at this hour, from a model. It fills the many places without sensors',
      key: AIR,
      every: 18e5,
      load: async () => (await import('./air.js')).cities(),
    },
    {
      id: 'drought',
      name: 'Drought (US)',
      color: '#d9a05b',
      note: 'US Drought Monitor, a new map every week',
      key: [
        ['#f5e08a', 'Abnormally dry (D0)'],
        ['#e8b96b', 'Moderate drought (D1)'],
        ['#e08b3e', 'Severe drought (D2)'],
        ['#c8421f', 'Extreme drought (D3)'],
        ['#7d1420', 'Exceptional drought (D4)'],
      ],
      every: 36e5,
      load: async () => {
        const j = await get(
            'https://services9.arcgis.com/RHVPKKiFTONKtxq3/arcgis/rest/services/US_Drought_Intensity_v1/FeatureServer/3/query?where=1%3D1&outFields=dm,period,d0,d1,d2,d3,d4&f=geojson&geometryPrecision=2&maxAllowableOffset=0.05',
            { src: 'US Drought Monitor', ttl: 36e5 },
          ),
          rows = j.features.filter(f => f.geometry).sort((a, b) => a.properties.dm - b.properties.dm),
          asOf = String(rows[0]?.properties.period || '').replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3'),
          name = p => LAYERS.drought.key[p.dm];
        return {
          type: 'areas',
          n: rows.length,
          fc: {
            type: 'FeatureCollection',
            features: rows.map((f, i) => F(f.geometry, { i, color: name(f.properties)[0] })),
          },
          get: i => {
            const p = rows[i].properties,
              share = p['d' + p.dm];
            return {
              title: name(p)[1],
              sub: share == null ? 'US Drought Monitor' : `${share.toFixed(1)}% of the United States`,
              share,
              kind: 'Drought',
              facts: [['Map of', day(asOf)]],
              links: [['US Drought Monitor', 'https://droughtmonitor.unl.edu/']],
            };
          },
          ...live('US Drought Monitor', 'https://droughtmonitor.unl.edu/'),
          asOf,
          text: day(asOf),
        };
      },
    },
    {
      id: 'rad',
      name: 'Radiation sensors',
      color: '#c6ff6b',
      note: 'Readings from Safecast',
      load: async () => {
        const s = await snap('radiation');
        return points(
          s.data,
          r => r[2],
          r => r[3],
          r => ({
            id: r[6],
            title: r[0] || 'Radiation sensor',
            seen: r[5],
            sub: r[7] != null ? `${r[7].toFixed(2)} µSv an hour` : `${Math.round(r[4])} counts a minute`,
            kind: 'Radiation sensor',
            facts: [
              ['Reading', `${Math.round(r[4])} counts a minute`],
              ['Dose', r[7] != null ? r[7].toFixed(2) + ' µSv an hour' : 'Not known: it depends on the kind of counter tube'],
              ['Counter tube', r[8] && r[8].replace(/^lnd_/, 'LND ')],
              ['Measured', ago(r[5])],
            ],
            text: 'Natural background is about 0.05 to 0.2 µSv an hour. Each kind of tube counts at its own rate, so plain counts of two sensors cannot be compared.',
          }),
          fromSnap(s),
        );
      },
    },
  ]),
  G('hazard', 'Hazards', [
    {
      id: 'quakes',
      name: 'Earthquakes',
      color: '#f3813f',
      zoomTo: 9,
      note: 'Magnitude 2.5 and up, last 7 days',
      every: 3e5,
      load: async () => {
        const j = await get('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson', {
            src: 'USGS',
            ttl: 24e4,
            last: 'quakes',
          }),
          r = j.features;
        return {
          ...points(
            r,
            f => f.geometry.coordinates[1],
            f => f.geometry.coordinates[0],
            f => {
              const p = f.properties;
              return {
                id: f.id,
                mag: p.mag,
                title: `M ${p.mag?.toFixed(1) ?? '?'}, ${spot(p.place)}`,
                sub: ago(p.time),
                kind: 'Earthquake',
                at: p.time,
                facts: [
                  ['Magnitude', p.mag?.toFixed(1) ?? 'Not measured yet'],
                  ['Depth', f.geometry.coordinates[2] == null ? null : dist(f.geometry.coordinates[2])],
                  ['When', when(p.time)],
                  ['Felt reports', p.felt],
                  ['Tsunami notice', p.tsunami ? 'Yes' : null],
                  ['Alert level', p.alert],
                ],
                links: [['USGS page', p.url]],
              };
            },
            live('USGS', 'https://earthquake.usgs.gov/'),
          ),
          nocluster: true,
          size: r.map(f => Math.max(0.08, Math.min(1, (f.properties.mag - 2) / 6))),
          ...aged(j),
        };
      },
    },
    {
      id: 'fires',
      name: 'Active fires',
      color: '#ff9f1c',
      zoomTo: 13,
      note: 'Heat seen from orbit. From far away a warmth, with a dot for each strong fire',
      key: [
        ['#ffe08a', 'Under 10 MW, often a burning field'],
        ['#ff9f1c', '10 to 100 MW'],
        ['#ff4326', '100 to 500 MW, a strong fire'],
        ['#e01e6e', '500 MW or more, a very strong fire'],
      ],
      only: ['Only strong fires, 100 MW or more', 'fires.strong'],
      // all: also the weak ones, whatever is chosen for the map
      load: async ({ all } = {}) => {
        const strong = !all && !!pref('fires.strong'),
          s = await snap('fires'),
          // counted back from the copy, so that an older copy does not look like a world without fires
          since = Math.min(Date.now(), Date.parse(s.updated)) - 864e5,
          d = points(
            s.data.filter(r => r[3] >= 30 && r[6] !== 'low' && Date.parse(r[4]) >= since && (!strong || r[2] >= STRONG)),
            r => r[0],
            r => r[1],
            r => ({
              title: r[2] >= STRONG ? `Strong fire, ${num(r[2])} MW` : `Heat seen from orbit, ${num(r[2])} MW`,
              sub: ago(r[4]),
              kind: 'Fire',
              at: r[4],
              facts: [
                ['Seen', when(r[4])],
                ['Power', r[2] + ' MW'],
                ['Hot spots', r[7] > 1 ? `${r[7]}, drawn as one point` : null],
                ['Certainty', r[6] ? r[6][0].toUpperCase() + r[6].slice(1) : r[3] + '%'],
                ['Satellite', { T: 'Terra', A: 'Aqua' }[r[5]] || r[5]],
              ],
              text: 'Usually a fire. Volcanoes, gas flares and hot factories also show up. Clouds and smoke can hide fires.',
            }),
            fromSnap(s),
          );
        return {
          ...d,
          frame: s.updated + strong,
          note: () => s.note?.replace('about 5 km', `about ${dist(5)}`) || '',
          nocluster: true,
          colors: d.rows.map(r => LAYERS.fires.key[[10, STRONG, 500].filter(t => r[2] >= t).length][0]),
          heat: d.rows.map(r => Math.min(1, Math.max(5, r[2]) / STRONG)),
          only: strong,
        };
      },
    },
    {
      id: 'usfires',
      name: 'Wildfire outlines (US)',
      color: '#e8591a',
      note: 'The edges of the fires that the US agencies are working on, with name and size. Burned ground, not flames',
      key: [
        ['#ff5a36', 'Not contained yet, or not said'],
        ['#ffb13d', 'Partly contained by fire lines'],
        ['#8f8aa3', 'Contained all around, not declared out'],
      ],
      every: 18e5,
      load: async () => (await hazards()).wildfires(),
    },
    {
      id: 'rivers',
      name: 'Rivers in flood (US)',
      color: '#2f8fe0',
      mixed: 3,
      marks: ['worst', 'bad', 'dot', 'dot'],
      note: 'River gauges of the US weather service that stand above the level at which the river floods',
      key: [
        ['#c65bff', 'Major flooding'],
        ['#ff5050', 'Moderate flooding'],
        ['#ffa83d', 'Minor flooding'],
        ['#a7adbb', 'Always listed, no flood level is set'],
      ],
      every: 18e5,
      load: async () => (await hazards()).rivers(),
    },
    {
      id: 'cuts',
      name: 'Power cuts (US and England)',
      color: '#ffd21f',
      zoomTo: 0,
      note: 'The larger the circle, the more customers. Only where the lists may be read: California, the US utilities in a federal collection, and the south-east of England with London',
      key: [
        ['#ff4f6d', '1,000 customers and more'],
        ['#ff9a3d', '100 to 999'],
        ['#ffd21f', 'Fewer, or not said'],
      ],
      every: 18e5,
      load: async () => (await hazards()).powerCuts(),
    },
    {
      id: 'storms',
      name: 'Severe weather (US)',
      color: '#b388ff',
      note: 'Every warning in force',
      key: [
        ['#ff3d71', 'Extreme'],
        ['#ff8a3d', 'Severe'],
        ['#ffd23d', 'Moderate'],
        ['#7fc8ff', 'Minor'],
        ['#9aa3b8', 'Not graded'],
      ],
      every: 3e5,
      load: async () => {
        const { f, left, part } = await weather(),
          C = { Extreme: '#ff3d71', Severe: '#ff8a3d', Moderate: '#ffd23d', Minor: '#7fc8ff' };
        return {
          type: 'areas',
          n: f.length,
          left,
          leftWhy: 'without an outline',
          part,
          fc: {
            type: 'FeatureCollection',
            features: f.map((x, i) => F(x.g, { i, color: C[x.p.severity] || '#9aa3b8' })),
          },
          id: i => f[i].p.id,
          get: i => {
            const p = f[i].p;
            return {
              title: p.event,
              sub: p.areaDesc,
              kind: 'Weather warning',
              at: p.onset || p.effective || p.sent,
              facts: [
                ['Severity', p.severity === 'Unknown' ? 'Not graded' : p.severity],
                ['Until', when(p.ends || p.expires)],
                ['Issued by', p.senderName],
              ],
              text: [p.headline, p.description, p.instruction].filter(Boolean).join('\n\n'),
            };
          },
          ...live('National Weather Service', 'https://www.weather.gov/alerts'),
        };
      },
    },
    {
      id: 'warneu',
      heavy: true,
      name: 'Severe weather (Europe)',
      color: '#9d6bff',
      note: 'What the weather services of 39 countries warn for, passed on by MeteoAlarm. Some warnings start later',
      get key() {
        return LAYERS.storms.key.slice(0, 3);
      },
      every: 18e5,
      load: async () => (await import('./weather.js')).europe(),
    },
    {
      id: 'warnworld',
      name: 'Severe weather (other countries)',
      color: '#d0a6ff',
      zoomTo: 0,
      note: 'How many warnings each weather service has in force, as far as it reports them to the World Meteorological Organization. Drawn in the middle of the country',
      get key() {
        return LAYERS.storms.key;
      },
      every: 18e5,
      load: async () => (await import('./weather.js')).others(),
    },
    {
      id: 'rain',
      name: 'Rain radar',
      color: '#0ea5e1',
      note: 'Where radars reach. A new picture about every 10 minutes. The figures are the usual estimate for each colour',
      key: [
        ['#88ddee', () => `Drizzle, under ${rain(0.5)} an hour`],
        ['#0077aa', () => `Light to moderate rain, up to ${rain(5)}`],
        ['#ffc400', () => `Heavy rain, ${rain(5)} to ${rain(20)}`],
        ['#ff4400', () => `Very heavy rain, ${rain(20)} to ${rain(50)}`],
        ['#c10000', () => `More than ${rain(50)}`],
        ['#ffaaff', 'Pink and white: extreme, often hail'],
        ['#7fbfff', 'Pale blue: snow'],
      ],
      every: 3e5,
      load: async () => {
        const j = await get('https://api.rainviewer.com/public/weather-maps.json', { src: 'RainViewer', ttl: 24e4 }),
          past = j.radar?.past || [],
          f = past.at(-1),
          tiles = x => [`${j.host}${x.path}/256/{z}/{x}/{y}/2/1_1.png`];
        if (!f) throw new Error('RainViewer has no radar picture right now');
        return {
          type: 'raster',
          tiles: tiles(f),
          t: f.time * 1e3,
          // every other one of the last two hours
          frames: past
            .filter((x, i) => x !== f && (past.length - 1 - i) % 2 === 0)
            .map(x => ({ t: x.time * 1e3, tiles: tiles(x) })),
          maxzoom: 7,
          opacity: 0.7,
          attribution: 'RainViewer',
          ...live('RainViewer', 'https://www.rainviewer.com/'),
          frame: f.path,
          text: when(f.time * 1e3),
        };
      },
    },
    {
      id: 'wind',
      name: 'Wind',
      color: '#b2ebf2',
      zoomTo: 0, // a grid, as wide as the view asks for
      note: 'From a weather model',
      view: { from: 0, load: wind },
    },
    {
      id: 'volc',
      name: 'Active volcanoes',
      color: '#f53f2d',
      zoomTo: 11,
      note: 'This week’s report',
      load: async () => {
        const s = await snap('volcanoes');
        return {
          ...points(
            s.data,
            v => v.lat,
            v => v.lon,
            v => ({
              id: v.n,
              title: v.n,
              sub: `${v.c}. ${v.s}`,
              kind: 'Volcano',
              text: v.d,
              facts: [['Week', v.w]],
              links: [['Smithsonian report', v.u]],
            }),
            fromSnap(s),
          ),
          nocluster: true,
        };
      },
    },
    {
      id: 'usvolc',
      name: 'Volcano alerts (US)',
      color: '#ffad33',
      zoomTo: 11,
      note: 'US volcanoes above their normal level, drawn as rings. Most are in this week’s report too, so a ring can stand around a dot',
      key: [
        ['#ffe14d', 'Yellow, restless'],
        ['#ffad33', 'Orange, may erupt or erupts a little'],
        ['#ff3b3b', 'Red, a dangerous eruption is close or going on'],
      ],
      every: 18e5,
      load: async () => (await usa()).volcanoAlerts(),
    },
    {
      id: 'gdacs',
      name: 'Disaster alerts',
      color: '#ff9f2e',
      zoomTo: 0,
      mixed: 3,
      marks: ['worst', 'bad', 'dot'],
      note: 'GDACS. Going on now or ended in the last 4 days',
      key: [
        ['#ff4d5e', 'Red, large impact expected'],
        ['#ffa63d', 'Orange, some impact'],
        ['#58c98a', 'Green, small'],
        ['#e8e4ff', 'Path of a tropical storm: so far a line, expected ahead dashed, and pale where its centre may go'],
      ],
      every: 6e5,
      load: async () => {
        const T = { EQ: 'Earthquake', TC: 'Tropical cyclone', FL: 'Flood', VO: 'Volcano', DR: 'Drought', WF: 'Wildfire' },
          { rows, part, old } = await disasters(),
          { paths, lost } = await (await import('./weather.js')).stormPaths(rows);
        return {
          paths,
          ...points(
            rows,
            f => f.geometry.coordinates[1],
            f => f.geometry.coordinates[0],
            f => {
              const p = f.properties,
                from = utc(p.fromdate),
                to = utc(p.todate),
                at = utc(p.datemodified) || to;
              return {
                id: p.eventtype + p.eventid,
                title: fewPlaces(named(p.name || p.eventname || T[p.eventtype])),
                sub: `${p.alertlevel} alert, updated ${ago(at)}`,
                kind: T[p.eventtype] || 'Disaster',
                level: p.alertlevel,
                from,
                to,
                current: p.iscurrent === 'true',
                at,
                facts: [
                  ['Type', T[p.eventtype]],
                  ['Alert level', p.alertlevel],
                  ...lasts(p, from, to, at),
                  ['Updated', when(at)],
                  [/,/.test(p.country) ? 'Countries' : 'Country', named(p.country)],
                  ['Strength', strength(p.eventtype, p.severitydata)],
                ],
                links: [['GDACS report', p.url?.report]],
              };
            },
            live('GDACS', 'https://www.gdacs.org/'),
          ),
          id: i => rows[i].properties.eventtype + rows[i].properties.eventid,
          part: [part, lost.length && `The path of ${lost.join(' and ')} did not load`].filter(Boolean).join('. '),
          ...old,
          nocluster: rows.length < 160,
          // the layer of earthquakes has the small ones too, and one thing needs only one dot
          twin: {
            of: 'quakes',
            is: i => rows[i].properties.eventtype === 'EQ' && rows[i].properties.alertlevel === 'Green',
            words: n => `${plural(n, 'small earthquake is', 'small earthquakes are')} only in the layer Earthquakes`,
          },
          colors: rows.map(f => ({ Red: '#ff4d5e', Orange: '#ffa63d', Green: '#58c98a' })[f.properties.alertlevel] || '#58c98a'),
        };
      },
    },
  ]),
  G('world', 'Military and world news', [
    {
      id: 'tv',
      name: 'Live news channels',
      color: '#d7e359',
      zoomTo: 11,
      note: 'Click one to watch it',
      load: async () =>
        points(
          [
            ['Al Jazeera English', 'UCNye-wNBqNL5ZzHSJj3l8Bg', 25.32, 51.42, 'Doha'],
            ['DW News', 'UCknLrEdhRCp1aegoMqRaCZg', 52.54, 13.39, 'Berlin'],
            ['France 24 English', 'UCQfwfsi5VrQ8yKZ-UWmAEFg', 48.83, 2.26, 'Paris'],
            ['Sky News', 'UCoMdktPbSTixAyNGwb-UYkQ', 51.49, -0.33, 'London'],
            ['ABC News', 'UCBi2mrWuNuyYy4gbM6fU18Q', 40.77, -73.98, 'New York'],
            ['NHK World', 'UCSPEjw8F2nQDtmUKPFNF7_A', 35.66, 139.7, 'Tokyo'],
            ['CNA', 'UC83jt4dlz1Gjl58fzQrrKZg', 1.3, 103.79, 'Singapore'],
            ['TRT World', 'UC7fWeaHhqgM4Ry-RMpM2YYw', 41.07, 29.02, 'Istanbul'],
            ['euronews', 'UCSrZ3UV4jOidv8ppoVuvW9Q', 45.74, 4.82, 'Lyon'],
            ['WION', 'UC_gUM8rL-Lrg6O3adPW9K1g', 28.57, 77.32, 'Noida'],
            ['ABC News Australia', 'UCVgO39Bk5sMo66-6o6Spn6Q', -33.88, 151.2, 'Sydney'],
            ['Bloomberg Television', 'UCIALMKvObZNtJ6AmdCLP7Lg', 40.76, -73.97, 'New York'],
            ['NASA', 'UCLA_DiR1FfKNvjuUpBHmylQ', 38.88, -77.02, 'Washington'],
          ],
          r => r[2],
          r => r[3],
          r => ({
            title: r[0],
            sub: r[4],
            kind: 'News channel',
            embed: `https://www.youtube-nocookie.com/embed/live_stream?channel=${r[1]}`,
            links: [['Open on YouTube', `https://www.youtube.com/channel/${r[1]}/live`]],
          }),
          { mode: 'live', source: 'YouTube', nocluster: true },
        ),
    },
    {
      id: 'radio',
      name: 'Radio stations',
      color: '#c792ea',
      zoomTo: 12,
      note: 'Click one to listen. From the Radio Browser, a list kept by volunteers, as far as a web page can play them',
      key: [
        ['#c792ea', 'Its own place', 'with a place of their own'],
        ['#8a8792', 'Only the state or country is known', 'with only the state or country known'],
      ],
      load: async () => {
        const d = await grid('radio', 'radio station', 'radio stations', 'Move closer to see each station.', 8)(),
          square = v => Math.floor(v * 2),
          loose = new Map(); // of each square, how many stations stand there only because nobody knows more
        for (const [la, lo, n = 0] of (await snap('radio')).data.rough || []) {
          const k = square(la) + ',' + square(lo);
          loose.set(k, (loose.get(k) || 0) + n);
        }
        const vague = d.rows.map(r => Math.min(r[2], loose.get(square(r[0]) + ',' + square(r[1])) || 0)),
          [own, middle] = LAYERS.radio.key.map(k => k[0]);
        return {
          ...d,
          parts: [
            { color: own, of: d.rows.map((r, i) => r[2] - vague[i]) },
            { color: middle, of: vague },
          ],
        };
      },
      view: { from: 7, load: async (...a) => (await import('./radio.js')).stationsHere(...a) },
    },
    {
      id: 'mil',
      name: 'Military aircraft',
      color: '#a3ff8f',
      zoomTo: 10,
      note: 'Broadcasting their position',
      get every() {
        return hasRelay() ? pace(6e4) : 6e5;
      },
      load: async () => {
        if (hasRelay()) {
          const f = await aloft(),
            l = f.list.filter(isMilitary),
            here = l.filter(a => a.lat != null);
          noteFlown(here.map(plane));
          return planeLayer(here.map(plane), '', { ...live(f.name, f.url), note: f.note, left: l.length - here.length });
        }
        const s = await snap('milair');
        return planeLayer(s.data, '', {
          ...fromSnap(s),
          note: `${s.note} The arrows show where they were then. A relay (see Settings) shows them live.`,
          left: s.hidden || 0,
        });
      },
    },
    {
      id: 'milsites',
      name: 'Military sites (US)',
      color: '#6fbf73',
      zoomTo: 13,
      note: 'From a list the US Department of Defense publishes. It does not name every site',
      key: [
        ['#6fbf73', 'Army', 'of the Army'],
        ['#5b9bff', 'Navy and Marines', 'of the Navy and Marines'],
        ['#9fd8ff', 'Air Force and Space Force', 'of the Air Force and Space Force'],
        ['#e0c36a', 'National Guard', 'of the National Guard'],
        ['#b7bfcc', 'Others', 'of others'],
      ],
      load: async () => (await usa()).militarySites(),
    },
    {
      id: 'front',
      name: 'Front line in Ukraine',
      color: '#ff5c50',
      note: 'As DeepState, a Ukrainian group of analysts, draws it. Places outside Ukraine that they mark too are left out',
      key: [
        ['#ff5c50', 'Occupied since February 2022'],
        ['#c06bff', 'Occupied before that'],
        ['#c9c2b8', 'Contested or not known'],
        ['#4fd18b', 'Taken back by Ukraine'],
      ],
      marks: ['', '', '', 'stripes'],
      every: 18e5,
      load: async () => (await conflict()).frontLine(),
    },
    {
      id: 'gps',
      name: 'GPS interference',
      color: '#e62e6b',
      note: 'Where aircraft reported poor satellite navigation on the last full day, from GPSJam',
      key: [
        ['#ff4f6d', 'More than 10% of aircraft'],
        ['#ffd54d', '2 to 10%'],
      ],
      load: async () => (await conflict()).jamming(),
    },
    {
      id: 'harm',
      heavy: true,
      name: 'Harm to civilians in Ukraine',
      what: 'cases of harm to civilians',
      color: '#ffa3b1',
      note: 'Incidents since February 2022 that Bellingcat has collected from posts and news',
      load: async () => (await conflict()).civilianHarm(),
    },
    {
      id: 'gdelt',
      name: 'World events in the news',
      color: '#ff8a80',
      zoomTo: 0,
      note: 'Reports counted by a computer (GDELT), not confirmed events',
      key: [
        ['#ffd166', REPORT[14], 'about protests'],
        ['#7fb8ff', REPORT[17], 'about possible arrests or seizures'],
        ['#ff9f6b', REPORT[18], 'about possible violent crime'],
        ['#ff5d5d', REPORT[19], 'about possible fighting'],
        ['#d14fff', REPORT[20], 'about possible mass killing'],
      ],
      load: async () => {
        const s = await snap('gdelt'),
          C = { 14: 0, 17: 1, 18: 2, 19: 3, 20: 4 },
          time = t => String(t).replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, '$1-$2-$3T$4:$5:$6Z');
        return {
          ...points(
            s.data.rows,
            r => r[2],
            r => r[3],
            r => {
              const kind = REPORT[r[0]] || 'Report';
              return {
                id: r[6],
                title: `${kind}: ${r[1]}`,
                sub: `Report counted by a computer, not confirmed. ${ago(time(r[5]))}`,
                kind,
                at: time(r[5]),
                mentions: r[4],
                facts: [
                  ['Who, as the computer read it', [r[7], r[8]].filter(Boolean).join(' and ')],
                  ['Times mentioned', r[4]],
                  ['Other reports like this here', r[9] || null],
                ],
                text: 'A computer picked this out of a news story. It often misreads what happened, where, or when, so open the story before you rely on it.',
                links: [['Read the story', r[6]]],
              };
            },
            fromSnap(s),
          ),
          colors: s.data.rows.map(r => LAYERS.gdelt.key[C[r[0]] ?? 0][0]),
        };
      },
    },
  ]),
  G('aid', 'Humanitarian', [
    {
      id: 'who',
      name: 'Disease outbreaks',
      color: '#e28bb8',
      zoomTo: 0,
      note: 'WHO notices of the last 12 months, on the countries that the title or else the summary names',
      every: 36e5,
      load: async () => {
        const notices = await outbreakNotices(),
          d = await byCountry(
            notices,
            r => r.places.map(c => c.a2),
            (c, r) => ({
              title: commonName(c),
              sub: plural(r.length, 'WHO notice'),
              kind: 'Outbreak',
              at: r[0].at,
              text: lines(r, x => `• ${x.title} (${day(x.at)})`),
              links: r.slice(0, 12).map(x => [x.title, x.url]),
            }),
            live('WHO', 'https://www.who.int/emergencies/disease-outbreak-news'),
          );
        return { ...d, ...notices.old };
      },
    },
    {
      id: 'ifrc',
      name: 'Red Cross appeals',
      color: '#ffb3b3',
      zoomTo: 0,
      note: 'Appeals still open. Amounts are in Swiss francs (CHF)',
      every: 36e5,
      load: async () =>
        byCountry(
          await openAppeals(),
          r => r.at.map(c => c.a2),
          (c, r) => ({
            title: commonName(c),
            sub: plural(r.length, 'open appeal'),
            kind: 'Appeal',
            text: lines(
              r,
              x =>
                `• ${x.name}: ` +
                (+x.amount_requested
                  ? `${big(+x.amount_funded)} of ${big(+x.amount_requested)} CHF received`
                  : 'no amount given') +
                (x.at.length > 1 ? `, for ${x.at.length} countries` : '') +
                (x.filed ? `, filed under ${x.filed}` : '') +
                (x.unsure ? ', filed here (which countries it is for did not load)' : ''),
            ),
            links: [['IFRC GO', 'https://go.ifrc.org/']],
          }),
          live('IFRC GO', 'https://go.ifrc.org/'),
        ),
    },
    {
      id: 'hpc',
      name: 'UN aid plans',
      color: '#958cde',
      zoomTo: 0,
      note: 'Money asked for and received. Plans for several countries stand in each of them',
      every: 36e5,
      load: async () => {
        const { plans, years, part } = await aidPlans(),
          places = p => [...new Set((p.locations || []).map(l => l.iso3).filter(Boolean))],
          name = p => p.planVersion?.name || 'Aid plan';
        return {
          ...(await byCountry(
            plans,
            places,
            (c, r) => ({
              title: commonName(c),
              sub: r.length > 1 ? plural(r.length, 'aid plan') : name(r[0]),
              kind: 'Aid plan',
              facts: r
                .slice(0, 12)
                .map(p => [
                  name(p),
                  (p.revisedRequirements ? `${usd(p.revisedRequirements)} asked for` : 'No sum given yet') +
                    (p.got != null ? `, ${usd(p.got)} received${paidShare(p) && ` (${paidShare(p)})`}` : '') +
                    (places(p).length > 1 ? `, shared by ${places(p).length} countries` : '') +
                    ` (${p.years?.map(q => q.year).join(', ') || p.y})`,
                ]),
              text: more(r.length, 12).trim(),
              links: r.slice(0, 12).map(p => ['Who pays for it: ' + name(p), 'https://fts.unocha.org/plans/' + p.id]),
            }),
            live('UN OCHA', 'https://fts.unocha.org/'),
          )),
          note: 'Plans of ' + years,
          part,
        };
      },
    },
  ]),
  G('crime', 'Crimes and incidents', [
    {
      id: 'crime',
      name: 'Reported crimes',
      color: '#f0413e',
      note: 'Around the place you look for on the board. Reports at one and the same point are drawn side by side',
      key: CRIMES.map(([id, name, color]) => [color, name, id === 'other' ? 'of other kinds' : `of ${lower(name)}`]),
      load: async () => (await crime()).load('crime'),
    },
    {
      id: 'crimelive',
      name: 'Emergency calls',
      color: LIVE,
      note: 'What fire services and police were called to in the last day or two, drawn as rings',
      load: async () => (await crime()).load('live'),
    },
    {
      id: 'crimeareas',
      name: 'Places with open data',
      color: '#8fbfe8',
      zoomTo: 11,
      note: 'Where officials publish reports that this page can read. No dot means no data, not no crime',
      load: async () => (await crime()).areas(),
    },
  ]),
];
export const LAYERS = Object.fromEntries(GROUPS.flatMap(g => g.layers.map(l => [l.id, Object.assign(l, { group: g.id })])));
/**
 * How near one has to come to see what thing i of a layer is, as zoomTo above: what it says itself, or else its layer. Whoever shows a
 * thing of a layer, or saves it, asks here. x: what get(i) gave, where that is known already.
 */
export function nearness(id, d, i, x = d.get(i)) {
  const near = x.zoomTo ?? LAYERS[id].zoomTo;
  if (d.type !== 'points') return near ?? 0;
  // a position in whole degrees, or in tenths of one, can be that far off
  const whole = by => [d.lat[i], d.lon[i]].every(v => Number.isInteger(+(v * by).toFixed(6)));
  return Math.min(near ?? STREET, whole(1) ? 9 : whole(10) ? 11 : STREET);
}

/* ---- country colours ---- */
/* A measure's load() gives a Map from a country's three letters to a number. `years` on that map says which years the numbers are from;
 * where they are from several, `of` holds the year of each country, and `gone` the figures that are too old to be drawn.
 * note: what a reader should know about it, shown under the colours. warm: much of it is bad, so it gets the colours of a fire. */
const OLD = 5, // years behind the newest figure: from there on a figure is marked as an old one
  TOO_OLD = 10; // and from there on it says nothing about today: Syria's murders of 2010, before the war
/** rows: [[three letters, number, year], ...]. Gives a measure's map, with the year of each figure. */
function figures(rows) {
  const l = rows.map(([c, v, y]) => [c, v, +y]),
    newest = Math.max(...l.map(x => x[2])),
    use = l.filter(x => !(x[2] < newest - TOO_OLD)),
    of = new Map(use.map(([c, , y]) => [c, y]));
  return Object.assign(new Map(use), {
    of,
    old: c => of.get(c) < newest - OLD,
    gone: new Map(l.filter(x => !use.includes(x)).map(([c, v, y]) => [c, [v, y]])),
    years: span(use.map(x => x[2])),
  });
}
/** Three letters for a country. Kosovo has none that everybody uses, so its two letters stand in. */
export const code3 = c => (c.a3 === '-99' ? c.a2 : c.a3);
const span = l => {
  const y = [...new Set(l.filter(Boolean))].sort();
  return y.length > 1 ? `${y[0]} to ${y.at(-1)}` : `${y[0] || ''}`;
};
const WB = (id, name, fmt, more) => ({
  id,
  name,
  ...more,
  source: 'World Bank',
  url: 'https://data.worldbank.org/indicator/' + id,
  fmt,
  load: async () => {
    const ask = n =>
        get(`https://api.worldbank.org/v2/country/all/indicator/${id}?format=json&per_page=${n}&mrnev=1`, {
          src: 'World Bank',
          ttl: 864e5,
          timeout: 40000,
        }),
      [j, m] = await Promise.all([
        // Now and then their server keeps an answer for a day that it forgot to open to web pages. The same question with another
        // number of lines, still more than there are countries, gets a new one.
        ask(400).catch(e => {
          if (e.status) throw e;
          return ask(500);
        }),
        byCode(),
      ]),
      // the answer also holds sums such as "World" and "Arab World", which are not countries
      rows = (j[1] || []).filter(x => x.value != null && m.has(x.country.id));
    if (!rows.length) throw new Error('The World Bank sent no figures for this');
    return figures(rows.map(x => [code3(m.get(x.country.id)), x.value, x.date]));
  },
});
/** Who is in UNHCR's figures here, and who is not. */
export const FLED =
  'Refugees, and others abroad who need protection. Without people still waiting for an answer on asylum, people displaced inside their own country, and Palestinians cared for by UNRWA.';
/** Energy from every source in a year, in TWh for a country ('total') or in kWh for each person ('per_capita'). */
const energy = (id, name, metric, fmt, more) => ({
  id,
  name,
  ...more,
  source: 'Our World in Data',
  url: `https://ourworldindata.org/grapher/energy-mix?metric=${metric}&source=total&tab=map`,
  fmt,
  load: async () => {
    const t = await get(
        `https://ourworldindata.org/grapher/energy-mix.csv?metric=${metric}&source=total&csvType=filtered&tab=map`,
        { as: 'text', src: 'Our World in Data', ttl: 864e5 },
      ),
      rows = [];
    for (const l of t.trim().split('\n').slice(1)) {
      // name, three letters, year, value, and the real year where an older figure stands in. Only the name can hold a comma.
      const [, a3, y, v, real] = l.match(/,([A-Z]{3}),(\d{4}),([\d.eE+-]+)(?:,(\d{4})?)?\s*$/) || [];
      if (!a3 || isNaN(v)) continue;
      rows.push([a3, +v, real || y]);
    }
    if (!rows.length) throw new Error('Our World in Data sent no figures for this');
    return figures(rows);
  },
});
/** An amount for one person: "$254", "$89,900". */
export const each = v => '$' + num(+v.toPrecision(3));
/* People for every 1,000 inhabitants: "0.02", "7.5", "134". */
const some = v => (v < 0.001 ? 'almost 0' : v < 10 ? String(+v.toPrecision(v < 1 ? 1 : 2)) : num(Math.round(v)));
/** A count of people in each country, for every 1,000 who live there. */
async function perHead(counts) {
  const [n, people] = await Promise.all([counts, MEASURES.find(m => m.id === 'SP.POP.TOTL').load()]),
    l = [...n].filter(([c]) => people.get(c) > 0).map(([c, v]) => [c, (v / people.get(c)) * 1000]);
  return Object.assign(new Map(l), { years: n.years });
}
export const MEASURES = [
  WB('NY.GDP.PCAP.CD', 'Economic output per person (GDP)', each, {
    note: 'The value of all that a country makes in a year, divided by its people. In tax havens and small rich countries it is far more than people there earn.',
  }),
  WB('NY.GNP.PCAP.PP.CD', 'Income per person, at equal prices', each, {
    note: 'All income of a country in a year, divided by its people, in dollars that buy the same everywhere. It includes what companies and the state earn, so most people have less.',
  }),
  WB('SP.POP.TOTL', 'Population', big),
  WB('SP.DYN.LE00.IN', 'Life expectancy', v => v.toFixed(1) + ' years'),
  WB('IT.NET.USER.ZS', 'People online', v => v.toFixed(0) + '%'),
  WB('MS.MIL.XPND.GD.ZS', 'Military spending, share of GDP', v => v.toFixed(1) + '%'),
  WB('FP.CPI.TOTL.ZG', 'Inflation', v => v.toFixed(1) + '%', { warm: true }),
  WB('EN.POP.DNST', 'Population density', dense),
  WB('VC.IHR.PSRC.P5', 'Murders per 100,000 people', v => v.toFixed(1), { warm: true }),
  WB('EG.ELC.ACCS.ZS', 'People with electricity', v => v.toFixed(0) + '%'),
  energy('energy', 'Energy used', 'total', v => num(Math.round(v)) + ' TWh'),
  energy('energyhead', 'Energy used per person', 'per_capita', v => num(+v.toPrecision(2)) + ' kWh', {
    note: 'For everything in a year: power, heat, transport and industry. A small country that makes oil, gas or metal for others has a high figure.',
  }),
  {
    id: 'refo',
    name: 'Refugees and others who fled',
    warm: true,
    source: 'UNHCR',
    url: 'https://www.unhcr.org/refugee-statistics/',
    fmt: big,
    note: FLED,
    load: () => unhcr('coo'),
  },
  {
    id: 'refohead',
    name: 'People who fled, per 1,000 inhabitants',
    warm: true,
    source: 'UNHCR',
    url: 'https://www.unhcr.org/refugee-statistics/',
    fmt: some,
    note: `For every 1,000 people who live in the country they left. ${FLED}`,
    load: () => perHead(unhcr('coo')),
  },
  {
    id: 'refa',
    name: 'Refugees and others taken in',
    source: 'UNHCR',
    url: 'https://www.unhcr.org/refugee-statistics/',
    fmt: big,
    note: FLED,
    load: () => unhcr('coa'),
  },
  {
    id: 'refahead',
    name: 'Refugees taken in, per 1,000 inhabitants',
    source: 'UNHCR',
    url: 'https://www.unhcr.org/refugee-statistics/',
    fmt: some,
    note: `Shows where they are many for the size of the country, also in a small one. ${FLED}`,
    load: () => perHead(unhcr('coa')),
  },
  {
    id: 'ioda',
    name: 'Internet drops, last 7 days',
    warm: true,
    source: 'IODA',
    url: 'https://ioda.inetintel.cc.gatech.edu/',
    fmt: percent,
    note: 'How much was gone at the worst moment, compared with the days before. Drops seen only in Google or background traffic, and those of very many countries at the same moment, are left out.',
    load: async () => {
      const [{ rows, until }, m] = await Promise.all([outageDrops(7), byCode()]),
        { lands, unread } = losses(rows, until - 7 * 86400, until);
      return Object.assign(
        new Map(lands.filter(x => !x.weak && m.has(x.cc)).map(x => [code3(m.get(x.cc)), Math.max(...x.drops.map(d => d.deep))])),
        { years: ['the last 7 days', unreadWords(unread)].filter(Boolean).join('. ') },
      );
    },
  },
  {
    id: 'grants',
    name: 'US federal grants, by state',
    source: 'USAspending',
    url: 'https://www.usaspending.gov/',
    fmt: v => each(v) + ' a person',
    states: true,
    load: async () => {
      const n = new Date(),
        y = n.getMonth() >= 9 ? n.getFullYear() : n.getFullYear() - 1,
        j = await get('https://api.usaspending.gov/api/v2/search/spending_by_geography/', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            scope: 'place_of_performance',
            geo_layer: 'state',
            filters: {
              time_period: [{ start_date: `${y - 1}-10-01`, end_date: `${y}-09-30` }],
              award_type_codes: ['02', '03', '04', '05'],
            },
          }),
          src: 'USAspending',
          ttl: 864e5,
          timeout: 45000,
        });
      return Object.assign(new Map(j.results.filter(r => r.per_capita).map(r => [r.display_name, r.per_capita])), {
        years: `October ${y - 1} to September ${y}`,
      });
    },
  },
];
/**
 * People who fled their country, by origin (k: 'coo') or by where they are now ('coa'). UNHCR counts most Venezuelans and many Afghans
 * not as refugees but as "other people in need of international protection" (oip): without them six million are missing.
 */
export async function unhcr(k) {
  const y = new Date().getFullYear() - 1,
    all = x => (+x.refugees || 0) + (+x.oip || 0);
  for (const yr of [y, y - 1]) {
    const j = await get(`https://api.unhcr.org/population/v1/population/?limit=400&year=${yr}&${k}_all=true`, {
      src: 'UNHCR',
      ttl: 864e5,
    });
    if (j.items?.length > 20)
      return Object.assign(new Map(j.items.filter(x => all(x) > 0).map(x => [x[k + '_iso'], all(x)])), {
        years: `${yr}`,
      });
  }
  throw new Error('UNHCR sent no figures for the last two years');
}

/* Things people look for that no free source gives to a web page, and why. */
export const NOTYET = [
  [
    'Ships outside the Baltic',
    'Ship positions for the whole world are sold, or need a server that stays connected. Only Finland gives them to web pages, so only its part of the sea is shown.',
  ],
  ['Flock Wi-Fi signals', 'Collected by private apps. There is no public file.'],
  ['Police Flock numbers', 'Each police force has its own page, with no combined file to read.'],
  ['Conflict records (ACLED)', 'Needs a registered account.'],
];
/* Which groups a view shows and what is on when it is first opened. sheet: what a phone opens with, where the map alone says little. */
export const MODULES = {
  // crimes are only ever shown around a place somebody looks for, which takes the board of their own section
  world: { name: 'World', groups: GROUPS.map(g => g.id).filter(g => g !== 'crime'), on: ['quakes', 'gdacs', 'volc'] },
  surveillance: { name: 'Surveillance', groups: ['cams', 'cell', 'flock', 'police'], on: ['alpr', 'cams'] },
  crime: { name: 'Crime', groups: ['crime'], on: ['crimeareas', 'crime', 'crimelive'], sheet: 'board' },
  internet: { name: 'Internet', groups: ['net', 'attack'], on: ['cables', 'outages', 'dcs'] },
  earth: { name: 'Earth', groups: ['sat', 'space', 'hazard'], on: ['sats', 'quakes', 'volc'] },
  economy: { name: 'Economy', groups: ['trade', 'traffic'], on: ['choke', 'ports'], measure: 'NY.GDP.PCAP.CD' },
  environment: { name: 'Environment', groups: ['env', 'hazard'], on: ['fires', 'air', 'cityair'] },
  government: { name: 'Government', groups: ['police', 'world', 'traffic'], on: ['mil', 'gdelt'], measure: 'grants' },
  humanitarian: { name: 'Humanitarian', groups: ['aid', 'hazard'], on: ['who', 'ifrc', 'hpc'], measure: 'refo' },
};
