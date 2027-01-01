// The sanctions lists of the United States, the United Nations, the United Kingdom and the European Union as rows of one kind:
// [list, name, type, programme, other names, record number, identifiers, details, also: [[list, record number, programme]]]
// Three more parts only help parties.mjs to tell who is who, and are not written to the file: the number of the United Nations, the
// numbers of somebody's papers and all birthdays.
import { csv, csvObjects, plain, tag } from './helpers.mjs';
import { names, papers } from './parties.mjs';

const blankZ = s => ((s || '').trim() === '-0-' ? '' : (s || '').trim());
/* Shipping companies have numbers of the same kind as ships. Those of ships begin with 7, 8 or 9. */
const imo = n => (/^[789]/.test(n) ? 'IMO ' : 'Company-IMO ') + n;
/** Pulls the numbers and addresses people search for out of the free-text remarks of the US list. */
export function identifiers(remarks) {
  const out = [],
    add = (re, f) => {
      for (const m of remarks.matchAll(re)) out.push(f(m));
    };
  add(/\bIMO\s*:?\s*(\d{7})\b/gi, m => imo(m[1]));
  add(/\bMMSI\)?\s*:?\s*(\d{9})\b/gi, m => 'MMSI ' + m[1]);
  add(/Digital Currency Address\s*-\s*(\w+)\s+([A-Za-z0-9:]{20,})/g, m => `${m[1]} ${m[2]}`);
  add(/Email Address\s+([^\s;,]+@[^\s;,]+)/gi, m => 'Email ' + m[1].replace(/\.$/, '').toLowerCase());
  add(/(?:Website|a\.k\.a\. website)\s+(?:https?:\/\/)?(?:www\.)?([a-z0-9.-]+\.[a-z]{2,})/gi, m => 'Site ' + m[1].toLowerCase());
  add(/Aircraft Tail Number\s+([A-Z0-9-]{3,10})/gi, m => 'Tail ' + m[1].toUpperCase());
  add(/Aircraft Mode S Transponder Code\s+([0-9A-F]{6})/gi, m => 'Mode S ' + m[1].toUpperCase());
  add(/Phone Number\s+([+\d][\d\s().-]{6,20}\d)/gi, m => 'Phone ' + m[1].replace(/\D/g, ''));
  return [...new Set(out)];
}
const details = (born, land, more = []) =>
  [born.length && 'DOB ' + [...new Set(born)].slice(0, 3).join(', '), land && 'nationality ' + land, ...more]
    .filter(Boolean)
    .join('; ')
    .slice(0, 160);
