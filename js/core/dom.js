// Small DOM and formatting helpers. Remote text always goes in as text nodes, never as HTML.
export function h(tag, attrs, ...kids) {
  const el = tag.startsWith('svg:')
    ? document.createElementNS('http://www.w3.org/2000/svg', tag.slice(4))
    : document.createElement(tag);
  if (attrs && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) {
    kids.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('aria-') && v != null) {
      el.setAttribute(k, String(v));
      continue;
    }
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object')
      for (const [p, q] of Object.entries(v)) p.startsWith('--') ? el.style.setProperty(p, q) : (el.style[p] = q);
    else if (k === 'class') el.setAttribute('class', v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'open' || k === 'selected') el[k] = v;
    else if (k === 'href' || k === 'src') {
      const u = safeUrl(v);
      if (u) el.setAttribute(k, u);
    } else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
export function add(el, kids) {
  for (const k of [kids].flat(9)) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k)));
  return el;
}
export function set(el, ...kids) {
  el.replaceChildren();
  return add(el, kids);
}
export function safeUrl(u) {
  try {
    const x = new URL(u, location.href);
    return ['http:', 'https:', 'blob:', 'data:', 'mailto:'].includes(x.protocol) && !/^data:text\/html/i.test(u) ? String(u) : '';
  } catch {
    return '';
  }
}
export const link = (label, url, a = {}) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', ...a }, label);
export const btn = (label, onclick, cls = '', a = {}) =>
  h('button', { type: 'button', class: 'btn ' + cls, onclick, ...a }, label);
export const $ = (s, r = document) => r.querySelector(s);

export function panel(title, body, { actions = [], cls = '', id, shut = false, hide = true } = {}) {
  const key = id && 'hb.shut.' + id;
  try {
    if (key && localStorage[key]) shut = localStorage[key] === '1';
  } catch {
    /* storage blocked */
  }
  const b = h('div', { class: 'body' }, body),
    t = h('span', title);
  const p = h('section', { class: 'panel ' + cls + (shut ? ' shut' : '') });
  const tog =
    hide &&
    btn(
      shut ? 'Show' : 'Hide',
      () => {
        const s = p.classList.toggle('shut');
        tog.textContent = s ? 'Show' : 'Hide';
        tog.setAttribute('aria-expanded', !s);
        try {
          if (key) localStorage[key] = s ? '1' : '0';
        } catch {
          /* ignore */
        }
      },
      'sm ghost',
      { 'aria-expanded': !shut },
    );
  p.append(h('header', h('h2', t), actions, tog), b);
  p.body = b;
  p.titleEl = t;
  p.show = () => {
    if (p.classList.contains('shut')) tog.click();
  };
  return p;
}
export function tabs(list, cur, pick, a = {}) {
  const el = h('div', { class: 'tabs', role: 'tablist', ...a });
  const bs = list.map(([id, label]) =>
    h(
      'button',
      {
        type: 'button',
        role: 'tab',
        'aria-selected': id === cur,
        onclick: () => {
          el.pick(id);
          pick(id);
        },
      },
      label,
    ),
  );
  el.pick = id => bs.forEach((b, i) => b.setAttribute('aria-selected', list[i][0] === id));
  el.append(...bs);
  return el;
}
export const facts = rows =>
  h(
    'dl',
    { class: 'facts' },
    rows.filter(r => r && r[1] != null && r[1] !== '').map(([k, v]) => [h('dt', k), h('dd', v)]),
  );
