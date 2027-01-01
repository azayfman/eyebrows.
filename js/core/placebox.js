// A box to type a place in, with suggestions. While typing, nothing is sent anywhere; that only happens after pressing the button.
import { h, set, btn, debounce } from './dom.js';
import { findPlaces, localPlaces } from './geo.js';

/**
 * pick(place): called with the chosen place. more(text): further choices for the list, [{ name, sub, pick, sure, last }]; pick then
 * replaces the usual one, sure means that it is certainly the one meant, so that it is taken without looking further, and last
 * puts it under the places, where it does not keep a place that fits well from being taken at once.
 * Gives the form, with .input on it.
 */
export function placeBox(pick, { label, placeholder = label, go = 'Go', cls = '', more = () => [] }) {
  const input = h('input', { type: 'search', placeholder, 'aria-label': label, autocomplete: 'off' }),
    box = h('div', { class: 'sugg', hidden: true }),
    also = h('div', { class: 'sugg also', hidden: true });
  let n = 0,
    done = ''; // what was looked up with the button: no more suggestions for the same words
  const choose = (p, l = []) => {
      box.hidden = true;
      n++;
      done = input.value = p.name;
      (p.pick || pick)(p);
      twins(p, l);
    },
    line = (p, l) =>
      h('button', { type: 'button', onclick: () => choose(p, l) }, p.name, p.sub && h('span', { class: 'fine' }, '  ' + p.sub)),
    list = l => {
      set(box, l.length ? l.map(p => line(p, l)) : h('p', { class: 'note', style: { padding: '6px' } }, 'No place found.'));
      box.hidden = false;
    },
    /* After the choice, places of the same name stay one press away: the reader may have meant one of those. */
    twins = (p, l) => {
      const rest = l.filter(o => o !== p && o.same && !o.pick);
      also.hidden = !p.same || !rest.length;
      if (!also.hidden)
        set(
          also,
          h(
            'button',
            {
              type: 'button',
              onclick: () => {
                also.hidden = true;
                list(rest);
                box.querySelector('button').focus();
              },
            },
            rest.length === 1
              ? `${rest[0].name}: did you mean ${rest[0].sub}?`
              : `Did you mean another ${p.name}? ${rest.length} more`,
          ),
        );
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
    if (me === n) l.length ? list(l) : (box.hidden = true);
  }, 180);
  input.addEventListener('input', () => {
    done = '';
    also.hidden = true;
    suggest();
  });
  document.addEventListener('pointerdown', e => {
    if (!form.contains(e.target)) box.hidden = also.hidden = true;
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
        also.hidden = true;
        const others = more(q);
        if (others[0]?.sure) return choose(others[0]);
        const first = others.filter(o => !o.last),
          l = [...first, ...(await findPlaces(q))],
          last = others.filter(o => o.last);
        if (me !== n) return; // something else was typed meanwhile
        if ((l.length === 1 && !last.length) || (l[0]?.sure && !first.length)) choose(l[0], l);
        else list([...l, ...last]);
      },
      onkeydown: e => {
        if (e.key === 'Escape') also.hidden = true;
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
    also,
  );
  form.input = input;
  return form;
}
