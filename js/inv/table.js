// Places from a list: the rows of a spreadsheet saved as CSV or copied from it, or any lines with a position in them.
import { parseCoords } from '../core/coords.js';

/** The cells of a list as rows of text. by: the sign between two cells; a cell in quotation marks can hold it, and line ends too. */
export function cells(text, by) {
  const out = [];
  let row = [],
    at = 0;
  for (;;) {
    let c;
    if (text[at] === '"') {
      const from = at + 1;
      do at = text.indexOf('"', at + 1);
      while (at >= 0 && text[at + 1] === '"' && ++at);
      if (at < 0) at = text.length;
      c = text.slice(from, at).replace(/""/g, '"');
      at++;
    } else c = '';
    // up to the next cell, whatever stands behind the quotation marks
    const from = at;
    while (at < text.length && text[at] !== by && text[at] !== '\n') at++;
    row.push((c + text.slice(from, at)).trim());
    if (text[at] === by) at++;
    else {
      if (row.some(Boolean)) out.push(row);
      row = [];
      if (++at >= text.length) return out;
    }
  }
}
/** The sign that cuts the first lines into the same number of cells, more than one; '' when it is no table. */
function between(text) {
  const some = text.slice(0, 2e4).split('\n').slice(0, 30).join('\n');
  let best = ['', 0];
  for (const by of ['\t', ';', ',', '|']) {
    const l = cells(some, by).map(r => r.length),
      most = Math.max(...l.filter(n => n > 1 && l.filter(x => x === n).length >= l.length * 0.6), 0);
    if (most > best[1]) best = [by, most];
  }
  return best[0];
}

/* What the columns are called, in English and in some languages around it. */
const is = words => {
    const r = new RegExp(`(?:^|[^\\p{L}])(?:${words})(?:$|[^\\p{L}])`, 'iu');
    return s => r.test(s.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')); // "startLat"
  },
  LAT = is(
    'lat(?:itud(?:e|ine)?)?|lat deg|breite(?:ngrad)?|breedte(?:graad)?|szerokość(?: geograficzna)?|широта|enlem|纬度|緯度',
  ),
  LON = is(
    'lon(?:g(?:itud(?:e|ine)?)?)?|lng|l[äa]e?nge(?:ngrad)?|lengte(?:graad)?|długość(?: geograficzna)?|долгота|boylam|经度|經度|経度',
  ),
  BOTH = is(
    'coord(?:s|inates?)?|coordonnées|coordenadas|coordinate|koordinaten?|lat ?lo?ng?|geo ?point|position|gps|mgrs|utm|plus ?code|location|wgs ?84|geom(?:etry)?|wkt|координаты',
  ),
  NAME = is(
    'name|title|label|place(?: ?name)?|nom|nombre|nome|naam|ort(?:sname)?|titel|bezeichnung|lugar|lieu|luogo|address|adresse|city|stadt|название|имя|名称|名前',
  ),
  MORE = is('desc(?:ription)?|beschreibung|notes?|notiz|comments?|kommentar|remarks?|details?|what|описание'),
  TIME = is('(?:date ?)?times?(?: ?stamp)?|date|when|datum|zeit|fecha|data|created|taken|время|дата');
/* Maps write x for the longitude and y for the latitude: "X,Y,name", "POINT_X". Only where no column says lat or lon. */
const axis = c => s =>
    new RegExp(
      `^(?:(?:point|coord|pos|gps|geo|map|long?|lat)[ _-]?)?${c}(?:[ _-]?(?:coord(?:inate)?s?|pos|wgs ?84|4326))?$`,
      'i',
    ).test(s.trim()),
  X = axis('x'),
  Y = axis('y');
/* "48,8583", and the apostrophe with which a cell was kept from being a formula */
const tidy = s => s.replace(/^'(?=[-+=@])/, '').replace(/^([+-]?\d{1,3}),(\d+)$/, '$1.$2'),
  NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)\s*°?$/,
  two = (a, b) => {
    const [y, x] = [tidy(a), tidy(b)];
    if (NUMBER.test(y) && NUMBER.test(x)) return [parseFloat(y), parseFloat(x)];
    return y && x ? parseCoords(`${y}, ${x}`, { alone: true }) : null;
  },
  one = s => parseCoords(tidy(s), { alone: true }),
  onEarth = p => p && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;
/** The first column with words in most of its rows, but for those that are taken. */
const worded = (rows, taken) =>
  (rows[0] || []).findIndex(
    (_, i) =>
      !taken.includes(i) &&
      rows.filter(r => /^(?=.*\p{L})(?![\p{Lu}\d-]+$|https?:)|^\p{L}$/u.test(r[i] || '')).length > rows.length / 2,
  );
/** A time of a list in the form in which the time of a track stands, or nothing: who reads "3/4/2026" cannot know which is the month. */
const moment = s => {
  const m = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d(?::\d\d(?:\.\d+)?)?)\s*(Z|UTC|[+-]\d\d:?\d\d)$/i.exec(s);
  return m ? `${m[1]}T${m[2]}${/^[+-]/.test(m[3]) ? m[3] : 'Z'}` : '';
};

