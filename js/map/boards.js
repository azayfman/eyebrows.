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
  fold,
  toDate,
} from '../core/dom.js';
import { keepBtn } from '../core/keep.js';
import { get, snap } from '../core/net.js';
import { get as pref, put } from '../core/store.js';
import { lineChart, bars, tiles, countBy } from '../core/charts.js';
import { dist, spot } from '../core/units.js';
import { borders, countries, countryAt, byCode, commonName, STATES } from '../core/geo.js';
import {
  FLED,
  LAYERS,
  MEASURES,
  SIGNALS,
  aidPlans,
  each,
  ioda,
  looked,
  makersOf,
  newestFirst,
  openAppeals,
  outageDrops,
  outbreakNotices,
  paidShare,
  unreadWords,
} from './layers.js';
import { launchSort, launchState, launchTime } from './launch.js';
import { countNames, maker, runKey } from './names.js';
import {
  LONGEST,
  SIZE,
  WITNESSES,
  lasted,
  leftOut,
  listed,
  losses,
  ofOne,
  percent,
  sizeName,
  sizeStep,
  weakName,
} from './outages.js';
import { routePlanner } from './route.js';
import { forCase, stamp } from './send.js';
import { wall } from './wall.js';
import { kp } from './glow.js';

/* What went wrong, in words for a reader. A fault inside the code is one the reader can do nothing with, so it stays in the console. */
const plain = e => {
  if (!/^(Type|Reference|Range|Syntax)Error$/.test(e.name)) return e.message;
  console.warn(e);
  return 'The answer came in a form this page does not understand. The source may have changed.';
};
const failed = (e, again) => h('div', h('p', { class: 'err' }, plain(e)), again && btn('Try again', again, 'sm'));
/**
 * A place on a board whose content comes later. fill(work) shows a spinner and then what work() gives.
 * Only the newest call may write, so a slow old answer never replaces a newer one, and an error comes with a way to try again.
 */
function slot() {
  const el = h('div');
  let run = 0;
  const fill = async (work, words) => {
    const me = ++run;
    set(el, spinner(words));
    try {
      const v = await work();
      if (me === run) set(el, v);
    } catch (e) {
      if (me === run)
        set(
          el,
          failed(e, () => fill(work, words)),
        );
    }
  };
  return { el, fill };
}
/** One of several answers: what f makes of it, or a line that says it did not come. Never an empty spot. */
const part = (p, name, f) => (p.reason ? h('p', { class: 'err' }, `${name} did not load: ${plain(p.reason)}`) : f(p.value));

/* The same small button in every row, and on a phone every row is a card. keep(row) gives what js/core/keep.js puts into a case. */
const list = (cols, rows, { keep, ...o } = {}) =>
  table(
    [
      ...cols.filter(Boolean),
      keep && {
        t: 'Case',
        f: (r, i) =>
          keepBtn(() => keep(r, i), {
            label: 'Save',
            cls: 'sm ghost',
            a: { title: 'Save to case', 'aria-label': 'Save to case' },
          }),
      },
    ].filter(Boolean),
    rows,
    { cards: true, ...o },
  );
/* A thing of a layer, as the map itself would save it. */
const thing = r => forCase(r, Number.isFinite(r.lat) && Number.isFinite(r.lon) ? [r.lon, r.lat] : undefined);
/* A day in a column, which stays in one line. */
const date = t => day(t) && h('span', { class: 'oneline' }, day(t));
/* The facts that are there, in words. */
const known = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '' && v !== false));
/* The name of a company, a website or a network: a press looks it up. */
const look = async (tab, kind, text) => {
    location.hash = '#/investigate/' + tab;
    (await import('../inv/desk.js')).ask(tab, kind, text);
  },
  lookup = (tab, kind, text, words = text) =>
    text &&
    h('button', { type: 'button', class: 'aslink', title: 'Look up ' + text, onclick: () => look(tab, kind, text) }, words);
const company = name => lookup('corporate', 'org', name);

/* A board is a panel with tabs under the map. Each tab returns DOM, maybe later. On a phone it covers the map, except for a tab with
   true as its fourth part, which shows something on the map at the same time. */
