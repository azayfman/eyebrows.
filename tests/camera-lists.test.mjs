// How the lists of cameras are checked before they are published: which streams are on, which pictures show nothing, and what the
// cameras are called. The answers of the owners are made up; nothing is downloaded.
import { dated, pictures, signature, silent } from '../scripts/camera-check.mjs';
import { california, indiana, iowa, isCode, keelung, newYork, numbered, thai } from '../scripts/camera-names.mjs';
import { oneStream, stateFinder } from '../scripts/cameras.mjs';
import { checks } from './lib.mjs';
const { check, done } = checks('camera lists');
const same = (what, got, want) => check(what, JSON.stringify(got) === JSON.stringify(want), got);
const realFetch = globalThis.fetch;
/** answer(url) gives { status, body, headers, after } or 'never'. */
async function during(answer, run) {
  const asked = [];
  let most = 0,
    now = 0;
  globalThis.fetch = async (url, { signal, headers } = {}) => {
    asked.push([String(url), headers]);
    most = Math.max(most, ++now);
    try {
      const a = answer(String(url));
      await new Promise((ok, no) => {
        if (a !== 'never') setTimeout(ok, a.after || 0);
        signal?.addEventListener('abort', () => no(signal.reason), { once: true });
      });
      return new Response(a.body ?? null, { status: a.status || 200, headers: a.headers });
    } finally {
      now--;
    }
  };
  try {
    return { ...(await run()), asked, most };
  } finally {
    globalThis.fetch = realFetch;
  }
}
// the time limits inside the checks do not keep the program alive by themselves
const alive = setInterval(() => {}, 1000);
const cam = (name, pic, by, video) => [name, 40, -80, pic, by, video];

/* ---------- streams ---------- */
{
  const url = n => `https://${n}.example/a.m3u8`,
    rows = ['on', 'slow', 'gone', 'unreachable', 'refused', 'wasoff', 'hangs'].map(n => cam(n, '', 0, url(n))),
    says = {
      on: {},
      slow: { after: 120 },
      gone: { status: 404 },
      unreachable: { status: 504 },
      refused: { status: 403 },
      wasoff: { status: 403 },
      hangs: 'never',
    },
    a = await during(
      u => says[new URL(u).host.split('.')[0]],
      () => silent(rows, { known: new Set([url('wasoff'), url('slow')]), wait: 300 }),
    );
  const names = set =>
    [...set]
      .map(u => new URL(u).host.split('.')[0])
      .sort()
      .join();
  same('a stream that needs its time is on, even if it was off the last time', names(a.on), 'on,slow');
  same(
    '"not found" and "cannot be reached" are off, and so is one that was off and whose server says nothing now',
    names(a.off),
    ['gone,unreachable,wasoff'].join(),
  );
  const b = await during(
    () => ({ status: 404 }),
    () => silent(rows),
  );
  same('an owner whose streams all seem to be off is left alone', b.off.size, 0);
  const many = Array.from({ length: 300 }, (_, i) => cam('c' + i, '', 0, `https://no.example/${i}.m3u8`)),
    c = await during(
      () => ({ status: 403 }),
      () => silent(many, { lanes: 10 }),
    );
  check('a server that refuses is not asked any further', c.asked.length < 60 && c.most <= 10, [c.asked.length, c.most]);
}

