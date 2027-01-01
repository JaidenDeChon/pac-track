export interface NavItem {
  label: string
  to: string
  icon: string
}

/** Sidebar order, from docs/PLAN.md (UI). */
export const NAV_ITEMS: NavItem[] = [
  { label: 'Officials & Candidates', to: '/officials', icon: 'i-lucide-user' },
  { label: 'Races', to: '/races', icon: 'i-lucide-vote' },
  { label: 'Donors', to: '/donors', icon: 'i-lucide-database' },
  { label: 'Issues', to: '/issues', icon: 'i-lucide-tag' },
  { label: 'Bills & Votes', to: '/bills', icon: 'i-lucide-file-text' },
  { label: 'Lobbying', to: '/lobbying', icon: 'i-lucide-landmark' },
  { label: 'Disclosures & Trades', to: '/disclosures', icon: 'i-lucide-chart-line' },
  { label: 'Compare', to: '/compare', icon: 'i-lucide-columns-2' }
]

export const FOOTER_LINKS = [
  { label: 'Methodology', to: '/methodology' },
  { label: 'Coverage', to: '/coverage' },
  { label: 'Corrections', to: '/corrections' },
  { label: 'Terms', to: '/terms' },
  { label: 'Privacy', to: '/privacy' }
]
