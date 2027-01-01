import { num, day, plural, regionName, usd } from '../core/dom.js';
import { Q, plain, mentions, short } from './ask.js';
import { siteOf, bare } from './kinds.js';
import { may, PICK, sameOrg, core, stateLaw } from './companies.js';
// Company registers, and records of courts and offices, that let a page read them.
const caps = s =>
  String(s || '')
    .toLowerCase()
    .replace(/(^|[\s'’-])\p{L}/gu, x => x.toUpperCase());
const NO_ROLES = {
  'Daglig leder': 'managed by',
  'Styrets leder': 'chaired by',
  Nestleder: 'has deputy chair',
  Styremedlem: 'has board member',
  Varamedlem: 'has deputy board member',
  Innehaver: 'owned by',
  Forretningsfører: 'managed by',
};
const FORM_CH = {
  Aktiengesellschaft: 'Company limited by shares',
  'Gesellschaft mit beschränkter Haftung': 'Limited liability company',
  Genossenschaft: 'Cooperative',
  Verein: 'Association',
  Stiftung: 'Foundation',
  Kollektivgesellschaft: 'General partnership',
  Kommanditgesellschaft: 'Limited partnership',
};
/* Two registers that are read by number only. The number comes with the company, or from the worldwide list of legal entity numbers
   (GLEIF), which has most companies that deal with banks. */
const numbers = async (q, cc, ask) =>
  (
    await ask(
      `https://api.gleif.org/api/v1/lei-records?page[size]=30&filter[entity.legalAddress.country]=${cc}&filter[entity.names]=${Q(q)}`,
    )
  ).data
    .map(x => x.attributes.entity)
    .filter(e => e.registeredAs && [e.legalName, ...(e.otherNames || [])].some(y => same(y.name, q)))
    .map(e => e.registeredAs)
    .slice(0, 3);
const gone = p => p.catch(e => (e.status === 404 || e.status === 400 ? null : Promise.reject(e)));
/** Each register gives [{ name, no, place, since, closed, url, at, extra facts, people }] */
const EUROPE = [
  [
    'France (Annuaire des Entreprises)',
    'FR',
    async (q, ask) => {
      const r = await ask('https://recherche-entreprises.api.gouv.fr/search?per_page=10&q=' + Q(q));
      return {
        total: r.total_results,
        rows: r.results.map(x => ({
          name: x.nom_raison_sociale || x.nom_complet,
          no: x.siren,
          place: x.siege?.adresse,
          at: x.siege?.latitude ? [+x.siege.latitude, +x.siege.longitude] : null,
          since: x.date_creation,
          closed: x.etat_administratif === 'C' ? x.date_fermeture || 'yes' : '',
          url: 'https://annuaire-entreprises.data.gouv.fr/entreprise/' + x.siren,
          people: (x.dirigeants || []).map(d =>
            d.type_dirigeant === 'personne morale'
              ? { kind: 'org', label: d.denomination, role: d.qualite }
              : {
                  label: caps([d.prenoms?.split(/[\s,]+/)[0], d.nom?.replace(/\s*\(.*\)/, '')].filter(Boolean).join(' ')),
                  role: d.qualite,
                  facts: { Born: d.annee_de_naissance },
                },
          ),
        })),
      };
    },
  ],
  [
    'Norway (Brønnøysund registers)',
    'NO',
    async (q, ask) => {
      const r = await ask('https://data.brreg.no/enhetsregisteret/api/enheter?size=10&navn=' + Q(q));
      return {
        total: r.page?.totalElements,
        rows: (r._embedded?.enheter || []).map(x => ({
          name: x.navn,
          no: x.organisasjonsnummer,
          place: [x.forretningsadresse?.adresse?.join(' '), x.forretningsadresse?.poststed].filter(Boolean).join(', '),
          since: x.stiftelsesdato || x.registreringsdatoEnhetsregisteret,
          closed: x.slettedato || (x.konkurs ? 'bankrupt' : ''),
          web: x.hjemmeside,
          facts: { Employees: x.antallAnsatte },
          url: 'https://virksomhet.brreg.no/nb/oppslag/enheter/' + x.organisasjonsnummer,
          more: async () =>
            (await ask(`https://data.brreg.no/enhetsregisteret/api/enheter/${Q(x.organisasjonsnummer)}/roller`)).rollegrupper
              .flatMap(g => g.roller)
              .filter(p => !p.avregistrert && p.person?.navn && !p.person.erDoed)
              .map(p => ({
                label: [p.person.navn.fornavn, p.person.navn.mellomnavn, p.person.navn.etternavn].filter(Boolean).join(' '),
                role: p.type.beskrivelse,
                rel: NO_ROLES[p.type.beskrivelse],
                facts: { Born: p.person.fodselsdato?.slice(0, 4) },
              })),
        })),
      };
    },
  ],
  [
    'Finland (PRH)',
    'FI',
    async (q, ask) => {
      const r = await ask('https://avoindata.prh.fi/opendata-ytj-api/v3/companies?name=' + Q(q));
      return {
        total: r.totalResults,
        rows: r.companies.map(x => ({
          name: (x.names.find(y => y.type === '1' && !y.endDate) || x.names[0])?.name,
          no: x.businessId.value,
          place:
            x.addresses?.[0] &&
            [x.addresses[0].street, x.addresses[0].buildingNumber, x.addresses[0].postOffices?.[0]?.city]
              .filter(Boolean)
              .join(' '),
          since: x.registrationDate || x.businessId.registrationDate,
          closed: x.endDate,
          url: 'https://tietopalvelu.ytj.fi/yritys/' + x.businessId.value,
        })),
      };
    },
  ],
  [
    'Czechia (ARES)',
    'CZ',
    async (q, ask) => {
      const r = await ask('https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/vyhledat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ obchodniJmeno: q, pocet: 10, start: 0 }),
      });
      return {
        total: r.pocetCelkem,
        rows: r.ekonomickeSubjekty.map(x => ({
          name: x.obchodniJmeno,
          no: x.ico,
          place: x.sidlo?.textovaAdresa,
          since: x.datumVzniku,
          closed: x.datumZaniku,
          url: 'https://ares.gov.cz/ekonomicke-subjekty' + (x.ico ? '?ico=' + x.ico : ''),
        })),
      };
    },
  ],
  [
    'Estonia (e-Business Register)',
    'EE',
    async (q, ask) => ({
      rows: (await ask('https://ariregister.rik.ee/est/api/autocomplete?q=' + Q(q))).data.map(x => ({
        name: x.name,
        no: x.reg_code,
        place: x.legal_address,
        closed: { K: 'yes', L: 'being wound up', N: 'bankrupt' }[x.status],
        url: x.url,
      })),
    }),
  ],
  [
    'Slovakia (RPO)',
    'SK',
    async (q, ask) => {
      // also finds names a company had long ago, and names that only hold the word somewhere
      const now = l => l?.find(y => !y.validTo),
        r = await ask('https://api.statistics.sk/rpo/v1/search?onlyActive=true&fullName=' + Q(q));
      return {
        total: r.results.length,
        rows: r.results.map(x => {
          const a = now(x.addresses);
          return {
            name: now(x.fullNames)?.value,
            no: now(x.identifiers)?.value,
            place: a && [`${a.street || ''} ${a.buildingNumber || ''}`.trim(), a.municipality?.value].filter(Boolean).join(', '),
            since: x.establishment,
            closed: x.termination,
            url: 'https://www.orsr.sk/hladaj_ico.asp?ICO=' + Q(now(x.identifiers)?.value || ''),
          };
        }),
      };
    },
  ],
  [
    'Switzerland (Zefix)',
    'CH',
    async (q, ask, known) => {
      // it reads the whole index for every question, so it takes ten seconds; "Nestle" has to find "Nestlé" as well
      const ACCENT = { a: 'aàáâä', c: 'cç', e: 'eèéêë', i: 'iìíîï', n: 'nñ', o: 'oòóôö', u: 'uùúûü' },
        like = plain(q)
          .toLowerCase()
          .replace(/[^\p{L}\p{N} ]/gu, '.')
          .replace(/[aceinou]/g, x => `[${ACCENT[x]}]`),
        uid = known?.replace(/[^CHE\d]/g, ''),
        which = uid ? `?c schema:identifier/schema:value "${uid}"` : `FILTER(REGEX(?name, "^${like}", "i"))`,
        r = (
          await ask(
            'https://ld.admin.ch/query?query=' +
              Q(`PREFIX schema: <http://schema.org/>
PREFIX admin: <https://schema.ld.admin.ch/>
SELECT ?c ?name ?type ?uid ?street ?zip ?town WHERE {
  { SELECT ?c ?name WHERE { ?c a admin:ZefixOrganisation ; schema:name ?name . ${which} } LIMIT 300 }
  OPTIONAL { ?c schema:additionalType ?t . ?t schema:name ?type . FILTER(LANG(?type) = "de") }
  OPTIONAL { ?c schema:identifier ?i . ?i schema:name "CompanyUID" ; schema:value ?uid }
  OPTIONAL { ?c schema:address ?a . OPTIONAL { ?a schema:streetAddress ?street } OPTIONAL { ?a schema:postalCode ?zip } OPTIONAL { ?a schema:addressLocality ?town } }
}`),
            { timeout: 25e3, headers: { accept: 'application/sparql-results+json' } },
          )
        ).results.bindings.map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v.value]))),
        firms = new Map();
      for (const x of r) {
        // people trade under their own names there: only companies are shown
        if (/^Einzel/.test(x.type || '')) continue;
        // a company with two seats is in the index twice, with one number
        const k = x.uid || x.c,
          at = [x.street, [x.zip, x.town].filter(Boolean).join(' ')].filter(Boolean).join(', '),
          f = firms.get(k) || firms.set(k, { ...x, names: [], at: [] }).get(k);
        if (!f.names.includes(x.name)) f.names.push(x.name);
        if (at && !f.at.includes(at)) f.at.push(at);
      }
      return {
        total: firms.size,
        rows: [...firms.values()].map(x => ({
          name: x.names.find(y => same(y, q)) || x.names[0],
          no: x.uid?.replace(/^CHE(\d{3})(\d{3})(\d{3})$/, 'CHE-$1.$2.$3'),
          place: x.at[0],
          facts: {
            'Second seat': x.at[1],
            Form: FORM_CH[x.type] || x.type,
            'Name in other languages': x.names.length > 1 ? x.names.slice(0, 4).join(', ') : '',
          },
          url: 'https://www.zefix.admin.ch/en/search/entity/list/firm/' + x.c.split('/').pop(),
        })),
      };
    },
  ],
  [
    'Poland (KRS)',
    'PL',
    async (q, ask, known) => {
      const nos = known ? [known] : (await numbers(q, 'PL', ask)).filter(x => /^\d{10}$/.test(x)),
        r = await Promise.all(
          nos.map(no => gone(ask(`https://api-krs.ms.gov.pl/api/krs/OdpisAktualny/${Q(no)}?rejestr=P&format=json`))),
        );
      return {
        total: r.filter(Boolean).length,
        rows: r.filter(Boolean).map(({ odpis: { naglowekA: top, dane } }) => {
          const x = dane.dzial1,
            a = x.siedzibaIAdres?.adres || {},
            web = x.siedzibaIAdres?.adresStronyInternetowej,
            share = x.kapital?.wysokoscKapitaluZakladowego;
          return {
            name: x.danePodmiotu.nazwa,
            no: top.numerKRS,
            place: [[a.ulica, a.nrDomu].filter(Boolean).join(' '), [a.kodPocztowy, a.miejscowosc].filter(Boolean).join(' ')]
              .filter(Boolean)
              .map(caps)
              .join(', '),
            since: top.dataRejestracjiWKRS?.split('.').reverse().join('-'),
            closed: /LIKWIDACJI|UPADŁOŚCI/i.test(x.danePodmiotu.nazwa) ? 'being wound up' : '',
            web: web && web.toLowerCase(),
            facts: {
              Form: x.danePodmiotu.formaPrawna && caps(x.danePodmiotu.formaPrawna),
              'Share capital':
                share && `${num(parseFloat(share.wartosc.replace(/[\s.]/g, '').replace(',', '.')))} ${share.waluta}`,
              'Tax number': x.danePodmiotu.identyfikatory?.nip,
            },
            url: 'https://wyszukiwarka-krs.ms.gov.pl/',
          };
        }),
      };
    },
  ],
];