function board(title, pages) {
  return ctx => {
    const body = slot(),
      first = pages.find(x => x[0] === ctx.tab)?.[0] || pref('tab.' + title, pages[0][0]);
    let now;
    const open = (id, arg) => {
      put('tab.' + title, (now = id));
      ctx.tall(!pages.find(x => x[0] === id)?.[3]);
      body.fill(() => (pages.find(x => x[0] === id) || pages[0])[2](ctx, arg));
    };
    const fb = btn(
      'Full screen',
      () => {
        fb.textContent = ctx.full() ? 'Leave full screen' : 'Full screen';
      },
      'sm ghost fullbtn',
    );
    const p = panel(title, body.el, { hide: false, actions: [fb, btn('Hide board', ctx.hide, 'sm ghost')] });
    const t = tabs(
      pages.map(x => [x[0], x[1]]),
      first,
      id => open(id),
      { of: body.el },
    );
    p.insertBefore(t, p.body);
    open(first, ctx.arg);
    addEventListener('hb:units', () => now === 'quakes' && open(now), { signal: ctx.signal });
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
  const l = (await countries()).filter(c => /^[A-Z]{2}$/.test(c.a2)).sort((a, b) => commonName(a).localeCompare(commonName(b)));
  return h(
    'select',
    { style: { width: 'auto', maxWidth: '220px' }, 'aria-label': 'Country', onchange: e => on(e.target.value) },
    l.map(c => h('option', { value: c.a2, selected: c.a2 === val }, commonName(c))),
  );
}
const layerRows = async id => {
  const d = await LAYERS[id].load();
  return {
    d,
    rows: Array.from({ length: d.n }, (_, i) => ({
      layer: d.source,
      zoomTo: LAYERS[id].zoomTo,
      ...d.get(i),
      lat: d.lat[i],
      lon: d.lon[i],
      raw: d.rows[i],
    })),
  };
};
/* Shows one thing and moves the map there. Something without a place still opens its details. */
const fly = (ctx, x, z = 6) => {
  const at = Number.isFinite(x.lat) && Number.isFinite(x.lon) ? [x.lon, x.lat] : null;
  if (at) ctx.go(at, z);
  else ctx.full(false);
  ctx.S.select(x, at || undefined);
};

/* ---------- surveillance ---------- */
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
    vendor = data.vendor.map(maker),
    // states are kept as two letters, people type the name
    text = data.rows.map(x => fold(`${x[1]} ${x[2]} ${x[3]} ${STATES[x[3]] || ''} ${data.vendor[x[6]]} ${vendor[x[6]]}`)),
    out = h('div'),
    item = x => ({
      title: x[1],
      sub: data.tech[x[0]],
      text: x[7],
      facts: [
        ['Technology', data.tech[x[0]]],
        ['Vendor', vendor[x[6]]],
        ['Place', `${x[2]}, ${STATES[x[3]] || x[3]}`],
        ['Position', x[4] == null ? 'Not known' : 'Middle of the town or county, not the device'],
      ],
      lat: x[4],
      lon: x[5],
      links: [['Source', x[8]]],
      send: ['org', x[1]],
      source: 'EFF Atlas of Surveillance',
      zoomTo: 11, // in the town or county it belongs to
    });
  const go = () => {
    const s = fold(q.value);
    put('agq', q.value.trim());
    const r = data.rows.filter((x, i) => (t.value === '' || x[0] === +t.value) && (!s || text[i].includes(s)));
    set(
      out,
      h('p', { class: 'note' }, plural(r.length, 'record')),
      list(
        [
          { t: 'Agency', f: x => x[1], sort: x => x[1] },
          { t: 'Place', f: x => `${x[2]}, ${x[3]}`, sort: x => x[3] + x[2] },
          { t: 'Technology', f: x => data.tech[x[0]] },
          { t: 'Vendor', f: x => company(vendor[x[6]]), sort: x => vendor[x[6]] },
          { t: 'What is known', f: x => x[7] },
          { t: '', f: x => link('Source', x[8]) },
        ],
        r,
        {
          max: 150,
          onpick: x => fly(ctx, item(x), 10),
          keep: x => thing(item(x)),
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
  const s = await snap('alpr'),
    { data } = s,
    brand = makersOf(data),
    us = data.rows.filter(r => r[0] > 24 && r[0] < 50 && r[1] > -125 && r[1] < -66).length,
    runs = countNames(data.rows, r => data.op[r[4]], '', runKey);
  return h(
    'div',
    { class: 'col' },
    tiles(
      [
        [num(data.rows.length), 'plate readers mapped'],
        [num(us), 'in the lower 48 US states'],
        [num(runs.reduce((n, r) => n + r[1], 0)), 'with a known operator'],
        data.planned && [num(data.planned.length), 'marked as planned'],
        data.gone && [num(data.gone.length), 'marked as removed'],
      ].filter(Boolean),
    ),
    h(
      'div',
      { class: 'cols2' },
      h('div', h('h3', 'Who makes them'), bars(countNames(data.rows, r => brand[r[3]], 'Not recorded'))),
      h('div', h('h3', 'Who runs the most'), bars(runs)),
    ),
    h(
      'p',
      { class: 'fine' },
      `Mapped by volunteers in OpenStreetMap. Copy from ${ago(s.updated)}${s.asOf ? `, with changes up to ${day(s.asOf)}` : ''}.`,
    ),
  );
}
/* ---------- internet ---------- */
async function outages(ctx, arg) {
  const st = { cc: arg || pref('ioda.cc', 'IR'), span: pref('ioda.span', 7) },
    out = slot();
  const go = () => {
    put('ioda.cc', st.cc);
    put('ioda.span', st.span);
    return out.fill(() => read(st.cc, st.span), 'Reading the measurements…');
  };
  const read = async (cc, days) => {
    const now = Math.floor(Date.now() / 6e5) * 600,
      // over a long time each point is the average of a day, so it starts with a whole one
      from = (days > 7 ? Math.floor(now / 86400) * 86400 : now) - days * 86400,
      back = Math.max(days, 90),
      o = { timeout: 50000 },
      most = 92 * 86400, // IODA gives the signals of less than 100 days in one answer
      starts = Array.from({ length: Math.ceil((now - from) / most) }, (_, i) => from + i * most);
    const all = outageDrops(days),
      others = all.then(
        x => x.rows,
        () => [],
      );
    const [sig, ev, sum] = await Promise.allSettled([
      Promise.all(
        starts.map(a =>
          ioda(
            `signals/raw/country/${cc}?from=${a}&until=${Math.min(a + most, now)}&maxPoints=${Math.ceil(400 / starts.length)}`,
            o,
          ),
        ),
      ),
      // the others are asked about as well, because only they show which drops are a fault of the measuring
      ioda(
        `outages/events?entityType=country&entityCode=${[...new Set([cc, ...WITNESSES])]}&from=${now - back * 86400}&until=${now}&limit=5000`,
        o,
      ).then(async v => {
        const { own, left } = ofOne(cc, v.data || [], await others);
        return { ...listed(await looked(own, now)), left };
      }),
      all,
    ]);
    if (sig.reason && ev.reason && sum.reason) throw sig.reason;
    const span = sum.value ? Math.round((sum.value.until - sum.value.from) / 86400) : 28,
      N = { bgp: 'var(--c1)', 'ping-slash24': 'var(--c2)', 'merit-nt': 'var(--c3)', gtr: '#e3c34d' };
    const parts = (sig.value || []).flatMap(x => x.data.flat()),
      series = Object.keys(N)
        .map(id => {
          const at = new Map(); // where two answers meet, the later one has the whole of that day
          for (const s of parts)
            if (s.datasource === id)
              s.values.forEach((v, i) => {
                const t = s.from + i * s.step;
                // the average of a day that has only begun says more about the hour than about the day
                if (t + s.step <= now) at.set(t * 1e3, v);
              });
          const top = Math.max(0, ...at.values()) || 1;
          return { name: SIGNALS[id], color: N[id], points: [...at].map(([t, v]) => [t, v == null ? null : (v / top) * 100]) };
        })
        .filter(s => s.points.length);
    return [
      h('h3', 'Independent signals, as a share of their highest value'),
      part(sig, 'The signals', () =>
        series.length
          ? lineChart({ series, fmt: v => v.toFixed(0) + '%', height: 170, label: 'Internet signals' })
          : h('p', { class: 'note' }, 'No signals are measured for this country.'),
      ),
      h(
        'div',
        { class: 'cols2' },
        h(
          'div',
          h('h3', `Past drops here, last ${back === 365 ? 'year' : back + ' days'}, largest first`),
          part(ev, 'The list of past drops', ({ drops, usual, unread, left }) => [
            drops.length
              ? list(
                  [
                    { t: 'Started', f: x => when(x.start * 1e3), sort: x => x.start },
                    {
                      t: 'Lasted',
                      f: x => (x.duration >= LONGEST ? 'Two weeks or more' : lasted(x.duration)),
                      sort: x => x.duration,
                    },
                    { t: 'Seen in', f: x => SIGNALS[x.datasource] || x.datasource },
                    { t: 'Fell by up to', n: 1, f: x => percent(x.deep), sort: x => x.deep },
                    { t: 'Size', f: x => weakName(x) || sizeName(x), sort: x => (weakName(x) ? -1 : sizeStep(x)) },
                  ],
                  drops,
                  {
                    max: 25,
                    keep: x => ({
                      kind: 'event',
                      label: `Internet drop in ${regionName(cc)}, ${day(x.start * 1e3)}`,
                      at: x.start * 1e3,
                      facts: known({
                        Country: regionName(cc),
                        Started: stamp(x.start * 1e3),
                        Lasted: x.duration >= LONGEST ? 'Two weeks or more' : lasted(x.duration),
                        'Seen in': SIGNALS[x.datasource] || x.datasource,
                        'Fell by up to': percent(x.deep),
                        Size: weakName(x) || sizeName(x),
                      }),
                      url: `https://ioda.inetintel.cc.gatech.edu/country/${cc}`,
                      from: 'IODA, Georgia Tech',
                    }),
                  },
                )
              : h('p', { class: 'note' }, `No drops of its own recorded in the last ${back === 365 ? 'year' : back + ' days'}.`),
            left > 0 &&
              h(
                'p',
                { class: 'fine' },
                `Left out: ${plural(left, 'drop')} that many countries had at the same moment. Then the fault is with the measuring.`,
              ),
            usual > 0 &&
              h('p', { class: 'fine' }, `Also left out: ${plural(usual, 'drop')} no deeper than this signal often falls anyway.`),
            unread > 0 &&
              h(
                'p',
                { class: 'fine' },
                `${plural(unread, 'more drop')} could not be checked: the signal did not load, or has no values from those days.`,
              ),
          ]),
        ),
        h(
          'div',
          h('h3', `Biggest drops anywhere, last ${days === 1 ? '24 hours' : `${Math.min(days, span)} days`}`),
          part(sum, 'The list of countries', ({ rows, until }) => {
            const { lands, shared, unread } = losses(rows, until - Math.min(days, span) * 86400, until),
              sure = lands.filter(x => !x.weak),
              weak = lands.filter(x => x.weak && x.drops[0].deep >= 20).map(x => regionName(x.cc));
            return [
              days > span && h('p', { class: 'fine' }, `IODA lists all countries together for no more than ${span} days.`),
              bars(
                sure.map(x => [regionName(x.cc), sizeStep(x.drops[0]), null, x.cc, x.drops[0]]),
                {
                  fmt: (_, [, , , , x]) => `${sizeName(x)}, ${percent(x.deep)}, ${lasted(x.secs)}`,
                  len: v => (v + 1) / 4,
                  onpick: r => {
                    st.cc = r[3];
                    sel.value = r[3];
                    go();
                  },
                },
              ),
              h('p', { class: 'fine' }, `The largest drop of each country, and how long it lasted in this period. ${SIZE}`),
              shared && h('p', { class: 'fine' }, leftOut(shared, when) + '.'),
              weak.length > 0 &&
                h(
                  'p',
                  { class: 'fine' },
                  `Only in Google or background traffic, which often falls without an outage, for example on a holiday: ${weak.join(', ')}.`,
                ),
              unread.length > 0 && h('p', { class: 'fine' }, unreadWords(unread) + '.'),
            ];
          }),
        ),
      ),
    ];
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
    out.el,
  );
}
async function censorship() {
  const s = await snap('ooni'),
    cases = newestFirst(s.data),
    out = h('div'),
    q = input('Country, app or site', ''),
    go = () => {
      const t = fold(q.value),
        r = cases.filter(x => !t || fold([x.t, x.d, ...x.tags, ...x.cc.map(regionName)].join(' ')).includes(t));
      set(
        out,
        list(
          [
            { t: 'Started', f: x => date(x.s), sort: x => x.s },
            { t: 'Where', f: x => x.cc.map(regionName).join(', ') },
            { t: 'What happened', head: true, f: x => h('div', h('b', x.t), h('div', { class: 'fine' }, x.d)) },
            {
              t: 'Ended',
              f: x => (x.e ? date(x.e) : h('span', { class: 'tag' }, 'No end given')),
              sort: x => x.e || '',
            },
            { t: '', f: x => link('Report', 'https://explorer.ooni.org/findings/' + (x.slug || x.id)) },
          ],
          r,
          {
            keep: x => ({
              kind: 'event',
              label: x.t,
              at: x.s,
              facts: known({
                Countries: x.cc.map(regionName).join(', '),
                Started: stamp(x.s),
                Ended: stamp(x.e) || 'No end given',
              }),
              url: 'https://explorer.ooni.org/findings/' + (x.slug || x.id),
              from: 'OONI',
              note: x.d,
            }),
          },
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
      h('span', { class: 'fine' }, `Cases written up by OONI. Copy from ${ago(s.updated)}.`),
    ),
    h(
      'p',
      { class: 'note' },
      cases[0]?.s && `The newest case began on ${day(cases[0].s)}. `,
      'OONI often writes a case up weeks after it began, so recent blocking may be missing. A case without an end may be over.',
    ),
    out,
  );
}
/** How many addresses a list of IPv4 blocks covers. Networks announce blocks inside their own larger blocks, and those count once. */
export function v4size(blocks) {
  const l = blocks
    .map(x => {
      const [ip, bits] = x.split('/'),
        from = ip.split('.').reduce((v, p) => v * 256 + +p, 0);
      return [from, from + 2 ** (32 - bits)];
    })
    .sort((a, b) => a[0] - b[0]);
  let n = 0,
    end = 0;
  for (const [a, b] of l) {
    n += Math.max(0, b - Math.max(a, end));
    end = Math.max(end, b);
  }
  return n;
}
/* RIPE lists a network twice when it stands on one side in some routes and the side is not clear in others: one line for each. */
export function neighbours(links) {
  const m = new Map();
  for (const x of links) {
    const e = m.get(x.asn) || m.set(x.asn, { asn: x.asn, power: 0, left: 0, right: 0 }).get(x.asn);
    e.power += x.power;
    if (x.type in e) e[x.type] += x.power;
  }
  return [...m.values()]
    .map(e => ({ ...e, type: e.left > e.right ? 'left' : e.right ? 'right' : '' }))
    .sort((a, b) => b.power - a.power);
}
async function networks() {
  const q = input('Network number, address or name: AS13335, 1.1.1.1 or Cloudflare', pref('netq', 'AS13335')),
    out = slot(),
    ask = (what, v) =>
      get(`https://stat.ripe.net/data/${what}/data.json?resource=${encodeURIComponent(v)}`, { src: 'RIPEstat', ttl: 36e5 }).then(
        j => j.data,
      ),
    go = v => {
      if (v) q.value = v;
      put('netq', q.value.trim());
      return out.fill(() => find(q.value.trim()));
    },
    net = (as, name, more) => ({
      kind: 'asn',
      label: as,
      facts: known({ Name: name, ...more }),
      url: 'https://stat.ripe.net/' + as,
      from: 'RIPEstat',
    });
  async function find(v) {
    if (!v) throw new Error('Type a network number, an address or a name first.');
    if (/^(as)?\s*\d+$/i.test(v)) return show('AS' + v.replace(/\D/g, ''));
    if (/^[\d.]+(\/\d+)?$|:/.test(v)) {
      const n = await ask('network-info', v);
      if (!n.asns?.length) throw new Error('No network announces that address.');
      return show('AS' + n.asns[0]);
    }
    const l = (await ask('searchcomplete', v)).categories.flatMap(c => c.suggestions || []).filter(x => /^AS\d+$/.test(x.value));
    if (!l.length) throw new Error(`No network with “${v}” in its name was found. Try a shorter name, or its AS number.`);
    if (l.length === 1) return show(l[0].value);
    return [
      h('p', { class: 'note' }, `${plural(l.length, 'network')} with that name. Choose one.`),
      list(
        [
          { t: 'Number', f: x => x.value },
          { t: 'Name', f: x => x.description || x.label },
        ],
        l,
        { onpick: x => go(x.value), keep: x => net(x.value, x.description || x.label) },
      ),
    ];
  }
  async function show(as) {
    const [a, p, n] = await Promise.all([ask('as-overview', as), ask('announced-prefixes', as), ask('asn-neighbours', as)]),
      near = neighbours(n.neighbours),
      // the numbers say nothing to most people. Without the names the list still stands
      holders = near.length ? await ask('as-names', near.slice(0, 100).map(x => 'AS' + x.asn).join()).then(j => j.names || {}, () => ({})) : {}, // prettier-ignore
      side = { left: 'Usually a provider or a peer', right: 'Usually a customer' },
      pre = p.prefixes.map(x => x.prefix),
      v4 = pre.filter(x => !x.includes(':'));
    return [
      h('h3', { style: { color: 'var(--text)', fontSize: '17px' } }, `${as}  ${a.holder || 'No holder on record'}`),
      tiles([
        [num(v4.length), 'IPv4 blocks'],
        [num(pre.length - v4.length), 'IPv6 blocks'],
        [big(v4size(v4)), 'IPv4 addresses'],
        [num(near.length), 'direct neighbours'],
      ]),
      h(
        'div',
        { class: 'row', style: { margin: '8px 0' } },
        keepBtn(() => net(as, a.holder, { 'IPv4 blocks': num(v4.length), 'IPv6 blocks': num(pre.length - v4.length), 'Direct neighbours': num(near.length) })), // prettier-ignore
        btn('Look it up', () => look('network', 'asn', as), 'sm'),
      ),
      h(
        'div',
        { class: 'cols2' },
        h(
          'div',
          h('h3', 'Strongest neighbours'),
          list(
            [
              {
                t: 'Network',
                f: x => [
                  btn('AS' + x.asn, () => go('AS' + x.asn), 'sm ghost'),
                  holders[x.asn] && h('div', { class: 'fine' }, holders[x.asn]),
                ],
              },
              { t: 'Side', f: x => side[x.type] || 'Not clear' },
              { t: 'Seen on routes', n: 1, f: x => num(x.power) },
            ],
            near,
            { max: 12, keep: x => net('AS' + x.asn, holders[x.asn], { [`Side of ${as}`]: side[x.type] || 'Not clear' }) },
          ),
        ),
        h(
          'div',
          h('h3', 'Address blocks'),
          h('p', { class: 'mono', style: { maxHeight: '220px', overflow: 'auto' } }, pre.slice(0, 300).join('  ')),
          pre.length > 300 && h('p', { class: 'fine' }, `The first 300 of ${num(pre.length)}.`),
        ),
      ),
    ];
  }
  go();
  return h(
    'div',
    { class: 'col' },
    form(
      () => go(),
      h('div', { style: { flex: '0 1 420px' } }, q),
      btn('Look up', null, 'hot', { type: 'submit' }),
      h('span', { class: 'fine' }, 'RIPEstat'),
    ),
    out.el,
  );
}
const cut = (t, n) => (t?.length > n ? t.slice(0, n).trimEnd() + '…' : t || '');
/* A country's history of one World Bank measure, oldest first. */
const history = (c, id) =>
  get(`https://api.worldbank.org/v2/country/${c}/indicator/${id}?format=json&per_page=40`, {
    src: 'World Bank',
    ttl: 864e5,
  }).then(j => (j[1] || []).filter(x => x.value != null).reverse());
async function online() {
  const cc = pref('on.cc', 'US'),
    out = slot(),
    read = async c => {
      const [u, m, b, r] = await Promise.allSettled([
          history(c, 'IT.NET.USER.ZS'),
          history(c, 'IT.CEL.SETS.P2'),
          history(c, 'IT.NET.BBND.P2'),
          get('https://stat.ripe.net/data/country-resource-stats/data.json?resource=' + c.toLowerCase(), {
            src: 'RIPEstat',
            ttl: 864e5,
          }).then(j => j.data.stats.at(-1)),
        ]),
        // a figure that did not arrive is not the same as one nobody has
        tile = (p, words, f) => {
          const x = Array.isArray(p.value) ? p.value.at(-1) : p.value;
          return p.reason
            ? ['?', `${words}: did not load`]
            : x
              ? [f(x), x.date ? `${words} (${x.date})` : words]
              : ['–', `${words}: no figure`];
        };
      if ([u, m, b, r].every(p => p.reason)) throw u.reason;
      return [
        tiles([
          tile(u, 'of people online', x => x.value.toFixed(0) + '%'),
          tile(m, 'mobile contracts per 100 people', x => x.value.toFixed(0)),
          tile(b, 'fixed broadband lines per 100 people', x => x.value.toFixed(0)),
          tile(r, 'networks on the internet', x => num(x.asns_ris)),
          tile(r, 'IPv4 blocks announced', x => big(x.v4_prefixes_ris)),
        ]),
        h('h3', 'Share of people online'),
        part(u, 'The history', v =>
          v.length
            ? lineChart({
                series: [{ name: 'People online', color: 'var(--c1)', points: v.map(x => [Date.UTC(x.date, 6), x.value]) }],
                fmt: x => x.toFixed(0) + '%',
              })
            : h('p', { class: 'note' }, 'No history for this country.'),
        ),
      ];
    },
    go = c => {
      put('on.cc', c);
      return out.fill(() => read(c));
    };
  go(cc);
  return h(
    'div',
    { class: 'col' },
    h('div', { class: 'row' }, await countrySelect(cc, go), h('span', { class: 'fine' }, 'World Bank and RIPEstat')),
    out.el,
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
    place: [g.city, g.country].filter(Boolean).join(', ') || (w.reason ? 'Did not load' : ''),
    at: Date.now(),
  };
}
async function devices(ctx) {
  const box = slot(),
    sub = { search, weak, ports, watch },
    show = (id, a) => box.fill(async () => sub[id](a)),
    address = d => ({
      kind: 'ip',
      label: d.ip,
      facts: known({
        'Open ports': d.ports?.join(', ') || 'None seen',
        Names: d.names?.join(', '),
        Network: d.asn && `AS${d.asn} ${d.org}`,
        Area: d.place,
        'Possible weaknesses': d.cves?.join(', '),
        'Checked at': stamp(d.at),
        Change: d.diff,
      }),
      url: 'https://internetdb.shodan.io/' + d.ip,
      from: 'Shodan InternetDB',
    }),
    t = tabs(
      [
        ['search', 'Search'],
        ['weak', 'Security flaws'],
        ['ports', 'Ports'],
        ['watch', 'Watching'],
      ],
      'search',
      id => show(id),
      { of: box.el },
    );
  show('search');
  function search() {
    const q = input('ip:8.8.8.8, an address or a domain', ''),
      out = slot();
    const go = v => {
      v = (v || q.value).trim().replace(/^ip:\s*/i, '');
      if (!v) return;
      q.value = 'ip:' + v;
      return out.fill(async () => {
        if (!/^[\d.]+$|:/.test(v)) {
          const j = await get('https://dns.google/resolve?type=A&name=' + encodeURIComponent(v), { src: 'Google Public DNS' });
          v = j.Answer?.find(a => a.type === 1)?.data;
          if (!v) throw new Error('That name has no address.');
        }
        const d = await device(v),
          before = pref('devices', []).filter(x => x.ip !== v);
        if (d.lat) {
          before.unshift({ ip: v, lat: d.lat, lon: d.lon, org: d.org, ports: d.ports, at: Date.now() });
          put('devices', before.slice(0, 200));
          if (ctx.S.on.has('devices')) ctx.S.redraw('devices');
        }
        return [
          h('h3', { style: { color: 'var(--text)', fontSize: '17px' } }, v),
          facts([
            ['Network', d.asn && lookup('network', 'asn', 'AS' + d.asn, `AS${d.asn} ${d.org}`)],
            ['Area', d.place],
            [
              'Names',
              d.names.length > 0 &&
                h(
                  'div',
                  { class: 'row' },
                  d.names.map(n => lookup('network', 'domain', n)),
                ),
            ],
            ['Labels', d.tags.join(', ')],
            ['Software', d.cpes.join(', ')],
          ]),
          d.ports.length
            ? list(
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
            h('h3', plural(d.cves.length, 'possible security flaw', 'possible security flaws')),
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
            keepBtn(() => address(d)),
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
                  ctx.go([d.lon, d.lat], 8);
                },
                'sm',
              ),
          ),
        ];
      }, 'Checking…');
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
          () =>
            out.fill(async () => {
              const w = await get('https://ipwho.is/', { src: 'ipwho.is' });
              setTimeout(() => go(w.ip));
              return spinner('Checking…');
            }),
          'sm',
        ),
        btn('Google’s name server', () => go('8.8.8.8'), 'sm'),
        btn('Shodan’s test machine', () => go('scanme.shodan.io'), 'sm'),
      ),
      out.el,
      h(
        'p',
        { class: 'fine' },
        'Reads what Shodan already recorded (InternetDB, refreshed weekly). This page never touches the device itself.',
      ),
    );
  }
  function weak(c) {
    const q = input('CVE number, or a product such as Fortinet', c || ''),
      out = slot(),
      attacked = () =>
        get('https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json', {
          src: 'CISA known exploited list',
          ttl: 36e5,
        }).then(j => j.vulnerabilities);
    const weakness = (id, more) => ({
      kind: 'cve',
      label: id,
      facts: known(more),
      url: 'https://www.cve.org/CVERecord?id=' + id,
      from: 'CISA known exploited list',
    });
    async function one(id) {
      const [a, e, l] = await Promise.allSettled([
        get('https://cveawg.mitre.org/api/cve/' + id, { src: 'CVE list (MITRE)', ttl: 36e5 }),
        get('https://api.first.org/data/v1/epss?cve=' + id, { src: 'EPSS (FIRST)', ttl: 36e5 }),
        attacked(),
      ]);
      if (a.reason) throw a.reason.status === 404 ? new Error(`There is no record with the number ${id}.`) : a.reason;
      const n = a.value.containers.cna,
        k = l.value?.find(x => x.cveID === id),
        m = [n, ...(a.value.containers.adp || [])]
          .flatMap(x => x.metrics || [])
          .map(x => x.cvssV4_0 || x.cvssV3_1 || x.cvssV3_0)
          .find(Boolean),
        p = e.value?.data?.[0];
      return [
        h('h3', { style: { color: 'var(--text)', fontSize: '17px' } }, `${id}  ${n.title || ''}`),
        h('p', { class: 'note' }, n.descriptions?.find(d => d.lang.startsWith('en'))?.value),
        facts([
          ['Severity', m && `${m.baseScore} (${(m.baseSeverity || '').toLowerCase()})`],
          ['Chance of attack, next 30 days', e.reason ? 'Did not load' : p && (p.epss * 100).toFixed(1) + '%'],
          [
            'Used in real attacks',
            l.reason ? 'Not known, the CISA list did not load' : k ? `Yes, listed ${day(k.dateAdded)}` : 'Not on the CISA list',
          ],
          ['What to do', k?.requiredAction],
          [
            'Affects',
            n.affected
              ?.map(x => `${x.vendor} ${x.product}`)
              .slice(0, 5)
              .join(', '),
          ],
        ]),
        h(
          'div',
          { class: 'row' },
          keepBtn(() =>
            weakness(id, {
              Title: n.title,
              Severity: m && `${m.baseScore} (${(m.baseSeverity || '').toLowerCase()})`,
              'Used in real attacks': k && `Listed ${day(k.dateAdded)}`,
              'What to do': k?.requiredAction,
            }),
          ),
          link('Full record', 'https://www.cve.org/CVERecord?id=' + id),
        ),
      ];
    }
    async function many(v) {
      const s = fold(v),
        r = (await attacked())
          .filter(x => !s || fold(`${x.vendorProject} ${x.product} ${x.vulnerabilityName}`).includes(s))
          .sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
      return [
        h('p', { class: 'note' }, `${num(r.length)} security flaws known to be used in attacks, newest first.`),
        list(
          [
            { t: 'Listed', f: x => date(x.dateAdded) },
            { t: 'Number', f: x => x.cveID },
            { t: 'Product', f: x => `${x.vendorProject} ${x.product}` },
            { t: 'Security flaw', head: true, f: x => x.vulnerabilityName },
            { t: 'Ransomware', f: x => (x.knownRansomwareCampaignUse === 'Known' ? h('span', { class: 'tag bad' }, 'Yes') : '') },
          ],
          r,
          {
            max: 80,
            keep: x =>
              weakness(x.cveID, {
                Title: x.vulnerabilityName,
                Product: `${x.vendorProject} ${x.product}`,
                'Used in real attacks': `Listed ${day(x.dateAdded)}`,
                'What to do': x.requiredAction,
              }),
            onpick: x => {
              q.value = x.cveID;
              go();
            },
          },
        ),
      ];
    }
    const go = () => {
      const v = q.value.trim();
      return out.fill(() => (/^CVE-\d{4}-\d+$/i.test(v) ? one(v.toUpperCase()) : many(v)));
    };
    go();
    return h(
      'div',
      { class: 'col' },
      form(go, h('div', { style: { flex: '0 1 320px' } }, q), btn('Search', null, 'hot', { type: 'submit' })),
      out.el,
    );
  }
  function ports() {
    const seen = pref('devices', []).flatMap(d => d.ports || []);
    return h(
      'div',
      h('p', { class: 'note' }, 'What the common ports are for, and how often they turned up in your searches.'),
      list(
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
          ? list(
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
              { keep: address },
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
                  x.diff = 'Could not check: ' + plain(err);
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
  return h('div', { class: 'col' }, t, box.el);
}
/* ---------- earth ---------- */
async function quakes(ctx) {
  const { rows } = await layerRows('quakes'),
    m = rows.map(r => ({ ...r, m: r.raw.properties.mag, z: r.raw.geometry.coordinates[2] })),
    // days on the reader's own calendar, like every other time on the page
    midnight = t => new Date(t).setHours(0, 0, 0, 0),
    byDay = countBy(m, r => midnight(r.at))
      .sort((a, b) => a[0] - b[0])
      .map(([d, n]) => [day(d), n]);
  return h(
    'div',
    { class: 'col' },
    tiles([
      [num(m.length), 'quakes of M 2.5 or more, 7 days'],
      [m.length ? Math.max(...m.map(r => r.m || 0)).toFixed(1) : '–', 'strongest'],
      [num(m.filter(r => r.m >= 5).length), 'of M 5 or more'],
      [num(m.filter(r => r.raw.properties.tsunami).length), 'with a tsunami notice'],
    ]),
    h(
      'div',
      { class: 'cols2' },
      h(
        'div',
        h('h3', 'Strongest this week'),
        list(
          [
            { t: 'M', n: 1, f: r => r.m?.toFixed(1) ?? '?', sort: r => r.m },
            { t: 'Where', head: true, f: r => spot(r.raw.properties.place) },
            { t: 'Depth', n: 1, f: r => (r.z == null ? '' : dist(r.z)), sort: r => r.z },
            { t: 'When', f: r => ago(r.at), sort: r => r.at },
          ],
          m.sort((a, b) => b.m - a.m),
          { max: 30, onpick: r => fly(ctx, r), keep: thing },
        ),
      ),
      h('div', h('h3', 'How many each day'), bars(byDay)),
    ),
  );
}
async function spaceWx() {
  const [rows, s] = await Promise.all([
    kp(),
    get('https://services.swpc.noaa.gov/products/noaa-scales.json', { src: 'NOAA Space Weather', ttl: 6e5 }),
  ]);
  const n = s[0],
    w = v => (v?.Scale > 0 ? v.Scale + ', ' + v.Text : 'None');
  return h(
    'div',
    { class: 'col' },
    tiles([
      [rows.at(-1)[1].toFixed(1), 'Kp of the last 3 hours, on a scale to 9'],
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
  return list(
    [
      {
        t: 'When',
        f: r => {
          const { words, off } = launchTime(r.raw);
          return h('div', words, off && h('div', { class: 'fine' }, off));
        },
        sort: r => launchSort(r.raw),
      },
      { t: 'Launch', head: true, f: r => r.title },
      { t: 'By', f: r => company(r.run) },
      { t: 'From', f: r => r.raw.pad?.location?.name },
      { t: 'State', f: r => launchState(r.raw) },
    ],
    rows,
    { onpick: r => fly(ctx, r), keep: thing },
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
  if (!l.length) throw new Error('The copy holds no figures.');
  pick(l[0]);
  return h(
    'div',
    { class: 'cols2' },
    list(
      [
        { t: 'Strait or canal', f: r => r.title, sort: r => r.title },
        { t: 'Ships a day', n: 1, f: r => r.w.toFixed(1), sort: r => r.w },
        {
          t: 'Against 4 weeks before',
          n: 1,
          f: r => (r.m ? `${r.w >= r.m ? '+' : ''}${((r.w / r.m) * 100 - 100).toFixed(0)}%` : ''),
          sort: r => (r.m ? r.w / r.m : 0),
        },
      ],
      l,
      { onpick: r => inSight(pick(r)), keep: thing, now: l[0], label: 'Straits and canals' },
    ),
    out,
  );
}
/* "Brazilian real (BRL)" */
const CURRENCY = new Intl.DisplayNames(['en'], { type: 'currency' }),
  currency = c => `${CURRENCY.of(c).replace(/ (\p{Lu}\p{L}+)$/u, w => w.toLowerCase())} (${c})`;
/* On a phone the chart of a row stands below the table. */
const inSight = el => el.scrollIntoView({ block: 'nearest' });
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
  if (fx.reason && cg.reason) throw fx.reason;
  const out = h('div');
  let t = null;
  if (fx.value) {
    const d = Object.entries(fx.value.rates),
      last = d.at(-1)[1],
      first = d[0][1];
    const change = c => `${last[c] >= first[c] ? '+' : ''}${((last[c] / first[c]) * 100 - 100).toFixed(1)}%`;
    const pick = c =>
      set(
        out,
        h('h3', `One US dollar in ${currency(c)}`),
        lineChart({
          series: [{ name: currency(c), color: 'var(--c1)', points: d.map(([k, v]) => [+toDate(k), v[c]]) }],
          fmt: v => v.toFixed(v > 20 ? 1 : 3),
        }),
      );
    pick('EUR');
    t = list(
      [
        { t: 'Currency', f: currency, sort: currency },
        { t: 'For 1 US dollar', n: 1, f: c => last[c].toFixed(3) },
        { t: 'Dollar over 6 months', n: 1, f: change, sort: c => last[c] / first[c] },
      ],
      Object.keys(last),
      {
        onpick: c => inSight(pick(c)),
        now: 'EUR',
        label: 'Currencies',
        keep: c => ({
          kind: 'topic',
          label: `US dollar in ${currency(c)}, ${day(d.at(-1)[0])}`,
          facts: { 'For 1 US dollar': `${last[c]} ${c}`, 'Dollar over 6 months': change(c) },
          at: d.at(-1)[0],
          url: 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html',
          from: 'European Central Bank, through Frankfurter',
        }),
      },
    );
  }
  const N = { bitcoin: 'Bitcoin', ethereum: 'Ethereum', solana: 'Solana', 'tether-gold': 'Gold, one ounce (token)' };
  return h(
    'div',
    { class: 'col' },
    part(cg, 'Coin prices (CoinGecko)', c =>
      tiles(
        Object.entries(c).map(([k, v]) => [
          '$' + num(v.usd),
          N[k] +
            (Number.isFinite(v.usd_24h_change)
              ? `, ${v.usd_24h_change >= 0 ? '+' : ''}${v.usd_24h_change.toFixed(1)}% in 24 h`
              : ''),
        ]),
      ),
    ),
    h(
      'div',
      { class: 'cols2' },
      part(fx, 'Exchange rates (European Central Bank)', () => t),
      out,
    ),
  );
}
async function profile() {
  const out = slot(),
    I = [
      ['NY.GDP.MKTP.CD', 'Size of the economy', usd],
      ['NY.GDP.PCAP.CD', 'Economic output per person (GDP)', each],
      ['NY.GNP.PCAP.PP.CD', 'Income per person, at equal prices', each],
      ['NY.GDP.MKTP.KD.ZG', 'Growth', v => v.toFixed(1) + '%'],
      ['FP.CPI.TOTL.ZG', 'Inflation', v => v.toFixed(1) + '%'],
      ['SL.UEM.TOTL.ZS', 'Unemployment', v => v.toFixed(1) + '%'],
      ['NE.EXP.GNFS.ZS', 'Exports, share of GDP', v => v.toFixed(0) + '%'],
    ],
    read = async c => {
      const r = await Promise.allSettled(I.map(([id]) => history(c, id)));
      if (r.every(p => p.reason)) throw r[0].reason;
      return h(
        'div',
        { class: 'cols2' },
        I.map(([, n, f], i) => {
          const d = r[i].value;
          return h(
            'div',
            h('h3', n + (d?.length ? `: ${f(d.at(-1).value)} (${d.at(-1).date})` : '')),
            part(r[i], 'This figure', () =>
              d.length
                ? lineChart({
                    series: [{ name: n, color: 'var(--c1)', points: d.map(x => [Date.UTC(x.date, 6), x.value]) }],
                    fmt: f,
                    height: 130,
                  })
                : h('p', { class: 'note' }, 'No figure.'),
            ),
          );
        }),
      );
    },
    go = c => {
      put('eco.cc', c);
      return out.fill(() => read(c));
    },
    cc = pref('eco.cc', 'US');
  go(cc);
  return h(
    'div',
    { class: 'col' },
    h('div', { class: 'row' }, await countrySelect(cc, go), h('span', { class: 'fine' }, 'World Bank')),
    out.el,
  );
}
/* ---------- environment ---------- */
async function fires(ctx) {
  await borders();
  // the same fires as on the map, so that both show the same number
  const s = await LAYERS.fires.load({ all: true }),
    g = new Map();
  for (const r of s.rows) {
    const land = countryAt(r[0], r[1]),
      c = land ? commonName(land, r[1]) : 'At sea',
      x = g.get(c) || g.set(c, { c, n: 0, p: 0, top: r }).get(c);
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
      h('h3', `Fires by country, the 24 hours before the copy from ${ago(s.updated)}`),
      list(
        [
          { t: 'Country', f: x => x.c, sort: x => x.c },
          { t: 'Spots', n: 1, f: x => num(x.n), sort: x => x.n },
          { t: 'Heat', n: 1, f: x => num(Math.round(x.p)) + ' MW', sort: x => x.p },
        ],
        l,
        {
          max: 40,
          onpick: x => ctx.go([x.top[1], x.top[0]], 6),
          keep: x => ({
            kind: 'event',
            label: `Fires, ${x.c}, ${day(s.updated)}`,
            at: s.updated,
            lat: x.top[0],
            lon: x.top[1],
            facts: { 'Hot spots in 24 hours': num(x.n), 'Heat, all together': `${num(Math.round(x.p))} MW`, Position: 'The spot with the most heat' }, // prettier-ignore
            url: 'https://firms.modaps.eosdis.nasa.gov/',
            from: s.source,
          }),
        },
      ),
    ),
    h(
      'div',
      h('h3', 'Most heat'),
      bars(
        l.map(x => [x.c, x.p]),
        { fmt: v => num(Math.round(v)) + ' MW' },
      ),
    ),
  );
}
async function air(ctx) {
  const [{ d, rows }, towns] = await Promise.all([layerRows('air'), layerRows('cityair').catch(() => null)]);
  if (!rows.length) throw new Error('No sensor sent a reading in the last minutes.');
  const g = new Map();
  for (const r of rows) {
    const c = r.raw[3];
    (g.get(c) || g.set(c, []).get(c)).push(r.raw[2]);
  }
  const med = a => a.sort((x, y) => x - y)[a.length >> 1],
    l = [...g]
      .filter(x => x[1].length >= 10)
      .map(([c, v]) => [regionName(c), med(v), v.length])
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
      h(
        'div',
        h('h3', 'By country, middle reading of its sensors'),
        list(
          [
            { t: 'Country', f: x => x[0], sort: x => x[0] },
            { t: 'µg/m³', n: 1, f: x => x[1].toFixed(1), sort: x => x[1] },
            { t: 'Sensors', n: 1, f: x => num(x[2]), sort: x => x[2] },
          ],
          l,
          {
            max: 12,
            label: 'Air by country',
            keep: x => ({
              kind: 'country',
              label: x[0],
              facts: { 'Fine dust (PM2.5), middle reading': `${x[1].toFixed(1)} µg/m³`, Sensors: num(x[2]), 'Measured at': stamp(Date.now()) }, // prettier-ignore
              url: 'https://sensor.community/',
              from: 'Sensor.Community',
            }),
          },
        ),
        h(
          'p',
          { class: 'fine' },
          'Countries with 10 sensors or more. A few dozen say something about their own streets, not about a whole country. ' +
            (d.note ? d.note + '.' : ''),
        ),
      ),
      h(
        'div',
        h('h3', 'Large cities with the most dust now, from a model'),
        towns
          ? [
              list(
                [
                  { t: 'City', f: r => r.raw[0], sort: r => r.raw[0] },
                  { t: 'Country', f: r => regionName(r.raw[1]), sort: r => regionName(r.raw[1]) },
                  { t: 'µg/m³', n: 1, f: r => num(Math.round(r.raw[4])), sort: r => r.raw[4] },
                ],
                towns.rows.sort((a, b) => b.raw[4] - a.raw[4]),
                { max: 12, label: 'Air in cities', onpick: r => fly(ctx, r, 8), keep: thing },
              ),
              h(
                'p',
                { class: 'fine' },
                `${num(towns.rows.length)} cities, at least one in every country. Worked out by Copernicus, not measured. `,
                link('Open-Meteo', 'https://open-meteo.com/en/docs/air-quality-api'),
              ),
            ]
          : h('p', { class: 'note' }, 'The copy with the cities did not load.'),
      ),
    ),
  );
}
async function drought() {
  const d = await LAYERS.drought.load(),
    l = Array.from({ length: d.n }, (_, i) => ({ ...d.get(i), color: d.fc.features[i].properties.color }));
  return h(
    'div',
    { class: 'col' },
    h('h3', `Share of the United States in each kind of dryness, map of ${day(d.asOf)}`),
    l.some(x => x.share != null)
      ? bars(
          l.map(x => [x.title, x.share || 0, x.color]),
          { fmt: v => v.toFixed(1) + '%' },
        )
      : h('p', { class: 'note' }, 'The map came without figures this week. The colours are explained under the layer.'),
    h(
      'p',
      { class: 'fine' },
      'A new map comes out every Thursday. ',
      link('US Drought Monitor', 'https://droughtmonitor.unl.edu/'),
    ),
  );
}
/* ---------- government ---------- */
const award = x => 'https://www.usaspending.gov/award/' + encodeURIComponent(x.generated_internal_id);
/* The registers of Europe answer no web page, so there is a copy of the large contracts of the last year: scripts/tenders.mjs */
const REGISTERS = {
  eu: {
    name: 'European Union',
    id: 'eucontracts',
    sign: '€',
    src: 'TED',
    all: 'https://ted.europa.eu/en/',
    page: id => `https://ted.europa.eu/en/notice/${id}/html`,
    more: 'Norway, Iceland and Switzerland announce theirs there too.',
  },
  uk: {
    name: 'United Kingdom',
    id: 'ukcontracts',
    sign: '£',
    src: 'Contracts Finder',
    all: 'https://www.contractsfinder.service.gov.uk/Search',
    page: id => `https://www.contractsfinder.service.gov.uk/notice/${id}`,
    more: '',
  },
};
async function announced(R, v) {
  const { data, updated, note } = await snap(R.id),
    words = fold(v).split(/\s+/).filter(Boolean),
    /* who is paid counts most: what somebody types is mostly a company */
    hits = data.rows.filter(x => {
      const t = fold(`${x[4]} ${x[3]} ${x[5]}`);
      return words.every(w => t.includes(w));
    }),
    least = R.sign + num(data.least),
    sum = x => (x[2] == null ? 'Not clear' : R.sign + big(x[2])),
    paid = x => x[4].split('; '),
    more = h(
      'p',
      { class: 'fine' },
      `Only contracts of ${least} or more, announced since ${day(data.from)}. ${R.more} ${note || ''} Copied from the register ${ago(updated)}. `,
      link(`Search all of them in ${R.src}`, R.all),
    );
  if (!hits.length)
    return [h('p', { class: 'note' }, `Nobody of that name among the ${num(data.rows.length)} contracts here.`), more];
  return [
    h('p', { class: 'note' }, v ? `${plural(hits.length, 'contract')} with “${v}”, the newest first.` : `All ${num(hits.length)} contracts, the newest first.`), // prettier-ignore
    list(
      [
        {
          t: 'Paid to',
          head: true,
          f: x => {
            const l = paid(x),
              some = l.slice(0, 3),
              rest = l.length - 3 + (+/^and (\d+) more$/.exec(l.at(-1))?.[1] - 1 || 0); // of hundreds the copy names a dozen
            return h(
              'div',
              { class: l.length > 1 ? 'several' : null },
              some.map(n => (/^(\d+ suppliers|this contract|please refer|not applicable)/i.test(n) ? h('div', n) : company(n))),
              rest > 0 && h('details', { class: 'fine folded' }, h('summary', `and ${num(rest)} more`), l.slice(3).join('; ')),
            );
          },
          sort: x => x[4],
        },
        { t: 'Amount', n: 1, f: sum, sort: x => x[2] ?? -1 },
        { t: 'Paid by', f: x => h('div', x[3] || 'Not named', R === REGISTERS.eu && x[6] && h('div', { class: 'fine' }, regionName(x[6]))), sort: x => x[3] }, // prettier-ignore
        { t: 'For', f: x => x[5] },
        { t: 'Announced', f: x => date(x[1]), sort: x => x[1] },
        { t: '', f: x => link('Open', R.page(x[0])) },
      ],
      hits,
      {
        max: 50,
        keep: x => ({
          kind: 'document',
          label: `${R === REGISTERS.uk ? 'UK' : 'EU'} contract ${R === REGISTERS.uk ? '' : x[0] + ', '}${paid(x)[0]}`.replace(
            '  ',
            ' ',
          ),
          at: x[1],
          facts: known({
            'Paid to': x[4],
            Amount: x[2] != null && `${R.sign}${num(x[2])}`,
            'Paid by': x[3],
            Country: regionName(x[6]),
            Announced: x[1],
            For: x[5],
          }),
          url: R.page(x[0]),
          from: R.src,
        }),
      },
    ),
    more,
  ];
}
async function spending() {
  const q = input('Company or organisation, such as Palantir', pref('gov.q', 'Palantir')),
    out = slot(),
    src = h('span', { class: 'fine' }),
    where = h(
      'select',
      { 'aria-label': 'Who pays', style: { width: 'auto' }, onchange: () => (put('gov.where', where.value), go()) },
      h('option', { value: 'us' }, 'United States'),
      Object.entries(REGISTERS).map(([id, R]) => h('option', { value: id }, R.name)),
    ),
    go = () => {
      const v = q.value.trim(),
        R = REGISTERS[where.value];
      put('gov.q', v);
      src.textContent = R ? R.src : 'USAspending';
      if (R) return out.fill(() => announced(R, v));
      return out.fill(async () => {
        if (v.length < 3) throw new Error('Type at least three letters.');
        const now = new Date(),
          iso = y => new Date(Date.UTC(now.getFullYear() - y, now.getMonth(), now.getDate())).toISOString().slice(0, 10),
          j = await get('https://api.usaspending.gov/api/v2/search/spending_by_award/', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              filters: {
                recipient_search_text: [v],
                award_type_codes: ['A', 'B', 'C', 'D'],
                time_period: [{ start_date: iso(3), end_date: iso(0) }],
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
        return r.length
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
                list(
                  [
                    { t: 'Paid to', f: x => company(x['Recipient Name']), sort: x => x['Recipient Name'] },
                    { t: 'Amount', n: 1, f: x => usd(x['Award Amount']), sort: x => x['Award Amount'] },
                    { t: 'For', f: x => cut(x.Description, 130) },
                    { t: 'Since', f: x => date(x['Start Date']), sort: x => x['Start Date'] },
                    {
                      t: '',
                      f: x => link('Open', award(x)),
                    },
                  ],
                  r,
                  {
                    keep: x => ({
                      kind: 'document',
                      label: `US contract ${x['Award ID']}, ${x['Recipient Name']}`,
                      at: x['Start Date'],
                      facts: known({
                        'Paid to': x['Recipient Name'],
                        Amount: `$${num(x['Award Amount'])}`,
                        'Paid by': x['Awarding Agency'],
                        Since: x['Start Date'],
                      }),
                      url: award(x),
                      from: 'USAspending',
                      note: cut(x.Description, 600),
                    }),
                  },
                ),
              ),
            ]
          : h('p', { class: 'note' }, 'No contracts under that name in the last three years.');
      });
    };
  where.value = pref('gov.where', 'us') in REGISTERS ? pref('gov.where') : 'us';
  go();
  return h(
    'div',
    { class: 'col' },
    form(go, h('div', { style: { flex: '0 1 340px' } }, q), where, btn('Search contracts', null, 'hot', { type: 'submit' }), src),
    out.el,
  );
}
async function notices() {
  const q = input('Word or subject', pref('fr.q', 'surveillance')),
    out = slot(),
    order = h(
      'select',
      { 'aria-label': 'Order', style: { width: 'auto' }, onchange: () => (put('fr.order', order.value), go()) },
      h('option', { value: 'relevant' }, 'Best match first'),
      h('option', { value: 'newest' }, 'Newest first'),
    ),
    go = () => {
      const v = q.value.trim();
      put('fr.q', v);
      return out.fill(async () => {
        const j = await get(
            `https://www.federalregister.gov/api/v1/documents.json?per_page=40&order=${order.value}&conditions[term]=` +
              encodeURIComponent(v),
            { src: 'Federal Register', ttl: 18e5 },
          ),
          offices = x => x.agencies.map(a => a.name || a.raw_name).join(', ');
        return [
          h(
            'p',
            { class: 'note' },
            // the register counts no further than ten thousand
            `${j.count >= 1e4 ? `More than ${num(1e4)} documents` : plural(j.count, 'document')}, ${order.value === 'newest' ? 'newest first' : 'those most about it first'}${j.count > 40 ? '. The first 40 are listed' : ''}.`,
          ),
          list(
            [
              { t: 'Date', f: x => date(x.publication_date) },
              { t: 'Type', f: x => x.type },
              {
                t: 'Title',
                head: true,
                f: x => h('div', link(x.title, x.html_url), h('div', { class: 'fine' }, cut(x.abstract, 200))),
              },
              { t: 'Agency', f: offices },
            ],
            j.results || [],
            {
              keep: x => ({
                kind: 'document',
                label: x.title,
                at: x.publication_date,
                facts: known({ Type: x.type, Agency: offices(x), Published: x.publication_date, Number: x.document_number }),
                url: x.html_url,
                from: 'Federal Register',
                note: cut(x.abstract, 600),
              }),
            },
          ),
        ];
      });
    };
  order.value = pref('fr.order', 'relevant');
  go();
  return h(
    'div',
    { class: 'col' },
    form(
      go,
      h('div', { style: { flex: '0 1 340px' } }, q),
      btn('Search notices', null, 'hot', { type: 'submit' }),
      order,
      h('span', { class: 'fine' }, 'Federal Register'),
    ),
    out.el,
  );
}
/* ---------- humanitarian ---------- */
async function outbreaks() {
  return list(
    [
      { t: 'Date', f: x => date(x.at), sort: x => x.at },
      { t: 'Notice', head: true, f: x => h('div', link(x.title, x.url), h('div', { class: 'fine' }, cut(x.text, 260))) },
      // a title such as "WHO African Region" names none, its summary may name ten
      { t: 'Countries', f: x => h('div', x.places.map(c => commonName(c)).join(', ') || 'None named', !x.told && x.places.length > 0 && h('div', { class: 'fine' }, 'From the summary')) }, // prettier-ignore
    ],
    await outbreakNotices(),
    {
      keep: x => ({
        kind: 'event',
        label: x.title,
        at: x.at,
        facts: known({ Countries: x.places.map(c => commonName(c)).join(', '), Published: stamp(x.at) }),
        url: x.url,
        from: 'World Health Organization',
        note: cut(x.text, 600),
        ...(x.places.length === 1 && { lat: x.places[0].y, lon: x.places[0].x }),
      }),
    },
  );
}
async function appeals() {
  const r = (await openAppeals()).sort((a, b) => +b.amount_requested - +a.amount_requested),
    sum = k => r.reduce((s, x) => s + (+x[k] || 0), 0);
  return h(
    'div',
    { class: 'col' },
    tiles([
      [num(r.length), 'open appeals'],
      [big(sum('amount_requested')) + ' CHF', 'asked for'],
      [big(sum('amount_funded')) + ' CHF', 'received'],
      [big(sum('num_beneficiaries')), 'people to reach'],
    ]),
    list(
      [
        { t: 'Appeal', f: x => x.name, sort: x => x.name },
        {
          t: 'Country',
          f: x => {
            const l = x.at.map(c => commonName(c));
            return h(
              'div',
              l.length > 4 ? `${l.length} countries` : l.join(', ') || 'Not given',
              x.filed && h('div', { class: 'fine' }, `Filed under ${x.filed}`),
              x.unsure && h('div', { class: 'fine' }, 'Filed here. Which countries it is for did not load'),
            );
          },
          sort: x => (x.at[0] ? commonName(x.at[0]) : ''),
        },
        {
          t: 'Asked for (CHF)',
          n: 1,
          f: x => (+x.amount_requested ? big(+x.amount_requested) : ''),
          sort: x => +x.amount_requested,
        },
        {
          t: 'Funded',
          n: 1,
          f: x => (+x.amount_requested ? Math.round((x.amount_funded / x.amount_requested) * 100) + '%' : ''),
          sort: x => (+x.amount_requested ? x.amount_funded / x.amount_requested : -1),
        },
        { t: 'Until', f: x => date(x.end_date), sort: x => x.end_date },
      ],
      r,
      {
        keep: x => ({
          kind: 'event',
          label: `Red Cross appeal: ${x.name}`,
          at: x.start_date,
          facts: known({
            Countries: x.at.map(c => commonName(c)).join(', '),
            'Asked for': +x.amount_requested && `${num(+x.amount_requested)} CHF`,
            Received: +x.amount_requested && `${num(+x.amount_funded)} CHF`,
            'People to reach': +x.num_beneficiaries && num(+x.num_beneficiaries),
            Until: stamp(x.end_date),
            Code: x.code,
          }),
          url: x.event ? `https://go.ifrc.org/emergencies/${x.event}` : 'https://go.ifrc.org/',
          from: 'IFRC GO',
          ...(x.at.length === 1 && { lat: x.at[0].y, lon: x.at[0].x }),
        }),
      },
    ),
  );
}
async function refugees() {
  const m = await byCode(),
    [o, a, share] = await Promise.allSettled(['refo', 'refa', 'refahead'].map(i => MEASURES.find(x => x.id === i).load())),
    l = x => [...x].map(([c, n]) => [m.has(c) ? commonName(m.get(c)) : c, n]).sort((p, q) => q[1] - p[1]);
  if (o.reason && a.reason) throw o.reason;
  return h(
    'div',
    { class: 'cols2' },
    h(
      'p',
      { class: 'note', style: { gridColumn: '1 / -1' } },
      `${FLED} `,
      h(
        'span',
        { class: 'fine' },
        link('UNHCR', 'https://www.unhcr.org/refugee-statistics/'),
        `, figures of ${(o.value || a.value).years}.`,
      ),
    ),
    h(
      'div',
      h('h3', 'Where they come from'),
      part(o, 'This list', v => bars(l(v), { fmt: big })),
    ),
    h(
      'div',
      h('h3', 'Where they live now'),
      part(a, 'This list', v => bars(l(v), { fmt: big, color: 'var(--c3)' })),
    ),
    h(
      'div',
      h('h3', 'Where they live now, for every 1,000 inhabitants'),
      part(share, 'This list', v => bars(l(v), { fmt: MEASURES.find(x => x.id === 'refahead').fmt, color: 'var(--c3)' })),
    ),
  );
}
async function plans() {
  const { plans: l, years, part: missing } = await aidPlans(),
    sum = k => l.reduce((n, p) => n + (p[k] || 0), 0),
    name = p => p.planVersion?.shortName || p.planVersion?.name || 'Aid plan',
    places = p => [...new Set((p.locations || []).map(x => x.name).filter(Boolean))],
    some = v => (v ? usd(v) : '');
  return h(
    'div',
    { class: 'col' },
    h('h3', `What the UN asks for and what has come in, by plan (${years})`),
    missing && h('p', { class: 'err' }, missing + '.'),
    !missing &&
      tiles([
        [num(l.length), 'plans'],
        [usd(sum('revisedRequirements')), 'asked for'],
        [usd(sum('got')), 'received'],
      ]),
    list(
      [
        { t: 'Plan', f: p => link(name(p), 'https://fts.unocha.org/plans/' + p.id), sort: name },
        { t: 'Where', f: p => (places(p).length > 3 ? `${places(p).length} countries` : places(p).join(', ')) },
        { t: 'Year', f: p => p.years?.map(q => q.year).join(', ') || p.y },
        { t: 'Asked for', n: 1, f: p => some(p.revisedRequirements), sort: p => p.revisedRequirements },
        !missing && { t: 'Received', n: 1, f: p => usd(p.got), sort: p => p.got },
        !missing && { t: 'Share', n: 1, f: paidShare, sort: p => (p.revisedRequirements ? p.got / p.revisedRequirements : -1) },
        // many plans have no first figure on record, which is not the same as nothing
        { t: 'At first', n: 1, f: p => some(p.origRequirements), sort: p => p.origRequirements },
      ].filter(Boolean),
      l.sort((a, b) => b.revisedRequirements - a.revisedRequirements),
      {
        keep: p => ({
          kind: 'document',
          label: `UN aid plan: ${name(p)}`,
          facts: known({
            Where: places(p).join(', '),
            Year: p.years?.map(q => q.year).join(', ') || p.y,
            'Asked for': some(p.revisedRequirements),
            Received: !missing && usd(p.got),
            'Figures of': stamp(Date.now()),
          }),
          url: 'https://fts.unocha.org/plans/' + p.id,
          from: 'OCHA Financial Tracking Service',
        }),
      },
    ),
    h('p', { class: 'fine' }, link('OCHA Financial Tracking Service', 'https://fts.unocha.org/')),
  );
}

/* An address that names a place, or the live list, opens that tab, whichever was open last. */
const named = () =>
    /^#\/map\/crime\/now$/.test(location.hash) ? 'now' : /^#\/map\/crime\/./.test(location.hash) ? 'near' : undefined,
  crime = f => async (ctx, arg) => (await import('../crime/board.js'))[f](ctx, arg),
  crimes = board('Crime', [
    ['near', 'Near a place', crime('near'), true],
    ['now', 'Happening now', crime('happening'), true],
    ['areas', 'Covered places', crime('areas'), true],
  ]);
export const BOARDS = {
  crime: ctx => crimes({ ...ctx, tab: ctx.tab || named() }),
  surveillance: board('Surveillance', [
    ['route', 'Plan a route', routePlanner, true],
    ['watch', 'Watch cameras', wall],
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
    ['spending', 'Contracts', spending],
    ['notices', 'US notices', notices],
  ]),
  humanitarian: board('Humanitarian', [
    ['outbreaks', 'Outbreaks', outbreaks],
    ['appeals', 'Red Cross appeals', appeals],
    ['refugees', 'Refugees', refugees],
    ['plans', 'UN aid plans', plans],
  ]),
};
