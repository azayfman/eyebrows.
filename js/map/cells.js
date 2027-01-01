// Phone cells from OpenCelliD. One mast carries many cells, one for each network, band and direction, so the cells of a network at one
// spot are shown as one mast.
import { get, snap } from '../core/net.js';
import { day, h, num, plural } from '../core/dom.js';
import { height } from '../core/units.js';
import { fromSnap, points } from './layers.js';

const RAD = ['GSM (2G)', 'UMTS (3G)', 'LTE (4G)', 'NR (5G)', 'CDMA', 'Other'],
  SHORT = ['2G', '3G', '4G', '5G', 'CDMA', 'Other'],
  NEWEST = [3, 2, 1, 4, 0, 5], // which one a mast is named after when it has several
  LEAST = 3; // phone reports: one or two that passed by say too little about where a cell is
const NET = {
  '310-410': 'AT&T',
  '310-260': 'T-Mobile US',
  '311-480': 'Verizon',
  '312-530': 'T-Mobile US (was Sprint)',
  '313-100': 'FirstNet (AT&T)',
  '310-120': 'T-Mobile US (was Sprint)',
  '234-10': 'O2 UK',
  '234-15': 'Vodafone UK',
  '234-20': 'Three UK',
  '234-30': 'EE',
  '262-1': 'Telekom Deutschland',
  '262-2': 'Vodafone DE',
  '262-3': 'O2 DE',
  '208-1': 'Orange F',
  '208-10': 'SFR',
  '208-15': 'Free',
  '208-20': 'Bouygues',
  '302-720': 'Rogers',
  '302-610': 'Bell',
  '302-220': 'Telus',
  '505-1': 'Telstra',
  '505-2': 'Optus',
  '505-3': 'Vodafone AU',
  '440-10': 'NTT Docomo',
  '440-20': 'SoftBank',
  '404-45': 'Airtel',
  '405-857': 'Jio',
};
/* ---- which cells share a mast ---- */
const MAST = 75; // metres: positions of cells on one mast are estimated and differ a little
const middle = l => l.sort((a, b) => a - b)[l.length >> 1];
/**
 * Cells joined into masts. A cell is [lat, lon, kind, country, network, area, number, reach, reports, day]. In 4G the number itself
 * says which cells belong to one station: all but its last 8 bits. For the rest, and for two stations of one network on the same mast,
 * only the place can tell. Gives [{ lat, lon, net, cells }], the cells with the most reports first.
 */
export function masts(cells) {
  const stations = new Map();
  for (const x of cells) {
    const net = x[3] + '-' + x[4],
      k = net + (x[2] === 2 ? '/' + Math.floor(x[6] / 256) : ['', x[2], x[5], x[6]].join('#'));
    (stations.get(k) || stations.set(k, { net, cells: [] }).get(k)).cells.push(x);
  }
  const out = [],
    squares = new Map(), // masts by place, to find those close by
    side = MAST / 111320,
    heard = s => s.cells.reduce((n, x) => n + x[8], 0),
    l = [...stations.values()].map(s => ({ ...s, heard: heard(s), lat: middle(s.cells.map(x => x[0])), lon: middle(s.cells.map(x => x[1])) })); // prettier-ignore
  // the best known come first, and the others join them
  for (const s of l.sort((a, b) => b.heard - a.heard)) {
    const wide = Math.max(0.05, Math.cos((s.lat * Math.PI) / 180)),
      a = Math.floor(s.lat / side),
      o = Math.floor((s.lon * wide) / side);
    let best = null,
      least = 1;
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (const m of squares.get(`${s.net}/${a + i}/${o + j}`) || []) {
          const d = Math.hypot(m.lat - s.lat, (m.lon - s.lon) * wide) / side;
          if (d < least) [best, least] = [m, d];
        }
    if (best) best.cells.push(...s.cells);
    else {
      const m = { lat: s.lat, lon: s.lon, net: s.net, cells: s.cells },
        k = `${s.net}/${a}/${o}`;
      (squares.get(k) || squares.set(k, []).get(k)).push(m);
      out.push(m);
    }
  }
  for (const m of out) m.cells.sort((a, b) => b[8] - a[8]);
  return out;
}

