// Jobs about what goes on in the world: news, calls to the police, aircraft, war, shipping and radio.
import { DAY, HOUR, get, inParts, placed, portwatch, r, unzipFirst } from '../helpers.mjs';
import { CALLS, REPORTS, REPORT_DAYS, callRows, reportRows } from '../calls.mjs';
import { harm, jamming } from '../conflict.mjs';
import { copyOf } from '../copies.mjs';
import { KINDS, eventRows } from '../events.mjs';
import { delays, noFly } from '../faa.mjs';
import { FEEDS, NEWS_DAYS, newsItems, newsList, since, stored } from '../news.mjs';
import { KEPT, kept, packed, quarter, yearRows } from '../lastyear.mjs';
import { radio } from '../radio.mjs';
import { SOURCES } from '../../js/crime/sources.js';
import { isMilitary } from '../../js/map/planes.js';

/** Files of `step` milliseconds each, named by their ends, as text: "31 December 04:00 to 06:00 UTC". Neighbours are one. */
export function spans(ends, step) {
  const l = [],
    day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }),
    clock = t => new Date(t).toISOString().slice(11, 16);
  for (const t of ends)
    if (l.length && l.at(-1)[1] === t - step) l.at(-1)[1] = t;
    else l.push([t - step, t]);
  const text = l.slice(0, 4).map(([a, b]) => `${day(a)} ${clock(a)} to ${day(b) === day(a) ? '' : day(b) + ' '}${clock(b)} UTC`);
  return text.join(', ') + (l.length > 4 ? ` and ${l.length - 4} more` : '');
}

