// Colours and character of a made-up world: numbers for its shader, thrown from its name, so that they are the same every time.
import * as THREE from '../../../vendor/three.mjs';
import { dice, heat } from '../glsl.js';

/** Number of the pattern in the shaders of world-land.js. Gas is -1. */
const PATTERN = { rock: 0, carbon: 0, desert: 2, terra: 3, ocean: 3, eye: 3, ice: 6, titan: 7, lava: 8 };

/**
 * o: what worldBody gets. Gives { pattern, gas, colours: 7 of [r, g, b], form, bands, heat, cloud, cloudColour, storms, air, relief, ring, aurora, tail, tilt, day }.
 * What each number does stands in world-land.js.
 */
export function styleOf(o) {
  const rnd = dice('look ' + (o.seed || o.id)),
    type = o.type || 'rock',
    pattern = PATTERN[type] ?? -1,
    teq = o.teq || 280,
    g = o.g || {},
    sun = o.star?.teff || 5772,
    red = Math.min(1, Math.max(0, (5200 - sun) / 2200)), // 1 for the light of a red dwarf
    any = (a, b) => a + (b - a) * rnd(),
    // colour from hue (degrees), saturation and lightness, with a little chance in each
    c = (h, s, l, dh = 8, ds = 0.06, dl = 0.04) =>
      new THREE.Color()
        .setHSL(
          ((((h + (rnd() * 2 - 1) * dh) % 360) + 360) % 360) / 360,
          Math.min(1, Math.max(0, s + (rnd() * 2 - 1) * ds)),
          Math.min(1, Math.max(0, l + (rnd() * 2 - 1) * dl)),
          THREE.SRGBColorSpace,
        )
        .toArray(),
    big = Math.min(1, Math.max(0, ((g.r || 1) - 1) / 10)),
    S = {
      type,
      pattern,
      gas: pattern < 0,
      form: [0, any(0.8, 1.25), 1, 0],
      bands: [4, 0.6, 0.6, 1],
      heat: [0, 0, 0, 1500],
      cloud: null,
      cloudColour: [0.6, 0.61, 0.63],
      storms: 0,
      air: null,
      relief: 0.05,
      ring: null,
      aurora: 0,
      tail: 0,
      tilt: g.locked ? 0 : any(2, 32),
      day: g.locked ? 0 : any(9, 40) / 24, // length of a day there, in our days
      seed: [any(-60, 60), any(-60, 60), any(-60, 60)],
      detail: 1,
    },
    airy = (height, more) => ({ height, ...more });

  switch (type) {
    case 'rock': {
      const warm = rnd();
      const h = warm < 0.55 ? any(18, 36) : warm < 0.8 ? any(5, 18) : any(200, 240),
        s = warm < 0.8 ? any(0.05, 0.24) : 0.04;
      S.colours = [
        c(h, s, 0.34),
        c(h + 4, s * 0.8, 0.52),
        c(h - 6, s, 0.24),
        c(h + 6, s * 0.5, 0.74),
        c(h, s, 0.4),
        c(h, s, 0.5),
        c(h, s, 0.5),
      ];
      S.relief = 0.075;
      break;
    }
    case 'carbon': {
      const h = any(210, 300);
      S.colours = [
        c(h, 0.05, 0.13),
        c(28, 0.12, 0.22),
        c(h, 0.05, 0.07),
        c(40, 0.12, 0.42),
        c(h, 0.05, 0.1),
        c(h, 0.05, 0.1),
        c(h, 0.05, 0.1),
      ];
      S.form[2] = 0.7;
      S.air = airy(0.02, {
        thick: 0.05,
        colour: [0.9, 0.75, 0.55],
        haze: 0.16,
        hazeColour: [0.75, 0.55, 0.4],
        dimHaze: [0.1, 0.16, 0.24],
      });
      break;
    }
    case 'desert': {
      const h = any(16, 40);
      S.colours = [
        c(h + 5, 0.46, 0.6),
        c(h, 0.42, 0.42),
        c(h - 8, 0.38, 0.32),
        c(h + 10, 0.42, 0.7),
        c(h - 12, 0.2, 0.22),
        c(210, 0.12, 0.9),
        c(h, 0.3, 0.5),
      ];
      S.form = [0, any(0.8, 1.3), 1, Math.min(1, Math.max(0, (teq - 200) / 120))];
      S.air = airy(0.014, {
        thick: any(0.04, 0.12),
        haze: any(0.05, 0.14),
        hazeColour: [1, 0.8, 0.58],
        dimHaze: [0.03, 0.1, 0.22],
        hazeHeight: 0.0017,
      });
      S.cloud = [0.26, 0.8, 0, 1.2];
      break;
    }
    case 'terra':
    case 'ocean':
    case 'eye': {
      const wet = type === 'ocean' ? any(0.74, 0.86) : type === 'eye' ? any(0.5, 0.66) : any(0.47, 0.6),
        warm = Math.min(0.75, Math.max(-0.1, (teq - 215) / 75));
      // plants take in the light that there is: green under a sun like ours, dark and reddish or nearly black under a red one
      const plant = red > 0.45 ? (rnd() < 0.5 ? any(-18, 18) : any(285, 330)) : red > 0.12 ? any(24, 70) : any(78, 128),
        dark = red > 0.45 ? 0.13 : 0.2;
      S.colours = [
        c(any(208, 224), 0.8, 0.1, 5),
        c(any(186, 200), 0.62, 0.22, 5),
        c(plant, 0.44, dark, 5),
        c(plant - 6, 0.5, dark * 0.62, 5),
        c(any(28, 42), 0.46, 0.48),
        c(any(14, 30), 0.44, 0.31),
        c(any(16, 34), 0.16, 0.3),
      ];
      S.form = [wet, any(0.85, 1.2), 1, type === 'eye' ? any(0.05, 0.4) : warm];
      S.air = airy(0.0155, { thick: type === 'ocean' ? any(0.2, 0.3) : any(0.14, 0.24), haze: 0.03 });
      S.cloud = [
        type === 'ocean' ? any(0.42, 0.58) : type === 'eye' ? any(0.2, 0.32) : any(0.34, 0.5),
        any(0.8, 1.3),
        type === 'eye' ? 1 : 0,
        any(0.85, 1.15),
      ];
      S.storms = 7;
      S.aurora = rnd() < 0.8 ? any(0.5, 1) : 0;
      S.relief = 0.05;
      break;
    }
    case 'ice': {
      const h = any(195, 220),
        brown = any(12, 34);
      S.colours = [
        c(h, 0.2, 0.88, 6, 0.05, 0.03),
        c(h, 0.24, 0.72),
        c(brown, 0.42, 0.42),
        c(h - 6, 0.3, 0.62),
        c(h, 0.2, 0.8),
        c(h, 0.2, 0.8),
        c(h, 0.2, 0.8),
      ];
      S.relief = 0.06;
      if (rnd() < 0.5) S.air = airy(0.012, { thick: 0.05, haze: 0.03 });
      break;
    }
    case 'titan':
      S.colours = [
        c(26, 0.45, 0.24),
        c(34, 0.4, 0.44),
        c(22, 0.4, 0.14),
        c(210, 0.2, 0.05),
        c(30, 0.4, 0.4),
        c(30, 0.4, 0.4),
        c(30, 0.4, 0.4),
      ];
      S.relief = 0.04;
      S.air = airy(0.11, {
        thick: 0.16,
        haze: any(1.4, 2.4),
        hazeColour: [1, 0.66, 0.27],
        dimHaze: [0.03, 0.3, 0.85],
        hazeHeight: 0.0105,
        forward: 0.55,
        layers: [0.35, 0.011, 0.07],
      });
      break;
    case 'lava': {
      const h = any(0, 30);
      S.colours = [
        c(h, 0.1, 0.13),
        c(h + 10, 0.16, 0.24),
        c(h + 20, 0.14, 0.36),
        c(h, 0.1, 0.1),
        c(h, 0.1, 0.1),
        c(h, 0.1, 0.1),
        c(h, 0.1, 0.1),
      ];
      S.heat = [teq * 1.41, Math.max(450, teq * 0.3), 1, any(1350, 1650)];
      S.air = airy(0.02, { thick: 0.03, colour: [0.7, 0.6, 0.6], haze: 0.05, hazeColour: [1, 0.72, 0.5], night: 0 });
      S.relief = 0.05;
      S.form[2] = 0.6;
      break;
    }
    // from here on only gas can be seen
    case 'venus': {
      const h = any(36, 50);
      S.colours = [
        c(h - 6, 0.5, 0.62),
        c(h, 0.52, 0.74),
        c(h + 3, 0.5, 0.8),
        c(h + 5, 0.5, 0.86),
        c(h, 0.4, 0.88),
        c(h, 0.4, 0.8),
        c(h, 0.5, 0.8),
      ];
      S.bands = [1.3, 0.55, 1.6, 0.5];
      S.air = airy(0.016, { thick: 0.12, haze: 0.4, hazeColour: [1, 0.9, 0.68], dimHaze: [0, 0.04, 0.16] });
      break;
    }
    case 'haze': {
      const h = any(20, 330);
      S.colours = [
        c(h, 0.2, 0.6),
        c(h + 6, 0.2, 0.66),
        c(h + 10, 0.2, 0.7),
        c(h + 14, 0.16, 0.76),
        c(h, 0.1, 0.8),
        c(h, 0.2, 0.7),
        c(h, 0.2, 0.55),
      ];
      S.bands = [2.4, 0.4, 0.5, 0.6];
      S.air = airy(0.045, {
        thick: 0.35,
        haze: 0.8,
        hazeColour: [0.95, 0.88, 0.8],
        dimHaze: [0.02, 0.06, 0.14],
        layers: [0.2, 0.012, 0.03],
      });
      break;
    }
    case 'warm':
    case 'neptune': {
      const h = type === 'warm' ? any(170, 205) : any(196, 226),
        s = type === 'warm' ? any(0.18, 0.4) : any(0.4, 0.7);
      S.colours = [
        c(h + 8, s, 0.4),
        c(h + 3, s, 0.5),
        c(h, s * 0.9, 0.58),
        c(h - 5, s * 0.75, 0.68),
        c(h, 0.2, 0.92),
        c(h + 14, s, 0.27),
        c(h, s, 0.46),
      ];
      S.bands = [any(2.2, 3.4), any(0.35, 0.6), any(0.5, 0.95), 0.9];
      S.storms = Math.floor(any(1, 4));
      S.air = airy(0.024, { thick: 0.3, haze: 0.1, dim: [0.16, 0.035, 0] });
      break;
    }
    case 'jupiter':
    case 'white': {
      const pale = type === 'white',
        h = any(16, 34);
      S.colours = pale
        ? [
            c(h + 8, 0.28, 0.56),
            c(h + 12, 0.25, 0.72),
            c(h + 16, 0.2, 0.85),
            c(210, 0.1, 0.93),
            c(210, 0.05, 0.96),
            c(h, 0.4, 0.6),
            c(210, 0.12, 0.7),
          ]
        : [
            c(h - 4, 0.48, 0.34),
            c(h, 0.42, 0.52),
            c(h + 8, 0.36, 0.7),
            c(h + 12, 0.28, 0.85),
            c(40, 0.12, 0.93),
            c(h - 14, 0.6, 0.46),
            c(any(28, 215), 0.18, 0.5),
          ];
      S.bands = [any(5, 8), any(0.7, 1), any(0.75, 1.15), any(0.9, 1.3)];
      S.storms = Math.floor(any(4, 8.9));
      S.aurora = any(0.5, 1);
      S.air = airy(0.007, { thick: 0.14, haze: 0.1, hazeColour: [1, 0.93, 0.82] });
      break;
    }
    case 'clear': {
      const h = any(213, 221);
      S.colours = [
        c(h + 4, 0.9, 0.2, 2),
        c(h + 1, 0.86, 0.32, 2),
        c(h - 2, 0.8, 0.43, 2),
        c(h - 6, 0.62, 0.62, 2),
        c(h - 8, 0.25, 0.9, 2),
        c(h + 6, 0.9, 0.15, 2),
        c(h + 4, 0.8, 0.25, 2),
      ];
      S.bands = [any(3, 5), any(0.5, 0.75), any(0.7, 1.1), 1.2];
      S.storms = 4;
      S.air = airy(0.016, { thick: 0.4, haze: 0.02 });
      break;
    }
    case 'puffy': {
      const h = any(260, 390);
      S.colours = [
        c(h, 0.24, 0.5),
        c(h + 8, 0.24, 0.6),
        c(h + 16, 0.24, 0.7),
        c(h + 24, 0.22, 0.8),
        c(h, 0.1, 0.9),
        c(h, 0.3, 0.5),
        c(h, 0.25, 0.5),
      ];
      S.bands = [any(2, 3.5), 0.5, 0.8, 0.9];
      S.air = airy(0.09, { thick: 0.55, haze: 0.35, hazeColour: [1, 0.9, 0.86], dimHaze: [0, 0.05, 0.08] });
      break;
    }
    case 'scorched':
    case 'hot': {
      const h = any(205, 262);
      S.colours = [
        c(h, 0.42, 0.14),
        c(h - 8, 0.4, 0.24),
        c(h - 14, 0.36, 0.36),
        c(h - 20, 0.3, 0.52),
        c(28, 0.3, 0.7),
        c(h, 0.4, 0.12),
        c(h, 0.4, 0.16),
      ];
      S.bands = [any(2.2, 3.6), 0.85, any(0.9, 1.3), 1.5];
      S.storms = 5;
      S.air = airy(type === 'hot' ? 0.03 : 0.04, { thick: 0.18, haze: 0.07, hazeColour: [1, 0.9, 0.82] });
      S.heat = [Math.min(3400, teq * 1.24), Math.min(2300, teq * 0.76), 0.8, 1500];
      if (teq > (type === 'hot' ? 1850 : 1250)) S.tail = Math.min(1, (teq - 1000) / 1400);
      break;
    }
    case 'young':
      S.colours = [
        c(14, 0.6, 0.2),
        c(18, 0.6, 0.3),
        c(24, 0.55, 0.42),
        c(30, 0.5, 0.55),
        c(34, 0.4, 0.7),
        c(10, 0.6, 0.18),
        c(14, 0.5, 0.2),
      ];
      S.bands = [any(4, 6), 0.95, 1.25, 1.1];
      S.storms = 6;
      S.air = airy(0.01, { thick: 0.08, haze: 0.1, hazeColour: [1, 0.8, 0.62] });
      S.heat = [Math.max(1150, teq * 1.08), Math.max(1150, teq * 1.08), 1, 1500];
      S.aurora = 0.6;
      break;
  }
  if (g.rings) S.ring = g.rings;
  Object.assign(S, o.note?.look);
  if (o.note?.hues) S.colours = o.note.hues.map(h => new THREE.Color(h).toArray());
  S.big = big;
  return S;
}

/** Light of a star on its worlds: its colour, but gentler, as an eye that has got used to it would see it. */
export function daylight(teff) {
  const c = heat(teff || 5772),
    k = 0.4;
  return c.map(v => 1 - k + k * v);
}
