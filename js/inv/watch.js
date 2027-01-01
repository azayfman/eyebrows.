import { plural, toast } from '../core/dom.js';
import * as G from './model.js';
import { bus } from './model.js';
import { get as pref, put, caseLock } from '../core/store.js';
import { byId, forKind } from './lookups.js';
import { lookup } from './jobs.js';
// Looking watched items up again, to see what changed.
/** Lookups left out of the checks: they bring new things every day, or never change. */
const NOT = ['posts', 'web', 'around', 'todomain', 'phone', 'shodan'];
export const checksFor = n => forKind(n.kind).filter(L => !NOT.includes(L.id) && L.fits(n));
export const EVERY = { 1: 'every hour', 6: 'every 6 hours', 24: 'once a day', 168: 'once a week' };
export const due = c => !!c.auto && c.targets?.length > 0 && Date.now() - (c.checked || 0) > (c.every || 24) * 36e5;
/* When the next round is due stands in the settings, so that js/main.js knows it without opening a case: it starts a round on every
   screen. Once a day it looks anyway, in case something changed a case by another way. */
const NEXT = 'watch.next',
  DAY = 864e5,
  when = c => (c.auto && !c.asks && c.targets?.length ? (c.checked || 0) + (c.every || 24) * 36e5 : Infinity),
  plan = cs => put(NEXT, Math.min(Date.now() + DAY, ...cs.map(when)));
bus.addEventListener('saved', () => when(G.M.c) < pref(NEXT, Infinity) && plan([G.M.c]));
/* What changed and was not looked at yet: { number of the case: [numbers of its items] }. How many they are stands on the button of
   Investigate. */
const NEW = 'watch.new',
  news = f => {
    const o = pref(NEW, {});
    f(o);
    put(NEW, Object.keys(o).length ? o : undefined);
    dispatchEvent(new Event('hb:watched'));
  };
export const unseen = id => pref(NEW, {})[id] || [];
export const unseenCases = () => Object.keys(pref(NEW, {}));
/** They were looked at. */
export const saw = id => unseen(id).length && news(o => delete o[id]);
const checking = new Set();
export const isChecking = c => checking.has(c.id);
const cutText = s => (String(s).length > 60 ? String(s).slice(0, 58) + '…' : String(s));
/** The words for what a case from a file wants to do by itself. */
export const wants = c =>
  `This case comes from a file and wants to check ${plural(c.targets.length, 'item')} by itself, ${EVERY[c.every]}. Their names then go to outside sources each time.`;
