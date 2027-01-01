// Names of cameras as a person would say them. Many owners name a camera by the code of the device ("1-065-126-3-_-_-cam-1"),
// squeeze its street into a few letters ("Edwrd_Crry_Ave"), or write in Thai or Chinese.

/* ---------- United States ---------- */
/** Whether a name is only a code, such as "713023", "C-42A" or "MC130". */
export const isCode = s => /^(?:WPL )?[A-Z]{0,4}[- ]?\d+[A-Z]?$/i.test(s || '');

const ROAD = { 1: 'I-', 2: 'US ', 3: 'SR ' };
const DEVICE_CODE = /^((?:ky|sigcam-)?\d{1,2}-\d{3}-\S*)\s*(.*)$/i;
/** Whether a name begins with the code of a device of Indiana. */
export const isDevice = s => DEVICE_CODE.test(s || '');
/** Indiana: "1-065-126-3-_-_-cam-1 I-65/126.3 82ND ST" (kind of road, its number, mile, tenth, camera) is "I-65 at mile 126.3, 82ND ST". */
export function indiana(name) {
  const [, code, rest] = name.match(DEVICE_CODE) || [];
  if (!code) return name;
  const [, kind, road, mile, tenth] = code.match(/^(?:ky)?([1-3])-(\d{3})-(\d{3})-(\d)(?=-|$)/i) || [],
    // the road and the mile may be written out as well
    said = kind && rest.match(/^(?:(?:KY|IN) )?([A-Z]+-\d+(?:-\d+)?|[A-Z]+\d+)(?: [NSEW]B)?\s?\/\s?(\d+(?:\.\d+)?)(?:\s+|$)/),
    where = (said ? rest.slice(said[0].length) : rest).replace(/\s*@\s*/g, ' at ').trim(),
    at = said ? `${said[1]} at mile ${+said[2]}` : kind ? `${ROAD[kind]}${+road} at mile ${+mile + tenth / 10}` : '';
  return [at, where].filter(Boolean).join(', ') || name;
}

const HIGHWAYS = {
    BQE: 'Brooklyn-Queens Expressway',
    BRE: 'Bruckner Expressway',
    BRP: 'Bronx River Parkway',
    CBE: 'Cross Bronx Expressway',
    CBX: 'Cross Bronx Expressway',
    CVE: 'Clearview Expressway',
    GCP: 'Grand Central Parkway',
    GE: 'Gowanus Expressway',
    KWV: 'Korean War Veterans Parkway',
    LIE: 'Long Island Expressway',
    MDE: 'Major Deegan Expressway',
    MLK: 'Martin Luther King Jr. Expressway',
    PE: 'Prospect Expressway',
    SHE: 'Sheridan Boulevard',
    SIE: 'Staten Island Expressway',
    TNE: 'Throgs Neck Expressway',
    VWE: 'Van Wyck Expressway',
    WSE: 'West Shore Expressway',
    WST: 'West Street',
  },
  BRIDGES = { BB: 'Brooklyn Bridge', MHB: 'Manhattan Bridge', QBB: 'Queensboro Bridge', WBB: 'Williamsburg Bridge' },
  ROADWAYS = { NO: 'north outer', NI: 'north inner', NU: 'north upper', SO: 'south outer', SI: 'south inner', SU: 'south upper' },
  // " - quad - ptz - 165.202", " - 64.186 - PTZ", " (Quad)": what the device is and where it hangs in the network
  DEVICE = /(?:\s*-\s*(?:quad|ptz)\b)*\s*-\s*\d{1,3}\.\d{1,3}(?:\s*-\s*ptz)?\s*$|(?:\s*-\s*(?:quad|ptz))+\s*$|\s*\(quad\)\s*$/i,
  WAY = {
    N: 'northbound',
    S: 'southbound',
    E: 'eastbound',
    W: 'westbound',
    M: 'middle of the road',
    C: 'middle of the road',
  },
  // what the city shortens, written out: [as it is, as it is said]
  SHORT = [
    ['Edwrd Crry', 'Edward Curry'],
    ['Mtrpolitan', 'Metropolitan'],
    ['Bloomngdale', 'Bloomingdale'],
    ['Frsh Kills Crk', 'Fresh Kills Creek'],
    ['Stewrt', 'Stewart'],
    ['Furmn', 'Furman'],
    ['Hamltn', 'Hamilton'],
    ['Concrse', 'Concourse'],
    ['Brx\\.?\\s?Rvr', 'Bronx River'],
    ['Cross Brx', 'Cross Bronx'],
    ['Walkr', 'Walker'],
    ['Tyrllan', 'Tyrellan'],
    ['Vrrazano', 'Verrazzano'],
    ['Middle Twn', 'Middletown'],
    ['Outrbr', 'Outerbridge'],
    ['Kosc-Br', 'Kosciuszko Bridge'],
    ['Exp?wy|Expy', 'Expressway'],
    ['Pkwy', 'Parkway'],
    ['[- ]?Int(?:r\\.?)?', ' Interchange'],
    ['TNB', 'Throgs Neck Bridge'],
    ['WSE|GCP|MLK|CBX|BQE', k => HIGHWAYS[k]],
    ['NIR', 'north inner roadway'],
    ['SIR', 'south inner roadway'],
    ['NOR', 'north outer roadway'],
    ['(?<=(?:Manh|Mahn|Bklyn|Brklyn|BRK) )N', 'north'],
    ['(?<=(?:Manh|Mahn|Bklyn|Brklyn|BRK) )S', 'south'],
    ['X OVER', 'crossover'],
    ['TWR', 'tower'],
    ['St LL', 'St, lower level'],
    ['St UP', 'St, upper level'],
    ['Rdwy|RDWY', 'roadway'],
    ['Twr', 'tower'],
    ['Bklyn|Brklyn|BRK', 'Brooklyn'],
    ['Manh|Mahn', 'Manhattan'],
    ['Anch\\.?', 'anchorage'],
    ['L ?RD?WY?', 'lower roadway'],
    ['U ?RD?WY?|URD?W', 'upper roadway'],
    ['Entr', 'entrance'],
    ['Colonade', 'Colonnade'],
    ['Jt', 'joint'],
    ['Sapn', 'span'],
    ['Br', 'Bridge'],
    ['Av', 'Ave'],
    ['Btwn', 'between'],
  ].map(([a, b]) => [new RegExp(`(?<![\\w.])(?:${a})(?![\\w])`, 'g'), b]),
  whole = s => SHORT.reduce((t, [re, to]) => t.replace(re, to), s);
