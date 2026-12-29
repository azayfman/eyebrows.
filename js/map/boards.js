import {
  h,
  set,
  panel,
  btn,
  tabs,
  facts,
  table,
  link,
  num,
  big,
  usd,
  ago,
  when,
  day,
  spinner,
  copy,
  toast,
  regionName,
  plural,
} from '../core/dom.js';
import { get, snap } from '../core/net.js';
import { get as pref, put } from '../core/store.js';
import { lineChart, bars, tiles, countBy } from '../core/charts.js';
import { countries, countryAt, km, findPlaces, byCode } from '../core/geo.js';
import { LAYERS } from './layers.js';

/* A board is a panel with tabs under the map. Each tab returns DOM, maybe later. */
function board(title, list) {
  return ctx => {
    const body = h('div'),
      first = list.find(t => t[0] === ctx.tab)?.[0] || pref('tab.' + title, list[0][0]);
    let run = 0;
    const open = async (id, arg) => {
      const me = ++run;
      put('tab.' + title, id);
      set(body, spinner());
      try {
        const v = await (list.find(t => t[0] === id) || list[0])[2](ctx, arg);
        if (me === run) set(body, v);
      } catch (e) {
        if (me === run) set(body, h('p', { class: 'err' }, e.message));
      }
    };
    const fb = btn(
      'Full size',
      () => {
        fb.textContent = ctx.full() ? 'Show map' : 'Full size';
      },
      'sm ghost',
    );
    const p = panel(title, body, { hide: false, actions: [fb, btn('Hide board', ctx.hide, 'sm ghost')] });
    const t = tabs(
      list.map(x => [x[0], x[1]]),
      first,
      id => open(id),
    );
    p.insertBefore(t, p.body);
    ctx.open = (id, arg) => {
      t.pick(id);
      open(id, arg);
    };
    open(first, ctx.arg);
    return p;
  };
}
const input = (ph, val = '', a = {}) => h('input', { placeholder: ph, value: val, 'aria-label': ph, ...a });
const form = (go, ...k) =>
  h(
    'form',
    {
      class: 'row',
      onsubmit: e => {
        e.preventDefault();
        go();
      },
    },
    k,
  );
async function countrySelect(val, on) {
  const l = (await countries()).filter(c => /^[A-Z]{2}$/.test(c.a2)).sort((a, b) => a.n.localeCompare(b.n));
  return h(
    'select',
    { style: { width: 'auto', maxWidth: '220px' }, 'aria-label': 'Country', onchange: e => on(e.target.value) },
    l.map(c => h('option', { value: c.a2, selected: c.a2 === val }, c.n)),
  );
}
const layerRows = async id => {
  const d = await LAYERS[id].load();
  return { d, rows: Array.from({ length: d.n }, (_, i) => ({ ...d.get(i), lat: d.lat[i], lon: d.lon[i], raw: d.rows[i] })) };
};
const fly = (ctx, x, z = 6) => {
  ctx.full(false);
  ctx.S.select(x, [x.lon, x.lat]);
  ctx.map.flyTo({ center: [x.lon, x.lat], zoom: z });
};

