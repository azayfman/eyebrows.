// Numbers that say themselves what they are, read without asking anybody: those of vehicles (VIN) and of bank accounts (IBAN).

/** Whether the two check digits of a bank account (moved to the end) or of a legal entity number are right. */
export const ownCheck = s => [...s].reduce((a, c) => (a * (c > '9' ? 100 : 10) + parseInt(c, 36)) % 97, 0) === 1;
/** A bank account number without spaces, or ''. With few digits it is something else by chance: “US 50 AT SIXTY FOOT RD”. */
export function ibanOf(text) {
  const x = text
    .replace(/^IBAN[\s:]*/i, '')
    .replace(/[\s-]/g, '')
    .toUpperCase();
  return /^(?=(?:\D*\d){10})[A-Z]{2}\d\d[A-Z\d]{11,30}$/.test(x) && ownCheck(x.slice(4) + x.slice(0, 4)) ? x : '';
}

/* ---- vehicles ---- */
// What the first three characters say: the country that gave the code out, and the maker. Countries by ISO 3780 as of April 2025;
// makers: the common ones, among them those that the American register lacks.
const ORDER = 'ABCDEFGHJKLMNPRSTUVWXYZ1234567890',
  // one letter or digit, or from – to for the second character
  LANDS = `AA-AH ZA,BA-BB AO,BF-BG KE,CA-CB EG,CF-CG MA,AX-AY TN,BL NG,BR DZ,H CN,J JP,KF-KH IL,KL-KR KR,K1-K3 KR,KS-KT JO,L CN,
MA-ME IN,MY-M0 IN,P5-P0 IN,MF-MK ID,ML-MR TH,MS MM,MX KZ,NA-NE IR,N1-N5 IR,NF-NG PK,NL-NR TR,N7-N8 TR,NS-NT UZ,NV AZ,PA-PC PH,
PF-PG SG,PL-PR MY,PS-PT BD,RA-RB AE,RF-RK TW,RL-RN VN,RS-RT SA,E RU,SA-SM GB,SN-ST DE,SU-SZ PL,S1-S2 LV,S3 GE,TA-TH CH,
TJ-TP CZ,TR-TV HU,TW-T2 PT,T3-T5 RS,T7-T8 NL,UA-UC ES,UH-UM DK,UN-UR IE,UU-UX RO,U1-U2 MK,U5-U7 SK,U8-U0 BA,VA-VE AT,VF-VR FR,
VX-V2 FR,VS-VW ES,V3-V5 HR,V6-V8 EE,W DE,XA-XC BG,XF-XH GR,XL-XR NL,XD-XE RU,XJ-XK RU,XS-XW RU,XZ-X0 RU,XX-XY LU,YA-YE BE,
YF-YK FI,YS-YW SE,YX-Y2 NO,Y3-Y5 BY,Y6-Y9 UA,ZA-ZU IT,ZX-ZZ SI,Z3-Z5 LT,Z6-Z0 RU,1 US,4 US,5 US,7 US,2 CA,3A-3X MX,6Y-61 NZ,6 AU,
8A-8E AR,8F-8G CL,8L-8N EC,8S-8W PE,8X-8Z VE,9A-9E BR,91-90 BR,9F-9G CO,9S-9V UY`
    .split(',')
    .map(s => s.trim().split(' ')),
  MAKERS = `Audi: WAU WUA WA1 TRU|Alfa Romeo: ZAR|Alpine: VFA|Aston Martin: SCF|Bentley: SCB|BMW: WBA WBS WBY WBX WB1|BYD: LGX|
Citroën: VF7 VR7|Dacia: UU1|DS: VR1|FAW-Volkswagen: LFV|Ferrari: ZFF|Fiat: ZFA SUF|Ford: WF0 NM0 X9F LVS|GAZ: X96|
Honda: JHM SHH SHS|Hyundai: KMH TMA NLH|Iveco: ZCF WJM|JAC: LJ1|Jaguar: SAJ|KAMAZ: XTC|Kia: KNA KNC KND KNE U5Y U6Y|Lada: XTA|
Lamborghini: ZHW|Lancia: ZLA|Land Rover: SAL|Lotus: SCC|MAN: WMA|Maserati: ZAM|Mazda: JMZ JM1 JM3|
Mercedes-Benz: WDB WDD WDC WDF W1K W1N W1V|Mini: WMW|Mitsubishi: JMB|Nissan: JN1 SJN VSK|Opel or Vauxhall: W0L W0V VSX|
Peugeot: VF3 VR3|Porsche: WP0 WP1|Renault: VF1 X7L|Rolls-Royce: SCA|Saab: YS3 YK1|SAIC General Motors: LSG|SAIC Volkswagen: LSV|
Scania: YS2|SEAT or Cupra: VSS|Škoda: TMB|Smart: WME|SsangYong: KPT|Subaru: JF1 JF2|Suzuki: TSM MA3 JSA|Tata: MAT|
Tesla: 5YJ 7SA LRW XP7|Toyota: SB1 VNK NMT JTD JTE JTM JTN|UAZ: XTT|Volkswagen: WVW WVG WV1 WV2 WV3 XW8|Volvo: YV1 YV4|
Volvo Trucks: YV2`
    .split('|')
    .flatMap(s => {
      const [name, codes] = s.trim().split(': ');
      return codes.split(' ').map(c => [c, name]);
    });
