// The Help window: things to try, what each part is for, keys, marks and how to install it. And the welcome on the very first visit.
import { h, btn, modal, toast, compact } from './core/dom.js';
import { goer } from './find.js';
import { LAYERS } from './map/layers.js';

const row = (a, b) => [h('dt', a), h('dd', b)],
  keys = (...l) => l.map((k, i) => [i > 0 && ' ', h('kbd', k)]);

/** open(address): goes there and resolves when the screen is there. */
export function show(open) {
  if (document.querySelector('dialog[open][aria-label="Help"]')) return;
  const go = goer(open),
    touch = matchMedia('(pointer: coarse)').matches,
    apple = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1),
    installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const TRY = [
    ['See the earthquakes of this week', () => go.layer({ id: 'quakes', group: 'hazard' })],
    ['Watch a live camera', () => open('#/cameras')],
    ['Look for crimes near a place', () => open('#/map/crime/near')],
    ['Read what stands out in the world today', () => open('#/fusion/over')],
    ['See the sky above you tonight', () => open('#/astro/sky')],
    ['Fly to Saturn', () => go.thing('saturn')],
    ['Find out what is behind a website', () => go.lookup('network', 'domain', '')],
    ['Look into a company', () => go.lookup('corporate', 'org', '')],
    ['Find out where a photo was taken', () => open('#/investigate/geoint')],
    ['Plan a drive past fewer plate readers', () => go.screen(['surveillance', 'route'])],
  ];
  const d = modal(
    'Help',
    h(
      'p',
      'Highbrow shows what is happening in the world and in space, and helps you look into things. It uses public sources only, and what you save stays on this device.',
    ),
    h('h3', 'Ten things to try'),
    h(
      'div',
      { class: 'tries' },
      TRY.map(([name, run]) =>
        btn(name, () => {
          d.close();
          Promise.resolve(run()).catch(e => toast(`That could not be opened. ${e.message}`, 'bad'));
        }),
      ),
    ),
    h(
      'p',
      { class: 'note' },
      'The box ',
      h('b', compact() ? 'Find…' : 'Find anything…'),
      ' at the top knows places, airport codes, map layers, screens, planets and stars, and offers to look up websites, addresses and companies. While you type nothing is sent anywhere. When you press Go for something it does not know, your words go to OpenStreetMap.',
    ),
    h('h3', 'What each part is for'),
    h(
      'dl',
      { class: 'helps' },
      row(
        'Map',
        `The world with ${Object.keys(LAYERS).length} layers, from ships and fires to cameras and internet outages. Tick a layer to see it, press a mark to read about it. The sections above the map (Crime, Internet, Economy and so on) each bring the layers and a board that belong together.`,
      ),
      row('Cameras', 'Public cameras near a place you choose, those with live video first.'),
      row('Astro', 'Where the planets are, the sky above you, space pictures, and a universe you can fly through.'),
      row(
        'Investigate',
        'Look up a website, company, ship or name in public registers and collect what you find on a graph. Photos and places can be checked here too.',
      ),
      row(
        'Fusion Center',
        'The news and alerts of the last days in one list, with what is new and what belongs together. You can give it words to watch for.',
      ),
    ),
    h('h3', 'On the map'),
    h(
      'ul',
      { class: 'plain' },
      h(
        'li',
        h('b', 'To clear it: '),
        'press “Hide all” above the map. The same button then says “Show again” and brings everything back.',
      ),
      h(
        'li',
        h('b', 'To let go of something you chose: '),
        'press “Close” on its card, or an empty spot on the map',
        touch ? '.' : ', or the Esc key.',
      ),
      h('li', h('b', 'For more room: '), touch ? 'press “Map” at the bottom.' : 'press “Hide panels” at the top.'),
      h(
        'li',
        h('b', 'To begin again: '),
        touch
          ? 'press the globe on the map for the whole Earth, and “Usual layers” above it when nothing is shown.'
          : 'press “Reset map” at the top. It brings back the whole globe, the panels and the usual layers.',
      ),
    ),
    h('h3', 'What the marks mean'),
    h(
      'dl',
      { class: 'helps' },
      row(
        'Copy from 3 hours ago',
        'This source does not let web pages read it, so a copy is made for you every few hours. The time says how old it is.',
      ),
      row('failed, No answer', 'The source did not reply. What is missing is not counted, and you can try again.'),
      row('Move closer', 'There is too much to show from far away. Zoom in and it loads.'),
      row(
        'Certain, Likely, Name match only',
        'How sure a link between two things is. “Name match only” may be somebody else with the same name.',
      ),
      row('A dot on Settings', 'A newer version of Highbrow is ready. Open Settings and press Reload.'),
    ),
    !touch && [
      h('h3', 'Keys'),
      h(
        'dl',
        { class: 'helps' },
        row(keys('/'), 'Find anything, from every screen. Ctrl or ⌘ with K does the same.'),
        row(keys('Esc'), 'Closes a window or a list, and lets go of what was chosen'),
        row([keys('+', '−'), ' and arrows'], 'Zoom and move the map, the sky and the graph, after you have clicked on them'),
        row(keys('Enter'), 'On the map: what is in the middle of the screen'),
        row(keys('N'), 'On the map: a list of what is in view'),
        row(keys('?'), 'This window. In the Universe: how to fly'),
      ),
    ],
    h('h3', apple ? 'On your home screen' : 'As an app'),
    installed
      ? h('p', 'It is installed on this device already.')
      : apple
        ? h(
            'ol',
            { class: 'plain' },
            h('li', 'Open this page in Safari and press ', h('b', 'Share'), ' (the square with an arrow).'),
            h('li', 'Choose ', h('b', 'Add to Home Screen'), ', then Add.'),
            h(
              'li',
              'Open Highbrow from there. It fills the screen, starts without a connection, and Safari does not clear what you saved.',
            ),
          )
        : h(
            'p',
            'Your browser can install Highbrow like an app: look for “Install” in its menu or in the address bar. On an iPhone, open it in Safari, press Share and choose “Add to Home Screen”.',
          ),
    h(
      'p',
      { class: 'note' },
      'The home screen copy keeps its own cases and settings. Take them along with “Save everything to a file” in Settings.',
    ),
    h(
      'div',
      { class: 'row', style: { marginTop: '12px' } },
      btn('Open Settings', () => (d.close(), dispatchEvent(new Event('hb:settings')))),
    ),
  );
}

/** A card in a corner on the very first visit. It asks for nothing, and goes away by itself once somebody goes on. */
export function welcome(open) {
  const el = h(
      'aside',
      { class: 'hello', 'aria-label': 'Welcome' },
      h('b', 'Welcome to Highbrow'),
      h('p', 'The world and space in one place: live maps, cameras, the night sky and public records. Not sure where to begin?'),
      h(
        'div',
        { class: 'row' },
        btn('Show me ten things to try', () => (gone(), show(open)), 'hot sm'),
        btn('No thanks', () => gone(), 'sm'),
      ),
    ),
    gone = () => {
      el.remove();
      removeEventListener('hashchange', gone);
      clearTimeout(late);
    },
    late = setTimeout(gone, 9e4);
  addEventListener('hashchange', gone);
  document.body.append(el);
  return el;
}
