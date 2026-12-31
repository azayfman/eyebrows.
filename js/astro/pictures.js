// Pictures in Astro: the photographed sky from CDS Strasbourg and the picture library of NASA.
import { btn, h, set, spinner } from '../core/dom.js';
import { get } from '../core/net.js';
import { find, fixed, shortName } from './objects.js';

const CDS = ['alasky', 'alaskybis'], // the second one is the same service on another machine
  SKY = 'Digitized Sky Survey, served by CDS Strasbourg.';
const cut = (host, ra, dec, fov, w, tall) =>
  `https://${host}.cds.unistra.fr/hips-image-services/hips2fits?hips=CDS%2FP%2FDSS2%2Fcolor&width=${w}&height=${tall}&fov=${fov}&projection=TAN&coordsys=icrs&ra=${((ra % 360) + 360) % 360}&dec=${dec}&format=jpg`;
/** How wide a picture of a fixed object should be, in degrees. */
const width = ({ type, x }) =>
  type === 'extra' ? x[4] : type === 'messier' ? Math.max(0.2, (parseFloat(x[5]) / 60) * 1.7) : 0.5;
/** A piece of the photographed sky. When neither server answers, words and a button take its place. */
export function skyPicture(o, { w = 640, tall = 480, alt = '', lazy, small } = {}) {
  const box = h('span', { class: 'skypic', style: { aspectRatio: `${w} / ${tall}` } }),
    start = k => {
      const img = h('img', { alt, loading: lazy ? 'lazy' : null, width: w, height: tall });
      img.onerror = () =>
        k + 1 < CDS.length
          ? start(k + 1)
          : set(
              box,
              h(
                'span',
                { class: 'fine' },
                'Picture did not load. ',
                !small && 'CDS Strasbourg could not be reached. ',
                !small && btn('Try again', () => start(0), 'sm'),
              ),
            );
      img.src = cut(CDS[k], ...fixed(o), width(o), w, tall);
      set(box, img);
    };
  start(0);
  return box;
}

/** NASA's search looks at every word in long texts, so what comes back must name the thing itself. */
const CRAFT = {
  'Parker Solar Probe': /parker solar probe/i,
  'Solar Orbiter': /solar orbiter/i,
  JUICE: /\bJUICE\b|jupiter icy moons/,
  'Europa Clipper': /europa clipper/i,
  Juno: /\bJuno\b/,
  Lucy: /\bLucy\b/,
  Psyche: /\bPsyche\b/,
  Hera: /\bHera\b/,
  'OSIRIS-APEX': /osiris.?(apex|rex)/i,
  'James Webb Space Telescope': /webb/i,
  'STEREO-A': /\bSTEREO\b/,
};
const SEARCH = {
  JUICE: 'Jupiter Icy Moons Explorer',
  Juno: 'Juno spacecraft Jupiter',
  Lucy: 'Lucy spacecraft Trojan asteroids',
  Psyche: 'Psyche spacecraft',
  Hera: 'Hera asteroid',
  'OSIRIS-APEX': 'OSIRIS-REx spacecraft',
  'STEREO-A': 'STEREO spacecraft Sun',
};
const plain = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** What to ask for and what the answers must contain; null when a search by name makes no sense. [words, pattern, ...] */
export function wanted(id) {
  const { type, x } = find(id),
    n = shortName(id).replace(/^\d+P?[ /]/, ''),
    named = new RegExp('\\b' + plain(n) + '\\b', 'i');
  if (type === 'star') return null;
  if (type === 'sun') return ['Sun solar dynamics observatory', /\bsun\b|solar/i];
  if (id === 'earth') return ['Earth from space blue marble', /\bearth\b/i];
  if (type === 'moon') return ['full Moon', /\bmoon\b|lunar/i];
  if (type === 'planet') return [n + ' planet', named];
  if (type === 'sat') return [n + ' moon', named];
  if (type === 'craft') return [SEARCH[n] || n + ' spacecraft', CRAFT[n] || named];
  if (type === 'rock') return /^\(|\d/.test(n) ? null : [n, named, /asteroid|comet|dwarf planet|kuiper|trojan/i];
  if (type === 'station') return x.words;
  if (type === 'comet') {
    // "C/2023 A3 (Tsuchinshan-ATLAS)" by its people, and "C/2026 O1 (PANSTARRS)" by its number, because a telescope finds hundreds
    const [, tag, who] = id.match(/^\S+?\/?((?:\d{4} \w+)?).*?\(?([^()/]+)\)?$/) || [],
      number = tag || id.split('/')[0];
    return who && who !== who.toUpperCase()
      ? [who, new RegExp(plain(who), 'i'), /comet/i]
      : ['comet ' + number, new RegExp('\\b' + plain(number) + '\\b', 'i')];
  }
  if (type === 'messier') {
    const num = x[0].slice(1),
      cat = new RegExp(`\\b(M|Messier) ?${num}(?![-\\w])${x[2] ? '|' + plain(x[2]) : ''}`, 'i');
    return [x[2] || 'Messier ' + num, cat];
  }
  const cat = x[1] && /^(NGC|Barnard)/.test(x[1]) ? '|' + plain(x[1]) : '';
  return [n, new RegExp(plain(n) + cat, 'i')];
}
/** Fills box with pictures of id. Gives up quietly when something else has been selected meanwhile. */
export async function pictures(box, id, still) {
  const o = find(id),
    here = ['star', 'messier', 'extra'].includes(o.type) && [
      skyPicture(o, { alt: `${shortName(id)}, photographed from the ground` }),
      h('p', { class: 'fine' }, SKY),
    ],
    ask = wanted(id),
    more = h('div');
  set(box, here, more);
  if (!ask) {
    if (!here) set(more, h('p', { class: 'note' }, 'This one has no name to look pictures up by.'));
    return;
  }
  set(more, spinner('Loading pictures…'));
  try {
    const j = await get('https://images-api.nasa.gov/search?media_type=image&page_size=100&q=' + encodeURIComponent(ask[0]), {
      src: 'NASA image library',
      ttl: 36e5,
    });
    if (!still()) return;
    const aside = ({ data: [d] }) =>
        !ask[1].test(d.title) + 2 * /launch|rocket|lift.?off|briefing|press conference|technician/i.test(d.title),
      l = j.collection.items
        .filter(x => x.links?.[0] && x.data?.[0])
        .filter(({ data: [d] }) => {
          const text = [d.title, d.description, ...(d.keywords || [])].join(' ');
          return ask.slice(1).every(r => r.test(text));
        })
        // pictures of the thing itself before those of the journey there
        .sort((x, y) => aside(x) - aside(y));
    set(
      more,
      l.length
        ? [
            h(
              'div',
              { class: 'pics' },
              l.slice(0, 24).map(({ data: [d], links }) =>
                h(
                  'a',
                  {
                    href: 'https://images.nasa.gov/details/' + encodeURIComponent(d.nasa_id),
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    title: d.title,
                  },
                  h('img', { src: links[0].href, alt: d.title, loading: 'lazy' }),
                ),
              ),
            ),
            h('p', { class: 'fine' }, 'NASA Image and Video Library'),
          ]
        : h('p', { class: 'note' }, `No picture of ${shortName(id)} was found in NASA's library.`),
    );
  } catch (e) {
    if (still())
      set(
        more,
        h(
          'p',
          { class: 'err' },
          `NASA's pictures could not be loaded: ${e.message} `,
          btn('Try again', () => pictures(box, id, still), 'sm'),
        ),
      );
  }
}
