// A box to type a place in, with suggestions. While typing, nothing is sent anywhere; that only happens after pressing the button,
// and the list says so.
import { h, set, btn, debounce } from './dom.js';
import { ASKED, findPlaces, km, localPlaces, notAName } from './geo.js';
import { onHere } from './here.js';

/* Whether an area is hardly more than the chosen city in it, as the state of Berlin is: then it is no other place. */
const sameSpot = ({ area, box: b }, p) =>
  area && p.lat > b[1] && p.lat < b[3] && p.lon > b[0] && p.lon < b[2] && km(b[1], b[0], b[3], b[2]) < 100;
/* "Illinois, United States" tells a town from another one. Of two different kinds the other one has to be named: "the state (Germany)",
   "the city (Singapore)". */
const which = ({ sub, area, country, pop }, p) => {
  const wide = area || country;
  if (!wide && !p.area && !p.country) return sub;
  const [kind, ...where] = wide ? sub.split(', ') : [pop > 1e5 ? 'city' : 'town', sub];
  return `the ${kind.toLowerCase().replace(/\buk$/, 'UK')}${where.length ? ` (${where.join(', ')})` : ''}`;
};

/**
 * pick(place): called with the chosen place. more(text): further choices for the list, [{ name, sub, pick, sure, last }]; pick then
 * replaces the usual one, sure means that it is certainly the one meant, so that it is taken without looking further, and last
 * puts it under the places, where it does not keep a place that fits well from being taken at once.
 * Gives the form, with .input on it.
 */
export function placeBox(pick, { label, placeholder = label, go = 'Go', cls = '', more = () => [] }) {
  const input = h('input', {
      type: 'search',
      placeholder,
      'aria-label': label,
      autocomplete: 'off',
      title: `What is not in the list of this app goes to ${ASKED} when you press ${go}.`,
    }),
    box = h('div', { class: 'sugg', hidden: true }),
    also = h('div', { class: 'twins' });
  let n = 0,
    deaf = () => {},
    done = ''; // what was looked up with the button: no more suggestions for the same words
  const quiet = () => {
      also.remove();
      deaf();
    },
    choose = (p, l = []) => {
      box.hidden = true;
      n++;
      done = input.value = p.name;
      (p.pick || pick)(p);
      twins(p, l);
    },
    line = (p, l) =>
      h(
        'button',
        { type: 'button', onclick: () => choose(p, l) },
        p.name,
        p.sub && h('span', { class: 'fine' }, `  ${p.also ? `(${p.also}), ` : ''}${p.sub}`),
      ),
    /* silent: the search on the internet did not answer, so the place may well exist. why: the text was not looked up */
    list = (l, silent, why) => {
      const none = why
        ? why
        : silent
          ? 'The search for addresses does not answer right now. Cities still work.'
          : 'No place found.';
      set(
        box,
        l.map(p => line(p, l)),
        (silent || why || !l.length) && h('p', { class: 'note', role: 'status', style: { padding: '6px' } }, none),
      );
      box.hidden = false;
    },
    /** While somebody types: what the app knows itself, and where the words would go for more. */
    offer = (q, l) => {
      if (notAName(q)) return l.length ? list(l) : void (box.hidden = true); // that would go to nobody
      set(
        box,
        l.map(p => line(p, l)),
        h('p', { class: 'note whom' }, `${l.length ? 'Something else?' : 'Not in the list of this app.'} ${go} asks ${ASKED}.`),
      );
      box.hidden = false;
    },
    /* After the choice, places of the same name stay one press away: the reader may have meant one of those. The line stands between the
       box and what follows it. Lying over that like the suggestions, it would cover the next button, and for as long as it is there. */
    twins = (p, l) => {
      const rest = l.filter(o => o !== p && o.same && !o.pick && !sameSpot(o, p));
      quiet();
      if (!p.same || !rest.length) return;
      set(
        also,
        btn(
          rest.length === 1
            ? `${rest[0].name}: did you mean ${which(rest[0], p)}?`
            : `Did you mean another ${p.name}? ${rest.length} more`,
          () => {
            quiet();
            list(rest);
            box.querySelector('button').focus();
          },
          'sm ghost',
        ),
      );
      form.after(also);
      deaf = onHere(quiet); // another place was chosen in another way, such as with "Near me"
    };
  const suggest = debounce(async () => {
    const q = input.value.trim();
    if (q && q === done) return;
    const me = ++n;
    if (q.length < 2) {
      box.hidden = true;
      return;
    }
    const others = more(q),
      l = [...others.filter(o => !o.last), ...(await localPlaces(q).catch(() => [])), ...others.filter(o => o.last)];
    if (me === n) offer(q, l);
  }, 180);
  input.addEventListener('input', () => {
    done = '';
    quiet();
    suggest();
  });
  document.addEventListener('pointerdown', e => {
    if (!form.contains(e.target)) box.hidden = true;
  });
  const form = h(
    'form',
    {
      class: 'goto ' + cls,
      role: 'search',
      onsubmit: async e => {
        e.preventDefault();
        const me = ++n,
          q = input.value.trim();
        if (!q) return;
        done = q;
        quiet();
        const others = more(q);
        if (others[0]?.sure) return choose(others[0]);
        const first = others.filter(o => !o.last),
          found = await findPlaces(q).catch(() => Object.assign([], { silent: true })),
          l = [...first, ...found],
          last = others.filter(o => o.last);
        if (me !== n) return; // something else was typed meanwhile
        // the only one that the built-in list knows may be another place than the one that could not be looked up
        const only = l.length === 1 && !last.length && (!found.silent || l[0].same || l[0].pick);
        if (only || (l[0]?.sure && !first.length)) choose(l[0], l);
        else list([...l, ...last], found.silent, found.why);
      },
      onkeydown: e => {
        if (e.key === 'Escape') quiet();
        if (box.hidden) return;
        const bs = [...box.querySelectorAll('button')],
          i = bs.indexOf(document.activeElement);
        if (e.key === 'Escape') {
          e.stopPropagation();
          box.hidden = true;
          input.focus();
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          (bs[i + (e.key === 'ArrowDown' ? 1 : -1)] || (e.key === 'ArrowDown' ? bs[0] : input))?.focus();
        }
      },
      onfocusout: e => {
        if (e.relatedTarget && !form.contains(e.relatedTarget)) box.hidden = true;
      },
    },
    input,
    btn(go, null, '', { type: 'submit' }),
    box,
  );
  form.input = input;
  return form;
}
