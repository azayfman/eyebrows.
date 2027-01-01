// One file with everything: beside the cases (js/inv/copies.js) it takes along what else was made or chosen here, such as watch
// words, starred cameras, saved places and layers, and puts it back in another browser. Keys come along only on request, locked
// with a passphrase.
import { h, btn, modal, plural, toast } from './core/dom.js';
import { get as pref, put, everything, secret, vault, caseLock, lock, unlock } from './core/store.js';

const SETTINGS = 'settings.json',
  LOCKED = 'keys.json';
/* What stays out of the file and is never taken from one: what belongs to this browser or to this visit, and what was chosen for
   this device. What its graphics chip, its line and its screen can do says nothing about another one. */
const HERE =
    'vault shut keysgone caselock caseshut draft relay last here case sw-test copied copy.told met camera cams.at aircraft.left watch.next watch.new'.split(
      ' ',
    ),
  DEVICE = 'saver cams.auto hills.keep hills.slow sidehid'.split(' '),
  stays = k => /^(key|shut)\.|^universe\.(level|device|save|stick|folded|met)$/.test(k) || HERE.includes(k) || DEVICE.includes(k);
/* the same inside a setting that is otherwise the reader's: the heavy parts of the map, which also go off by themselves on a slow device */
const HEAVY = { looks: ['hills', 'b3d'] },
  light = (k, v) => (HEAVY[k] ? Object.fromEntries(Object.entries(v || {}).filter(([n]) => !HEAVY[k].includes(n))) : v);
/* Lists that somebody filled, with how one entry is known (nothing when it has not the shape it should have) and its name. They are
   joined with those here; for everything else the file counts. */
const word = x => typeof x === 'string' && x.trim().toLowerCase(),
  name = x => typeof x === 'string' && x,
  address = x =>
    typeof x?.ip === 'string' &&
    [x.lat, x.lon].every(n => n == null || Number.isFinite(n)) &&
    [x.ports, x.cves].every(l => l == null || Array.isArray(l)) &&
    x.ip,
  camera = x =>
    Array.isArray(x) &&
    [0, 1, 2, 3].every(i => typeof (x[i] ?? '') === 'string') &&
    x[4] === +x[4] &&
    x[5] === +x[5] &&
    `${x[0]}|${x[1]}`;
