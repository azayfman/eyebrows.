// The stars: 3.5 million real ones at their real places in space, from Hipparcos and Gaia. See docs/universe/stars.md.
import { dice } from '../glsl.js';
import { LY, PC, SOL, length, place, say } from '../space.js';
import { starfield, codeOfKelvin } from '../look/starfield.js';
import { numbers } from './stars-numbers.js';
import {
  ASTRAY,
  RSUN,
  SOOT,
  SWINGS,
  UNSURE,
  explain,
  foundOf,
  guessed,
  judge,
  kindOf,
  life,
  power,
  words,
} from '../look/starkind.js';

const TIERS = { low: 1, medium: 2, high: 3 }, // how many of the three parts of the catalogue are loaded
  COMPLETE = [9.75, 11, 11.9], // down to which brightness, seen from the Sun, nothing is missing then
  number = (v, digits = 3) =>
    v >= 1000 ? Math.round(+v.toPrecision(digits)).toLocaleString('en-US') : String(+v.toPrecision(digits)),
  years = y =>
    (y >= 1e9 ? number(y / 1e9, 2) + ' billion' : y >= 1e6 ? number(y / 1e6, 2) + ' million' : number(y, 2)) + ' years',
  // where a distance comes from that nobody has measured: `as` in core/stars-index.json
  HOW = {
    nebula: ' (as far as the nebula it belongs to)',
    cluster: ' (as far as the cluster it belongs to)',
    galaxy: ' (as far as the small galaxy it belongs to)',
    guess: ' (a rough guess from its type and its light)',
  };

/**
 * The names with what has been found out since that large file was published (`late` in core/stars-index.json): rows of `names` and `more`, facts
 * and notes are added or take the place of the old ones. Used by scripts/universe/milkyway-stars.mjs as well.
 */
export function renewed(names, late = {}) {
  const over = k => (late[k] ? [...new Map([...names[k], ...late[k]].map(r => [r[0], r])).values()] : names[k]);
  return {
    ...names,
    names: over('names'),
    more: over('more'),
    facts: { ...names.facts, ...late.facts },
    notes: { ...names.notes, ...late.notes },
    placed: late.placed || names.placed,
  };
}
/** Bytes that lie in planes (all first bytes, then all second ones) back to numbers. */
function unplane(b, at, n, Type) {
  const w = Type.BYTES_PER_ELEMENT,
    o = new Uint8Array(n * w);
  for (let k = 0; k < w; k++) for (let i = 0, j = at + k * n; i < n; i++) o[i * w + k] = b[j++];
  return new Type(o.buffer);
}

