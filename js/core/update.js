// Keeps the app itself up to date: works without a connection, says when a newer version is there, and lets one ask for it.
import { btn, toast } from './dom.js';
import { get as pref } from './store.js';
import { saving } from './saver.js';

/** The version that is running: { id, at }, or null in a copy that was not published. Written by scripts/stamp.mjs. */
export const version = () => {
  const [id, at] = (document.querySelector('meta[name=version]')?.content || '').split(' ');
  return id ? { id, at } : null;
};
let reg, // the worker that stores the app; none in a private window or on a plain http address
  next, // a newer version, stored and ready
  mine, // this tab asked for the switch
  old; // another tab has switched: what this one loads from now on would belong to the newer version
export const waiting = () => !!(next || old);
export const outdated = () => !!old;
const tell = () => dispatchEvent(new Event('hb:update'));
let note;
const say = (text, label) => {
  note?.remove(); // never two of them
  note = toast([text, ' ', btn(label, useNew, 'sm')], 'stay');
};

const pause = ms => new Promise(r => setTimeout(r, ms));
/** Nothing that was changed a moment ago may be lost. */
const saved = async () => {
  const { M, flush } = await import('../inv/model.js').catch(() => ({}));
  if (M) await flush().catch(() => {});
};
/** Goes over to the newer version. */
export async function useNew() {
  await saved();
  if (!next || old) return location.reload();
  mine = true;
  next.postMessage('switch');
  setTimeout(() => location.reload(), 4000); // in case the worker does not answer
}
/** Looks for a newer version now: 'new', 'same' or 'unknown'. */
export async function look() {
  try {
    if (!reg) {
      const t = await (await fetch('./', { cache: 'no-store' })).text(),
        id = /name="version" content="(\w+)/.exec(t)?.[1];
      return !id || !version() ? 'unknown' : id === version().id ? 'same' : 'new';
    }
    await reg.update();
    const w = reg.installing;
    if (w)
      await new Promise(ok =>
        w.addEventListener('statechange', () => ['installed', 'activated', 'redundant'].includes(w.state) && ok()),
      );
    return waiting() || reg.waiting ? 'new' : 'same';
  } catch {
    return 'unknown';
  }
}

/** Text in a box that no case or list has taken over yet would be gone after a reload. */
const busy = () =>
  !!document.querySelector('dialog[open]') ||
  [...document.querySelectorAll('textarea')].some(t => t.value.trim() && t.value !== t.defaultValue);
/** Another tab went over to the newer version. */
function left() {
  old = true;
  tell();
  const quietly = () => document.hidden && !busy() && saved().then(() => location.reload());
  if (quietly()) return;
  document.addEventListener('visibilitychange', quietly);
  say('Highbrow was updated in another tab.', 'Reload to finish');
}

/** ready: a promise that ends when the first screen can be used. */
export function start(ready) {
  if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || pref('sw-test'))) return;
  const sw = navigator.serviceWorker;
  let had = !!sw.controller; // without one this is the first visit, and what takes over is this same version
  sw.addEventListener('controllerchange', () => {
    if (mine) return location.reload();
    if (had) left();
    had = true;
  });
  const offer = w => {
    if (!sw.controller || !w) return;
    next = w;
    // straight after opening nothing can be lost, so the switch happens by itself
    if (performance.now() < 5000) return useNew();
    tell();
    say('A newer version of Highbrow is ready.', 'Reload');
  };
  // all files of the first visit are named to the worker, and the usual list is too short for that
  performance.setResourceTimingBufferSize?.(3000);
  addEventListener('load', async () => {
    /* On a first visit the worker loads the whole app. It takes what the page has loaded already, but what the page is loading at that
       very moment Safari would fetch twice, so the first screen comes first. */
    if (!had) await Promise.race([ready, pause(20000)]).then(() => pause(1000));
    try {
      reg = await sw.register('sw.js');
      if (reg.waiting) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => w.state === 'installed' && offer(w));
      });
      // once this visit has settled, the data it loaded and the larger libraries are stored too
      sw.ready.then(r =>
        setTimeout(
          () => {
            r.active?.postMessage({
              had: performance
                .getEntriesByType('resource')
                .map(x => x.name)
                .filter(u => u.includes('/data/') || u.endsWith('/js/universe/engine.js')),
            });
            if (!saving()) r.active?.postMessage('later');
          },
          pref('sw-test') ? 1500 : 12000,
        ),
      );
      let asked = Date.now();
      const ask = () => {
        if (document.hidden || Date.now() - asked < 36e5 - 5000) return;
        asked = Date.now();
        reg.update().catch(() => {});
      };
      setInterval(ask, 36e5);
      document.addEventListener('visibilitychange', ask); // an app on a phone sleeps for days between two looks at it
    } catch {
      /* the site works without it */
    }
  });
}
