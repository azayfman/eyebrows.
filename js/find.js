// The search at the top: one box for places, screens, map layers, things in the Universe and lookups. While somebody types, nothing
// is sent anywhere: everything comes from lists that belong to the app. Only "Go" and the last lines of the list ask outside.
import { h, set, fold, spinner, toast, debounce, plural } from './core/dom.js';
import { ASKED, eitherWay, findPlaces, localPlaces, notAName, parseCoords } from './core/geo.js';
import { snap } from './core/net.js';
import { BOARDTABS, LAYERNAMES, SCREENS, SETTINGS, UNNAMED } from './find-names.js';
import { GROUPS, MEASURES, MODULES } from './map/layers.js';

/* ---- how well a name fits ---- */
const wordsOf = t =>
    fold(t)
      .split(/[^\p{L}\p{N}*]+/u)
      .filter(Boolean),
  bare = w => (w.length > 3 ? w.replace(/s$/, '') : w), // "earthquake" finds "Earthquakes" and the other way round
  parts = t => ({ t: fold(t), w: wordsOf(t), b: wordsOf(t).map(bare) }),
  known = new Map();
/** 4: the whole name, 3: whole words of it, 2: its beginning, 1: the beginning of words in it, 0: it does not fit. */
function fits(q, name) {
  let n = known.get(name);
  if (!n) known.set(name, (n = parts(name)));
  if (n.t === q.t || (q.b.length && q.b.join() === n.b.join())) return 4;
  if (q.t.length > 2 && q.b.length && q.b.every(x => n.b.includes(x))) return 3;
  if (n.t.startsWith(q.t)) return 2;
  return q.t.length > 1 && q.w.length && q.w.every(x => n.w.some(y => y.startsWith(x))) ? 1 : 0;
}
const SURE = 3.9;
/** The best of its names: { score, by }. Another name than the one on screen counts a little less; by is that name. */
function best(q, name, also = []) {
  let score = fits(q, name),
    by = '';
  for (const a of also) {
    const f = fits(q, a),
      s = f === 4 ? SURE : f * 0.7;
    if (s > score) [score, by] = [s, a];
  }
  return { score, by, sure: score >= SURE };
}

/* ---- the lists. Each is loaded when somebody first types, and is there from then on ---- */
/* Each source: { id, title, load(): resolves to a function (q, go) => [{ name, sub, score, sure, further, pick }] }. sure: this is what
   was meant, so "Go" goes there. further: only an offer to look somewhere, for the end of the list. */
