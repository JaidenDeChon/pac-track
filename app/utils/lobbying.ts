import type { LobbyAmount, LobbyPeriod, LobbyQuarter } from '#shared/types/lobbying'
import type { Stamp } from '~/components/StampInfo.vue'
import { formatStamp, formatUsd } from './format'
import { titleCaseName } from './record'

/*
 * Labels and links for the lobbying pages. Amounts always belong to a whole report: nothing here
 * splits one by issue, bill or office.
 */

/** LDA general issue area codes: a short label for lists, and lda.gov's own name. */
export const LDA_ISSUE_AREAS: Record<string, { label: string, name: string }> = {
  ACC: { label: 'Accounting', name: 'Accounting' },
  ADV: { label: 'Advertising', name: 'Advertising' },
  AER: { label: 'Aerospace', name: 'Aerospace' },
  AGR: { label: 'Agriculture', name: 'Agriculture' },
  ALC: { label: 'Alcohol and drugs', name: 'Alcohol and Drug Abuse' },
  ANI: { label: 'Animals', name: 'Animals' },
  APP: { label: 'Apparel', name: 'Apparel/Clothing Industry/Textiles' },
  ART: { label: 'Arts', name: 'Arts/Entertainment' },
  AUT: { label: 'Automotive', name: 'Automotive Industry' },
  AVI: { label: 'Aviation', name: 'Aviation/Airlines/Airports' },
  BAN: { label: 'Banking', name: 'Banking' },
  BEV: { label: 'Beverages', name: 'Beverage Industry' },
  BNK: { label: 'Bankruptcy', name: 'Bankruptcy' },
  BUD: { label: 'Budget', name: 'Budget/Appropriations' },
  CAW: { label: 'Clean air and water', name: 'Clean Air and Water (quality)' },
  CDT: { label: 'Commodities', name: 'Commodities (big ticket)' },
  CHM: { label: 'Chemicals', name: 'Chemicals/Chemical Industry' },
  CIV: { label: 'Civil rights', name: 'Civil Rights/Civil Liberties' },
  COM: { label: 'Communications', name: 'Communications/Broadcasting/Radio/TV' },
  CON: { label: 'Constitution', name: 'Constitution' },
  CPI: { label: 'Computers', name: 'Computer Industry' },
  CPT: { label: 'Copyright and patents', name: 'Copyright/Patent/Trademark' },
  CSP: { label: 'Consumer issues', name: 'Consumer Issues/Safety/Products' },
  DEF: { label: 'Defense', name: 'Defense' },
  DIS: { label: 'Disasters', name: 'Disaster Planning/Emergencies' },
  DOC: { label: 'District of Columbia', name: 'District of Columbia' },
  ECN: { label: 'Economy', name: 'Economics/Economic Development' },
  EDU: { label: 'Education', name: 'Education' },
  ENG: { label: 'Energy', name: 'Energy/Nuclear' },
  ENV: { label: 'Environment', name: 'Environment/Superfund' },
  FAM: { label: 'Family issues', name: 'Family issues/Abortion/Adoption' },
  FIN: { label: 'Finance', name: 'Financial Institutions/Investments/Securities' },
  FIR: { label: 'Firearms', name: 'Firearms/Guns/Ammunition' },
  FOO: { label: 'Food', name: 'Food Industry (safety, labeling, etc.)' },
  FOR: { label: 'Foreign relations', name: 'Foreign Relations' },
  FUE: { label: 'Fuel, gas and oil', name: 'Fuel/Gas/Oil' },
  GAM: { label: 'Gaming', name: 'Gaming/Gambling/Casino' },
  GOV: { label: 'Government', name: 'Government Issues' },
  HCR: { label: 'Health', name: 'Health Issues' },
  HOM: { label: 'Homeland security', name: 'Homeland Security' },
  HOU: { label: 'Housing', name: 'Housing' },
  IMM: { label: 'Immigration', name: 'Immigration' },
  IND: { label: 'Native American affairs', name: 'Indian/Native American Affairs' },
  INS: { label: 'Insurance', name: 'Insurance' },
  INT: { label: 'Intelligence', name: 'Intelligence' },
  LAW: { label: 'Law enforcement', name: 'Law Enforcement/Crime/Criminal Justice' },
  LBR: { label: 'Labor', name: 'Labor Issues/Antitrust/Workplace' },
  MAN: { label: 'Manufacturing', name: 'Manufacturing' },
  MAR: { label: 'Maritime', name: 'Marine/Maritime/Boating/Fisheries' },
  MED: { label: 'Medical research', name: 'Medical/Disease Research/Clinical Labs' },
  MIA: { label: 'Media', name: 'Media (information/publishing)' },
  MMM: { label: 'Medicare and Medicaid', name: 'Medicare/Medicaid' },
  MON: { label: 'Money', name: 'Minting/Money/Gold Standard' },
  NAT: { label: 'Natural resources', name: 'Natural Resources' },
  PHA: { label: 'Pharmacy', name: 'Pharmacy' },
  POS: { label: 'Postal', name: 'Postal' },
  REL: { label: 'Religion', name: 'Religion' },
  RES: { label: 'Real estate and land', name: 'Real Estate/Land Use/Conservation' },
  RET: { label: 'Retirement', name: 'Retirement' },
  ROD: { label: 'Roads', name: 'Roads/Highway' },
  RRR: { label: 'Railroads', name: 'Railroads' },
  SCI: { label: 'Science and technology', name: 'Science/Technology' },
  SMB: { label: 'Small business', name: 'Small Business' },
  SPO: { label: 'Sports', name: 'Sports/Athletics' },
  TAR: { label: 'Tariffs', name: 'Tariff (miscellaneous tariff bills)' },
  TAX: { label: 'Taxes', name: 'Taxation/Internal Revenue Code' },
  TEC: { label: 'Telecommunications', name: 'Telecommunications' },
  TOB: { label: 'Tobacco', name: 'Tobacco' },
  TOR: { label: 'Torts', name: 'Torts' },
  TOU: { label: 'Travel', name: 'Travel/Tourism' },
  TRA: { label: 'Transportation', name: 'Transportation' },
  TRD: { label: 'Trade', name: 'Trade (domestic/foreign)' },
  TRU: { label: 'Trucking and shipping', name: 'Trucking/Shipping' },
  UNM: { label: 'Unemployment', name: 'Unemployment' },
  URB: { label: 'Urban development', name: 'Urban Development/Municipalities' },
  UTI: { label: 'Utilities', name: 'Utilities' },
  VET: { label: 'Veterans', name: 'Veterans' },
  WAS: { label: 'Waste', name: 'Waste (hazardous/solid/interstate/nuclear)' },
  WEL: { label: 'Welfare', name: 'Welfare' }
}
export const issueAreaLabel = (code: string) => LDA_ISSUE_AREAS[code]?.label ?? code
export const issueAreaName = (code: string) => LDA_ISSUE_AREAS[code]?.name ?? code