/* ---------- surveillance ---------- */
function decode6(s) {
  const o = [];
  let i = 0,
    a = 0,
    b = 0;
  while (i < s.length)
    for (const k of [0, 1]) {
      let r = 0,
        sh = 0,
        c;
      do {
        c = s.charCodeAt(i++) - 63;
        r |= (c & 31) << sh;
        sh += 5;
      } while (c >= 32);
      const d = r & 1 ? ~(r >> 1) : r >> 1;
      if (k) {
        b += d;
        o.push([b / 1e6, a / 1e6]);
      } else a += d;
    }
  return o;
}
export function readersNear(line, rows, m = 45) {
  // plate readers within m metres of a line
  const hit = [],
    cell = new Map(),
    q = 200;
  for (const r of rows) {
    const k = Math.floor(r[0] * q) + ',' + Math.floor(r[1] * q);
    (cell.get(k) || cell.set(k, []).get(k)).push(r);
  }
  const seen = new Set();
  for (let i = 1; i < line.length; i++) {
    const [x1, y1] = line[i - 1],
      [x2, y2] = line[i],
      cx = Math.cos((y1 * Math.PI) / 180);
    for (let a = Math.floor(Math.min(y1, y2) * q) - 1; a <= Math.floor(Math.max(y1, y2) * q) + 1; a++)
      for (let b = Math.floor(Math.min(x1, x2) * q) - 1; b <= Math.floor(Math.max(x1, x2) * q) + 1; b++)
        for (const r of cell.get(a + ',' + b) || []) {
          if (seen.has(r)) continue;
          const px = (r[1] - x1) * cx,
            py = r[0] - y1,
            dx = (x2 - x1) * cx,
            dy = y2 - y1,
            t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
          if (Math.hypot(px - t * dx, py - t * dy) * 111320 <= m) {
            seen.add(r);
            hit.push(r);
          }
        }
  }
  return hit;
}
let draft = { a: '', b: '' };
async function route(ctx) {
  const A = input('From: address, place or coordinates', draft.a),
    B = input('To', draft.b),
    out = h('div'),
    go = btn('Find the quietest way', null, 'hot', { type: 'submit' });
  const draw = (id, line, color, w) => {
    const data = { type: 'Feature', geometry: { type: 'LineString', coordinates: line || [] }, properties: {} };
    if (ctx.map.getSource(id)) return ctx.map.getSource(id).setData(data);
    ctx.map.addSource(id, { type: 'geojson', data });
    ctx.map.addLayer({
      id,
      type: 'line',
      source: id,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': color, 'line-width': w, 'line-opacity': 0.95 },
    });
  };
  const run = async () => {
    draft = { a: A.value.trim(), b: B.value.trim() };
    if (!draft.a || !draft.b) return set(out, h('p', { class: 'err' }, 'Fill in both places.'));
    go.disabled = true;
    set(out, spinner('Comparing routes…'));
    try {
      const [p, q] = (await Promise.all([draft.a, draft.b].map(x => findPlaces(x)))).map(l => l[0]);
      if (!p || !q) throw new Error('One of the places was not found. Add the city or paste coordinates.');
      const all = (await snap('alpr')).data.rows,
        box = [
          Math.min(p.lat, q.lat) - 0.4,
          Math.max(p.lat, q.lat) + 0.4,
          Math.min(p.lon, q.lon) - 0.4,
          Math.max(p.lon, q.lon) + 0.4,
        ],
        near = all.filter(r => r[0] > box[0] && r[0] < box[1] && r[1] > box[2] && r[1] < box[3]);
      const os = await get(
        `https://router.project-osrm.org/route/v1/driving/${p.lon},${p.lat};${q.lon},${q.lat}?alternatives=3&overview=full&geometries=geojson`,
        { src: 'OSRM (routing)', ttl: 6e5 },
      ).catch(() => ({ routes: [] }));
      const routes = os.routes.map(r => ({ line: r.geometry.coordinates, s: r.duration, m: r.distance }));
      const ask = async avoid => {
        const j = await get(
          'https://valhalla1.openstreetmap.de/route?json=' +
            encodeURIComponent(
              JSON.stringify({
                locations: [
                  { lat: p.lat, lon: p.lon },
                  { lat: q.lat, lon: q.lon },
                ],
                costing: 'auto',
                directions_type: 'none',
                exclude_locations: avoid.slice(0, 50).map(r => ({ lat: r[0], lon: r[1] })),
              }),
            ),
          { src: 'Valhalla (routing)', ttl: 6e5 },
        );
        return { line: j.trip.legs.flatMap(l => decode6(l.shape)), s: j.trip.summary.time, m: j.trip.summary.length * 1e3 };
      };
      for (const r of routes) r.hit = readersNear(r.line, near);
      const avoid = new Set(routes.slice(0, 1).flatMap(r => r.hit));
      let steps = 0;
      if (!routes.length) {
        const r = await ask([]);
        r.hit = readersNear(r.line, near);
        routes.push(r);
        r.hit.forEach(x => avoid.add(x));
      }
      while (avoid.size && steps++ < 4) {
        try {
          const r = await ask([...avoid]);
          r.hit = readersNear(r.line, near);
          routes.push(r);
          const n = avoid.size;
          r.hit.forEach(x => avoid.add(x));
          if (!r.hit.length || avoid.size === n || avoid.size > 50) break;
        } catch {
          break;
        }
      }
      const fast = routes.reduce((a, b) => (b.s < a.s ? b : a)),
        quiet = routes.reduce((a, b) => (b.hit.length < a.hit.length || (b.hit.length === a.hit.length && b.s < a.s) ? b : a));
      draw('route-fast', quiet === fast ? [] : fast.line, '#9aa3b8', 4);
      draw('route-quiet', quiet.line, '#57e0a5', 6);
      draw('route-hit', [], '#ff6b57', 1);
      const xs = quiet.line.concat(fast.line),
        bb = xs.reduce(
          (b, c) => [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])],
          [180, 90, -180, -90],
        );
      ctx.full(false);
      ctx.map.fitBounds(
        [
          [bb[0], bb[1]],
          [bb[2], bb[3]],
        ],
        { padding: innerWidth < 860 ? 40 : { left: 330, right: 370, top: 50, bottom: 330 } },
      );
      const row = (n, r, c) =>
        h(
          'div',
          { class: 'tile' },
          h('b', { style: { color: c } }, plural(r.hit.length, 'reader')),
          h('span', `${n}: ${Math.round(r.s / 60)} min, ${(r.m / 1e3).toFixed(1)} km`),
        );
      set(
        out,
        h(
          'div',
          { class: 'tiles' },
          row('Quietest way', quiet, '#57e0a5'),
          quiet !== fast && row('Fastest way', fast, 'var(--dim)'),
        ),
        h(
          'p',
          { class: 'note', style: { margin: '8px 0' } },
          quiet === fast
            ? fast.hit.length
              ? 'No way around with fewer known readers was found.'
              : 'The fastest way already passes no known reader.'
            : `${plural(fast.hit.length - quiet.hit.length, 'reader')} fewer for ${Math.max(0, Math.round((quiet.s - fast.s) / 60))} more minutes.`,
        ),
        quiet.hit.length > 0 &&
          table(
            [
              { t: 'Still on the way', f: r => r.name },
              { t: 'Position', f: r => r.pos },
            ],
            quiet.hit.map(r => ({ name: 'Plate reader', pos: r[0] + ', ' + r[1], r })),
            { onpick: x => ctx.map.flyTo({ center: [x.r[1], x.r[0]], zoom: 16 }) },
          ),
      );
    } catch (e) {
      set(out, h('p', { class: 'err' }, e.message));
    }
    go.disabled = false;
  };
  return h(
    'div',
    { class: 'cols2' },
    h(
      'div',
      { class: 'col' },
      form(
        run,
        h(
          'div',
          { class: 'col grow' },
          A,
          B,
          h(
            'div',
            { class: 'row' },
            go,
            btn(
              'Clear',
              () => {
                ['route-fast', 'route-quiet'].forEach(i =>
                  ctx.map.getSource(i)?.setData({ type: 'FeatureCollection', features: [] }),
                );
                set(out);
              },
              'ghost',
            ),
          ),
        ),
      ),
      h(
        'p',
        { class: 'fine' },
        'Compares ways to drive and picks the one that passes the fewest plate readers listed on DeFlock. Readers nobody has mapped, police cars and moved cameras are not in the list, so this lowers the count and does not promise zero. Your two places are sent to public map services to work out the route.',
      ),
    ),
    out,
  );
}
function flocked() {
  const p = input('Your own plate', '', { style: { textTransform: 'uppercase', maxWidth: '200px' }, autocomplete: 'off' });
  return h(
    'div',
    { class: 'col', style: { maxWidth: '640px' } },
    h(
      'p',
      'Some police forces publish their plate-search logs. The site Have I Been Flocked lets you check whether a plate shows up in the ones that have been released.',
    ),
    h(
      'div',
      { class: 'row' },
      p,
      btn(
        'Copy plate and open the site',
        async () => {
          const v = p.value.trim().toUpperCase();
          if (v) await copy(v);
          open('https://haveibeenflocked.com/', '_blank', 'noopener');
          p.value = '';
        },
        'hot',
      ),
    ),
    h(
      'p',
      { class: 'fine' },
      'Nothing you type here is saved or sent. The plate goes to your clipboard and you paste it there yourself.',
    ),
  );
}
async function agencies(ctx) {
  const { data } = await snap('atlas'),
    q = input('Police force, town, state or vendor', pref('agq', '')),
    t = h(
      'select',
      { style: { width: 'auto' }, 'aria-label': 'Technology' },
      h('option', { value: '' }, 'Every technology'),
      data.tech.map((x, i) => h('option', { value: i }, x)),
    ),
    out = h('div');
  const go = () => {
    const s = q.value.trim().toLowerCase();
    put('agq', s);
    const r = data.rows.filter(
      x =>
        (t.value === '' || x[0] === +t.value) && (!s || `${x[1]} ${x[2]} ${x[3]} ${data.vendor[x[6]]}`.toLowerCase().includes(s)),
    );
    set(
      out,
      h('p', { class: 'note' }, plural(r.length, 'record')),
      table(
        [
          { t: 'Agency', f: x => x[1] },
          { t: 'Place', f: x => `${x[2]}, ${x[3]}` },
          { t: 'Technology', f: x => data.tech[x[0]] },
          { t: 'Vendor', f: x => data.vendor[x[6]] },
          { t: 'What is known', f: x => x[7] },
          { t: '', f: x => link('Source', x[8]) },
        ],
        r,
        {
          max: 150,
          onpick: x =>
            x[4] &&
            fly(
              ctx,
              {
                title: x[1],
                sub: data.tech[x[0]],
                text: x[7],
                lat: x[4],
                lon: x[5],
                links: [['Source', x[8]]],
                send: ['org', x[1]],
              },
              10,
            ),
        },
      ),
    );
  };
  t.onchange = go;
  go();
  return h(
    'div',
    { class: 'col' },
    form(
      go,
      h('div', { style: { flex: '0 1 320px' } }, q),
      t,
      btn('Search', null, 'hot', { type: 'submit' }),
      h('span', { class: 'fine' }, 'EFF Atlas of Surveillance'),
    ),
    out,
  );
}
async function makers() {
  const { data } = await snap('alpr'),
    us = data.rows.filter(r => r[0] > 24 && r[0] < 50 && r[1] > -125 && r[1] < -66).length;
  return h(
    'div',
    { class: 'col' },
    tiles([
      [num(data.rows.length), 'plate readers mapped'],
      [num(us), 'in the lower 48 US states'],
      [num(data.rows.filter(r => r[4] && data.op[r[4]]).length), 'with a known operator'],
    ]),
    h(
      'div',
      { class: 'cols2' },
      h('div', h('h3', 'Who makes them'), bars(countBy(data.rows, r => data.brand[r[3]] || 'Not recorded'))),
      h('div', h('h3', 'Who runs the most'), bars(countBy(data.rows, r => data.op[r[4]]))),
    ),
  );
}
/* ---------- internet ---------- */
async function outages(ctx, arg) {
  const st = { cc: arg || pref('ioda.cc', 'IR'), span: pref('ioda.span', 7) },
    out = h('div'),
    IO = 'https://api.ioda.inetintel.cc.gatech.edu/v2/';
  const go = async () => {
    put('ioda.cc', st.cc);
    put('ioda.span', st.span);
    set(out, spinner('Reading the measurements…'));
    const now = Math.floor(Date.now() / 6e5) * 600,
      from = now - st.span * 86400,
      o = { src: 'IODA (Georgia Tech)', ttl: 6e5, timeout: 50000 };
    const [sig, ev, sum] = await Promise.allSettled([
      get(`${IO}signals/raw/country/${st.cc}?from=${from}&until=${now}&maxPoints=400`, o),
      get(
        `${IO}outages/events?entityType=country&entityCode=${st.cc}&from=${now - Math.max(st.span, 90) * 86400}&until=${now}&limit=60`,
        o,
      ),
      get(`${IO}outages/summary?entityType=country&from=${from}&until=${now}`, o),
    ]);
    const N = {
      bgp: ['Routes announced (BGP)', 'var(--c1)'],
      'ping-slash24': ['Networks answering (ping)', 'var(--c2)'],
      'merit-nt': ['Background traffic (telescope)', 'var(--c3)'],
    };
    const ser = (sig.value?.data.flat() || [])
      .filter(s => N[s.datasource])
      .map(s => {
        const top = Math.max(...s.values.filter(v => v != null)) || 1;
        return {
          name: N[s.datasource][0],
          color: N[s.datasource][1],
          points: s.values.map((v, i) => [(s.from + i * s.step) * 1e3, v == null ? null : (v / top) * 100]),
        };
      });
    const e = (ev.value?.data || []).sort((a, b) => b.score - a.score);
    set(
      out,
      h('h3', 'Three independent signals, as a share of their highest value'),
      sig.reason
        ? h('p', { class: 'err' }, sig.reason.message)
        : lineChart({ series: ser, fmt: v => v.toFixed(0) + '%', height: 170, label: 'Internet signals' }),
      h(
        'div',
        { class: 'cols2' },
        h(
          'div',
          h('h3', 'Past drops here, deepest first'),
          e.length
            ? table(
                [
                  { t: 'Started', f: x => when(x.start * 1e3) },
                  {
                    t: 'Lasted',
                    f: x => (x.duration < 5400 ? Math.round(x.duration / 60) + ' min' : (x.duration / 3600).toFixed(1) + ' h'),
                  },
                  { t: 'Seen in', f: x => x.datasource },
                  { t: 'Score', n: 1, f: x => big(x.score) },
                ],
                e,
                { max: 25 },
              )
            : h('p', { class: 'note' }, 'No drops recorded in the last 90 days or more.'),
        ),
        h(
          'div',
          h('h3', 'Biggest drops anywhere in this period'),
          sum.value
            ? bars(
                sum.value.data
                  .sort((a, b) => b.scores.overall - a.scores.overall)
                  .map(d => [d.entity.name, d.scores.overall, null, d.entity.code]),
                {
                  fmt: big,
                  onpick: r => {
                    st.cc = r[3];
                    sel.value = r[3];
                    go();
                  },
                },
              )
            : h('p', { class: 'err' }, sum.reason.message),
        ),
      ),
    );
  };
  const sel = await countrySelect(st.cc, v => {
      st.cc = v;
      go();
    }),
    spans = [
      [1, '24 h'],
      [7, '7 days'],
      [30, '30 days'],
      [90, '90 days'],
      [365, '1 year'],
    ].map(([d, n]) =>
      btn(
        n,
        () => {
          st.span = d;
          spans.forEach(b => b.setAttribute('aria-pressed', b === spans.find(x => x.d === d)));
          go();
        },
        'sm',
      ),
    );
  [1, 7, 30, 90, 365].forEach((d, i) => {
    spans[i].d = d;
    spans[i].setAttribute('aria-pressed', d === st.span);
  });
  go();
  return h(
    'div',
    h(
      'div',
      { class: 'row' },
      sel,
      spans,
      h('span', { class: 'fine' }, link('IODA, Georgia Tech', 'https://ioda.inetintel.cc.gatech.edu/')),
    ),
    out,
  );
}
async function censorship() {
  const s = await snap('ooni'),
    out = h('div'),
    q = input('Country, app or site', ''),
    go = () => {
      const t = q.value.toLowerCase();
      const r = s.data.filter(
        x => !t || (x.t + x.d + x.tags.join(' ') + x.cc.map(regionName).join(' ')).toLowerCase().includes(t),
      );
      set(
        out,
        table(
          [
            { t: 'Started', f: x => day(x.s) },
            { t: 'Where', f: x => x.cc.map(regionName).join(', ') },
            { t: 'What happened', f: x => h('div', h('b', x.t), h('div', { class: 'fine' }, x.d)) },
            { t: 'State', f: x => (x.e ? h('span', { class: 'tag' }, 'Ended') : h('span', { class: 'tag warn' }, 'Open')) },
            { t: '', f: x => link('Report', 'https://explorer.ooni.org/findings/' + (x.slug || x.id)) },
          ],
          r,
        ),
      );
    };
  q.oninput = go;
  go();
  return h(
    'div',
    { class: 'col' },
    h(
      'div',
      { class: 'row' },
      h('div', { style: { flex: '0 1 280px' } }, q),
      h('span', { class: 'fine' }, `Incidents written up by OONI. Copy from ${ago(s.updated)}.`),
    ),
    out,
  );
}
async function networks(ctx) {
  const q = input('AS number, address or network name owner, such as AS13335 or 1.1.1.1', pref('netq', 'AS13335')),
    out = h('div'),
    R = 'https://stat.ripe.net/data/',
    o = { src: 'RIPEstat', ttl: 36e5 };
  const go = async () => {
    let v = q.value.trim();
    put('netq', v);
    set(out, spinner());
    try {
      if (!/^(as)?\d+$/i.test(v)) {
        const n = await get(R + 'network-info/data.json?resource=' + encodeURIComponent(v), o);
        if (!n.data.asns?.length) throw new Error('No network announces that address.');
        v = 'AS' + n.data.asns[0];
      }
      v = 'AS' + v.replace(/\D/g, '');
      const [a, p, n] = await Promise.all([
        get(R + 'as-overview/data.json?resource=' + v, o),
        get(R + 'announced-prefixes/data.json?resource=' + v, o),
        get(R + 'asn-neighbours/data.json?resource=' + v, o),
      ]);
      const pre = p.data.prefixes.map(x => x.prefix),
        v4 = pre.filter(x => !x.includes(':')),
        size = v4.reduce((s, x) => s + 2 ** (32 - x.split('/')[1]), 0),
        nb = n.data.neighbours;
      set(
        out,
        h('h3', { style: { color: 'var(--text)', fontSize: '17px' } }, `${v}  ${a.data.holder}`),
        tiles([
          [num(v4.length), 'IPv4 blocks'],
          [num(pre.length - v4.length), 'IPv6 blocks'],
          [big(size), 'IPv4 addresses'],
          [num(n.data.neighbour_counts?.unique ?? nb.length), 'direct neighbours'],
        ]),
        h(
          'div',
          { class: 'cols2' },
          h(
            'div',
            h('h3', 'Strongest neighbours'),
            table(
              [
                {
                  t: 'Network',
                  f: x =>
                    btn(
                      'AS' + x.asn,
                      () => {
                        q.value = 'AS' + x.asn;
                        go();
                      },
                      'sm ghost',
                    ),
                },
                { t: 'Side', f: x => ({ left: 'Upstream', right: 'Downstream' })[x.type] || 'Unclear' },
                { t: 'Power', n: 1, f: x => num(x.power) },
              ],
              nb.sort((x, y) => y.power - x.power),
              { max: 12 },
            ),
          ),
          h(
            'div',
            h('h3', 'Address blocks'),
            h('p', { class: 'mono', style: { maxHeight: '220px', overflow: 'auto' } }, pre.slice(0, 300).join('  ')),
          ),
        ),
      );
    } catch (e) {
      set(out, h('p', { class: 'err' }, e.message));
    }
  };
  go();
  return h(
    'div',
    { class: 'col' },
    form(
      go,
      h('div', { style: { flex: '0 1 420px' } }, q),
      btn('Look up', null, 'hot', { type: 'submit' }),
      h('span', { class: 'fine' }, 'RIPEstat'),
    ),
    out,
  );
}
async function online() {
  const cc = pref('on.cc', 'US'),
    out = h('div'),
    go = async c => {
      put('on.cc', c);
      set(out, spinner());
      const wb = i =>
        get(`https://api.worldbank.org/v2/country/${c}/indicator/${i}?format=json&per_page=40`, {
          src: 'World Bank',
          ttl: 864e5,
        }).then(j => (j[1] || []).filter(x => x.value != null).reverse());
      const [u, m, b, r] = await Promise.allSettled([
        wb('IT.NET.USER.ZS'),
        wb('IT.CEL.SETS.P2'),
        wb('IT.NET.BBND.P2'),
        get('https://stat.ripe.net/data/country-resource-stats/data.json?resource=' + c.toLowerCase(), {
          src: 'RIPEstat',
          ttl: 864e5,
        }),
      ]);
      const last = x => x.value?.at(-1),
        s = r.value?.data.stats.at(-1);
      set(
        out,
        tiles([
          [last(u) ? last(u).value.toFixed(0) + '%' : '–', `of people online (${last(u)?.date || 'no figure'})`],
          [last(m) ? last(m).value.toFixed(0) : '–', 'mobile contracts per 100 people'],
          [last(b) ? last(b).value.toFixed(0) : '–', 'fixed lines per 100 people'],
          [s ? num(s.asns_ris) : '–', 'networks on the internet'],
          [s ? big(s.v4_prefixes_ris) : '–', 'IPv4 blocks announced'],
        ]),
        h('h3', 'Share of people online'),
        u.value?.length
          ? lineChart({
              series: [{ name: 'People online', color: 'var(--c1)', points: u.value.map(x => [Date.UTC(x.date, 6), x.value]) }],
              fmt: v => v.toFixed(0) + '%',
            })
          : h('p', { class: 'note' }, 'No history for this country.'),
      );
    };
  go(cc);
  return h(
    'div',
    { class: 'col' },
    h('div', { class: 'row' }, await countrySelect(cc, go), h('span', { class: 'fine' }, 'World Bank and RIPEstat')),
    out,
  );
}
const PORTS = {
  21: 'File transfer (FTP)',
  22: 'Remote login (SSH)',
  23: 'Telnet, no encryption',
  25: 'Mail',
  53: 'Name server (DNS)',
  80: 'Website',
  110: 'Mail pickup',
  143: 'Mail pickup (IMAP)',
  161: 'Device management (SNMP)',
  443: 'Secure website',
  445: 'Windows file sharing',
  502: 'Industrial control (Modbus)',
  554: 'Camera video (RTSP)',
  587: 'Mail',
  993: 'Mail pickup, encrypted',
  1433: 'Database (SQL Server)',
  1883: 'Smart devices (MQTT)',
  3306: 'Database (MySQL)',
  3389: 'Windows remote desktop',
  5432: 'Database (PostgreSQL)',
  5900: 'Screen sharing (VNC)',
  6379: 'Database (Redis)',
  8080: 'Website, second port',
  8443: 'Secure website, second port',
  9200: 'Database (Elasticsearch)',
  27017: 'Database (MongoDB)',
};
const RISKY = [23, 445, 502, 1433, 3306, 3389, 5432, 5900, 6379, 9200, 27017, 161, 1883];
export async function device(ip) {
  const [d, w] = await Promise.allSettled([
    get('https://internetdb.shodan.io/' + ip, { src: 'Shodan InternetDB', ttl: 6e5 }),
    get('https://ipwho.is/' + ip, { src: 'ipwho.is', ttl: 6e5 }),
  ]);
  const g = w.value?.success ? w.value : {};
  if (d.reason && d.reason.status !== 404) throw d.reason;
  const x = d.value || {};
  return {
    ip,
    ports: x.ports || [],
    cves: x.vulns || [],
    names: x.hostnames || [],
    tags: x.tags || [],
    cpes: x.cpes || [],
    seen: !!d.value,
    lat: g.latitude,
    lon: g.longitude,
    org: g.connection?.org || g.connection?.isp,
    asn: g.connection?.asn,
    place: [g.city, g.country].filter(Boolean).join(', '),
    at: Date.now(),
  };
}
async function devices(ctx) {
  const box = h('div'),
    sub = { search, weak, ports, watch },
    t = tabs(
      [
        ['search', 'Search'],
        ['weak', 'Weaknesses'],
        ['ports', 'Ports'],
        ['watch', 'Watching'],
      ],
      'search',
      id => show(id),
    ),
    show = async (id, a) => {
      set(box, spinner());
      set(box, await sub[id](a));
    };
  show('search');
  function search() {
    const q = input('ip:8.8.8.8, an address or a domain', ''),
      out = h('div');
    const go = async v => {
      v = (v || q.value).trim().replace(/^ip:\s*/i, '');
      if (!v) return;
      q.value = 'ip:' + v;
      set(out, spinner('Checking…'));
      try {
        if (!/^[\d.]+$|:/.test(v)) {
          const j = await get('https://dns.google/resolve?type=A&name=' + encodeURIComponent(v), { src: 'Google Public DNS' });
          v = j.Answer?.find(a => a.type === 1)?.data;
          if (!v) throw new Error('That name has no address.');
        }
        const d = await device(v),
          list = pref('devices', []).filter(x => x.ip !== v);
        if (d.lat) {
          list.unshift({ ip: v, lat: d.lat, lon: d.lon, org: d.org, ports: d.ports, at: Date.now() });
          put('devices', list.slice(0, 200));
          if (ctx.S.on.has('devices')) ctx.S.redraw('devices');
        }
        set(
          out,
          h('h3', { style: { color: 'var(--text)', fontSize: '17px' } }, v),
          facts([
            ['Network', d.asn && `AS${d.asn} ${d.org}`],
            ['Area', d.place],
            ['Names', d.names.join(', ')],
            ['Labels', d.tags.join(', ')],
            ['Software', d.cpes.join(', ')],
          ]),
          d.ports.length
            ? table(
                [
                  { t: 'Open port', n: 1, f: p => p },
                  { t: 'Usually', f: p => PORTS[p] || 'Not a common port' },
                  { t: '', f: p => (RISKY.includes(p) ? h('span', { class: 'tag warn' }, 'Should not face the internet') : '') },
                ],
                d.ports,
              )
            : h(
                'p',
                { class: 'note' },
                d.seen
                  ? 'No open ports were seen.'
                  : 'Shodan has seen nothing answering at this address. That is the normal result for a home connection.',
              ),
          d.cves.length > 0 && [
            h('h3', plural(d.cves.length, 'possible weakness', 'possible weaknesses')),
            h('p', { class: 'fine' }, 'Guessed from version numbers, not tested.'),
            h(
              'div',
              { class: 'row' },
              d.cves.slice(0, 40).map(c =>
                btn(
                  c,
                  () => {
                    t.pick('weak');
                    show('weak', c);
                  },
                  'sm',
                ),
              ),
            ),
          ],
          h(
            'div',
            { class: 'row', style: { marginTop: '9px' } },
            btn(
              'Watch this address',
              () => {
                const w = pref('watch', []);
                if (!w.some(x => x.ip === v)) put('watch', [{ ip: v, ports: d.ports, cves: d.cves, at: Date.now() }, ...w]);
                toast('Watching ' + v);
              },
              'sm',
            ),
            d.lat &&
              btn(
                'Show on the map',
                () => {
                  if (!ctx.S.on.has('devices')) ctx.S.redraw('devices');
                  ctx.full(false);
                  ctx.map.flyTo({ center: [d.lon, d.lat], zoom: 8 });
                },
                'sm',
              ),
          ),
        );
      } catch (e) {
        set(out, h('p', { class: 'err' }, e.message));
      }
    };
    return h(
      'div',
      { class: 'col' },
      form(() => go(), h('div', { style: { flex: '0 1 380px' } }, q), btn('Search', null, 'hot', { type: 'submit' })),
      h(
        'div',
        { class: 'row' },
        h('span', { class: 'fine' }, 'Ready-made:'),
        btn(
          'Check my own connection',
          async () => {
            set(out, spinner());
            try {
              const w = await get('https://ipwho.is/', { src: 'ipwho.is' });
              go(w.ip);
            } catch (e) {
              set(out, h('p', { class: 'err' }, e.message));
            }
          },
          'sm',
        ),
        btn('Google’s name server', () => go('8.8.8.8'), 'sm'),
        btn('Shodan’s test machine', () => go('scanme.shodan.io'), 'sm'),
      ),
      out,
      h(
        'p',
        { class: 'fine' },
        'Reads what Shodan already recorded (InternetDB, refreshed weekly). This page never touches the device itself.',
      ),
    );
  }
  async function weak(c) {
    const q = input('CVE number, or a product such as Fortinet', c || ''),
      out = h('div'),
      kev = await get('https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json', {
        src: 'CISA known exploited list',
        ttl: 36e5,
      });
    const go = async () => {
      const v = q.value.trim();
      if (/^CVE-\d{4}-\d+$/i.test(v)) {
        const id = v.toUpperCase();
        set(out, spinner());
        const [a, e] = await Promise.allSettled([
          get('https://cveawg.mitre.org/api/cve/' + id, { src: 'CVE list (MITRE)', ttl: 36e5 }),
          get('https://api.first.org/data/v1/epss?cve=' + id, { src: 'EPSS (FIRST)', ttl: 36e5 }),
        ]);
        if (a.reason) return set(out, h('p', { class: 'err' }, a.reason.message));
        const n = a.value.containers.cna,
          k = kev.vulnerabilities.find(x => x.cveID === id),
          m = (n.metrics || a.value.containers.adp?.flatMap(x => x.metrics || []) || [])
            .map(x => x.cvssV4_0 || x.cvssV3_1 || x.cvssV3_0)
            .find(Boolean),
          p = e.value?.data?.[0];
        return set(
          out,
          h('h3', { style: { color: 'var(--text)', fontSize: '17px' } }, `${id}  ${n.title || ''}`),
          h('p', { class: 'note' }, n.descriptions?.find(d => d.lang.startsWith('en'))?.value),
          facts([
            ['Severity', m && `${m.baseScore} (${(m.baseSeverity || '').toLowerCase()})`],
            ['Chance of attack, next 30 days', p && (p.epss * 100).toFixed(1) + '%'],
            ['Used in real attacks', k ? `Yes, listed ${day(k.dateAdded)}` : 'Not on the CISA list'],
            ['What to do', k?.requiredAction],
            [
              'Affects',
              n.affected
                ?.map(x => `${x.vendor} ${x.product}`)
                .slice(0, 5)
                .join(', '),
            ],
          ]),
          link('Full record', 'https://www.cve.org/CVERecord?id=' + id),
        );
      }
      const s = v.toLowerCase(),
        r = kev.vulnerabilities
          .filter(x => !s || `${x.vendorProject} ${x.product} ${x.vulnerabilityName}`.toLowerCase().includes(s))
          .sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
      set(
        out,
        h('p', { class: 'note' }, `${num(r.length)} weaknesses known to be used in attacks, newest first.`),
        table(
          [
            { t: 'Listed', f: x => day(x.dateAdded) },
            { t: 'Number', f: x => x.cveID },
            { t: 'Product', f: x => `${x.vendorProject} ${x.product}` },
            { t: 'Weakness', f: x => x.vulnerabilityName },
            { t: 'Ransomware', f: x => (x.knownRansomwareCampaignUse === 'Known' ? h('span', { class: 'tag bad' }, 'Yes') : '') },
          ],
          r,
          {
            max: 80,
            onpick: x => {
              q.value = x.cveID;
              go();
            },
          },
        ),
      );
    };
    go();
    return h(
      'div',
      { class: 'col' },
      form(go, h('div', { style: { flex: '0 1 320px' } }, q), btn('Search', null, 'hot', { type: 'submit' })),
      out,
    );
  }
  function ports() {
    const seen = pref('devices', []).flatMap(d => d.ports || []);
    return h(
      'div',
      h('p', { class: 'note' }, 'What the common ports are for, and how often they turned up in your searches.'),
      table(
        [
          { t: 'Port', n: 1, f: x => x[0] },
          { t: 'Used for', f: x => x[1] },
          { t: 'In your searches', n: 1, f: x => seen.filter(p => p === +x[0]).length || '' },
          { t: '', f: x => (RISKY.includes(+x[0]) ? h('span', { class: 'tag warn' }, 'Should not face the internet') : '') },
        ],
        Object.entries(PORTS),
      ),
    );
  }
  function watch() {
    const w = pref('watch', []),
      out = h('div');
    const draw = () =>
      set(
        out,
        w.length
          ? table(
              [
                { t: 'Address', f: x => x.ip },
                { t: 'Ports', f: x => x.ports.join(', ') || 'None' },
                { t: 'Checked', f: x => ago(x.at) },
                { t: 'Change', f: x => x.diff || '' },
                {
                  t: '',
                  f: x =>
                    btn(
                      'Stop',
                      () => {
                        w.splice(w.indexOf(x), 1);
                        put('watch', w);
                        draw();
                      },
                      'sm ghost',
                    ),
                },
              ],
              w,
            )
          : h(
              'p',
              { class: 'note' },
              'Search an address and choose “Watch this address”. Its open ports are compared each time you check.',
            ),
      );
    draw();
    return h(
      'div',
      { class: 'col' },
      w.length > 0 &&
        h(
          'div',
          btn(
            'Check all now',
            async e => {
              e.target.disabled = true;
              for (const x of w)
                try {
                  const d = await device(x.ip),
                    a = d.ports.filter(p => !x.ports.includes(p)),
                    g = x.ports.filter(p => !d.ports.includes(p));
                  x.diff =
                    [a.length && 'Opened ' + a.join(', '), g.length && 'Closed ' + g.join(', ')].filter(Boolean).join('. ') ||
                    'No change';
                  Object.assign(x, { ports: d.ports, cves: d.cves, at: Date.now() });
                } catch (err) {
                  x.diff = err.message;
                }
              put('watch', w);
              draw();
              e.target.disabled = false;
            },
            'hot',
          ),
        ),
      out,
    );
  }
  return h('div', { class: 'col' }, t, box);
}
/* ---------- earth ---------- */
async function quakes(ctx) {
  const { rows } = await layerRows('quakes'),
    m = rows.map(r => ({ ...r, m: r.raw.properties.mag, z: r.raw.geometry.coordinates[2] })),
    byDay = countBy(m, r => new Date(r.at).toISOString().slice(0, 10))
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([d, n]) => [day(d), n]);
  return h(
    'div',
    { class: 'col' },
    tiles([
      [num(m.length), 'quakes of M 2.5 or more, 7 days'],
      [Math.max(...m.map(r => r.m)).toFixed(1), 'strongest'],
      [num(m.filter(r => r.m >= 5).length), 'of M 5 or more'],
      [num(m.filter(r => r.raw.properties.tsunami).length), 'with a tsunami notice'],
    ]),
    h(
      'div',
      { class: 'cols2' },
      h(
        'div',
        h('h3', 'Strongest this week'),
        table(
          [
            { t: 'M', n: 1, f: r => r.m.toFixed(1) },
            { t: 'Where', f: r => r.raw.properties.place },
            { t: 'Depth', n: 1, f: r => r.z.toFixed(0) + ' km' },
            { t: 'When', f: r => ago(r.at) },
          ],
          m.sort((a, b) => b.m - a.m),
          { max: 30, onpick: r => fly(ctx, r) },
        ),
      ),
      h('div', h('h3', 'How many each day'), bars(byDay)),
    ),
  );
}
async function spaceWx() {
  const [k, s] = await Promise.all([
    get('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', { src: 'NOAA Space Weather', ttl: 6e5 }),
    get('https://services.swpc.noaa.gov/products/noaa-scales.json', { src: 'NOAA Space Weather', ttl: 6e5 }),
  ]);
  const rows = Array.isArray(k[0])
      ? k.slice(1).map(r => [Date.parse(r[0].replace(' ', 'T') + 'Z'), +r[1]])
      : k.map(r => [Date.parse(String(r.time_tag).replace(' ', 'T').replace(/Z?$/, 'Z')), +(r.Kp ?? r.kp_index)]),
    n = s[0],
    w = v => (v?.Scale > 0 ? v.Scale + ', ' + v.Text : 'None');
  return h(
    'div',
    { class: 'col' },
    tiles([
      [rows.at(-1)[1].toFixed(1), 'Kp now, on a scale to 9'],
      [w(n.G), 'geomagnetic storm'],
      [w(n.R), 'radio blackout'],
      [w(n.S), 'solar radiation storm'],
    ]),
    h('h3', 'Unrest in the Earth’s magnetic field (Kp). Storms start at 5.'),
    lineChart({ series: [{ name: 'Kp', color: 'var(--c1)', points: rows }], fmt: v => v.toFixed(1) }),
    h('p', { class: 'fine' }, link('NOAA Space Weather Prediction Center', 'https://www.swpc.noaa.gov/')),
  );
}
async function launches(ctx) {
  const { rows } = await layerRows('launches');
  return table(
    [
      { t: 'When', f: r => h('div', when(r.raw.net), h('div', { class: 'fine' }, ago(r.raw.net))) },
      { t: 'Launch', f: r => r.title },
      { t: 'By', f: r => r.run },
      { t: 'From', f: r => r.raw.pad?.location?.name },
      { t: 'State', f: r => r.raw.status?.abbrev },
    ],
    rows,
    { onpick: r => fly(ctx, r) },
  );
}
/* ---------- economy ---------- */
async function shipping(ctx) {
  const { rows } = await layerRows('choke');
  const avg = (d, a, b) => d.slice(a, b).reduce((s, r) => s + r[1], 0) / Math.max(1, d.slice(a, b).length);
  const l = rows.map(r => ({ ...r, w: avg(r.raw.d, 0, 7), m: avg(r.raw.d, 7, 35) })).sort((a, b) => b.w - a.w),
    out = h('div'),
    pick = r =>
      set(
        out,
        h('h3', r.title + ', ships a day'),
        lineChart({ series: [{ name: 'Ships a day', color: 'var(--c1)', points: r.spark }] }),
        btn('Show on the map', () => fly(ctx, r, 5), 'sm'),
      );
  pick(l[0]);
  return h(
    'div',
    { class: 'cols2' },
    table(
      [
        { t: 'Strait or canal', f: r => r.title },
        { t: 'Ships a day', n: 1, f: r => r.w.toFixed(1) },
        {
          t: 'Against 4 weeks before',
          n: 1,
          f: r => (r.m ? `${r.w >= r.m ? '+' : ''}${((r.w / r.m) * 100 - 100).toFixed(0)}%` : ''),
        },
      ],
      l,
      { onpick: pick },
    ),
    out,
  );
}
async function money() {
  const from = new Date(Date.now() - 180 * 864e5).toISOString().slice(0, 10),
    [fx, cg] = await Promise.allSettled([
      get(`https://api.frankfurter.dev/v1/${from}..?base=USD&symbols=EUR,GBP,JPY,CNY,CHF,INR,BRL,MXN,TRY,ZAR`, {
        src: 'Frankfurter (ECB rates)',
        ttl: 36e5,
      }),
      get(
        'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,tether-gold&vs_currencies=usd&include_24hr_change=true',
        { src: 'CoinGecko', ttl: 3e5 },
      ),
    ]);
  const out = h('div');
  let t = null;
  if (fx.value) {
    const d = Object.entries(fx.value.rates),
      last = d.at(-1)[1],
      first = d[0][1];
    const pick = c =>
      set(
        out,
        h('h3', `One US dollar in ${c}`),
        lineChart({
          series: [{ name: c, color: 'var(--c1)', points: d.map(([k, v]) => [Date.parse(k), v[c]]) }],
          fmt: v => v.toFixed(v > 20 ? 1 : 3),
        }),
      );
    pick('EUR');
    t = table(
      [
        { t: 'Currency', f: c => c },
        { t: 'For 1 US dollar', n: 1, f: c => last[c].toFixed(3) },
        {
          t: 'Dollar over 6 months',
          n: 1,
          f: c => `${last[c] >= first[c] ? '+' : ''}${((last[c] / first[c]) * 100 - 100).toFixed(1)}%`,
        },
      ],
      Object.keys(last),
      { onpick: pick },
    );
  }
  const N = { bitcoin: 'Bitcoin', ethereum: 'Ethereum', solana: 'Solana', 'tether-gold': 'Gold, one ounce (token)' };
  return h(
    'div',
    { class: 'col' },
    cg.value
      ? tiles(
          Object.entries(cg.value).map(([k, v]) => [
            '$' + num(v.usd),
            `${N[k]}, ${v.usd_24h_change >= 0 ? '+' : ''}${v.usd_24h_change?.toFixed(1)}% in 24 h`,
          ]),
        )
      : h('p', { class: 'err' }, 'CoinGecko: ' + cg.reason.message),
    h('div', { class: 'cols2' }, t || h('p', { class: 'err' }, fx.reason.message), out),
  );
}
async function profile() {
  const out = h('div'),
    I = [
      ['NY.GDP.MKTP.CD', 'Size of the economy', usd],
      ['NY.GDP.PCAP.CD', 'Income per person', usd],
      ['NY.GDP.MKTP.KD.ZG', 'Growth', v => v.toFixed(1) + '%'],
      ['FP.CPI.TOTL.ZG', 'Inflation', v => v.toFixed(1) + '%'],
      ['SL.UEM.TOTL.ZS', 'Unemployment', v => v.toFixed(1) + '%'],
      ['NE.EXP.GNFS.ZS', 'Exports, share of GDP', v => v.toFixed(0) + '%'],
    ],
    go = async c => {
      put('eco.cc', c);
      set(out, spinner());
      const r = await Promise.allSettled(
        I.map(([id]) =>
          get(`https://api.worldbank.org/v2/country/${c}/indicator/${id}?format=json&per_page=40`, {
            src: 'World Bank',
            ttl: 864e5,
          }).then(j => (j[1] || []).filter(x => x.value != null).reverse()),
        ),
      );
      set(
        out,
        h(
          'div',
          { class: 'cols2' },
          I.map(([, n, f], i) => {
            const d = r[i].value;
            return h(
              'div',
              h('h3', n + (d?.length ? `: ${f(d.at(-1).value)} (${d.at(-1).date})` : '')),
              d?.length
                ? lineChart({
                    series: [{ name: n, color: 'var(--c1)', points: d.map(x => [Date.UTC(x.date, 6), x.value]) }],
                    fmt: f,
                    height: 130,
                  })
                : h('p', { class: 'note' }, 'No figure.'),
            );
          }),
        ),
      );
    },
    cc = pref('eco.cc', 'US');
  go(cc);
  return h(
    'div',
    { class: 'col' },
    h('div', { class: 'row' }, await countrySelect(cc, go), h('span', { class: 'fine' }, 'World Bank')),
    out,
  );
}
/* ---------- environment ---------- */
async function fires(ctx) {
  await countries();
  const s = await snap('fires'),
    g = new Map();
  for (const r of s.data)
    if (r[3] >= 30) {
      const c = countryAt(r[0], r[1])?.n || 'At sea';
      const x = g.get(c) || g.set(c, { c, n: 0, p: 0, top: r }).get(c);
      x.n++;
      x.p += r[2];
      if (r[2] > x.top[2]) x.top = r;
    }
  const l = [...g.values()].sort((a, b) => b.p - a.p);
  return h(
    'div',
    { class: 'cols2' },
    h(
      'div',
      h('h3', `Fires by country, last 24 hours. Copy from ${ago(s.updated)}.`),
      table(
        [
          { t: 'Country', f: x => x.c },
          { t: 'Spots', n: 1, f: x => num(x.n) },
          { t: 'Heat', n: 1, f: x => num(x.p) + ' MW' },
        ],
        l,
        { max: 40, onpick: x => ctx.map.flyTo({ center: [x.top[1], x.top[0]], zoom: 6 }) },
      ),
    ),
    h(
      'div',
      h('h3', 'Most heat'),
      bars(
        l.map(x => [x.c, x.p]),
        { fmt: v => num(v) + ' MW' },
      ),
    ),
  );
}
async function air(ctx) {
  const { d, rows } = await layerRows('air');
  const g = new Map();
  for (const r of rows) {
    const c = r.raw[3];
    (g.get(c) || g.set(c, []).get(c)).push(r.raw[2]);
  }
  const med = a => a.sort((x, y) => x - y)[a.length >> 1],
    l = [...g]
      .filter(x => x[1].length >= 10)
      .map(([c, v]) => [regionName(c), med(v), null, v.length])
      .sort((a, b) => b[1] - a[1]);
  return h(
    'div',
    { class: 'col' },
    tiles([
      [num(d.n), 'sensors reporting'],
      [med(rows.map(r => r.raw[2])).toFixed(1), 'µg/m³, middle reading'],
      [num(rows.filter(r => r.raw[2] > 35).length), 'above 35 µg/m³'],
    ]),
    h(
      'div',
      { class: 'cols2' },
      h('div', h('h3', 'Dustiest countries (middle reading, 10 or more sensors)'), bars(l, { fmt: v => v.toFixed(1) })),
      h('div', h('h3', 'Cleanest'), bars(l.slice().reverse(), { fmt: v => v.toFixed(1), color: 'var(--c3)' })),
    ),
  );
}
async function drought() {
  const { d } = (await layerRows('drought').catch(() => ({ d: null }))) || {};
  const j = d || (await LAYERS.drought.load());
  return h(
    'div',
    h('p', { class: 'note' }, 'The newest US Drought Monitor map, from abnormally dry (D0) to exceptional drought (D4).'),
    h(
      'div',
      { class: 'row' },
      j.fc.features.map((f, i) =>
        h(
          'span',
          { class: 'row nowrap' },
          h('span', { class: 'dot', style: { background: f.properties.color } }),
          j.get(i).title,
        ),
      ),
    ),
    h('p', { class: 'fine' }, link('US Drought Monitor', 'https://droughtmonitor.unl.edu/')),
  );
}
/* ---------- government ---------- */
async function spending() {
  const q = input('Company or organisation, such as Palantir', pref('gov.q', 'Palantir')),
    out = h('div'),
    go = async () => {
      const v = q.value.trim();
      if (v.length < 3) return;
      put('gov.q', v);
      set(out, spinner());
      try {
        const y = new Date().getFullYear(),
          j = await get('https://api.usaspending.gov/api/v2/search/spending_by_award/', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              filters: {
                recipient_search_text: [v],
                award_type_codes: ['A', 'B', 'C', 'D'],
                time_period: [{ start_date: `${y - 3}-01-01`, end_date: `${y}-12-31` }],
              },
              fields: [
                'Award ID',
                'Recipient Name',
                'Award Amount',
                'Description',
                'Awarding Agency',
                'Start Date',
                'generated_internal_id',
              ],
              sort: 'Award Amount',
              order: 'desc',
              limit: 50,
              page: 1,
            }),
            src: 'USAspending',
            ttl: 36e5,
            timeout: 40000,
          }),
          r = j.results;
        set(
          out,
          r.length
            ? [
                h(
                  'p',
                  { class: 'note' },
                  `The ${r.length} largest contracts active in the last three years, ${usd(r.reduce((s, x) => s + x['Award Amount'], 0))} together.`,
                ),
                h(
                  'div',
                  { class: 'cols2' },
                  h(
                    'div',
                    h('h3', 'Who pays'),
                    bars(
                      [
                        ...r.reduce(
                          (m, x) => m.set(x['Awarding Agency'], (m.get(x['Awarding Agency']) || 0) + x['Award Amount']),
                          new Map(),
                        ),
                      ].sort((a, b) => b[1] - a[1]),
                      { fmt: usd },
                    ),
                  ),
                  table(
                    [
                      { t: 'Paid to', f: x => x['Recipient Name'] },
                      { t: 'Amount', n: 1, f: x => usd(x['Award Amount']) },
                      { t: 'For', f: x => x.Description?.slice(0, 130) },
                      { t: 'Since', f: x => day(x['Start Date']) },
                      {
                        t: '',
                        f: x => link('Open', 'https://www.usaspending.gov/award/' + encodeURIComponent(x.generated_internal_id)),
                      },
                    ],
                    r,
                  ),
                ),
              ]
            : h('p', { class: 'note' }, 'No contracts under that name.'),
        );
      } catch (e) {
        set(out, h('p', { class: 'err' }, e.message));
      }
    };
  go();
  return h(
    'div',
    { class: 'col' },
    form(
      go,
      h('div', { style: { flex: '0 1 340px' } }, q),
      btn('Search contracts', null, 'hot', { type: 'submit' }),
      h('span', { class: 'fine' }, 'USAspending'),
    ),
    out,
  );
}
async function notices() {
  const q = input('Word or subject', pref('fr.q', 'surveillance')),
    out = h('div'),
    go = async () => {
      const v = q.value.trim();
      put('fr.q', v);
      set(out, spinner());
      try {
        const j = await get(
          'https://www.federalregister.gov/api/v1/documents.json?per_page=40&order=newest&conditions[term]=' +
            encodeURIComponent(v),
          { src: 'Federal Register', ttl: 18e5 },
        );
        set(
          out,
          h('p', { class: 'note' }, `${num(j.count)} documents, newest first.`),
          table(
            [
              { t: 'Date', f: x => day(x.publication_date) },
              { t: 'Type', f: x => x.type },
              { t: 'Title', f: x => h('div', link(x.title, x.html_url), h('div', { class: 'fine' }, x.abstract?.slice(0, 200))) },
              { t: 'Agency', f: x => x.agencies.map(a => a.name || a.raw_name).join(', ') },
            ],
            j.results || [],
          ),
        );
      } catch (e) {
        set(out, h('p', { class: 'err' }, e.message));
      }
    };
  go();
  return h(
    'div',
    { class: 'col' },
    form(
      go,
      h('div', { style: { flex: '0 1 340px' } }, q),
      btn('Search notices', null, 'hot', { type: 'submit' }),
      h('span', { class: 'fine' }, 'Federal Register'),
    ),
    out,
  );
}
/* ---------- humanitarian ---------- */
async function outbreaks() {
  await LAYERS.who.load();
  const since = new Date(Date.now() - 365 * 864e5).toISOString(),
    j = await get(
      `https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDate%20desc&$top=80&$filter=PublicationDate%20gt%20${since}&$select=Title,PublicationDate,ItemDefaultUrl,Summary,DonId`,
      { src: 'WHO', ttl: 36e5 },
    );
  return table(
    [
      { t: 'Date', f: x => day(x.PublicationDate) },
      {
        t: 'Notice',
        f: x =>
          h(
            'div',
            link(x.Title, 'https://www.who.int/emergencies/disease-outbreak-news/item' + x.ItemDefaultUrl),
            h('div', { class: 'fine' }, (x.Summary || '').replace(/<[^>]+>/g, ' ').slice(0, 260)),
          ),
      },
    ],
    j.value,
  );
}
async function appeals() {
  const d = await LAYERS.ifrc.load(),
    r = d.rows.flatMap(x => x[1]).sort((a, b) => +b.amount_requested - +a.amount_requested);
  return h(
    'div',
    { class: 'col' },
    tiles([
      [num(r.length), 'open appeals'],
      [big(r.reduce((s, x) => s + +x.amount_requested, 0)), 'CHF asked for'],
      [big(r.reduce((s, x) => s + +x.amount_funded, 0)), 'CHF received'],
      [big(r.reduce((s, x) => s + (+x.num_beneficiaries || 0), 0)), 'people to reach'],
    ]),
    table(
      [
        { t: 'Appeal', f: x => x.name },
        { t: 'Country', f: x => x.country?.name },
        { t: 'Asked for', n: 1, f: x => big(+x.amount_requested) },
        {
          t: 'Funded',
          n: 1,
          f: x => (+x.amount_requested ? Math.round((x.amount_funded / x.amount_requested) * 100) + '%' : ''),
        },
        { t: 'Until', f: x => day(x.end_date) },
      ],
      r,
    ),
  );
}
async function refugees() {
  const { MEASURES } = await import('./layers.js'),
    m = await byCode(),
    [o, a] = await Promise.all(['refo', 'refa'].map(i => MEASURES.find(x => x.id === i).load())),
    l = x => [...x].map(([c, n]) => [m.get(c)?.n || c, n]).sort((p, q) => q[1] - p[1]);
  return h(
    'div',
    { class: 'cols2' },
    h('div', h('h3', 'Where refugees come from'), bars(l(o), { fmt: big })),
    h('div', h('h3', 'Where they live now'), bars(l(a), { fmt: big, color: 'var(--c3)' })),
    h('p', { class: 'fine' }, 'UNHCR, latest year with figures. Does not include people displaced inside their own country.'),
  );
}
async function plans() {
  const d = await LAYERS.hpc.load(),
    r = d.rows.flatMap(x => x[1]);
  return h(
    'div',
    { class: 'col' },
    h('h3', 'What the UN asks for this year, by plan'),
    bars(
      r.map(x => [x.planVersion.shortName || x.planVersion.name, x.revisedRequirements]).sort((a, b) => b[1] - a[1]),
      { fmt: usd, max: 25 },
    ),
    h('p', { class: 'fine' }, link('OCHA Financial Tracking Service', 'https://fts.unocha.org/')),
  );
}

