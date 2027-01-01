// Jobs for lists that hardly change: countries, towns, ports, airports, power plants and the stars one sees.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DAY, csvObjects, get, placed, plain, portwatch, r, unzipFirst } from '../helpers.mjs';
import { borders } from '../copies.mjs';
import { anyTagged, findOSM, findSites, tagged } from '../osm.mjs';
import { countryFinder, fromOSM, fromWRI, isOver, markShut, mergePlants } from '../plants.mjs';

/**
 * One row for each country code. Natural Earth lists some islands on their own under the code of their country (Ashmore and Cartier
 * under Australia's), and then a code would lead to whichever comes last. The row with the most people keeps its name and its middle.
 */
export function oneEach(rows) {
  const by = new Map(),
    shapes = c => (c.t === 'Polygon' ? [c.g] : c.g);
  for (const c of rows) {
    const k = /^[A-Z]{2}$/.test(c.a2) ? c.a2 : c.n,
      had = by.get(k);
    if (!had) by.set(k, c);
    else {
      const [main, more] = (had.pop || 0) >= (c.pop || 0) ? [had, c] : [c, had];
      by.set(k, { ...main, t: 'MultiPolygon', g: [...shapes(main), ...shapes(more)] });
    }
  }
  return [...by.values()];
}

/** What is corrected in the list of GeoNames, and a mark of that text for the copies made with it. */
const corrections = () => fs.readFile(new URL('./geonames.json', import.meta.url), 'utf8'),
  mark = text => createHash('sha256').update(text).digest('hex').slice(0, 12);

