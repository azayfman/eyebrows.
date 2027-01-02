// How names are compared in the search. "M31", "M 31" and "Messier 31" are one name, and so are "Kepler-186f" and "Kepler-186 f":
// spaces, dashes and accents do not count, and the usual short forms of catalogues mean the same as the long ones.
import { fold } from '../core/dom.js';

/** The name of a moon that has only a number yet, as astronomers write it: S2009_S_1 is S/2009 S 1. */
export const moonName = id => id.replace(/^S(\d{4})_([A-Z])_?(\d+)$/, 'S/$1 $2 $3');

// what stands on the right is what both sides become; only in front of a number
const SHORT = [
    [/\bmessier(?= ?\d)/g, 'm'],
    [/\b(gliese|gl)(?= ?\d)/g, 'gj'],
    [/\bcaldwell(?= ?\d)/g, 'c'],
    [/\bbarnard(?= ?\d)/g, 'b'],
    [/\b(?:sharpless|sh) ?(?:2 )?(?=\d)/g, 'sh2 '],
    [/\bhipparcos(?= ?\d)/g, 'hip'],
    [/\b(?:markarian|mkn|mkr)(?= ?\d)/g, 'mrk'],
    [/\bcollinder(?= ?\d)/g, 'cr'],
    [/\bmelotte(?= ?\d)/g, 'mel'],
    [/\btrumpler(?= ?\d)/g, 'tr'],
    [/\bmt\b/g, 'mount'],
    [/\bcenter\b/g, 'centre'],
  ],
  ANY = /messier|gliese|\bgl\b|caldwell|barnard|sh|hipparcos|mark|mk|collinder|melotte|trumpler|\bmt\b|center/,
  GREEK =
    'α alpha β beta γ gamma δ delta ε epsilon ζ zeta η eta θ theta ι iota κ kappa λ lambda μ mu ν nu ξ xi ο omicron π pi ρ rho σ sigma ς sigma τ tau υ upsilon φ phi χ chi ψ psi ω omega'.split(
      ' ',
    ),
  // words that only say what sort of thing is meant: "planet Mars", "comet 67P"
  SORT =
    /\b(planet|dwarf planet|exoplanet|star|galaxy|nebula|comet|asteroid|moon|satellite|spacecraft|space probe|probe|constellation|star cluster|cluster|pulsar|quasar|black hole)s?\b/g;

