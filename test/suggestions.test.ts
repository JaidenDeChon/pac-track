import { describe, expect, it } from 'vitest'
import { pageAddress, parseSuggestion, SUGGESTION_LIMITS, webAddress } from '../shared/utils/suggestions'
import { billOptions, emptyForm, formBody, formErrors, holderOptions, ISSUE_OTHER, readSuggestQuery, REPORT_KINDS, suggestLink } from '../app/utils/suggest'

const position = {
  kind: 'tag',
  holder_name: ' Example PAC ',
  holder: { type: 'donor', slug: 'example-pac' },
  stance: 'supports',
  policy: 'H.R. 2 · Example Act',
  bill: { jurisdiction: 'us', session: '119', slug: 'hr-2' },
  issue_slug: 'housing',
  source_url: 'example.org/scorecard'
}
const report = { kind: 'error', message: 'The district is wrong.' }

describe('parseSuggestion', () => {
  it('reads a position, trimming text and completing the source address', () => {
    expect(parseSuggestion(position)).toEqual({
      errors: null,
      value: {
        kind: 'tag',
        message: null,
        page_url: null,
        source_url: 'https://example.org/scorecard',
        contact_email: null,
        holder_name: 'Example PAC',
        holder: { type: 'donor', slug: 'example-pac' },
        stance: 'supports',
        policy: 'H.R. 2 · Example Act',
        bill: { jurisdiction: 'us', session: '119', slug: 'hr-2' },
        issue_slug: 'housing',
        issue_other: null
      }
    })
  })

  it('asks for everything a position needs', () => {
    const { errors } = parseSuggestion({ kind: 'tag', stance: 'likes' })
    expect(Object.keys(errors!).sort()).toEqual(['holder_name', 'policy', 'source_url', 'stance'])
  })

  it('asks a report only for a description, and ignores the position fields', () => {
    expect(Object.keys(parseSuggestion({ kind: 'error' }).errors!)).toEqual(['message'])
    const { value } = parseSuggestion({ ...position, ...report })
    expect(value).toMatchObject({ kind: 'error', holder_name: null, holder: null, stance: null, policy: null, bill: null, issue_slug: null })
  })

  it('takes every kind the form offers, and no other', () => {
    for (const { value: kind } of REPORT_KINDS) expect(parseSuggestion({ ...report, kind }).errors).toBeNull()
    for (const kind of ['', 'accepted', undefined]) expect(parseSuggestion({ ...report, kind }).errors).toHaveProperty('kind')
    for (const body of [null, 'text', 7, []]) expect(parseSuggestion(body).errors).toHaveProperty('kind')
  })

  it('keeps an issue in the reader\'s words over one from the list', () => {
    expect(parseSuggestion({ ...position, issue_other: 'Tipping' }).value).toMatchObject({ issue_slug: null, issue_other: 'Tipping' })
  })

  it('drops references that are not well formed, keeping the text', () => {
    const { value } = parseSuggestion({ ...position, holder: { type: 'person', slug: '../x' }, bill: { jurisdiction: 'us', session: '119' } })
    expect(value).toMatchObject({ holder_name: 'Example PAC', holder: null, policy: 'H.R. 2 · Example Act', bill: null })
  })

  it('limits the length of every field, and removes control characters', () => {
    for (const [field, max] of Object.entries(SUGGESTION_LIMITS)) {
      expect(parseSuggestion({ ...position, [field]: 'a'.repeat(max + 1) }).errors).toHaveProperty(field)
    }
    expect(parseSuggestion({ kind: 'error', message: 'a\u0000b\nc\u0007' }).value?.message).toBe('ab\nc')
  })

  it('checks an email address only when there is one', () => {
    expect(parseSuggestion({ ...report, contact_email: ' ' }).value?.contact_email).toBeNull()
    expect(parseSuggestion({ ...report, contact_email: 'reader@example.org' }).value?.contact_email).toBe('reader@example.org')
    expect(parseSuggestion({ ...report, contact_email: 'reader@example' }).errors).toHaveProperty('contact_email')
  })
})

