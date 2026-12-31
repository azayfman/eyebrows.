// Jobs about the Earth itself: fires, volcanoes and radiation.
import { DAY, HOUR, cut, get, inParts, items, placed, r, tag } from '../helpers.mjs';
import { SATELLITES, hotSpots, mergeSpots } from '../fires.mjs';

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
};