/* Open data of US states. They answer to a question in a small language: https://dev.socrata.com/docs/queries/ */
const FORMS = [
  '',
  ' INC%',
  ', INC%',
  ' L%L%C%',
  ', L%L%C%',
  ' CORP%',
  ', CORP%',
  ' LTD%',
  ', LTD%',
  ' LIMITED%',
  ' CO.%',
  ' COMPANY%',
  ' LP%',
  ' L.P%',
];
const socrata = (site, id, name, columns, q, { forms = FORMS, also = '' } = {}) => {
  const w = q.toUpperCase().replace(/[%_]/g, ' ').replace(/'/g, "''");
  return `https://${site}/resource/${id}.json?${new URLSearchParams({
    $select: columns,
    $where: `(${[...forms.map(f => w + f), `THE ${w}%`].map(x => `upper(${name}) like '${x}'`).join(' OR ')})${also}`,
    $limit: 40,
  })}`;
};
const line = (...a) => a.filter(x => x && !/^no information/i.test(x)).join(', ');
const STATES = [
  [
    'New York (Department of State)',
    'US-NY',
    async (q, ask) => ({
      rows: (
        await ask(
          socrata(
            'data.ny.gov',
            'n9v6-gdp6',
            'current_entity_name',
            'current_entity_name,dos_id,initial_dos_filing_date,jurisdiction,entity_type,county',
            q,
          ),
        )
      ).map(x => ({
        name: x.current_entity_name,
        no: x.dos_id,
        place: x.county && x.county + ' County',
        since: x.initial_dos_filing_date?.slice(0, 10),
        facts: { 'Set up under the law of': stateLaw(x.jurisdiction), Form: x.entity_type?.toLowerCase() },
        url: 'https://apps.dos.ny.gov/publicInquiry/',
      })),
    }),
  ],
  [
    'Texas (Comptroller)',
    'US-TX',
    async (q, ask) => ({
      rows: (
        await ask(
          socrata(
            'data.texas.gov',
            '9cir-efmm',
            'taxpayer_name',
            'taxpayer_name,taxpayer_number,taxpayer_address,taxpayer_city,taxpayer_state,sos_charter_date,responsibility_beginning_date',
            q,
          ),
        )
      ).map(x => ({
        name: x.taxpayer_name,
        no: x.taxpayer_number,
        place: line(x.taxpayer_address, x.taxpayer_city, x.taxpayer_state),
        since: (x.sos_charter_date || x.responsibility_beginning_date)?.slice(0, 10),
        url: 'https://comptroller.texas.gov/taxes/franchise/account-status/search',
      })),
    }),
  ],
  [
    'Colorado (Secretary of State)',
    'US-CO',
    async (q, ask) => ({
      rows: (
        await ask(
          socrata(
            'data.colorado.gov',
            '4ykn-tg5h',
            'entityname',
            'entityname,entityid,entitystatus,entityformdate,principaladdress1,principalcity,principalstate,jurisdictonofformation',
            q,
          ),
        )
      ).map(x => {
        // "NAME, Dissolved July 27, 2006": what became of it stands in the name
        const [, name, end] = /^(.*?)(?:, ((?:Dissolved|Delinquent|Withdrawn|Colorado Authority)\b.*))?$/i.exec(x.entityname);
        return {
          name,
          no: x.entityid,
          place: line(x.principaladdress1, x.principalcity, x.principalstate),
          since: x.entityformdate?.slice(0, 10),
          closed: end || (/^(good standing|exists)$/i.test(x.entitystatus) ? '' : x.entitystatus),
          facts: { 'Set up under the law of': stateLaw(x.jurisdictonofformation) },
          url: 'https://www.sos.state.co.us/biz/BusinessEntityDetail.do?masterFileId=' + Q(x.entityid),
        };
      }),
    }),
  ],
  [
    'Oregon (Secretary of State)',
    'US-OR',
    async (q, ask) => {
      const by = new Map();
      // one line for each address and officer; people's names are left out of the question
      for (const x of await ask(
        socrata(
          'data.oregon.gov',
          'tckn-sxa6',
          'business_name',
          'business_name,registry_number,entity_type,registry_date,address,city,state,jurisdiction',
          q,
          { also: " AND associated_name_type in ('PRINCIPAL PLACE OF BUSINESS','MAILING ADDRESS')" },
        ),
      ))
        if (!by.has(x.registry_number)) by.set(x.registry_number, x);
      return {
        rows: [...by.values()].map(x => ({
          name: x.business_name,
          no: x.registry_number,
          place: line(x.address, x.city, x.state),
          since: x.registry_date?.slice(0, 10),
          facts: { 'Set up under the law of': stateLaw(x.jurisdiction), Form: x.entity_type?.toLowerCase() },
          url:
            'https://egov.sos.state.or.us/br/pkg_web_name_srch_inq.do_name_srch?p_regist_nbr=' +
            Q(x.registry_number) +
            '&p_srch=PHASE1',
        })),
      };
    },
  ],
  [
    'Connecticut (Secretary of the State)',
    'US-CT',
    async (q, ask) => ({
      rows: (
        await ask(
          socrata(
            'data.ct.gov',
            'n7gp-d28j',
            'name',
            'name,accountnumber,status,date_registration,billingstreet,billingcity,billingstate',
            q,
          ),
        )
      ).map(x => ({
        name: x.name,
        no: x.accountnumber,
        place: line(x.billingstreet, x.billingcity, x.billingstate),
        since: x.date_registration?.slice(0, 10),
        closed: /^active$/i.test(x.status) ? '' : x.status,
        url: 'https://service.ct.gov/business/s/onlinebusinesssearch',
      })),
    }),
  ],
];
const FAR = [
  [
    'Israel (Registrar of Companies)',
    'IL',
    async (q, ask) => {
      const F = ['מספר חברה', 'שם חברה', 'שם באנגלית', 'סטטוס חברה', 'תאריך התאגדות', 'שם עיר', 'חברה ממשלתית'],
        // the states a company can be in: active, being wound up at its own wish or by a court, gone
        ENDED = {
          מחוקה: 'yes',
          'בפרוק מרצון': 'being wound up at its own wish',
          'מחוסלת מרצון': 'wound up',
          'בפרוק ע"י בית משפט': 'being wound up by a court',
        },
        r = (
          await ask(
            `https://data.gov.il/api/3/action/datastore_search?${new URLSearchParams({
              resource_id: 'f004176c-b85f-4542-8901-7b3176f9a054',
              fields: F.join(),
              limit: 100,
              q: JSON.stringify({ [F[/\p{Script=Hebrew}/u.test(q) ? 1 : 2]]: q }),
            })}`,
          )
        ).result;
      return {
        total: r.total,
        rows: r.records.map(x => ({
          name: x[F[2]] || x[F[1]],
          no: x[F[0]],
          place: x[F[5]],
          since: x[F[4]]?.split('/').reverse().join('-'),
          closed: x[F[3]] === 'פעילה' ? '' : ENDED[x[F[3]]] || x[F[3]],
          facts: { 'Hebrew name': x[F[1]]?.replaceAll('~', '"'), 'Owned by the state': x[F[6]] === 'כן' ? 'Yes' : '' },
          url: 'https://ica.justice.gov.il/GenericCorporarionInfo/SearchCorporation?unit=8',
        })),
      };
    },
  ],
  [
    'Singapore (ACRA)',
    'SG',
    async (q, ask) => {
      const r = (
        await ask(
          `https://data.gov.sg/api/action/datastore_search?${new URLSearchParams({
            resource_id: 'd_3f960c10fed6145404ca7b821f263b87',
            limit: 60,
            q: JSON.stringify({ entity_name: q }), // without the column it finds names with any one of the words
          })}`,
        )
      ).result;
      return {
        total: r.total,
        rows: r.records.map(x => ({
          name: x.entity_name,
          no: x.uen,
          place: x.reg_street_name && caps(x.reg_street_name),
          since: x.uen_issue_date,
          closed: /^registered$/i.test(x.uen_status_desc) ? '' : x.uen_status_desc,
          facts: { Form: x.entity_type_desc },
          url: 'https://www.uen.gov.sg/ueninternet/faces/pages/uenSrch.jspx',
        })),
      };
    },
  ],
  [
    'Colombia (chambers of commerce)',
    'CO',
    async (q, ask) => ({
      rows: (
        await ask(
          socrata(
            'www.datos.gov.co',
            'c82u-588k',
            'razon_social',
            'razon_social,nit,camara_comercio,fecha_matricula,estado_matricula,representante_legal',
            q,
            {
              forms: ['', ' S%A%', ' LTDA%', ' SAS%', ' E%S%P%'],
              // people trade under their own names there: only companies are asked for
              also: " AND clase_identificacion = 'NIT' AND organizacion_juridica != 'PERSONA NATURAL'",
            },
          ),
        )
      ).map(x => ({
        // "BANCOLOMBIA S.A, ADEMÁS PODRÁ GIRAR BAJO LA DENOMINACIÓN …": other names it may trade under stand in the same field
        name: x.razon_social?.replace(
          /[\s,.;]+(?:(?:adem[aá]s|tambi[eé]n|igualmente|y|la cual|quien)\s+)?(?:podr[aá]|pudiendo)\s.*$/i,
          '',
        ),
        facts: { 'Name in full': /\s(?:podr[aá]|pudiendo)\s/i.test(x.razon_social || '') ? x.razon_social : '' },
        no: x.nit,
        place: x.camara_comercio && caps(x.camara_comercio),
        since: x.fecha_matricula?.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3'),
        closed: /^activa$/i.test(x.estado_matricula) ? '' : { CANCELADA: 'yes' }[x.estado_matricula] || x.estado_matricula,
        people: x.representante_legal ? [{ label: caps(x.representante_legal), rel: 'legally represented by' }] : [],
        url: 'https://www.rues.org.co/',
      })),
    }),
  ],
  [
    'Brazil (CNPJ)',
    'BR',
    async (q, ask, known) => {
      const nos = (known ? [known] : await numbers(q, 'BR', ask)).map(x => x.replace(/\D/g, '')).filter(x => x.length === 14),
        r = await Promise.all(nos.map(no => gone(ask('https://brasilapi.com.br/api/cnpj/v1/' + no))));
      return {
        total: r.filter(Boolean).length,
        // the names of its owners and directors are in the answer as well; they are left out
        rows: r
          // people who trade under their own names
          .filter(x => x && x.codigo_natureza_juridica !== 2135 && !x.opcao_pelo_mei)
          .map(x => ({
            name: x.razao_social,
            no: x.cnpj,
            place: [
              [caps(x.descricao_tipo_de_logradouro), caps(x.logradouro), x.numero].filter(Boolean).join(' '),
              caps(x.municipio),
              x.uf,
            ]
              .filter(Boolean)
              .join(', '),
            since: x.data_inicio_atividade,
            closed: /^ativa$/i.test(x.descricao_situacao_cadastral)
              ? ''
              : { BAIXADA: 'yes', SUSPENSA: 'suspended', INAPTA: 'declared unfit', NULA: 'void' }[
                  x.descricao_situacao_cadastral
                ] || x.descricao_situacao_cadastral,
            facts: {
              'Trade name': x.nome_fantasia && caps(x.nome_fantasia),
              Business: x.cnae_fiscal_descricao,
              'Share capital': x.capital_social ? `${num(x.capital_social)} BRL` : '',
            },
            url: 'https://solucoes.receita.fazenda.gov.br/servicos/cnpjreva/cnpjreva_solicitacao.asp',
          })),
      };
    },
  ],
];
/* Legal forms that bare() leaves in, because elsewhere they may be part of a name. */
const LOCAL =
  /[\s,]+(pte\.?\s*ltd|private limited|s\.?\s?r\.?\s?o|a\.?\s?s|oü|osaühing|aktsiaselts|(oy |ab )?eesti filiaal|s\.?\s?a\.?\s?s|s\.?\s?a|ltda|e\.?\s?s\.?\s?p|singapore branch)\.?$/i;
const tidy = name => {
  let s = name.trim();
  while (LOCAL.test(s)) s = s.replace(LOCAL, '');
  return s;
};
const same = (a, b) => sameOrg(a, b) || sameOrg(tidy(a), tidy(b));
const place = cc =>
  /^US-/.test(cc)
    ? { NY: 'New York', TX: 'Texas', CO: 'Colorado', OR: 'Oregon', CT: 'Connecticut' }[cc.slice(3)]
    : regionName(cc);
const names = l => l.map(r => r[0].replace(/ \(.*/, '')).join(', ');
export const REGISTERS = { registers: names(EUROPE), states: names(STATES), overseas: names(FAR) };
const called = (x, land) => `${x.name.replace(/\s+/g, ' ').trim()} (${land}${x.no ? ' ' + x.no : ''})`;
/** Looks a company up by its exact name, legal form aside, in several registers at once. */
const search = l => async (n, t) => {
  // once the company has a number, only the register that gave it knows more, and it knows which one is meant
  const [, home, no] = /^([A-Z]{2}(?:-[A-Z]{2})?) (\S.*)$/.exec(n.facts?.['Company number'] || '') || [],
    here = l.filter(r => !home || r[1] === home),
    // a company that came from a register is called "Equinor ASA (Norway 923609016)"
    named = no ? n.label.replace(/\s*\([^()]*\)$/, '') || n.label : n.label;
  if (!here.length)
    return {
      note: `Its company number, ${home} ${no}, is from ${place(home) || home}. Registers of other places were not asked.`,
    };
  const got = here.map(() => null), // { items, note, facts, at } of each register, in the order of the list
    all = () => {
      const g = got.filter(Boolean),
        items = g.flatMap(x => x.items);
      return {
        items,
        facts: g.find(x => x.facts)?.facts,
        at: g.find(x => x.at)?.at,
        note: `${g.map(x => x.note).join(' ')} ${items.some(i => i.rel === 'may be') ? PICK : ''}`.trim(),
      };
    };
  async function one([src, cc, find]) {
    const r = await t.each(
      src,
      // one slow register must not hold up the others
      () => find(core(named), (url, o) => t.ask(src, url, { timeout: 9000, ...o }), home && no),
    );
    if (!r) return null;
    const land = place(cc),
      mine = home && r.rows.find(x => x.name && String(x.no) === no),
      fits = r.rows.filter(x => x.name && same(x.name, named)),
      open = fits.filter(x => !x.closed),
      hit = mine || (open.length === 1 ? open[0] : fits.length === 1 ? fits[0] : null),
      about = x => ({
        'Company number': x.no ? `${cc} ${x.no}` : '',
        Address: x.place,
        Registered: x.since,
        Closed: x.closed === 'yes' ? 'Yes' : x.closed,
        ...x.facts,
      });
    if (!hit)
      return {
        items: [...open, ...fits.filter(x => x.closed)]
          .slice(0, 4)
          .map(x => may('org', called(x, land), about(x), x.url, { by: src, at: x.at, noNumber: !x.no })),
        note: fits.length
          ? `${land}: ${fits.length} companies have this name.`
          : `${land}: none with exactly this name${r.total ? `, ${num(r.total)} similar` : ''}.`,
      };
    // a company of the same name in another country may be a different one, so it stands on its own
    const label = called(hit, land),
      on = mine ? undefined : { kind: 'org', label },
      items = mine ? [] : [may('org', label, about(hit), hit.url, { by: src, at: hit.at, noNumber: !hit.no })];
    const people = [...(hit.people || []), ...((hit.more && (await t.soft(src + ', people', hit.more()))) || [])];
    for (const p of people.slice(0, 15))
      items.push({
        kind: p.kind || 'person',
        label: p.label,
        rel: p.rel || `has officer (${(p.role || 'role not given').toLowerCase()})`,
        c: 3,
        on,
        by: src,
        facts: p.facts,
      });
    const w = hit.web && siteOf(hit.web);
    if (w) items.push({ kind: w[0], label: w[1], rel: 'website', c: 3, on, by: src });
    return {
      items,
      facts: mine && { 'Name in the register': hit.name, ...about(hit) },
      at: mine && hit.at,
      note: `${land}: ${mine ? 'read by its number' : 'found'}${people.length > 15 ? `, with 15 of ${people.length} officers` : ''}.`,
    };
  }
  let left = here.length;
  await Promise.all(
    here.map(async (r, k) => {
      got[k] = await one(r);
      if (--left && got[k]) t.part(all());
    }),
  );
  if (!got.some(Boolean)) throw Object.assign(new Error('None of the company registers answered.'), { failed: t.failed });
  return all();
};
export const registers = search(EUROPE),
  states = search(STATES),
  overseas = search(FAR);

/* ---- records of courts and offices ---- */
const recallDay = s => day(String(s).replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3')),
  us = d => (/^\d\d\/\d\d\/\d{4}$/.test(d || '') ? `${d.slice(6)}-${d.slice(0, 2)}-${d.slice(3, 5)}` : '');
/** A bank's name without what most banks add to theirs: "JPMorgan Chase Bank, National Association" -> "jpmorgan chase". */
const bankName = s => {
  const w = bare(s);
  return (
    w
      .replace(/\b(national association|n a|na|federal savings bank|savings bank|fsb|ssb|bank|trust|usa)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim() || w
  );
};
async function banks(n, t) {
  const name = core(n.label).replace(/["\\]/g, ''),
    r = await t.ask(
      'FDIC',
      // a single word in quotation marks is taken for a likeness there: "HSBC" finds Henderson State Bank
      `https://api.fdic.gov/banks/institutions?limit=100&sort_by=ASSET&sort_order=DESC&fields=NAME,CITY,STNAME,CERT,ACTIVE,ASSET,WEBADDR,ESTYMD,NAMEHCR,ENDEFYMD&search=${Q(`NAME:${/\s/.test(name) ? `"${name}"` : name}`)}`,
    ),
    me = bankName(n.label),
    has = mentions(name.toLowerCase()),
    // 3: the same name; 2: it goes on, as in "Barclays Bank Delaware", or it belongs to a group of this name; 1: holds the words
    near = x =>
      sameOrg(x.NAME, n.label) || bankName(x.NAME) === me
        ? 3
        : bankName(x.NAME).startsWith(me + ' ') || (x.NAMEHCR && sameOrg(x.NAMEHCR, n.label))
          ? 2
          : has(x.NAME)
            ? 1
            : 0,
    all = r.data.map(x => ({ ...x.data, fits: near(x.data) })),
    l = all.filter(x => x.fits > 1).sort((a, b) => b.ACTIVE - a.ACTIVE || b.fits - a.fits || (b.ASSET || 0) - (a.ASSET || 0)),
    open = l.filter(x => x.ACTIVE).length,
    shown = open ? Math.min(open, 4) : 2, // closed ones only when there is no other
    words = all.filter(x => x.fits === 1).length;
  return {
    items: l.slice(0, shown).map(x =>
      may(
        'org',
        `${x.NAME} (US bank ${x.CERT})`,
        {
          'FDIC number': String(x.CERT),
          Seat: line(x.CITY, x.STNAME),
          Founded: us(x.ESTYMD),
          Closed: x.ACTIVE ? '' : us(x.ENDEFYMD) || 'Yes',
          'Total assets': x.ASSET ? usd(x.ASSET * 1e3) : '',
          'Owned by': x.NAMEHCR && caps(x.NAMEHCR),
          Website: x.WEBADDR,
        },
        'https://banks.data.fdic.gov/bankfind-suite/bankfind/details/' + x.CERT,
        { by: 'FDIC', ...(x.fits === 3 ? {} : { rel: 'may own' }) },
      ),
    ),
    note: [
      l.length
        ? `${open ? plural(open, 'insured US bank') : 'No insured US bank that is still open'} of this name or group${open > shown ? `, the ${shown} largest shown` : ''}${l.length > open ? `; ${num(l.length - open)} ${open ? 'more ' : ''}closed or merged${open ? '' : ', the largest shown'}` : ''}.`
        : 'No insured US bank of this name.',
      words
        ? `${words >= 99 ? 'At least ' : ''}${plural(words, 'other bank has', 'other banks have')} these words in the name.`
        : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
}
async function recalls(n, t) {
  const q = Q(`recalling_firm:"${core(n.label).replace(/["\\]/g, '')}"`),
    has = mentions(core(n.label)),
    all = await Promise.all(
      ['drug', 'device', 'food'].map(async k => {
        const r = await t.soft(
          `openFDA (${k})`,
          t.or404(t.ask('openFDA', `https://api.fda.gov/${k}/enforcement.json?limit=5&sort=report_date:desc&search=${q}`)),
          false,
        );
        return r === false ? null : (r?.results || []).map(x => [x, r.meta.results.total]);
      }),
    ),
    l = all.flatMap(x => x || []).filter(([x]) => has(x.recalling_firm)),
    total = all.reduce((s, x) => s + (x?.[0]?.[1] || 0), 0);
  if (all.every(x => !x)) return null; // nothing answered, which is told as such
  l.sort((a, b) => String(b[0].report_date).localeCompare(a[0].report_date));
  return {
    items: l.slice(0, 5).map(([x]) => ({
      kind: 'event',
      label: `Recall ${x.recall_number}: ${short(x.product_description, 90)}`,
      rel: 'recalled',
      c: sameOrg(x.recalling_firm, n.label) ? 3 : 1,
      by: 'openFDA',
      facts: {
        Company: x.recalling_firm,
        Reason: short(x.reason_for_recall, 300),
        Class:
          {
            'Class I': 'I, may cause serious harm or death',
            'Class II': 'II, may cause passing harm',
            'Class III': 'III, harm is unlikely',
          }[x.classification] || x.classification,
        Reported: recallDay(x.report_date),
        State: x.status,
        Sold: short(x.distribution_pattern, 160),
      },
      url: 'https://www.accessdata.fda.gov/scripts/ires/index.cfm',
    })),
    note: l.length
      ? `${plural(total, 'recall')} of medicine, medical devices or food in the US by companies with this name${l.length > 5 || total > 5 ? ', the newest 5 shown' : ''}.`
      : 'No recall of medicine, medical devices or food in the US.',
  };
}
async function pollution(n, t) {
  const name = core(n.label),
    r = (
      await t.ask(
        'EPA ECHO',
        'https://echodata.epa.gov/echo/echo_rest_services.get_facilities?output=JSON&responseset=1&p_fn=' + Q(name),
      )
    ).Results;
  if (r.Error) throw new Error(r.Error.ErrorMessage || 'The register gave no usable answer');
  const sites = +r.QueryRows;
  return {
    facts: sites
      ? {
          'US sites under environmental law': `${num(sites)} with “${name}” in the name`,
          'Of these, sites that broke rules, 3 years': num(+r.V3Rows || 0),
          'Fines of these sites, 5 years': /[1-9]/.test(r.TotalPenalties) ? r.TotalPenalties : 'None',
        }
      : {},
    note: sites
      ? 'EPA counts every site whose name holds these words, so some may belong to others.'
      : 'No US site under environmental law has this name.',
  };
}
async function rulings(n, t) {
  const name = core(n.label).replace(/"/g, ''),
    x = new DOMParser().parseFromString(
      await t.ask('Find Case Law', `https://caselaw.nationalarchives.gov.uk/atom.xml?per_page=20&party=${Q(`"${name}"`)}`, {
        as: 'text',
      }),
      'text/xml',
    ),
    has = mentions(name),
    of = (e, k) => e.getElementsByTagName(k)[0]?.textContent.trim() || '',
    l = [...x.getElementsByTagName('entry')].filter(e => has(plain(of(e, 'title')))),
    last = +/[?&]page=(\d+)/.exec(x.querySelector('feed > link[rel="last"]')?.getAttribute('href') || '')?.[1] || 1;
  if (!x.querySelector('feed')) throw new Error('No usable answer');
  return {
    items: l.slice(0, 5).map(e => ({
      kind: 'document',
      label: plain(of(e, 'title')),
      rel: 'party in the ruling',
      c: 2,
      by: 'Find Case Law',
      facts: { Court: of(e, 'name'), Published: day(of(e, 'published')) },
      url: e.querySelector('link[rel="alternate"]:not([type])')?.getAttribute('href'),
    })),
    note: l.length
      ? `UK court rulings with this name among the parties: ${last > 1 ? 'more than 20' : l.length}${l.length > 5 ? ', the newest 5 shown' : ''}.`
      : 'No UK court ruling names it as a party.',
  };
}
/** What US offices and UK courts have on a company. Each source stands for itself. */
export async function records(n, t) {
  const offices = [
      ['FDIC', banks],
      ['openFDA', recalls],
      ['EPA ECHO', pollution],
      ['Find Case Law (UK)', rulings],
    ],
    got = offices.map(() => null),
    all = () => ({
      facts: Object.assign({}, ...got.map(x => x?.facts)),
      // each fact carries the name of the office that says it
      from: Object.assign({}, ...got.map((x, k) => Object.fromEntries(Object.keys(x?.facts || {}).map(f => [f, offices[k][0]])))),
      items: got.flatMap(x => x?.items || []),
      note: got
        .map(x => x?.note)
        .filter(Boolean)
        .join(' '),
    });
  let left = offices.length;
  await Promise.all(
    offices.map(async ([src, f], k) => {
      got[k] = await t.each(src, () => f(n, t));
      if (--left && got[k]) t.part(all());
    }),
  );
  if (!got.some(Boolean)) throw Object.assign(new Error('None of the offices answered.'), { failed: t.failed });
  return all();
}
