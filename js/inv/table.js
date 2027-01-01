// Places from a list: the rows of a spreadsheet saved as CSV or copied from it, or any lines with a position in them.
import { parseCoords } from '../core/coords.js';

/** The cells of a list as rows of text. by: the sign between two cells; a cell in quotation marks can hold it, and line ends too. */
export function cells(text, by) {
  const out = [];
  let row = [],
    at = 0;
  for (;;) {
    let c;
    while (text[at] === ' ') at++; // a, "b, c"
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
const split = s =>
    s
      .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2') // "startLat"
      .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2') // "GPSLatitude"
      .replace(/(?<!\p{L})(lat|long?)(?=(?:[dms]|deg|min|max|sec|dir|ref|ns|ew)(?!\p{L}))/giu, '$1 ') // "latmin", "latd"
      .replace(/(?<!\p{L})(min|max)(?=(?:lat|lon|lng))/giu, '$1 '), // "minlat"
  is = words => {
    const r = new RegExp(`(?:^|[^\\p{L}])(?:${words})(?:$|[^\\p{L}])`, 'iu');
    return s => r.test(split(s));
  },
  LAT = is(
    'lat(?:itud(?:e|ine)?)?|lat deg|breite(?:ngrad)?|breedte(?:graad)?|szerokość(?: geograficzna)?|широта|enlem|纬度|緯度',
  ),
  LON = is(
    'lon(?:g(?:itud(?:e|ine)?)?)?|lng|l[äa]e?nge(?:ngrad)?|lengte(?:graad)?|długość(?: geograficzna)?|долгота|boylam|经度|經度|経度',
  ),
  BOTH = is(
    'coord(?:s|inates?)?|coordonnées|coordenadas|coordinate|koordinaten?|lat ?lo?ng?|geo ?point|position|gps|mgrs|utm|plus ?code|location|wgs ?84|geom(?:etry)?|wkt|geo ?json|shape|координаты',
  ),
  NAME = is(
    'name|title|label|place(?: ?name)?|nom|nombre|nome|naam|ort(?:sname)?|titel|bezeichnung|lugar|lieu|luogo|address|adresse|city|stadt|название|имя|名称|名前',
  ),
  MORE = is('desc(?:ription)?|beschreibung|notes?|notiz|comments?|kommentar|remarks?|details?|what|описание'),
  /* Degrees, minutes and seconds in columns of their own, and a box by its edges. */
  MINUTE = is('m|min|minutes?|minuten'),
  SECOND = is('s|secs?|seconds?|sekunden'),
  LOW = is('min|minimum'),
  HIGH = is('max|maximum'),
  /* The side of the equator and of Greenwich in a column of its own: "N/S", "lat_dir", "GPSLatitudeRef". A plain "direction" or "ref" is
     mostly that of a road or of the wind. */
  SIDE = is('n ?/? ?s|s ?/? ?n|e ?/? ?w|w ?/? ?e|o ?/? ?w|w ?/? ?o|e ?/? ?o|o ?/? ?e|hemi(?:sphere)?'),
  WAY = s => SIDE(s) || is('dir(?:ection)?|ref')(s),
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
const tidy = s =>
    s
      .replace(/^'(?=[-+=@])/, '')
      .replace(/^([+-]?\d{1,3}),(\d+)$/, '$1.$2')
      .replace(/(\d)\s*deg(?:rees)?(?!\p{L})\.?/giu, '$1°'),
  NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)\s*°?$/,
  two = (a, b) => {
    const [y, x] = [tidy(a), tidy(b)];
    if (NUMBER.test(y) && NUMBER.test(x)) return [parseFloat(y), parseFloat(x)];
    return y && x ? parseCoords(`${y}, ${x}`, { alone: true }) : null;
  },
  one = s => parseCoords(tidy(s), { alone: true }),
  onEarth = p => p && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;

/* ---- shapes in one cell or line ---- */
const SHAPES = ['Point', 'LineString', 'Polygon', 'MultiPoint', 'MultiLineString', 'MultiPolygon', 'GeometryCollection'],
  // "SRID=4326;LINESTRING Z (…": what it is, and whether its numbers are degrees
  WKT = new RegExp(
    `(?<![\\p{L}\\d])(?:SRID\\s*=\\s*(\\d+)\\s*;\\s*)?(${SHAPES.join('|')})\\s*(ZM|Z|M)?\\s*(?=\\(\\s*(?:\\(|[\\d.+-]+\\s+[\\d.+-]|${SHAPES.join('|')}))`,
    'iu',
  );
/** The text in brackets that begins at this sign, or nothing when they are never closed. end: a sign that it cannot hold. */
function bracket(s, from, end) {
  let deep = 0;
  for (let i = from; i < s.length && s[i] !== end; i++)
    if (s[i] === '(') deep++;
    else if (s[i] === ')' && !--deep) return s.slice(from, i + 1);
}
/**
 * The shape that a text holds as programs for maps write it, the longitude first: "POINT (2.29 48.85)", "LINESTRING (2.29 48.85, 2.3
 * 48.86)" (WKT), or GeoJSON. Gives { geometry, rest: the words beside it }, geometry being null when it cannot be read, or nothing when
 * there is no shape.
 */
export function shapeIn(text) {
  if (/^\s*\{.*"coordinates"/s.test(text))
    try {
      const g = JSON.parse(text);
      return { geometry: g.type === 'Feature' ? g.geometry : g, rest: '' };
    } catch {
      return { geometry: null, rest: '' };
    }
  const m = WKT.exec(text);
  if (!m) return;
  const from = m.index + m[0].length,
    inside = bracket(text, from),
    // "the meeting point (2 km north)" is none, but what begins like a line is never read as one position
    bad = /^point$/i.test(m[2]) ? undefined : { geometry: null, rest: '' };
  if (!inside) return bad;
  // numbers of another grid are no degrees, which is told apart from a cell without a position
  if (m[1] && !/^(?:4326|4269|4258)$/.test(m[1])) return { geometry: { type: 'Point', coordinates: [NaN, NaN] }, rest: '' };
  const type = SHAPES.find(t => t.toLowerCase() === m[2].toLowerCase()),
    rest = text.slice(0, m.index) + text.slice(from + inside.length);
  if (type === 'GeometryCollection') {
    const geometries = [];
    for (let left = inside.slice(1, -1); left.trim();) {
      const x = shapeIn(left);
      if (!x?.geometry) break;
      geometries.push(x.geometry);
      left = x.rest;
    }
    return { geometry: { type, geometries }, rest };
  }
  let c;
  try {
    // brackets and commas are those of a list already; the third number is a height, but for a measure along the line
    c = JSON.parse(
      inside
        .replace(/[^(),]+/g, t => {
          const n = t.trim().split(/\s+/).filter(Boolean).slice(0, /^M$/i.test(m[3]) ? 2 : 3); // prettier-ignore
          return n.length ? `[${n.map(Number)}]` : '';
        })
        .replace(/\(/g, '[')
        .replace(/\)/g, ']'),
    );
  } catch {
    return bad;
  }
  if (type === 'Point') c = c[0];
  if (type === 'MultiPoint') c = c.map(p => (Array.isArray(p[0]) ? p[0] : p));
  return { geometry: { type, coordinates: c }, rest };
}
/** Puts such shapes into quotation marks where they have none, so that the commas and semicolons in them end no cell. */
function quoted(text) {
  const each = new RegExp(WKT, WKT.flags + 'g');
  let out = '',
    done = 0;
  for (let m; (m = each.exec(text));) {
    const end = m.index + m[0].length + (bracket(text, m.index + m[0].length, '\n')?.length || 0);
    each.lastIndex = end; // what is inside a collection belongs to it
    if (end === m.index + m[0].length || /"\s*$/.test(text.slice(Math.max(0, m.index - 9), m.index))) continue;
    out += `${text.slice(done, m.index)}"${text.slice(m.index, end)}"`;
    done = end;
  }
  return out + text.slice(done);
}
/** What a cell holds: { at: [latitude, longitude] } or { geometry }, or nothing. */
const holds = s => {
  const g = shapeIn(s);
  if (g) return g.geometry ? g : null;
  const at = one(s);
  return at && { at };
};

/* ---- a direction in a column of its own ---- */
const NS = /^(?:n|s|north|south|nord|s[uü]d|sud|norte|sur)\.?$/i,
  EW = /^(?:e|w|o|east|west|ost|ouest|est|oeste|este|ovest)\.?$/i;
/** The columns that hold nothing but such letters. */
const letters = (rows, re) =>
  Array.from({ length: Math.max(0, ...rows.map(r => r.length)) }, (_, k) => k).filter(k => {
    const l = rows.map(r => r[k]).filter(Boolean);
    return l.length > 0 && l.every(x => re.test(x));
  });
/**
 * The columns with N or S and with E or W that belong to the latitude and the longitude, or -1 for each: by their names, or because both
 * are there and stand right beside their numbers, or because the letter stands between the two numbers. Any other column of such letters
 * says something else, where a road leads or the wind comes from.
 */
function sides(rows, head, [lat, lon], is) {
  const [n, e] = [NS, EW].map(re => letters(rows, re)),
    beside = [1, -1].find(d => n.includes(lat + d) && e.includes(lon + d)),
    named = (l, i) =>
      l.find(k => is[i](head[k] || '') && WAY(head[k])) ??
      l.find(k => SIDE(head[k] || '') || [/^[ns]$/i, /^[ew]$/i][i].test(head[k] || '')) ??
      -1;
  let way = beside ? [lat + beside, lon + beside] : [named(n, 0), named(e, 1)];
  if (way[0] < 0 && lon === lat + 2 && n.includes(lat + 1)) way[0] = lat + 1;
  // a number below zero has its side already, and a letter that says the opposite is not about it
  way = way.map((k, i) =>
    k >= 0 && rows.some(r => /^-/.test(tidy(r[[lat, lon][i]] || '')) && /^[ne]/i.test(r[k] || '')) ? -1 : k,
  );
  return way;
}
/** The first column with words in most of its rows, but for those that are taken and those with nothing but N, S, E or W. */
const worded = (rows, taken) =>
  (rows[0] || []).findIndex(
    (_, i) =>
      !taken.includes(i) &&
      !rows.every(r => !r[i] || NS.test(r[i]) || EW.test(r[i])) &&
      rows.filter(r => /^(?=.*\p{L})(?![\p{Lu}\d-]+$|https?:)|^\p{L}$/u.test(r[i] || '')).length > rows.length / 2,
  );
/** A time of a list in the form in which the time of a track stands, or nothing: who reads "3/4/2026" cannot know which is the month. */
const moment = s => {
  const m = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d(?::\d\d(?:\.\d+)?)?)\s*(Z|UTC|[+-]\d\d:?\d\d)$/i.exec(s);
  return m ? `${m[1]}T${m[2]}${/^[+-]/.test(m[3]) ? m[3] : 'Z'}` : '';
};

const MANY = 20000;
/** A line with a position or a shape somewhere in it: { at or geometry, name }, name being the words beside it, or null. */
function inLine(line) {
  const shape = shapeIn(line),
    clean = s => s.replace(/^[\s,;:()[\]|"–-]+|[\s,;:()[\]|"–-]+$/g, '');
  if (shape) return shape.geometry && { geometry: shape.geometry, name: clean(shape.rest) };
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
 * The places of a list as GeoJSON: { type, features, lines: true, without: lines that hold no position, aside: the name of a column with a
 * direction that was not taken for a part of the positions }. Columns are found by what they are called, or else by what stands in them.
 */
export function listShapes(text) {
  text = quoted(text.replace(/\r\n?/g, '\n').replace(/^sep=(.)\n/i, ''));
  const features = [],
    by = between(text);
  let without = 0,
    aside = '';
  const add = (x, name, more) => {
      if (!x) return without++;
      features.push({
        type: 'Feature',
        geometry: x.geometry || { type: 'Point', coordinates: [x.at[1], x.at[0]] },
        properties: { name: (name || '').replace(/\s+/g, ' ').slice(0, 200), ...more },
      });
    },
    done = () => ({ type: 'FeatureCollection', features, lines: true, without, aside });
  const rows = by ? cells(text, by) : [];
  // the names of the columns can stand below a title
  const head10 = rows.slice(0, 10),
    named = head10.findIndex(r => (r.some(LAT) && r.some(LON)) || (r.some(BOTH) && !r.some(c => holds(c)))),
    top = named >= 0 ? named : head10.findIndex(r => r.some(X) && r.some(Y));
  let lat = -1,
    lon = -1,
    both = -1,
    name = -1,
    more = -1,
    time = -1,
    way = [-1, -1], // the columns with N or S, and with E or W
    pieces = []; // for the latitude and the longitude: what else makes up the number
  if (top >= 0) {
    const head = rows[top],
      data = rows.slice(top + 1),
      find = (fits, not = []) => head.findIndex((c, i) => fits(c) && !not.includes(i)),
      is = [c => LAT(c) && !LON(c), c => LON(c) && !LAT(c)],
      some = data.slice(0, 200);
    lat = find(named >= 0 ? is[0] : Y);
    lon = find(named >= 0 ? is[1] : X);
    if (lat < 0 || lon < 0) {
      [lat, lon] = [-1, -1];
      // of several that could be it, the one that holds positions
      const few = data.slice(0, 29),
        good = i => few.filter(r => holds(r[i] || '')).length;
      both = head.map((c, i) => [i, LAT(c) || LON(c) || BOTH(c) ? good(i) : 0]).sort((a, b) => b[1] - a[1])[0][0];
      if (!good(both)) both = -1;
    } else if (named >= 0) {
      const box = head.some(c => HIGH(c) && (LAT(c) || LON(c)));
      pieces = is.map(mine => {
        const col = f => find(c => mine(c) && f(c));
        return box ? { low: col(LOW), high: col(HIGH) } : { min: col(MINUTE), sec: col(SECOND) };
      });
      // the degrees are the column without such a word; in a list of boxes there may be none
      [lat, lon] = is.map((mine, i) => {
        const not = Object.values(pieces[i]),
          k = head.findIndex((c, j) => mine(c) && !not.includes(j) && !WAY(c));
        if (k < 0 && !box) pieces[i] = {};
        return k >= 0 || box ? k : [lat, lon][i];
      });
      // minutes go with whole degrees only: "48.8583" beside them says it all
      if (!box) pieces = pieces.map((x, i) => (some.some(r => /\d[.,]\d*[1-9]/.test(r[[lat, lon][i]] || '')) ? {} : x));
      way = sides(some, head, [lat, lon], is);
      aside =
        [NS, EW]
          .flatMap(re => letters(some, re))
          .map(k => !way.includes(k) && WAY(head[k] || '') && head[k])
          .find(Boolean) || '';
    }
    const taken = [lat, lon, both, ...way, ...pieces.flatMap(x => Object.values(x))];
    name = find(NAME, taken);
    more = find(MORE, [...taken, name]);
    time = find(TIME, [...taken, name, more]);
    if (name < 0) name = worded(data.slice(0, 49), [...taken, more, time]);
  } else if (rows.length) {
    // no names: the column, or the two beside each other, in which most rows have a position
    const some = rows.slice(0, 50),
      wide = Math.max(...some.map(r => r.length)),
      count = f => some.filter(r => f(r)).length,
      decimal = s => /\d[.,]\d|[°º]/.test(s || ''),
      pair = (a, b) => count(r => decimal(r[a]) && decimal(r[b]) && onEarth(two(r[a], r[b])));
    let best = some.length * 0.5;
    for (let i = 0; i < wide; i++) {
      const n = count(r => {
        const x = holds(r[i] || '');
        return x && (x.geometry || onEarth(x.at));
      });
      if (n > best) [best, both] = [n, i];
    }
    if (both < 0) {
      // "40.7128,N,74.0060,W": the numbers stand beside their letters, all in front or all behind
      const [n, e] = [NS, EW].map(re => letters(some, re)[0] ?? -1),
        side = n >= 0 && e >= 0 && [-1, 1].find(d => pair(n + d, e + d) > best);
      if (side) [lat, lon, way] = [n + side, e + side, [n, e]];
    }
    if (both < 0 && lat < 0)
      for (let i = 0; i + 1 < wide; i++) {
        const n = pair(i, i + 1),
          m = pair(i + 1, i);
        // numbers above 90 can only be the longitude
        if (Math.max(n, m) > best) [best, lat, lon] = n >= m ? [n, i, i + 1] : [m, i + 1, i];
      }
    if (lat >= 0 || both >= 0) name = worded(some, [lat, lon, both, ...way]);
  }
  if (lat >= 0 || both >= 0 || pieces.some(x => x.high >= 0)) {
    const all = rows.slice(top + 1),
      // the letter O is west for some and east for others: only W or E beside it tells
      o = all.map(r => r[way[1]] || ''),
      west = o.some(x => /^e/i.test(x)) ? /^[wo]/i : /^(?:w|ou|oe|ov)/i;
    if (way[1] >= 0 && o.some(x => /^o\.?$/i.test(x)) && o.every(x => !/^[ew]/i.test(x)))
      throw new Error(
        'The letter O means west in French, Italian and Spanish, but east in German. Write W or E into that column instead.',
      );
    /** The cell of a latitude (0) or a longitude (1), with all that other columns say about it. */
    const cell = (r, i) => {
      const s = tidy(r[[lat, lon][i]] || ''),
        { low = -1, high = -1, min = -1, sec = -1 } = pieces[i] || {},
        letter = r[way[i]] || '',
        num = k => (NUMBER.test(tidy(r[k] || '')) ? parseFloat(tidy(r[k])) : NaN);
      // the middle of a box, where nothing says the position itself; one over the date line begins in the east
      if (!/\d/.test(s) && low >= 0 && high >= 0) {
        const mid = (num(low) + num(high) + (i && num(low) > num(high) ? 360 : 0)) / 2;
        return String(i && mid > 180 ? mid - 360 : mid);
      }
      if (!NUMBER.test(s)) return letter && s && !/[\p{L}]\s*$|^\s*\p{L}/u.test(s) ? `${s} ${letter}` : s;
      let v = Math.abs(parseFloat(s));
      if (min >= 0) v += (num(min) || 0) / 60 + (sec >= 0 ? num(sec) || 0 : 0) / 3600;
      return String(/^-/.test(s) || (letter && (i ? west : /^s/i).test(letter)) ? -v : v);
    };
    for (const r of all) {
      const at = both < 0 && two(cell(r, 0), cell(r, 1)),
        t = time >= 0 ? r[time] : '',
        when = moment(t || '');
      add(both >= 0 ? holds(r[both] || '') : at && { at }, name >= 0 ? r[name] : '', {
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
    const x = l.length < 2000 || WKT.test(l) ? inLine(l.trim()) : null;
    add(x, x?.name);
  }
  return done();
}