export const events = {
  milair: {
    group: 'fast',
    every: HOUR,
    source: 'adsb.lol',
    url: 'https://adsb.lol/',
    min: 10,
    async run({ extra }) {
      const j = await get('https://api.adsb.lol/v2/mil'),
        whole = n => r(n, 0),
        all = (j.ac || []).filter(isMilitary),
        here = all.filter(a => placed(r(a.lat), r(a.lon)));
      extra.note = 'Only aircraft that show themselves by radio and are listed as military. Many fly without.';
      extra.hidden = all.length - here.length; // they send that they fly, and not where
      return here.map(a => [
        a.hex,
        (a.flight || '').replace(/@/g, '').trim(),
        a.r || '',
        a.t || '',
        r(a.lat),
        r(a.lon),
        a.alt_baro === 'ground' ? 0 : a.alt_baro < -900 ? null : whole(a.alt_baro),
        whole(a.gs),
        whole(a.track),
      ]);
    },
  },
  calls: {
    group: 'fast',
    every: HOUR,
    source: 'Police of Orlando, Rockford, Nashville and Minneapolis, Monroe County 911, California Highway Patrol',
    url: 'https://www1.cityoforlando.net/opd/activecalls/activecadpolice.xml',
    min: 0, // a quiet hour is a true answer
    limit: 9 * 60e3,
    async run({ prev, extra }) {
      const older = name =>
          (prev?.data || []).filter(x => x[0] === name && Date.now() - Date.parse(x[2]) < (CALLS[name].days || 1) * DAY),
        // a list that changes once a day is not asked again as long as its part of the copy is a few hours old
        young = Object.keys(CALLS).filter(k => Date.now() - Date.parse(prev?.parts?.[k]) < (CALLS[k].every || 0) * HOUR),
        parts = await inParts(
          Object.keys(CALLS)
            .filter(k => !young.includes(k))
            .map(name => [name, () => callRows(name, older(name))]),
          { prev, extra, older, days: 2, empty: true },
        );
      for (const k of young) {
        parts.push(older(k));
        extra.parts[k] = prev.parts[k];
      }
      extra.note =
        'Calls of the 24 hours before the copy was made, of Minneapolis 48. House numbers are cut to the block, medical calls are left out.';
      return parts.flat().sort((a, b) => (a[2] < b[2] ? 1 : -1));
    },
  },
  lastyear: {
    group: 'fast',
    every: 12 * HOUR,
    source: 'Toronto Police Service and Ottawa Police Service',
    url: 'https://data.torontopolice.on.ca/',
    min: 0, // on 1 October it starts anew
    async run({ prev, extra }) {
      const parts = await inParts(
        KEPT.map(name => [name, () => yearRows(name, kept(name, prev))]),
        { prev, extra, older: name => kept(name, prev), days: 300, empty: true },
      );
      extra.note = 'The last three months of a year of two lists that start anew every January.';
      const data = { total: parts.reduce((n, l) => n + l.length, 0) };
      KEPT.forEach((name, i) => (data[name] = packed(parts[i], quarter(SOURCES.find(s => s.id === name).tz).from)));
      return data;
    },
  },
  reports: {
    group: 'fast',
    every: 6 * HOUR, // the cities add to their lists once a day, each at an hour of its own
    source:
      'Police of Honolulu, Santa Clara County, Providence, Norfolk, Charlottesville, Auburn (Washington) and Richmond (California)',
    url: 'https://data.honolulu.gov/d/vg88-5rn5',
    min: 100,
    async run({ prev, extra }) {
      const older = name => (prev?.data || []).filter(x => x[0] === name && Date.now() - Date.parse(x[2]) < REPORT_DAYS * DAY),
        parts = await inParts(
          Object.keys(REPORTS).map(name => [name, () => reportRows(name, older(name))]),
          { prev, extra, older },
        );
      extra.note = `Crimes of the last ${REPORT_DAYS} days in cities that publish an address and no position; the US Census Bureau finds the places. House numbers are cut to the block, medical calls are left out.`;
      return parts.flat().sort((a, b) => (a[2] < b[2] ? 1 : -1));
    },
  },
  nofly: {
    group: 'fast',
    every: HOUR,
    source: 'FAA, temporary flight restrictions',
    url: 'https://tfr.faa.gov/',
    min: 5,
    run: noFly,
  },
  delays: {
    group: 'fast',
    every: HOUR,
    source: 'FAA, National Airspace System status',
    url: 'https://nasstatus.faa.gov/',
    min: 0, // a day without delays is a true answer
    run: async ({ prev, out }) => delays({ prev, airports: await copyOf('airports', out) }),
  },
  jamming: {
    group: 'fast',
    every: 6 * HOUR, // one file a day, but nobody says at which minute
    source: 'GPSJam',
    url: 'https://gpsjam.org/',
    min: 50,
    run: jamming,
  },
  harm: {
    group: 'daily',
    every: 7 * DAY,
    source: 'Bellingcat',
    url: 'https://ukraine.bellingcat.com/',
    min: 1500,
    run: harm,
  },
  gdelt: {
    group: 'fast',
    every: HOUR,
    source: 'GDELT 2.0 events',
    url: 'https://www.gdeltproject.org/',
    min: 10,
    v: 2,
    async run({ prev, extra }) {
      // GDELT publishes a file every quarter of an hour. Those since the last copy are fetched, at most those of a day, and once more
      // the ones that were missing before (`gaps`). Copies of earlier versions do not know their gaps, so they are made anew.
      const QUARTER = HOUR / 4,
        base = 'https://data.gdeltproject.org/gdeltv2/',
        stamp = t => new Date(t).toISOString().replace(/\D/g, '').slice(0, 14),
        time = s => Date.parse(s.replace(/(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/, '$1-$2-$3T$4:$5:$6Z'));
      const last = (await get(base + 'lastupdate.txt', { as: 'text' })).match(/(\d{14})\.export/);
      if (!last) throw new Error('data.gdeltproject.org sent something other than its list of files');
      const newest = time(last[1]),
        fresh = t => newest - t < DAY,
        known = !!(prev?.upTo && prev.gaps),
        news = [];
      for (let t = newest; fresh(t) && !(known && t <= time(prev.upTo)); t -= QUARTER) news.push(t);
      const todo = [...news, ...(known ? prev.gaps.map(time).filter(fresh) : [])],
        queue = [...todo],
        lines = [],
        gaps = [];
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          while (queue.length) {
            const t = queue.shift();
            try {
              const file = await get(`${base}${stamp(t)}.export.CSV.zip`, { as: 'buffer', tries: news.includes(t) ? 2 : 1 });
              lines.push(...unzipFirst(file).toString('utf8').split('\n'));
            } catch (e) {
              console.warn(`     gdelt: ${e.message}`);
              gaps.push(t);
            }
          }
        }),
      );
      const failed = gaps.filter(t => news.includes(t)).length;
      if (failed > news.length / 2) throw new Error(`${failed} of ${news.length} files could not be fetched`);
      const rows = eventRows(lines, known ? prev.data.rows.filter(x => fresh(time(x[5]))) : []);
      gaps.sort((a, b) => a - b);
      extra.upTo = last[1];
      extra.gaps = gaps.map(stamp);
      extra.asOf = new Date(newest).toISOString().slice(0, 10);
      extra.note =
        'News of the 24 hours before the copy was made, sorted by software. Only stories whose own headline says the same are shown, and only where a town is known.' +
        (gaps.length ? ` Missing, because the source has not given them: ${spans(gaps, QUARTER)}.` : '');
      return { kind: KINDS, rows };
    },
  },
  news: {
    group: 'fast',
    every: HOUR,
    source: Object.keys(FEEDS).join(', '),
    min: 60,
    v: 2,
    async run({ prev, extra }) {
      const kept = stored(prev?.data),
        of = name => kept.filter(x => x.s === name),
        now = Date.now();
      extra.from = {}; // outlet: since when its headlines are complete, so that the page never counts over a gap
      const parts = await inParts(
        Object.entries(FEEDS).map(([name, [url, kind]]) => [
          name,
          async () => {
            const l = newsItems(await get(url, { as: 'text', timeout: 25e3 }), name, kind);
            if (l.length) extra.from[name] = since(l, of(name), prev?.from?.[name], now);
            return l;
          },
        ]),
        { prev, extra, older: of, days: NEWS_DAYS },
      );
      for (const name of extra.late || []) if (prev?.from?.[name]) extra.from[name] = prev.from[name];
      extra.note = `Headlines of the last ${NEWS_DAYS} days. Older ones are not kept.`;
      // the newest wording of a headline counts, so what has just been fetched comes first
      return newsList([...parts.flat(), ...kept]);
    },
  },
  chokepoints: {
    group: 'daily',
    every: DAY,
    source: 'IMF PortWatch',
    url: 'https://portwatch.imf.org/',
    min: 20,
    limit: 8 * 60e3,
    async run({ extra }) {
      const daily = await portwatch('Daily_Chokepoints_Data', 'date,portname,n_total,n_tanker,n_container', {
          order: 'date DESC',
          most: 1700,
        }),
        places = await portwatch('PortWatch_chokepoints_database', 'portname,lat,lon'),
        by = {};
      for (const d of daily)
        (by[d.portname] ||= []).push([
          typeof d.date === 'number' ? new Date(d.date).toISOString().slice(0, 10) : String(d.date).slice(0, 10),
          d.n_total,
          d.n_tanker,
          d.n_container,
        ]);
      extra.places = Object.fromEntries(places.map(p => [p.portname, [r(p.lat, 2), r(p.lon, 2)]]).filter(p => placed(...p[1])));
      extra.asOf = Object.values(by)
        .map(x => x[0][0])
        .sort()
        .pop();
      extra.note = 'Ships are counted from their radio signals. The newest days can still go up a little.';
      return by;
    },
  },
  radio: {
    group: 'daily',
    every: DAY,
    source: 'Radio Browser',
    url: 'https://www.radio-browser.info/',
    min: 10000,
    v: 2, // since 2, "rough" says how many stations stand at each point
    run: async ({ extra, out }) => radio({ extra, towns: await copyOf('cities', out) }),
  },
};
