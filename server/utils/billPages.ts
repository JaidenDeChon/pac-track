import type { BillPage } from '#shared/types/bill'
import type { BillHit } from '#shared/types/search'
import type { TextQuery } from '#shared/utils/search'
import { billFixture } from '../fixtures/bill-us-119-s-1582'

/** Every bill that has a page (/bills/...). Search lists only these, so none of its results leads to "Not found". */
export const billPages: BillPage[] = [billFixture]

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** True when each word typed starts a word of the bill's titles. */
function matchesTitle(bill: BillPage, typed: string[]): boolean {
  const title = words(`${bill.short_title ?? ''} ${bill.title}`)
  return typed.length > 0 && typed.every(word => title.some(t => t.startsWith(word)))
}

/** The bills with a page that match a search: by number ("S. 1582") or by the words of their titles. */
export function searchBillPages(query: Pick<TextQuery, 'text' | 'billType' | 'billNumber'>, limit: number, pages = billPages): BillHit[] {
  const typed = words(query.text)
  return pages
    .filter(b => (b.bill_type === query.billType && b.number === query.billNumber) || matchesTitle(b, typed))
    .sort((a, b) => b.introduced_on.localeCompare(a.introduced_on))
    .slice(0, limit)
    .map(b => ({
      slug: b.slug,
      jurisdiction: b.jurisdiction,
      session: String(b.congress),
      bill_type: b.bill_type,
      number: b.number,
      title: b.short_title ?? b.title,
      introduced_on: b.introduced_on
    }))
}