/* ---------- pictures ---------- */
/** A JPEG file with some head, a drawing that begins with `start`, and `length` bytes. */
const jpeg = (start, length, head = 'time') => {
  const h = Buffer.from(head),
    b = Buffer.alloc(length, 7);
  Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xfe, 0, h.length + 2]),
    h,
    Buffer.from([0xff, 0xda, 0, 4, 1, 2]),
    Buffer.from(start.repeat(Math.ceil(1200 / start.length))),
  ]).copy(b);
  return b;
};
{
  check(
    'the same drawing is known again although its file holds another time',
    signature(jpeg('sign', 9000, '10:00')).sign === signature(jpeg('sign', 9000, '10:01')).sign &&
      signature(jpeg('sign', 9000)).sign !== signature(jpeg('road', 9000)).sign,
  );
  const h = x => new Headers(x),
    hex = Math.floor(Date.UTC(2026, 5, 1) / 1000).toString(16);
  same(
    'the date of a picture is read from its server',
    [
      dated(h({ 'last-modified': 'Mon, 01 Jun 2026 00:00:00 GMT' }), 1),
      dated(h({ etag: `"${hex}-bed2"` }), 0xbed2),
      dated(h({ etag: `"${hex}-bed2"` }), 5),
      dated(h({ 'last-modified': 'Thu, 01 Jan 1970 00:00:00 GMT' }), 1),
    ],
    [Date.UTC(2026, 5, 1), Date.UTC(2026, 5, 1), null, null],
  );
  const ago = d => ({ 'last-modified': new Date(Date.now() - d * 864e5).toUTCString() }),
    full = (b, headers) => ({
      body: b.subarray(0, 8192),
      status: 206,
      headers: { 'content-range': `bytes 0-8191/${b.length}`, ...headers },
    }),
    list = {
      fine: full(jpeg('a road', 30000)),
      'sign-1': full(jpeg('sorry', 12805)),
      'sign-2': full(jpeg('sorry', 12805)),
      'sign-3': full(jpeg('sorry', 12830)),
      // the same bar at the top, but different below
      'bar-1': full(jpeg('bar', 15000)),
      'bar-2': full(jpeg('bar', 21000)),
      'bar-3': full(jpeg('bar', 27000)),
      yesterday: full(jpeg('two days', 30000), ago(2)),
      old: full(jpeg('last summer', 30000), ago(90)),
      missing: { status: 404 },
      stored: { status: 403, body: '<Error><Code>AccessDenied</Code></Error>' },
      page: { body: '<html>Sorry</html>' },
      empty: { body: '' },
      refused: { status: 403 },
      hangs: 'never',
    },
    rows = Object.keys(list).map(n => cam(n, `https://a.example/${n}`, 0)),
    a = await during(
      u => list[u.split('/').pop()],
      () => pictures(rows, { wait: 300 }),
    ),
    last = u => u.split('/').pop();
  same('pictures that show nothing are found: signs, errors, old ones and pages', [...a.dark].map(last).sort(), [
    'empty',
    'missing',
    'old',
    'page',
    'sign-1',
    'sign-2',
    'sign-3',
    'stored',
  ]);
  check(
    'a picture that is some days old has its date',
    last([...a.day.keys()][0]) === 'yesterday' && /^\d{4}-\d\d-\d\d$/.test([...a.day.values()][0]),
    [...a.day],
  );
  check(
    'only the first part of each picture is asked for, once',
    a.asked.length === rows.length && a.asked.every(x => x[1].range),
    a.asked[0],
  );
  const b = await during(
    () => ({ status: 404 }),
    () => pictures(rows),
  );
  same('an owner whose pictures all fail is left alone', b.dark.size, 0);
}

/* ---------- names ---------- */
const each = (what, f, list) =>
  same(
    what,
    list.map(x => f(x[0])),
    list.map(x => x[1]),
  );
