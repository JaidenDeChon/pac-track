/**
 * Reading a search query and labeling search results. Shared by the server
 * routes (server/api/search.get.ts, server/api/place.get.ts) and the UI.
 */

export interface EmptyQuery { kind: 'empty' }
export interface ZipQuery { kind: 'zip', zip: string }
export interface AddressQuery { kind: 'address', address: string }
export interface TextQuery {
  kind: 'text'
  text: string
  /** A bill type and number typed as one, e.g. 'hr' and 2 for "H.R. 2". */
  billType: string | null
  billNumber: number | null
  /** An FEC committee or candidate ID, or a Bioguide ID, typed as is. */
  id: string | null
}
export type ParsedQuery = EmptyQuery | ZipQuery | AddressQuery | TextQuery

/** Bill types the search recognizes when typed with a number, e.g. "H.R. 2" or "hb2417". */
const BILL_TYPES = new Set([
  'hr', 's', 'hres', 'sres', 'hjres', 'sjres', 'hconres', 'sconres',
  'hb', 'sb', 'hcr', 'scr', 'hjr', 'sjr', 'hm', 'sm'
])

export const MAX_QUERY_LENGTH = 200

/**
 * What a reader typed: a 5-digit ZIP code (ZIP+4 is cut to 5), a street
 * address (a house number and at least two more words), or text, which may
 * also be a bill number or an outside ID.
 */
