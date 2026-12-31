// Jobs for what watches: licence plate readers, cameras and police technology.
import fs from 'node:fs/promises';
import path from 'node:path';
import { DAY, csvObjects, cut, get, placed, plain, r, table, unzipFirst } from '../helpers.mjs';
import { ROADS, VIEWS, roadCameras, viewCameras } from '../cameras.mjs';
import { askOSM, findOSM, key } from '../osm.mjs';
import { GONE, PLANNED, details, lifeRow, plateGrid, plateRow, speller } from '../plates.mjs';
import { townFinder } from '../towns.mjs';

export const surveillance = {
  alpr: {
    group: 'daily',
    every: DAY,
    source: 'DeFlock / OpenStreetMap',
    url: 'https://deflock.me/',
    min: 100000,
    keep: 0.85,
    limit: 10 * 60e3,
    async run({ prev, extra }) {
      const idx = await get('https://cdn.deflock.me/regions/index.json'),
        found = new Map();
      for (const reg of idx.regions) {
        const [la, lo] = reg.split('/');
        for (const x of await get(idx.tile_url.replace('{lat}', la).replace('{lon}', lo))) found.set(x.id, x);
      }
      // DeFlock's files hold direction, maker and operator only. The rest comes from OpenStreetMap itself, for readers that have more.
      const more = new Map(),
        late = [],
        surveillance = states =>
          `VALUES ?state { ${states.map(k => key(k + ':man_made')).join(' ')} } ?s ?state "surveillance" .`;
      let marked = null;
      try {
        const reader = `?s ${key('surveillance:type')} "ALPR" .`,
          keys = ['model', 'ref', 'operator:type', 'camera:mount', 'surveillance:zone', 'start_date', 'end_date', 'check_date'];
        for (const [s, k, v] of await askOSM(
          `SELECT ?s ?k ?v WHERE { ${reader} VALUES ?k { ${keys.map(key).join(' ')} } ?s ?k ?v }`,
        )) {
          const id = +s.replace(/^.*\//, '');
          (more.get(id) || more.set(id, {}).get(id))[k.replace(/^.*Key:/, '')] = v;
        }
      } catch (e) {
        console.warn(`     alpr: ${e.message}`);
        late.push('Details of readers (OpenStreetMap)');
      }
      try {
        marked = await findOSM(surveillance([...PLANNED, ...GONE]));
      } catch (e) {
        console.warn(`     alpr: ${e.message}`);
        late.push('Planned and removed readers (OpenStreetMap)');
      }
      if (late.length) extra.late = late;
      const all = [...found.values()],
        tags = [...all, ...(marked || [])].map(x => x.tags || {}),
        maker = speller(tags.map(t => t.manufacturer || t.brand || t['removed:manufacturer'])),
        operator = speller(tags.map(t => t.operator || t['removed:operator'])),
        brand = table(),
        op = table(),
        ids = [x => brand.id(maker(x)), x => op.id(operator(x))],
        spot = (la, lo) => r(la, 5) + ',' + r(lo, 5),
        // while OpenStreetMap does not answer, the details of the older copy stay
        before = new Map((more.size || !prev ? [] : prev.data.rows).filter(x => x[6]).map(x => [spot(x[0], x[1]), x[6]])),
        known = x => (more.has(x.id) ? details(more.get(x.id)) : before.get(spot(x.lat, x.lon)) || {}),
        seen = new Map();
      for (const x of all) {
        const row = plateRow(x, ...ids, known(x)),
          // the same reader is often entered twice: same spot, direction and names. The one that says more stays.
          key = row && JSON.stringify(row.slice(0, 6));
        if (row && !(seen.get(key)?.length >= row.length)) seen.set(key, row);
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
  // The same readers as counts in small squares, for the view from far away. Made again whenever alpr is.
  alprgrid: {
    group: 'daily',
    every: DAY,
    after: 'alpr',
    source: 'DeFlock / OpenStreetMap',
    url: 'https://deflock.me/',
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
    // rows may have a sixth field, the live video, a seventh, 1 when that was off, and an eighth, the date of a picture older than a day
    v: 4,
    limit: 14 * 60e3,
    run: roadCameras,
  },
  views: {
    group: 'daily',
    every: DAY, // the videos of the parks get a new address now and then
    source: VIEWS.join(', '),
    min: 200,
    v: 3, // rows have an area as their ninth field and may have the date of the picture as their tenth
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
          cut(x.Summary, 220),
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
  surv: {
    group: 'weekly',
    every: 7 * DAY,
    source: 'OpenStreetMap',
    url: 'https://wiki.openstreetmap.org/wiki/Tag:man_made=surveillance',
    min: 200000,
    v: 2,
    async run({ extra }) {
      // World overview only: how many surveillance devices sit in each 0.1 degree cell. Close up, the page asks OpenStreetMap itself.
      // Plate readers are left out, as they are close up, because they have a layer of their own.
      const rows = (
        await askOSM(`SELECT ?a ?o (COUNT(DISTINCT ?s) AS ?n) WHERE {
          ?s ${key('man_made')} "surveillance" . ?s rdf:type osm:node . ?s geo:hasGeometry/geo:asWKT ?g .
          OPTIONAL { ?s ${key('surveillance:type')} ?type } FILTER(!BOUND(?type) || ?type != "ALPR")
          BIND(FLOOR(geof:latitude(?g) * 10) AS ?a) BIND(FLOOR(geof:longitude(?g) * 10) AS ?o) } GROUP BY ?a ?o`)
      )
        .map(([a, o, n]) => [r((+a + 0.5) / 10, 2), r((+o + 0.5) / 10, 2), +n])
        .filter(x => placed(x[0], x[1]) && x[2] > 0)
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      extra.note = 'Only devices that volunteers have mapped, so an empty area does not mean that there are none.';
      return { total: rows.reduce((n, x) => n + x[2], 0), noalpr: true, rows };
    },
  },
};
