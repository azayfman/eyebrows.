// Sun and shadow in Geoint, on the clock of the place.
import { h, set, btn, facts, link, day } from '../core/dom.js';
import { get } from '../core/net.js';
import { compass, km, sun } from '../core/geo.js';
import { moment, there } from '../crime/time.js';
import { mapLine, shadowTimes, sunDay } from './geotools.js';

const RAD = Math.PI / 180,
  HOUR = 36e5,
  own = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  known = z => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: z });
      return true;
    } catch {
      return false; // a zone that is newer than this browser
    }
  };
/** The time zone of a place, worked out on this device. Close to a border it can be the one of the neighbour. */
export async function zoneNear(lat, lon) {
  const z = (await import('../../vendor/tz-lookup.js')).default(lat, ((((lon + 180) % 360) + 360) % 360) - 180);
  return known(z) ? z : 'UTC';
}
/** The same from Open-Meteo, which knows the borders exactly, or null. */
async function zoneAt(lat, lon, signal) {
  const j = await get(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&timezone=auto&forecast_days=1`,
      { src: 'Open-Meteo', ttl: 864e5, signal },
    ).catch(() => null),
    z = j?.timezone;
  return z && z.includes('/') && !z.startsWith('Etc/') && known(z) ? z : null;
}
/** "UTC+2", as it was at that moment. */
export function ahead(t, zone) {
  const m = Math.round((Date.parse(there(t, zone) + 'Z') - Math.floor(t / 1e3) * 1e3) / 6e4),
    a = Math.abs(m);
  return m ? `UTC${m < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? ':' + String(a % 60).padStart(2, '0') : ''}` : 'UTC';
}
/** Two moments at which a clock there shows the same time, once before and once after it is set back, or null. */
function twice(t, zone) {
  const shows = there(t, zone);
  for (const d of [0.5, 1, 2]) {
    if (there(t + d * HOUR, zone) === shows) return [t, t + d * HOUR];
    if (there(t - d * HOUR, zone) === shows) return [t - d * HOUR, t];
  }
  return null;
}
const next = d => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10),
  turn = d => (((d % 360) + 540) % 360) - 180, // -180 to 180
  words = a => (Math.abs(a) < 20 ? 'straight' : Math.abs(a) > 160 ? 'straight' : a < 0 ? 'to the left' : 'to the right');
/** Where the Sun stood for somebody who looked through the camera. */
const seenFrom = (az, dir) => {
  const a = turn(az - dir),
    back = Math.abs(a) > 90;
  return back
    ? `behind the camera${words(a) === 'straight' ? '' : ', ' + words(a)}, so it lit what the picture shows`
    : `in front of the camera${words(a) === 'straight' ? '' : ', ' + words(a)}, so shadows come towards it`;
};

const LONG = 130; // pixels: longer than the pin is high, which hides a line to the north, and short enough for a phone
/** X: the desk, with { draw(features), zoom() }. Gives { tab, take, zoomed, off }. */
export function sunTool(X) {
  let rays = [], // the lines at the pin: [direction in degrees, colour]
    pinned = null;
  /** Draws them for the present zoom, so that they are as long on the screen from every height. */
  const draw = () =>
    X.draw(
      rays.map(([az, c]) => ({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: mapLine(...pinned, az, LONG, X.zoom()) },
        properties: { c, az },
      })),
    );
  // The reader's time is kept when the pin moves. clock: what a clock showed; at: a moment; neither: now.
  const S = { clock: null, at: null, by: 'place', dir: null, mag: false, from: '', timed: false, spot: null };
  /** A time and a direction that came with a photo taken at lat, lon. at: ms, or clock time there as text. */
  function take({ lat, lon, at, dir, mag, name }) {
    Object.assign(S, {
      at: typeof at === 'number' ? at : null,
      clock: typeof at === 'string' ? at.slice(0, 16) : null,
      by: 'place',
      dir: dir ?? null,
      mag: !!mag,
      from: name || 'the photo',
      timed: at != null, // the time above is still that of the photo
      spot: [lat, lon],
    });
  }
  function tab(sideB, lat, lon, signal) {
    // where a camera pointed says nothing about a pin that is far from the photo
    if (S.spot && km(...S.spot, lat, lon) > 5) Object.assign(S, { dir: null, from: '', timed: false, spot: null });
    let zone = null, // of the place
      sure = false;
    const d = h('input', { type: 'datetime-local', 'aria-label': 'Date and time' }),
      by = h('select', { 'aria-label': 'Which clock' }),
      say = h('div', { class: 'fine', role: 'status' }),
      o = h('div', { role: 'status' }),
      so = h('div', { role: 'status' }),
      dir = h('input', {
        type: 'number',
        min: 0,
        max: 360,
        step: 'any',
        placeholder: 'Direction, 0 to 360°',
        'aria-label': 'Direction the shadow points in degrees',
      }),
      len = h('input', {
        type: 'number',
        min: 0,
        step: 'any',
        placeholder: 'For example 1.5',
        'aria-label': 'Shadow length divided by the height of the object',
      }),
      which = h('b'),
      whose = h('div'),
      tz = () => (S.by === 'utc' ? 'UTC' : S.by === 'own' ? own() : zone),
      now = () => {
        if (S.at !== null) return S.at;
        if (S.clock === null) return Date.now();
        const t = S.clock ? moment(S.clock, tz()) : NaN;
        return (!isNaN(t) && twice(t, tz())?.[0]) || t; // of a time that came twice, the first
      };
    /** A time on the chosen clock, with world time beside it. base: the day that needs no mention. */
    const time = (t, base) => {
      const z = tz(),
        r = Math.round(t / 6e4) * 6e4,
        [l, u] = [there(r, z), there(r, 'UTC')],
        date = (x, b) => (x.slice(0, 10) === b ? '' : ' on ' + day(x.slice(0, 10)));
      return h(
        'span',
        l.slice(11, 16) + date(l, base),
        z === 'UTC' ? ' UTC' : h('small', { class: 'dim' }, ` (${u.slice(11, 16)} UTC${date(u, l.slice(0, 10))})`),
      );
    };
    const origin = () => {
      const what = [S.timed && 'Time', S.dir != null && 'direction'].filter(Boolean).join(' and ');
      set(
        whose,
        S.from &&
          what &&
          h(
            'p',
            { class: 'note', style: { marginTop: '8px' } },
            what[0].toUpperCase() + what.slice(1) + ' from ',
            h('b', S.from),
            '.',
          ),
      );
    };
    const span = date => [moment(date, tz()), moment(next(date), tz())];
    function go() {
      const t = now(),
        z = tz();
      so.replaceChildren(); // an answer for another day would mislead
      if (isNaN(t)) {
        off();
        set(say);
        which.textContent = '';
        return set(o, h('p', { class: 'note' }, 'Choose a date and a time.'));
      }
      const shows = there(t, z),
        date = shows.slice(0, 10),
        s = sun(t, lat, lon),
        up = s.alt > 0,
        y = sunDay(t, lat, lon, span(date)),
        two = twice(t, z),
        never =
          y.low > -0.833
            ? 'None, the Sun stays up all day'
            : y.high <= -0.833
              ? 'None, the Sun stays down all day'
              : 'None on this day';
      if (S.clock === null) d.value = shows.slice(0, 16);
      which.textContent = day(date);
      set(
        say,
        z !== 'UTC' && `That is ${there(t, 'UTC').slice(11, 16)} UTC on ${day(there(t, 'UTC').slice(0, 10))}. `,
        S.clock && shows.slice(0, 16) !== S.clock
          ? h(
              'b',
              `Clocks were set forward that night, so ${S.clock.slice(11)} did not exist there. ${shows.slice(11, 16)} is used.`,
            )
          : two &&
              h(
                'span',
                h('b', 'Clocks were set back that night, so they showed this time twice. '),
                `This is the ${t === two[0] ? 'first' : 'second'} time. `,
                btn(
                  `Use the ${t === two[0] ? 'second' : 'first'}`,
                  () => {
                    S.at = t === two[0] ? two[1] : two[0];
                    S.clock = null;
                    go();
                  },
                  'sm',
                ),
              ),
        S.by === 'place' && !sure && ' The time zone is worked out on this device; close to a border it can be the neighbour’s.',
      );
      set(
        o,
        facts([
          ['Sun height', `${s.alt.toFixed(1)}°${up ? '' : ', below the horizon'}`],
          ['Sun direction', `${s.az.toFixed(1)}° (${compass(s.az)})`],
          [
            'Shadow points',
            up ? `${((s.az + 180) % 360).toFixed(1)}° (${compass((s.az + 180) % 360)})` : 'No shadow, the Sun is down',
          ],
          up && ['Shadow length', `${(1 / Math.tan(s.alt * RAD)).toFixed(2)} × the height`],
          ['Sunrise', y.rise ? time(y.rise, date) : never],
          ['Highest', h('span', time(y.top, date), `, ${y.high.toFixed(0)}°`)],
          ['Sunset', y.set ? time(y.set, date) : never],
          S.dir != null && ['Camera pointed', `${S.dir.toFixed(0)}° (${compass(S.dir)})${S.mag ? ', from magnetic north' : ''}`],
        ]),
        S.dir != null && up && h('p', { class: 'note' }, `The Sun was ${seenFrom(s.az, S.dir)}. Does the photo agree?`),
        (up || S.dir != null) &&
          h(
            'p',
            { class: 'fine' },
            'On the map: ',
            [
              up && 'the yellow line points to the Sun, the dark one along the shadow',
              S.dir != null && 'the violet one where the camera pointed',
            ]
              .filter(Boolean)
              .join(', '),
            '.',
          ),
      );
      pinned = [lat, lon];
      rays = [
        ...(up
          ? [
              [s.az, '#ffd873'],
              [(s.az + 180) % 360, '#0b0910'],
            ]
          : []),
        ...(S.dir != null ? [[S.dir, '#b98cff']] : []),
      ];
      draw();
    }
    const solve = e => {
      e.preventDefault();
      const a = dir.value === '' ? null : +dir.value,
        b = len.value === '' ? null : +len.value,
        t = now(),
        no = x => set(so, h('p', { class: 'err' }, x));
      if (!zone) return no('The time zone of this place is still being looked up. Press again in a moment.');
      if (a === null && b === null) return no('Give a direction, a length, or both.');
      if (a !== null && !(a >= 0 && a <= 360)) return no('The direction must be between 0 and 360 degrees.');
      if (b !== null && !(b > 0)) return no('The length must be more than 0.');
      if (isNaN(t)) return no('Choose the date above first.');
      const date = there(t, tz()).slice(0, 10),
        l = shadowTimes({ day: date, lat, lon, dir: a, len: b, span: span(date) });
      set(
        so,
        l.length
          ? [
              h('p', `On ${day(date)}:`),
              l.map(r =>
                h(
                  'p',
                  h(
                    'b',
                    r[0] === r[1] ? ['About ', time(r[0], date)] : ['Between ', time(r[0], date), ' and ', time(r[1], date)],
                  ),
                ),
              ),
            ]
          : h('p', { class: 'note' }, `No time on ${day(date)} fits. Check the date above and the measurements.`),
        h('p', { class: 'fine' }, 'Fits within 2.5° and 8% of the length. Assumes level ground and an upright object.'),
      );
    };
    const clocks = () => {
      const t = now(),
        at = isNaN(t) ? Date.now() : t,
        mine = own();
      set(
        by,
        [
          ['place', `Local time, ${ahead(at, zone)} (${zone.startsWith('Etc/') ? 'at sea' : zone.replace(/_/g, ' ')})`],
          ['utc', 'World time (UTC)'],
          mine !== zone && mine !== 'UTC' && ['own', `My own clock, ${ahead(at, mine)} (${mine.replace(/_/g, ' ')})`],
        ]
          .filter(Boolean)
          .map(([v, n]) => h('option', { value: v, selected: v === S.by }, n)),
      );
      S.by = by.value;
    };
    d.onchange = () => {
      S.clock = d.value;
      S.at = null;
      S.timed = false;
      origin();
      if (!zone) return; // typed before the zone was found, which goes on from here by itself
      clocks();
      go();
    };
    by.onchange = () => {
      // the same moment, read from another clock
      const t = now();
      if (!isNaN(t) && (S.clock || S.at)) {
        S.at = t;
        S.clock = null;
      }
      S.by = by.value;
      go();
    };
    set(
      sideB,
      whose,
      h('label', { class: 'f', style: { marginTop: '8px' } }, 'Date and time', d),
      h('label', { class: 'f' }, 'On which clock', by),
      say,
      o,
      h(
        'p',
        { class: 'fine' },
        'Directions count from true north. A compass or a phone may count from magnetic north, which can be many degrees off. ',
        link('Look up the difference', 'https://www.ngdc.noaa.gov/geomag/calculators/magcalc.shtml'),
      ),
      h('h3', 'What time was it? Work it out from a shadow'),
      h(
        'form',
        { class: 'col', novalidate: true, onsubmit: solve },
        h('p', { class: 'note' }, 'On the day chosen above, ', which, '.'),
        h('label', { class: 'f' }, 'Direction the shadow points', dir),
        h('label', { class: 'f' }, 'Shadow length ÷ height of the object', len),
        btn('Work out the time', null, 'hot', { type: 'submit' }),
      ),
      so,
    );
    origin();
    if (S.clock !== null) d.value = S.clock;
    const start = z => {
      zone = z;
      clocks();
      go();
    };
    zoneNear(lat, lon)
      .catch(() => 'UTC')
      .then(z => {
        if (signal.aborted) return;
        start(z);
        return zoneAt(lat, lon, signal).then(z2 => {
          if (signal.aborted || !z2) return;
          sure = true;
          // written again only when that changes something, for the reader may be typing
          if (z2 !== zone) start(z2);
          else go();
        });
      });
  }
  /** Another place or another tab: the lines go. */
  function off() {
    rays = [];
    X.draw([]);
  }
  return { tab, take, off, zoomed: () => rays.length && draw() };
}
