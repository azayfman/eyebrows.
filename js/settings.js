// The Settings window. Loaded when it is first opened.
import { h, set, btn, modal, link, spinner, toast, when } from './core/dom.js';
import { get as pref, put, secret, vault, caseLock, room, persist, IDLE } from './core/store.js';
import { imperial, setUnits } from './core/units.js';
import { saving, setSaving } from './core/saver.js';
import { choices, choose, mayLook, mostLooks, setLook, testKey } from './core/claude.js';
import * as update from './core/update.js';
import { allowance } from './map/aloft.js';

const mb = n => (n < 1e6 ? 'less than 1 MB' : n < 1e9 ? Math.round(n / 1e6) + ' MB' : (n / 1e9).toFixed(1) + ' GB');
const answer = t => {
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
};
/** What the version line says after a look for a newer one. */
const SAID = {
  same: 'This is the newest version.',
  unknown: 'That could not be found out. Check the connection and try again.',
  new: 'A newer version is ready.',
};
/** Opens the window. at: the heading or button to show first, such as "Load from a file". */
export function show(at) {
  if (document.querySelector('dialog[open][aria-label="Settings"]')) return;
  // While the keys are locked their boxes cannot be filled in: what is in the lock is not known, so saving would throw it away.
  // They can also be opened, locked or changed in another tab while this window is open, see look().
  let locked;
  const address = pref('relay', ''),
    filled = new Map(), // box -> what look() has written there
    // whether the reader has changed a box: what stands there is not overwritten, and only that is stored
    changed = box => box.value !== (filled.get(box) ?? box.value);
  let chose = false; // the reader has said where to keep the keys
  const field = (label, el) => h('label', { class: 'f', style: { margin: '8px 0' } }, label, el),
    key = h('input', { type: 'password', autocomplete: 'off' }),
    sh = h('input', { type: 'password', autocomplete: 'off' }),
    rel = h('input', {
      value: address,
      placeholder: 'https://your-relay.example.workers.dev',
      inputmode: 'url',
      autocomplete: 'off',
    }),
    relKey = h('input', { type: 'password', autocomplete: 'off' }),
    pass = h('input', { type: 'password', autocomplete: 'new-password' }),
    how = h(
      'select',
      { 'aria-label': 'Where to keep the keys' },
      h('option', { value: 'tab' }, 'Forget them when this tab closes'),
      h('option', { value: 'pass' }, 'Keep them, locked with a passphrase'),
      h('option', { value: 'open' }, 'Keep them without a lock'),
    ),
    passF = field('Passphrase. It cannot be recovered; if you forget it, enter the keys again.', pass),
    risk = h(
      'p',
      { class: 'err' },
      'Any other page on ',
      location.host,
      ' could read keys kept without a lock. On GitHub Pages that means every site of the same account.',
    ),
    only = h(
      'p',
      { class: 'note' },
      'This passphrase locks the keys only. Cases and evidence have a lock of their own, see “A lock for your cases”.',
    ),
    relayMsg = h('p', { class: 'note', role: 'status' }),
    keyMsg = h('p', { class: 'note', role: 'status' }),
    shMsg = h('p', { class: 'note', role: 'status' }),
    newMsg = h('p', { class: 'note', role: 'status' }),
    roomMsg = h('p', { class: 'note' }, '…'),
    copies = h('div', { class: 'col' }, spinner('One moment…')),
    caseBox = h('div', { class: 'col' }, spinner('One moment…')),
    open = h('p', { class: 'note', style: { marginTop: '8px' } });
  /** Who can read what is stored here. */
  const sayOpen = () => {
    const pages = [
      'any other page on ',
      location.host,
      /\.github\.io$/.test(location.host) ? ', which means every site of the same GitHub account. ' : '. ',
    ];
    set(
      open,
      caseLock.on()
        ? [
            h('b', 'Your cases and evidence are locked.'),
            ' While they are, only how many there are, how large they are and their case numbers can be seen, and a case number holds the day the case was started. Settings, watch words and briefings still lie open in this browser for whoever uses it, and for ',
          ]
        : [
            h('b', 'Cases, evidence and settings lie open in this browser.'),
            ' Whoever uses it on this device can read them. So could ',
          ],
      pages,
      caseLock.on() ? '' : 'You can lock your cases below.',
    );
    copies.querySelector('.openfile')?.toggleAttribute('hidden', !caseLock.on());
  };
  sayOpen();
  const showHow = () => {
    passF.hidden = locked || how.value !== 'pass';
    risk.hidden = how.value !== 'open';
    only.hidden = how.value !== 'pass';
  };
  how.onchange = () => {
    chose = true;
    showHow();
  };

  const cleanRelay = () => rel.value.trim().replace(/\/+$/, '');
  /** What the answer of the relay says about the live aircraft: whether it knows both sources, and how much is left of the first. */
  const aboutAircraft = said => {
    const a = allowance();
    return [
      !said.includes('opendata.adsb.fi') &&
        ' It is an older one: with the newest relay/worker.js it also has a second source for live aircraft, for when the first has given all its answers of the day.',
      a && ` ${a.left} of ${a.of} free questions for live aircraft are left today.`,
    ]
      .filter(Boolean)
      .join('');
  };
  const testRelay = async () => {
    const u = cleanRelay();
    if (!/^https:\/\/[^\s/]+/.test(u)) return set(relayMsg, 'The relay address must start with https://');
    set(relayMsg, 'Asking the relay…');
    try {
      const r = await fetch(u + '/?ping', {
          headers: relKey.value.trim() ? { 'X-Relay-Key': relKey.value.trim() } : {},
          signal: AbortSignal.timeout(15000),
        }),
        t = (await r.text()).slice(0, 2000),
        says = r.ok && answer(t);
      if (!says?.ok)
        return set(
          relayMsg,
          r.headers.get('X-Relay')
            ? 'The relay answered: ' + t.slice(0, 300)
            : 'Something answers there, but it is not this relay.',
        );
      const open = says.password === false,
        silent = says.password === undefined;
      set(
        relayMsg,
        says.password ? 'The relay works, and only with its password.' : 'The relay works.',
        aboutAircraft(t),
        (open || silent) && [
          ' ',
          h(
            'b',
            { class: 'warn' },
            open
              ? 'It has no password: anyone who finds the address can use up your free allowance. Step 5 in relay/worker.js says how to set one.'
              : 'It cannot say whether it has a password. The current relay/worker.js does.',
          ),
        ],
      );
    } catch {
      set(relayMsg, 'No answer. Check the address, and that the worker is deployed with the current relay/worker.js.');
    }
  };
  /** What is wrong with the Claude key as it stands there, or nothing. */
  const oddKey = () => {
    const k = key.value.trim();
    if (!k || /^sk-ant-[\w-]{4,}$/.test(k)) return '';
    return 'That is not a Claude key. One starts with sk-ant- and has no spaces. Copy it from the Claude Console once more.';
  };
  const testClaude = async () => {
    const odd = oddKey();
    if (odd || !key.value.trim()) {
      key.focus();
      return set(keyMsg, odd || 'Enter a key first.');
    }
    set(keyMsg, 'Asking Anthropic…');
    set(keyMsg, await testKey(key.value.trim()));
  };
  const testShodan = async () => {
    const k = sh.value.trim();
    if (!k) return set(shMsg, 'Enter a key first.');
    set(shMsg, 'Asking Shodan…');
    try {
      const r = await fetch('https://api.shodan.io/api-info?key=' + encodeURIComponent(k), {
          signal: AbortSignal.timeout(15000),
        }),
        d = r.ok && (await r.json());
      set(
        shMsg,
        r.status === 401
          ? 'Shodan did not accept the key.'
          : !d
            ? `Shodan has a fault right now (${r.status}). Try again later.`
            : `The key works.${d.query_credits >= 0 ? ` Searches left this month: ${d.query_credits}.` : ''}`,
      );
    } catch {
      set(shMsg, 'Shodan did not answer. Check the connection.');
    }
  };
  const save = async () => {
    look(); // another tab may have changed them, and a sleeping one is not told
    const u = cleanRelay();
    // everything is checked before anything is stored
    if (u && !/^https:\/\/[^\s/]+/.test(u)) {
      rel.focus();
      return toast('The relay address must start with https://', 'bad');
    }
    // only what was changed here: another tab may have stored a newer address meanwhile
    const keepAddress = () => u === address || put('relay', u || undefined);
    // The boxes say nothing about keys that are in the lock. Only the address can have changed; the lock and what is in it stay as they are
    if (locked || vault.locked()) {
      if (boxes.some(([b]) => changed(b))) return askFirst();
      if (!keepAddress()) return toast('This browser refused to store the settings.', 'bad');
      dispatchEvent(new Event('hb:keys'));
      d.close();
      return toast(vault.locked() ? 'Saved. Your keys stay locked.' : 'Saved');
    }
    const odd = oddKey();
    if (odd) {
      key.focus();
      return toast(odd, 'bad');
    }
    const mine = boxes.filter(([b]) => changed(b)).map(([b, k]) => [k, b.value.trim()]), // what was typed or emptied here
      v = { ...secret.all(), ...Object.fromEntries(mine) },
      some = Object.values(v).some(Boolean),
      newPass =
        how.value === 'pass' &&
        some &&
        (pass.value || !vault.exists() || vault.lacks() || mine.some(([k, x]) => x !== secret.get(k)));
    if (newPass && pass.value.length < 8) {
      pass.focus();
      return toast(
        vault.exists()
          ? 'The lock does not hold these keys yet. Enter the passphrase to lock them again, at least 8 characters.'
          : 'Choose a passphrase of at least 8 characters.',
        'bad',
      );
    }
    /* Another tab keeps another key openly under one of these names, and it would go or be written over now. The box does not show it. */
    const openly = how.value === 'open',
      all = chose || how.value === 'pass',
      goes = secret.twins().filter(k => (all ? true : mine.some(([n, x]) => n === k && (!x || openly)))),
      removed = pref('keysgone', {}).at,
      spare = [];
    // where the box is empty now, there is no key of this tab to choose
    for (const [l, ask] of [
      [goes.filter(k => openly && v[k]), oneOpen],
      [goes.filter(k => !(openly && v[k])), alsoOpen],
    ]) {
      const yes = !l.length || (await ask(l));
      if (yes === null) return; // closed without an answer
      if (!yes) spare.push(...l);
    }
    let ok = keepAddress();
    if (newPass) ok = ok && (await vault.close(pass.value, v, { spare }));
    else if (ok) {
      // The others stay where they are, unless all are to be kept in another way from now on. What another tab has stored openly
      // since stays as well
      ok = secret.put(all ? v : Object.fromEntries(mine), openly, { beside: !chose && how.value === 'tab', spare });
      if (ok && (how.value !== 'pass' || !some)) vault.drop();
    }
    if (!ok && vault.locked()) return askFirst(); // another tab was faster
    if (!ok && pref('keysgone', {}).at !== removed)
      return toast('Another tab has removed the keys meanwhile, so nothing was stored.', 'bad');
    if (!ok)
      return toast(
        'This browser refused to store that, so your keys stay as they were. A private window, blocked site data or a full device can cause this.',
        'bad',
      );
    dispatchEvent(new Event('hb:keys'));
    d.close();
    toast('Saved');
  };
  /** Asks a question about the keys with these names. yes, no: what the buttons say. Gives true, false, or null when it is closed. */
  const askKeys = (title, words, names, yes, no) =>
    new Promise(done => {
      const what = names.map(k => ({ claude: 'Claude key', shodan: 'Shodan key', relay: 'relay password' })[k]),
        q = modal(
          title,
          h('p', words(what.join(' and another '))),
          h(
            'div',
            { class: 'row', style: { marginTop: '12px' } },
            btn(yes, () => (done(true), q.close()), 'hot'),
            btn(no, () => (done(false), q.close())),
          ),
        );
      q.addEventListener('close', () => done(null));
    });
  /** This tab has keys of its own, and the lock holds others under the same names. Gives true when those are to be used. */
  const whichKeys = names =>
      askKeys(
        'Which one do you want to use?',
        w =>
          `This tab has another ${w} than the lock. If you go on with the one of this tab, it takes the place of the one in the lock the next time you press Save.`,
        names,
        'The one in the lock',
        'The one of this tab',
      ),
    /** Another key than the one of this tab is kept openly. Gives true when it may go too. */
    alsoOpen = names =>
      askKeys(
        'Remove the openly kept key too?',
        w => `This browser also keeps another ${w} openly, perhaps from another tab. This tab uses its own.`,
        names,
        'Remove it too',
        'Keep it',
      ),
    /** Only one key of a name can be kept openly. Gives true when it is the one of this tab. */
    oneOpen = names =>
      askKeys(
        'Which one do you want to keep?',
        w => `This browser already keeps another ${w} without a lock, perhaps from another tab, and there is room for one. If that one stays, yours is gone when you close this tab.`, // prettier-ignore
        names,
        'The one of this tab',
        'The other one',
      );
  let opening = false;
  const unlock = h(
    'form',
    {
      class: 'row',
      style: { margin: '10px 0' },
      onsubmit: async e => {
        e.preventDefault();
        if (opening) return; // Enter pressed twice: working out the key takes a moment
        opening = true;
        const words = e.target.elements[0].value,
          open = await vault.open(words, whichKeys).catch(e => e);
        opening = false;
        if (open instanceof Error) return toast(open.message, 'bad');
        if (open) {
          // many people use the same words for both
          if (caseLock.shut()) await import('./core/sealed.js').then(m => m.enter(words)).catch(console.error);
          e.target.reset();
          dispatchEvent(new Event('hb:keys')); // now they can be seen and changed: turned() fills the boxes
          gate.firstChild?.focus();
          toast('Keys unlocked for this tab');
        } else toast('That passphrase does not fit.', 'bad');
      },
    },
    h(
      'label',
      { class: 'f grow' },
      'Your keys are locked. Passphrase',
      h('input', { type: 'password', autocomplete: 'current-password' }),
    ),
    btn('Unlock', null, 'hot', { type: 'submit' }),
  );
  const gate = h('div'),
    beside = h(
      'p',
      { class: 'note', hidden: true },
      'Another key is kept without a lock, and it is in use while these are locked.',
    ),
    tests = [btn('Test the key', testClaude, 'sm'), btn('Test the key', testShodan, 'sm')],
    unlocked = h(
      'div',
      { class: 'row', style: { margin: '8px 0' } },
      h(
        'span',
        { class: 'note grow' },
        `Your keys are open in this tab. They are locked again when you close it, after ${IDLE} hours without a touch, or now.`,
      ),
      btn('Lock the keys now', () => {
        if (vault.lacks()) {
          pass.focus();
          return toast(
            'One of your keys is not in the lock yet and would be lost. Enter the passphrase below and press Save first.',
            'bad',
          );
        }
        vault.shut();
        dispatchEvent(new Event('hb:keys'));
        d.close();
        toast('Your keys are locked, also in any other open tab.');
      }),
    );
  const boxes = [
    [key, 'claude', 'sk-ant-…'],
    [sh, 'shodan', ''],
    [relKey, 'relay', ''],
  ];
  /** Fills the boxes for the keys, or closes them while the keys are locked. all: also those that the reader has changed. */
  const look = all => {
    const before = locked;
    locked = vault.locked();
    for (const [box, k, eg] of boxes) {
      if (all === true || !changed(box)) {
        box.value = locked ? '' : secret.get(k);
        filled.set(box, box.value);
      }
      box.disabled = locked;
      box.placeholder = locked ? 'Locked. Unlock your keys above to see or change it.' : eg;
    }
    for (const b of tests) b.disabled = locked;
    how.disabled = locked;
    // nobody is made to keep a key openly because another tab does so: that is for whoever types it to say
    if (!chose && (before === undefined || vault.exists() || !boxes.some(([b]) => changed(b))))
      how.value = vault.exists() ? 'pass' : secret.anyKept() ? 'open' : 'tab';
    pass.placeholder = vault.exists() && !locked ? 'Leave empty to keep the one you have' : '';
    // not just hidden, or a browser would offer a password for it
    if (locked !== before)
      set(gate, locked ? unlock : before && h('p', { class: 'note', tabindex: -1 }, 'Your keys are open now.'));
    beside.hidden = !(locked && secret.anyKept());
    unlocked.hidden = locked || !vault.exists();
    showHow();
  };
  look();
  /** Something was typed, and meanwhile another tab has made a lock or changed what is in it. Saving would throw one of the two away. */
  const askFirst = () => {
    look();
    unlock.scrollIntoView({ block: 'center' });
    unlock.elements[0].focus({ preventScroll: true });
    toast('Your keys were locked or changed meanwhile. Unlock them first, then press Save. What you typed stays here.', 'bad');
  };
  const news = h('div', { class: 'newer', hidden: true }),
    showNews = (yes = update.waiting()) => {
      news.hidden = !yes;
      if (yes)
        set(
          news,
          h('span', { class: 'grow' }, 'A newer version of Highbrow is ready. '),
          btn('Reload', () => update.useNew(), 'hot sm'),
        );
    },
    ver = update.version();
  showNews();
  const d = modal(
    'Settings',
    news,
    h('h3', 'Kilometres or miles'),
    h(
      'select',
      { 'aria-label': 'Units', onchange: e => setUnits(e.target.value === 'us') },
      h('option', { value: 'km', selected: !imperial() }, 'Kilometres, metres and Celsius'),
      h('option', { value: 'us', selected: imperial() }, 'Miles, feet and Fahrenheit'),
    ),
    h('p', { class: 'note' }, 'Used everywhere from now on, in space too. What is very far away stays in light years.'),
    h('h3', 'Dark or light'),
    h(
      'select',
      {
        'aria-label': 'Dark or light',
        onchange: e => {
          put('look', e.target.value === 'dark' ? undefined : e.target.value);
          dispatchEvent(new Event('hb:look')); // js/look.js
        },
      },
      [
        ['dark', 'Dark'],
        ['light', 'Light'],
        ['device', 'As this device has it'],
      ].map(([v, t]) => h('option', { value: v, selected: v === pref('look', 'dark') }, t)),
    ),
    h('p', { class: 'note' }, 'Light is easier to read in the sun. Maps, the graph and pictures of the sky stay dark.'),
    h('h3', 'Save data'),
    h(
      'label',
      { class: 'ck' },
      h('input', { type: 'checkbox', checked: saving(), onchange: e => setSaving(e.target.checked) }),
      'Load no pictures ahead',
    ),
    h(
      'p',
      { class: 'note' },
      'Good away from Wi-Fi. The map then only fetches the photos on the screen. Moving and coming closer shows them a little later.',
    ),
    h('h3', 'Keys and the relay'),
    h('p', { class: 'note' }, 'Everything works without these. Each one adds something.'),
    gate,
    beside,
    h('h3', 'Claude'),
    h(
      'p',
      { class: 'note' },
      'Written analysis, questions about a graph, and the analyst in the Fusion Center. Needs your own API key from ',
      link('the Claude Console', 'https://platform.claude.com/settings/keys'),
      '. You pay for what you use. Questions, and the graph or feed they are about, are sent to Anthropic.',
    ),
    h(
      'p',
      { class: 'note' },
      'Make a key only for Highbrow, and set a ',
      link('monthly limit', 'https://platform.claude.com/settings/limits'),
      ' in the Console. Then a key that gets lost cannot cost much, and you can delete it there without touching anything else.',
    ),
    field('Claude API key', key),
    h('div', { class: 'row' }, tests[0], keyMsg),
    field(
      'Which Claude answers',
      h(
        'select',
        { onchange: e => choose(e.target.value) },
        choices().map(c => h('option', { value: c.name, selected: c.on }, `${c.name}: ${c.price} for a briefing`)),
      ),
    ),
    h(
      'p',
      { class: 'note' },
      'A briefing of the Fusion Center is the longest question there is; most cost less. The cheaper ones read the same material, but they make more mistakes and miss more. Each button shows its price first. Counts from the next question on.',
    ),
    h(
      'label',
      { class: 'ck' },
      h('input', { type: 'checkbox', checked: mayLook(), onchange: e => setLook(e.target.checked) }),
      'Claude may look things up in this app',
    ),
    h(
      'p',
      { class: 'note' },
      `Lists, layers of the map, reported crimes and a few public registers, at most ${mostLooks} times for one question. You see each step, and are asked before a name is sent to another website.`,
    ),
    h('h3', 'Relay'),
    h(
      'p',
      { class: 'note' },
      'Some free sources refuse web pages from other sites: live aircraft, three months of world news and the roads of California. A small relay you run yourself fixes that. The file ',
      link('relay/worker.js', 'https://github.com/azayfman/eyebrows./blob/main/relay/worker.js', { class: 'mono' }),
      ' explains how to set one up on a free Cloudflare account.',
    ),
    field('Relay address', rel),
    field('Relay password, if you set one', relKey),
    h('div', { class: 'row' }, btn('Test the relay', testRelay, 'sm'), relayMsg),
    h('h3', 'Shodan'),
    h('p', { class: 'note' }, 'Optional. Turns on the full Shodan record for an internet address.'),
    field('Shodan key', sh),
    h('div', { class: 'row' }, tests[1], shMsg),
    h('h3', 'Keeping the keys'),
    unlocked,
    how,
    passF,
    only,
    risk,
    h(
      'div',
      { class: 'row', style: { marginTop: '14px' } },
      btn('Save', save, 'hot'),
      btn('Remove all keys', () => {
        if (vault.locked() && !confirm('Your keys are locked. Remove them for good?')) return;
        vault.clear();
        chose = false;
        look(true);
        dispatchEvent(new Event('hb:keys'));
        toast('Keys removed, in other open tabs too. The relay address stays until you clear it.');
      }),
    ),
    h('h3', 'What others can see'),
    h(
      'p',
      { class: 'note' },
      'Every source that is asked sees your internet address, as any website does, and the web address of this page: ',
      h('b', location.host),
      /\.github\.io$/.test(location.host) ? ', which holds the name of the GitHub account. ' : '. ',
      'So a service you ask about a website, a company or an e-mail address can tell which site the question came from. The browser adds this by itself and no page can leave it out. What you type goes only to the sources that are named with each search.',
    ),
    open,
    h(
      'p',
      { class: 'note', style: { marginTop: '8px' } },
      'Only a neutral web address that nothing else uses keeps other pages out for good, and it tells the sources nothing about you: ',
      link('how to get one', 'https://github.com/azayfman/eyebrows./blob/main/README.md#what-the-sources-see'),
      '.',
    ),
    h('h3', 'A lock for your cases'),
    caseBox,
    h('h3', 'Save or move everything'),
    copies,
    h('h3', 'Space on this device'),
    roomMsg,
    h('h3', 'Version'),
    h(
      'p',
      { class: 'note' },
      ver ? `This is the version of ${when(ver.at)} (${ver.id}).` : 'This copy was not published, so it has no version number.',
    ),
    h(
      'div',
      { class: 'row' },
      btn(
        'Check for a new version',
        async () => {
          set(newMsg, 'Looking…');
          const r = await update.look();
          set(newMsg, SAID[r]);
          if (r === 'new') showNews(true);
        },
        'sm',
      ),
      btn('Reload', () => update.useNew(), 'sm'),
      newMsg,
    ),
  );
  const heard = () => showNews(),
    // the passphrase of the cases can open the keys too, and another tab or a long sleep can lock them
    turned = () => look();
  addEventListener('hb:update', heard);
  addEventListener('hb:keys', turned);
  addEventListener('storage', turned);
  d.addEventListener('close', () => {
    removeEventListener('hb:update', heard);
    removeEventListener('hb:keys', turned);
    removeEventListener('storage', turned);
  });
  const showRoom = async () => {
    const r = await room();
    if (!r) return set(roomMsg, 'This browser does not say how much space the site uses.');
    set(
      roomMsg,
      `Cases, evidence and stored copies use ${mb(r.usage)}. `,
      r.kept
        ? 'The browser has agreed to keep them.'
        : 'The browser has not promised to keep them, and may delete them when space runs low. Safari can do so after a week without a visit, unless Highbrow is on the home screen (Share, then Add to Home Screen). Save everything to a file now and then. ',
      !r.kept &&
        btn(
          'Ask it to keep them',
          async () => {
            toast(
              (await persist(true))
                ? 'The browser agreed to keep them'
                : 'The browser said no. Save everything to a file now and then.',
            );
            showRoom();
          },
          'sm',
        ),
    );
  };
  showRoom();
  /** Brings what was asked for into sight. */
  const aim = () => {
    const el = at && [...d.querySelectorAll('h3, button')].find(e => e.textContent.trim().startsWith(at));
    if (!el) return;
    el.scrollIntoView({ block: el.matches('h3') ? 'start' : 'center' });
    if (el.matches('button')) el.focus({ preventScroll: true });
  };
  aim();
  const late = () => h('p', { class: 'note' }, 'This part did not arrive. Check the connection and open Settings again.');
  caseLock
    .closed()
    .then(() => import('./caselock.js'))
    .then(
      m => (set(caseBox, m.box(sayOpen)), aim()),
      () => set(caseBox, late()),
    );
  import('./backup.js')
    .then(m => m.box())
    .then(
      b => (set(copies, b), aim()),
      () => set(copies, late()),
    );
}
