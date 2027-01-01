// One row for everybody who is on several sanctions lists. The lists do not name each other, apart from the number of the United Nations,
// so the same party is told by what it is called and by what belongs to it alone: a tax number, a passport, a birthday, a website.
// Rows are those of sanctions.mjs, with three parts that are not written to the file: [9] the number of the United Nations,
// [10] the numbers of papers and [11] all birthdays, of which the details only give the first few.

import { FORM, readings } from '../js/inv/readings.js';
import { saysTheSame } from './tongues.mjs';

/** A name as its words in alphabetical order, so that "DOE, John" and "John Doe" are the same. */
export const nameKey = s =>
  String(s)
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’`‘]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .sort()
    .join(' ');
/** The names of a row without those that are the same but for the order, the capitals or an accent. The first one leads. */
export const names = l => {
  const by = new Map();
  for (const n of l) {
    const t = String(n || '')
        .replace(/\s+/g, ' ')
        .trim(),
      k = nameKey(t);
    if (k && !by.has(k)) by.set(k, t);
  }
  return [...by.values()];
};
// the US writes center, organization and defense
const plainly = o => Object.assign(Object.create(null), o), // “constructor” is a word of names too
  BRITISH = plainly({ center: 'centre', defense: 'defence', theater: 'theatre', program: 'programme' }),
  // “Iran's Revolutionary Guard Corps” and “Iranian Revolutionary Guard Corps”
  LAND = plainly(
    Object.fromEntries(
      'iran:irans,iranian russia:russias,russian syria:syrias,syrian libya:libyas,libyan belarus:belarusian,belorussian korea:koreas,korean crimea:crimean iraq:iraqs,iraqi cuba:cubas,cuban venezuela:venezuelan ukraine:ukrainian china:chinese lebanon:lebanese sudan:sudanese'
        .split(' ')
        .map(l => l.split(':'))
        .flatMap(([land, l]) => l.split(',').map(w => [w, land])),
    ),
  ),
  /** “Voice of Europe S.R.O.” without what sort of company it is, where that is written with dots. */
  undotted = name =>
    name.replace(/(?<![\p{L}\p{N}.])(?:\p{L}\.\s?){1,3}\p{L}(?![\p{L}\p{N}])\.?/gu, t =>
      FORM.has(nameKey(t.replace(/[.\s]/g, ''))) ? ' ' : t,
    ),
  bare = key =>
    key
      .split(' ')
      .filter(w => !FORM.has(w))
      .map(w => BRITISH[w] || LAND[w] || w.replace(/iz(?=ations?$)/, 'is'))
      .sort()
      .join(' ') || key,
  // Ltd and Limited are one word
  LONG = plainly({ ltd: 'limited', co: 'company', corp: 'corporation', inc: 'incorporated' }),
  spelled = key =>
    key
      .split(' ')
      .map(w => LONG[w] || w)
      .sort()
      .join(' ');

/* ---- birthdays ---- */
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
/* “8 Nov 1985 to 7 Nov 1986” and “1957 to 1962” say a span of years and no day. */
const span = s =>
  s.replace(/(?:(?:\d{1,2} )?[A-Z][a-z]{2} )?(\d{4})(?: to |-)(?:(?:\d{1,2} )?[A-Z][a-z]{2} )?(\d{4})/g, (_, a, b) =>
    Array.from({ length: Math.min(20, Math.max(1, b - a + 1)) }, (_, i) => +a + i).join(', '),
  );
/** The dates of birth in the details of a row: [{ day: '1952-10-07' or '', y }]. */
export const birthdays = t =>
  [...(t || '').matchAll(/\bDOB ([^;]+)/g)].flatMap(([, s]) =>
    [...span(s).matchAll(/(\d{4}-\d\d-\d\d)|(?:(\d{1,2}) )?(?:([A-Z][a-z]{2})[a-z]* )?(\d{4})/g)].map(([, iso, d, m, y]) => {
      const month = MONTHS.indexOf(m) + 1,
        two = n => String(n).padStart(2, '0');
      return iso ? { y: iso.slice(0, 4), day: iso } : { y, day: d && month ? `${y}-${two(month)}-${two(d)}` : '' };
    }),
  );
/* The first of January stands for “some time in that year” on many papers. */
const real = l => l.filter(x => x.day && !x.day.endsWith('-01-01')).map(x => x.day);
const meet = (a, b) => a.some(x => b.includes(x));
/** Whether two days are one with a slip of the pen: day and month the other way round, or one of the three parts wrong. */
const slip = (a, b) => {
  const [p, q] = [a.split('-'), b.split('-')];
  return p.filter((x, i) => x === q[i]).length === 2 || (p[0] === q[0] && p[1] === q[2] && p[2] === q[1]);
};
/** 2: born on the same day, 1: in the same year, as far as is known, 0.5: nearly the same day, 0: nobody knows, -1: not the same. */
function birth(a, b) {
  if (!a.length || !b.length) return 0;
  const x = real(a),
    y = real(b);
  if (x.length && y.length) return meet(x, y) ? 2 : x.some(p => y.some(q => slip(p, q))) ? 0.5 : -1;
  const [p, q] = [a, b].map(l => l.map(x => x.y));
  return meet(p, q) ? 1 : -1;
}

/* ---- names of people ---- */
/* Alexander and Aleksandr, Yuriy and Jurij, Fyodor and Fedor, Sergeyevich and Sergeevich: one name in the letters of several offices. */
const heard = new Map();
const sound = w => {
  if (!heard.has(w))
    heard.set(
      w,
      w
        .replaceAll('x', 'ks')
        .replace(/[yj]/g, 'i')
        .replaceAll('w', 'v')
        .replace(/i(?=[eo])/g, '')
        .replace(/(.)\1+/g, '$1'),
    );
  return heard.get(w);
};
/** Whether two words differ by one letter at most: Sergei and Sergey. Short words must be equal, and Kamal is not Jamal. */
function near(v, w) {
  if (v === w) return true;
  const [a, b] = [sound(v), sound(w)];
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1 || (a.length === b.length && a[0] !== b[0])) return false;
  let i = 0,
    j = 0;
  while (i < a.length && a[i] === b[i]) i++;
  while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  return Math.max(a.length, b.length) - i - j < 2;
}
/** Whether every word of the shorter name is in the longer one: “Sergey Lavrov” and “LAVROV, Sergei Viktorovich”. */
function within(a, b) {
  const [x, y] = [a.split(' '), b.split(' ')].sort((p, q) => p.length - q.length),
    left = [...y];
  return (
    x.length > 1 &&
    x.every(w => {
      const i = left.findIndex(v => near(w, v));
      return i >= 0 && left.splice(i, 1);
    })
  );
}

/** The same with three words or more, which few people share. */
const full = (a, b) => Math.min(a.split(' ').length, b.split(' ').length) > 2 && within(a, b);

/* ---- who is who ---- */
/** The numbers of papers out of a text: tax numbers, registrations, passports. What is too short for one party alone is left out. */
export const papers = t => [
  ...new Set(
    (
      String(t || '')
        .toUpperCase()
        // “114 237 300 24 30” is one number, and so is “9 102 006 047”
        .replace(/(?<=\d)[ \u00a0](?=\d{2,4}(?:\D|$))/g, '')
        .replace(/(?<=[A-Z\d])-(?=\d)/g, '')
        .match(/[A-Z\d]{7,20}/g) || []
    ).filter(x => x.replace(/\D/g, '').length > 5),
  ),
];
/* The office where a Russian company pays its taxes has a number too, and thousands of companies pay there. */
const office = x => /^\d{4}[\dA-Z]{2}001$/.test(x);
/* Numbers that a company has one of: its tax number and its registration in Russia, which begins with 1 or 5. Two that differ are two
   companies. Those that begin with 2 or more stand for an entry in the register, and each change has one. */
const ONE = [/^\d{10}$/, /^[15]\d{12}$/];
/** Whether two numbers are one with a slip of the pen: 5402534261 and 5402534361, or two digits that changed places. */
const typo = (a, b) => {
  const at = [...a].flatMap((c, i) => (c === b[i] ? [] : [i]));
  return (
    a.length === b.length &&
    (at.length === 1 || (at.length === 2 && at[1] === at[0] + 1 && a[at[0]] === b[at[1]] && a[at[1]] === b[at[0]]))
  );
};

/* What the programmes of the lists are about. One name of one word, such as Neptune, is another firm under Syria than under Russia. */
const ABOUT = [
  /ukrain|russia/i,
  /\biran|ifsr|irgc|ifca/i,
  /syria|paarss/i,
  /korea|dprk/i,
  /belarus/i,
  /burma|myanmar/i,
  /libya/i,
  /venezuela/i,
  /cuba/i,
  /sudan|darfur/i,
  /congo/i,
  /iraq/i,
  /somalia/i,
  /yemen/i,
  /haiti/i,
  /central african|^car$/i,
  // from here on no countries
  /chemical/i,
  /human rights|glomag|magnit/i,
  /qaida|qaeda|isil|sdgt|terror|taliban|afghan/i,
];
const about = x => ABOUT.flatMap((re, i) => (re.test(x.r[3]) ? [i] : []));
const clash = (x, y) => {
  const [a, b] = [about(x), about(y)];
  return a.length > 0 && b.length > 0 && !meet(a, b);
};
/* A ministry of defence under Syria is not the one under North Korea, and a centre under Syria may well be one for chemical weapons. */
const LANDS = ABOUT.findIndex(re => re.test('chemical'));
const abroad = (x, y) => {
  const [a, b] = [x, y].map(z => about(z).filter(i => i < LANDS));
  return a.length > 0 && b.length > 0 && !meet(a, b);
};
/* How well a name must fit before it counts alone. */
const MAIN = 3, // both lists lead with it, and 2: one of them does
  ALSO = 1; // another name of both

/**
 * Joins the rows of one party. What settles it: a number of the US, of the United Nations, of a ship or of its papers, and for people
 * the birthday with the name. By the name alone two rows are joined when they are on two different lists, each fits the other better
 * than anything else on that list does, and nothing speaks against it. The row that comes first leads.
 */
export function joinedLists(all) {
  const R = all.map((r, i) => {
      const all = [r[1], ...(r[4] || [])],
        person = r[2] === 'individual',
        keys = [...new Set(all.map(nameKey).filter(Boolean))],
        // “Haqqani Network (HQN)” on one list is “Haqqani Network” on another. The EU writes its other names in 24 languages
        read = person ? [] : all.map((n, i) => readings(n, !i || r[0] !== 'EU')),
        plain = l =>
          l
            .map(n => nameKey(undotted(n || '')) || nameKey(n))
            .filter(Boolean)
            .map(bare),
        lead = person ? keys.slice(0, 1) : [...new Set(plain([r[1], ...(read[0]?.lead || [])]))];
      return {
        i,
        r,
        list: r[0],
        type: r[2],
        person,
        keys,
        lead, // all that it is called in the first place
        short: person ? keys : [...new Set([...lead, ...plain(all), ...read.flatMap(o => plain([...o.lead, ...o.also]))])],
        born: person ? birthdays(r[11] || r[7]) : [],
        papers: (r[10] || []).filter(x => person || (x.length > 8 && !office(x))),
        brief: person ? [] : (r[10] || []).filter(x => x.length < 9), // another company has the same one in another country
        sites: (r[6] || []).filter(x => /^(?:Site|Email) /.test(x)),
      };
    }),
    up = R.map((_, i) => i), // a row -> an earlier one of its party
    first = i => (up[i] === i ? i : (up[i] = first(up[i]))),
    parties = new Map(R.map(x => [x.i, [x]])), // the first row -> all rows
    of = x => parties.get(first(x.i)),
    join = (a, b) => {
      const [x, y] = [first(a.i), first(b.i)].sort((p, q) => p - q);
      if (x === y) return;
      up[y] = x;
      parties.get(x).push(...parties.get(y));
      parties.delete(y);
    },
    /** All pairs of one type that have something in common. what(row): what that can be. What too many have says nothing. */
    alike = (what, most = 30) => {
      const m = new Map(),
        out = new Map();
      for (const x of R) for (const k of new Set(what(x))) (m.get(x.type + k) || m.set(x.type + k, []).get(x.type + k)).push(x);
      for (const l of m.values())
        if (l.length <= most) l.forEach((y, n) => l.slice(0, n).forEach(x => out.set(x.i * R.length + y.i, [x, y])));
      return [...out.values()];
    },
    /** Whether nothing speaks against two rows, with all that is known about their parties, being one. */
    may = (x, y) => {
      const a = of(x),
        b = of(y);
      if (x.person)
        return (
          birth(
            a.flatMap(x => x.born),
            b.flatMap(x => x.born),
          ) >= 0
        );
      const [p, q] = [a, b].map(l => l.flatMap(x => x.papers)),
        [v, w] = [a, b].map(l => l.some(x => x.keys.some(k => /\bmilitary\b.*\bwing\b/.test(k))));
      // the military wing of a party is not the party
      if (v !== w) return false;
      return ONE.every(re => {
        const [v, w] = [p, q].map(l => l.filter(x => re.test(x)));
        return !v.length || !w.length || v.some(p => w.some(q => p === q || typo(p, q)));
      });
    },
    /* Words such as “bank”, “plant” or “research”, which say little about who somebody is. */
    often = new Map();
  for (const x of R) for (const w of new Set(x.short.flatMap(k => k.split(' ')))) often.set(w, (often.get(w) || 0) + 1);
  const telling = x => [...new Set(x.short.flatMap(k => k.split(' ')))].filter(w => w.length > 2 && often.get(w) < 200),
    /** How many telling words two rows have in common. */
    together = (x, y) => telling(x).filter(w => telling(y).some(v => near(w, v))).length,
    reason = x => x.r[3].replace(/ \(.*\)$/, '');

  for (const [x, y] of alike(
    ({ r, type }) => [
      ...(r[0].startsWith('US') ? ['us ' + r[5]] : []),
      ...(type === 'vessel' ? r[6].filter(x => x.startsWith('IMO ')) : []),
      ...(type === 'entity' ? r[6].filter(x => x.startsWith('Company-IMO ')) : []),
    ],
    99,
  ))
    // a shipping company that carries on under another name keeps its number, and one list may have both
    if (x.type !== 'entity' || x.list !== y.list || x.r[5] === y.r[5]) join(x, y);
  // the number of the United Nations, next to the record that has it. The other lists have a few of them wrong
  for (const [x, y] of alike(
    ({ r }) => (r[0] === 'UN' ? [r[5].toLowerCase()] : /\d/.test(r[9] || '') ? [r[9].toLowerCase()] : []),
    99,
  ))
    if ((x.list === 'UN' || y.list === 'UN') && together(x, y) > (birth(x.born, y.born) < 0 ? 1 : 0)) join(x, y);
  // the same papers, and something of the name too: some numbers are a slip of the pen, or those of the company above
  for (const [x, y] of alike(x => x.papers, 12))
    if (
      x.person || x.list !== y.list ? together(x, y) && (may(x, y) || meet(x.lead, y.lead)) : meet(x.short, y.short) && may(x, y)
    )
      join(x, y);
  /* The same papers, and names that have no word in common because they are in two languages. */
  const issuer = x => x.list.slice(0, 2), // “US” and “US other” are lists of one office
    called = x => [x.r[1], ...(x.r[4] || [])],
    best = (l, m) => Math.max(...l.flatMap(a => m.map(b => saysTheSame(a, b)))),
    said = (x, y) => best(called(x), called(y)),
    /** Whether the main name of one of them is a name of the other. */
    leads = (x, y) => Math.max(best([x.r[1]], called(y)), best(called(x), [y.r[1]])) === 2,
    /** Whether two rows have two numbers in common, such as the tax number and the registration. */
    both = (x, y) =>
      x.papers.filter(p => y.papers.includes(p)).some((p, i, l) => l.slice(0, i).some(q => !p.includes(q) && !q.includes(p))),
    /** Whether their parties are on different lists altogether. */
    strangers = (x, y) => of(x).every(p => of(y).every(q => issuer(p) !== issuer(q))),
    /** Whether another record on the list of x has both numbers of y as well. Then the name tells which of them y is. */
    rivals = (x, y, fit) =>
      R.some(
        z =>
          z.type === x.type && issuer(z) === issuer(x) && first(z.i) !== first(x.i) && both(z, y) && !(fit && said(z, y) < fit),
      );
  for (const { x, y, two, fit } of alike(x => (x.person ? [] : x.papers), 12)
    .filter(([x, y]) => strangers(x, y))
    .map(([x, y]) => ({ x, y, two: both(x, y), fit: said(x, y) }))
    .sort((a, b) => b.two + b.fit - a.two - a.fit))
    if (
      strangers(x, y) &&
      // a company has its tax number and its registration for itself, whatever it is called by now
      (two ? may(x, y) && !rivals(x, y, fit) && !rivals(y, x, fit) : fit && (may(x, y) || leads(x, y)))
    )
      join(x, y);
  for (const [x, y] of alike(x => x.brief, 12)) if (x.list !== y.list && together(x, y) > 1 && may(x, y)) join(x, y);
  // born on the same day. One list has somebody twice only when both records have one name in common, word for word
  for (const [x, y] of alike(x => real(x.born), 99))
    if (x.list === y.list ? meet(x.keys, y.keys) : x.keys.some(a => y.keys.some(b => within(a, b)))) join(x, y);

  /* by name */
  const fit = ([x, y]) => {
      const same = x.short.filter(k => y.short.includes(k)),
        at = k => x.lead.includes(k) + y.lead.includes(k),
        level = Math.max(...same.map(at), x.person && full(x.keys[0], y.keys[0]) ? 1 : 0) + 1,
        best = same.filter(k => at(k) >= Math.max(...same.map(at))),
        site = meet(x.sites, y.sites),
        exact = x.keys.filter(k => y.keys.some(q => q === k || spelled(q) === spelled(k))).length;
      return {
        x,
        y,
        level,
        long: Math.max(...best.map(k => k.replaceAll(' ', '').length)),
        words: Math.max(...same.map(k => k.split(' ').length)),
        more: same.length > 1 || site,
        many: same.filter(k => k.includes(' ') && k.length > 12).length,
        points: level + (site ? 1.5 : 0) + Math.min(exact, 9) / 10,
      };
    },
    fits = alike(x => (x.type === 'vessel' ? [] : x.short.filter((k, i) => !x.person || !i || k.includes(' '))))
      .map(fit)
      .filter(({ x, y, level, long, words, more }) => {
        if (!x.person)
          return (
            !(words < 2 && long < 8 && clash(x, y)) && (more || (level === MAIN ? long > 4 || reason(x) === reason(y) : long > 6))
          );
        const b = birth(x.born, y.born);
        if (b === 1) return words < 2 ? level === MAIN && !clash(x, y) : level > ALSO || more || words > 2;
        // nobody knows: a long name, or several, under the same programme. Names such as Kim Yong Chol are those of many
        return (
          level === MAIN &&
          (b ? b > 0 && words > 2 && !clash(x, y) : (long > 12 || more) && (reason(x) === reason(y) || meet(about(x), about(y))))
        );
      })
      .sort((a, b) => b.points - a.points),
    those = new Map(), // a row -> all that fit it
    /**
     * Whether two records of one list are about the same: the same main name, and nothing that differs. Two reasons, such as Burma and
     * North Korea, are no difference when by, the record of another list, has both.
     */
    twins = (x, y, by) =>
      x.list === y.list &&
      (x.person
        ? birth(x.born, y.born) > 0 && (x.keys[0] === y.keys[0] || x.keys.some(a => y.keys.some(b => full(a, b))))
        : meet(x.lead, y.lead) &&
          (reason(x) === reason(y) || (clash(x, y) && [x, y].every(z => meet(about(z), about(by))))) &&
          [x.sites, x.papers].every((l, i) => !l.length || ![y.sites, y.papers][i].length || meet(l, [y.sites, y.papers][i]))),
    /** Whether something else on the list of y fits x just as well. */
    rival = (f, x, y) =>
      those.get(x).some(g => {
        const z = g.x === x ? g.y : g.x;
        return g !== f && g.points >= f.points && z.list === y.list && first(z.i) !== first(y.i) && !twins(z, y, x) && may(x, z);
      });
  for (const f of fits) for (const x of [f.x, f.y]) (those.get(x) || those.set(x, []).get(x)).push(f);
  // first those that one list has twice, so that both are there when another list is looked at
  for (const f of [...fits.filter(f => f.x.list === f.y.list), ...fits.filter(f => f.x.list !== f.y.list)]) {
    const { x, y } = f;
    if (first(x.i) === first(y.i) || !may(x, y) || rival(f, x, y) || rival(f, y, x)) continue;
    // one list has somebody twice when there are two reasons, such as Iran and Ukraine, and then under several equal names
    const again = x.person ? twins(x, y) : ((f.level === MAIN && f.more) || (f.many > 2 && !abroad(x, y))) && x.r[3] !== y.r[3];
    if (x.list === y.list ? again : of(y).every(q => of(x).every(p => p.list !== q.list || twins(p, q, p === x ? y : x))))
      join(x, y);
  }

  // the same website, and names that say the same in two languages
  for (const [x, y] of alike(x => (x.person ? [] : x.sites), 6)) if (strangers(x, y) && may(x, y) && said(x, y) === 2) join(x, y);

  return [...parties.values()].map(l => {
    const [r, ...more] = l.sort((a, b) => a.i - b.i).map(x => x.r),
      also = l.flatMap(({ r }, n) => [...(n ? [[r[0], r[5], r[3]]] : []), ...(r[8] || [])]),
      row = [
        ...r.slice(0, 4),
        names([r[1], ...(r[4] || []), ...more.flatMap(m => [m[1], ...(m[4] || [])])]).slice(1),
        r[5],
        [...new Set([r, ...more].flatMap(m => m[6]))],
        [r, ...more].map(m => m[7]).find(Boolean) || '',
      ];
    return also.length ? [...row, also] : more.length ? row : r.slice(0, 8);
  });
}
