export interface Issue {
  slug: string
  name: string
}

/** v1 issue lenses, ranked by Pew Research Center (docs/PLAN.md, Issue lenses). */
export const ISSUES: Issue[] = [
  { slug: 'money-in-politics', name: 'Money in politics' },
  { slug: 'health-care-costs', name: 'Health care costs' },
  { slug: 'cost-of-living', name: 'Cost of living' },
  { slug: 'housing', name: 'Housing & homelessness' },
  { slug: 'government-ethics', name: 'Government ethics' },
  { slug: 'budget-taxes', name: 'Budget & taxes' },
  { slug: 'immigration', name: 'Immigration & border' },
  { slug: 'drug-addiction', name: 'Drug addiction' },
  { slug: 'gun-policy', name: 'Gun policy' },
  { slug: 'crime', name: 'Crime & public safety' },
  { slug: 'climate-energy', name: 'Climate & energy' },
  { slug: 'jobs-wages', name: 'Jobs & wages' }
]

export const MAX_ISSUES = 3

/** Readers who skip the picker get the top 3 by Pew rank. */
export const DEFAULT_ISSUES = ISSUES.slice(0, MAX_ISSUES).map(i => i.slug)

/** Next tier (docs/PLAN.md, Issue lenses), shown under "More issues". */
export const MORE_ISSUES: Issue[] = [
  { slug: 'civil-rights', name: 'Civil rights & LGBTQ equality' },
  { slug: 'foreign-policy', name: 'Foreign policy & defense' },
  { slug: 'education', name: 'Education' },
  { slug: 'social-security-medicare', name: 'Social Security & Medicare' },
  { slug: 'abortion', name: 'Abortion' }
]

/** Every issue with a page, v1 lenses first. */
export const ALL_ISSUES: Issue[] = [...ISSUES, ...MORE_ISSUES]

/** Pew rank (1-based) for v1 lenses; null for the next tier. */
export function issueRank(slug: string): number | null {
  const i = ISSUES.findIndex(x => x.slug === slug)
  return i < 0 ? null : i + 1
}