export function parseQuery(raw: string | null | undefined): ParsedQuery {
  const q = (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY_LENGTH)
  if (!q) return { kind: 'empty' }

  const zip = /^(\d{5})(?:-\d{4})?$/.exec(q)
  if (zip) return { kind: 'zip', zip: zip[1]! }

  if (/^\d+[a-z]?(?:-\d+)? [a-z0-9.#'-]+(?: \S+)+$/i.test(q)) return { kind: 'address', address: q }

  let billType: string | null = null
  let billNumber: number | null = null
  const bill = /^([a-z][a-z. ]{0,12}?)\.? ?(\d{1,5})$/i.exec(q)
  if (bill) {
    const type = bill[1]!.toLowerCase().replace(/[^a-z]/g, '')
    if (BILL_TYPES.has(type)) {
      billType = type
      billNumber = Number(bill[2])
    }
  }

  // FEC committee (C00558627) or candidate (S4AZ00139) ID, or a Bioguide ID (G000574).
  const id = /^(C\d{8}|[HSP]\d[A-Z]{2}\d{5}|[A-Z]\d{6})$/i.test(q) ? q.toUpperCase() : null

  return { kind: 'text', text: q, billType, billNumber, id }
}

// Labels -------------------------------------------------------------------------

export const STATE_NAMES: Readonly<Record<string, string>> = {
  al: 'Alabama', ak: 'Alaska', az: 'Arizona', ar: 'Arkansas', ca: 'California', co: 'Colorado',
  ct: 'Connecticut', de: 'Delaware', dc: 'District of Columbia', fl: 'Florida', ga: 'Georgia',
  hi: 'Hawaii', id: 'Idaho', il: 'Illinois', in: 'Indiana', ia: 'Iowa', ks: 'Kansas', ky: 'Kentucky',
  la: 'Louisiana', me: 'Maine', md: 'Maryland', ma: 'Massachusetts', mi: 'Michigan', mn: 'Minnesota',
  ms: 'Mississippi', mo: 'Missouri', mt: 'Montana', ne: 'Nebraska', nv: 'Nevada', nh: 'New Hampshire',
  nj: 'New Jersey', nm: 'New Mexico', ny: 'New York', nc: 'North Carolina', nd: 'North Dakota',
  oh: 'Ohio', ok: 'Oklahoma', or: 'Oregon', pa: 'Pennsylvania', ri: 'Rhode Island',
  sc: 'South Carolina', sd: 'South Dakota', tn: 'Tennessee', tx: 'Texas', ut: 'Utah', vt: 'Vermont',
  va: 'Virginia', wa: 'Washington', wv: 'West Virginia', wi: 'Wisconsin', wy: 'Wyoming',
  as: 'American Samoa', gu: 'Guam', mp: 'Northern Mariana Islands', pr: 'Puerto Rico', vi: 'U.S. Virgin Islands'
}

/** "AZ-07", "AZ at-large" or "AZ" (no district). */
export function seatLabel(state: string | null, district: string | null): string {
  const st = (state ?? '').toUpperCase()
  if (!district) return st
  return district === 'at-large' ? `${st} at-large` : `${st}-${district}`
}

/** "U.S. House · AZ-07", "U.S. Senate · AZ", or for a state legislature "State House · AZ-12". */
export function officeLabel(o: { jurisdiction?: string | null, chamber: 'lower' | 'upper' | null, state: string | null, district: string | null }): string {
  const federal = !o.jurisdiction || o.jurisdiction === 'us'
  if (!o.chamber) return seatLabel(o.state, o.district)
  const body = o.chamber === 'upper' ? (federal ? 'U.S. Senate' : 'State Senate') : (federal ? 'U.S. House' : 'State House')
  return `${body} · ${seatLabel(o.state, o.chamber === 'upper' ? null : o.district)}`
}

/** The line under a person in search results. */
export function personMeta(p: { status: 'office' | 'candidate' | 'former', jurisdiction: string | null, chamber: 'lower' | 'upper' | null, state: string | null, district: string | null, race_year: number | null }): string {
  const office = p.chamber ? officeLabel(p) : ''
  if (p.status === 'candidate') return [`${p.race_year ?? ''} candidate`.trim(), office].filter(Boolean).join(' · ')
  if (p.status === 'former') return office ? `Former · ${office}` : 'Former'
  return office
}

const PARTY_NAMES: Readonly<Record<string, string>> = {
  DEM: 'Democratic', REP: 'Republican', IND: 'Independent', LIB: 'Libertarian', GRE: 'Green'
}

/** Party chip parts. Only Democratic and Republican get a party color; every other party is neutral. */
export function partyChip(code: string | null): { letter: string, name: string, cls: 'p-dem' | 'p-rep' | 'p-oth' } {
  const c = (code ?? '').toUpperCase()
  return {
    letter: c ? c[0]! : '?',
    name: PARTY_NAMES[c] ?? (c || 'No party listed'),
    cls: c === 'DEM' ? 'p-dem' : c === 'REP' ? 'p-rep' : 'p-oth'
  }
}

/** Initials for a person or group without a photo or logo: "Ruben Gallego" -> "RG". */
export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(' ').filter(Boolean)
  if (!words.length) return '?'
  const pick = words.length === 1 ? [words[0]!] : [words[0]!, words[words.length - 1]!]
  return pick.map(w => w[0]!.toUpperCase()).join('')
}

/** FEC committee type and designation, in a few words. */
export function committeeKind(c: { committee_type: string | null, designation: string | null, jurisdiction: string, state: string | null }): string {
  if (c.jurisdiction !== 'us') return `${STATE_NAMES[c.jurisdiction] ?? c.jurisdiction.toUpperCase()} committee`
  if (c.designation === 'D') return 'Leadership PAC'
  switch (c.committee_type) {
    case 'H': case 'S': case 'P': return 'Candidate committee'
    case 'O': return 'Super PAC'
    case 'V': case 'W': return 'Hybrid PAC'
    case 'N': case 'Q': return 'PAC'
    case 'X': case 'Y': case 'Z': return 'Party committee'
    default: return 'Committee'
  }
}

const BILL_PREFIX: Readonly<Record<string, string>> = {
  hr: 'H.R.', s: 'S.', hres: 'H.Res.', sres: 'S.Res.', hjres: 'H.J.Res.', sjres: 'S.J.Res.',
  hconres: 'H.Con.Res.', sconres: 'S.Con.Res.'
}

/** "H.R. 2" for a federal bill, "HB 2417" for a state bill. */
export function billCode(b: { jurisdiction: string, bill_type: string, number: number }): string {
  const prefix = b.jurisdiction === 'us' ? (BILL_PREFIX[b.bill_type] ?? b.bill_type.toUpperCase()) : b.bill_type.toUpperCase()
  return `${prefix} ${b.number}`
}

/** 1 -> "1st", 119 -> "119th". */
export function ordinal(n: number): string {
  const tens = n % 100
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${suffix}`
}

/** "119th Congress" or "Arizona 2026". */
export function billSession(b: { jurisdiction: string, session: string }): string {
  if (b.jurisdiction === 'us') return /^\d+$/.test(b.session) ? `${ordinal(Number(b.session))} Congress` : b.session
  return `${STATE_NAMES[b.jurisdiction] ?? b.jurisdiction.toUpperCase()} ${b.session}`
}

// Links --------------------------------------------------------------------------

const seg = (s: string) => encodeURIComponent(s)

export const personHref = (slug: string) => `/officials/${seg(slug)}`
export const donorHref = (slug: string) => `/donors/${seg(slug)}`
export function billHref(b: { jurisdiction: string, session: string, slug: string }): string {
  return b.jurisdiction === 'us'
    ? `/bills/${seg(b.session)}/${seg(b.slug)}`
    : `/bills/${seg(b.jurisdiction)}/${seg(b.session)}/${seg(b.slug)}`
}
export const raceHref = (r: { state: string, office_slug: string, year: number }) =>
  `/races/${seg(r.state)}/${seg(r.office_slug)}/${r.year}`

/** "U.S. House · AZ-07 · 2026", plus "special" for a special election. */
export function raceLabel(r: { chamber: 'lower' | 'upper', state: string, district: string | null, year: number, election_type: string }): string {
  const parts = [officeLabel({ chamber: r.chamber, state: r.state, district: r.district }), String(r.year)]
  if (r.election_type !== 'general') parts.push(r.election_type)
  return parts.join(' · ')
}
