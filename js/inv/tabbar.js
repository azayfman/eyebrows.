// The parts of Investigate in one line, in groups. With little room the groups become menus, and on a phone everything is in one menu, so
// that no part is ever out of sight.
import { h, menu, set, tabs } from '../core/dom.js';

/** [group, [id, name, what people of the trade call it or what it holds], ...]. A group without a name stays open. */
export const PARTS = [
  ['', ['case', 'Case desk', 'Questions, report'], ['graph', 'Graph', 'Who is linked']],
  [
    'People and companies',
    ['identity', 'People', 'Identity intel'],
    ['corporate', 'Companies', 'Corporate intel'],
    ['socmint', 'Social media', 'Socmint'],
    ['newsint', 'News', 'Newsint'],
  ],
  ['Websites and networks', ['network', 'Websites', 'Network intel'], ['threat', 'Threats', 'Threat intel']],
  ['Places', ['around', 'Around a place', 'What is there'], ['geoint', 'Geolocation', 'Geoint']],
  ['Ships and aircraft', ['marint', 'Ships', 'Marint'], ['airint', 'Aircraft', 'Airint']],
  ['Material', ['media', 'Photos and files', 'Media forensics'], ['evidence', 'Evidence room', 'What you kept']],
  ['', ['tools', 'Tools', 'Other sites']],
];
/**
 * go(id): called when a part is chosen. of: the element that shows the parts. Gives the line, with pick(id) to mark the one that is open.
 */
export function tabbar(go, of) {
  const all = PARTS.flatMap(([, ...l]) => l),
    first = new Set(PARTS.map(([, x]) => x[0])),
    face = ([, name, also]) => [name, h('small', also)],
    bar = h('div', { class: 'tabbar' });
  let now = '',
    strip; // all parts side by side, when there is room
  const items = l => l.map(([id, t, s]) => ({ t: id === now ? h('b', t) : t, s, run: () => go(id) })),
    drop = (key, label, list, on) =>
      h(
        'button',
        {
          type: 'button',
          'data-key': key,
          'aria-haspopup': 'menu',
          'aria-current': on ? 'page' : null,
          onclick: e => {
            const r = e.currentTarget.getBoundingClientRect();
            menu(r.left, r.bottom + 4, list());
          },
        },
        h('span', label),
        h('span', { class: 'down', 'aria-hidden': 'true' }),
      );
  /** Two parts by themselves, and a menu for each group. tight: the names alone. */
  const groups = tight => () =>
    h(
      'nav',
      { class: tight ? 'tabs tight' : 'tabs', 'aria-label': 'Parts of Investigate' },
      PARTS.flatMap(([group, ...l]) => {
        const on = l.find(x => x[0] === now);
        return group
          ? drop(group, on ? [on[1], h('small', group)] : group, () => items(l), on)
          : l.map(x =>
              h(
                'button',
                {
                  type: 'button',
                  'data-key': x[0],
                  'aria-current': x[0] === now ? 'page' : null,
                  onclick: () => go(x[0]),
                },
                face(x),
              ),
            );
      }),
    );
  /** The ways to show the parts, the roomiest first. */
  const ways = [
    () => {
      strip = tabs(
        all.map(x => [x[0], face(x)]),
        now,
        go,
        { of },
      );
      [...strip.children].forEach((b, i) => i && first.has(all[i][0]) && b.classList.add('begins'));
      return strip;
    },
    groups(),
    groups(true),
    () =>
      h(
        'nav',
        { class: 'tabs', 'aria-label': 'Parts of Investigate' },
        drop(
          'all',
          face(all.find(x => x[0] === now) || all[1]),
          () => PARTS.flatMap(([group, ...l]) => [group && { head: group }, ...items(l)]),
          true,
        ),
      ),
  ];
  function draw() {
    const room = bar.clientWidth,
      held = bar.contains(document.activeElement) ? document.activeElement.dataset.key || 'on' : ''; // the keyboard is in the line
    if (!room) return; // not on screen yet
    for (const way of ways) {
      strip = null;
      const el = way();
      set(bar, el);
      if (el.scrollWidth <= room) break;
    }
    if (held)
      (bar.querySelector(`[data-key="${held}"]`) || bar.querySelector('[aria-current], [aria-selected="true"]'))?.focus({
        preventScroll: true,
      });
  }
  let wide = 0;
  new ResizeObserver(() => {
    if (bar.clientWidth === wide) return;
    wide = bar.clientWidth;
    draw();
  }).observe(bar);
  document.fonts?.addEventListener('loadingdone', draw); // letters that come later are wider or narrower
  bar.pick = id => {
    now = id;
    strip ? strip.pick(id) : draw();
  };
  return bar;
}
