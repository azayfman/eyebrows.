import { plural } from '../core/dom.js';
import { kindName } from './kinds.js';
// The history in words: what the person changed in a case. It is worked out from the case before and after a change, so that every
// screen which changes something gets its line, and none has to think of it.
const MANY = 12; // names in one line
const cut = (s, n = 80) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
const quoted = s => `“${cut(s)}”`;
/** “A”, “B” and 5 more */
export const named = l =>
  l
    .slice(0, MANY)
    .map(n => quoted(n.label))
    .join(', ') + (l.length > MANY ? ` and ${l.length - MANY} more` : '');
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const SURE = { 3: 'certain', 2: 'likely', 1: 'not certain' };
const EVERY = { 1: 'every hour', 6: 'every 6 hours', 24: 'once a day', 168: 'once a week' };
/** Lines for what is different. a: { nodes, edges, targets, ... } before, b: after. */
export function changes(a, b) {
  const out = [],
    say = (t, l = [1]) => l.length && out.push('You ' + t),
    was = new Map(a.nodes.map(n => [n.id, n])),
    now = new Map(b.nodes.map(n => [n.id, n])),
    both = b.nodes.filter(n => was.has(n.id)),
    added = b.nodes.filter(n => !was.has(n.id)),
    gone = a.nodes.filter(n => !now.has(n.id)),
    of = [...new Set(added.map(n => n.by))];
  say(`added ${named(added)}${of.length === 1 && of[0] !== 'You' ? `, from ${of[0]}` : ''}`, added);
  say(`took away ${named(gone)}`, gone);
  for (const n of both) {
    const o = was.get(n.id);
    if (o.label !== n.label) say(`renamed ${quoted(o.label)} to ${quoted(n.label)}`);
    if (o.kind !== n.kind) say(`changed the kind of ${quoted(n.label)} from ${kindName(o.kind)} to ${kindName(n.kind)}`);
    if ((o.note || '') !== (n.note || ''))
      say(`${n.note ? (o.note ? 'changed the' : 'wrote a') : 'removed the'} note on ${quoted(n.label)}`);
    for (const k of new Set([...Object.keys(o.facts || {}), ...Object.keys(n.facts || {})])) {
      const [x, y] = [o.facts?.[k], n.facts?.[k]];
      if (same(x, y) || (k === 'Also known as' && o.label !== n.label)) continue;
      say(y == null ? `removed the detail “${k}” from ${quoted(n.label)}` : `wrote on ${quoted(n.label)}: ${k}: ${cut(y, 200)}`);
    }
    const [f, g] = [o.files || [], n.files || []],
      lacks = (x, l) => !l.some(y => y.sha === x.sha),
      list = l => l.map(x => quoted(x.name)).join(', ');
    const [more, less] = [g.filter(x => lacks(x, f)), f.filter(x => lacks(x, g))];
    say(`attached ${list(more)} to ${quoted(n.label)}`, more);
    say(`took ${list(less)} away from ${quoted(n.label)}`, less);
    if (o.lat !== n.lat || o.lon !== n.lon)
      say(n.lat == null ? `removed the position of ${quoted(n.label)}` : `set the position of ${quoted(n.label)}`);
  }
  const turned = (t, f) => say(`${t} ${named(both.filter(f))}`, both.filter(f)),
    to = (k, v) => n => !!n[k] === v && !!was.get(n.id)[k] !== v;
  turned('hid', to('hide', true));
  turned('showed again:', to('hide', false));
  turned('pinned in place', to('pin', true));
  turned('let move again:', to('pin', false));
  turned('changed the colour of', n => (n.color || '') !== (was.get(n.id).color || ''));
  const watch = [a, b].map(c => new Set(c.targets)),
    eye = (x, y) => both.concat(added).filter(n => x.has(n.id) && !y.has(n.id));
  say(`began to watch ${named(eye(watch[1], watch[0]))}`, eye(watch[1], watch[0]));
  say(`stopped watching ${named(eye(watch[0], watch[1]))}`, eye(watch[0], watch[1]));

  // links. Those that went with an item that was taken away need no line of their own
  const name = i => quoted((now.get(i) || was.get(i))?.label ?? ''),
    old = new Map(a.edges.map(e => [e.id, e])),
    left = new Set(b.edges.map(e => e.id)),
    drawn = b.edges.filter(e => !old.has(e.id)),
    off = a.edges.filter(e => !left.has(e.id) && now.has(e.a) && now.has(e.b));
  if (drawn.length > 6) say(`added ${plural(drawn.length, 'link')}`);
  else for (const e of drawn) say(`linked ${name(e.a)} with ${name(e.b)}: ${cut(e.label)}`);
  if (off.length > 6) say(`removed ${plural(off.length, 'link')}`);
  else for (const e of off) say(`removed the link ${quoted(e.label)} between ${name(e.a)} and ${name(e.b)}`);
  for (const e of b.edges) {
    const o = old.get(e.id);
    if (!o) continue;
    const l = [
      o.label !== e.label && `now ${quoted(e.label)}`,
      o.a === e.b && o.b === e.a && 'the other way round',
      o.c !== e.c && SURE[e.c],
      !o.checked !== !e.checked && (e.checked ? 'checked' : 'not checked any more'),
      (o.note || '') !== (e.note || '') && (e.note ? 'with a note' : 'without its note'),
      !same(o.files || [], e.files || []) &&
        (e.files ? `proved by ${e.files.map(x => quoted(x.name)).join(', ')}` : 'without its evidence'),
      ...[...new Set([...Object.keys(o.facts || {}), ...Object.keys(e.facts || {})])]
        .filter(k => !same(o.facts?.[k], e.facts?.[k]))
        .map(k => (e.facts?.[k] == null ? `without “${k}”` : `${k} ${cut(e.facts[k])}`)),
    ].filter(Boolean);
    if (l.length) say(`changed the link ${quoted(o.label)} between ${name(e.a)} and ${name(e.b)}: ${l.join(', ')}`);
  }
  const pair = k => k.split('|').map(name);
  for (const k of (b.apart || []).filter(x => !a.apart?.includes(x)))
    say(`said that ${pair(k)[0]} and ${pair(k)[1]} are not the same`);
  const again = (a.no || []).filter(x => !b.no?.some(y => y.id === x.id) && !now.has(x.id));
  if (!added.length) say(`let lookups bring ${named(again.map(x => ({ label: x.names[0][1] })))} again`, again);
  if (a.off?.length && !b.off?.length && !drawn.length) say('let lookups draw the links again that you had removed');

  // the case itself
  for (const [k, t] of [
    ['name', 'the name of the case'],
    ['objective', 'the question of the case'],
    ['summary', 'the summary'],
    ['group', 'the collection of the case'],
  ])
    if ((a[k] || '') !== (b[k] || '')) say(`changed ${t}`);
  if (a.status !== b.status) say(`set the state of the case to ${b.status}`);
  if (!!a.auto !== !!b.auto || (b.auto && a.every !== b.every))
    say(b.auto ? `switched on the automatic checks, ${EVERY[b.every]}` : 'switched off the automatic checks');
  return out.length > 30 ? [...out.slice(0, 30), `You changed ${out.length - 30} more things in the same step`] : out;
}
