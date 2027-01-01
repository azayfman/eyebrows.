// The panel "Layers" on the left: every layer with a line of its own, the measures that colour the countries, and how the map looks.
import { h, set, panel, btn, num, ago, day, toDate } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { saving, setSaving } from '../core/saver.js';
import { GROUPS, LAYERS, MEASURES, MODULES, NOTYET } from './layers.js';
import { shapeOf, shapes, swatch } from './marks.js';
import { latelyUsed, layerFinder, usedLayer } from './layerfind.js';
import { onlyKind } from './only.js';
import { LOOKS } from './look.js';

/** A date the source gives, or its own words when it is not a plain date. */
export const dated = t => (isNaN(+toDate(t)) ? String(t) : day(t));

/** S: the map view. P: its parts, see map.js. */
export function layerList(S, P) {
  const { shown } = P;
  const rows = {}; // layer -> brings its line in the list up to date
  let pick, offBtn;
  /* A word of advice when so many layers lie on each other that little can be read. */
  const crowd = h('p', { class: 'fine crowd', role: 'status', hidden: true });
  const crowded = () => {
    const n = [...S.on].filter(id => LAYERS[id].type === 'points' || shown(id)?.type === 'points').length;
    crowd.hidden = n < 6;
    crowd.textContent = `${n} layers of dots are on. With fewer of them, or from closer, the map is easier to read.`;
  };
  const saver = h('input', { type: 'checkbox', checked: saving(), onchange: () => setSaving(saver.checked) }),
    saverRow = h(
      'label',
      { class: 'lay', style: { '--lc': '#b78ef6' } },
      saver,
      h('span', { class: 'n' }, 'Save data'),
      h('span'),
      h('span', { class: 'sub' }, 'Loads only the photos you look at, none ahead'),
    );
  addEventListener('hb:saver', () => (saver.checked = saving())); // it can be changed in Settings too
  /** What stands under a layer's name: what it is, how old it is, and what is missing from it. */
  function about(l) {
    if (!S.on.has(l.id)) return l.note || '';
    const s = S.state[l.id] || {},
      d = shown(l.id);
    if (s.needs) return s.needs;
    if (s.asking && s.wait) return s.wait;
    if (s.err || s.viewErr) return `Could not load: ${s.err || s.viewErr}`;
    if (s.far) return 'Move closer to load this.';
    return (
      [
        s.stale && `Could not refresh (${s.stale})${s.since ? `, showing what came ${ago(s.since)}` : ''}`,
        d?.aged && `Could not refresh, showing what came ${ago(d.aged)}`,
        l.note,
        d?.note !== l.note && (typeof d?.note === 'function' ? d.note() : d?.note),
        d?.asOf && `Data from ${dated(d.asOf)}`,
        d?.mode === 'copy' && d.updated && !d.aged && `Copy from ${ago(d.updated)}`,
        d?.kind && `Only this kind is shown: ${d.kind}`,
        d?.less && d.twin.words(d.all.n - onlyKind(d.all, '', d.twin.is).n),
        d?.part,
        d?.left > 0 && `${num(d.left)} more ${[d.leftWhy || 'without a position'].flat().at(d.left === 1 ? 0 : -1)}`,
        d?.cut && `Only the first ${num(d.n)} are shown, move closer for the rest`,
      ]
        .filter(Boolean)
        .flatMap(t => t.replace(/\.$/, '').split('. '))
        // what the layer says of itself and what its copy says can be the same
        .filter((t, i, l) => l.findIndex(x => x.toLowerCase() === t.toLowerCase()) === i)
        .join('. ')
    );
  }
  /* A choice to show only a part of a layer, such as strong fires. */
  function onlyBox(l) {
    const [words, name] = l.only,
      i = h('input', {
        type: 'checkbox',
        checked: !!pref(name),
        onchange: () => {
          put(name, i.checked || undefined);
          P.load.refresh(l.id);
        },
      });
    return h('label', { class: 'only' }, i, words);
  }
  function layerRow(l) {
    const inp = h('input', {
        type: 'checkbox',
        checked: S.on.has(l.id),
        onchange: () => {
          if (inp.checked) usedLayer(l.id);
          P.load.turn(l.id, inp.checked);
        },
      }),
      name = h('span', { class: 'n' }, l.name),
      c = h('span', { class: 'c' }),
      sub = h('span', { class: 'sub' }),
      under = h('div', { class: 'layunder' }),
      line = h('div', h('label', { class: 'lay' }, inp, name, c, sub), under);
    let was = '';
    rows[l.id] = () => {
      const s = S.state[l.id] || {},
        on = S.on.has(l.id),
        d = on && shown(l.id),
        err = on && (s.err || s.viewErr),
        bad = err || (on && s.stale);
      inp.checked = on;
      c.textContent = !on
        ? ''
        : err
          ? 'failed'
          : P.load.unread(l.id)
            ? 'loading'
            : !d
              ? ''
              : d.text || num(P.load.howMany(d, l.id)) + (s.near && !d.whole && LAYERS[l.id].load ? ' here' : '');
      name.textContent = P.buttons.nameOf(l.id);
      // the colours that are on the map now
      const sign = swatch(l, d || undefined);
      line.style.setProperty('--lc', /^#/.test(sign) ? sign : l.color);
      /^#/.test(sign) ? line.style.removeProperty('--lm') : line.style.setProperty('--lm', sign);
      sub.className = 'sub' + (bad ? ' err' : '');
      sub.textContent = about(l);
      // buttons and colour keys are only made anew when they change, so that the keyboard does not lose its place
      const key = d?.key || l.key,
        now = [on && l.only && 'only', on && key && 'key' + key.map(k => k[0]), on && s.needs && 'needs', err && 'err']
          .filter(Boolean)
          .join();
      if (now !== was) {
        was = now;
        set(
          under,
          now.includes('only') && onlyBox(l),
          now.includes('key') &&
            h(
              'ul',
              { class: 'key', 'aria-label': 'Colours of ' + l.name },
              key.map(([k, t], i) => h('li', h('i', signIn(l, k, i)), typeof t === 'function' ? t() : t)),
            ),
          now.includes('needs') && btn('Open Settings', () => dispatchEvent(new Event('hb:settings')), 'sm'),
          now.includes('err') &&
            btn(
              'Try again',
              () => (LAYERS[l.id].load && !S.data[l.id] ? P.load.turn(l.id, true, true) : P.load.inView(l.id, true)),
              'sm',
              {
                'aria-label': 'Try again: ' + l.name,
              },
            ),
        );
      }
      counts[l.group]?.();
      crowded();
    };
    rows[l.id]();
    return (rows[l.id].line = line);
  }
  /* A colour in the key under a layer, in the shape that its things have on the map. */
  function signIn(l, color, line) {
    const mark = line < (l.marks?.length || 0) && shapeOf(l, color);
    if (mark === 'stripes') return { class: 'striped', style: { '--lc': color } };
    return mark ? { class: 'shape', style: { background: shapes([[mark, color]]) } } : { style: { background: color } };
  }
  const counts = {};
  let lately = latelyUsed(() => false, {});
  function layerPanel() {
    for (const k in rows) delete rows[k];
    for (const k in counts) delete counts[k];
    const M = MODULES[S.module],
      groups = [];
    lately = latelyUsed(id => M.groups.includes(LAYERS[id].group) || S.module === 'world', {
      turn: (id, on) => {
        if (on) usedLayer(id);
        P.load.turn(id, on);
      },
      isOn: id => S.on.has(id),
    });
    const grp = g => {
      const cnt = h('span', { class: 'cnt' }),
        body = h(
          'details',
          { class: 'grp', open: g.layers.some(l => S.on.has(l.id)) || M.groups.length < 4 },
          h('summary', g.name, cnt),
          g.layers.map(layerRow),
        );
      groups.push({ el: body, name: g.name, rows: g.layers.map(l => ({ id: l.id, el: rows[l.id].line })) });
      counts[g.id] = () => {
        const n = g.layers.filter(l => S.on.has(l.id)).length;
        cnt.textContent = n ? n + ' on' : '';
      };
      counts[g.id]();
      return body;
    };
    pick = h(
      'select',
      { onchange: () => P.colours.choose(pick.value), 'aria-label': 'Colour countries by' },
      h('option', { value: '' }, 'No colours'),
      [false, true].map(us =>
        h(
          'optgroup',
          { label: us ? 'The states of the US' : 'The countries' },
          MEASURES.filter(m => !!m.states === us).map(m => h('option', { value: m.id }, m.name)),
        ),
      ),
    );
    pick.value = S.measure || '';
    /* What fits the words in the box beside the layers of this section: measures for the countries, and layers of other sections. */
    const elsewhere = new Map(), // a layer of another section -> its line
      besides = (fits, inText) => {
        const m = MEASURES.filter(x => inText(`${x.name} countries`)),
          l = GROUPS.filter(g => !M.groups.includes(g.id) && g.id !== 'crime').flatMap(g =>
            g.layers.filter(x => fits(x.id, g.name)),
          );
        return [
          m.length > 0 && [
            h('h3', 'Colour the countries by'),
            m.map(x => btn(x.name, () => P.colours.choose(S.measure === x.id ? '' : x.id), 'sm')),
          ],
          l.length > 0 && [
            h('h3', 'In other sections'),
            l.map(x => {
              if (!elsewhere.has(x.id)) elsewhere.set(x.id, layerRow(x));
              return elsewhere.get(x.id);
            }),
          ],
        ];
      };
    const all = GROUPS.filter(g => M.groups.includes(g.id)).map(grp);
    set(
      P.left,
      panel(
        'Layers',
        [
          layerFinder(groups, besides),
          lately.el,
          crowd,
          all,
          h(
            'details',
            { class: 'grp', open: !!S.measure },
            h('summary', 'Countries'),
            h('p', { class: 'fine' }, 'Colours the countries, or the states of the US, by one measure.'),
            pick,
            h('div', { style: { height: '9px' } }),
          ),
          h(
            'details',
            { class: 'grp' },
            h('summary', 'Map look'),
            LOOKS.map(([id, n, , more]) => {
              const i = h('input', {
                type: 'checkbox',
                checked: S.looks[id],
                onchange: () => P.look.choose(id, i.checked),
              });
              return h(
                'label',
                { class: 'lay', style: { '--lc': '#b78ef6' } },
                i,
                h('span', { class: 'n' }, n),
                more && h('span'),
                more && h('span', { class: 'sub' }, more),
              );
            }),
            saverRow,
          ),
          h(
            'details',
            { class: 'grp' },
            h('summary', 'What is not here, and why'),
            NOTYET.map(([a, b]) =>
              h('p', { style: { padding: '4px 0' } }, h('b', a), h('span', { class: 'fine', style: { display: 'block' } }, b)),
            ),
          ),
        ],
        {
          id: 'layers',
          cls: 'fill',
          actions: (offBtn = btn(P.buttons.words(), P.buttons.press, 'sm ghost', {
            title: 'Every layer and the country colours',
          })),
        },
      ),
    );
  }

  return {
    /** Makes the panel anew, for another section or other units. */
    draw: layerPanel,
    /** Brings the line of a layer up to date. */
    row: id => rows[id]?.(),
    /** Brings what stands above the lines up to date. */
    update() {
      lately.update();
      if (offBtn) offBtn.textContent = P.buttons.words();
    },
    /** This measure colours the countries now. */
    picked: id => pick && (pick.value = id),
    /** The line of a layer, or the box with the measures. */
    line: id => (LAYERS[id] ? rows[id]?.line : pick),
  };
}
