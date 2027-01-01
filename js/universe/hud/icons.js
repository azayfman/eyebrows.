// Small line drawings for the buttons of a phone, where words would not fit.
import { h } from '../../core/dom.js';

const PATH = {
  find: 'M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 0 1 0-13M15.4 15.4L20 20',
  places: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  tours:
    'M7.5 18.5a2 2 0 1 0-4 0a2 2 0 0 0 4 0zM7.5 18.5h6.7a3.3 3.3 0 0 0 0-6.6H9.8a3.3 3.3 0 0 1 0-6.4h6.7M20.5 5.5a2 2 0 1 0-4 0a2 2 0 0 0 4 0z',
  layers: 'M12 4l8 4.2l-8 4.2l-8-4.2zM4.6 12.4L12 16.3l7.4-3.9M4.6 16.2L12 20l7.4-3.8',
  help: 'M9.2 9.2a2.8 2.8 0 1 1 4.2 2.5c-1 .6-1.4 1.1-1.4 2.2M12 17.4h.01',
  dice: 'M12 3.5l1.9 5.2l5.4 1.9l-5.4 1.9l-1.9 5.2l-1.9-5.2l-5.4-1.9l5.4-1.9zM18.6 16.2l.7 1.8l1.8.7l-1.8.7l-.7 1.8l-.7-1.8l-1.8-.7l1.8-.7z',
  full: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5',
  back: 'M8.5 6L4 10.5L8.5 15M4.5 10.5H15a5 5 0 0 1 0 10h-3',
  home: 'M3.8 11.6L12 4.4l8.2 7.2M6.4 9.9v9.6h4v-5.2h3.2v5.2h4V9.9',
  time: 'M12 3.8a8.2 8.2 0 1 0 0 16.4a8.2 8.2 0 0 0 0-16.4M12 7.6v4.7l3.1 1.9',
  stick: 'M12 4v3M12 17v3M4 12h3M17 12h3M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6',
  close: 'M6 6l12 12M18 6L6 18',
};
export const icon = name =>
  h(
    'svg:svg',
    { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'uicon' },
    h('svg:path', {
      d: PATH[name],
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.7,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
  );
