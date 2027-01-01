// Jobs for what watches: licence plate readers, cameras and police technology.
import fs from 'node:fs/promises';
import path from 'node:path';
import { DAY, csvObjects, cut, get, placed, plain, r, table, unzipFirst } from '../helpers.mjs';
import { ROADS, VIEWS, roadCameras, viewCameras } from '../cameras.mjs';
import { anyTagged, askOSM, findOSM, tagged } from '../osm.mjs';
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
    // since 5 the pictures themselves are looked at (picture.mjs), since 7 two of one name are told apart by what their owners say: a
    // list made without that, however new, does not replace this one
    v: 7,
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
      const { rows: squares, at } = await askOSM(`SELECT FLOOR(ST_Y(geom) * 10) AS a, FLOOR(ST_X(geom) * 10) AS o, COUNT(*) AS n
        FROM postpass_point WHERE ${tagged('man_made', 'surveillance')} AND NOT ${tagged('surveillance:type', 'ALPR')} GROUP BY 1, 2`);
      extra.asOf = at.match(/^\d{4}-\d\d-\d\d/)?.[0];
      const rows = squares
        .map(x => [r((+x.a + 0.5) / 10, 2), r((+x.o + 0.5) / 10, 2), +x.n])
        .filter(x => placed(x[0], x[1]) && x[2] > 0)
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      extra.note = 'Only devices that volunteers have mapped, so an empty area does not mean that there are none.';
      return { total: rows.reduce((n, x) => n + x[2], 0), noalpr: true, rows };
    },
  },
};
