import { describe, expect, it } from 'vitest'
import { billFixture } from '../server/fixtures/bill-us-119-s-1582'
import { BILL_LIST_FIELDS } from '../shared/types/bill'
import { billListHref, billListMeta, toBillListItem } from '../shared/utils/bills'

describe('bills index', () => {
  const item = toBillListItem(billFixture)

  it('sends only what the list shows', () => {
    expect(Object.keys(item).sort()).toEqual([...BILL_LIST_FIELDS].sort())
    expect(item).toMatchObject({ short_title: 'GENIUS Act', status: 'enacted' })
  })

  it('links to the bill page', () => {
    expect(billListHref(item)).toBe('/bills/119/s-1582')
    expect(billListMeta(item)).toBe('S. 1582 · 119th Congress')
  })
})
