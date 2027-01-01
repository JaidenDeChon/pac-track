import { describe, expect, it } from 'vitest'
import { billPages, searchBillPages } from '../server/utils/billPages'
import { billHref, parseQuery, type TextQuery } from '../shared/utils/search'

const LIMIT = 5
const search = (q: string, limit = LIMIT) => searchBillPages(parseQuery(q) as TextQuery, limit)

describe('bills in search', () => {
  it('finds a bill that has a page by its number or the words of its titles', () => {
    for (const q of ['S. 1582', 's1582', 'genius', 'Genius Act', 'national innovation', 'stablecoins', 'geni']) {
      expect(search(q).map(b => billHref(b)), q).toEqual(['/bills/119/s-1582'])
    }
    expect(search('genius')[0]).toMatchObject({ title: 'GENIUS Act', session: '119', number: 1582 })
  })

  it('finds nothing for bills without a page', () => {
    for (const q of ['H.R. 2', 'S. 919', 'housing', '%', 'genius housing']) expect(search(q), q).toEqual([])
  })

  it('lists every matching page, newest first, up to the limit', () => {
    const older = { ...billPages[0]!, slug: 's-1', number: 1, introduced_on: '2025-01-03' }
    const pages = [older, ...billPages]
    expect(searchBillPages(parseQuery('genius') as TextQuery, LIMIT, pages).map(b => b.slug)).toEqual(['s-1582', 's-1'])
    expect(searchBillPages(parseQuery('genius') as TextQuery, 1, pages)).toHaveLength(1)
  })
})