const ORDINALS = ['1st', '2nd', '3rd', '4th']
const QUARTER_MONTHS = ['January to March', 'April to June', 'July to September', 'October to December']

/** "3rd quarter 2026" */
export const quarterName = (p: Pick<LobbyPeriod, 'year' | 'quarter'>) => `${ORDINALS[p.quarter - 1]} quarter ${p.year}`
/** "Q3 2026" */
export const quarterShort = (p: Pick<LobbyPeriod, 'year' | 'quarter'>) => `Q${p.quarter} ${p.year}`
/** "July to September 2026" */
export const quarterMonths = (p: Pick<LobbyPeriod, 'year' | 'quarter'>) => `${QUARTER_MONTHS[p.quarter - 1]} ${p.year}`

/** An LDA filing type in words: "Q3 report", "Q3 amendment", "Q2 termination", "Registration". */
export function lobbyFilingLabel(code: string): string {
  if (code === 'RR') return 'Registration'
  if (code === 'RA') return 'Registration amendment'
  const m = /^(?:Q([1-4])|([1-4])([AT@]))(Y?)$/.exec(code)
  if (!m) return code
  const kind = m[1] ? 'report' : ({ 'A': 'amendment', 'T': 'termination', '@': 'termination amendment' } as Record<string, string>)[m[3]!]
  return `Q${m[1] ?? m[2]} ${kind}${m[4] ? ', no activity' : ''}`
}

export const ldaFilingUrl = (uuid: string) => `https://lda.gov/filings/public/filing/${uuid}/print/`
export const lobbySource = (uuid: string) => `LDA filing ${uuid}`

/** The stamp of one amount; more than one report names the newest and says how many. */
export function amountStamp(a: LobbyAmount, label?: string): Stamp {
  return { label, asOf: a.as_of, source: a.reports > 1 ? `${a.reports} LDA filings, newest ${a.filing_uuid}` : lobbySource(a.filing_uuid) }
}
export const amountStampText = (a: LobbyAmount) => formatStamp(a.as_of, amountStamp(a).source!)

/** Amount text; a report can leave the amount out when it is under $5,000. */
export const NO_AMOUNT = 'No amount given'
export const NO_AMOUNT_NOTE = 'A filer checks a box in place of an amount when it is under $5,000. Some reports leave the amount blank.'
export const lobbyAmountText = (amount: number | null) => (amount === null ? NO_AMOUNT : formatUsd(amount))