/* ---- the files ---- */
const read = new Map(); // the last few, so that a small move does not work them out again
async function tile(a, o) {
  const k = a + '_' + o;
  if (!read.has(k)) {
    const buf = await get(`data/cells/${k}.bin.gz`, { as: 'buffer', ttl: 36e5, src: 'file:cells' }),
      v = new DataView(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
      l = [];
    let few = 0;
    for (let i = 0; i < v.byteLength; i += 30) {
      const reports = v.getUint16(i + 26, true);
      if (reports < LEAST) {
        few++;
        continue;
      }
      l.push([
        a + v.getUint16(i, true) / 65535,
        o + v.getUint16(i + 2, true) / 65535,
        v.getUint8(i + 4),
        v.getUint16(i + 6, true),
        v.getUint16(i + 8, true),
        v.getUint32(i + 10, true),
        v.getFloat64(i + 14, true),
        v.getUint32(i + 22, true),
        reports,
        v.getUint16(i + 28, true),
      ]);
    }
    if (read.size > 5) read.delete(read.keys().next().value);
    read.set(k, { masts: masts(l), few });
  }
  return read.get(k);
}
/* One file for each whole degree. The overview says where files should be, so a missing file is never taken for "no cells". */
export async function cellsHere(b) {
  const s = await snap('cells'),
    name = (a, o) => a + '_' + o,
    has = new Set(s.data.rows.map(r => name(Math.floor(r[0]), Math.floor(r[1])))),
    out = [];
  let asked = 0,
    missing = 0;
  for (let a = Math.floor(b.getSouth()); a <= Math.floor(b.getNorth()); a++)
    for (let o = Math.floor(b.getWest()); o <= Math.floor(b.getEast()); o++) {
      const east = ((((o + 180) % 360) + 360) % 360) - 180; // the view can run past the date line
      if (!has.has(name(a, east))) continue;
      asked++;
      try {
        for (const m of (await tile(a, east)).masts) {
          const lon = m.lon - east + o;
          if (m.lat >= b.getSouth() && m.lat <= b.getNorth() && lon >= b.getWest() && lon <= b.getEast()) out.push(m);
        }
      } catch (e) {
        if (e.status !== 404) throw e;
        missing++;
      }
    }
  if (missing && missing === asked)
    throw new Error('The close-up file for this area is not on this site, so only counts can be shown');
  const newest = m => NEWEST.find(r => m.cells.some(x => x[2] === r)) ?? 5,
    who = m => NET[m.net] || 'Network ' + m.net,
    count = l => l.reduce((n, m) => n + m.cells.length, 0);
  return {
    ...points(
      out,
      m => m.lat,
      m => m.lon,
      m => {
        const kinds = NEWEST.map(r => [SHORT[r], m.cells.filter(x => x[2] === r).length]).filter(k => k[1]),
          line = x =>
            h(
              'div',
              h('div', `Area ${x[5]}, cell ${x[6]}`),
              h('div', { class: 'note' }, `${plural(x[8], 'report')}, last heard ${day(x[9] * 864e5)}, reach ${height(x[7])}`),
            );
        return {
          title: who(m),
          sub: `${plural(m.cells.length, 'phone cell')}: ${kinds.map(([k, n]) => (kinds.length > 1 ? `${n} × ${k}` : k)).join(', ')}`,
          run: who(m),
          kind: RAD[newest(m)],
          facts: [
            ['Last heard', day(Math.max(...m.cells.map(x => x[9])) * 864e5)],
            ['Phone reports', num(m.cells.reduce((n, x) => n + x[8], 0))],
            ['Country and network code', m.net],
            ...m.cells.slice(0, 30).map(x => [SHORT[x[2]] || 'Cell', line(x)]),
            [m.cells.length > 30 ? 'Not listed' : '', m.cells.length > 30 && plural(m.cells.length - 30, 'more cell')],
          ],
          text:
            'The place is worked out from where phones heard these cells, so it can be off by hundreds of metres.' +
            (m.cells.length > 1 ? ' They are most likely on one mast, but nobody has checked.' : ''),
          links: [['OpenCelliD', `https://opencellid.org/#zoom=16&lat=${m.lat}&lon=${m.lon}`]],
        };
      },
      fromSnap(s),
    ),
    part: missing ? 'Part of this area has no close-up file on this site' : '',
    brief: i => ({ run: who(out[i]), kind: RAD[newest(out[i])] }),
    total: count(out),
    what: 'places with phone cells',
    many: l => count(l.map(i => out[i])),
    here: l => `${num(count(l.map(i => out[i])))} at ${plural(l.length, 'place')}`,
  };
}