/** New York: "C3-WSE-11-SB_at_Edwrd_Crry_Ave-Ex9" is "West Shore Expressway southbound at Edward Curry Ave, exit 9". */
export function newYork(name) {
  name = name.replace(DEVICE, '').trim();
  const [, nth, to] = name.match(/^(\d) ?(?:st|nd|rd) camera (north|south) ?bound BPU\b/i) || [];
  if (nth) return `Battery Park Underpass ${to.toLowerCase()}bound, camera ${nth}`;
  const [, b, rest] = name.match(/^(BB|MHB|QBB|WBB)(?![A-Za-z])[\s-]*(?:#?\d+[A-Z]?(?=\s))?[\s-]*(.*)$/) || [];
  if (b) {
    const where = whole(
      rest
        .replace(/\b([NS][OIU])R\b(?:\s*-?\s*\d+)?/, (_, w) => ROADWAYS[w] + ' roadway')
        .replace(/\bUramp\b/, 'upper ramp')
        .replace(/\b([UL])L\b(?: CM\b)?/, (_, w) => (w === 'U' ? 'upper level' : 'lower level')),
    )
      .replace(/\s*@\s*/g, ' at ')
      .replace(/ at (Above|West of|East of)\b/gi, (_, w) => ' ' + w.toLowerCase())
      .replace(/\s+/g, ' ')
      .replace(/\( | \)/g, m => m.trim())
      .trim();
    return BRIDGES[b] + (/^(at|above|east of|west of)\b/.test(where) ? ' ' : ', ') + where;
  }
  name = name.replace(/^BQE\b/, HIGHWAYS.BQE);
  const [, road, tail] = name.match(/^C\d-([A-Z]+)-\d+[A-Z]?[-_ ](.*)$/) || [];
  if (!HIGHWAYS[road]) return name;
  let s = tail.replace(/_/g, ' ').replace(/\s+/g, ' ').trim(),
    way = '',
    exit = '';
  // "N NB", "W - WB", "Med", "Cntr"
  for (let m; (m = s.match(/^([NSEW])B?(?![A-Za-z])[-\s]*|^(M)ed\b[-\s]*|^(C)n?tr\b[-\s]*/)); s = s.slice(m[0].length))
    way = WAY[m[1] || m[2] || m[3]];
  s = s.replace(/[-\s]+EX?-?\s?0*(\d+[A-Z]?|HRD)\b(?:[-_ ](?:CBX|GCP))?/i, (_, n) => ((exit = n === 'HRD' ? '' : n), '')).trim();
  s = whole(s.replace(/^at\b\s*/i, '').replace(/-Ave\b/, ' Ave'))
    .replace(/-(?=[A-Z][a-z])/g, ', ')
    .replace(/- Interchange/g, ' interchange')
    .replace(/\b([NSEW])\.(?=\w)/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
  return (
    [HIGHWAYS[road], way && (way.endsWith('bound') ? way : `(${way})`)].filter(Boolean).join(' ') +
    (s ? (/^between\b/i.test(s) ? ' ' : ' at ') + s : '') +
    (exit ? `, exit ${exit}` : '')
  );
}
const COUNTIES = { FRE: 'Fresno', KER: 'Kern', KIN: 'Kings', MAD: 'Madera', TUL: 'Tulare' },
  SIDES = { N: 'north', S: 'south', E: 'east', W: 'west' };
/** California: without the numbers of the device, "TV102 -- I-580 : West of SR-24", "SR-91 : (561) Brookhurst St", "... (C020)". */
export const california = name =>
  name
    .replace(/^\s*T\w+\s+--\s+/, '')
    .replace(/^\(\s*C?\s*\d+\s*\)\s*/, '')
    .replace(/^\d{1,4}\s+-\s+/, '')
    // "FRE-99-JSO SHAW AVE" stands for the county, the road, and "just south of"
    .replace(/^(FRE|KER|KIN|MAD|TUL)-(\d+)-(.+)$/, (_, c, road, at) => `Highway ${road}, ${at}, ${COUNTIES[c]} County`)
    .replace(/\bJ([NSEW])O\b/g, (_, s) => `just ${SIDES[s]} of`)
    .replace(/\b([NSEW])\/[Oo]\b/g, (_, s) => `${SIDES[s]} of`)
    .replace(/([,:]\s*)AT /g, '$1at ')
    .replace(/\s*\(\d+\)\s*:/, ':')
    .replace(/:\s*\(\d+\)\s*/, ': ')
    .replace(/\s*\([CV]\d+\)$/, '')
    .replace(/_/g, ' ')
    .replace(/\s*:\s*/, ': ')
    .replace(/\s+/g, ' ')
    .replace(/:$/, '')
    .trim();
/** Iowa: "DM - I-35/80 @ MM 127.2 (IA 141W Flyover)" begins with the office that runs the camera and may end with the device. */
export const iowa = name =>
  name
    .replace(/^(?:RWIS|[A-Z]{2,3}|[A-Z]\d|\d[A-Z0-9]{2}|\d[A-Z]{2})\s+-\s+/, '')
    .replace(/\s*\([A-Z]\dTV\d+\)$|-Q$/, '')
    .replace(/\bEnt\./, 'entrance')
    .replace(/\bCar Prkg\b/, 'car parking')
    .replace(/\bTrk Prkg\b/, 'truck parking')
    .replace(/(?:@ ?)?\bMM (\d+(?:\.\d+)?) @ /g, 'at mile $1, ')
    .replace(/(?:@ ?)?\bMM (?=\d)/g, 'at mile ')
    .replace(/ @ /g, ' at ')
    .trim();

/* ---------- Thailand ---------- */
const THAI = {
    กรุงเทพมหานคร: 'Bangkok',
    กรุงเทพฯ: 'Bangkok',
    กรุงเทพ: 'Bangkok',
    พระนครศรีอยุธยา: 'Phra Nakhon Si Ayutthaya',
    อยุธยา: 'Ayutthaya',
    สระบุรี: 'Saraburi',
    สีคิ้ว: 'Sikhio',
    นครราชสีมา: 'Nakhon Ratchasima',
    สุรินทร์: 'Surin',
    ชลบุรี: 'Chonburi',
    สิงห์บุรี: 'Sing Buri',
    ร้อยเอ็ด: 'Roi Et',
    หนองแค: 'Nong Khae',
    สุขุมวิท: 'Sukhumvit',
    สาทร: 'Sathon',
    ควนกาหลง: 'Khuan Kalong',
    ท้ายเหมือง: 'Thai Mueang',
    บ้านบึง: 'Ban Bueng',
    ท่าประดู่: 'Tha Pradu',
    ท่าปะดู่: 'Tha Pradu',
    ระยอง: 'Rayong',
    บรรพตพิสัย: 'Banphot Phisai',
    นครสวรรค์: 'Nakhon Sawan',
    ปะเหลียน: 'Palian',
    ตรัง: 'Trang',
    บางนา: 'Bang Na',
    สมุทรสาคร: 'Samut Sakhon',
    ท่าขาม: 'Tha Kham',
    บางปะกง: 'Bang Pakong',
    พนมสารคาม: 'Phanom Sarakham',
    ฉะเชิงเทรา: 'Chachoengsao',
    ขอนแก่น: 'Khon Kaen',
    บางม่วง: 'Bang Muang',
    เชียงใหม่: 'Chiang Mai',
    นครชัยศรี: 'Nakhon Chai Si',
    นครปฐม: 'Nakhon Pathom',
    อ่างทอง: 'Ang Thong',
    กาญจนดิษฐ์: 'Kanchanadit',
    สุราษฎร์ธานี: 'Surat Thani',
    ลืออำนาจ: 'Lue Amnat',
    อำนาจเจริญ: 'Amnat Charoen',
    บางกระสั้น: 'Bang Krasan',
    เมือง: 'the town',
    ประชานุกูล: 'Prachanukun',
    ประชาชื่น: 'Prachachuen',
    ประชานิเวศน์: 'Pracha Niwet',
    รัชวิภา: 'Ratchavipha',
    วงศ์สว่าง: 'Wong Sawang',
    รัชดาภิเษก: 'Ratchadaphisek',
    ศรีรัช: 'Si Rat',
    กำแพงเพชร: 'Kamphaeng Phet',
    // the other provinces and large towns, for cameras that are added later
    กาญจนบุรี: 'Kanchanaburi',
    กาฬสินธุ์: 'Kalasin',
    กำแพงแสน: 'Kamphaeng Saen',
    จันทบุรี: 'Chanthaburi',
    ชัยนาท: 'Chai Nat',
    ชัยภูมิ: 'Chaiyaphum',
    ชุมพร: 'Chumphon',
    เชียงราย: 'Chiang Rai',
    ตราด: 'Trat',
    ตาก: 'Tak',
    นครนายก: 'Nakhon Nayok',
    นครพนม: 'Nakhon Phanom',
    นครศรีธรรมราช: 'Nakhon Si Thammarat',
    นนทบุรี: 'Nonthaburi',
    นราธิวาส: 'Narathiwat',
    น่าน: 'Nan',
    บึงกาฬ: 'Bueng Kan',
    บุรีรัมย์: 'Buriram',
    ปทุมธานี: 'Pathum Thani',
    ประจวบคีรีขันธ์: 'Prachuap Khiri Khan',
    ปราจีนบุรี: 'Prachinburi',
    ปัตตานี: 'Pattani',
    พะเยา: 'Phayao',
    พังงา: 'Phang Nga',
    พัทลุง: 'Phatthalung',
    พัทยา: 'Pattaya',
    พิจิตร: 'Phichit',
    พิษณุโลก: 'Phitsanulok',
    เพชรบุรี: 'Phetchaburi',
    เพชรบูรณ์: 'Phetchabun',
    แพร่: 'Phrae',
    ภูเก็ต: 'Phuket',
    มหาสารคาม: 'Maha Sarakham',
    มุกดาหาร: 'Mukdahan',
    แม่ฮ่องสอน: 'Mae Hong Son',
    ยโสธร: 'Yasothon',
    ยะลา: 'Yala',
    ระนอง: 'Ranong',
    ราชบุรี: 'Ratchaburi',
    ลพบุรี: 'Lopburi',
    ลำปาง: 'Lampang',
    ลำพูน: 'Lamphun',
    เลย: 'Loei',
    ศรีสะเกษ: 'Si Sa Ket',
    สกลนคร: 'Sakon Nakhon',
    สงขลา: 'Songkhla',
    หาดใหญ่: 'Hat Yai',
    สตูล: 'Satun',
    สมุทรปราการ: 'Samut Prakan',
    สมุทรสงคราม: 'Samut Songkhram',
    สระแก้ว: 'Sa Kaeo',
    สุโขทัย: 'Sukhothai',
    สุพรรณบุรี: 'Suphan Buri',
    หนองคาย: 'Nong Khai',
    หนองบัวลำภู: 'Nong Bua Lamphu',
    อุดรธานี: 'Udon Thani',
    อุตรดิตถ์: 'Uttaradit',
    อุทัยธานี: 'Uthai Thani',
    อุบลราชธานี: 'Ubon Ratchathani',
  },
  THAI_LONGEST = Object.keys(THAI).sort((a, b) => b.length - a.length),
  thaiNames = s => {
    let t = s
      .replace(/ด้านเหนือ/g, ', north of ')
      .replace(/ด้านใต้/g, ', south of ')
      .replace(/หน้าสถานเอกอัครราชทูตเยอรมนี/g, ' , at the German embassy')
      .replace(/เชิงสะพาน\s*ตากสิน/g, 'Foot of Taksin Bridge')
      .replace(/ฝั่งสาทร/g, ', Sathon side')
      .replace(/บริเวณจุดกลับใต้สะพาน/g, ', at the U-turn under the bridge')
      .replace(/มุ่งหน้า/g, ', towards ')
      .replace(/(พระราม\s*4)\s*แยกทางด่วนพระราม\s*4/g, '$1 , junction with the expressway')
      .replace(/(?:ถนน|ถ\.)\s*([\u0E00-\u0E7F]+)(\s*\d)?/g, '$1$2 Road')
      .replace(/ทางพิเศษ\s*([\u0E00-\u0E7F]+)/g, '$1 Expressway')
      .replace(/ทางด่วน\s*แยกทางด่วนพระราม\s*4/g, 'Expressway, Rama IV junction')
      .replace(/พระราม\s*4/g, 'Rama IV')
      .replace(/พระราม\s*(\d)/g, 'Rama $1 Road')
      .replace(/ทางด่วน/g, ' expressway ')
      .replace(/ต่างระดับ/g, ' interchange ')
      .replace(/แยก/g, ' junction ')
      .replace(/ไป/g, ' towards ')
      .replace(/อ\.\s*เมือง\s*(?=จ\.)/g, '')
      // province, district, part of a district
      .replace(/เขต|เขค/g, '')
      .replace(/\s*(?:จ|อ|ต)\.\s*/g, ', ');
    for (const k of THAI_LONGEST) t = t.replaceAll(k, ` ${THAI[k]} `);
    return t
      .replace(/\s+/g, ' ')
      .replace(/ ,/g, ',')
      .replace(/^[,\s]+|[,\s]+$/g, '')
      .replace(/(junction|interchange) ([A-Z][^,]*?)(?= towards|,|$)/g, '$2 $1')
      .replace(/\btowards (?:junction|interchange) /g, 'towards ')
      .trim();
  };
/** Thailand: "PER-11-030 ทิศทางมุ่งหน้ากรุงเทพ" is "Camera PER-11-030, towards Bangkok". What is not in the list stays as it is written. */
export function thai(name) {
  const [, code, to] = name.match(/^(PER-[\d-]+)\s*ทิศทางมุ่งหน้า(?:เข้า)?\s*(.*)$/) || [];
  if (code) return `Camera ${code}, towards ${thaiNames(to)}`;
  const [, town, rest] = name.match(/^\(([^)]+)\)\s*(.*)$/) || [];
  if (rest) {
    const t = thaiNames(rest);
    // half of a name in each script helps nobody: then it stays as it is written on the spot
    return `${/[\u0E00-\u0E7F]/.test(t) ? rest.trim() : t}, ${thaiNames(town)}`;
  }
  return /[\u0E00-\u0E7F]/.test(name) ? thaiNames(name) : name;
}

/* ---------- Taiwan ---------- */
const NTH = { 一: '1st', 二: '2nd', 三: '3rd', 四: '4th', 五: '5th', 六: '6th', 七: '7th', 八: '8th', 九: '9th' },
  STREETS = {
    基金: 'Jijin',
    中正: 'Zhongzheng',
    祥豐: 'Xiangfeng',
    豐稔: 'Fengren',
    源遠: 'Yuanyuan',
    東信: 'Dongxin',
    崇法: 'Chongfa',
    明德: 'Mingde',
    光明: 'Guangming',
    正信: 'Zhengxin',
    北寧: 'Beining',
    中山: 'Zhongshan',
    成功: 'Chenggong',
    東海: 'Donghai',
    實踐: 'Shijian',
    堵南: 'Dunan',
    正濱: 'Zhengbin',
    港西: 'Gangxi',
    麥金: 'Maijin',
    孝東: 'Xiaodong',
    深溪: 'Shenxi',
    深澳坑: 'Shen’aokeng',
    西定: 'Xiding',
    德安: 'De’an',
    復興: 'Fuxing',
    樂利: 'Leli',
    調和: 'Tiaohe',
    中和: 'Zhonghe',
    暖暖: 'Nuannuan',
    大武崙: 'Dawulun',
    千祥: 'Qianxiang',
    忠: 'Zhong',
    孝: 'Xiao',
    仁: 'Ren',
    愛: 'Ai',
    信: 'Xin',
    義: 'Yi',
    安: 'An',
  },
  STREET = Object.keys(STREETS)
    .sort((a, b) => b.length - a.length)
    .join('|'),
  SIDE = {
    東南: 'south-east',
    東北: 'north-east',
    西南: 'south-west',
    西北: 'north-west',
    東: 'east',
    南: 'south',
    西: 'west',
    北: 'north',
  };
/** Keelung in Taiwan: "中正路 祥豐街" is "Zhongzheng Rd, Xiangfeng St". */
export function keelung(name) {
  if (!/[\u4E00-\u9FFF]/.test(name)) return name;
  return name
    .replace(/台北/g, 'Taipei')
    .replace(/\s*[(（]往(.+?)[)）]/g, ' towards$1')
    .replace(/\s*[(（](東南|東北|西南|西北|東|南|西|北)[)）]/g, (_, s) => ` looking${SIDE[s]}`)
    .split(/[\s()（）]+/)
    .filter(Boolean)
    .map(part =>
      part
        .replace(
          new RegExp(`(${STREET})([一二三四五六七八九])?(路|街)`, 'g'),
          (_, a, n, k) => ` ${[STREETS[a], NTH[n], k === '路' ? 'Rd' : 'St'].filter(Boolean).join(' ')} `,
        )
        .replace(/[/／]([一二三四五六七八九])路/g, (_, n) => ` and ${NTH[n]} Rd `)
        .replace(/台(\d+)甲(?:線)?/g, ' Highway $1A ')
        .replace(/台(\d+)(?:線)?/g, ' Highway $1 ')
        .replace(/(\d+)巷口?/g, ' Lane $1 ')
        .replace(/(\d+)號/g, ' no. $1 ')
        .replace(/台鐵北站/g, ' Keelung Station, north side ')
        .replace(/長庚醫院/g, ' Chang Gung Hospital ')
        .replace(/海三廠/g, ' Hai San plant ')
        .replace(/新橫濱/g, ' Xin Hengbin ')
        .replace(/港西高架/g, ' Gangxi flyover ')
        .replace(/工業區口/g, ' industrial area ')
        .replace(new RegExp(STREET, 'g'), a => ` ${STREETS[a]} `)
        .replace(/交流道/g, ' interchange ')
        .replace(/下?匝道口?/g, ' ramp ')
        .replace(/橋頭?/g, ' Bridge ')
        .replace(/^(towards|looking)/, '$1 ')
        .replace(/\s*[/／]\s*/g, ' / ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .join(', ');
}

/* ---------- cameras with one name ---------- */
const WAYS = { N: 'north', S: 'south', E: 'east', W: 'west' },
  way = s => WAYS[String(s || '')[0]?.toUpperCase()] || '',
  // words that the owners write with a capital only because they stand in a name
  PLAIN =
    /^(?:views?|zoom|wide|close|lanes?|curve|road(?:way)?|pavement|bridges?|decks?|approach|entry|entrance|exit|center|car|truck|parking|spare|near|ramps?|intersection|sensor|(?:north|south)?(?:east|west)?)$/i;
/** The side of the road a camera stands at, from "West" or "Traffic closest to camera is traveling west.": "westbound side". */
export const roadSide = s => {
  const w = way(s?.match(/\b(north|south|east|west)\b/i)?.[1]);
  return w
    ? `${w}bound side`
    : /median/i.test(s || '')
      ? 'middle of the road'
      : /intersection/i.test(s || '')
        ? 'at the crossing'
        : '';
};
/** Where a camera looks, from "N", "North" or "Camera Looking North": "looking north". */
export const looking = s => {
  const w = way(s?.match(/^[NSEW]$|\b(?:north|south|east|west)\b/i)?.[0]);
  return w && `looking ${w}`;
};
const plainly = s => s.replace(/[A-Za-z]+/g, w => (PLAIN.test(w) ? w.toLowerCase() : w));
/**
 * Iowa names each picture: "R28: West View", "DS80EB115: Entry", "RA35NB98 - Entry", "Rest Area: ... - Truck Parking 2". The name of the
 * place is known already. On the roads in between, "-Q" and "(74Q)" stand for one picture made of four, and "WWD" for a camera at a ramp
 * that looks for drivers who go the wrong way.
 */
export function iowaView(s = '') {
  const said =
    s.match(/^[A-Z]{1,2}\d\w*: (.+)$/)?.[1] ||
    s.match(/^(?:[A-Z]{2}\d|Rest Area|Weigh Station|Parking Only).*?-\s*([^-]+)$/)?.[1] ||
    '';
  return said
    ? plainly(said.trim())
    : /(?:-Q|\bQUAD\b.*|\d\w*Q\))$/i.test(s)
      ? 'four views in one'
      : /^WWD\b/.test(s)
        ? 'looking for wrong-way drivers'
        : '';
}
/* The numbers of Lava Butte S, Bullards Bridge N and Bullards Bridge W. All 73 cameras with such a letter were looked at on 1 January 2027. */
const OREGON_SIGNS = { 1923: 'north', 2908: 'south', 2912: 'north' };
/**
 * Oregon tells it in the name of the file: "I-84 at Pendleton 215.85 WB_pid4934.jpg" is "mile 215.85, westbound". A letter or a word at
 * the end, as in "I-5 at Hoefer Dr South_pid5189.jpg", is where the camera looks: over that picture stands "Looking South". Only over
 * the three of OREGON_SIGNS stands another side, and what stands there is right: "Bullards Bridge N" looks south over the bridge.
 */
export function oregonView(file, title = '') {
  const s = String(file || '')
      .replace(/_pid\d+\.\w+$/, '')
      .trim(),
    bound = s.match(/(?<![A-Z])([NSEW])B\d?(?=[ _-]|$)/)?.[1],
    side =
      OREGON_SIGNS[String(file).match(/_pid(\d+)\.\w+$/)?.[1]] ||
      s.match(/(?<![A-Z])([NSEW])$/)?.[1] ||
      s.match(/[ _](North|South|East|West)$/i)?.[1],
    mile = s.match(/(?: (?:MP ?)?|[a-z])(\d{2,3}(?:\.\d+)?|(?<=MP ?)\d\.\d+) ?[NSEW]B?$/)?.[1];
  return [mile && !title.includes(mile) && `mile ${mile}`, bound ? `${way(bound)}bound` : looking(side)]
    .filter(Boolean)
    .join(', ');
}
/** Indiana ends the code of a device with the number of the camera: "1-065-000-9-2", "1-070-107-0-eb-ra-cam-2", "1-065-231-0-NB1rp". */
export function indianaView(name) {
  const end = name.match(DEVICE_CODE)?.[1].match(/^(?:\D*\d+-){4}(.*)$/)?.[1] || '',
    n = (end.match(/cam-?(\d+)$/i) || end.match(/^(?:[NSEW]B)?(\d+)(?!\d)/))?.[1];
  return n ? `camera ${n}` : '';
}
/**
 * Vancouver writes over each picture what it shows: "North", "South East", "West Approach", "South - Main St", "Georgia St east". On a
 * page where these words stand over the wrong pictures, the name of the file and the words for the blind agree against them, and win.
 */
export function vancouverView(s = '', file = '', alt = '') {
  const ends = t => t.match(/(north|south|east|west)(?:\.\w+)?$/i)?.[1].toLowerCase(),
    own = ends(file);
  if (own && (!s || (own === ends(alt) && !s.toLowerCase().includes(own)))) s = own;
  const side = '(north|south|east|west)(?:[ -]?(east|west))?',
    [, first, half, of] = s.match(new RegExp(`^${side}(?: - (.+))?$`, 'i')) || [],
    [, street, last, rest] = (!first && s.match(new RegExp(`^(.+) ${side}$`, 'i'))) || [],
    to = [first || last, half || rest].filter(Boolean).join('-').toLowerCase();
  return to ? [of || street, `looking ${to}`].filter(Boolean).join(', ') : s && plainly(s[0].toLowerCase() + s.slice(1));
}
/* Words that name the same thing, spelt one way: an owner writes "46 St" and "46 Street", "@ I-44" and "AT I-44", "WB" and "westbound". */
const SPELT = new Map(
  Object.entries({
    at: '',
    and: '',
    street: 'st',
    avenue: 'ave',
    av: 'ave',
    boulevard: 'blvd',
    road: 'rd',
    drive: 'dr',
    highway: 'hwy',
    parkway: 'pkwy',
    expressway: 'expy',
    north: 'n',
    south: 's',
    east: 'e',
    west: 'w',
    northbound: 'nb',
    southbound: 'sb',
    eastbound: 'eb',
    westbound: 'wb',
  }),
);
/**
 * What a name says to a reader, without capitals, punctuation and spaces: "@ I196" and "@ I-196", "(US31)" and "(US 31)", "(Quill Ave)"
 * and "(Quill Ave.)" are one name. Between two numbers the gap stays, for "km 3.5" is not "km 35".
 */
export const reads = s =>
  s
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .map(w => SPELT.get(w) ?? w)
    .reduce((all, w) => all + (/\p{N}$/u.test(all) && /^\p{N}/u.test(w) ? ' ' : '') + w, '');
const byName = (rows, of = x => x[4]) => Map.groupBy(rows, x => `${of(x)} ${reads(x[0])}`),
  alike = (rows, of) => [...byName(rows, of).values()].filter(l => l.length > 1);
/**
 * Cameras of one owner with the same name get what the owner says about each: "I-80 at Carlson Blvd, eastbound side".
 * rows: [name, latitude, longitude, picture, owner, ...]. view(row) gives those words, or a list of them: the next one is only
 * used for cameras that the ones before do not tell apart.
 */
export function toldApart(rows, view) {
  const said = new Map(rows.map(x => [x, [view(x)].flat()]));
  for (let n = 0; n < 3; n++)
    for (const same of alike(rows)) {
      const words = same.map(x => said.get(x)[n] || '');
      // the same words for all of them would only make the names longer
      if (new Set(words).size > 1) same.forEach((x, i) => words[i] && !x[0].includes(words[i]) && (x[0] += `, ${words[i]}`));
    }
  return rows;
}
/**
 * Pairs that a reader takes for one camera: two of one owner with the same name, or one whose name has only some words more than the
 * bare name of the other, such as "US-131 @ I-196" and "US-131 @ I196, middle of the road".
 */
function pairs(rows) {
  const same = byName(rows),
    longer = Map.groupBy(
      rows.filter(x => x[0].includes(', ')),
      x => `${x[4]} ${reads(x[0].replace(/, [^,]*$/, ''))}`,
    ),
    had = new Set();
  return [
    ...[...same.values()].filter(l => l.length === 2),
    ...[...longer]
      .filter(([name, l]) => l.length === 1 && same.get(name)?.length === 1)
      .map(([name, l]) => [...same.get(name), ...l]),
  ].filter(two => !two.some(x => had.has(x)) && two.every(x => had.add(x)));
}
/** Such pairs, where the two stand apart, get their place: "University Ave & Queen St W, the western one". */
export function byPlace(rows) {
  for (const [a, b] of pairs(rows)) {
    const north = (a[1] - b[1]) * 111e3, // metres
      east = (a[2] - b[2]) * 111e3 * Math.cos((a[1] * Math.PI) / 180);
    if (Math.hypot(north, east) < 30) continue; // the owners round their positions to some 10 m
    const sides =
      Math.abs(north) > Math.abs(east)
        ? north > 0
          ? ['north', 'south']
          : ['south', 'north']
        : east > 0
          ? ['east', 'west']
          : ['west', 'east'];
    [a, b].forEach((x, i) => (x[0] += `, the ${sides[i]}ern one`));
  }
  return rows;
}
/** Those of one owner that still have the same name are numbered: "SR 44 (1 of 2)". of(row) gives something else that they share. */
export function numbered(rows, of) {
  for (const same of alike(rows, of)) same.forEach((x, i) => (x[0] += ` (${i + 1} of ${same.length})`));
  return rows;
}
