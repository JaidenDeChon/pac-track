import { BILL_LIST_FIELDS, type BillListItem, type BillPage } from '../types/bill'
import { billHref, billSession } from './search'

/** The fields of a bill that the bills index shows. */
export const toBillListItem = (bill: BillPage) =>
  Object.fromEntries(BILL_LIST_FIELDS.map(k => [k, bill[k]])) as unknown as BillListItem

const place = (b: BillListItem) => ({ jurisdiction: b.jurisdiction, session: String(b.congress), slug: b.slug })

/** "/bills/119/s-1582" */
export const billListHref = (b: BillListItem) => billHref(place(b))

/** "S. 1582 · 119th Congress" */
export const billListMeta = (b: BillListItem) => `${b.label} · ${billSession(place(b))}`