/** Names come in capitals: "SHANNON MCGAHN" gives "Shannon McGahn". */
export const lobbyistName = (name: string) => titleCaseName(name).replace(/\bMc([a-z])/g, (_m, c: string) => `Mc${c.toUpperCase()}`)

/** Short first words that are words, not initials. */
const SHORT_WORDS = ['THE', 'AD', 'AIR', 'ALL', 'ART', 'BAY', 'BIG', 'CAR', 'GAS', 'KEY', 'LAW', 'MY', 'NEW', 'OAK', 'OFF', 'OIL', 'OLD', 'ONE', 'OUR', 'RED', 'SEA', 'SKY', 'SUN', 'TAX', 'TOP', 'TWO', 'WE']

/** A firm's or client's name: as lobbyistName, with initials at the start kept ("ACG ADVOCACY" gives "ACG Advocacy"). */
export function filerName(name: string): string {
  const first = /^[A-Z]{2,3}(?= )/.exec(name)?.[0]
  const out = lobbyistName(name).replace(/\.Com\b/, '.com')
  return first && name === name.toUpperCase() && !SHORT_WORDS.includes(first) ? first + out.slice(first.length) : out
}

const WITH_THE = ['Treasury', 'Interior', 'Army']

/** An office in running order: "Treasury, Dept of" gives "Department of the Treasury". */
export function officeName(name: string): string {
  if (name === name.toUpperCase()) return titleCaseName(name)
  const m = /^(.+), Dept of(?: \((.+)\))?$/.exec(name)
  const out = m
    ? `Department of ${WITH_THE.includes(m[1]!) ? 'the ' : ''}${m[1]}${m[2] && !/^[A-Z]+$/.test(m[2]) && m[2] !== 'Other' ? ` (${m[2]})` : ''}`
    : name.replace(/ \([A-Za-z]+\)$/, '')
  return out.replace(/\bNatl\b/, 'National').replace(/ & /g, ' and ')
}

const FIRST_CONGRESS_YEAR = 1789
const YEARS_PER_CONGRESS = 2
export const congressOf = (year: number) => Math.floor((year - FIRST_CONGRESS_YEAR) / YEARS_PER_CONGRESS) + 1

/** A bill named on a report, as readers write it, with its page on congress.gov. */
export function billLink(key: string, year: number): { label: string, url: string } {
  const [, kind, number] = /^(S|H\.R)\.(\d+)$/.exec(key) ?? []
  const house = kind === 'H.R'
  return {
    label: `${house ? 'H.R.' : 'S.'} ${number}`,
    url: `https://www.congress.gov/bill/${congressOf(year)}th-congress/${house ? 'house' : 'senate'}-bill/${number}`
  }
}

/** LD-203 item types, each kept as its own total. */
export const LD203_TYPES: Record<string, { label: string, note: string }> = {
  feca: { label: 'Campaign contributions', note: 'Contributions to federal candidates, leadership PACs and party committees. The recipients also report these to the FEC, so they appear in PAC figures elsewhere on this site and are never added to them.' },
  he: { label: 'Honorary expenses', note: 'Payments for an event to honor or recognize a covered official, or to an entity named for, established by or controlled by one.' },
  me: { label: 'Meeting expenses', note: 'Payments for a meeting, retreat or conference held by or in the name of a covered official.' },
  ple: { label: 'Presidential library', note: 'Payments to a presidential library foundation.' },
  pic: { label: 'Inaugural committee', note: 'Payments to a presidential inaugural committee.' }
}

export interface QuarterBar {
  key: string
  label: string
  /** Null when no report gives an amount. */
  value: number | null
  reports: number
  as_of: string | null
  filing: string | null
}

/** One kind of amount by quarter, with a bar for every quarter from the first on file to the last. */
export function quarterBars(quarters: LobbyQuarter[], kind: 'own' | 'firms_paid'): QuarterBar[] {
  const first = quarters[0]
  const last = quarters.at(-1)
  if (!first || !last) return []
  const out: QuarterBar[] = []
  let p: LobbyPeriod = first
  while (p.year < last.year || (p.year === last.year && p.quarter <= last.quarter)) {
    const a = quarters.find(q => q.key === p.key)?.[kind] ?? null
    out.push({ key: p.key, label: quarterShort(p), value: a?.amount ?? null, reports: a?.reports ?? 0, as_of: a?.as_of ?? null, filing: a?.filing_uuid ?? null })
    p = p.quarter === ORDINALS.length ? { key: `${p.year + 1}-q1`, year: p.year + 1, quarter: 1 } : { key: `${p.year}-q${p.quarter + 1}`, year: p.year, quarter: p.quarter + 1 }
  }
  return out
}