/** { land: country code or '', maker: name or '' } of a vehicle number. */
export function byCode(vin) {
  const [a, b] = vin,
    at = c => ORDER.indexOf(c),
    land = LANDS.find(([r]) => {
      const [from, to = from] = r.split('-');
      return from[0] === a && (from.length === 1 || (at(b) >= at(from[1]) && at(b) <= at(to[1])));
    });
  return { land: land?.[1] || '', maker: MAKERS.find(m => m[0] === vin.slice(0, 3))?.[1] || '' };
}
/* The ninth character of a vehicle number checks the others in North America and China. Elsewhere it may be anything, so
   there only a number in capitals that ends in digits counts. */
const VIN_VALUE = Object.fromEntries([...'0123456789'].map((c, i) => [c, i]));
'ABCDEFGH'.split('').forEach((c, i) => (VIN_VALUE[c] = i + 1));
'JKLMN'.split('').forEach((c, i) => (VIN_VALUE[c] = i + 1));
Object.assign(VIN_VALUE, { P: 7, R: 9 });
'STUVWXYZ'.split('').forEach((c, i) => (VIN_VALUE[c] = i + 2));
/** Whether the check character of a VIN is right. */
export const vinChecks = s => {
  const sum =
    [...s.toUpperCase()].reduce((a, c, i) => a + VIN_VALUE[c] * [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2][i], 0) % 11;
  return s[8].toUpperCase() === (sum === 10 ? 'X' : String(sum));
};
/* Whether the groups that a number is typed in can be those of a vehicle number. A group of letters alone is more often a word, as in
   “SALINA KS 67401”. In “WVWZZZ 1JZXW000001” it is none: a known maker stands in front, and behind it ZZZ, or digits in two groups and
   one of them with letters too. */
function grouped(text, { maker }) {
  const l = text.split(/[\s.-]+/).filter(Boolean),
    few = f => l.filter(f).length,
    words = few(x => /^\p{L}+$/u.test(x));
  if (l.length < 2) return true;
  if (!/^\P{Ll}*$|^\S\P{Lu}*$/u.test(text)) return false; // “Trujillo 157B 24881”; a phone writes the first letter large
  if (maker && /^...ZZZ/i.test(l.join(''))) return true;
  if (!few(x => /^\p{L}{4,}$/u.test(x))) return !!maker || words < 2;
  if (!maker) return false;
  const all = l.join(''),
    last = /^(?=.*\p{L}).*\d{5}$/u.test(l.at(-1)), // as in “A8R12345”
    slip = /^(WFO|VFI|VRI)/i.test(all), // no other slip: “WINTER GARDEN 34787” begins like a Mercedes
    long = l.filter(x => /^\p{L}{7,}$/u.test(x));
  if (long.length && !(slip && last && long.length === 1 && long[0] === l[0])) return false;
  if (few(x => /\d/.test(x)) > 1 && few(x => /\d/.test(x) && /\p{L}/u.test(x))) return true;
  // the numbers of Ford and DS are letters alone up to the year, and the slip took the zero out of the maker's code: “WFO AXXGCD A8R12345”
  return slip ? /\d{5}$/.test(all) : last && l.at(-1).length > 6;
}
/**
 * A vehicle number as people copy it, with spaces, dashes or “VIN:” in front, and with I, O or Q where a 1 or 0 belongs: those three
 * letters never occur in one. { vin, as: what was read into it } or null. sure: it is said to be one, so only its form counts.
 */