/** All birthdays, for parties.mjs. */
const allBorn = born => (born.length ? 'DOB ' + born.join(', ') : '');
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
/** 12 Nov 1967, Nov 1967 or 1967, from day, month and year, of which the first two may be missing. */
const birthday = (d, m, y) => (+y ? [+d && +m && +d, +m && MONTHS[m - 1], +y].filter(Boolean).join(' ') : '');
/* The numbers of papers in the remarks of the US list. Its other numbers, such as those of decrees, belong to many. */
const NUMBERS =
  /\b(?:Tax ID No\.|Registration (?:Number|ID)|(?:Company|Enterprise|Business|Identification|Legal Entity|Registration System|Registry|Foreign ID) Number|Passport|National ID No\.|Cedula No\.|(?:RUC|NIT|RIF) #|V\.A\.T\. Number)\s+([A-Z0-9][A-Z0-9./-]{5,})/g;
export function usSanctions(sdn, alt, more = '', list = 'US') {
  const group = (rows, i) => {
    const m = new Map();
    for (const a of rows)
      if (blankZ(a[i])) {
        const k = a[0].trim();
        (m.get(k) || m.set(k, []).get(k)).push(a[i]);
      }
    return m;
  };
  const aka = group(csv(alt), 3),
    rest = group(csv(more), 1); // carries on mid-word from where the main file stops
  return csv(sdn)
    .filter(x => x.length > 5 && blankZ(x[1]))
    .map(x => {
      const id = x[0].trim(),
        remarks = (blankZ(x[11]) && x[11]) + (rest.get(id) || []).join(''),
        call = blankZ(x[5]),
        ids = identifiers(remarks),
        former = [...remarks.matchAll(/\b[afn]\.k\.a\.? '([^']+)'/g)].map(m => m[1]);
      if (call) ids.push('Call sign ' + call);
      const said = remarks.split(';').map(t => t.trim().replace(/\.$/, '')),
        // “07 Oct 1952” is written “7 Oct 1952” by everybody else
        born = said.flatMap(t => /^(?:alt\. )?DOB (.+)$/.exec(t)?.[1].replace(/\b0(?=\d )/g, '') || []),
        about = said.filter(t => /^(?:POB|nationality|citizen|Gender)\b/i.test(t)).slice(0, 3);
      return [
        list,
        blankZ(x[1]),
        blankZ(x[2]) || 'entity',
        blankZ(x[3]).replace(/\]\s*\[/g, ', '),
        [...new Set([...(aka.get(id) || []).map(blankZ), ...former])],
        id,
        ids,
        details(born, '', about),
        [],
        '',
        papers([...remarks.matchAll(NUMBERS)].map(m => m[1]).join(' ; ')),
        allBorn(born),
      ];
    });
}
// "GB" would be read as Great Britain
const UN_LISTS = {
  GB: 'Guinea-Bissau',
  DRC: 'DR Congo',
  CAR: 'Central African Republic',
  DPRK: 'North Korea',
  SouthSudan: 'South Sudan',
};
export function unSanctions(xml) {
  const rows = [];
  for (const [re, kind] of [
    [/<INDIVIDUAL>[\s\S]*?<\/INDIVIDUAL>/g, 'individual'],
    [/<ENTITY>[\s\S]*?<\/ENTITY>/g, 'entity'],
  ])
    for (const b of xml.match(re) || []) {
      const name = ['FIRST_NAME', 'SECOND_NAME', 'THIRD_NAME', 'FOURTH_NAME']
        .map(k => tag(b, k))
        .filter(Boolean)
        .join(' ');
      if (!name) continue;
      const born = [...b.matchAll(/<INDIVIDUAL_DATE_OF_BIRTH>([\s\S]*?)<\/INDIVIDUAL_DATE_OF_BIRTH>/g)]
          .map(m => tag(m[1], 'DATE') || tag(m[1], 'YEAR') || tag(m[1], 'FROM_YEAR'))
          .filter(Boolean)
          .map(t => {
            const [y, m, d] = t.split('-');
            return birthday(d, m, y);
          }),
        nat = tag((b.match(/<NATIONALITY>[\s\S]*?<\/NATIONALITY>/) || [''])[0], 'VALUE');
      rows.push([
        'UN',
        name,
        kind,
        UN_LISTS[tag(b, 'UN_LIST_TYPE')] || tag(b, 'UN_LIST_TYPE'),
        [...new Set((b.match(/<ALIAS_NAME>([\s\S]*?)<\/ALIAS_NAME>/g) || []).map(plain).filter(Boolean))],
        tag(b, 'REFERENCE_NUMBER'),
        identifiers(plain(b)),
        details(born, nat),
        [],
        '',
        papers([...b.matchAll(/<NUMBER>([^<]*)<\/NUMBER>/g)].map(m => m[1]).join(' ; ')),
        allBorn(born),
      ]);
    }
  return rows;
}

/* the longest names of regimes, shortened to what they are about */
const regime = t =>
  t
    .replace(/^The\s+/, '')
    .replace(/\s*Regulations \d{4}$/, '')
    .replace(/\s*\((?:EU Exit|Sanctions|United Nations Sanctions|International Sanctions)\)/g, '')
    .replace(/\s+Sanctions$/, '')
    .replace("Democratic People's Republic of Korea", 'North Korea')
    .replace(/^Republic of /, '')
    .trim();
export function ukSanctions(text) {
  const by = new Map(),
    of = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.replace(/\u00a0/g, ' ').trim()]));
  // the first line of the file says when it was written
  for (const x of csvObjects(text.replace(/^\uFEFF?Report Date[^\n]*\n/, '')).map(of))
    if (x['Unique ID']) (by.get(x['Unique ID']) || by.set(x['Unique ID'], []).get(x['Unique ID'])).push(x);
  return [...by].flatMap(([id, l]) => {
    const name = x =>
        [1, 2, 3, 4, 5, 6]
          .map(i => x['Name ' + i])
          .filter(Boolean)
          .join(' '),
      first = l.find(x => /^primary name$/i.test(x['Name type'])) || l[0],
      all = names([name(first), ...l.map(name), ...l.map(x => x['Name non-latin script'])]),
      each = k => [...new Set(l.map(x => x[k]).filter(Boolean))],
      ids = [
        ...each('IMO number').flatMap(t => (t.match(/\d{7}/g) || []).map(imo)),
        ...each('Website').flatMap(t => (t.match(/(?<![@\w.-])(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi) || []).map(u => 'Site ' + u.toLowerCase().replace(/^www\./, ''))),
        ...each('Email address').flatMap(t => (t.match(/[^\s;,()]+@[^\s;,()]+\.[a-z]{2,}/gi) || []).map(u => 'Email ' + u.toLowerCase())),
        ...each('Phone number').map(t => t.replace(/\D/g, '')).filter(n => n.length > 7 && n.length < 16).map(n => 'Phone ' + n),
      ], // prettier-ignore
      born = each('D.O.B')
        .map(t => birthday(...t.split('/')))
        .filter(Boolean);
    if (!all.length) return [];
    return [
      [
        'UK',
        all[0],
        { Individual: 'individual', Ship: 'vessel' }[first['Designation Type']] || 'entity',
        regime(first['Regime Name']),
        all.slice(1),
        id,
        [...new Set(ids)],
        details(born, each('Nationality(/ies)')[0]),
        [],
        first['UN Reference Number'],
        papers(
          ['Business registration number (s)', 'National Identifier number', 'Passport number'].flatMap(each).join(' ; '),
        ),
        allBorn(born),
      ],
    ]; // prettier-ignore
  });
}
/* the programmes of the EU, by the letters it gives them */
const EU = {
  UKR: 'Ukraine', IRN: 'Iran', SYR: 'Syria', BLR: 'Belarus', TAQA: 'ISIL and Al-Qaida', PRK: 'North Korea', HR: 'Human rights',
  AFG: 'Afghanistan', MMR: 'Myanmar', RUSDA: 'Russia, destabilising activities', RUS: 'Russia', COD: 'DR Congo', IRQ: 'Iraq', VEN: 'Venezuela',
  LBY: 'Libya', TERR: 'Terrorism', CHEM: 'Chemical weapons', MDA: 'Moldova', TUN: 'Tunisia', CYB: 'Cyber attacks', SDNZ: 'Sudan',
  SOM: 'Somalia', NIC: 'Nicaragua', EUAQ: 'ISIL and Al-Qaida, EU list', HAM: 'Hamas', HTI: 'Haiti', CAF: 'Central African Republic', YEM: 'Yemen',
  SDN: 'Sudan', SSD: 'South Sudan', GTM: 'Guatemala', GIN: 'Guinea', GNB: 'Guinea-Bissau', MLI: 'Mali', BIH: 'Bosnia and Herzegovina',
  LBN: 'Lebanon', NER: 'Niger', TUR: 'Turkey', BDI: 'Burundi', ZWE: 'Zimbabwe', UNLI: 'United Nations',
}; // prettier-ignore
/** text: the file of the EU, a table with semicolons. */
export function euSanctions(text) {
  const by = new Map(),
    rows = semicolons(text),
    head = rows.next().value.map(x => x.replace(/^\uFEFF/, '')),
    at = Object.fromEntries(head.map((k, i) => [k, i]));
  for (const k of ['Entity_LogicalId', 'NameAlias_WholeName', 'Entity_SubjectType', 'Entity_EU_ReferenceNumber'])
    if (!(k in at)) throw new Error(`the EU list has no column ${k}`);
  for (const x of rows) {
    const id = x[at.Entity_LogicalId];
    if (id) (by.get(id) || by.set(id, []).get(id)).push(x);
  }
  return [...by].flatMap(([id, l]) => {
    const each = k => [...new Set(l.map(x => (x[at[k]] || '').trim()).filter(Boolean))],
      // names in Latin letters first, as the others cannot be read by everybody
      whole = each('NameAlias_WholeName'),
      english = l.filter(x => x[at.NameAlias_NameLanguage] === 'EN').map(x => x[at.NameAlias_WholeName]),
      latin = n => /^[\p{Script=Latin}\P{L}]+$/u.test(n),
      all = names([...english.filter(latin), ...whole.filter(latin), ...whole]),
      born = l
        .filter(x => x[at.BirthDate_Year])
        .map(x => birthday(x[at.BirthDate_Day], x[at.BirthDate_Month], x[at.BirthDate_Year])),
      said = [...each('Address_ContactInfo'), ...each('Entity_Remark'), ...each('NameAlias_Remark')].join(' ; '),
      ships = l
        .filter(x => x[at.Identification_TypeCode] === 'imo')
        .flatMap(x => (x[at.Identification_Number].match(/\d{7}/) || []).map(imo)),
      contact = [
        ...(said.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).map(t => 'Email ' + t.toLowerCase()),
        ...[...said.matchAll(/(?:https?:\/\/|www\.)([\w-]+(?:\.[\w-]+)+)/gi)]
          .map(m => 'Site ' + m[1].toLowerCase().replace(/^www\./, ''))
          .filter(t => !/interpol|europa\.eu|un\.org/.test(t)),
      ];
    if (!all.length) return [];
    const p = each('Entity_Regulation_Programme')[0] || '';
    return [
      [
        'EU',
        all[0],
        l[0][at.Entity_SubjectType] === 'P' ? 'individual' : ships.some(x => x.startsWith('IMO')) ? 'vessel' : 'entity',
        EU[p] || p,
        all.slice(1),
        `${l[0][at.Entity_EU_ReferenceNumber]} (${id})`,
        [...new Set([...ships, ...contact, ...identifiers(said).filter(t => !/^(?:Email|Site|Phone) /.test(t))])],
        details(born, each('Citizenship_CountryDescription')[0]),
        [],
        each('Entity_UnitedNationId')[0] || '',
        // “7831000122 (taxid-Tax identification number) (INN)”
        papers(each('Identification_Number').map(t => t.split(' (')[0]).join(' ; ')),
        allBorn(born),
      ],
    ]; // prettier-ignore
  });
}
/** The rows of one list out of a file of joined rows, for a day on which that list cannot be had. */
export const separated = (rows, name) => {
  const of = l => l === name || (name === 'US' && l === 'US other');
  return rows.flatMap(r => [
    ...(of(r[0]) ? [r.slice(0, 8)] : []),
    ...(r[8] || []).filter(x => of(x[0])).map(x => [x[0], r[1], r[2], x[2], r[4], x[1], r[6], r[7]]),
  ]);
};
/** The rows of a table with semicolons, one after the other: as a whole it is too large to keep. */
function* semicolons(text) {
  let row = [],
    cur = '',
    q = false,
    from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 34) {
      cur += text.slice(from, i);
      from = i + 1;
      if (q && text.charCodeAt(from) === 34) {
        i++; // two quotes inside a field are one; the second one stays
        continue;
      }
      q = !q;
    } else if (!q && (c === 59 || c === 10)) {
      row.push((cur + text.slice(from, i)).replace(/\r$/, ''));
      cur = '';
      from = i + 1;
      if (c === 10) {
        yield row;
        row = [];
      }
    }
  }
  if (cur || from < text.length || row.length) yield [...row, cur + text.slice(from)];
}
