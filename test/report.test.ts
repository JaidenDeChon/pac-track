import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  emptyReport, pageFromQuery, REPORT_FORM, REPORT_SUBJECT, reportBody, reportErrors, TRAP_FIELD, type ErrorReport
} from '../app/utils/report'

const report = (fields: Partial<ErrorReport> = {}): ErrorReport => ({ ...emptyReport(), message: 'The total is wrong.', ...fields })
const names = (fields: Partial<ErrorReport>) => reportErrors(report(fields)).map(e => e.name)

describe('error report', () => {
  it('needs only a description', () => {
    expect(names({})).toEqual([])
    expect(names({ message: '  ' })).toEqual(['message'])
  })

  it('takes a path or a web address as the page, and a web address as the source', () => {
    for (const page of ['/', '/officials/x?cycle=2026', 'pac-track.com/officials', 'https://pac-track.com']) expect(names({ page }), page).toEqual([])
    for (const page of ['//example.org', '/\\example.org', 'officials', 'javascript:alert(1)', 'two words.com']) expect(names({ page }), page).toEqual(['page'])
    expect(names({ source: 'fec.gov/data' })).toEqual([])
    expect(names({ source: '/officials/x' })).toEqual(['source'])
  })

  it('checks an email address when one is given', () => {
    expect(names({ email: 'reader@example.org' })).toEqual([])
    expect(names({ email: 'reader@example' })).toEqual(['email'])
  })

  it('fills in the page from the address only when it is a path on this site', () => {
    expect(pageFromQuery('/donors/x?cycle=2026')).toBe('/donors/x?cycle=2026')
    for (const v of ['//example.org', 'https://example.org', ['/a'], undefined]) expect(pageFromQuery(v)).toBe('')
  })

  // Netlify registers the form from this file and drops fields it does not list.
  it('sends the fields that public/__forms.html registers', () => {
    const html = readFileSync(new URL('../public/__forms.html', import.meta.url), 'utf8')
    const registered = [...html.matchAll(/<(?:input|textarea)[^>]* name="([^"]+)"/g)].map(m => m[1])
    const sent = new URLSearchParams(reportBody(report({ email: ' reader@example.org ' })))
    expect(sent.get('form-name')).toBe(REPORT_FORM)
    expect(sent.get('email')).toBe('reader@example.org')
    expect([...sent.keys()].filter(k => k !== 'form-name').sort()).toEqual(registered.sort())
    expect(html).toContain(`<form name="${REPORT_FORM}"`)
    expect(html).toContain(`netlify-honeypot="${TRAP_FIELD}"`)
    expect(html).toContain(REPORT_SUBJECT)
  })
})
