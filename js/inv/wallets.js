// Crypto wallets: what an address holds, whom it dealt with, and whether it is on a list of crime.
import { num, day, when, plural } from '../core/dom.js';
import { Q } from './ask.js';
import { listedAddress } from './companies.js';

const BTC = /^(bc1[a-z\d]{25,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/i,
  ENS = /\.eth$/i,
  TAIL = 12, // the copy of Ransomwhere holds the last letters of each address, which are enough to tell them apart
  FLAG = 'Partners on a sanctions or ransomware list';
export const isBitcoin = n => BTC.test(n.label.trim()),
  isName = n => ENS.test(n.label.trim());

/** Bitcoin addresses that took ransoms: end of the address -> [family, US dollars, payments, last day]. */
const ends = new WeakMap();
function ransoms(data) {
  if (!ends.has(data)) ends.set(data, new Map(data.rows.map(([end, f, ...more]) => [end, [data.families[f], ...more]])));
  return a => (BTC.test(a) && ends.get(data).get(a.slice(-TAIL))) || null;
}
const gang = f => (f ? `${f} ransomware` : 'ransomware, family not named');
/** Gives a test that tells which list an address is on, if any. */
async function listed(t) {
  const [us, paid] = await Promise.all([t.soft('Sanctions lists', listedAddress()), t.soft('Ransomwhere', t.copy('wallets'))]),
    took = paid && ransoms(paid.data),
    f = a => {
      const s = us?.(a),
        r = took?.(a);
      return [s && `Sanctions: ${s}`, r && `Took payments for ${gang(r[0])}`].filter(Boolean).join('; ');
    };
  f.ready = !!(us && took);
  return f;
}

/** Whether an address took ransoms, by the public list Ransomwhere. */
export async function extorted(n, t) {
  const { data, asOf } = await t.copy('wallets'),
    r = ransoms(data)(n.label.trim());
  if (!r)
    return {
      note: `Not among the ${num(data.rows.length)} Bitcoin addresses reported to Ransomwhere up to ${day(asOf)}. That does not clear the address.`,
    };
  const [family, usd, times, last] = r;
  return {
    facts: {
      Ransomware: family || 'Family not named',
      'Ransoms taken': times ? `${plural(times, 'payment')}, $${num(usd)} when paid` : 'None seen by Ransomwhere',
      'Last ransom': last && day(last),
    },
    items: family ? [{ kind: 'malware', label: family, rel: 'took ransoms for', c: 2, url: 'https://ransomwhe.re/' }] : [],
    note: 'Ransomwhere collects these addresses from victims and researchers. A report can be wrong.',
  };
}

/** The name an address goes by, and other addresses that belong to the same wallet. */
export async function holder(n, t) {
  const a = n.label.trim();
  if (!BTC.test(a)) {
    // small letters: the service forwards any other spelling first
    const r = await t.ask('ENS (ensideas.com)', 'https://api.ensideas.com/ens/resolve/' + Q(a.toLowerCase()));
    if (ENS.test(a))
      return r.address
        ? { by: 'ENS', items: [{ kind: 'crypto', label: r.address, rel: 'points to', c: 3 }] }
        : { note: 'This name points to no address, or nobody has registered it.' };
    return r.name
      ? {
          by: 'ENS',
          items: [{ kind: 'crypto', label: r.name, rel: 'calls itself', c: 2 }],
          note: 'The holder chose this name, so it proves nothing about who they are.',
        }
      : { note: 'This address has not set a public name.' };
  }
  const W = 'WalletExplorer',
    U = 'https://www.walletexplorer.com/api/1/',
    r = await t.ask(W, `${U}address-lookup?address=${Q(a)}&caller=browser`);
  if (!r.found) return { note: 'WalletExplorer has not seen this address. It is one or two days behind.' };
  const mixed = /coinjoin/i.test(r.label || ''),
    l = mixed
      ? null
      : await t.soft(
          W + ' (addresses)',
          t.ask(W, `${U}wallet-addresses?wallet=${Q(r.wallet_id)}&from=0&count=100&caller=browser`),
        ),
    rest = (l?.addresses || []).filter(x => x.address !== a).sort((x, y) => y.incoming_txs - x.incoming_txs),
    many = l?.addresses_count > 1000;
  return {
    by: W,
    facts: {
      'Name of the wallet': mixed ? '' : r.label,
      'Addresses in the wallet': l && num(l.addresses_count),
    },
    items: [
      r.label &&
        !mixed && {
          kind: 'org',
          label: r.label,
          rel: 'wallet of',
          c: 2,
          facts: { 'Name from': '2016 or before' },
          url: 'https://www.walletexplorer.com/wallet/' + r.wallet_id,
        },
      // the wallet of an exchange holds the money of thousands of strangers
      ...(r.label || many ? [] : rest.slice(0, 8).map(x => ({ kind: 'crypto', label: x.address, rel: 'same wallet as', c: 2 }))),
    ].filter(Boolean),
    note: mixed
      ? 'Its movements were mixed with those of strangers (CoinJoin), so nobody can tell which addresses belong together.'
      : [
          'Addresses that paid together count as one wallet.',
          r.label && 'The name was found by paying in or out, in 2016 or before.',
          many && !r.label && 'So many addresses mostly mean an exchange or a payment service.',
          !r.label && rest.length > 8 && !many && 'The 8 most used are shown.',
        ]
          .filter(Boolean)
          .join(' '),
  };
}

const PARTNER = 'Being part of the same movement does not mean having the same owner.';
/** The addresses that shared movements with this one: those on a list first, then the most frequent. */
const partners = (m, known) => {
  const l = [...m].map(([a, c]) => [a, c, known(a)]).sort((a, b) => !!b[2] - !!a[2] || b[1] - a[1]);
  l.bad = l.filter(x => x[2]).length;
  l.items = l.slice(0, Math.max(8, Math.min(l.bad, 20))).map(([a, c, on]) => ({
    kind: 'crypto',
    label: a,
    rel: `in ${plural(c, 'shared movement')}`,
    c: 3,
    facts: { 'On a list': on },
  }));
  l.fact = known.ready && m.size ? (l.bad ? `${l.bad} of ${num(l.length)}` : `None of ${num(l.length)}`) : '';
  return l;
};
/* Who the partners are says the source of the movements; that one of them is on a list, this page finds by comparing. */
const BOTH = { [FLAG]: 'This page, from the lists' };
const count = (m, a) => a && m.set(a, (m.get(a) || 0) + 1);
/**
 * Asks a computer of the Ethereum network itself what stands at an address: { contract, helper, sent }. sent: movements it
 * has sent out, which each address counts itself. Null when there was no usable answer.
 */
async function onChain(a, t) {
  const ask = (id, method) => ({ jsonrpc: '2.0', id, method, params: [a, 'latest'] }),
    r = await t.ask('Ethereum (PublicNode)', 'https://ethereum-rpc.publicnode.com/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify([ask(1, 'eth_getCode'), ask(2, 'eth_getTransactionCount')]),
      timeout: 8000,
    }),
    of = id => (Array.isArray(r) ? r.find(x => x.id === id)?.result : null),
    code = of(1);
  if (!/^0x/.test(code || '')) throw new Error('No usable answer');
  // since 2025 a personal wallet can borrow the program of a contract; it then holds only a note of which one
  const helper = /^0xef0100/i.test(code);
  return { contract: code.length > 2 && !helper, helper, sent: /^0x/.test(of(2) || '') ? parseInt(of(2), 16) : null };
}
async function ethereum(a, t) {
  const E = 'https://api.ethplorer.io/';
  if (a.length === 66) {
    const r = await t.or404(t.ask('Ethplorer', `${E}getTxInfo/${Q(a)}?apiKey=freekey`));
    return r
      ? {
          by: 'Ethplorer',
          facts: {
            'What it is': 'A movement on Ethereum',
            Date: when(r.timestamp * 1e3),
            'Amount (ETH)': String(r.value),
            Worked: r.success ? 'Yes' : 'No, it failed',
          },
          items: [
            r.from && { kind: 'crypto', label: r.from, rel: 'sent by', c: 3 },
            r.to && { kind: 'crypto', label: r.to, rel: 'sent to', c: 3 },
          ].filter(Boolean),
        }
      : { note: 'Ethplorer knows no movement with this number.' };
  }
  const [known, r, l, at] = await Promise.all([
      listed(t),
      t.ask('Ethplorer', `${E}getAddressInfo/${Q(a)}?apiKey=freekey`),
      t.soft('Ethplorer (movements)', t.ask('Ethplorer', `${E}getAddressTransactions/${Q(a)}?apiKey=freekey&limit=50`)),
      t.soft('Ethereum (PublicNode)', onChain(a, t)),
    ]),
    m = new Map(),
    // Ethplorer sends an empty note about the contract for every address, and a filled one for those it knows to be one
    made = !!r.contractInfo?.creatorAddress || !!r.tokenInfo,
    MOST = 100; // it lists no more tokens than this
  for (const x of l || []) count(m, x.from?.toLowerCase() === a.toLowerCase() ? x.to : x.from);
  const p = partners(m, known),
    CHAIN = 'Ethereum (PublicNode)';
  return {
    by: 'Ethplorer',
    from: { ...BOTH, 'Movements sent by it': CHAIN, ...(at && { 'What it is': CHAIN }) },
    facts: {
      'Balance (ETH)': r.ETH?.balance?.toFixed(4),
      'Movements sent by it': at?.sent == null || at.contract ? '' : num(at.sent),
      'Last movement': l?.[0] && day(l[0].timestamp * 1e3),
      'Kinds of token': r.tokens?.length ? (r.tokens.length >= MOST ? `at least ${MOST}` : num(r.tokens.length)) : 'None',
      'What it is':
        at?.contract || made
          ? 'A contract: a program, not a person’s wallet'
          : at?.helper
            ? 'An ordinary wallet that uses the program of a contract'
            : at
              ? 'An ordinary wallet, not a contract'
              : '',
      [FLAG]: p.fact,
    },
    items: p.items,
    note: l
      ? `Partners come from the newest ${plural(l.length, 'movement')} of ETH; token movements are not read. ${m.size ? PARTNER : ''}`.trim()
      : '',
  };
}
async function tron(a, t) {
  const T = 'https://api.trongrid.io/v1/accounts/' + Q(a),
    [known, r, l] = await Promise.all([
      listed(t),
      t.ask('TronGrid', T),
      t.soft('TronGrid (token movements)', t.ask('TronGrid', T + '/transactions/trc20?limit=100')),
    ]),
    x = r.data?.[0],
    m = new Map(),
    USDT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
    usdt = (x?.trc20 || []).find(o => o[USDT])?.[USDT];
  if (!x) return { note: 'This address has never been used on Tron.' };
  for (const y of l?.data || []) count(m, y.from === a ? y.to : y.from);
  const p = partners(m, known);
  return {
    by: 'TronGrid',
    from: BOTH,
    facts: {
      'Balance (TRX)': ((x.balance || 0) / 1e6).toFixed(2),
      'Balance (USDT)': usdt ? (usdt / 1e6).toFixed(2) : '',
      'First used': x.create_time ? day(x.create_time) : '',
      [FLAG]: p.fact,
    },
    items: p.items,
    note: l ? `Partners come from the newest ${plural(l.data.length, 'token movement')}. ${m.size ? PARTNER : ''}`.trim() : '',
  };
}
async function bitcoin(a, t) {
  const lite = /^ltc1/i.test(a),
    [src, unit] = lite ? ['litecoinspace.org', 'LTC'] : ['mempool.space', 'BTC'],
    U = `https://${src}/api/address/${Q(a)}`,
    [known, r, l] = await Promise.all([listed(t), t.ask(src, U), t.soft(src + ' (movements)', t.ask(src, U + '/txs'))]),
    s = r.chain_stats,
    m = new Map();
  for (const x of l || [])
    for (const o of new Set([...x.vin.map(v => v.prevout), ...x.vout].map(o => o?.scriptpubkey_address)))
      if (o !== a) count(m, o);
  const last = l?.find(x => x.status.block_time),
    p = partners(m, known);
  return {
    by: src,
    from: BOTH,
    facts: {
      [`Balance (${unit})`]: ((s.funded_txo_sum - s.spent_txo_sum) / 1e8).toFixed(6),
      [`Received in total (${unit})`]: (s.funded_txo_sum / 1e8).toFixed(4),
      Movements: num(s.tx_count),
      'Last movement': last && day(last.status.block_time * 1e3),
      [FLAG]: p.fact,
    },
    items: p.items,
    note: !s.tx_count
      ? 'This address has never been used.'
      : l
        ? `Partners come from the newest ${l.length} of ${plural(s.tx_count, 'movement')}. ${PARTNER}`
        : '',
  };
}

/** Balance, movements and partners. */
export const wallet = (n, t) => (/^0x/i.test(n.label) ? ethereum : /^T/.test(n.label) ? tron : bitcoin)(n.label.trim(), t);