export const reference = {
  countries: {
    group: 'static',
    every: 365 * DAY,
    source: 'Natural Earth',
    url: 'https://www.naturalearthdata.com/',
    min: 200,
    keep: 0.95,
    v: 2, // one row for each code: islands that share the code of their country are part of it
    async run({ extra }) {
      extra.note =
        'Borders show who controls a place, not who claims it. Population figures are estimates, most of them from 2019.';
      const g = await get(
        'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson',
      );
      const round = c => (typeof c[0] === 'number' ? [r(c[0], 2), r(c[1], 2)] : c.map(round));
      const thin = ring => ring.filter((p, i) => !i || p[0] !== ring[i - 1][0] || p[1] !== ring[i - 1][1]);
      const rows = g.features.map(f => {
        const p = f.properties,
          geo = f.geometry;
        const co = round(geo.coordinates);
        const clean = geo.type === 'Polygon' ? co.map(thin) : co.map(x => x.map(thin));
        return {
          n: p.NAME_LONG,
          a2: p.ISO_A2_EH,
          a3: p.ISO_A3_EH,
          c: p.CONTINENT,
          pop: p.POP_EST,
          x: r(p.LABEL_X, 2),
          y: r(p.LABEL_Y, 2),
          t: geo.type,
          g: clean,
        };
      });
      return oneEach(rows);
    },
  },
  states: {
    group: 'static',
    every: 365 * DAY,
    source: 'PublicaMundi / US Census',
    url: 'https://github.com/PublicaMundi/MappingAPI',
    min: 50,
    keep: 0.95,
    async run() {
      const g = await get('https://raw.githubusercontent.com/PublicaMundi/MappingAPI/master/data/geojson/us-states.json');
      const round = c => (typeof c[0] === 'number' ? [r(c[0], 2), r(c[1], 2)] : c.map(round));
      return g.features.map(f => ({ n: f.properties.name, t: f.geometry.type, g: round(f.geometry.coordinates) }));
    },
  },
  cities: {
    group: 'static',
    every: 90 * DAY,
    source: 'GeoNames; OpenStreetMap',
    url: 'https://www.geonames.org/',
    min: 25000,
    keep: 0.9,
    // the four parts of Macau that GeoNames files under China stand under Macau, like the rest of it. Towns that it has under the name
    // of one of their quarters, as in Japan and China, have their own, those that it has in the wrong place are where they are, a few have
    // the right number of people, and none is there twice (geonames.json, by number, see districts.mjs)
    v: 5,
    // a copy made with other corrections is made anew with the next run, and not only after the 90 days. So the copy in the repository
    // need not change for a few rows: each version of it would stay there for ever (docs/universe.md, Size)
    missing: async out =>
      JSON.parse(await fs.readFile(path.join(out, 'cities.json'), 'utf8').catch(() => '{}')).corrected !==
      mark(await corrections()),
    async run({ extra }) {
      const text = await corrections(),
        { names, places, people, twice } = JSON.parse(text);
      extra.corrected = mark(text);
      const t = unzipFirst(await get('https://download.geonames.org/export/dump/cities15000.zip', { as: 'buffer' })).toString(
        'utf8',
      );
      return t
        .split('\n')
        .filter(Boolean)
        .map(l => l.split('\t'))
        .filter(c => !twice.includes(c[0]))
        .map(c => [
          names[c[0]] || c[1],
          c[8] === 'CN' && /^(HK|MO)$/.test(c[9]) ? c[9] : c[8],
          c[8] === 'US' ? c[10] : '',
          ...(places[c[0]] || [r(c[4], 3), r(c[5], 3)]),
          people[c[0]] || r(c[14], 0) || 0,
        ])
        .filter(c => placed(c[3], c[4]))
        .sort((a, b) => b[5] - a[5]);
    },
  },
  ports: {
    group: 'static',
    every: 30 * DAY,
    source: 'IMF PortWatch',
    url: 'https://portwatch.imf.org/',
    min: 1200,
    v: 2,
    async run({ extra, out }) {
      const iso2 = Object.fromEntries((await borders(out)).map(c => [c.a3, c.a2]));
      const rows = (await portwatch('PortWatch_ports_database', 'portname,ISO3,lat,lon,vessel_count_total,LOCODE'))
        .map(x => {
          const ships = x.vessel_count_total || 0,
            code = (x.LOCODE || '').replace(/\s/g, '');
          return [
            plain(x.portname),
            r(x.lat),
            r(x.lon),
            // four sizes by the ships counted: about the busiest tenth, quarter, half, and the rest
            ships >= 2500 ? 1 : ships >= 1000 ? 2 : ships >= 300 ? 3 : 4,
            iso2[x.ISO3] || code.slice(0, 2), // the UN code of a port starts with its country
            '',
            code,
            ships,
          ];
        })
        .filter(x => x[0] && placed(x[1], x[2]));
      extra.note = 'Ports with regular calls by large ships, counted from their radio signals. Small harbours are missing.';
      const seen = new Set();
      return rows.sort((a, b) => b[7] - a[7]).filter(x => !seen.has(x[0] + x[4]) && seen.add(x[0] + x[4]));
    },
  },
  airports: {
    group: 'static',
    every: 30 * DAY,
    source: 'OurAirports',
    url: 'https://ourairports.com/',
    min: 2500,
    keep: 0.85,
    async run() {
      const a = csvObjects(await get('https://davidmegginson.github.io/ourairports-data/airports.csv', { as: 'text' }));
      return (
        a
          .filter(x => x.type === 'large_airport' || (x.type === 'medium_airport' && x.scheduled_service === 'yes'))
          // the volunteers' list also holds jokes and doubles: "North Pole Santa Airport", "(Duplicate) Edmonton"
          .filter(x => !/duplicate|santa airport|\bclosed\b/i.test(x.name) && Math.abs(+x.latitude_deg) < 89.9)
          .map(x => [
            x.name,
            r(x.latitude_deg),
            r(x.longitude_deg),
            x.iata_code,
            x.gps_code || x.ident,
            x.iso_country,
            x.municipality,
            x.type[0],
          ])
          .filter(x => placed(x[1], x[2]))
      );
    },
  },
  plants: {
    group: 'static',
    every: 30 * DAY,
    source: 'OpenStreetMap; WRI Global Power Plant Database (2021)',
    url: 'https://wiki.openstreetmap.org/wiki/Tag:power=plant',
    min: 8000,
    v: 3, // since 3 with a remark on nuclear plants that are shut
    async run({ extra, out }) {
      const states = ['disused', 'abandoned', 'demolished', 'removed', 'was', 'razed', 'destroyed', 'decommissioned'],
        life = ['end_date', 'status', ...states];
      const size = '[1-9][0-9][0-9]|GW', // leaves out what cannot be 100 MW; fromOSM() then reads the size properly
        was = states.map(k => k + ':power'),
        all = (
          await findOSM(`${tagged('power', 'plant')} AND tags->>'plant:output:electricity' ~* '${size}'`, [
            'name',
            'name:en',
            'operator',
            'operator:en',
            'plant:source',
            'plant:output:electricity',
            ...life,
          ])
        ).list,
        reactors = (
          await findOSM(`(${tagged('generator:source', 'nuclear')} OR ${tagged('disused:generator:source', 'nuclear')})`, [
            'power',
            ...was,
            ...life,
          ])
        ).list
          .filter(e => placed(e.lat, e.lon) && [e.tags.power, ...was.map(k => e.tags[k])].includes('generator'))
          .map(e => ({ la: e.lat, lo: e.lon, over: isOver(e.tags) })),
        gone = (await findOSM(anyTagged(was, 'plant'), ['name'])).list,
        sites = await findSites([
          `["power"="plant"]["plant:output:electricity"~"${size}",i]`,
          ...was.map(k => `["${k}"="plant"]`),
        ]);
      const live = [...all, ...sites.filter(x => x.tags.power === 'plant')].map(fromOSM).filter(Boolean);
      if (live.length < 6000) throw new Error(`OpenStreetMap gave only ${live.length} plants`);
      const closed = [...gone, ...all.filter(x => isOver(x.tags)), ...sites.filter(x => x.tags.power !== 'plant')]
        .filter(e => placed(e.lat, e.lon))
        .map(e => ({ la: e.lat, lo: e.lon }));
      const wri = csvObjects(
        await get(
          'https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv',
          { as: 'text', timeout: 90e3 },
        ),
      )
        .map(fromWRI)
        .filter(Boolean);
      const countries = await borders(out),
        data = mergePlants(markShut(live, reactors), closed, markShut(wri, reactors), countryFinder(countries)),
        old = data.rows.filter(x => x[7]).length,
        shut = data.rows.filter(x => x[8]).length;
      extra.note = `${(data.rows.length - old).toLocaleString('en-US')} plants are from OpenStreetMap as it is now. The other ${old.toLocaleString('en-US')} are only in a list from 2021, so some of them may have closed. Of the nuclear ones, ${shut} are marked as shut. Whether a plant runs today is not known here.`;
      return data;
    },
  },
  sky: {
    group: 'static',
    every: 365 * DAY,
    min: 1000,
    v: 2,
    source: 'd3-celestial (HYG / Hipparcos)',
    url: 'https://github.com/ofrohn/d3-celestial',
    async run() {
      const base = 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/';
      const [s, n, l, c, m] = await Promise.all(
        ['stars.6.json', 'starnames.json', 'constellations.lines.json', 'constellations.json', 'messier.json'].map(f =>
          get(base + f),
        ),
      );
      // Some names are used for two or more stars. The one that the name officially belongs to keeps it alone, by Hipparcos number.
      const holders = new Set(
          '4422 5542 7607 13288 14135 17448 20535 29655 41704 45941 72622 97165 97278 98066 109268 113963'.split(' '),
        ),
        // the source leaves the constellation of these out
        missing = { 48615: 'Hya', 58952: 'Cam', 78727: 'Sco', 86782: 'Dra' },
        // and translates these oddly
        english = {
          UMa: 'Great Bear',
          UMi: 'Little Bear',
          Pup: 'Stern',
          Pyx: "Mariner's Compass",
          Cir: 'Drawing Compasses',
          Nor: "Carpenter's Square",
          Men: 'Table Mountain',
          Oph: 'Serpent Bearer',
          Cae: "Engraver's Chisel",
          Hya: 'Water Snake',
          Hyi: 'Little Water Snake',
          Hor: 'Pendulum Clock',
          Pic: "Painter's Easel",
          Ret: 'Eyepiece Grid',
          Cru: 'Southern Cross',
          Equ: 'Little Horse',
          Lib: 'Scales',
        },
        shown = s.features.map(f => n[f.id]?.name).filter(Boolean),
        twice = new Set(shown.filter((x, i) => shown.indexOf(x) !== i));
      return {
        stars: s.features.map(f => {
          const k = n[f.id] || {},
            o = [r(f.geometry.coordinates[0], 2), r(f.geometry.coordinates[1], 2), f.properties.mag, r(f.properties.bv, 1)];
          if (k.name) {
            const con = k.c || missing[f.id] || '',
              letter = (k.desig || '').replace('undefined', 'υ'),
              also = letter && con && !letter.startsWith('HD') ? `${letter} ${con}` : k.hd || '';
            // name, constellation, Hipparcos number, other name
            o.push(twice.has(k.name) && !holders.has(String(f.id)) ? `${k.name} (${also})` : k.name, con, +f.id, also);
          }
          return o;
        }),
        lines: l.features.map(f => ({ id: f.id, g: f.geometry.coordinates.map(a => a.map(p => [r(p[0], 1), r(p[1], 1)])) })),
        names: c.features.map(f => [
          f.id,
          english[f.id] || f.properties.en || f.properties.name,
          r(f.geometry.coordinates[0], 1),
          r(f.geometry.coordinates[1], 1),
          +f.properties.rank,
          f.properties.name,
        ]),
        messier: m.features.map(f => [
          f.id,
          f.properties.desig,
          f.properties.alt,
          f.properties.type,
          f.properties.mag,
          f.properties.dim,
          r(f.geometry.coordinates[0], 3),
          r(f.geometry.coordinates[1], 3),
        ]),
      };
    },
  },
};
