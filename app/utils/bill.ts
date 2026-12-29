import type { BillChamber, BillPage, LobbyingVersion, RollCall, VotePosition } from '#shared/types/bill'
import type { TimelineEvent, TimelinePhase } from './timeline'
import { formatDate } from './format'

/** "Senate" or "House" for a federal roll call; state chambers name their own later. */
export function chamberName(chamber: BillChamber, jurisdiction = 'us'): string {
  if (jurisdiction !== 'us') return chamber === 'upper' ? 'Senate' : 'House'
  return chamber === 'upper' ? 'Senate' : 'House'
}

/** "Senate bill · 119th Congress" */
export function billEyebrow(bill: Pick<BillPage, 'bill_type' | 'congress' | 'jurisdiction'>): string {
  const kinds: Record<string, string> = {
    s: 'Senate bill', hr: 'House bill', sres: 'Senate resolution', hres: 'House resolution',
    sjres: 'Senate joint resolution', hjres: 'House joint resolution', sconres: 'Senate concurrent resolution', hconres: 'House concurrent resolution'
  }
  return `${kinds[bill.bill_type] ?? 'Bill'} · ${ordinal(bill.congress)} Congress`
}

export function ordinal(n: number): string {
  const v = n % 100
  const suffix = v >= 11 && v <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${suffix}`
}

export const STATUS_LABEL: Record<BillPage['status'], string> = {
  introduced: 'Introduced',
  passed_one: 'Passed one chamber',
  passed_both: 'Passed both chambers',
  enacted: 'Became law',
  vetoed: 'Vetoed',
  failed: 'Failed'
}

export const POSITION_LABEL: Record<VotePosition, string> = {
  yea: 'Yea',
  nay: 'Nay',
  present: 'Present',
  not_voting: 'Not voting'
}

/** Chart colors for vote positions. Never party or status colors (DESIGN.md, Color roles). */
export const POSITION_COLOR: Record<VotePosition, string> = {
  yea: 'var(--pt-chart-1)',
  nay: 'var(--pt-chart-2)',
  present: 'var(--pt-chart-4)',
  not_voting: 'transparent'
}

export const POSITIONS: VotePosition[] = ['yea', 'nay', 'present', 'not_voting']

/** "Senate roll call 318, Jun 17, 2025" */
export function rollCallLabel(rc: RollCall): string {
  return `${chamberName(rc.chamber)} roll call ${rc.roll_number}, ${formatDate(rc.voted_on)}`
}

/** Stamp source for a roll call, e.g. "Senate vote 119-1-318" or "House roll call 2025-200". */
export function rollCallSource(rc: Pick<RollCall, 'chamber' | 'session' | 'roll_number' | 'voted_on'>): string {
  return rc.chamber === 'upper' ? `Senate vote ${rc.session}-${rc.roll_number}` : `House roll call ${rc.voted_on.slice(0, 4)}-${rc.roll_number}`
}

/** Short tally: "68–30". */
export function tally(rc: Pick<RollCall, 'yea' | 'nay'>): string {
  return `${rc.yea}–${rc.nay}`
}

/** "Q3 2025" */
export function quarterLabel(year: number, quarter: number): string {
  return `Q${quarter} ${year}`
}

/** LDA filing type in words: Q2 report, Q2 amendment, Q3 termination, registration. */
export function ldaTypeLabel(code: string): string {
  if (code === 'RR') return 'Registration'
  if (code === 'RA') return 'Registration amendment'
  const m = /^([1-4])([ATY]?)$|^Q([1-4])$/.exec(code)
  if (!m) return code
  const q = m[1] ?? m[3]
  if (m[2] === 'A') return `Q${q} amendment`
  if (m[2] === 'T') return `Q${q} termination`
  return `Q${q} report`
}

/** Days between two ISO dates (b minus a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
}

/** LDA general issue area codes used on bill pages. */
export const LDA_ISSUES: Record<string, string> = {
  BAN: 'Banking',
  FIN: 'Financial institutions, investments, securities',
  CDT: 'Commodities',
  SCI: 'Science and technology',
  TAX: 'Taxation',
  CPI: 'Computer industry',
  CPT: 'Copyright, patent, trademark'
}

/* ------------------------------------------------------------- timeline -- */

export interface BillTimelineEvent extends TimelineEvent {
  rollNumber: number | null
  rollCallKey: string | null
}

const PHASE_LABEL: Record<string, string> = { upper: 'In the Senate', lower: 'In the House', law: 'Becoming law' }

/**
 * The bill's steps as timeline events, with phases taken from the steps themselves: each run of
 * steps in one chamber is a phase, and signing is the last. Built from stored actions only, so a
 * rebuilt list of actions rebuilds the timeline with no change here.
 */
export function billTimeline(bill: Pick<BillPage, 'actions'>): { events: BillTimelineEvent[], phases: TimelinePhase[] } {
  const actions = [...bill.actions].sort((a, b) => a.on.localeCompare(b.on))
  const events: BillTimelineEvent[] = actions.map(a => ({
    date: a.on,
    title: a.label,
    category: a.kind === 'law' ? 'President' : a.chamber ? chamberName(a.chamber) : undefined,
    significance: a.kind === 'introduced' || a.kind === 'passed' || a.kind === 'law' ? 'major' : a.kind === 'vote' ? 'notable' : 'minor',
    rollNumber: a.roll_number,
    rollCallKey: a.roll_call_key
  }))
  const phases: TimelinePhase[] = []
  for (const a of actions) {
    const key = a.kind === 'law' ? 'law' : a.chamber ?? 'other'
    const last = phases.at(-1)
    if (last && last.id.startsWith(`${key}-`)) last.to = a.on
    else {
      if (last && !last.to) last.to = last.from
      phases.push({ id: `${key}-${phases.length + 1}`, label: PHASE_LABEL[key] ?? 'Other steps', from: a.on, to: a.on })
    }
  }
  return { events, phases }
}

/* ------------------------------------------------------------- lobbying -- */

export const LOBBYING_TABS: { key: LobbyingVersion, label: string, note: string }[] = [
  { key: 'current', label: 'This bill', note: 'Filings that name this bill\'s number, before it became law.' },
  { key: 'earlier', label: 'Earlier versions', note: 'Filings that name only an earlier bill under the same name, or that cover a period that ended before this bill was introduced.' },
  { key: 'after', label: 'After it became law', note: 'Filings for periods after the bill became law, or that name the law, carrying it out or rulemaking under it.' }
]

/** One block of an official summary, as plain text. */
export type SummaryBlock
  = | { kind: 'heading', text: string }
    | { kind: 'paragraph', text: string }
    | { kind: 'list', items: string[] }

const HTML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ' }

/** Strips tags and decodes entities, collapsing whitespace. */
function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
      if (code[0] === '#') {
        const value = code[1]?.toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1))
        return Number.isFinite(value) ? String.fromCodePoint(value) : match
      }
      return HTML_ENTITIES[code.toLowerCase()] ?? match
    })
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Reads a CRS summary as Congress.gov publishes it (paragraphs, lists, a bold title line) into
 * text blocks, so the page never renders the source's HTML. Anything else is kept as its text.
 */
export function parseSummaryHtml(html: string): SummaryBlock[] {
  const blocks: SummaryBlock[] = []
  const pattern = /<(p|ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/gi
  for (const [, tag, inner = ''] of html.matchAll(pattern)) {
    if (tag?.toLowerCase() === 'p') {
      const text = plainText(inner)
      if (!text) continue
      const heading = /^\s*<(strong|b)\b[^>]*>[\s\S]*<\/\1>\s*$/i.test(inner)
      blocks.push({ kind: heading ? 'heading' : 'paragraph', text })
    } else {
      const items = [...inner.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(m => plainText(m[1] ?? '')).filter(Boolean)
      if (items.length) blocks.push({ kind: 'list', items })
    }
  }
  if (!blocks.length) {
    const text = plainText(html)
    if (text) blocks.push({ kind: 'paragraph', text })
  }
  return blocks
}

/** CRS summaries open with an overview, then go section by section from "(Sec. 2)". */
const SECTION_START = /^\(Sec\. \d+\)/
/** Blocks shown before "Show the full summary" when a summary has no section-by-section part. */
export const SUMMARY_PREVIEW_BLOCKS = 3

/** Splits a summary into the overview shown first and the rest behind a toggle. */
export function splitSummary(blocks: SummaryBlock[]): { preview: SummaryBlock[], rest: SummaryBlock[] } {
  const first = blocks.findIndex(b => b.kind === 'paragraph' && SECTION_START.test(b.text))
  const cut = first > 0 ? first : Math.min(blocks.length, SUMMARY_PREVIEW_BLOCKS)
  return { preview: blocks.slice(0, cut), rest: blocks.slice(cut) }
}

/** Page description: the summary's first paragraph, else the bill's title. */
export function summaryDescription(bill: Pick<BillPage, 'summary' | 'title'> | null | undefined): string | undefined {
  if (!bill) return undefined
  const first = bill.summary ? parseSummaryHtml(bill.summary.text_html).find(b => b.kind === 'paragraph') : undefined
  return first && first.kind === 'paragraph' ? first.text : bill.title
}
