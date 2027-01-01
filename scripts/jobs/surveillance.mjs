// Jobs for what watches: licence plate readers, cameras and police technology.
import fs from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { pack, square } from '../../js/map/packed.js';
import { DAY, csvObjects, cut, get, placed, plain, r, table, unzipFirst } from '../helpers.mjs';
import { ROADS, VIEWS, roadCameras, viewCameras } from '../cameras.mjs';
import { anyTagged, findOSM, pointsOSM, tagged } from '../osm.mjs';
import { GONE, PLANNED, details, lifeRow, plateGrid, plateRow, speller } from '../plates.mjs';
import { townFinder } from '../towns.mjs';

/* What is taken over of a plate reader */
const READER = [
  'direction',
  'camera:direction',
  'manufacturer',
  'brand',
  'operator',
  'model',
  'ref',
  'operator:type',
  'camera:mount',
  'surveillance:zone',
  'start_date',
  'end_date',
  'check_date',
];

/* What is taken over of other devices: what js/map/layers.js shows of them, without the notes of volunteers, which can say anything.
   The map asks OpenStreetMap for those when somebody picks a device. */
const DEVICE = [...READER, 'surveillance:type', 'surveillance', 'camera:type', 'survey:date'].filter(k => k !== 'operator:type'),
  short = x => ({ ...x, tags: Object.fromEntries(Object.entries(x.tags).map(([k, v]) => [k, cut(v, 200)])) });

/* The words of an agency's name that are its own, each cut to three letters, so that a slip of the keyboard makes no other agency of it. */
const COMMON =
  /^(the|of|and|for|in|at|police|dep\w*|sheriff\w*|offi\w*|county|city|town|township|village|borough|parish|state|public|safety|center|centre|regional|intelligence|information|division|bureau|agency|university|college|district|saint|st|north|south|east|west|new|mount|mt|fort|ft|port|lake)$/;