export function vinOf(text, sure = false) {
  const s = String(text).trim(),
    bare = s
      .replace(/^\*+|\*+$/g, '') // as it is stamped into the frame
      .replace(
        /^(?:(?:V\.?I\.?N|F\.?I\.?N|chassis|vehicle(?: identification)?)(?:[\s.-]*(?:no|nr|number|code))?[\s.:#=-]+|VIN(?=\w{17}$))/i,
        '',
      ),
    whole = bare.replace(/[\s.-]/g, ''),
    vin = whole.toUpperCase().replace(/I/g, '1').replace(/[OQ]/g, '0');
  if (!/^[A-Z\d]{17}$/.test(vin) || !/[A-Z]/.test(vin) || !/\d/.test(whole)) return null;
  const had = [...new Set(whole.toUpperCase().match(/[IOQ]/g))],
    as = had.map(c => `the letter ${c} as ${c === 'I' ? 'a 1' : 'a zero'}`).join(' and '),
    found = { vin, as };
  if (sure || bare !== s) return found;
  if (!/\d{4}$/.test(vin)) return null;
  const big = whole === whole.toUpperCase();
  if (whole === s && !as) return (big ? /[A-Z]/.test(vin.slice(0, 8)) : vinChecks(vin)) ? found : null;
  // what had to be changed could be something else by chance: “JOHN SMITH OF 12345”
  const from = byCode(vin),
    // “14413 170TH PL 98135” and “147-61 45TH AVE 11355” are addresses: nearly every vehicle number has a letter among its first three signs
    known =
      !(whole !== s && /^\d{3}/.test(vin) && !from.maker) &&
      !!from.land &&
      (whole.match(/\d/g) || []).length > 4 &&
      grouped(bare, from);
  return known && (vinChecks(vin) || (big && !as && /\d{5}$/.test(vin))) ? found : null;
}
/* The fourteen ways in which the Netherlands has put the six signs of a number plate. Vowels are in none since the fifth. */
const PLATES =
  'XX-99-99 99-99-XX 99-XX-99 XX-99-XX XX-XX-99 99-XX-XX 99-XXX-9 9-XXX-99 XX-999-X X-999-XX XXX-99-X X-99-XXX 9-XX-999 999-XX-9'.split(
    ' ',
  );
/**
 * A Dutch number plate as "16-RSL-9", or ''. sure: it is said to be one, so only its form counts. Otherwise it must be written with
 * its dashes and in capitals, and be one of the newer ones, or have “NL” or “plate” in front: “AB-12-34” can be anything.
 */
export function plateOf(text, sure = false) {
  const s = String(text).trim(),
    read = x => {
      const six = x.replace(/[\s.·-]/g, '').toUpperCase(),
        form = /^[A-Z\d]{6}$/.test(six) && six.replace(/[A-Z]/g, 'X').replace(/\d/g, '9'),
        at = PLATES.findIndex(p => p.replace(/-/g, '') === form);
      let i = 0;
      return at < 0 ? null : { at, plate: PLATES[at].replace(/[X9]/g, () => six[i++]) };
    },
    r = read(s);
  if (r) return sure || (r.plate === s && r.at > 3 && !/[AEIOU]/.test(s)) ? r.plate : '';
  const bare = s.replace(/^(?:(?:dutch|kenteken|number|licen[cs]e|plate|NL)\b[\s:#.-]*)+/i, '');
  return bare === s ? '' : read(bare)?.plate || '';
}
/**
 * A text of seventeen signs, with an I, O or Q among them, that can be a vehicle number with a slip, as vinOf() gives it. European
 * numbers have no check character that could tell, so this is only good enough for an offer: “WVWZZZ1JZXW00O001” and
 * “WVWZZ Z1JZX W00O001”, but not “UNITED NATIONS 2024”.
 */
export function vinLike(text) {
  const s = String(text).trim(),
    v = vinOf(s, true),
    from = v?.as && byCode(v.vin);
  return from?.land &&
    /\d{4}$/.test(v.vin) &&
    // a username often ends in a year; a vehicle number has digits further in front too, or begins like those of a known maker
    (from.maker || /\d/.test(s.replace(/[\s.-]/g, '').slice(0, 12))) &&
    grouped(s, from)
    ? v
    : null;
}