/** The words of a name in plain small letters, with one space between them. */
export function plain(name) {
  let s = fold(name);
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7f]*$/.test(s)) s = s.replace(/['`"]/g, '').replace(/[^a-z0-9*]+/g, ' ');
  else
    s = s
      .replace(/['`"’‘ʻʼ′“”]/g, '')
      .replace(/[¹²³⁴⁵⁶⁷⁸⁹]/g, c => c.normalize('NFKC')) // Theta¹ Orionis
      .replace(/[α-ω]/g, c => ` ${GREEK[GREEK.indexOf(c) + 1] || c} `)
      .replace(/[^\p{L}\p{N}*]+/gu, ' ');
  s = s.trim();
  if (s.startsWith('the ')) s = s.slice(4);
  if (ANY.test(s)) for (const [long, short] of SHORT) s = s.replace(long, short);
  return s;
}
/** Without the spaces, but two numbers beside each other stay two: "M 1-2" is not "M12". */
const squash = s => (s.includes(' ') ? s.replace(/(\d) (?=\d)/g, '$1.').replace(/ /g, '') : s);
export const key = name => squash(plain(name));
/** All names of a thing in one string, to find out quickly whether it can match at all. "Orion Nebula (M42)" counts as two names. */
export const joined = names => names.map(key).join('|');
export const apart = names =>
  names.flatMap(n => {
    const m = /^(.+?) ?\((.*[a-z].*)\)$/i.exec(n);
    return m ? [n, m[1], m[2]] : [n];
  });

// the words in front of the number of an asteroid, and what people write for "number"
const ROCK = '(?:asteroids?|(?:minor|small) (?:planet|body)|planetoid)',
  NO = '(?:numbers?|no|nr|num|n[º°o]|№|#)\\.?:?',
  NUMBER = new RegExp(`^(${ROCK}:?\\s+|)(${NO}\\s*|)(\\()?(\\d{1,3}(?:([ .'’\\u00a0\\u2009\\u202f])\\d{3}(?:\\5\\d{3})*)|\\d+)(\\)|)(?=\\s+\\p{L}|[\\s.?!]*$)[.?!]*`, 'iu'); // prettier-ignore
/**
 * Typed words with their numbers as the catalogues have them: "Asteroid 50,001" stands on the card of 50001, and people also write
 * "50 001", "asteroid no. 433", "#433" and "(99,942) Apophis". A year keeps what belongs to it: "2024 YR4".
 */
export const asNumber = words =>
  String(words)
    .trim()
    .replace(/(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d,]*\d)/g, n => n.replaceAll(',', ''))
    .replace(NUMBER, (all, rock, no, open, n, _, close) =>
      !!open === !!close ? (rock && 'asteroid ') + n.replace(/\D/g, '') : all,
    );

// Who has no Greek letters writes the Latin one that looks or begins like it: "o Ceti" is Omicron Ceti, Mira. The usual one stands first
const LATIN = {
  a: 'alpha',
  b: 'beta',
  c: 'chi',
  d: 'delta',
  e: 'epsilon eta',
  f: 'phi',
  g: 'gamma',
  h: 'eta',
  i: 'iota',
  k: 'kappa',
  l: 'lambda',
  m: 'mu',
  n: 'nu eta',
  o: 'omicron omega',
  p: 'pi phi psi',
  r: 'rho',
  s: 'sigma',
  t: 'tau theta',
  u: 'upsilon mu',
  w: 'omega',
  x: 'xi chi',
  y: 'gamma psi',
  z: 'zeta',
};
// The 88 constellations as astronomers shorten them, each with the word that stands behind the names of its stars
const OF = new Map(
    `and:andromedae, ant:antliae, aps:apodis, aqr:aquarii, aql:aquilae, ara:arae, ari:arietis, aur:aurigae, boo:bootis, cae:caeli, cam:camelopardalis, cnc:cancri, cvn:canum venaticorum, cma:canis majoris, cmi:canis minoris, cap:capricorni, car:carinae, cas:cassiopeiae, cen:centauri, cep:cephei, cet:ceti, cha:chamaeleontis, cir:circini, col:columbae, com:comae berenices, cra:coronae australis, crb:coronae borealis, crv:corvi, crt:crateris, cru:crucis, cyg:cygni, del:delphini, dor:doradus, dra:draconis, equ:equulei, eri:eridani, for:fornacis, gem:geminorum, gru:gruis, her:herculis, hor:horologii, hya:hydrae, hyi:hydri, ind:indi, lac:lacertae, leo:leonis, lmi:leonis minoris, lep:leporis, lib:librae, lup:lupi, lyn:lyncis, lyr:lyrae, men:mensae, mic:microscopii, mon:monocerotis, mus:muscae, nor:normae, oct:octantis, oph:ophiuchi, ori:orionis, pav:pavonis, peg:pegasi, per:persei, phe:phoenicis, pic:pictoris, psc:piscium, psa:piscis austrini, pup:puppis, pyx:pyxidis, ret:reticuli, sge:sagittae, sgr:sagittarii, sco:scorpii, scl:sculptoris, sct:scuti, ser:serpentis, sex:sextantis, tau:tauri, tel:telescopii, tri:trianguli, tra:trianguli australis, tuc:tucanae, uma:ursae majoris, umi:ursae minoris, vel:velorum, vir:virginis, vol:volantis, vul:vulpeculae`
      .split(', ')
      .map(l => l.split(':')),
  ),
  BEHIND = new Set(OF.values()),
  // and the Greek letters, as catalogues and people do that
  LETTER = Object.fromEntries(
    'alf alpha alp alpha bet beta gam gamma del delta eps epsilon zet zeta tet theta iot iota kap kappa lam lambda ksi xi omi omicron sig sigma ups upsilon ome omega'
      .split(' ')
      .flatMap((w, i, all) => (i % 2 ? [] : [[w, all[i + 1]]])),
  ),
  STAR = new RegExp(`^(?:v?\\* )?(${[...Object.keys(LETTER), ...GREEK.filter((_, i) => i % 2)].join('|')}|v|[a-z]{1,2}|)(?: ?0*(\\d+))? ([a-z]+(?: [a-z]{5,})?)((?: [a-z]{1,2})?)$`); // prettier-ignore
// The strongest radio source of a constellation bears the name of that, and not the one of its stars
const RADIO = { cyg: 'cygnus', for: 'fornax', her: 'hercules', per: 'perseus', tau: 'taurus', vir: 'virgo' };
/**
 * The name of a star written out: "VY CMa" is VY Canis Majoris, "α Sco" Alpha Scorpii, "51 Peg b" 51 Pegasi b, and "Cyg A" the galaxy
 * Cygnus A. null for anything else.
 */
function longhand(p) {
  const radio = RADIO[/^([a-z]{3}) a$/.exec(p)?.[1]];
  if (radio) return radio + ' a';
  const [, letter, no = '', of, part] = STAR.exec(p) || [];
  if (!of || (!letter && !no) || !(OF.has(of) || BEHIND.has(of))) return null;
  const s = `${LETTER[letter] || letter}${no} ${OF.get(of) || of}${part}`;
  return s === p ? null : s;
}
/**
 * Other ways to read typed words, the likely one first: with the Greek letter, "Algol A" as Algol, whose second star is called Algol B,
 * and "Beta Cygni" as Albireo, which is Beta¹ Cygni.
 * points: what such a whole name is worth, and known: how much more when the thing is well known, of 100. Something that is called as it
 * was typed has at least 64, and 92 with its main name: only Sirius itself comes before a satellite called Sirius-A.
 * star: it is read like this for stars only. "Cynus A" is no asteroid called Cynus but a slip of Cygnus A.
 */
function otherwise(p) {
  const [, letter, no, rest] = /^([a-z])(\d?) ([a-z]{3}.*)$/.exec(p) || [],
    first = /^([a-z]{3}.*) a$/.exec(p)?.[1],
    ways = (LATIN[letter] || '')
      .split(' ')
      .filter(Boolean)
      .map((g, i) => [`${g}${no} ${rest}`, 59 - 4 * i, 4]);
  if (GREEK.indexOf(p.split(' ')[0]) % 2 > 0) ways.push([p, 59, 4]);
  if (first && !OF.has(first)) ways.push([first, 62, 40, true]); // Cen A is the galaxy Centaurus A
  return ways.map(([s, points, known, star]) => ({
    key: squash(s),
    parts: s.split(' '),
    number: /\d/.test(s),
    points,
    known,
    star,
  }));
}

/** What has been typed, ready for comparing. */
export function query(words) {
  const p = plain(words),
    parts = p.split(' ').filter(Boolean),
    // "M 1" is one name, not something with an M and a 1 in it
    one = parts.length === 2 && parts[0].length < 4 && /^\d/.test(parts[1]);
  const long = longhand(p);
  return {
    raw: fold(words),
    key: squash(p),
    parts: one ? [squash(p)] : parts,
    number: /\d/.test(p),
    other: otherwise(p),
    long: long && query(long), // the same written out, which is just as good
  };
}
export const maybe = (q, all) =>
  (q.long && maybe(q.long, all)) ||
  all.includes(q.key) ||
  (q.parts.length > 1 && q.parts.every(w => all.includes(w))) ||
  !!q.other?.some(o => o.parts.every(w => all.includes(w))); // "w Scorpii" is Omega¹ Scorpii

const digit = c => c >= '0' && c <= '9';
/**
 * How well a name fits, 0 for not at all. Together with the rank (0 to 100, how well known a thing is) this gives the order:
 * a whole catalogue number beats everything, a whole name beats most, and among the rest the famous come first.
 */
export function rate(q, name) {
  const words = plain(name).split(' ');
  let best = 0;
  for (let i = 0; i < words.length; i++) {
    const tail = squash(words.slice(i).join(' '));
    if (!tail.startsWith(q.key)) continue;
    const next = tail[q.key.length];
    if (next === undefined) {
      if (i) best = Math.max(best, 27);
      else return (q.number ? 1000 : 100) + (fold(name) === q.raw ? 5 : 0);
    } else if (digit(next) && digit(q.key.at(-1)))
      best = Math.max(best, i ? 1 : 5); // "M1" is another number than "M104"
    else {
      let end = 0,
        whole = false;
      for (let j = i; j < words.length && end < q.key.length; j++) {
        end = squash(words.slice(i, j + 1).join(' ')).length;
        whole = end === q.key.length;
      }
      best = Math.max(best, (whole ? 40 : 20) * (i ? 0.62 : 1));
    }
  }
  if (best > 5) return best;
  if (q.parts.length > 1 && q.parts.every(w => words.some(t => (w.length < 2 || digit(w.at(-1)) ? t === w : t.startsWith(w)))))
    return 10;
  // in the middle of a word only when enough has been typed, or "MRO" would find everybody called Timrose. And not with a word of one or two
  // letters: "T Tauri" would find Proxima Centauri, and "U Cephei" Mu Cephei
  if (
    q.key.length > 3 &&
    !q.number &&
    q.parts.every(w => w.length > 2) &&
    (squash(words.join(' ')).includes(q.key) || q.parts.every(w => words.some(t => t.includes(w))))
  )
    return Math.max(best, 2);
  return best;
}
/** The same words without those that only name the sort of thing, or null when nothing else is left. */
export function without(words) {
  const p = plain(words),
    s = p.replace(SORT, ' ').replace(/\s+/g, ' ').trim();
  return s && s !== p ? s : null;
}

/** A number in one of the catalogues of which the search knows every star here: "HD 150136", "HR 2491", "HIP 32349". */
export const starNumber = words => /^(hde?|hr|hip) ?\d+$/.test(plain(asNumber(words)));

/** How many letters must be changed, added, left out or swapped to get from one word to the other. Stops counting above most. */
export function slips(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let two = null,
    one = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(row[j - 1] + 1, one[j] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, two[j - 2] + 1);
      row.push(v);
      if (v < least) least = v;
    }
    if (least > most) return most + 1;
    two = one;
    one = row;
  }
  return one[b.length];
}