const places = {
  id: 'places',
  title: 'Places',
  async load() {
    const air = snap('airports').then(
      s => s.data,
      () => [],
    );
    await localPlaces('Paris'); // makes its list ready
    return async (q, go) => {
      const at = parseCoords(q.text),
        to = p => ({
          ...p,
          ...(p.also && { sub: `${p.also}. ${p.sub}` }),
          score: p.score ?? (p.same ? 4 : 2),
          pick: () => go.place(p),
        });
      if (at)
        return [
          to({
            name: at.map(x => x.toFixed(5)).join(', '),
            sub: 'This position',
            lat: at[0],
            lon: at[1],
            zoom: 15,
            sure: true,
            same: true,
          }),
        ];
      // a link that does not say which of its numbers is the latitude: both places, and the reader sees which one is meant
      if (eitherWay(q.text)) return (await findPlaces(q.text)).map(p => to({ ...p, sure: true, same: true }));
      const found = await localPlaces(q.text).catch(() => []),
        l = found.map(p => to({ ...p, others: p.same ? found.filter(o => o !== p && o.same) : [] })),
        code = /^[a-z]{3,4}$/i.test(q.text) && q.text.toUpperCase();
      const ports = (await air)
        .map(a => [a, code && (a[3] === code || a[4] === code) ? 4 : Math.min(3, fits(q, a[0]))])
        .filter(([a, f]) => f > 3 || (f && q.t.length > 3 && (a[7] === 'l' || f > 1)))
        .sort((a, b) => b[1] - a[1] || (a[0][7] === 'l' ? 0 : 1) - (b[0][7] === 'l' ? 0 : 1))
        .slice(0, 4)
        .map(([a, f]) =>
          to({
            name: a[0],
            sub: ['Airport ' + (a[3] || a[4]), a[6]].filter(Boolean).join(', '),
            lat: a[1],
            lon: a[2],
            zoom: 13,
            score: f,
            // a country with the same letters is meant more often
            sure: f === 4 && !l.some(p => p.sure),
          }),
        );
      return [...l, ...ports];
    };
  },
};
const screens = {
  id: 'screens',
  title: 'Screens',
  async load() {
    const all = [
      ...Object.entries(MODULES)
        .filter(([id]) => id !== 'world')
        .map(([id, m]) => [m.name, 'Section of the map', '#/map/' + id]),
      ...SCREENS,
      ...BOARDTABS.map(([mod, tab, name, ...also]) => [name, `Board under ${MODULES[mod].name}`, [mod, tab], ...also]),
      ...SETTINGS.map(([name, ...also]) => [name, 'Settings', { event: 'hb:settings', at: name }, ...also]),
      ['Help', 'What this app can do, and how', 'hb:help', 'manual', 'instructions', 'first look', 'how does this work'],
    ];
    return (q, go) =>
      all.flatMap(([name, sub, to, ...also]) => {
        const f = best(q, name, also);
        return f.score ? [{ name, sub: f.by ? `${sub}: ${f.by}` : sub, ...f, pick: () => go.screen(to) }] : [];
      });
  },
};
const layers = {
  id: 'layers',
  title: 'On the map',
  async load() {
    const all = [
      ...GROUPS.flatMap(g =>
        g.layers.map(l => ({
          id: l.id,
          name: l.name,
          sub: 'Map layer, ' + g.name,
          group: g.id,
          within: g.name,
          also: LAYERNAMES[l.id],
        })),
      ),
      ...MEASURES.map(m => ({ id: m.id, name: m.name, sub: 'Colours the countries' })),
    ];
    return (q, go) =>
      all.flatMap(l => {
        const { score: s, by } = best(q, l.name, l.also),
          score = Math.max(s, l.within ? fits(q, l.within) * 0.4 : 0);
        return score > 0.6
          ? [{ name: l.name, sub: by ? `${l.sub}: ${by}` : l.sub, score, sure: score === 4, pick: () => go.layer(l) }]
          : [];
      });
  },
};
const universe = {
  id: 'universe',
  title: 'In the Universe',
  async load() {
    const none = () => null,
      [names, sky, craft, moons] = await Promise.all([
        import('./universe/names.js'),
        snap('sky').then(s => s.data, none),
        snap('craft').then(s => s.data, none),
        fetch('data/universe/core/planets-moons.json').then(r => (r.ok ? r.json() : null), none),
      ]),
      all = new Map(),
      put = (id, name, sub, also = []) => all.has(id) || all.set(id, { name, sub, also: also.filter(Boolean) }),
      large = s => s[0].toUpperCase() + s.slice(1);
    for (const id of ['sun', 'moon', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'])
      put(
        id,
        large(id),
        id === 'sun' ? 'Our star' : id === 'moon' ? 'Moon of the Earth' : id === 'pluto' ? 'Dwarf planet' : 'Planet',
      );
    for (const m of moons?.moons || []) put(m[0], names.moonName(m[0]), 'Moon of ' + large(m[1]), [m[0]]);
    for (const c of sky?.names || []) put('con:' + c[0], c[5] || c[1], 'Constellation', [c[1]]);
    for (const s of sky?.stars || []) if (s[4] && s[6]) put('star:' + s[6], s[4], 'Star', [s[7]]);
    for (const m of sky?.messier || [])
      put(m[0], m[2] || m[0], m[2] ? m[0] : 'Star cluster, nebula or galaxy', [m[0], m[1], 'Messier ' + m[0].slice(1)]);
    for (const c of craft || []) put(c.id, c.n, 'Spacecraft');
    for (const [id, ...also] of names.EVERYDAY) {
      const it = all.get(id);
      if (it) it.also.push(...also);
      else if (UNNAMED[id] !== null)
        put(
          id,
          UNNAMED[id] || (id.startsWith('planet:') ? id.slice(7) : /^(mars|moon|earth)-/.test(id) ? also[0] : id),
          UNNAMED[id] ? '' : id.startsWith('planet:') ? 'Planet of another star' : '',
          also,
        );
    }
    return (q, go) =>
      [...all].flatMap(([id, x]) => {
        const f = best(q, x.name, x.also);
        return f.score
          ? [
              {
                name: x.name,
                sub: [x.sub, f.by !== x.sub && f.by].filter(Boolean).join(', '),
                ...f,
                sure: f.sure && id !== 'earth', // the Earth is where the reader is already
                pick: () => go.thing(id),
              },
            ]
          : [];
      });
  },
};
/* Where in Investigate a kind of thing is looked up: [tab, what the list says] */
export const DESK = {
  domain: ['network', 'website'],
  ip: ['network', 'address on the internet'],
  asn: ['network', 'network'],
  email: ['identity', 'email address'],
  username: ['identity', 'username'],
  person: ['identity', 'public figure'],
  phone: ['identity', 'phone number'],
  vehicle: ['identity', 'vehicle number'],
  org: ['corporate', 'company'],
  crypto: ['corporate', 'crypto wallet'],
  cve: ['threat', 'security flaw (CVE)'],
  hash: ['threat', 'file by its fingerprint'],
  vessel: ['marint', 'ship'],
  aircraft: ['airint', 'aircraft'],
  flight: ['airint', 'flight'],
};
const lookups = {
  id: 'lookups',
  title: 'Look it up in Investigate',
  async load() {
    const { ways, refang } = await import('./inv/kinds.js');
    return (q, go) => {
      const text = refang(q.text.trim()),
        w = ways(text); // what it can be looked up as, the same answer as in Investigate
      let { sure, label, kinds } = w;
      if (kinds[0] === 'url')
        try {
          label = new URL(/^https?:/i.test(text) ? text : 'https://' + text).hostname.replace(/^www\./, '');
          kinds = ['domain'];
        } catch {
          return [];
        }
      kinds = kinds.filter(k => DESK[k]);
      const as = k => `as ${/^[aei]/.test(DESK[k][1]) ? 'an' : 'a'} ${DESK[k][1]}`,
        // what it is looked up as can be written otherwise: a letter O in a vehicle number is a zero
        other = k => (w.maybe?.kind === k ? w.maybe : { label });
      const line = (k, sure) => ({
        ...(sure
          ? { name: label, sub: `Look it up ${as(k)}${w.note ? `. ${w.note}` : ''}` }
          : { name: `Look up “${other(k).label}” ${as(k)}`, sub: other(k).note }),
        score: 4,
        sure,
        further: !sure, // only an offer
        pick: () => go.lookup(DESK[k][0], k, sure ? label : w.maybe?.kind === k ? text : label),
      });
      if (sure && kinds.length) return kinds.map(k => line(k, true));
      if (label.length < 3 || parseCoords(text)) return [];
      return [
        ...kinds.filter(k => k !== 'username' || label.length < 31).map(k => line(k)),
        { name: `Look for “${label}” in the news`, further: true, pick: () => go.lookup('newsint', '', label) },
      ];
    };
  },
};
const tools = {
  id: 'tools',
  title: 'Lookups and tools',
  async load() {
    const [{ LOOKUPS, RECIPES }, dir] = await Promise.all([
      import('./inv/lookups.js'),
      snap('tools').then(
        s => s.data.rows.map(r => fold(`${r[0]} ${r[2]} ${r[4]}`)),
        () => [],
      ),
    ]);
    return (q, go) => {
      if (q.t.length < 3) return [];
      const l = [
        ...LOOKUPS.filter(x => DESK[x.kinds[0]]).map(x => ({
          name: x.name,
          sub: `Lookup for each ${DESK[x.kinds[0]][1]}. ${x.src}`,
          score: Math.max(fits(q, x.name), fits(q, x.src) * 0.7),
          sure: fits(q, x.name) === 4,
          pick: () => go.lookup(DESK[x.kinds[0]][0], x.kinds[0], ''),
        })),
        ...RECIPES.map(r => ({
          name: r.name,
          sub: 'Several lookups in a row, on the graph',
          score: fits(q, r.name),
          sure: fits(q, r.name) === 4,
          pick: () => go.recipe(r.id),
        })),
      ].filter(x => x.score >= 1);
      const n = dir.filter(t => q.t.split(/\s+/).every(w => t.includes(w))).length;
      if (n)
        l.push({
          name: `Tools about “${q.text}”`,
          sub: `${plural(n, 'tool')} of others in the tool directory`,
          score: 0.6,
          pick: () => go.lookup('tools', '', q.text),
        });
      return l;
    };
  },
};
const SOURCES = [places, screens, layers, universe, tools, lookups];
/* what comes first where two groups fit equally well, by the part of the app that is open */
const FIRST = { map: ['places', 'layers'], astro: ['universe'], investigate: ['lookups', 'tools'], fusion: ['screens'] };

/** Opens what was chosen. open(address) resolves when that screen is there. */
export const goer = open => ({
  async place(p) {
    if (document.body.dataset.area !== 'map') await open('#/map/world');
    (await import('./map/map.js')).worldView().go(p);
  },
  async screen(to) {
    if (Array.isArray(to)) {
      await open('#/map/' + to[0]);
      return (await import('./map/map.js')).worldView().openBoard(to[1]);
    }
    if (to.event) return dispatchEvent(new CustomEvent(to.event, { detail: to.at }));
    to.startsWith('#') ? open(to) : dispatchEvent(new Event(to));
  },
  async layer(l) {
    const map = await import('./map/map.js'),
      now = document.body.dataset.area === 'map' && location.hash.split('/')[2];
    // it stays in the section that is open when the layer belongs there too
    const mod =
      !l.group || MODULES[now]?.groups.includes(l.group)
        ? now || 'world'
        : MODULES.world.groups.includes(l.group)
          ? 'world'
          : l.group;
    await open('#/map/' + mod);
    map.worldView().show(l.id);
  },
  thing: id => open('#/astro/universe/' + encodeURIComponent(id)),
  async lookup(tab, kind, text) {
    await open('#/investigate/' + tab);
    (await import('./inv/desk.js')).ask(tab, kind, text);
  },
  async recipe(id) {
    await open('#/investigate/graph');
    (await import('./inv/desk.js')).ask('graph', id);
  },
  /** The Universe has a search of its own over millions of names. The words go on into it. */
  async sky(text) {
    await open('#/astro/universe');
    for (let i = 0; i < 200; i++) {
      const f = document.querySelector('.universe .ufield');
      if (f?.offsetWidth) {
        f.focus();
        f.value = text;
        return f.dispatchEvent(new Event('input', { bubbles: true }));
      }
      await new Promise(r => setTimeout(r, 150));
    }
  },
});

/** Makes the box at the top work. form: with input and box, the list under it. open: see goer. */
export function finder(form, input, box, open) {
  const go = goer(open),
    lists = new Map(), // source -> its function, as soon as it is there
    loading = SOURCES.map(s =>
      s.load().then(
        f => {
          lists.set(s.id, f);
          if (!box.hidden && !box.contains(document.activeElement)) look();
        },
        () => {}, // a list that did not arrive is left out
      ),
    ),
    query = text => ({ text, ...parts(text) }),
    area = () => document.body.dataset.area || 'map';
  let turn = 0,
    done = ''; // what was chosen or looked for: no new list for the same words
  const shut = () => {
      box.hidden = true;
      turn++;
    },
    take = x => {
      shut();
      done = input.value.trim();
      input.blur();
      Promise.resolve(x.pick()).catch(e => toast(`That could not be opened. ${e.message}`, 'bad'));
    };
  /** Everything that fits, in groups, the group with the best fit first. further: offers for the end of the list. */
  async function gather(q, more = []) {
    const first = FIRST[area()] || [],
      further = [];
    let l = await Promise.all(
      SOURCES.filter(s => lists.has(s.id)).map(async s => {
        const all = await lists.get(s.id)(q, go),
          fit = [...all.filter(x => !x.further), ...(s === places ? more : [])].sort((a, b) => b.score - a.score),
          top = Math.floor(fit[0]?.score ?? 0),
          i = first.indexOf(s.id);
        further.push(...all.filter(x => x.further));
        return {
          id: s.id,
          title: s.title,
          rows: fit.filter(x => x.score >= top - 2).slice(0, s === places && more.length ? 8 : 5),
          top: top + (i < 0 ? 0 : 0.9 - i / 10) + (s === places ? 0.05 : 0),
        };
      }),
    );
    l = l.filter(g => g.rows.length).sort((a, b) => b.top - a.top);
    // where something fits in full, what only begins alike says nothing
    if (l[0]?.top >= 4) l = l.filter(g => g.top >= 2);
    if (l.some(g => g.id === 'lookups')) l = l.filter(g => g.rows[0].sure);
    return Object.assign(l, { further });
  }
  const row = x =>
      h('button', { type: 'button', onclick: () => take(x) }, x.name, x.sub && h('span', { class: 'fine' }, '  ' + x.sub)),
    group = (title, rows) =>
      h('div', { role: 'group', 'aria-label': title }, h('p', { class: 'head', 'aria-hidden': 'true' }, title), rows);
  function show(q, l, { asked, silent, note } = {}) {
    const certain = l.some(g => g.id === 'lookups'),
      why = notAName(q.text); // a link or a mistyped position, which is looked up nowhere
    set(
      box,
      asked &&
        (silent || !l.some(g => g.id === 'places')) &&
        h(
          'p',
          { class: 'note' },
          silent
            ? 'The search for streets and small places did not answer. Check the connection, or try again in a moment.'
            : why || `No place is called “${q.text}”.`,
        ),
      asked && note && h('p', { class: 'note' }, note),
      l.map(g => group(g.title, g.rows.map(row))),
      q.t.length > 1 &&
        !certain &&
        group('Search further', [
          l.further.map(row),
          !asked &&
            !why &&
            !parseCoords(q.text) && // a position is looked up nowhere
            h(
              'button',
              { type: 'button', onclick: () => enter(true) },
              'Streets, buildings and small places',
              h('span', { class: 'fine' }, `  Your words go to ${ASKED}`),
            ),
          row({ name: 'Stars, galaxies, asteroids and more', sub: 'In the search of the Universe', pick: () => go.sky(q.text) }),
        ]),
    );
    box.hidden = false;
    box.scrollTop = 0;
  }
  async function look() {
    const text = input.value.trim();
    if (text && text === done) return; // that is what the list or the search under way is about
    const me = ++turn;
    if (text.length < 2) return (box.hidden = true);
    const q = query(text),
      l = await gather(q);
    if (me !== turn) return;
    if (l.length || lists.size === SOURCES.length) return show(q, l);
    set(box, spinner()); // its lists are still coming, and each of them looks again
    box.hidden = false;
  }
  /** Go: to the one thing that is surely meant, or to a list that OpenStreetMap has been asked for too. */
  async function enter(further) {
    const text = input.value.trim(),
      me = ++turn;
    if (!text) return input.focus();
    done = text;
    set(box, spinner('Searching…'));
    box.hidden = false;
    await Promise.race([Promise.all(loading), new Promise(r => setTimeout(r, 4000))]);
    const q = query(text);
    let l = await gather(q),
      meant;
    if (me !== turn) return;
    if (!further) {
      const sure = l.filter(g => g.rows[0].sure),
        here = sure.filter(g => (FIRST[area()] || []).includes(g.id)),
        one = g => g.rows.filter(x => x.sure).length === 1;
      if (sure.length === 1 && one(sure[0])) meant = sure[0].rows[0];
      else if (here.length === 1 && one(here[0])) meant = here[0].rows[0];
      if (meant && !meant.small) return take(meant);
    }
    // a small town that the list knows may share its name with a better known place, which OpenStreetMap can tell
    const found = await findPlaces(text, { ask: true, n: 8 }).catch(() => Object.assign([], { silent: true })),
      had = new Set((await localPlaces(text, 8).catch(() => [])).map(p => p.name + p.sub)),
      listed = l.find(g => g.id === 'places')?.rows || [], // a position is there already
      more = found
        .filter(p => !had.has(p.name + p.sub) && !listed.some(x => x.name === p.name && x.lat === p.lat && x.lon === p.lon))
        .map(p => ({
          ...p,
          others: found.filter(o => o !== p && fold(o.name) === fold(p.name)),
          score: meant && p === found[0] ? 5 : Math.max(2.5, fits(q, p.name)), // the better known one of the name first
          sure: false,
          pick: () => go.place(p),
        }));
    if (me !== turn) return;
    if (meant && found[0]?.sure) return take({ ...meant, others: [...meant.others, ...more.filter(p => p.same)] });
    l = await gather(q, more);
    if (me !== turn) return;
    if (
      !further &&
      more.length === 1 &&
      l.length &&
      l[0].id === 'places' &&
      l[0].rows.length === 1 &&
      !l.some(g => g.rows[0].score >= 3 && g !== l[0])
    )
      return take(l[0].rows[0]);
    show(q, l, { asked: true, silent: found.silent, note: found.length > 0 && found.why });
    if (further) box.querySelector('button')?.focus();
  }
  const soon = debounce(look, 140);
  document.addEventListener('pointerdown', e => form.contains(e.target) || shut());
  form.addEventListener('focusout', e => e.relatedTarget && !form.contains(e.relatedTarget) && shut());
  form.addEventListener('keydown', e => {
    if (box.hidden) return;
    const bs = [...box.querySelectorAll('button')],
      i = bs.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.stopPropagation();
      e.preventDefault(); // the browser would empty the box
      shut();
      input.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      (bs[i + (e.key === 'ArrowDown' ? 1 : -1)] || (e.key === 'ArrowDown' ? bs[0] : input))?.focus();
    }
  });
  return {
    type: () => ((done = ''), soon()),
    enter: () => enter(),
  };
}
