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
    limit: 10 * 60e3, // the first run without an older copy asks for all lists at once
    v: 2, // since then it remembers when each was asked for
    source: 'CelesTrak',
    url: 'https://celestrak.org/',
    async run({ prev, extra }) {
      const from = q => `https://celestrak.org/NORAD/elements/gp.php?${q}&FORMAT=json`,
        old = prev?.data?.rows || [],
        out = new Map(),
        late = [],
        now = Date.now() / DAY - 10957.5,
        // which ones still work, when and for whom each was launched: from the catalogue, or as it was last time
        launches = { ...prev?.data?.launches },
        cat = csvObjects(
          await get('https://celestrak.org/pub/satcat.csv', { as: 'text', timeout: 120e3 }).catch(e => {
            console.warn('   orbiting satcat', e.message);
            return '';
          }),
        ),
        works = new Map([
          ...old.map(q => [q[0], !!q[11]]),
          ...cat.map(x => [+x.NORAD_CAT_ID, /^[+PBSX]$/.test(x.OPS_STATUS_CODE)]),
        ]);
      for (const x of cat) if (x.LAUNCH_DATE) launches[x.OBJECT_ID.slice(0, 8)] = [x.LAUNCH_DATE, x.OWNER];
      // No list holds all the silent satellites. The ring of television satellites and parts of names bring most of them, and the
      // rest comes one by one. Their orbits hardly change, so each run asks only for those whose last turn is longest ago, and the
      // others stay as they were. asked: when that was, in half days, so that each has its turn in time whatever else changes.
      // The lists come round in two days and the single ones in about a week, long before an orbit is too old to be kept
      const turn = Math.floor(Date.now() / (12 * HOUR)),
        asked = new Map(Object.entries(prev?.data?.asked || {}).flatMap(([t, l]) => l.map(k => [k, +t]))),
        next = (l, n) => l.toSorted((x, y) => (asked.get(x) || 0) - (asked.get(y) || 0)).slice(0, n),
        up = new Map(cat.filter(x => !x.DECAY_DATE).map(x => [+x.NORAD_CAT_ID, x])),
        payloads = [...up.values()].filter(x => x.OBJECT_TYPE === 'PAY' && x.ORBIT_CENTER === 'EA');
      let whole = true; // the list of working satellites is CelesTrak's own
      /** One of CelesTrak's lists. live: 1 for working ones, 0 for those that do not work, left out: as the catalogue says. */
      const take = async (name, url, live, spare) => {
        const l = await get(url, { timeout: 120e3 })
          .catch(e => {
            if (!spare) throw e;
            whole = false;
            return get(spare, { timeout: 120e3 });
          })
          .catch(e => {
            // one that is lost or too far out has no orbit in the lists, and then the answer is an error
            if (!name) return [];
            console.warn('   orbiting', name, e.message);
            late.push(name);
            return [];
          });
        for (const o of l) {
          const id = o.NORAD_CAT_ID;
          if (out.has(id)) continue;
          if (live == null) asked.set(id, turn);
          out.set(id, [
            id,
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
            live ?? (works.get(id) ? 1 : 0),
          ]);
        }
        await sleep(2000);
      };
      // the list of working ones first: what is only in the other lists does not work any more
      await take(
        'Working satellites',
        from('GROUP=active'),
        1,
        'https://raw.githubusercontent.com/satvisorcom/satvisor-data/master/celestrak/json/active.json',
      );
      await take('Pieces', from('NAME=DEB'), 0);
      await take('Rockets', from('NAME=R/B'), 0);
      await take('Old Soviet and Russian satellites', from('NAME=COSMOS'), 0);
      const ring = 'SPECIAL=GPZ-PLUS',
        parts =
          'SAT OPS USA LSTA ORB EXP AST ETS ESSA OSC ECO AMC ADE ERS IROS ALA EKRA ZON XING LNIY OBJECT ETE RIDI NOAA TER IDO RADIO RANSI UBE SOL RS- ELI CAT ION DAS NIMBU SPOT OKEAN RUBIN GGSE RAPID',
        lists = [ring, ...parts.split(' ').map(n => 'NAME=' + n)];
      for (const q of next(lists, old.length ? 11 : lists.length)) {
        await take(q === ring ? 'The ring above the equator' : `Names with ${q.slice(5)}`, from(q));
        asked.set(q, turn);
      }
      // One by one. At the very beginning those that people look for come first: Vanguard 1, Telstar 1, DFH 1, COBE and others.
      // Without CelesTrak's own list of working ones nobody knows who is missing
      const known = [5, 11, 20, 22, 340, 424, 858, 4382, 5580, 16613, 20322, 22076, 25994],
        left = payloads
          .filter(x => x.DATA_STATUS_CODE !== 'NEA')
          .map(x => +x.NORAD_CAT_ID)
          .filter(n => !out.has(n))
          .sort((x, y) => known.includes(y) - known.includes(x));
      for (const n of whole ? next(left, 20) : []) {
        await take('', from('CATNR=' + n));
        asked.set(n, turn);
      }
      // what was not asked for this time, and a list that did not come, are taken from the older copy, and so is a newer orbit there
      const fallen = new Set(cat.filter(x => x.DECAY_DATE).map(x => +x.NORAD_CAT_ID));
      for (const q of old) {
        const has = out.get(q[0]);
        if (has ? q[3] > has[3] : !fallen.has(q[0])) out.set(q[0], q.with(11, has ? has[11] : works.get(q[0]) ? 1 : 0));
      }
      // the orbit of an old satellite changes little, and it is asked for more rarely, so it may be older than that of a piece
      const rows = [...out.values()].filter(q => now - q[3] < (/ DEB| R\/B/.test(q[1]) ? 20 : 40) && /^\d{4}-\d{3}/.test(q[2]));
      const turns = {};
      for (const [k, t] of asked)
        if (turn - t < 80 && (+k ? !cat.length || up.has(k) : lists.includes(k))) (turns[t] ||= []).push(k);
      const used = new Set(rows.map(q => q[2].slice(0, 8)));
      for (const k of Object.keys(launches)) if (!used.has(k)) delete launches[k];
      if (late.length) extra.late = late;
      extra.asOf = new Date((rows.map(q => q[3]).sort((a, b) => a - b)[rows.length >> 1] + 10957.5) * DAY)
        .toISOString()
        .slice(0, 10);
      const secret = payloads.filter(x => x.DATA_STATUS_CODE === 'NEA').length;
      extra.note =
        'Positions are worked out from the newest published orbits. They are good for about two weeks either way.' +
        (secret ? ` ${secret} satellites are missing because nobody publishes their orbits. Most of them are military.` : '');
      return { rows, launches, asked: turns };
    },
  },
  craft: {
    group: 'daily',
    every: 7 * DAY,
    min: 40,
    limit: 15 * 60e3,
    v: 3,
    source: 'NASA/JPL Horizons',
    url: 'https://ssd.jpl.nasa.gov/horizons/',
    // Each craft of missions.mjs: where it was and how fast it went on a few chosen days (js/astro/ephem.js, follow() fills in the
    // rest). by: the points are counted from the Earth. then: the body it stays with after its last point. free: it drifts on, so its path can be carried on as an estimate.
    // done: finished. with: it stays beside the Earth. end, over: the last day, and what became of it. orbit: how it circles the body "then" from the day "since" on (js/astro/craft.js)
    async run({ prev, extra }) {
      const { around, horizons, thin, pack, settle, host } = await import('../orbits.mjs'),
        { earthAt } = await import('../../js/astro/ephem.js'),
        at = Date.parse,
        end = Date.now() + 30 * 365.25 * DAY,
        d = t => r(t / DAY - 10957.5, 2),
        out = [],
        late = [],
        path = async m => {
          const from = m.from ? at(m.from + (m.from.includes('T') ? 'Z' : '')) : at(m.launch) + DAY,
            stop = Math.min(
              end,
              m.over ? at(m.over[0]) : end,
              m.around ? at(m.around[1]) + DAY : end,
              m.rest ? at(m.rest[1]) : end,
            ),
            step = `${m.hours || 24}h`,
            turn = m.slow && at(m.slow),
            all = await horizons(
              get,
              m.id,
              turn
                ? [
                    [from, turn, step],
                    [turn, stop, '30d'],
                  ]
                : [[from, stop, step]],
              m.by && 399,
            ),
            c = {};
          let rows = all;
          // a flight around the Earth and the Moon: every point, and counted from the Earth
          if (m.by) return { p: pack(all, 8), by: m.by, gone: true };
          if (m.around) {
            c.then = m.around[0];
            c.since = d(at(m.around[1]));
            c.orbit = await around(get, m.id, c.then, m.around[2] ? at(m.around[2]) : Date.now());
          } else if (m.rest) {
            c.then = m.rest[0];
            c.since = d(at(m.rest[1]));
          } else if (m.over) c.gone = true;
          else if (m.free) c.free = true;
          else {
            const s = settle(all),
              last = all.at(-1);
            rows = s.rows;
            c.then = m.then || s.then || host(last);
            if (!c.then && m.goal) {
              const t = (last[0] + 10957.5) * DAY,
                [, b] = await horizons(get, m.goal + ';', [[t - DAY, t, '1d']]);
              if (Math.hypot(b[1] - last[1], b[2] - last[2], b[3] - last[3]) < 0.02) c.then = m.goal;
            }
            // a million km or two from the Earth it stays there, at the points where the pulls of Sun and Earth agree
            if (Math.hypot(...earthAt(last[0]).map((x, i) => x - last[i + 1])) < 0.02) {
              delete c.then;
              c.with = 'earth';
            }
            if (!c.then) delete c.then;
          }
          return { p: pack(thin(rows, 2e-5)), ...c };
        };
      for (const m of MISSIONS) {
        const { id, n, launch, who, note, also, steps, stays, over } = m,
          words = {
            id,
            n,
            launch,
            who,
            note,
            ...(also && { also }),
            ...(m.old && { done: true }),
            ...(steps && { steps }),
            ...(stays && { stays: stays.map(([k, a, b]) => [k, d(at(a)), d(at(b))]) }),
            ...(over && { over: over[1], end: d(at(over[0])) }),
          },
          old = prev?.data?.find?.(x => x.id === id && x.p?.[0]?.length > 5),
          kept =
            old &&
            Object.fromEntries(
              ['p', 'by', 'then', 'since', 'orbit', 'gone', 'free', 'with'].flatMap(k => (k in old ? [[k, old[k]]] : [])),
            );
        // a finished mission does not move any more
        if (m.old && kept) {
          out.push({ ...words, ...kept });
          continue;
        }
        try {
          out.push({ ...words, ...(await path(m)) });
        } catch (e) {
          console.warn('   ', n, e.message);
          if (kept) out.push({ ...words, ...kept });
          late.push(n);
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
    limit: 15 * 60e3, // the first run asks for the long paths below
    v: 3,
    source: 'NASA/JPL Small-Body Database',
    url: 'https://ssd.jpl.nasa.gov/',
    async run({ prev, extra }) {
      const { carrier, state, horizons, thin, pack } = await import('../orbits.mjs'),
        { earthAt } = await import('../../js/astro/ephem.js'),
        api = 'https://ssd-api.jpl.nasa.gov/',
        // blank values come first when JPL sorts, so bodies without a brightness are left out
        q = (more, where = { AND: ['H|DF'] }) =>
          get(
            `${api}sbdb_query.api?fields=full_name,e,a,i,om,w,ma,epoch,H,diameter,moid,class,pdes&full-prec=true${more}&sb-cdata=${encodeURIComponent(JSON.stringify(where))}`,
          ),
        // dwarf planets, bodies that craft have visited, famous asteroids and three comets
        known =
          '2 3 10 588 624 1036 1221 1566 1862 2060 2062 3200 10199 20000 28978 50000 55565 90377 90482 120347 136108 136199 136472 174567 208996 225088 307261 532037 1P 2P 67P'.split(
            ' ',
          ),
        // those that a craft has been to or is going to, with JPL's own path since 1990: a spacecraft beside them has to be beside
        // them in the picture too. Within 1,500 km
        visited =
          '1 4 16 21 243 253 433 617 951 2867 3548 4179 5535 9969 11351 15094 21900 25143 52246 65803 98943 99942 101955 132524 152830 162173 486958'.split(
            ' ',
          ),
        // much asked for though it is small: in February 2025 it had a chance of 3% of hitting the Earth in 2032. Its passes of the next
        // ten years count however small it is, and it stays in the list after them
        watched = ['2024 YR4'];
      const [pha, main, famous, soon, big, ...asked] = await Promise.all([
        q('&sb-group=pha&sort=H&limit=250'),
        q('&sb-class=MBA&sort=H&limit=60'),
        q('', { OR: [...known, ...visited].map(k => 'pdes|EQ|' + k) }),
        get(api + 'cad.api?dist-max=0.05&date-min=now&date-max=%2B60&fullname=true'),
        // the larger ones that come closer than about 8 times the Moon in the next ten years
        get(api + 'cad.api?dist-max=0.02&h-max=21&date-min=now&date-max=%2B3650&fullname=true'),
        ...watched.map(k =>
          get(api + `cad.api?des=${encodeURIComponent(k)}&dist-max=0.02&date-min=now&date-max=%2B3650&fullname=true`).catch(
            () => ({}),
          ),
        ),
      ]);
      const near = [...soon.data, ...big.data, ...asked.flatMap(x => x.data || [])]
        .map(d => [d.at(-1).trim(), d[3], r(d[4], 8), r(d[7], 1), +d[10], r(+d[2] - 2451545, 4), d[0]])
        .filter((x, i, l) => l.findIndex(y => y[6] === x[6] && y[5] === x[5]) === i)
        .sort((a, b) => a[5] - b[5]);
      // orbits for the visitors too, so that they can be found and drawn
      const have = new Set([...pha.data, ...main.data, ...famous.data].map(x => x[12])),
        want = [...new Set([...near.map(x => x[6]), ...watched])].filter(k => !have.has(k)),
        visitors = [];
      // a name with a space in it can only be asked for as a pattern, and JPL goes through its whole list for each: a few at a time
      for (let i = 0; i < want.length; i += 12)
        await q('', { OR: want.slice(i, i + 12).map(k => (/ /.test(k) ? `pdes|RE|^${k.replace(/ /g, '.')}$` : 'pdes|EQ|' + k)) })
          .then(j => visitors.push(...j.data))
          .catch(e => console.warn('   asteroids visitors', e.message));
      const Y = 365.25,
        now = Date.now() / DAY - 10957.5,
        old = new Map((prev?.data?.orbits || []).filter(o => Array.isArray(o[12])).map(o => [o[0], o])),
        carry = carrier(now - 11 * Y, now + 11 * Y),
        fine = new Set(known),
        /** Its passes inside the orbit of the Moon, or hardly outside of it. */
        passes = k => near.filter(y => y[6] === k && y[2] < 0.003),
        t = d => (d + 10957.5) * DAY,
        /**
         * JPL's own path of a body: since 1990 for those that craft have been to, within 1,500 km. Where it passes inside the orbit of
         * the Moon the Earth bends it, and the picture has to be right within 50 km. The page's own Earth is up to 1,400 km from JPL's,
         * so for those days the path is asked for from the middle of the Earth and put on the Earth of the page.
         */
        exactly = async (k, passes) => {
          const from = visited.includes(k) ? Date.parse('1990-01-01T00:00Z') : t(now - 11 * Y),
            to = t(now + 11 * Y),
            close = passes.map(x => [Math.floor(x[5]) - 2.5, Math.floor(x[5]) + 3.5]),
            inside = d => close.some(([a, b]) => d >= a && d <= b),
            rows = await horizons(get, k + ';', [[from, to, '2d']]);
          let all = rows.filter(x => !inside(x[0]));
          for (const [a, b] of close) {
            const side = await horizons(get, k + ';', [[t(a), t(b), '1h']], 399);
            all.push(
              ...side.map(([d, ...x]) => {
                const e = earthAt(d),
                  [p, q] = [earthAt(d - 0.01), earthAt(d + 0.01)];
                return [d, ...x.map((v, i) => (i < 3 ? v + e[i] : v + (q[i - 3] - p[i - 3]) / 0.02))];
              }),
            );
          }
          all = all.sort((x, y) => x[0] - y[0]);
          return pack(thin(all, d => (inside(d) ? 3e-7 : 1e-5)));
        },
        orbits = [],
        seen = new Set();
      for (const x of [...famous.data, ...main.data, ...pha.data, ...visitors]) {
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
        // the same orbit as last time that still reaches far enough ahead needs no new work, unless a close pass has been found since
        if (
          was &&
          passes(x[12]).every(y => was[12].some(z => Math.abs(z[0] - y[5]) < 1.5)) &&
          [1, 2, 3, 4, 5, 6, 7].every(i => was[i] === row[i]) &&
          was[12].at(-1)[0] > now + 10 * Y
        )
          row.push(was[12]);
        else if (visited.includes(x[12]) || passes(x[12]).length) row.push(await exactly(x[12], passes(x[12])));
        else {
          // what comes past the Earth is looked at from close by
          const [tol, digits] = near.some(y => y[6] === x[12]) ? [1e-4, 6] : [fine.has(x[12]) ? 3e-4 : 6e-4, 5];
          row.push(pack(thin(carry(el[6] - 2451545, state(el)), tol), digits));
        }
        orbits.push(row);
        await new Promise(ok => setImmediate(ok)); // other jobs run at the same time and must not wait
      }
      // when the question about the visitors fails, those of the last time are still there
      for (const [name] of near) if (!seen.has(name) && old.has(name) && seen.add(name)) orbits.push(old.get(name));
      const page = await get('https://ssd.jpl.nasa.gov/sats/discovery.html', { as: 'text' }).catch(() => ''),
        moons = Object.fromEntries([...page.matchAll(/Satellites\s+of\s+(\w+):\s*(\d+)/g)].map(m => [m[1].toLowerCase(), +m[2]]));
      extra.asOf = new Date().toISOString().slice(0, 10);
      extra.note =
        'Orbits follow the pull of the planets for eleven years either way, and since 1990 for those that a spacecraft has visited.';
      return { orbits, near, moons: Object.keys(moons).length > 4 ? { ...moons, asOf: extra.asOf } : prev?.data?.moons || null };
    },
  },
  // Rockets that are about to start, for the calendar in Astro. The map asks for its own, with more about each.
  // Launch Library allows 15 questions an hour; this is one a day.
  launches: {
    group: 'daily',
    every: DAY,
    min: 1,
    source: 'Launch Library 2 (The Space Devs)',
    url: 'https://thespacedevs.com/llapi',
    async run({ extra }) {
      const j = await get('https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=60&mode=normal&hide_recent_previous=true'),
        /** How sure the time is: to the minute, the hour or the day. What is only known to the month has no place in a calendar. */
        sure = p => (p?.id <= 1 ? 'minute' : p?.id === 2 ? 'hour' : p?.id <= 5 ? 'day' : null);
      extra.note = 'Launches are often put off, by hours or by months.';
      return j.results
        .filter(x => x.name && sure(x.net_precision) && Number.isFinite(Date.parse(x.net)))
        .map(x => [x.name.replace(' | ', ': '), x.net.slice(0, 16) + 'Z', sure(x.net_precision), x.pad?.location?.name || '']);
    },
  },
};