/**
 * Words for which something else is shown than they say, and why: id, then the words with a sentence each. Most are spacecraft of which
 * nobody knows a place today, and things that are part of something.
 */
export const WHY = {
  '1P/Halley': { Giotto: 'Giotto flew past it in 1986' },
  'moon-apollo-11-sea-of-tranquility': { 'Lander Eagle': 'The lander Eagle set down here in 1969' },
  'earth-baikonur': {
    Sputnik: 'Sputnik 1 started here in 1957. It burned up in the air three months later',
    'Sputnik 1': 'It started here in 1957 and burned up in the air three months later',
    Laika: 'The dog Laika started here with Sputnik 2 in 1957',
    Gagarin: 'Yuri Gagarin started here in 1961',
    'Yuri Gagarin': 'He started here in 1961',
    'Vostok 1': 'It started here in 1961',
    Mir: 'The station Mir started here in 1986 and fell into the sea in 2001',
  },
  'earth-cape-canaveral': {
    'Space Shuttle': 'The Space Shuttles started here until 2011',
    Skylab: 'The station Skylab started here in 1973 and fell down in 1979',
  },
  sun: {
    Sunspots: 'Dark spots on the Sun, a little cooler than the rest. New ones come and go within weeks',
    Sunspot: 'A dark spot on the Sun, a little cooler than the rest',
    'Solar flare': 'A sudden flash on the Sun',
    'Solar flares': 'Sudden flashes on the Sun',
    'Solar wind': 'A thin stream of particles that the Sun blows out on all sides',
  },
  saturn: { 'Cassini Division': 'The wide dark gap in the rings of Saturn' },
  earth: { Equator: 'The line around the middle of the Earth' },
  'mars-jezero-crater-perseverance': { Ingenuity: 'The small helicopter that came here with Perseverance' },
  '67P/Churyumov-Gerasimenko': { Philae: 'The lander Philae came down on this comet in 2014' },
  '65803 Didymos (1996 GT)': { Dimorphos: 'The small moon of Didymos that DART hit in 2022' },
};
/** What people look for and what is not in the sky, or not in one place: the words, what to say, and what comes closest. */
export const ANSWERS = [
  [
    ['Wormhole', 'Wormholes', 'White hole', 'White holes'],
    'Nobody has ever found one. It is only an idea from the same theory that describes black holes:',
    ['SgrA*', 'CygX-1'],
  ],
  [
    ['Planet Nine', 'Planet 9', 'Planet X', 'Nibiru'],
    'Nobody has found such a planet. The paths of a few small worlds far out make some astronomers look for it:',
    ['sedna', 'kuiper-belt'],
  ],
  [
    ['Aliens', 'Alien', 'Extraterrestrials', 'Extraterrestrial life', 'Life', 'Alien life', 'UFO', 'UFOs'],
    'Nobody has found life anywhere but on the Earth so far. This is where people look for it:',
    ['mars', 'Europa', 'Enceladus', 'planet:TRAPPIST-1 e', 'planet:K2-18 b'],
  ],
  [
    ['Dark matter', 'Dark energy', 'Antimatter'],
    'It cannot be seen in any picture. What it does shows in the way galaxies move:',
    ['BulletCluster', 'ComaCluster'],
  ],
  [
    ['Shooting star', 'Shooting stars', 'Meteor', 'Meteors', 'Meteor shower', 'Falling star', 'Falling stars'],
    'Shooting stars are grains of dust from comets that burn up in the air of the Earth. When the next ones come stands under Coming up in the solar system of Astro. These two comets left the dust of the best known:',
    ['109P/Swift-Tuttle', '1P/Halley'],
  ],
  [
    ['Centre of the universe', 'Middle of the universe'],
    'The universe has no centre that anybody knows of: from every galaxy it looks as if all others moved away. This is what we can see, with us in the middle:',
    ['cmb'],
  ],
  [
    ['Supernova', 'Supernovae', 'Nova', 'Exploding star'],
    'A star that explodes shines for a few months only. Three that did have left clouds which can still be seen, and the last one here will explode some day:',
    ['M1', 'SN1987A', 'cas-a', 'star:27989'],
  ],
  [
    ['Northern lights', 'Aurora', 'Auroras', 'Polar lights', 'Southern lights'],
    'They glow above the poles of planets with a magnetic field:',
    ['earth', 'jupiter', 'saturn'],
  ],
].map(([words, text, ids]) => ({ words: words.map(key), text, ids }));
/** The answer for typed words, or null. */
export const answer = words => ANSWERS.find(a => a.words.includes(key(words))) || null;

