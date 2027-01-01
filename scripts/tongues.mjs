// Whether two names say the same in two languages: “JOINT STOCK COMPANY CORDIANT” and “Aktsionernoe obschestvo Kordiant”,
// “JSC NOVIY REGISTRATOR” and “Joint-stock company 'New registrar'”. The US and the UK often translate the name of a Russian company,
// the EU writes it in Russian words. Only parties.mjs asks, and only for companies that have a number or a website in common:
// by themselves such names say too little.
import { FORM, RUSSIAN } from '../js/inv/readings.js';

const CYRILLIC = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', і: 'i', ї: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ў: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', є: 'e', ю: 'yu',
  я: 'ya', ґ: 'g',
}; // prettier-ignore
/* One way to write a sound. Tsentr and Centr, Himteh and Chimtech, bjuro and byuro, avto and auto end up the same. */
const sound = w =>
  w
    .replace(/[\u0400-\u04ff]/g, c => CYRILLIC[c] ?? '')
    .replace(/shch|sch|sh/g, 's')
    .replace(/ph/g, 'f')
    .replace(/kh|ch/g, 'h')
    .replace(/zh/g, 'z')
    .replace(/x/g, 'ks')
    .replace(/ts|tc|ck|[cq]/g, 'k')
    .replace(/[yj]/g, 'i')
    // Muromskoe and Moskovskij are of Murom and Moscow
    .replace(/(?<=.{4})sk(?:oe|aia|aa|ie|oi|ogo|i{1,2})?$/, '')
    .replace(/w/g, 'v')
    .replace(/([aeo])u/g, '$1v')
    .replace(/i(?=[aeou])/g, '')
    .replace(/(.)\1+/g, '$1');

/* What the words of such names mean. A stem of five letters or more also stands for what goes on after it. */
const WORDS = `
  science: scientific science sciences nauchno nauchnyj nauchnoe nauchnaya nauchnogo nauk
  research: research issledovatelsk
  make: production productive manufacturing proizvodstv
  enterprise: enterprise predpriyati predpriati
  union: association united ob'edinen obedinen obyedinen obiedinen
  plant: plant factory works zavod zavody
  center: center centre tsentr
  bureau: bureau office byuro
  design: design construction konstruktorsk
  trial: experimental pilot opytno opytnoe opytnyj opitno eksperimentaln
  special: special spetsialn osoboe osoby
  institute: institut
  technology: technolog tekhnolog
  technique: technical engineering technique tekhnik tekhniche
  engineer: inzhenern engineering
  machines: mashinostroit
  ships: sudostroit
  shiprepair: sudoremont
  instruments: priborostroit
  state: state gosudarstvenn
  federal: federal federaln
  budget: budgetary byudzhetn
  body: institution organization organisation uchrezhden organizatsi
  academy: academy akademi
  complex: complex kompleks
  corporation: corporation korporatsi
  ministry: ministry ministerstv
  defence: defence defense oboron
  army: military voenn
  rocket: rocket missile raketn
  signals: communication communications svyaz svyazi
  marine: marine sea naval morsk
  aviation: aviation aircraft aviatsionn
  materials: materials material materialy materialov
  products: products izdeli
  industry: industry industrial promyshlenn
  applied: applied prikladn
  electric: electric electrical elektrichesk
  electronics: elektronik
  energy: energy power energetich
  systems: system systems sistem sistemy
  information: information informatsionn
  rescue: rescue lifesaving spasateln
  registrar: registrar registrator registration registratsi
  register: register reestr
  new: new novyj novyi noviy novaya novoe
  first: first pervyj pervaya pervoe
  independent: independent nezavisim
  regional: regional regionaln
  interregional: interregional mezhregionaln
  professional: professional professionaln
  agency: agency agentstv
  shares: stock fondovy
  accounts: accounting ucheta uchet
  insurance: insurance strakhov
  north: north northern severny severnaya severnoe severo
  south: south southern yuzhny yuzhno yuzhnaya
  east: east eastern vostochn
  west: west western zapadn
  central: central tsentraln
  trade: trade trading torgov
  house: house dom
  chemistry: chemical khimichesk
  oil: oil neft neftyan
  gas: gas gazov
  metal: metallurgical metallurgich
  repair: repair remontn
  moscow: moscow moskovsk moskva
  russia: russia russian rossijsk rossiysk rossii rossiya
  crimea: crimea crimean krymsk
  novgorod: novgorod nizhegorodsk
  bank: bank
`;
const MEANS = new Map(),
  STEMS = [];
