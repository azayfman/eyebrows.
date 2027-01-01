// Whose measurements and pictures the universe is made of. Some licences ask for the names where the work is shown.
// docs/SOURCES.md has the full list; a new source belongs in both.
import { h, link } from '../../core/dom.js';

const BY = ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  SA = ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  WHERE = [
    ['Stars', 'ESA/Gaia/DPAC; HYG database, ', SA],
    [
      'Star clusters, Milky Way',
      'Baumgardt and Hilker; Harris; Kharchenko and others; Reid and others; NASA Scientific Visualization Studio',
    ],
    ['Constellations', 'IAU; d3-celestial'],
    [
      'Planets and moons',
      'NASA, USGS, NOAA, DLR; Solar System Scope, ',
      BY,
      '; rings of Saturn: NASA/JPL/Space Science Institute. Some maps were changed to fit',
    ],
    ['Asteroids and comets', 'NASA/JPL; Minor Planet Center; shapes: DAMIT, ', BY, ', NASA NAIF and ESA'],
    ['Satellites', 'CelesTrak'],
    ['Other worlds', 'NASA Exoplanet Archive; Open Exoplanet Catalogue; names: IAU, from Wikipedia, ', SA],
    [
      'Black holes',
      'BlackCAT; van den Bosch; Gillessen and others; LIGO, Virgo and KAGRA, ',
      BY,
      ', from the catalogue of Cardiff University',
    ],
    ['Nebulae and pulsars', 'OpenNGC, ', SA, '; VizieR (CDS Strasbourg); ATNF Pulsar Catalogue'],
    [
      'Galaxies',
      'SDSS; DESI and its Legacy Surveys, ',
      BY,
      '; Cosmicflows; GLADE+; 2MRS; 6dFGS; HyperLEDA; Local Volume Database; OpenNGC, ',
      SA,
      '; shapes of the Magellanic Clouds and M33: WISE and GALEX (NASA), Gaia',
    ],
    ['The oldest light', 'ESA and the Planck Collaboration'],
    ['Famous pictures', 'ESA/Hubble and ESA/Webb, ', BY, '; who made each of them stands below it'],
  ];

/** A fold-out with one line for each group. */
export const credits = () =>
  h(
    'details',
    { class: 'ucredits' },
    h('summary', 'Where it comes from'),
    h(
      'dl',
      WHERE.map(([group, ...parts]) => [
        h('dt', group),
        h(
          'dd',
          parts.map(x => (Array.isArray(x) ? link(x[0], x[1]) : x)),
        ),
      ]),
    ),
    h('p', { class: 'fine' }, 'What nobody has seen from close by is generated from what is measured, and its facts say so.'),
  );