export default {
  id: 'stars',
  name: 'Stars',
  async make(U) {
    const [hipFile, list, index, heats] = await Promise.all([
        U.load('core/stars-hip.bin.gz?v=5'),
        U.load('core/stars-names.json.gz?v=7', 'json'),
        U.load('core/stars-index.json?v=7', 'json'),
        U.load('core/stars-heat.json.gz?v=5', 'json'),
      ]),
      names = renewed(list, index.late),
      field = starfield(U),
      items = new Map(), // the stars that somebody has asked for, id -> item
      tiers = U.q.save ? 1 : TIERS[U.q.name] || 3;
    U.items.kind('star', 'Stars', 5);
    U.starLimit = COMPLETE[0] - 2; // until the first files are in

    /* ---- what is known of a star, as an item ---- */
    const { facts: known, notes = {}, pairs = [] } = names;
    function star({
      id,
      name,
      also = [],
      at,
      abs,
      teff,
      sp = '',
      rank = 0,
      anchor,
      extra,
      more,
      v,
      by, // where its heat and its light come from when nobody has measured them, see guessed()
      ...found // what the builder has found out about it, see judge()
    }) {
      if (items.has(id)) return items.get(id);
      const [r, m, age, t, planets, stars] = known[id] || [],
        [text, notable, own = {}] = notes[id] || [];
      const far = length(at),
        // Dust hides much of the light of far stars, the coolest giants change theirs all the time, and some types are slips: see there
        star = judge({ ...found, abs, teff, sp, far, r, m, t, own: own.kind, unseen: !!by }),
        { unsure, astray, kind, real, size, how } = star,
        full = how === 'type' || how === 'least';
      ({ teff, sp } = star);
      const least = how === 'least' ? 'at least ' : '',
        usual = how === 'least' ? 'as an ordinary star so hot' : sp ? 'usual for its type' : 'usual for a star so hot',
        dark = by === 'cold', // nobody knows how warm it is either
        so =
          by === 'mass' ? ' (usual for a star so heavy)' : by === 'type' ? ' (usual for its type)' : ' (usual for a star so hot)',
        // how the size is known when nobody has measured it
        told = {
          measured: '',
          guess: so,
          light: ` (estimated from light and temperature${kind === 'faint' && far > 100 ? ', if no dust dims it' : ''})`,
          dust: ' (estimated from light and temperature, without the dust in front of it)',
          type: ` (${usual}; dust hides much of its light)`,
          least: ` (${usual}; dust hides much of its light)`,
          swings: ' (usual for a giant that swells and shrinks so much)',
          brown: ' (usual for a brown dwarf)',
          red: ' (usual for so faint a red dwarf)',
          white: ' (usual for a white dwarf)',
        }[how],
        sort = (unsure && kind !== 'wind' && !own.kind) || astray ? 'Star' : words(kind, teff, sp),
        // nothing else stands as far away as the stars of the two Magellanic Clouds, which are all put into the middle of theirs
        placed = HOW[index.as[id] || (far > 45e3 && far < 65e3 && 'galaxy')] || '',
        lum = power(real, teff);
      let pl;
      const it = {
        id,
        name,
        also,
        kind: 'star',
        rank: notable || rank,
        r: size * RSUN,
        guess: !r, // the size has not been measured
        unsure: (unsure && !r) || astray, // and nobody can tell it
        astray, // nor how far away it is
        teff,
        lum,
        abs,
        mass: star.mass || undefined, // in suns, as `suns` is their number: the part for planets asks for both
        suns: stars,
        look: kind,
        flat: own.flat,
        spin: own.days || own.axis ? { days: own.days || 20, axis: own.axis } : undefined,
        at: () => (pl ??= place(U.anchor(anchor || id, at))),
        text:
          text ||
          (astray ? ASTRAY : sort === 'Star' ? UNSURE : `${sort}. ${explain(kind, teff)}`) +
            (kind === 'giant' && found.soot ? ' ' + SOOT : '') +
            (kind === 'giant' && found.swings ? ' ' + SWINGS : '') +
            (full || (how === 'dust' && found.dust >= 0.75) ? ' Dust on the way to us hides much of its light.' : '') +
            (v === null ? ' No catalogue says how bright it is.' : ''),
        facts: async () => {
          const span = !unsure && !astray && life(real, teff, kind),
            q = more ? await more().catch(() => []) : [];
          return [
            [
              'Distance from the Sun',
              astray ? 'not known' : far < 3e5 ? `${number((far * PC) / LY, 4)} light years${placed}` : say(far * PC, 3),
            ],
            ...(v === undefined
              ? []
              : [
                  [
                    'Brightness in our sky',
                    v === null ? 'not known' : `${v.toFixed(1)} mag${v < 6 ? ' (visible to the eye)' : ''}`,
                  ],
                ]),
            ['Kind', sort + (sp ? `, spectral type ${sp}` : '')],
            [
              'Temperature',
              !unsure && !dark
                ? `${number(teff - 273, 3)} °C${t ? '' : by ? so : ' (estimated from its light)'}`
                : kind === 'wind'
                  ? 'several times as hot as the Sun'
                  : 'not known',
            ],
            [
              'Size',
              how === 'unknown'
                ? 'not known'
                : `${least}${['swings', 'brown', 'red', 'white'].includes(how) ? 'about ' : ''}${number(size)} × the Sun${told}`,
            ],
            ...(star.mass
              ? [['Mass', `${m ? '' : least}${number(star.mass)} × the Sun${m ? '' : full ? ` (${usual})` : ' (estimated)'}`]]
              : []),
            // within some 300 light years there is hardly any dust. (What a pulsing giant gives at its faintest tells nothing)
            ...(unsure || astray || how === 'swings' || (by && !(r && t))
              ? []
              : [
                  [
                    r || far < 100 || found.soot ? 'Light' : 'Light that gets through to us',
                    `${number(r || found.soot ? lum : power(abs, teff))} × the Sun`,
                  ],
                ]),
            ...(age ? [['Age', years(age * 1e9)]] : span ? [['Stars like it live for', 'about ' + years(span)]] : []),
            ...(stars > 1 ? [['Stars in its system', String(stars)]] : []),
            ...(planets ? [['Known planets', String(planets)]] : []),
            ...q,
          ];
        },
        made:
          (unsure && !r) || astray
            ? 'Its surface, its size and its colour are generated: nobody has seen it from close.'
            : 'Its surface is generated from its size and temperature: nobody has seen it from close.',
        ...extra,
      };
      items.set(id, it);
      return it;
    }

    /* ---- the Sun ---- */
    const sun = star({
      id: 'sun',
      name: 'The Sun',
      also: ['Sun', 'Sol'],
      at: [0, 0, 0],
      abs: 4.83,
      teff: 5772,
      sp: 'G2V',
      rank: 100,
      extra: {
        r: RSUN,
        lum: 1,
        colour: '#fff1dc',
        at: () => place(SOL),
        text: 'Our star. It holds 99.8 percent of all the matter in the solar system, and its light needs eight minutes to reach the Earth.',
        facts: () => [
          ['Kind', 'Yellow dwarf, spectral type G2V'],
          ['Temperature', '5,500 °C at the surface, 15.7 million °C in the core'],
          ['Size', '1,391,400 km across, 109 × the Earth'],
          ['Mass', '333,000 × the Earth'],
          ['Turns once in', '25 days at the equator, 34 days near the poles'],
          ['Age', '4.57 billion years'],
          ['Will shine for', 'about 5 billion years more'],
        ],
        made: 'The pattern on its surface is generated, but has the true size and speed.',
        links: [['NASA', 'https://science.nasa.gov/sun/']],
      },
    });
    field.home = { id: 'sun', place: place(SOL), colour: [1, 0.96, 0.9], lum: 1, r: RSUN, item: sun };
    field.add({
      id: 'sun',
      n: 1,
      at: [0, 0, 0],
      p: new Float32Array(3),
      k: new Float32Array([4.83, codeOfKelvin(5772)]),
      item: () => sun,
      place: () => sun.at(),
    });

    /* ---- Hipparcos: the stars that people know, exact ---- */
    const raw = new Uint8Array(hipFile),
      N = new DataView(hipFile).getUint32(0, true),
      xyz = unplane(raw, 4, N * 3, Float32Array),
      V = unplane(raw, 4 + N * 12, N, Int16Array),
      T = unplane(raw, 4 + N * 14, N, Uint16Array),
      step = unplane(raw, 4 + N * 16, N, Uint16Array),
      hip = new Uint32Array(N),
      p = new Float32Array(N * 3),
      k = new Float32Array(N * 2),
      // what is known better than in that file, and the stars of which nobody can tell how hot they are (scripts/universe/stars-heat.mjs)
      sums = (l, h = 0) => l.map(s => (h += s)),
      better = new Map(sums(heats.hip).map((h, i) => [h, heats.t[i] * 10])),
      found = foundOf(heats),
      late = new Map(index.late?.far);
    for (let i = 0, h = 0; i < N; i++) {
      hip[i] = h += step[i];
      T[i] = better.get(h) || T[i];
      for (let j = 0; j < 3; j++) p[i * 3 + j] = xyz[j * N + i];
      // some stand elsewhere than in that file
      const by = late.has(h) ? late.get(h) / Math.hypot(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]) : 1;
      if (by !== 1) for (let j = 0; j < 3; j++) p[i * 3 + j] *= by;
      k[i * 2] = V[i] / 100 + 5 - 5 * Math.log10(Math.hypot(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
      k[i * 2 + 1] = codeOfKelvin(T[i]);
    }
    const rowOf = h => {
        let a = 0,
          b = N - 1;
        while (a < b) {
          const m = (a + b) >> 1;
          if (hip[m] < h) a = m + 1;
          else b = m;
        }
        return hip[a] === h ? a : -1;
      },
      named = new Map(names.names.map(n => [n[0], n]));
    // a name of its own counts more than a letter, and bright stars more than faint ones
    const rankOf = (name, v) =>
      Math.max(
        4,
        Math.min(
          88,
          (/^(\S+ )?\S+$/.test(name) && !/\d|^(Alpha|Beta|Gamma|Delta) /.test(name) ? 60 : 40) - v * 6.5 + (v < 1.7 ? 14 : 0),
        ),
      );
    function hipStar(i) {
      const id = 'star:' + hip[i],
        n = named.get(hip[i]);
      return (
        items.get(id) ||
        star({
          id,
          name: n?.[1] || 'HIP ' + hip[i],
          also: [...(n?.[2] ? n[2].split('|') : []), 'HIP ' + hip[i]],
          at: [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]],
          abs: k[i * 2],
          teff: T[i],
          ...found.get(hip[i]),
          v: V[i] / 100,
          sp: n?.[3],
          rank: n ? rankOf(n[1], V[i] / 100) : 2,
        })
      );
    }

    /* ---- the others with a name: neighbours of the Sun and stars with planets ---- */
    const M = names.more,
      guesses = new Map(), // row -> what is said of a star whose brightness or heat nobody knows
      mp = new Float32Array(M.length * 3),
      mk = new Float32Array(M.length * 2),
      moreRow = new Map(M.map((m, i) => [m[0], i]));
    M.forEach((m, i) => {
      mp.set(m.slice(3, 6), i * 3);
      mk[i * 2] = m[6] + 5 - 5 * Math.log10(Math.hypot(m[3], m[4], m[5]));
      mk[i * 2 + 1] = codeOfKelvin(m[7]);
      const [, mass, , t] = known[m[0]] || [],
        g = guessed({ id: m[0], abs: mk[i * 2], teff: m[7], sp: m[8], m: mass, t });
      if (!g) return;
      guesses.set(i, g);
      mk[i * 2] = g.abs;
      mk[i * 2 + 1] = codeOfKelvin(g.teff);
    });
    const moreStar = i => {
      const m = M[i],
        g = guesses.get(i);
      return (
        items.get(m[0]) ||
        star({
          id: m[0],
          name: m[1],
          also: m[2] ? m[2].split('|') : [],
          at: [mp[i * 3], mp[i * 3 + 1], mp[i * 3 + 2]],
          abs: mk[i * 2],
          teff: g ? g.teff : m[7],
          ...(g && { by: g.by, unsure: g.by === 'nothing' }),
          v: g?.dark ? null : m[6],
          sp: m[8],
          rank: Math.max(4, 22 - m[6]),
        })
      );
    };
    // planets of other stars hang on the place of their star: whoever was first has set it. And a measured temperature gives the colour
    for (const id in known) {
      const row = id.startsWith('star:') ? rowOf(+id.slice(5)) : moreRow.get(id),
        to = id.startsWith('star:') ? p : mp;
      if (row === undefined || row < 0) continue;
      if (known[id][3]) (to === p ? k : mk)[row * 2 + 1] = codeOfKelvin(known[id][3]);
      const own = [to[row * 3], to[row * 3 + 1], to[row * 3 + 2]],
        a = U.anchor(id) || U.anchor(id, own);
      a.at.forEach((v, j) => (to[row * 3 + j] = v));
      a.at = [to[row * 3], to[row * 3 + 1], to[row * 3 + 2]];
    }
    field.add({ id: 'hip', n: N, at: [0, 0, 0], p, k, item: hipStar });
    field.add({ id: 'more', n: M.length, at: [0, 0, 0], p: mp, k: mk, item: moreStar });

    /* ---- companions of well-known stars ---- */
    const AU = 1.495978707e8,
      twins = pairs.map(([id, name, of, off, v, teff, sp]) => {
        const row = of.startsWith('star:') ? rowOf(+of.slice(5)) : moreRow.get(of),
          from = of.startsWith('star:') ? p : mp,
          main = [from[row * 3], from[row * 3 + 1], from[row * 3 + 2]],
          abs = v + 5 - 5 * Math.log10(length(main)),
          at = main.map((v, i) => v + (off[i] * AU) / PC),
          // one that has planets is the anchor of them
          own = known[id]?.[4]
            ? place(U.anchor(id, at))
            : place(
                U.anchor(of, main),
                off.map(x => x * AU),
              );
        return { id, name, of, main, off, abs, teff, sp, v, own };
      });
    const twinStar = t => items.get(t.id) || star({ ...t, at: t.main, rank: 40, extra: { at: () => t.own, parent: t.of } });
    for (const t of twins)
      field.add({
        id: t.id,
        n: 1,
        at: t.main,
        p: new Float32Array(t.off.map(x => (x * AU) / PC)),
        k: new Float32Array([t.abs, codeOfKelvin(t.teff)]),
        item: () => twinStar(t),
        place: () => t.own,
      });

    /* ---- Gaia: the rest, in files that come one after another ---- */
    const cubes = index.cubes.map(([tier, file, from, n, x, y, z, size, first], no) => ({
      no,
      tier,
      file,
      from,
      n,
      at: [x, y, z],
      size,
      first,
    }));
    function gaiaStar(cube, i) {
      const id = `gaia:@${cube.no}.${i}`;
      if (items.has(id)) return items.get(id);
      const s = field.read(cube.set, i),
        d = length(s.at);
      return star({
        id,
        name: words(kindOf(s.abs, s.teff), s.teff),
        at: s.at,
        abs: s.abs,
        teff: s.teff,
        v: s.abs + 5 * Math.log10(d) - 5,
        rank: 1,
        more: async () => {
          const no = await number64(cube, i);
          return [['Number in the Gaia catalogue', no]];
        },
      });
    }
    const idFiles = new Map();
    async function number64(cube, i) {
      if (!idFiles.has(cube.file))
        idFiles.set(
          cube.file,
          U.load(`stars/ids/${cube.file}.bin.gz?v=${index.v}`).then(b => new Uint8Array(b)),
        );
      const b = await idFiles.get(cube.file),
        n = b.length / 8;
      let v = 0n;
      for (let j = 7; j >= 0; j--) v = v * 256n + BigInt(b[j * n + cube.from + i]);
      return String(v);
    }
    async function loadFile(no) {
      const n = index.files[no][1],
        b = new Uint8Array(await U.load(`stars/stars/${no}.bin.gz?v=${index.v}`, 'buffer', 'later'));
      for (const c of cubes) {
        if (c.file !== no) continue;
        const a = new Uint16Array(c.n * 4);
        for (let i = 0, j = c.from; i < c.n; i++, j++) {
          a[i * 4] = b[j] | (b[n + j] << 8);
          a[i * 4 + 1] = b[2 * n + j] | (b[3 * n + j] << 8);
          a[i * 4 + 2] = b[4 * n + j] | (b[5 * n + j] << 8);
          a[i * 4 + 3] = b[6 * n + j] | (b[7 * n + j] << 8);
        }
        // a few stand in the list of names as well: here the one after them takes their place
        for (const [cube, i] of index.out || []) if (cube === c.no) a.copyWithin(i * 4, i * 4 + 4, i * 4 + 8);
        c.set = field.add({ id: 'gaia:' + c.no, n: c.n, at: c.at, size: c.size, a, item: i => gaiaStar(c, i) });
        await new Promise(r => setTimeout(r, 0)); // room for a picture in between
      }
    }
    /** The files that matter most from where the camera is come first. */
    async function loadAll() {
      const left = new Set(index.files.map((_, i) => i).filter(i => index.files[i][0] < tiers)),
        worth = no => {
          const c = [0, 1, 2].map(i => U.cam.at.a.at[i] + U.cam.at.p[i] / PC);
          let best = 99;
          for (const q of cubes)
            if (q.file === no) {
              const d = Math.max(10, Math.hypot(...q.at.map((v, i) => v + q.size / 2 - c[i])) - q.size * 0.87);
              best = Math.min(best, q.first + 5 * Math.log10(d) - 5);
            }
          return best;
        };
      const next = async () => {
        while (left.size) {
          const lowest = Math.min(...[...left].map(i => index.files[i][0])),
            no = [...left].filter(i => index.files[i][0] === lowest).sort((a, b) => worth(a) - worth(b))[0];
          left.delete(no);
          try {
            await loadFile(no);
          } catch (e) {
            console.warn('universe: stars', no, e.message);
          }
          if (![...left].some(i => index.files[i][0] === lowest)) U.starLimit = COMPLETE[lowest];
        }
      };
      await Promise.all([next(), next(), next()]);
      field.complete = true;
      U.emit('stars');
    }
    loadAll();
    // stars that the Milky Way part has generated between the real ones: they get their bodies here as well
    field.guest(() => (U.layers.get('milkyway')?.shown ? U.layers.get('milkyway').closest?.(16) : null));

    /* ---- names on screen and in the search ---- */
    const wellKnown = [
      { item: () => sun, x: 0, y: 0, z: 0, abs: 4.83, rank: 100 },
      ...names.names
        .map(n => [rowOf(n[0]), n])
        .filter(([i]) => i >= 0)
        .map(([i, n]) => ({
          item: () => hipStar(i),
          x: p[i * 3],
          y: p[i * 3 + 1],
          z: p[i * 3 + 2],
          abs: k[i * 2],
          rank: notes['star:' + n[0]]?.[1] || rankOf(n[1], V[i] / 100),
          names: [n[1], ...n[2].split('|')],
        })),
      ...M.map((m, i) => ({
        item: () => moreStar(i),
        x: mp[i * 3],
        y: mp[i * 3 + 1],
        z: mp[i * 3 + 2],
        abs: mk[i * 2],
        rank: notes[m[0]]?.[1] || Math.max(4, 22 - m[6]),
        names: [m[1], ...m[2].split('|')],
      })),
      ...twins.map(t => ({
        item: () => twinStar(t),
        x: t.main[0],
        y: t.main[1],
        z: t.main[2],
        abs: t.abs,
        rank: notes[t.id]?.[1] || 30,
        names: [t.name],
        of: t.main,
      })),
    ].sort((a, b) => b.rank - a.rank);
    U.items.add(sun);
    U.items.source({
      kinds: { star: N + M.length + index.files.reduce((s, f) => s + (f[0] < tiers ? f[1] : 0), 0) },
      find(id) {
        if (items.has(id)) return items.get(id);
        const m = /^star:(\d+)$/.exec(id);
        if (m) {
          const i = rowOf(+m[1]);
          return i < 0 ? null : hipStar(i);
        }
        if (moreRow.has(id)) return moreStar(moreRow.get(id));
        const twin = twins.find(t => t.id === id);
        if (twin) return twinStar(twin);
        const g = /^gaia:@(\d+)\.(\d+)$/.exec(id),
          c = g && cubes[+g[1]];
        return c?.set && +g[2] < c.n ? gaiaStar(c, +g[2]) : null;
      },
      named: {
        n: wellKnown.length,
        of: i => wellKnown[i].names || [],
        rank: i => wellKnown[i].rank,
        item: i => wellKnown[i].item(),
      },
      search(q) {
        const i = rowOf(+(/^hip ?(\d+)$/.exec(q)?.[1] || 0));
        return i < 0 ? [] : [hipStar(i)];
      },
      list: (kind, from, n) => wellKnown.slice(1 + from, 1 + from + n).map(w => w.item()),
    });
    // the numbers that most stars have in two older catalogues are only fetched when somebody opens the search
    U.items.later(async () => {
      const no = numbers(await U.load('core/stars-numbers.bin.gz'));
      return {
        search(q) {
          const [, of, n] = /^(hd|hr)e? ?(\d+)$/.exec(q) || [];
          return (of ? no[of](+n) : [])
            .map(h => rowOf(h))
            .filter(i => i >= 0)
            .map(i => {
              const x = hipStar(i),
                name = `${of.toUpperCase()} ${+n}`;
              if (x.name !== name && !x.also.includes(name)) x.also.push(name);
              return x;
            });
        },
      };
    }, ['HD and HR numbers of stars']);

    // the planets layer had a Sun of its own at first
    const alone = () => {
      const old = U.items.find('sun');
      if (!old || old === sun) return;
      old.mesh?.scale.setScalar(0);
      U.items.remove(['sun']);
      U.items.add(sun);
    };
    alone();
    U.on('layer', alone);

    const rel = [0, 0, 0];
    return {
      mid: field.group,
      near: field.near,
      field,
      update: field.update,
      room: field.room,
      pick: (dir, angle) => field.pick(dir, angle),
      lights: field.lights,
      star, // makes an item of a star that another layer has
      /** Where a star of Hipparcos is (parsecs from the Sun), and how bright it is seen from there: for the constellations. */
      placeOf(h) {
        const i = rowOf(h);
        return i < 0 ? null : [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
      },
      brightness: h => V[rowOf(h)] / 100,
      labels(f, add) {
        const at = U.cam.at,
          c = [0, 1, 2].map(i => at.a.at[i] + at.p[i] / PC);
        let n = 0;
        const near = field.nearest;
        for (const w of wellKnown) {
          rel[0] = w.x - c[0];
          rel[1] = w.y - c[1];
          rel[2] = w.z - c[2];
          const d = length(rel),
            m = w.abs + 5 * Math.log10(Math.max(d, 1e-9)) - 5,
            // what is faint from here loses, what is close gains
            weight = w.rank - Math.max(0, m - 1.5) * 9 + 40 * Math.max(0, 1 - d / 2);
          if (weight < 12 || (w.of && d > 0.05)) continue;
          for (let i = 0; i < 3; i++) rel[i] *= PC;
          add(w.item(), Math.min(100, weight), rel);
          if (++n > 70) break;
        }
        if (near && near.d < 0.5 && near.set) add(near.set.item(near.i), 45);
      },
    };
  },
};
/** The seed of a star's looks. */
export const seedOf = id => dice(id)() * 1000;
