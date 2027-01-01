import { ago, h, link, num, when } from '../core/dom.js';
// The copies that GitHub makes of the sources: what each one is for, how often it is made and whether it is as new as it should be.

/* file in data/ -> what it holds, in plain words. Each job in scripts/jobs/ has its line here; tests/data-jobs.test.mjs checks it. */
export const NAMES = {
  countries: 'Countries and borders',
  states: 'Borders of the US states',
  cities: 'Cities and towns',
  ports: 'Ports',
  airports: 'Airports',
  plants: 'Power plants',
  sky: 'Star map',
  alpr: 'Licence plate readers',
  alprgrid: 'Licence plate readers, counted by area',
  cams: 'Cameras of cities and roads',
  views: 'Cameras in parks, at volcanoes and at sea',
  atlas: 'Surveillance tools of US police',
  surv: 'Surveillance cameras',
  devices: 'Flock equipment, and cameras planned or removed',
  contractors: 'Companies with US contracts',
  eucontracts: 'Large contracts in the European Union',
  ukcontracts: 'Large contracts in the United Kingdom',
  sanctions: 'Sanctions lists',
  cables: 'Undersea cables',
  ooni: 'Censorship reports',
  ransomware: 'Ransomware claims, the newest',
  claims: 'Ransomware claims, all names',
  c2: 'Servers that control botnets',
  wallets: 'Crypto wallets that took ransoms',
  tools: 'Directory of tools',
  fires: 'Fires seen from space',
  volcanoes: 'Volcanoes',
  radiation: 'Radiation',
  cityair: 'Air in big cities',
  warnareas: 'Weather warnings, the areas',
  warnings: 'Weather warnings',
  milair: 'Military aircraft',
  calls: 'Police and fire calls',
  reports: 'Crime reports of US cities',
  lastyear: 'Crime in Toronto and Ottawa, the end of last year',
  nofly: 'No-fly areas in the US',
  delays: 'Delays at US airports',
  jamming: 'GPS jamming',
  harm: 'Harm to civilians in Ukraine',
  gdelt: 'Conflict reports in the press',
  news: 'Headlines',
  chokepoints: 'Ships in straits and canals',
  radio: 'Radio stations',
  launches: 'Rocket launches to come',
  sats: 'Satellites on the map',
  orbiting: 'Everything in orbit',
  craft: 'Paths of spacecraft',
  asteroids: 'Asteroids that come close',
  cells: 'Cell towers',
};
const HOURS = { fast: 1, daily: 24, weekly: 168, static: 720 }; // for copies made before the list gave exact hours
const every = e => e?.every || HOURS[e?.group] || 24;
export const rhythm = e => {
  const n = every(e);
  return (
    {
      1: 'every hour at best',
      24: 'every day',
      72: 'every 3 days',
      168: 'every week',
      336: 'every 2 weeks',
      720: 'every month',
      2160: 'every 3 months',
      8760: 'every year',
    }[n] || (n % 24 ? `every ${n} hours` : `every ${n / 24} days`)
  );
};
// GitHub starts many hourly jobs hours late or not at all. "Up to date" is said only of a copy that is as new as it should be;
// one that is older says how old it is, and one that is late for three rounds, or half a day, has something wrong with it.
const age = e => (Date.now() - new Date(e.updated)) / 36e5;
export const isLate = e => age(e) > Math.max(12, 3 * every(e));
const isOld = e => age(e) > 1.5 * every(e) + 0.5;
/** [how bad (0 is worst, 4 is none), word, its colour, what it means]. */
export const stateOf = e =>
  !e.ok
    ? [
        0,
        'Last try failed',
        'warn',
        `${e.error ? e.error.replace(/\.$/, '') + '. ' : ''}The copy of ${when(e.updated)} is still used${e.since ? `. Failing since ${when(e.since)}` : ''}.`,
      ]
    : isLate(e)
      ? [1, 'Late', 'warn', 'The scheduled job has not delivered a newer copy.']
      : e.late?.length
        ? [2, 'Partly old', 'warn', `Older copy used for: ${e.late.join(', ')}.`]
        : isOld(e)
          ? [
              3,
              `${ago(e.updated).replace(/ ago$/, '')} old`,
              '',
              'The next copy is due. GitHub often starts these jobs hours late.',
            ]
          : [4, 'Up to date', 'good', ''];
/** The copies of a manifest as rows { id, e, name, state }, those in trouble first. What is made from another copy is no source of its own. */
export const rowsOf = m =>
  Object.entries(m)
    .filter(([, e]) => e?.source && !e.after)
    .map(([id, e]) => ({ id, e, name: NAMES[id] || e.source, state: stateOf(e) }))
    .sort((a, b) => a.state[0] - b.state[0] || a.name.localeCompare(b.name));
/** Who it comes from. Of a long list the first two, and all of them when asked. */
export function supplier(e) {
  const l = e.source.split(', ');
  return l.length < 5
    ? h('div', { class: 'fine' }, 'From ', link(e.source, e.url))
    : h(
        'details',
        { class: 'fine folded' },
        h('summary', `From ${l.slice(0, 2).join(', ')} and ${num(l.length - 2)} more`),
        l.join(', ') + '. ',
        link('Open the first', e.url),
      );
}
