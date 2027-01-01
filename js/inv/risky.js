// Links that must not be pressed: pages that were reported for phishing. Their address can be copied, and nothing opens it.
import { h, btn, copy, link } from '../core/dom.js';
import { M } from './model.js';
const SAID = /^Reported for phishing\b/;
/** Whether these details say so. */
export const phished = facts => Object.entries(facts || {}).some(([k, v]) => SAID.test(k) && /^yes\b/i.test(v));
/** The name of the site an address leads to, or '' when it cannot be read. */
export const hostOf = u => {
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:/i.test(u) ? u : 'https://' + u).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};
/** Gives a function that says whether an address is on a site that this case, or one of the further addresses, calls phishing. */
export function risky(c = M.c, more = []) {
  const bad = [...c.nodes.filter(n => /^(url|domain)$/.test(n.kind) && phished(n.facts)).map(n => n.label), ...more]
    .map(hostOf)
    .filter(Boolean);
  return u => {
    const x = bad.length > 0 && hostOf(u);
    return !!x && bad.some(b => x === b || x.endsWith('.' + b));
  };
}
/** A link to a page, or the words that it must not be opened, with a way to copy its address. bad: what risky() gave. */
export const pageLink = (label, url, a = {}, bad = risky()) =>
  bad(url)
    ? h(
        'span',
        { class: 'noopen' },
        h('span', { class: 'bad' }, 'Reported for phishing, do not open. '),
        btn('Copy the address', () => copy(url), 'sm', { 'aria-label': `Copy the address ${url}` }),
      )
    : link(label, url, a);