export const BOARDS = {
  surveillance: board('Surveillance', [
    ['route', 'Plan a route', route],
    ['flocked', 'Have I been flocked', flocked],
    ['agencies', 'Police forces', agencies],
    ['makers', 'Who makes them', makers],
  ]),
  internet: board('Internet', [
    ['outages', 'Outages', outages],
    ['censorship', 'Censorship', censorship],
    ['networks', 'Networks', networks],
    ['online', 'Who is online', online],
    ['devices', 'Devices', devices],
  ]),
  earth: board('Earth', [
    ['quakes', 'Earthquakes', quakes],
    ['space', 'Space weather', spaceWx],
    ['launches', 'Launches', launches],
  ]),
  economy: board('Economy', [
    ['shipping', 'Shipping', shipping],
    ['money', 'Money', money],
    ['profile', 'One country', profile],
  ]),
  environment: board('Environment', [
    ['fires', 'Fires', fires],
    ['air', 'Air', air],
    ['drought', 'Drought', drought],
  ]),
  government: board('Government', [
    ['spending', 'US contracts', spending],
    ['notices', 'US notices', notices],
  ]),
  humanitarian: board('Humanitarian', [
    ['outbreaks', 'Outbreaks', outbreaks],
    ['appeals', 'Red Cross appeals', appeals],
    ['refugees', 'Refugees', refugees],
    ['plans', 'UN aid plans', plans],
  ]),
};
