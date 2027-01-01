// Jobs about the Earth itself: fires, volcanoes, radiation, the air in cities and weather warnings.
import { DAY, HOUR, cut, get, inParts, items, placed, r, tag } from '../helpers.mjs';
import { copyOf } from '../copies.mjs';
import { SATELLITES, hotSpots, mergeSpots } from '../fires.mjs';
import { warnAreas, warnings } from '../warnings.mjs';

/**
 * The largest city of every country, then the largest cities of the world that are not right beside one of those, `most` in all.
 * all: rows of the job "cities", [name, country, state, lat, lon, people], the largest first.
 */
export function mainCities(all, most) {
  const first = new Set(),
    out = all.filter(c => c[1] && !first.has(c[1]) && first.add(c[1]));
  for (const c of all) {
    if (out.length >= most) break;
    // the model's squares are 45 km wide, so a second city in the same one would say nothing new
    if (!out.some(o => Math.abs(o[3] - c[3]) < 1 && Math.abs(o[4] - c[4]) * Math.cos((c[3] * Math.PI) / 180) < 1)) out.push(c);
  }
  return out.slice(0, most);
}

export const earth = {
  fires: {
    group: 'fast',
    every: HOUR,
    source: 'NASA FIRMS (VIIRS, 24 h)',
    url: 'https://firms.modaps.eosdis.nasa.gov/',
    min: 1000,
    async run({ prev, extra }) {
      const quiet = [];
      const spots = await inParts(
        Object.entries(SATELLITES).map(([name, file]) => [
          name,
          async () => {
            const text = await get('https://firms.modaps.eosdis.nasa.gov/data/active_fire/' + file, { as: 'text' });
            if (!text.startsWith('latitude,')) throw new Error('not the expected file');
            const l = hotSpots(text, name);
            if (!l.length) quiet.push(name);
            return l;
          },
        ]),
        { prev, extra, older: () => [], empty: true },
      );
      extra.note =
        'Seen in the 24 hours before the copy was made. Spots within about 5 km are one point, and uncertain ones are left out.' +
        (quiet.length ? ` ${quiet.join(' and ')} delivered nothing.` : '');
      return mergeSpots(spots.flat());
    },
  },
  volcanoes: {
    group: 'daily',
    every: 12 * HOUR,
    source: 'Smithsonian Global Volcanism Program',
    url: 'https://volcano.si.edu/reports_weekly.cfm',
    min: 5,
    async run() {
      const x = await get('https://volcano.si.edu/news/WeeklyVolcanoRSS.xml', { as: 'buffer' });
      // the feed itself has lost its apostrophes: "Kilauea?s"
      const say = s => s.replace(/(\p{L})\?s\b/gu, '$1’s');
      const out = items(new TextDecoder('windows-1252').decode(x))
        .map(i => {
          const p = tag(i, 'georss:point')
              .split(/\s+/)
              .map(n => r(n, 4)),
            t = say(tag(i, 'title'));
          const m = t.match(/^(.*?) \((.*?)\) - Report for (.*?) - (.*)$/) || ['', t, '', '', ''];
          return {
            n: m[1],
            c: m[2],
            w: m[3],
            s: m[4],
            d: cut(say(tag(i, 'description')), 700),
            lat: p[0],
            lon: p[1],
            u: tag(i, 'guid'),
          };
        })
        .filter(v => placed(v.lat, v.lon));
      return out;
    },
  },
  radiation: {
    group: 'fast',
    every: HOUR,
    source: 'Safecast',
    url: 'https://safecast.org/',
    min: 30,
    async run({ extra }) {
      const a = await get('https://tt.safecast.org/devices'),
        since = new Date(Date.now() - 7 * DAY).toISOString(),
        // the counter tubes, best known first. Counts mean something different for each.
        tubes = ['lnd_7318u', 'lnd_7318c', 'lnd_7128ec', 'lnd_712u', 'lnd_78017w'];
      extra.note =
        'Sensors run by volunteers, heard from in the last 7 days. Counts can only be turned into a dose for the kind of tube whose factor Safecast has published.';
      return a
        .filter(x => x.when_captured > since)
        .flatMap(x => {
          const tube = tubes.find(k => x[k] != null),
            n = r(x[tube]),
            la = r(x.loc_lat),
            lo = r(x.loc_lon);
          // background radiation is never zero: such a sensor is broken or switched off
          if (n == null || n < 1 || !placed(la, lo)) return [];
          const dose = tube === 'lnd_7318u' ? r(n / 334) : null; // 334 counts a minute to 1 µSv an hour
          return [[x.loc_name || '', x.loc_country || '', la, lo, n, x.when_captured, x.device_urn, dose, tube]];
        });
    },
  },
  cityair: {
    group: 'fast',
    every: 6 * HOUR,
    source: 'Copernicus Atmosphere Monitoring Service through Open-Meteo',
    url: 'https://open-meteo.com/en/docs/air-quality-api',
    min: 200,
    async run({ out }) {
      const l = mainCities(await copyOf('cities', out), 500),
        rows = [];
      let from = null;
      // each city counts as one request there, and 10,000 a day are free
      for (let i = 0; i < l.length; i += 100) {
        const part = l.slice(i, i + 100),
          col = k => part.map(c => c[k]).join(),
          a = await get(
            `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${col(3)}&longitude=${col(4)}&hourly=pm2_5&past_hours=1&forecast_hours=24&timeformat=unixtime`,
          );
        for (const [k, x] of [a].flat().entries()) {
          const t = x.hourly.time[0];
          from ??= t;
          if (t !== from) throw new Error('the hour changed while asking'); // the next run starts anew
          const v = x.hourly.pm2_5.map(n => r(n, 0));
          if (v.some(n => n != null)) rows.push([part[k][0], part[k][1], part[k][3], part[k][4], v]);
        }
      }
      return { from, rows };
    },
  },
  warnareas: {
    group: 'static',
    every: 30 * DAY,
    source: 'MeteoAlarm',
    url: 'https://gitlab.com/meteoalarm-pm-group/documents',
    min: 1500,
    run: warnAreas,
  },
  warnings: {
    group: 'fast',
    every: HOUR,
    source: 'MeteoAlarm (EUMETNET) and the World Meteorological Organization',
    url: 'https://meteoalarm.org/',
    min: 0, // on a calm day there may be hardly any
    run: warnings,
  },
};