export function table(cols, rows, { onpick, max = 400 } = {}) {
  const t = h(
    'table',
    { class: 'tbl' },
    h(
      'thead',
      h(
        'tr',
        cols.map(c => h('th', { class: c.n ? 'n' : null, scope: 'col' }, c.t)),
      ),
    ),
    h(
      'tbody',
      rows.slice(0, max).map((r, i) =>
        h(
          'tr',
          onpick
            ? {
                tabindex: 0,
                onclick: () => onpick(r, i),
                onkeydown: e => {
                  if (e.key === 'Enter') onpick(r, i);
                },
              }
            : null,
          cols.map(c => {
            const v = c.f(r, i),
              t = h('td', { class: c.n ? 'n' : null }, v);
            if (/\S{26}/.test(t.textContent)) t.classList.add('long');
            return t;
          }),
        ),
      ),
    ),
  );
  return h(
    'div',
    { class: 'wrap' },
    t,
    rows.length > max && h('p', { class: 'fine' }, `Showing the first ${max} of ${num(rows.length)}.`),
  );
}
export const spinner = (t = 'Loading…') => h('p', { class: 'note' }, h('span', { class: 'spin' }), ' ', t);
/** A short message. kind 'bad' stays longer and is announced at once. It is shown above any open window. */
export function toast(t, kind) {
  const d = h('div', { class: kind || null, role: kind === 'bad' ? 'alert' : null }, t),
    box = $('#toasts');
  if (box.showPopover) {
    // going through the top layer again puts it above a dialog that opened later
    if (box.matches(':popover-open')) box.hidePopover();
    box.showPopover();
  }
  box.append(d);
  const drop = () => {
    d.remove();
    if (!box.childElementCount && box.matches?.(':popover-open')) box.hidePopover();
  };
  d.addEventListener('click', drop);
  setTimeout(drop, Math.min(12000, (kind === 'bad' ? 6000 : 3000) + String(t).length * 40));
}
export async function copy(t) {
  try {
    await navigator.clipboard.writeText(t);
    toast('Copied');
  } catch {
    prompt('Copy this:', t);
  }
}
export function modal(title, ...body) {
  const d = h(
    'dialog',
    { 'aria-label': title },
    h(
      'div',
      { class: 'in' },
      h(
        'div',
        { class: 'row nowrap' },
        h('h2', { class: 'grow' }, title),
        btn('Close', () => d.close(), 'sm'),
      ),
      body,
    ),
  );
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => {
    if (e.target === d) d.close();
  });
  document.body.append(d);
  d.showModal();
  return d;
}
export function menu(x, y, items) {
  document.querySelectorAll('.menu').forEach(m => m.remove());
  const m = h(
    'div',
    { class: 'menu', role: 'menu' },
    items.filter(Boolean).map(i =>
      i.head
        ? h('div', { class: 'mh' }, i.head)
        : h(
            'button',
            {
              type: 'button',
              role: 'menuitem',
              onclick: () => {
                m.remove();
                i.run();
              },
            },
            i.t,
            i.s && h('small', i.s),
          ),
    ),
  );
  document.body.append(m);
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 6)) + 'px';
  m.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 6)) + 'px';
  const off = e => {
    if (e.type === 'keydown' ? e.key === 'Escape' : !m.contains(e.target)) {
      m.remove();
      removeEventListener('pointerdown', off, true);
      removeEventListener('keydown', off, true);
    }
  };
  setTimeout(() => {
    addEventListener('pointerdown', off, true);
    addEventListener('keydown', off, true);
  });
}
export function download(name, data, type = 'application/json') {
  const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = h('a', { href: u, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
}
export const pickFile = (accept, multiple) =>
  new Promise(res => {
    const i = h('input', { type: 'file', accept, multiple });
    i.onchange = () => res(multiple ? [...i.files] : i.files[0]);
    i.click();
  });

export const num = n => (n == null || isNaN(n) ? '–' : Number(n).toLocaleString('en-US'));
export const big = n =>
  n == null || isNaN(n) ? '–' : Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
export const usd = n => (n == null ? '–' : '$' + big(n));
export function ago(t) {
  const s = (Date.now() - new Date(t)) / 1e3;
  if (isNaN(s)) return '';
  const a = Math.abs(s),
    f = s < 0 ? x => 'in ' + x : x => x + ' ago';
  return a < 90
    ? s < 0
      ? 'in a moment'
      : 'just now'
    : a < 5400
      ? f(Math.round(a / 60) + ' min')
      : a < 129600
        ? f(Math.round(a / 3600) + ' h')
        : a < 5184000
          ? f(Math.round(a / 86400) + ' days')
          : f(Math.round(a / 2629800) + ' months');
}
export const day = t => {
  const d = new Date(t);
  return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};
export const when = t => {
  const d = new Date(t);
  return isNaN(d)
    ? ''
    : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
export const debounce = (f, ms) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => f(...a), ms);
  };
};
export const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
export const regionName = c => {
  try {
    return c ? new Intl.DisplayNames(['en'], { type: 'region' }).of(c) : '';
  } catch {
    return c;
  }
};