/** What people call things in everyday words, and what they ask for: id, then the words. */
export const EVERYDAY = [
  ...Object.entries(WHY).map(([id, words]) => [id, ...Object.keys(words)]),
  ['gaia:4253084565963481856', 'Biggest star', 'Largest star', 'Biggest known star'],
  ['gaia:4152993273702130432', 'Biggest star', 'Largest star'],
  // numbers of stars that are here by their number of Gaia: Eta Carinae, S Doradus and RS Ophiuchi
  ['gaia:5350358584482202880', 'HD 93308', 'HR 4210'],
  ['gaia:4658193814095915776', 'HD 35343'],
  ['gaia:4174878674679897344', 'HD 162214'],
  ['gaia:4657685534828216192', 'Heaviest star', 'Most massive star'],
  ['gaia:4067059872964459648', 'Hottest star'],
  ['star:76976', 'Oldest star', 'Methuselah star'],
  ['star:87937', 'Fastest star'],
  ['star:30438', 'Second brightest star'],
  ['cluster:Pleiades', 'Brightest star cluster'],
  ['PSR J1748-2446ad', 'Fastest spinning star'],
  ['star:11767', 'Pole star', 'North star', 'Northern star', 'Lodestar', 'Guiding star'],
  ['star:32349', 'Dog star', 'Brightest star', 'Brightest star in the sky'],
  ['star:70890', 'Closest star', 'Nearest star', 'Next star', 'Closest star to the Sun', 'Neighbour star'],
  ['star:71683', 'Rigil Kent', 'Alpha Cen', 'Toliman A'],
  ['star:49669', 'Heart of the Lion'],
  ['star:80763', 'Heart of the Scorpion', 'Rival of Mars'],
  ['star:21421', 'Eye of the Bull'],
  ['star:27989', 'Shoulder of Orion', 'Star that will explode', 'Next supernova', 'Beetlejuice'],
  ['star:24436', 'Foot of Orion'],
  ['venus', 'Evening star', 'Morning star', 'Hottest planet', 'Sister of the Earth'],
  ['mars', 'Red planet'],
  ['jupiter', 'Biggest planet', 'Largest planet', 'King of the planets'],
  ['saturn', 'Ringed planet', 'Planet with rings', 'Rings of Saturn', 'Saturn rings'],
  ['mercury', 'Smallest planet', 'Closest planet to the Sun', 'Fastest planet'],
  ['neptune', 'Farthest planet', 'Furthest planet', 'Last planet'],
  ['uranus', 'Tilted planet', 'Planet on its side', 'Coldest planet'],
  ['pluto', 'Ninth planet', '9th planet'],
  ['earth', 'Blue planet', 'Home', 'Our planet', 'World', 'Terra', 'Erde'],
  ['moon', 'Luna', 'Our moon', 'Full moon', "Earth's moon", 'The man in the moon', 'Mond'],
  ['sun', 'Closest star of all', 'Our star', 'Solar', 'Sonne'],
  ['moon-apollo-11-sea-of-tranquility', 'Moon landing', 'First moon landing', 'Neil Armstrong', 'Tranquility Base', 'Apollo'],
  ['mars-gale-crater-curiosity', 'Mars rover', 'Rover', 'Curiosity rover', 'MSL'],
  ['mars-jezero-crater-perseverance', 'Mars rover', 'Rover', 'Perseverance rover', 'Percy', 'Mars helicopter'],
  ['mars-opportunity-meridiani-planum', 'Mars rover', 'Oppy'],
  ['mars-spirit-gusev-crater', 'Mars rover'],
  ['mars-olympus-mons', 'Biggest volcano', 'Highest mountain', 'Tallest mountain', 'Largest volcano'],
  ['mars-valles-marineris', 'Biggest canyon', 'Grand Canyon of Mars'],
  ['earth-mount-everest', 'Highest mountain on Earth'],
  ['moon-far-side-of-the-moon', 'Dark side of the Moon', 'Back of the Moon', 'Other side of the Moon', 'Luna 3'],
  ['jupiter-great-red-spot', 'Red spot', 'Eye of Jupiter', "Jupiter's storm", 'Storm on Jupiter', 'Biggest storm'],
  ['earth-north-pole', 'Arctic', 'Top of the world', 'Santa', 'Santa Claus'],
  ['earth-south-pole', 'Amundsen-Scott Station'],
  ['Ganymede', 'Biggest moon', 'Largest moon'],
  ['Europa', 'Ocean moon', 'Ice moon'],
  ['Io', 'Volcano moon'],
  ['Enceladus', 'Geysers'],
  ['1 Ceres', 'Biggest asteroid', 'Largest asteroid'],
  ['con:UMa', 'The Plough', 'Big Dipper', 'The Great Bear', 'Great Bear', 'Charles Wain', 'Big Bear'],
  ['con:UMi', 'Little Dipper', 'Little Bear'],
  ['con:Ori', "Orion's Belt", 'Belt of Orion', 'Three Kings', 'The Hunter', 'Hunter'],
  ['con:Cru', 'Southern Cross', 'The Cross'],
  ['con:Cyg', 'Northern Cross', 'Swan'],
  ['con:Sgr', 'Teapot', 'Archer'],
  ['con:Cas', 'The big W'],
  ['con:Leo', 'Sickle'],
  ['con:Peg', 'Great Square', 'Square of Pegasus'],
  ['star:91262', 'Summer Triangle'],
  ['star:97649', 'Summer Triangle'],
  ['star:102098', 'Summer Triangle'],
  ['SgrA*', 'Centre of the galaxy', 'Galactic centre', 'Our black hole', 'Closest giant black hole', 'Middle of the Milky Way'],
  ['TON618', 'Biggest black hole', 'Largest black hole', 'Heaviest black hole'],
  ['PhoenixA*', 'Biggest black hole', 'Largest black hole'],
  ['GaiaBH1', 'Closest black hole', 'Nearest black hole'],
  ['M87*', 'First picture of a black hole', 'Black hole photo'],
  ['milkyway', 'Our galaxy', 'Home galaxy'],
  ['M31', 'Closest large galaxy', 'Nearest galaxy', 'Closest galaxy', 'Andromeda Nebula'],
  ['M42', "Orion's Sword", 'Sword of Orion', 'Star nursery'],
  ['cluster:Pleiades', 'Subaru', 'Seven Sisters', 'Seven stars'],
  ['planet:Proxima Centauri b', 'Closest exoplanet', 'Nearest exoplanet', 'Closest planet of another star'],
  ['planet:TRAPPIST-1 e', 'Habitable planet', 'Second Earth', 'Earth-like planet', 'Earth twin', 'Alien planet'],
  ['planet:Kepler-452 b', 'Habitable planet', 'Second Earth', "Earth's cousin", 'Earth twin'],
  ['planet:Kepler-186 f', 'Habitable planet', 'Earth-like planet'],
  ['planet:51 Pegasi b', 'First exoplanet', 'Dimidium'],
  ['planet:Kepler-16 b', 'Tatooine', 'Planet with two suns'],
  ['planet:2MASS J12073346-3932539 b', '2M1207 b', 'First photographed exoplanet'],
  ['1P/Halley', "Halley's", 'Most famous comet'],
  ['-170', 'JWST', 'Space telescope', 'Webb'],
  ['sat:20580', 'HST', 'Space telescope', 'Hubble'],
  ['sat:25544', 'Space station', 'ISS'],
  ['sat:48274', 'Space station', 'Chinese space station', 'Tiangong'],
  ['-31', 'Farthest spacecraft', 'Furthest spacecraft', 'Farthest probe', 'Golden Record'],
  ['-96', 'Fastest spacecraft', 'Fastest thing ever built'],
  ['cmb', 'Big Bang', 'End of the universe', 'Beginning of the universe', 'Edge of the universe'],
];
