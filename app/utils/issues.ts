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
