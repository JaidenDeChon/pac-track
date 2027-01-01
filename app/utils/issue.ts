/* Helpers for the issue pages (docs/design-drafts/issues.md). */
import type { IssueGroup, IssueMember, IssuePage, IssueRecipient, IssueTag, Side } from '#shared/types/issue'
import { titleCaseName } from './record'
import { GUN_POLICY } from './issue-fixtures/gun-policy'

/** Issue pages on file. FIXTURE: only gun policy, until tags and roll calls load from the database. */
const PAGES: Record<string, IssuePage> = { [GUN_POLICY.slug]: GUN_POLICY }

export function issuePage(slug: string): IssuePage | null {
  return PAGES[slug] ?? null
}

/** Counts shown on an issue card: positions on file and bills with recorded votes. */
export function issueCounts(slug: string): { bills: number, voted: number, groups: number, checked: string | null } | null {
  const p = PAGES[slug]
  if (!p) return null
  return {
    bills: p.bills.length,
    voted: p.bills.filter(b => b.votes.length).length,
    groups: new Set(p.tags.map(t => t.group)).size,
    checked: p.tags.map(t => t.checkedOn).sort().at(-1) ?? null
  }
}

/** "TALARICO, JAMES" -> "James Talarico"; "HUDSON, RICHARD L. JR." -> "Richard L. Hudson Jr.". FEC lists candidates last name first. */
export function candidateName(fecName: string): string {
  const [last, rest] = fecName.split(/,\s*/, 2)
  if (!rest) return titleCaseName(fecName.trim())
  const words = rest.replace(/\b(MR|MRS|MS|DR)\.?\s+/g, '').split(/\s+/).filter(Boolean)
  const suffix = words.filter(w => /^(JR|SR|II|III|IV)\.?$/.test(w))
  const given = words.filter(w => !suffix.includes(w))
  return titleCaseName([...given, last, ...suffix].join(' '))
}

/** "U.S. Senate, TX" or "U.S. House, NY-08". The race the FEC candidate ID is filed for. */
export function raceOf(r: Pick<IssueRecipient, 'office' | 'state' | 'district'>): string {
  if (r.office === 'senate') return `U.S. Senate, ${r.state}`
  if (r.office === 'house') return `U.S. House, ${r.state}-${r.district || '00'}`
  if (r.office === 'president') return 'President'
  return r.state
}

/** A group's side on the anchor bill, or null when it has no position on that bill. */
export function sideOf(page: IssuePage, group: string): Side | null {
  const t = page.tags.find(x => x.group === group && x.bill === page.anchorBill)
  if (!t) return null
  return t.stance === 'supports' ? 'favor' : 'opposed'
}

export function groupOfCommittee(page: IssuePage, committeeId: string): IssueGroup | null {
  return page.groups.find(g => g.committees.some(c => c.committeeId === committeeId)) ?? null
}

export function committeeName(page: IssuePage, committeeId: string): string {
  for (const g of page.groups) {
    const c = g.committees.find(x => x.committeeId === committeeId)
    if (c) return c.name
  }
  return committeeId
}

export function tagsFor(page: IssuePage, bill: string, stance: IssueTag['stance']): IssueTag[] {
  return page.tags.filter(t => t.bill === bill && t.stance === stance)
}

export const SIDE_LABEL: Record<Side, string> = { favor: 'In favor', opposed: 'Opposed' }

/** Direct contributions from the PACs of groups on one side of the anchor bill, summed per side only. */
export function directBySide(page: IssuePage, side: Side): number {
  return page.data.committees
    .filter((c) => {
      const g = groupOfCommittee(page, c.committeeId)
      return g !== null && sideOf(page, g.key) === side
    })
    .reduce((sum, c) => sum + c.direct, 0)
}

export type Chamber = 'senate' | 'house'
/** How each chamber and its members are named on the issue pages. */
export const CHAMBER: Record<Chamber, { name: string, members: string }> = {
  senate: { name: 'Senate', members: 'senators' },
  house: { name: 'House', members: 'representatives' }
}

/** Members of the chamber whose money is shown next to a bill's votes. FIXTURE: only senators are on file. */
export function membersFor(page: IssuePage, chamber: Chamber): IssueMember[] {
  return chamber === 'senate' ? page.data.senators : []
}