/** The answer to that: yes or no. Until then nothing is asked. */
export function allow(c, yes) {
  if (G.isGone(c) || !c.asks) return;
  c.asks = false;
  c.auto = yes;
  G.within(c, () => {
    G.log(
      yes
        ? `You allowed this case to check its watched items by itself, ${EVERY[c.every]}`
        : 'You did not allow this case to check its watched items by itself',
    );
    G.touch();
  });
  if (yes) G.flush().then(checkDue); // it goes by what is stored
}
/** What a round of lookups changed about one item, in words. */
function compare(n, results, first) {
  const names = l => l.slice(0, 6).join(', ') + (l.length > 6 ? ` and ${l.length - 6} more` : ''),
    other = e => G.node(e.a === n.id ? e.b : e.a)?.label,
    fresh = results.filter(r => !first.has(r.id) && r.ok),
    links = [...new Set(fresh.flatMap(r => r.links.filter(e => e.a === n.id || e.b === n.id).map(other)))].filter(Boolean),
    lost = [...new Set(results.flatMap(r => r.lost.map(other)))].filter(Boolean),
    facts = fresh.flatMap(r =>
      r.facts.map(k =>
        k in r.before ? `${k}: ${cutText(r.before[k])} → ${cutText(n.facts[k])}` : `${k}: ${cutText(n.facts[k])}`,
      ),
    ),
    bad = results.filter(r => !r.ok && !r.note).map(r => byId(r.id).name),
    part = results.filter(r => r.part).map(r => byId(r.id).name),
    begun = results.filter(r => first.has(r.id) && r.ok).map(r => byId(r.id).name), // without an answer it is still to come
    asked = results.length - bad.length,
    changed = links.length + lost.length + facts.length > 0;
  return {
    t: Date.now(),
    changed,
    bad: bad.length + part.length > 0,
    what:
      [
        links.length && `New: ${names(links)}`,
        facts.length && `Changed: ${names(facts)}`,
        lost.length && `No longer listed: ${names(lost)}`,
        !changed &&
          (asked
            ? `No change in ${plural(asked, 'lookup')}${bad.length || part.length ? ' that answered' : ''}`
            : 'Could not be checked'),
        begun.length && `Looked up for the first time: ${names(begun)}`,
        bad.length && `Not checked, because the source did not answer: ${names(bad)}`,
        part.length && `Only partly checked: ${names(part)}`,
      ]
        .filter(Boolean)
        .join('. ') + '.',
  };
}
/** Looks up every watched item of a case. Gives how many changed, or null when it was not done. asked: somebody waits for it. */
export async function check(c, { asked: byHand = true } = {}) {
  if (checking.has(c.id) || !c.targets.length) return null;
  const go = async () => {
    checking.add(c.id);
    const letGo = G.hold(c);
    bus.dispatchEvent(new Event('watch'));
    try {
      let changed = 0,
        asked = 0;
      c.checked = Date.now();
      for (const id of [...c.targets]) {
        const n = G.within(c, () => G.node(id));
        if (!n) continue;
        const ids = checksFor(n).map(L => L.id),
          first = new Set(ids.filter(i => !n.done?.[i]));
        if (!ids.length) continue;
        const r = await lookup([n], ids, { c, name: `Checking ${n.label}`, keep: false, told: false });
        if (G.isGone(c)) return null;
        if (r.stopped) break;
        asked++;
        G.within(c, () => {
          const m = G.node(id);
          if (!m) return;
          const x = compare(m, r.results, first);
          m.changes = [x, ...(m.changes || [])].slice(0, 20);
          if (x.changed) {
            changed++;
            news(o => (o[c.id] = [...new Set([...(o[c.id] || []), id])]));
            G.log(`Watched item ${m.label}. ${x.what}`);
          }
          G.touch();
        });
      }
      const name = c === G.M.c ? '' : ` in “${c.name || c.id}”`;
      if (asked && changed)
        toast(`Watched items${name}: ${changed} of ${asked} changed`, undefined, { t: 'Show', run: () => show(c.id) });
      // nobody on another screen has to hear that nothing happened
      else if (asked && (byHand || document.body.dataset.area === 'investigate'))
        toast(`Watched items checked${name}. See the case desk for the details.`);
      return changed;
    } finally {
      checking.delete(c.id);
      letGo();
      G.flush();
      bus.dispatchEvent(new Event('watch'));
    }
  };
  // two tabs must not ask the same questions at the same time
  if (navigator.locks) return navigator.locks.request('hb-check-' + c.id, { ifAvailable: true }, l => (l ? go() : null));
  return go();
}
/** Opens a case at its watched items. */
export async function show(id) {
  if (id !== G.M.c.id && !(await G.open(id))) return;
  await (await import('./desk.js')).ask('case', 'over');
  for (let i = 0, el; i < 60 && !el; i++) {
    await new Promise(r => setTimeout(r, 50));
    el = document.querySelector('.watchbox');
    (el?.querySelector('li.new') || el)?.scrollIntoView({ block: 'center' });
  }
}
let round = null;
/** Checks every saved case that asked for it and whose time has come. It never asks for the passphrase: locked cases wait. */
export const checkDue = () =>
  (round ||= (async () => {
    if (!navigator.onLine || (await caseLock.closed())) return;
    const all = await G.cases();
    for (const s of all) {
      if (!due(s)) continue;
      const c = await G.grab(s.id); // the open case may have changed since it was saved
      if (c && due(c)) await check(c, { asked: false });
    }
    const now = await G.cases(),
      here = new Set(now.map(c => c.id));
    plan(now);
    if (unseenCases().some(id => !here.has(id))) news(o => Object.keys(o).forEach(id => here.has(id) || delete o[id]));
  })()
    .catch(e => {
      if (e.name !== 'Locked') throw e; // locked meanwhile
    })
    .finally(() => {
      round = null;
    }));
let on = false;
/** Starts the regular checks of this section. On the other screens js/main.js looks whether one is due. */
export function watchCases() {
  if (on) return;
  on = true;
  setTimeout(checkDue, 4000);
  setInterval(checkDue, 5 * 60e3);
  bus.addEventListener('open', () => setTimeout(checkDue, 1500));
}
