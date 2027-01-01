// The pictures of Hubble and Webb that everybody knows, for the tab "Photos" of the facts. They are fetched from ESA only when it is opened.
import { h, link } from '../../core/dom.js';
import { CREDITS, FAMOUS } from './famous.js';

export const hasFamous = item => item.id in FAMOUS;
/** All of one thing. Those that do not load, for example without a connection, leave no hole. */
export const famous = item =>
  (FAMOUS[item.id] || []).map(id => {
    const webb = id.startsWith('weic'),
      site = webb ? 'esawebb' : 'esahubble',
      box = h('figure', { class: 'ufamous' }),
      page = `https://${site}.org/images/${id}/`,
      img = h('img', { alt: `${item.name}, photographed by the ${webb ? 'Webb' : 'Hubble'} telescope`, loading: 'lazy' });
    img.onerror = () => box.remove();
    img.src = `https://cdn.${site}.org/archives/images/thumb700x/${id}.jpg`;
    box.append(
      h('a', { href: page, target: '_blank', rel: 'noopener noreferrer' }, img),
      h(
        'figcaption',
        { class: 'fine' },
        `${webb ? 'Webb' : 'Hubble'}. Credit: ${CREDITS[id].replace(/\.$/, '')}. `,
        link('CC BY 4.0', `https://${site}.org/copyright/`),
      ),
    );
    return box;
  });
