import { BILL_LIST_FIELDS, type BillListItem, type BillPage } from '../types/bill'
import { billHref, billSession } from './search'

function pick<T, K extends keyof T>(from: T, keys: readonly K[]): Pick<T, K> {
  const out = {} as Pick<T, K>
  for (const key of keys) out[key] = from[key]
  return out
}

/** The fields of a bill that the bills index shows. */
export const toBillListItem = (bill: BillPage): BillListItem => pick(bill, BILL_LIST_FIELDS)

const place = (b: BillListItem) => ({ jurisdiction: b.jurisdiction, session: String(b.congress), slug: b.slug })

/** "/bills/119/s-1582" */
export const billListHref = (b: BillListItem) => billHref(place(b))

/** "S. 1582 · 119th Congress" */
export const billListMeta = (b: BillListItem) => `${b.label} · ${billSession(place(b))}`