const MANY = 20000;
/** A line with a position somewhere in it: { at, name }, name being the words beside it, or null. */
function inLine(line) {
  const at = parseCoords(line);
  if (!at) return null;
  const same = s => {
    const p = parseCoords(s, { alone: true });
    return p && p[0] === at[0] && p[1] === at[1];
  };
  // the fewest words that say the same
  const w = line.split(/\s+/);
  let [from, to] = [0, w.length];
  const say = () =>
    w
      .slice(from, to)
      .join(' ')
      .replace(/[\s,;:([-]+$/, '');
  if (w.length < 40)
    for (let a = 0; a < w.length; a++) {
      let b = w.length;
      [from, to] = [a, b];
      while (b > a && !same(say())) to = --b;
      if (b > a) break;
    }
  const found = same(say()),
    rest = found ? [...w.slice(0, from), ...w.slice(to)].join(' ') : '';
  return { at, name: rest.replace(/^[\s,;:()[\]|–-]+|[\s,;:()[\]|–-]+$/g, '') };
}

/**
 * The places of a list as GeoJSON: { type, features, lines: true, without: lines that hold no position }. Columns are found by what they
 * are called, or else by what stands in them.
 */
export function listShapes(text) {
  text = text.replace(/\r\n?/g, '\n').replace(/^sep=(.)\n/i, '');
  const features = [],
    by = between(text);
  let without = 0;
  const add = (at, name, more) => {
      if (!at) return without++;
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [at[1], at[0]] },
        properties: { name: (name || '').replace(/\s+/g, ' ').slice(0, 200), ...more },
      });
    },
    done = () => ({ type: 'FeatureCollection', features, lines: true, without });
  const rows = by ? cells(text, by) : [];
  // the names of the columns can stand below a title
  const head10 = rows.slice(0, 10),
    named = head10.findIndex(r => (r.some(LAT) && r.some(LON)) || (r.some(BOTH) && !r.some(c => one(c)))),
    top = named >= 0 ? named : head10.findIndex(r => r.some(X) && r.some(Y));
  let lat = -1,
    lon = -1,
    both = -1,
    name = -1,
    more = -1,
    time = -1;
  if (top >= 0) {
    const head = rows[top],
      find = (fits, not = []) => head.findIndex((c, i) => fits(c) && !not.includes(i));
    lat = find(named >= 0 ? c => LAT(c) && !LON(c) : Y);
    lon = find(named >= 0 ? c => LON(c) && !LAT(c) : X);
    if (lat < 0 || lon < 0) {
      [lat, lon] = [-1, -1];
      // of several that could be it, the one that holds positions
      const some = rows.slice(top + 1, top + 30),
        good = i => some.filter(r => one(r[i] || '')).length;
      both = head.map((c, i) => [i, LAT(c) || LON(c) || BOTH(c) ? good(i) : 0]).sort((a, b) => b[1] - a[1])[0][0];
      if (!good(both)) both = -1;
    }
    const taken = [lat, lon, both];
    name = find(NAME, taken);
    more = find(MORE, [...taken, name]);
    time = find(TIME, [...taken, name, more]);
    if (name < 0) name = worded(rows.slice(top + 1, top + 50), [...taken, more, time]);
  } else if (rows.length) {
    // no names: the column, or the two beside each other, in which most rows have a position
    const some = rows.slice(0, 50),
      wide = Math.max(...some.map(r => r.length)),
      count = f => some.filter(r => onEarth(f(r))).length,
      decimal = s => /\d[.,]\d|[°º]/.test(s || '');
    let best = some.length * 0.5;
    for (let i = 0; i < wide; i++) {
      const n = count(r => one(r[i] || ''));
      if (n > best) [best, both] = [n, i];
    }
    if (both < 0)
      for (let i = 0; i + 1 < wide; i++) {
        const n = count(r => decimal(r[i]) && decimal(r[i + 1]) && two(r[i], r[i + 1])),
          m = count(r => decimal(r[i]) && decimal(r[i + 1]) && two(r[i + 1], r[i]));
        // numbers above 90 can only be the longitude
        if (Math.max(n, m) > best) [best, lat, lon] = n >= m ? [n, i, i + 1] : [m, i + 1, i];
      }
    if (lat >= 0 || both >= 0) name = worded(some, [lat, lon, both]);
  }
  if (lat >= 0 || both >= 0) {
    for (const r of rows.slice(top + 1)) {
      const at = both >= 0 ? one(r[both] || '') : two(r[lat] || '', r[lon] || ''),
        t = time >= 0 ? r[time] : '',
        when = moment(t || '');
      add(at, name >= 0 ? r[name] : '', {
        ...(when && { time: when }),
        desc: [more >= 0 ? r[more] : '', !when && t ? `${rows[top][time]}: ${t}` : ''].filter(Boolean).join('. '),
      });
    }
    if (features.length) return done();
    without = 0;
  }
  // no table: each line by itself, which takes longer
  const lines = text.split('\n').filter(l => l.trim());
  if (lines.length > MANY)
    throw new Error(
      'This list is long and its columns have no names. Write lat and lon above the two columns with the positions.',
    );
  for (const l of lines) {
    const x = l.length < 2000 ? inLine(l.trim()) : null;
    add(x?.at, x?.name);
  }
  return done();
}
