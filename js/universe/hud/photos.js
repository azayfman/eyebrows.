// The pictures of Hubble and Webb that everybody knows, for the tab "Photos" of the facts. They are fetched from ESA only when it is opened.
import { h, link } from '../../core/dom.js';
import { CREDITS, FAMOUS } from './famous.js';

// [whose camera, its pages, its pictures]
const WEBB = ['Webb', 'https://esawebb.org/', 'https://cdn.esawebb.org/archives/images/thumb700x/'],
  HUBBLE = ['Hubble', 'https://esahubble.org/', 'https://cdn.esahubble.org/archives/images/thumb700x/'];
export const hasFamous = item => item.id in FAMOUS;
/** All of one thing. Those that do not load, for example without a connection, leave no hole. */
export const famous = item =>
  (FAMOUS[item.id] || []).map(id => {
    const [eye, site, pictures] = id.startsWith('weic') ? WEBB : HUBBLE,
      box = h('figure', { class: 'ufamous' }),
      page = `${site}images/${id}/`,
      img = h('img', { alt: `${item.name}, photographed by the ${eye} telescope`, loading: 'lazy' });
    img.onerror = () => box.remove();
    img.src = `${pictures}${id}.jpg`;
    box.append(
      h('a', { href: page, target: '_blank', rel: 'noopener noreferrer' }, img),
      h(
        'figcaption',
        { class: 'fine' },
        `${eye}. Credit: ${CREDITS[id].replace(/\.$/, '')}. `,
        link('CC BY 4.0', `${site}copyright/`),
      ),
    );
    return box;
  });
