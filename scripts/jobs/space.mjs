// Jobs about space: satellites, everything else in orbit, spacecraft and asteroids.
import { DAY, HOUR, csvObjects, get, r, sleep } from '../helpers.mjs';
import { MISSIONS } from '../missions.mjs';

export const space = {
  // CelesTrak asks not to be queried more than once per update, so pages read this copy.
  sats: {
    group: 'daily',
    every: 6 * HOUR,
    min: 100,
    keep: 0.6,
    source: 'CelesTrak',
    url: 'https://celestrak.org/',
    async run({ prev, extra }) {
      const { fromTle } = await import('../orbits.mjs'),
        age = o => Date.now() - Date.parse(o.EPOCH + 'Z'),
        out = new Map(),
        newer = (id, o) => {
          const had = out.get(id);
          if (had && age(o) < age(had)) out.set(id, { ...o, kind: had.kind });
        },
        late = [];
      for (const [g, kind] of [
        ['stations', 'Space station or visitor'],
        ['science', 'Science satellite'],
        ['weather', 'Weather satellite'],
        ['gps-ops', 'GPS satellite'],
        ['visual', 'Bright satellite'],
      ]) {
        const l = await get(`https://celestrak.org/NORAD/elements/gp.php?GROUP=${g}&FORMAT=json`, { timeout: 25e3 })
          .catch(() => get(`https://raw.githubusercontent.com/satvisorcom/satvisor-data/master/celestrak/json/${g}.json`))
          .catch(e => {
            console.warn('   sats', g, e.message);
            late.push(kind);
            return (prev?.data || []).filter(o => o.kind === kind);
          });
        for (const o of l)
          if (out.has(o.NORAD_CAT_ID)) newer(o.NORAD_CAT_ID, o);
          else out.set(o.NORAD_CAT_ID, { ...o, kind });
      }
      // The copy on GitHub can be months old for some groups, so the newest orbit from any place wins
      for (const o of prev?.data || []) newer(o.NORAD_CAT_ID, o);
      if ([...out.values()].some(o => age(o) > 3 * DAY)) {
        const more = await get('https://db.satnogs.org/api/tle/?format=json').catch(e => {
          console.warn('   sats satnogs', e.message);
          return [];
        });
        for (const x of more)
          if (x.tle1 && x.tle2) newer(+x.norad_cat_id, { ...fromTle(x.tle0, x.tle1, x.tle2), by: 'SatNOGS DB' });
      }
      // Low satellites drift hundreds of kilometres from a position worked out with an orbit this old
      const good = [...out.values()].filter(o => age(o) < 10 * DAY),
        gone = out.size - good.length;
      if (late.length) extra.late = late;
      if (good.length) extra.asOf = good.map(o => o.EPOCH.slice(0, 10)).sort()[good.length >> 1];
      extra.note =
        'Positions are worked out from the newest published orbit of each satellite.' +
        (gone
          ? ` ${gone} ${gone === 1 ? 'satellite is' : 'satellites are'} left out, because the newest orbit is more than 10 days old.`
          : '') +
        (good.some(o => o.by) ? ' Some of the orbits come from SatNOGS DB (Libre Space Foundation, CC BY-SA 4.0).' : '');
      return good;
    },
  },
  // Everything in orbit that is published, for the universe tab: working satellites, dead ones, spent rockets and pieces.
  // One row each, so that 30,000 of them stay small. js/universe/small/satellites.js reads it.
  orbiting: {
    group: 'daily',
    every: 12 * HOUR,
    min: 8000,
    keep: 0.6,
    source: 'CelesTrak',
    url: 'https://celestrak.org/',
    async run({ prev, extra }) {
      const from = q => `https://celestrak.org/NORAD/elements/gp.php?${q}&FORMAT=json`,
        old = prev?.data?.rows || [],
        out = new Map(),
        late = [];
      // the list of working ones first: what is only in the other lists does not work any more
      for (const [name, url, live, spare] of [
        [
          'Working satellites',
          from('GROUP=active'),
          1,
          'https://raw.githubusercontent.com/satvisorcom/satvisor-data/master/celestrak/json/active.json',
        ],
        ['Pieces', from('NAME=DEB'), 0],
        ['Rockets', from('NAME=R/B'), 0],
        ['Old Soviet and Russian satellites', from('NAME=COSMOS'), 0],
      ]) {
        const l = await get(url, { timeout: 120e3 })
          .catch(e => (spare ? get(spare, { timeout: 120e3 }) : Promise.reject(e)))
          .catch(e => {
            console.warn('   orbiting', name, e.message);
            late.push(name);
            return null;
          });
        for (const o of l || []) {
          if (out.has(o.NORAD_CAT_ID)) continue;
          out.set(o.NORAD_CAT_ID, [
            o.NORAD_CAT_ID,
            o.OBJECT_NAME.trim(),
            o.OBJECT_ID,
            r(Date.parse(o.EPOCH + 'Z') / DAY - 10957.5, 6), // days since 2000-01-01 12:00
            o.MEAN_MOTION,
            r(o.ECCENTRICITY, 7),
            o.INCLINATION,
            o.RA_OF_ASC_NODE,
            o.ARG_OF_PERICENTER,
            o.MEAN_ANOMALY,
            +(+o.BSTAR).toPrecision(4),
            live,
          ]);
        }
        await sleep(2000);
      }
      // a list that did not come is taken from the older copy
      const now = Date.now() / DAY - 10957.5;
      for (const q of old) if (late.length && !out.has(q[0]) && now - q[3] < 10) out.set(q[0], q);
      const rows = [...out.values()].filter(q => now - q[3] < 20 && /^\d{4}-\d{3}/.test(q[2])),
        // when and for whom each was launched: from the catalogue, or as it was last time
        launches = { ...prev?.data?.launches },
        cat = await get('https://celestrak.org/pub/satcat.csv', { as: 'text', timeout: 120e3 }).catch(e => {
          console.warn('   orbiting satcat', e.message);
          return '';
        });
      for (const x of csvObjects(cat)) if (x.LAUNCH_DATE) launches[x.OBJECT_ID.slice(0, 8)] = [x.LAUNCH_DATE, x.OWNER];
      const used = new Set(rows.map(q => q[2].slice(0, 8)));
      for (const k of Object.keys(launches)) if (!used.has(k)) delete launches[k];
      if (late.length) extra.late = late;
      extra.asOf = new Date((rows.map(q => q[3]).sort((a, b) => a - b)[rows.length >> 1] + 10957.5) * DAY)
        .toISOString()
        .slice(0, 10);
      extra.note = 'Positions are worked out from the newest published orbits. They are good for about two weeks either way.';
      return { rows, launches };
    },
  },
  craft: {
    group: 'daily',
    every: 7 * DAY,
    min: 5,
    limit: 15 * 60e3,
    v: 2,
    source: 'NASA/JPL Horizons',
    url: 'https://ssd.jpl.nasa.gov/horizons/',
    // Each craft: where it was and how fast it went on a few chosen days (js/astro/ephem.js, follow() fills in the rest).
    // then: the body it stays with after its last point. free: it drifts on, so its path can be carried on as an estimate.
    async run({ prev, extra }) {
      const { horizons, thin, pack, settle, host } = await import('../orbits.mjs'),
        at = Date.parse,
        end = Date.now() + 30 * 365.25 * DAY;
      const out = [],
        late = [];
      for (const [id, n, launch, who, note, more = {}] of MISSIONS) {
        try {
          const from = at(launch) + DAY,
            turn = more.slow && at(more.slow),
            all = await horizons(
              get,
              id,
              turn
                ? [
                    [from, turn, '1d'],
                    [turn, end, '30d'],
                  ]
                : [[from, end, '1d']],
            ),
            { rows, then } = settle(all),
            c = { id, n, launch, who, note, p: pack(thin(rows, 2e-5)) };
          if (more.slow || more.free) c.free = true;
          else {
            const last = rows.at(-1);
            c.then = then || host(last);
            if (!c.then && more.goal) {
              const t = (last[0] + 10957.5) * DAY,
                [, b] = await horizons(get, more.goal + ';', [[t - DAY, t, '1d']]);
              if (Math.hypot(b[1] - last[1], b[2] - last[2], b[3] - last[3]) < 0.02) c.then = more.goal;
            }
            if (!c.then) delete c.then;
          }
          out.push(c);
        } catch (e) {
          console.warn('   ', n, e.message);
          const old = prev?.data?.find?.(x => x.id === id);
          if (old && old.p[0]?.length > 5) {
            out.push(old);
            late.push(n);
          }
        }
        await sleep(400);
      }
      if (late.length) extra.late = late;
      extra.asOf = new Date().toISOString().slice(0, 10);
      extra.note = 'Dates after today are the planned path.';
      return out;
    },
  },
  asteroids: {
    group: 'daily',
    every: DAY,
    min: 100,
    v: 2,
    source: 'NASA/JPL Small-Body Database',
    url: 'https://ssd.jpl.nasa.gov/',
    async run({ prev, extra }) {
      const { carrier, state, horizons, thin, pack } = await import('../orbits.mjs'),
        api = 'https://ssd-api.jpl.nasa.gov/',
        // blank values come first when JPL sorts, so bodies without a brightness are left out
        q = (more, where = { AND: ['H|DF'] }) =>
          get(
            `${api}sbdb_query.api?fields=full_name,e,a,i,om,w,ma,epoch,H,diameter,moid,class,pdes&full-prec=true${more}&sb-cdata=${encodeURIComponent(JSON.stringify(where))}`,
          ),
        // dwarf planets, bodies that craft have visited, famous asteroids and three comets
        known =
          '1 2 3 4 10 16 21 243 253 433 588 617 624 951 1036 1221 1566 1862 2060 2062 2867 3200 3548 4179 5535 10199 11351 15094 20000 21900 25143 28978 50000 52246 65803 90377 90482 99942 101955 136108 136199 136472 152830 162173 225088 1P 2P 67P'.split(
            ' ',
          );
      const [pha, main, famous, soon, big] = await Promise.all([
        q('&sb-group=pha&sort=H&limit=250'),
        q('&sb-class=MBA&sort=H&limit=60'),
        q('', { OR: known.map(k => 'pdes|EQ|' + k) }),
        get(api + 'cad.api?dist-max=0.05&date-min=now&date-max=%2B60&fullname=true'),
        // the larger ones that come closer than about 8 times the Moon in the next ten years
        get(api + 'cad.api?dist-max=0.02&h-max=21&date-min=now&date-max=%2B3650&fullname=true'),
      ]);
      const near = [...soon.data, ...big.data]
        .map(d => [d.at(-1).trim(), d[3], r(d[4], 5), r(d[7], 1), +d[10], r(+d[2] - 2451545, 3), d[0]])
        .filter((x, i, l) => l.findIndex(y => y[6] === x[6] && y[5] === x[5]) === i)
        .sort((a, b) => a[5] - b[5]);
      // orbits for the visitors too, so that they can be found and drawn
      const have = new Set([...pha.data, ...main.data, ...famous.data].map(x => x[12])),
        want = [...new Set(near.map(x => x[6]))].filter(k => !have.has(k)),
        visitors = want.length
          ? await q('', { OR: want.map(k => `pdes|RE|^${k.replace(/ /g, '.')}$`) }).catch(e => {
              console.warn('   asteroids visitors', e.message);
              return { data: [] };
            })
          : { data: [] };
      const Y = 365.25,
        now = Date.now() / DAY - 10957.5,
        old = new Map((prev?.data?.orbits || []).filter(o => Array.isArray(o[12])).map(o => [o[0], o])),
        carry = carrier(now - 11 * Y, now + 11 * Y),
        fine = new Set(known),
        orbits = [],
        seen = new Set();
      for (const x of [...famous.data, ...main.data, ...pha.data, ...(visitors.data || [])]) {
        const name = x[0].trim(),
          el = x.slice(1, 8).map(Number);
        if (seen.has(name) || el.some(v => !Number.isFinite(v)) || el[0] >= 1) continue;
        seen.add(name);
        const row = [
            name,
            r(el[0], 7),
            r(el[1], 7),
            ...el.slice(2, 6).map(v => r(v, 5)),
            el[6],
            x[8] && +x[8],
            x[9] && +x[9],
            x[10] && +x[10],
            x[11],
          ],
          was = old.get(name);
        // the same orbit as last time that still reaches far enough ahead needs no new work
        if (was && [1, 2, 3, 4, 5, 6, 7].every(i => was[i] === row[i]) && was[12].at(-1)[0] > now + 10 * Y) row.push(was[12]);
        else if (x[12] === '99942')
          // the Earth will bend this one's path so sharply in 2029 that only JPL's own path will do
          row.push(
            pack(thin(await horizons(get, '99942;', [[Date.now() - 11 * Y * DAY, Date.now() + 11 * Y * DAY, '1d']]), 2e-4)),
          );
        else row.push(pack(thin(carry(el[6] - 2451545, state(el)), fine.has(x[12]) ? 3e-4 : 6e-4), 5));
        orbits.push(row);
        await new Promise(ok => setImmediate(ok)); // other jobs run at the same time and must not wait
      }
      const page = await get('https://ssd.jpl.nasa.gov/sats/discovery.html', { as: 'text' }).catch(() => ''),
        moons = Object.fromEntries([...page.matchAll(/Satellites\s+of\s+(\w+):\s*(\d+)/g)].map(m => [m[1].toLowerCase(), +m[2]]));
      extra.asOf = new Date().toISOString().slice(0, 10);
      extra.note = 'Orbits follow the pull of the planets for eleven years either way.';
      return { orbits, near, moons: Object.keys(moons).length > 4 ? { ...moons, asOf: extra.asOf } : prev?.data?.moons || null };
    },
  },
};