const LISTS = {
  'fus.words': [word, 'watch word'],
  'cams.mine': [camera, 'starred camera'],
  'tools.mine': [name, 'starred tool'],
  'astro.saved': [name, 'saved object in space'],
  watch: [address, 'watched address'],
  devices: [address, 'checked address'],
  views: [x => /^#\/map\/[a-z]/.test(x?.hash) && typeof x.name === 'string' && `${x.name}|${x.hash}`, 'saved view of the map'],
  'universe.visited': [name],
  'universe.recent': [name],
  'fus.briefs': [x => typeof x?.text === 'string' && Number.isFinite(x.at) && String(x.at)],
};
/* taken only where there is nothing yet: what was read here says more than what was read elsewhere */
const FIRST = ['fus.seen', 'fus.told', 'fus.talk'];

/** What was made or chosen here, by name. */
const own = () =>
  Object.fromEntries(
    Object.entries(everything())
      .filter(([k]) => !stays(k))
      .map(([k, v]) => [k, light(k, v)]),
  );
/** The lists in words, such as "2 watch words, 1 starred camera". */
const inWords = o =>
  Object.entries(LISTS)
    .filter(([k, [, what]]) => what && Array.isArray(o[k]) && o[k].length)
    .map(([k, [, what]]) =>
      plural(
        o[k].length,
        what,
        { 'saved object in space': 'saved objects in space', 'saved view of the map': 'saved views of the map' }[what],
      ),
    )
    .join(', ');
/** Changes whenever one of the lists or the home place does. '' when there is nothing of the reader's own. */
export function mark() {
  const o = everything(),
    l = [...Object.keys(LISTS).filter(k => LISTS[k][1]), 'home'].map(k => o[k]).map(v => (v?.length === 0 ? null : (v ?? null)));
  if (l.every(v => v === null)) return '';
  let n = 5381;
  for (const c of JSON.stringify(l)) n = ((n * 33) ^ c.codePointAt(0)) >>> 0;
  return n.toString(36);
}
export const hasKeys = () => !!(Object.keys(secret.all()).length || vault.exists() || pref('relay'));
/** The files that go into the ZIP beside the cases. pass: also the keys and the relay, locked with it. */
export async function parts(pass) {
  const l = [[SETTINGS, JSON.stringify({ what: 'Settings of Highbrow', at: Date.now(), settings: own() }, null, 1)]];
  if (pass)
    l.push([
      LOCKED,
      JSON.stringify({
        what: 'Keys, locked with a passphrase',
        ...(await lock({ ...secret.all(), address: pref('relay') }, pass)),
      }),
    ]);
  return l;
}
/** Whether an unpacked ZIP holds more than cases. */
export const isMore = all => all.has(SETTINGS) || all.has(LOCKED);

const read = async (all, name) => {
  try {
    const o = JSON.parse(await all.get(name).text());
    return o && typeof o === 'object' ? o : null;
  } catch {
    return null;
  }
};
const shape = v => (Array.isArray(v) ? 'list' : v === null ? 'nothing' : typeof v);
/** Joins the settings of a file with those here. Gives false when the browser would not store one of them. */
function take(o) {
  let ok = true;
  const here = everything();
  for (const [k, v] of Object.entries(o)) {
    // a file is only text from somewhere: names and shapes that this app does not use are left alone
    if (stays(k) || !/^[\w.:, -]{1,80}$/.test(k) || v === null || (here[k] != null && shape(here[k]) !== shape(v))) continue;
    if (FIRST.includes(k) && here[k]) continue;
    let next = v;
    if (LISTS[k]) {
      if (!Array.isArray(v)) continue;
      const id = LISTS[k][0],
        seen = new Set();
      next = [...(here[k] || []), ...v].filter(x => id(x) && !seen.has(id(x)) && seen.add(id(x)));
    } else if (k === 'universe.called') next = { ...v, ...here[k] };
    else if (HEAVY[k]) next = { ...here[k], ...light(k, v) };
    ok = put(k, next) && ok;
  }
  return ok;
}
/** Puts the keys of a file into use. Gives a sentence for what became of them. */
async function takeKeys(o, pass) {
  if (vault.locked())
    return 'Your keys were left out, because the ones you have here are locked. Unlock them in Settings and load the file again.';
  const keys = secret.all();
  for (const k of ['claude', 'shodan', 'relay']) if (typeof o[k] === 'string' && o[k]) keys[k] = o[k];
  if (/^https:\/\/[^\s/]+/.test(o.address || '')) put('relay', o.address);
  // they stay here as they came: locked, with the same passphrase
  if (Object.keys(keys).length && !(await vault.close(pass, keys))) return 'This browser refused to store your keys.';
  return 'Your keys are here, locked with the same passphrase.';
}

/**
 * Loads a file with everything. all: Map(path -> Blob) of the ZIP. openAll(all, tell): puts back the cases, and gives false when
 * the reader stopped it. Resolves to false when nothing was loaded.
 */
export async function load(all, openAll) {
  const s = await read(all, SETTINGS),
    keys = await read(all, LOCKED),
    cases = (await read(all, 'highbrow.json'))?.cases?.length || 0,
    settings = s?.settings && typeof s.settings === 'object' ? s.settings : null;
  if (!settings && !keys && !cases) throw new Error('This file is damaged: neither cases nor settings could be read.');
  const want = await choose({ cases, settings, keys });
  if (!want) return false;
  if (!want.settings && !want.keys) return openAll(all);
  const words = [];
  if (want.cases && !(await openAll(all, t => words.push(t)))) return false;
  if (want.settings) words.push(take(settings) ? 'Your settings are here.' : 'This browser had no room for all of the settings.');
  if (want.keys) words.push(await takeKeys(want.keys, want.pass));
  await new Promise(done => {
    const d = modal(
      'Loaded',
      words.map(w => h('p', w)),
      h('p', { class: 'note' }, 'Highbrow starts again now, so that every part uses them.'),
      h(
        'div',
        { class: 'row', style: { marginTop: '10px' } },
        btn('Go on', () => d.close(), 'hot'),
      ),
    );
    d.addEventListener('close', done);
  });
  location.reload();
  return true;
}
/** Asks what to take from the file. Resolves to { cases, settings, keys (unlocked), pass } or null. */
const choose = ({ cases, settings, keys }) =>
  new Promise(ok => {
    let done = null;
    const tick = (on, t, s) => {
        const i = h('input', { type: 'checkbox', checked: on });
        return [i, h('label', { class: 'ck' }, i, h('span', t, h('div', { class: 'fine' }, s)))];
      },
      [c, cRow] = tick(true, plural(cases, 'case'), 'With their evidence. A case that is newer here is not written over.'),
      [t, tRow] = tick(
        true,
        'Settings',
        [
          inWords(settings || {}),
          'Lists are joined with yours. For layers, units and other choices the file counts. What suits a device, such as “Save data” and the level of detail in the Universe, stays as it is here.',
        ]
          .filter(Boolean)
          .join('. '),
      ),
      [k, kRow] = tick(
        false,
        'Keys and the relay',
        'They are locked. You need the passphrase that was chosen when the file was saved.',
      ),
      pass = h('input', { type: 'password', autocomplete: 'off' }),
      passRow = h('label', { class: 'f', hidden: true, style: { margin: '8px 0' } }, 'Passphrase of the file', pass),
      said = h('p', { class: 'err', role: 'status' }),
      go = btn(
        'Go on',
        async () => {
          const o = { cases: cases > 0 && c.checked, settings: !!settings && t.checked };
          said.textContent = '';
          if (keys && k.checked) {
            go.disabled = true;
            o.keys = await unlock(keys, (o.pass = pass.value));
            go.disabled = false;
            if (!o.keys) {
              said.textContent = 'That passphrase does not fit the keys in this file.';
              return pass.focus();
            }
          }
          if (!o.cases && !o.settings && !o.keys) return (said.textContent = 'Choose at least one.');
          done = o;
          d.close();
        },
        'hot',
      ),
      d = modal(
        'What should be loaded?',
        h(
          'form',
          {
            class: 'pickone',
            onsubmit: e => {
              e.preventDefault();
              go.click();
            },
          },
          cases > 0 && cRow,
          settings && tRow,
          keys && [kRow, passRow],
          said,
          h(
            'div',
            { class: 'row', style: { marginTop: '10px' } },
            go,
            btn('Cancel', () => d.close()),
          ),
        ),
      );
    k.onchange = () => {
      passRow.hidden = !k.checked;
      if (k.checked) pass.focus();
    };
    d.addEventListener('close', () => ok(done));
  });

/** What Settings shows about it: one button to save, one to load, and whether the keys come along. */
export async function box() {
  const { copyBox } = await import('./inv/copies.js'),
    keys = h('input', { type: 'checkbox' }),
    pass = h('input', { type: 'password', autocomplete: 'new-password' }),
    passRow = h(
      'label',
      { class: 'f', hidden: true },
      'Passphrase for the file, at least 8 characters. It cannot be recovered.',
      pass,
    );
  keys.onchange = () => {
    if (keys.checked && vault.locked()) {
      keys.checked = false;
      return toast('Your keys are locked. Unlock them first, at the top of Settings.', 'bad');
    }
    passRow.hidden = !keys.checked;
    if (keys.checked) pass.focus();
  };
  return [
    h(
      'p',
      { class: 'note' },
      'What you make here is kept in this browser only. One file holds all of it: your cases with their evidence, watch words, starred cameras, saved places, layers and other settings. Load that file on your phone or another computer to have everything there too.',
    ),
    h(
      'p',
      { class: 'note openfile', hidden: !caseLock.on() }, // js/settings.js shows it when the lock is put on there
      'The file itself is not locked: whoever has it can read the cases in it. Keep it in a safe place.',
    ),
    hasKeys() && [
      h('label', { class: 'ck' }, keys, h('span', 'Take my keys and the relay along, locked with a passphrase')),
      passRow,
    ],
    copyBox({
      names: ['Save everything to a file', 'Load from a file'],
      pass() {
        if (!keys.checked) return;
        if (pass.value.length >= 8) return pass.value;
        pass.focus();
        throw new Error('Choose a passphrase of at least 8 characters for the keys, or leave them out.');
      },
    }),
  ];
}
