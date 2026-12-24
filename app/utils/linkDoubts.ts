/** A doubt about a link between an outside ID and a person (public.link_doubts). */
export interface LinkDoubt {
  scheme: string
  value: string
  reason: 'party_differs' | 'listed_on_thin_evidence'
  note: string
  status: 'open' | 'confirmed' | 'wrong'
  as_of: string
}

/** Doubts a person's page shows, in a stable order: those not settled, and filings found to be someone else's until they are separated. */
export function openDoubts(doubts: LinkDoubt[]): LinkDoubt[] {
  return doubts.filter(d => d.status !== 'confirmed')
    .sort((a, b) => a.value.localeCompare(b.value) || a.reason.localeCompare(b.reason))
}

/** Where a reader can see the record the doubt is about, or null when there is no public page for it. */
export function doubtSourceUrl(d: Pick<LinkDoubt, 'scheme' | 'value'>): string | null {
  if (d.scheme === 'fec_candidate' && /^[HSP][0-9A-Z]{8}$/.test(d.value)) return `https://www.fec.gov/data/candidate/${d.value}/`
  return null
}