const words = s =>
    plain(s)
      .toLowerCase()
      .replace(/['’‘]s?\b/g, '')
      .match(/[a-z]+/g) || [],
  own = s => words(s).filter(w => !COMMON.test(w)).map(w => w.slice(0, 3)); // prettier-ignore
/**
 * Some records of the atlas carry the sentence of another agency: Arizona's "The Boston Regional Intelligence Center is one of ...". Gives a
 * test for that: the sentence begins with the name of another agency of the list, and holds neither this one's name nor its town.
 */
export function strayText(agencies) {
  const known = new Set(agencies.map(a => words(a).join(' ')));
  return (agency, city, text) => {
    const w = words(text),
      from = w[0] === 'the' ? 1 : 0;
    let n = Math.min(9, w.length - from);
    while (n > 1 && !known.has(w.slice(from, from + n).join(' '))) n--;
    if (n < 2 || w[from + n] === 'and') return false; // "The Honolulu Police Department and ..." can be about all of Hawaii
    const mine = new Set([...own(agency), ...own(city)]),
      other = own(w.slice(from, from + n).join(' '));
    return mine.size > 0 && other.length > 0 && !own(text).some(x => mine.has(x));
  };
}

/** Whether a copy is so new, and so complete, that what is not in it has been added in the last days. */
const recent = prev => !prev.late && Date.now() - Date.parse(prev.updated) < 3 * DAY;

export const surveillance = {
  // All plate readers of the world, as volunteers enter them in OpenStreetMap. (DeFlock shows the same ones, but refuses the machines
  // that build this site.)
  alpr: {
    group: 'daily',
    every: DAY,
    source: 'OpenStreetMap',
    url: 'https://wiki.openstreetmap.org/wiki/Tag:surveillance:type%3DALPR',
    min: 100000,
    keep: 0.85,
    limit: 10 * 60e3,
    async run({ prev, extra }) {
      // Some are entered as "camera;ALPR" or, in Europe, as "ANPR"
      const { list: all, at } = await findOSM(
        `tags ? 'surveillance:type' AND tags->>'surveillance:type' ~* '(^|[^a-z])a[ln]pr'`,
        READER,
      );
      if (all.filter(x => x.lat == null).length > all.length / 100) throw new Error('many readers came back without their place');
      extra.asOf = at.match(/^\d{4}-\d\d-\d\d/)?.[0];
      let marked = null;
      try {
        const states = [...PLANNED, ...GONE].map(k => k + ':man_made'),
          had = new Map([...(prev?.data.planned || []), ...(prev?.data.gone || [])].map(x => [x[6]?.id, x[6]?.noted]));
        // The service does not say when something was last changed. A day that is known stays, and what was not marked in the
        // copy of a day or two ago was marked since.
        marked = (await findOSM(anyTagged(states, 'surveillance'))).list.map(x => ({
          ...x,
          timestamp: had.get(String(x.id)) || (had.size && !had.has(String(x.id)) && recent(prev) ? extra.asOf : ''),
        }));
      } catch (e) {
        console.warn(`     alpr: ${e.message}`);
        extra.late = ['Planned and removed readers'];
      }
      const tags = [...all, ...(marked || [])].map(x => x.tags),
        maker = speller(tags.map(t => t.manufacturer || t.brand || t['removed:manufacturer'])),
        operator = speller(tags.map(t => t.operator || t['removed:operator'])),
        brand = table(),
        op = table(),
        ids = [x => brand.id(maker(x)), x => op.id(operator(x))],
        seen = new Map();
      for (const x of all) {
        const row = plateRow(x, ...ids, details(x.tags)),
          // the same reader is often entered twice: same spot, direction and names. The one that says more stays.
          same = row && JSON.stringify(row.slice(0, 6));
        if (row && !(seen.get(same)?.length >= row.length)) seen.set(same, row);
      }
      const rows = [...seen.values()]
        // neighbours side by side make the compressed file about a tenth smaller
        .sort((a, b) => Math.floor(a[0]) - Math.floor(b[0]) || Math.floor(a[1]) - Math.floor(b[1]) || a[0] - b[0]);
      extra.note =
        'Mapped by volunteers, so many readers are missing. Removed ones are listed only where somebody marked them instead of deleting them.';
      const data = { rows },
        life = (marked || []).map(x => lifeRow(x, ...ids)).filter(Boolean);
      for (const [k, states] of [
        ['planned', PLANNED],
        ['gone', GONE],
      ])
        if (marked) data[k] = life.filter(x => states.includes(x.state)).map(x => x.row);
        else if (prev?.data[k])
          // these rows point into the older tables of names, so the names are looked up again
          data[k] = prev.data[k].map(x => [
            ...x.slice(0, 3),
            brand.id(prev.data.brand[x[3]]),
            op.id(prev.data.op[x[4]]),
            ...x.slice(5),
          ]);
      return { brand: brand.out, op: op.out, ...data };
    },
  },
  // The same readers as counts in small squares, for the view from far away. Made again whenever alpr is, and as old as alpr is.
  alprgrid: {
    group: 'daily',
    every: DAY,
    after: 'alpr',
    source: 'OpenStreetMap',
    url: 'https://wiki.openstreetmap.org/wiki/Tag:surveillance:type%3DALPR',
    min: 100000,
    async run({ out }) {
      return plateGrid(JSON.parse(await fs.readFile(path.join(out, 'alpr.json'), 'utf8')).data);
    },
  },
  cams: {
    group: 'daily',
    every: DAY,
    source: ROADS.map(o => o.name).join(', '),
    min: 3000,
    // rows may have a sixth field, the live video, a seventh, 1 when that was off, and an eighth, the date of a picture older than a day.
    // Since 6 each owner has a pace and cameras of one name are told apart
    // since 5 the pictures themselves are looked at (picture.mjs), since 7 two of one name are told apart by what their owners say,
    // since 8 also when the owner spells it in two ways: a list made without that, however new, does not replace this one
    v: 8,
    limit: 14 * 60e3,
    run: roadCameras,
  },
  views: {
    group: 'daily',
    every: DAY, // the videos of the parks get a new address now and then
    source: VIEWS.join(', '),
    min: 200,
    // rows have an area as their ninth field and may have the date of the picture as their tenth, and as their eleventh 1 when they stand
    // only somewhere in their park
    v: 6, // since 4 as with the cameras above, since 6 with those that are shown on a page elsewhere
    limit: 12 * 60e3,
    run: viewCameras,
  },
  atlas: {
    group: 'daily',
    every: 7 * DAY,
    source: 'EFF Atlas of Surveillance',
    url: 'https://atlasofsurveillance.org/',
    min: 10000,
    keep: 0.85,
    v: 2, // since 2 without sentences about another agency
    async run({ extra }) {
      const census = k => `https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_${k}_national.zip`;
      const [raw, towns, townships, counties] = await Promise.all([
        get('https://atlasofsurveillance.org/download.csv', { as: 'text' }),
        get('https://download.geonames.org/export/dump/cities500.zip', { as: 'buffer', timeout: 90e3 }),
        get(census('cousubs'), { as: 'buffer', timeout: 90e3 }),
        get(census('counties'), { as: 'buffer', timeout: 90e3 }),
      ]);
      const where = townFinder({
          geonames: unzipFirst(towns).toString('utf8'),
          townships: unzipFirst(townships).toString('utf8'),
          counties: unzipFirst(counties).toString('utf8'),
        }),
        list = csvObjects(raw).map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, plain(v)]))),
        vendor = speller(list.map(x => x.Vendor)),
        stray = strayText(list.map(x => x.Agency)),
        tech = table(),
        vend = table(),
        seen = new Map();
      for (const x of list) {
        const at = where(x.City, x.County, x.State, x.Agency);
        const row = [
          tech.id(x.Technology),
          x.Agency,
          x.City,
          x.State,
          at ? at.la : null,
          at ? at.lo : null,
          vend.id(vendor(x.Vendor)),
          stray(x.Agency, x.City, x.Summary) ? '' : cut(x.Summary, 220),
          x['Link 1'],
        ];
        if (at?.county) row.push('county');
        // some records are in the list twice: the one that says more stays
        const k = [row[0], x.Agency, x.City, x.State, row[6]].join('|'),
          had = seen.get(k);
        if (!had || had[7].length < row[7].length || (!had[8] && row[8])) seen.set(k, row);
      }
      const rows = [...seen.values()],
        lost = rows.filter(x => x[4] == null).length;
      extra.note = `Points are the middle of the town or county, not the device. For ${lost} records no place was found: they are in the list, not on the map.`;
      return { tech: tech.out, vendor: vend.out, rows };
    },
  },
  // Everything else that watches: cameras, microphones, guards. Plate readers are left out, because they have a layer of their own.
  // data/surv.json says how many are in each 0.1 degree square. data/surv/ has each of them, in one small file for a whole degree
  // (js/map/packed.js). Like the phone cells, those files are only on the site and never in the repository.
  surv: {
    group: 'weekly',
    every: 7 * DAY,
    source: 'OpenStreetMap',
    url: 'https://wiki.openstreetmap.org/wiki/Tag:man_made=surveillance',
    min: 200000,
    v: 2,
    limit: 12 * 60e3,
    // both must be from the same moment
    async missing(out) {
      const read = f => fs.readFile(path.join(out, f), 'utf8').then(JSON.parse);
      const [a, b] = await Promise.all([read('surv/made.json'), read('surv.json')]).catch(() => [null, null]);
      return !a || a.at !== b.data.tiles;
    },
    async run({ extra, out }) {
      const all = [],
        PARTS = 4; // four answers of 20 MB rather than one of 80
      let at = '';
      for (let k = 0; k < PARTS; k++) {
        const part = await pointsOSM(
          `${tagged('man_made', 'surveillance')} AND NOT ${tagged('surveillance:type', 'ALPR')} AND osm_id % ${PARTS} = ${k}`,
          DEVICE,
        );
        if (!part.list.length) throw new Error('a part of the cameras is missing');
        at ||= part.at;
        for (const x of part.list) if (placed(x.lat, x.lon)) all.push(short(x));
      }
      extra.asOf = at.match(/^\d{4}-\d\d-\d\d/)?.[0];
      // built beside the old ones and swapped at the end, so that a run that is cut off leaves the old ones whole
      const dir = path.join(out, 'surv.new'),
        tiles = Map.groupBy(all, x => square(x.lat, x.lon));
      await fs.rm(dir, { recursive: true, force: true });
      await fs.mkdir(dir, { recursive: true });
      for (const [k, l] of tiles)
        await fs.writeFile(path.join(dir, k + '.json.gz'), gzipSync(JSON.stringify(pack(l)), { level: 9 }));
      await fs.writeFile(path.join(dir, 'made.json'), JSON.stringify({ at, tiles: tiles.size }));
      await fs.rm(path.join(out, 'surv'), { recursive: true, force: true });
      await fs.rename(dir, path.join(out, 'surv'));
      const squares = new Map();
      for (const x of all) {
        const k = Math.floor(x.lat * 10) + ',' + Math.floor(x.lon * 10);
        squares.set(k, (squares.get(k) || 0) + 1);
      }
      extra.note = 'Only devices that volunteers have mapped, so an empty area does not mean that there are none.';
      return {
        total: all.length,
        noalpr: true,
        tiles: at, // the files for the close view that belong to this count
        rows: [...squares]
          .map(([k, n]) => [...k.split(',').map(v => r((+v + 0.5) / 10, 2)), n])
          .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
      };
    },
  },
  // Two short lists for the whole world: what Flock sells besides plate readers, and what is planned or gone besides plate readers
  devices: {
    group: 'daily',
    every: DAY,
    source: 'OpenStreetMap',
    url: 'https://wiki.openstreetmap.org/wiki/Tag:man_made=surveillance',
    min: 3000,
    async run({ extra }) {
      const flock = await pointsOSM(
          `${tagged('man_made', 'surveillance')} AND (${['manufacturer', 'brand', 'name'].map(k => `tags->>'${k}' ~* 'flock'`).join(' OR ')})`,
          [...DEVICE, 'name'],
        ),
        states = [...PLANNED, ...GONE],
        marked = await pointsOSM(
          anyTagged(
            states.map(k => k + ':man_made'),
            'surveillance',
          ),
          [...DEVICE, 'man_made', ...states.flatMap(k => ['man_made', ...DEVICE].map(t => `${k}:${t}`))],
        ),
        good = l => l.filter(x => placed(x.lat, x.lon)).map(short);
      if (!flock.list.length || !marked.list.length) throw new Error('one of the two lists is empty');
      extra.asOf = flock.at.match(/^\d{4}-\d\d-\d\d/)?.[0];
      extra.note = 'Only what volunteers have mapped, so many are missing.';
      const kit = good(flock.list)
          .filter(x => !/^ALPR$/i.test(x.tags['surveillance:type']))
          .map(({ tags: { name, ...tags }, ...x }) => ({
            ...x,
            tags: /flock|dock|drone/i.test(name) ? { ...tags, name } : tags,
          })),
        rest = good(marked.list).filter(x => !lifeRow(x, String, String)); // plate readers are in alpr
      return { total: kit.length + rest.length, flock: pack(kit), marked: pack(rest) };
    },
  },
};