for (const [, what, l] of WORDS.matchAll(/(\w+): (.+)/g))
  for (const w of l.replace(/'/g, '').split(' ').map(sound)) {
    if (!MEANS.has(w)) MEANS.set(w, what);
    // predprijatie and predprijatija, akademija and akademii
    if (w.length > 4) STEMS.push([w.replace(/i$/, ''), what]);
  }
STEMS.sort((a, b) => b[0].length - a[0].length);
// an ending only: “tsentralnogo” is central, “CentroCredit” is a name
const meaning = w => MEANS.get(w) || STEMS.find(([s]) => w.startsWith(s) && w.length - s.length < s.length - 1)?.[1] || '';
/* Two words in English are one in Russian. */
const PAIRS = [
    [/\b(?:machine|machinery)[\s-]+building\b|\bmechanical engineering\b/g, 'mashinostroit'],
    [/\binstrument[\s-]+(?:making|building|engineering)\b/g, 'priborostroit'],
    [/\bstock (?=cent(?:er|re)\b|exchange\b|market\b)/g, 'fondovy '],
    [/\bst\.? (?=\p{L})/gu, 'saint '],
    [/\bship[\s-]*building\b/g, 'sudostroit'],
    [/\bship[\s-]*repair(?:ing)?\b/g, 'sudoremont'],
  ],
  // what Russian names shorten, in the words above
  SHORT = Object.assign(Object.create(null), {
    npp: 'science make enterprise', npo: 'science make union', npk: 'science make complex', nii: 'science research institute',
    kb: 'design bureau', okb: 'trial design bureau', skb: 'special design bureau', sktb: 'special design technology bureau',
  }), // prettier-ignore
  // words that say nothing, or that the other language leaves out
  EMPTY = new Set('the of and for in by s i na po v a an named after imeni im responsibility jscb akb company kompaniya kompanija kompaniia kompanija'.split(' ')); // prettier-ignore

/** The words of a name without the kind of company: [[how it sounds, what it means or '']]. whole: with words such as company. */
function say(name, whole) {
  let t = String(name || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’`‘]/g, '')
    // “R.O.S.T” and “M.V. Frunze” are ROST and MV Frunze
    .replace(/(?<![\p{L}\p{N}])(\p{L})\.\s?(?=\p{L}(?:[^\p{L}\p{N}]|$))/gu, '$1');
  for (const [re, w] of PAIRS) t = t.replace(re, w);
  return t
    .split(/[^\p{L}\p{N}]+/u)
    .filter(w => w && !FORM.has(w) && !RUSSIAN.test(w) && (whole ? !/^(?:the|of|and|for|i|v|po)$/.test(w) : !EMPTY.has(w)))
    .flatMap(w => (SHORT[w] && !whole ? SHORT[w].split(' ').map(m => [m, m]) : [[sound(w), meaning(sound(w))]]))
    .filter(x => x[0]);
}
/** Whether two words are one: by their meaning, by their stem, or but for one letter or two that changed places. */
function one([a, m], [b, n]) {
  if (a === b || (m && m === n)) return true;
  if (m && n) return false;
  const most = Math.max(a.length, b.length);
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (i > 4 && i >= most * 0.6) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let j = 0;
  while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  const left = [a.slice(i, a.length - j), b.slice(i, b.length - j)];
  return left.every(x => x.length < 2) || (left[0].length === 2 && left[0] === [...left[1]].reverse().join(''));
}
// without a letter twice in a row, as sound() leaves it: DNPP is “dnp” there
const initials = l =>
  l
    .map(x => x[0][0])
    .join('')
    .replace(/(.)\1+/g, '$1');
/**
 * How well two names say the same: 2 when every word of one is in the other and the other way round, 1 when one goes on with more words
 * and a word in common is a name of its own, or when one is made of the first letters of the other, else 0.
 */
export function saysTheSame(a, b) {
  const [x, y] = [say(a), say(b)].sort((p, q) => p.length - q.length);
  if (x.length) {
    const left = [...y],
      both = x.filter(v => {
        const i = left.findIndex(w => one(v, w));
        return i >= 0 && left.splice(i, 1);
      });
    if (both.length === x.length) {
      const all = x.map(v => v[0]).join('');
      // two letters are no name, a letter with a number is one
      if (!left.length && (all.length > 2 || /\d/.test(all))) return 2;
      if (both.some(v => !v[1] && v[0].length > 3)) return 1;
    }
  }
  const [p, q] = [say(a, true), say(b, true)],
    short = (v, w) => w.length > 2 && v.some(z => z[0].length > 2 && z[0] === initials(w));
  return short(p, q) || short(q, p) ? 1 : 0;
}
