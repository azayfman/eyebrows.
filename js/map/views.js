// Where the map is, as an address: #/map/world/@48.8600,2.3500,12z with the layers that are on and what is chosen. It can be kept as a
// bookmark, sent to a phone or to somebody else, and the browser's Back leads to the place before. Views one wants to come back to
// are saved in a list on this device.
import { h, set, btn, modal, day } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';

const near = (x, d) => +(+x).toFixed(d);
/**
 * Writes an address. view: { lat, lon, zoom, bearing }, or nothing when it must not say where the map is; on: layers; by: the measure the
 * countries are coloured by; item: 'layer~key'; place: { lat, lon, name, wide }, without a name for a spot somebody pressed. wide:
 * 'country' or 'area' when it is no single place.
 */
export function viewAddress(module, { view, on, by, item, place } = {}) {
  const more = new URLSearchParams();
  if (on) more.set('on', on.join());
  if (by) more.set('by', by);
  if (item) more.set('item', item);
  if (place) more.set('place', [near(place.lat, 5), near(place.lon, 5), ...(place.name ? [place.name.slice(0, 80)] : [])].join());
  if (place?.wide) more.set('wide', place.wide);
  let at = '@';
  if (view) {
    const d = view.zoom < 6 ? 2 : view.zoom < 12 ? 4 : 5,
      turn = Math.round(view.bearing || 0);
    at += `${near(view.lat, d)},${near(view.lon, d)},${near(view.zoom, 1)}z${turn ? `,${turn}r` : ''}`;
  }
  // commas and the like may stand in an address as they are, and are easier to read
  const q = more.size
    ? '?' + String(more).replace(/%2C/g, ',').replace(/%7E/g, '~').replace(/%3A/g, ':').replace(/%40/g, '@')
    : '';
  return `#/map/${module}${at.length > 1 || q ? '/' + at + q : ''}`;
}
/** What such an address says, in the same words, or null when it says nothing of the kind. */
export function readView(hash) {
  const m = /^#\/map\/([a-z]+)(?:\/[^@?]*)?\/@([^?]*)(?:\?(.*))?$/.exec(hash);
  if (!m) return null;
  const q = new URLSearchParams(m[3] || ''),
    [, lat, lon, zoom, , turn] = /^(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)z(,(-?\d+)r)?$/.exec(m[2]) || [],
    p = /^(-?[\d.]+),(-?[\d.]+)(?:,(.*))?$/.exec(q.get('place') || ''),
    good = (la, lo) => Math.abs(+la) <= 90 && Math.abs(+lo) <= 180;
  return {
    module: m[1],
    view: good(lat, lon) && +zoom >= -6 && +zoom <= 22 ? { lat: +lat, lon: +lon, zoom: +zoom, bearing: +turn || 0 } : null,
    on: q.has('on') ? q.get('on').split(',').filter(Boolean) : null,
    by: q.get('by') || '',
    item: q.get('item') || '',
    place: p && good(p[1], p[2]) ? { lat: +p[1], lon: +p[2], name: p[3] || '', wide: q.get('wide') || '' } : null,
  };
}
/** Whether two addresses are the same screen of the map, wherever on the Earth it stands. Crime has addresses of its own. */
export const sameMap = (a, b) => {
  const [x, y] = [a, b].map(t => /^#\/map\/([a-z]+)/.exec(t || '')?.[1]);
  return !!x && x === y && x !== 'crime';
};
const BARE = '#/map/world'; // what an address without any words means
/**
 * Keeps the address of the page in step with the map, without filling the browser's history. Nothing is written before the reader has
 * done something: see used(). at(): the section whose address may be written, or nothing while another screen is open. now(to): what
 * viewAddress() needs, with moving: true while the map moves: then only the layers are written, beside the view that stands there. to:
 * the view that it sets out for, instead of the one it shows. own: how close the map is to where the reader is, which the address never
 * says; the history of this browser notes it, for the way back.
 */
export function addressBar(at, now) {
  let busy = false,
    timer = 0,
    due = false, // it is written as soon as the press is dealt with
    /* The address that was opened or written here last. Any other one belongs to Back, Forward or a link that somebody has just pressed:
       it will be opened in a moment, on a busy phone in a second or more, and must not be written over until then. */
    mine = null,
    wrote = false, // whether it was written here
    step = false, // the next one is a new entry of the history, and Back leads from there to this one
    leaping = false,
    came = 0; // when the last entry was made, here or by somebody who came from elsewhere
  const ours = () => at() && sameMap(location.hash || BARE, '#/map/' + at());
  const write = to => {
    clearTimeout(timer);
    timer = 0;
    let s = busy && location.hash === mine && ours() && now(to);
    if (!s) return;
    const { moving } = s;
    if (moving) {
      const was = readView(mine || '');
      s = { ...was, on: s.on, by: s.by, own: history.state?.own };
      // what was chosen goes with its layer
      if (was?.item && !s.on.includes(was.item.split('~')[0])) s.item = s.place = null;
    }
    const hash = viewAddress(at(), s),
      // the mark says that the reader has been at this place, so that it is never given away
      state = { ...((!step || moving) && history.state), map: true, own: s.own };
    try {
      if (hash !== mine && step && !moving) {
        history.pushState(state, '', hash);
        dispatchEvent(new Event('hb:entry'));
      } else if (hash !== mine || s.own !== history.state?.own) history.replaceState(state, '', hash);
      mine = location.hash;
      if (moving) return; // the view itself follows when the map stands still
      wrote = true;
      step = false;
    } catch {
      // Safari allows a hundred of these in half a minute: the next one will do
    }
  };
  return {
    /** The reader has touched the map or something beside it. */
    used: () => (busy = true),
    /** Something has changed: it is written in a moment, several changes at once. */
    soon: () => busy && (timer ||= setTimeout(() => write(), 500)),
    /** The same at once, for the layers: a page that is loaded again right after a press must not bring back what was switched off. */
    now() {
      if (!busy) return;
      // as soon as the press is dealt with; several layers in one press are written once
      if (!due) queueMicrotask(() => ((due = false), write()));
      due = true;
    },
    /** An address is opened. Gives whether it is the one that was written here last: then the map shows it already. */
    opened() {
      const same = wrote && location.hash === mine;
      clearTimeout(timer);
      timer = 0;
      mine = location.hash;
      wrote = same;
      step = leaping = false;
      // who came from another part of the app, or by a link, is not there yet: what follows at once belongs to the same step
      if (!same) came = history.state?.map ? 0 : Date.now();
      return same;
    },
    /**
     * The reader goes to another place in one step: Back leads to the place before. One entry is enough for several quick steps.
     * going() has to follow.
     */
    leap() {
      busy = true;
      write();
      if (!ours()) return;
      // Back was pressed a moment ago and its place is not open yet: this one is newer, and comes after it
      if (location.hash !== mine) {
        mine = location.hash;
        came = 0;
      }
      leaping = true;
      step = Date.now() - came > 5000 && !!(readView(mine)?.view || history.state?.own != null);
      came = Date.now();
    },
    /** Where the map sets out for, { lat, lon, zoom, bearing }. So the address is right from the start, also for a Back during the flight. */
    going(to) {
      if (leaping) write(to);
      leaping = step = false;
    },
  };
}

const KEY = 'views',
  MOST = 200;
/** What was saved: [{ name, hash, at }], the newest first. */
export const savedViews = () => pref(KEY, []).filter(v => typeof v?.name === 'string' && /^#\/map\/[a-z]/.test(v.hash));
/**
 * The window with the link to this view and the views that were saved. address: of what the map shows now. name: what to call it.
 * mine: whether the map shows where the reader is. open(hash): goes to a view. picture(): makes a picture of the map.
 */
export function viewsWindow({ address, name, mine, open, picture }) {
  const list = h('div'),
    said = h('p', { class: 'note', role: 'status' }),
    full = hash => location.href.split('#')[0] + hash,
    field = h('input', { value: name, 'aria-label': 'Name of this view', maxlength: 80, required: true }),
    share = navigator.share && matchMedia('(pointer: coarse)').matches;
  async function give(hash, title, home) {
    try {
      if (share) return await navigator.share({ title, url: full(hash) });
      await navigator.clipboard.writeText(full(hash));
      said.textContent = home ? 'Copied. The link shows where you are.' : 'Copied.';
    } catch (e) {
      if (e.name !== 'AbortError') prompt('Copy this:', full(hash)); // the browser does not let a page write there
    }
  }
  function draw() {
    const l = savedViews();
    set(
      list,
      h('h3', 'Saved views'),
      l.length
        ? h(
            'ul',
            { class: 'list views' },
            l.map(v =>
              h(
                'li',
                { class: 'row nowrap' },
                h(
                  'button',
                  {
                    type: 'button',
                    class: 'item grow',
                    onclick: () => {
                      d.close();
                      open(v.hash);
                    },
                  },
                  h('span', { class: 't' }, v.name),
                  h('span', { class: 's' }, `Saved ${day(v.at)}`),
                ),
                btn(share ? 'Send' : 'Copy link', () => give(v.hash, v.name), 'sm', { 'aria-label': `Link to ${v.name}` }),
                btn(
                  'Delete',
                  () => {
                    put(
                      KEY,
                      savedViews().filter(x => x.at !== v.at),
                    );
                    draw();
                    field.focus();
                  },
                  'sm ghost',
                  { 'aria-label': `Delete ${v.name}` },
                ),
              ),
            ),
          )
        : h(
            'p',
            { class: 'note' },
            'None yet. A saved view brings back the place, how close it is, the layers and what was chosen.',
          ),
    );
  }
  const d = modal(
    'This view',
    h(
      'p',
      { class: 'note' },
      'The address of the page always holds what the map shows, so a bookmark, or the Back button, brings it back.',
      mine && ' Where you are is left out of it, and only goes into a link that you copy here.',
    ),
    h(
      'div',
      { class: 'row', style: { margin: '9px 0' } },
      btn(share ? 'Send a link to this view' : 'Copy link to this view', () => give(address, field.value, mine), 'hot'),
      btn('Make a picture of it', () => (d.close(), picture()), '', {
        title: 'With the date, the layers, the scale and the credits, to save or to keep in the case',
      }),
    ),
    said,
    h(
      'form',
      {
        class: 'row keepview',
        onsubmit: e => {
          e.preventDefault();
          put(KEY, [{ name: field.value.trim() || name, hash: address, at: Date.now() }, ...savedViews()].slice(0, MOST));
          said.textContent = 'Saved on this device.';
          draw();
        },
      },
      h('label', { class: 'grow' }, h('span', { class: 'fine' }, 'Or save it here as'), field),
      btn('Save', null, '', { type: 'submit' }),
    ),
    list,
  );
  draw();
  return d;
}