each('Indiana: the road and the mile instead of the number of the device', indiana, [
  ['1-065-116-5-_-_-cam-1 I-65/116.5 PEDESTRIAN OVERPASS', 'I-65 at mile 116.5, PEDESTRIAN OVERPASS'],
  ['1-069-208-0-1 N OF 126TH ST', 'I-69 at mile 208, N OF 126TH ST'],
  ['1-065-231-0-SB1rp RP ROSELAWN SB', 'I-65 at mile 231, RP ROSELAWN SB'],
  ['01-045-095-cam1 US30 @ Hart St', 'US30 at Hart St'],
  ['sigcam-01-045-090 US12/20 @ SR53', 'US12/20 at SR53'],
  ['Any other name', 'Any other name'],
]);
each('New York: its short codes are written out', newYork, [
  ['C3-WSE-11-SB_at_Edwrd_Crry_Ave-Ex9', 'West Shore Expressway southbound at Edward Curry Ave, exit 9'],
  ['C1-CBE-03_N_NB_at_Nelson_Ave-Ex02A', 'Cross Bronx Expressway northbound at Nelson Ave, exit 2A'],
  ['C5-LIE-08-EB_48th_St_LL-Ex16', 'Long Island Expressway eastbound at 48th St, lower level, exit 16'],
  ['C3-SIE-12-WB_Btwn_Clove_Road_and_Richmond_Road', 'Staten Island Expressway westbound between Clove Road and Richmond Road'],
  ['BB-21 North Rdwy @ Above South St', 'Brooklyn Bridge, North roadway above South St'],
  ['MHB-19 Manh N URDW @ Anch', 'Manhattan Bridge, Manhattan north upper roadway at anchorage'],
  ['WBB - 11  NIR-5 @ East of Manhattan Tower', 'Williamsburg Bridge, north inner roadway east of Manhattan Tower'],
  ['QBB UL CM @ York Ave', 'Queensboro Bridge, upper level at York Ave'],
  ['QBB @ Crescent St', 'Queensboro Bridge at Crescent St'],
  ['Sands St @ Jay St - quad - ptz - 149.26', 'Sands St @ Jay St'],
  ['7 Ave @ 43 St - 64.186 - PTZ', '7 Ave @ 43 St'],
  ['1 st Camera South Bound BPU-148.55', 'Battery Park Underpass southbound, camera 1'],
  ['Broadway @ 42 St', 'Broadway @ 42 St'],
]);
each('California and Iowa: without the number of the device or the office', x => iowa(california(x)), [
  ['TV102 -- I-580 : West of SR-24', 'I-580: West of SR-24'],
  ['SR-91 : (561) Brookhurst St', 'SR-91: Brookhurst St'],
  ['SR-20 : At SR-1 - Looking East (C020)', 'SR-20: At SR-1 - Looking East'],
  ['(C 086 )I-15 : West Bernardo Drive', 'I-15: West Bernardo Drive'],
  ['FRE-99-JSO SHAW AVE', 'Highway 99, just south of SHAW AVE, Fresno County'],
  ['DM - I-35/80 @ MM 127.2 (IA 141W Flyover)', 'I-35/80 at mile 127.2 (IA 141W Flyover)'],
  ['RWIS - US 61 MM 159 @ Maquoketa', 'US 61 at mile 159, Maquoketa'],
]);
each('Thailand and Taiwan: in letters that everybody can read', x => keelung(thai(x)), [
  ['PER-11-030 ทิศทางมุ่งหน้ากรุงเทพ', 'Camera PER-11-030, towards Bangkok'],
  ['PER-19-002 ทิศทางมุ่งหน้าเข้า อ.พนมสารคาม จ.ฉะเชิงเทรา', 'Camera PER-19-002, towards Phanom Sarakham, Chachoengsao'],
  ['(กรุงเทพมหานคร) แยกประชานิเวศน์', 'Pracha Niwet junction, Bangkok'],
  ['(กรุงเทพมหานคร) ทางพิเศษศรีรัชด้านใต้ถนนกำแพงเพชร', 'Si Rat Expressway, south of Kamphaeng Phet Road, Bangkok'],
  ['(กรุงเทพมหานคร) ถ.พระราม4 แยกทางด่วนพระราม4', 'Rama IV Road, junction with the expressway, Bangkok'],
  ['(จ.ชลบุรี) ATC4-15 แยกปริญญา', 'ATC4-15 แยกปริญญา, Chonburi'],
  ['中正路 祥豐街', 'Zhongzheng Rd, Xiangfeng St'],
  ['明德一路 光明路 (往台北)', 'Mingde 1st Rd, Guangming Rd, towards Taipei'],
  ['台62甲 孝東路(東)', 'Highway 62A, Xiaodong Rd, looking east'],
]);
same(
  'a name that is only a code is told from a real one',
  ['713023', 'C-42A', 'MC130', 'WPL C-516A', 'US 50 AT MD 424', 'I-70 E'].map(isCode),
  [true, true, true, true, false, false],
);
same(
  'cameras with one name at one spot are numbered',
  numbered([cam('A', '1', 0), cam('A', '2', 0), cam('A', '3', 1), cam('B', '4', 0)]).map(x => x[0]),
  ['A (1 of 2)', 'A (2 of 2)', 'A', 'B'],
);
same(
  'a stream belongs to the camera whose number is in its address',
  oneStream([
    cam('Camera PER-11-010, towards Roi Et', '', 0, 'https://t.example/PER_11_008.stream/a.m3u8'),
    cam('Camera PER-11-008, towards Bangkok', '', 0, 'https://t.example/PER_11_008.stream/a.m3u8'),
    cam('Another', '', 1, 'https://t.example/PER_11_008.stream/a.m3u8'),
  ]).map(x => x[0]),
  ['Camera PER-11-008, towards Bangkok', 'Another'],
);

/* ---------- states ---------- */
{
  const of = await stateFinder();
  same(
    'every place in the United States has its state, islands and coasts too',
    [
      of(37.71, -119.7),
      of(44.5, -110.8, 'WY,MT,ID'),
      of(34.0, -119.8),
      of(58.55, -155.8),
      of(46.2, -122.2),
      of(19.4, -155.3),
      of(18.3, -64.7, 'VI'),
      of(null, null, 'CA'),
      of(51.5, 0),
    ],
    ['California', 'Wyoming', 'California', 'Alaska', 'Washington State', 'Hawaii', 'US Virgin Islands', 'California', ''],
  );
}
clearInterval(alive);
done();