describe('addresses', () => {
  it('takes public web addresses only', () => {
    expect(webAddress('https://www.fec.gov/data/?q=a b')).toBeNull()
    expect(webAddress('http://example.org/a')).toBe('http://example.org/a')
    for (const v of ['javascript:alert(1)', 'data:text/html,x', 'mailto:a@example.org', 'ftp://example.org', 'https://u:p@example.org', 'localhost', 'https://localhost/x', 'none', 'https://']) {
      expect(webAddress(v), v).toBeNull()
    }
  })

  it('takes a page on this site as a path, but not another site written as one', () => {
    expect(pageAddress('/officials/nora-field?cycle=2026')).toBe('/officials/nora-field?cycle=2026')
    expect(pageAddress('/')).toBe('/')
    expect(pageAddress('pac-track.com/races')).toBe('https://pac-track.com/races')
    for (const v of ['//example.org', '/\\example.org', 'javascript:alert(1)']) expect(pageAddress(v), v).toBeNull()
  })
})

describe('the form', () => {
  it('opens on the kind and page in its address', () => {
    const { query } = suggestLink('wrong_person', '/officials/nora-field?cycle=2026')
    expect(readSuggestQuery(query)).toEqual({ kind: 'wrong_person', page: '/officials/nora-field?cycle=2026' })
    expect(suggestLink('tag')).toEqual({ path: '/suggest', query: {} })
    expect(readSuggestQuery({ kind: 'x', page: '//example.org' })).toEqual({ kind: 'tag', page: '' })
    expect(readSuggestQuery({ kind: ['error'], page: null })).toEqual({ kind: 'tag', page: '' })
  })

  it('sends only the fields shown for its kind', () => {
    const form = { ...emptyForm('tag', '/races'), holder_name: 'Example PAC', message: 'Item 4', source_url: 'https://example.org' }
    expect(formBody(form)).not.toHaveProperty('page_url')
    expect(formBody(form)).not.toHaveProperty('issue_slug')
    expect(formBody({ ...form, issue: 'housing' })).toMatchObject({ issue_slug: 'housing' })
    expect(formBody({ ...form, issue: ISSUE_OTHER, issue_other: 'Tipping' })).toMatchObject({ issue_other: 'Tipping' })
    expect(formBody({ ...form, kind: 'error' })).toEqual({ kind: 'error', message: 'Item 4', contact_email: '', page_url: '/races', source_url: 'https://example.org' })
    expect(formBody({ ...form, kind: 'logo' })).not.toHaveProperty('source_url')
  })

  it('asks for the name of an issue that is not in the list', () => {
    expect(formErrors({ ...emptyForm(), issue: ISSUE_OTHER }, null)).toEqual([{ name: 'issue_other', message: 'Enter the issue.' }])
    expect(formErrors({ ...emptyForm('error'), issue: ISSUE_OTHER }, null)).toEqual([])
  })

  it('offers people, organizations and committees as holders, and bills by number', () => {
    const groups = {
      people: [{ slug: 'nora-field', name: 'Nora Field', photo_path: null, status: 'office' as const, party: 'DEM', jurisdiction: 'us', chamber: 'upper' as const, state: 'ca', district: null, race_year: null }],
      donors: [{ slug: 'example-union', name: 'Example Union', kind: 'organization' as const, city: null, state: 'va' }],
      committees: [{ slug: 'example-pac', name: 'Example PAC', fec_id: 'C00000001', committee_type: 'Q', designation: 'B', party: null, state: 'dc', jurisdiction: 'us' }],
      bills: [{ slug: 'hr-2', jurisdiction: 'us', session: '119', bill_type: 'hr', number: 2, title: 'Example Act', introduced_on: null }]
    }
    expect(holderOptions(groups).map(o => [o.label, o.description, o.ref])).toEqual([
      ['Nora Field', 'U.S. Senate · CA', { type: 'person', slug: 'nora-field' }],
      ['Example Union', 'Organization · Virginia', { type: 'donor', slug: 'example-union' }],
      ['Example PAC', 'PAC', { type: 'donor', slug: 'example-pac' }]
    ])
    expect(billOptions(groups)).toEqual([
      { label: 'H.R. 2 · Example Act', description: '119th Congress', ref: { jurisdiction: 'us', session: '119', slug: 'hr-2' } }
    ])
  })
})
