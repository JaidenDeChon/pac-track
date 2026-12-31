import type { LobbyData } from '#shared/utils/lobbying'
import type { LobbyContributionItem, LobbyOrganization, LobbyReport } from '#shared/types/lobbying'
import sample from './lobbying-sample.json'

/*
 * DESIGN DRAFT FIXTURE for the lobbying pages: real Lobbying Disclosure Act reports from the public
 * lda.gov API, read on Dec 24, 2026 without a key. What it holds (docs/design-drafts/lobbying.md):
 *  - every third-quarter 2026 report naming one of nine organizations as the client: the eight whose
 *    own report first listed $5 million or more in expenses, and Coinbase
 *  - all 2025 and 2026 reports for two of them (National Association of Realtors, Coinbase), with the
 *    issues in the filer's words, offices and lobbyists for 2026
 *  - every third-quarter 2026 report by one firm, Franklin Square Group
 *  - Coinbase's own LD-203 report for January to June 2026
 * Filers' words are cut at about 110 characters. Long honoree lists on LD-203 items are shortened.
 * Delete this file and lobbying-sample.json once the pages read the lda_* tables.
 */
const organizations: LobbyOrganization[] = [
  { slug: 'national-association-of-realtors', name: 'National Association of Realtors', state: 'DC', registrant_id: 27070, pac: { name: 'National Association of Realtors PAC', slug: 'national-association-of-realtors-political-action-committee' }, issues_complete: true },
  { slug: 'us-chamber-of-commerce', name: 'U.S. Chamber of Commerce', state: 'DC', registrant_id: 38756, pac: null, issues_complete: false },
  { slug: 'phrma', name: 'Pharmaceutical Research and Manufacturers of America', state: 'DC', registrant_id: 31350, pac: null, issues_complete: true },
  { slug: 'koch-government-affairs', name: 'Koch Government Affairs', state: 'DC', registrant_id: 400390816, pac: null, issues_complete: true },
  { slug: 'meta-platforms', name: 'Meta Platforms', state: 'DC', registrant_id: 400458207, pac: null, issues_complete: true },
  { slug: 'business-roundtable', name: 'Business Roundtable', state: 'DC', registrant_id: 7543, pac: null, issues_complete: true },
  { slug: 'gilead-sciences', name: 'Gilead Sciences', state: 'CA', registrant_id: 287177, pac: null, issues_complete: true },
  { slug: 'huntington-ingalls-industries', name: 'Huntington Ingalls Industries', state: 'DC', registrant_id: 400752252, pac: null, issues_complete: true },
  { slug: 'coinbase', name: 'Coinbase', state: 'CA', registrant_id: 401103593, pac: { name: 'Coinbase Innovation PAC', slug: null }, issues_complete: true }
]

export const lobbyingFixture: LobbyData = {
  registrants: sample.registrants,
  organizations,
  reports: sample.reports as LobbyReport[],
  contributions: {
    'coinbase': {
      filing_uuid: '15f67569-4a51-46ef-a652-5dc9ca16cef8',
      period_label: 'January to June 2026',
      as_of: '2026-07-30',
      items: sample.contributionItems as LobbyContributionItem[]
    },
    'national-association-of-realtors': {
      filing_uuid: 'd3f7fc34-4974-49b8-8936-137ae7888e3b',
      period_label: 'January to June 2026',
      as_of: '2026-07-30',
      items: null
    }
  },
  firms: [{ registrant_id: 40013096, slug: 'franklin-square-group' }],
  list_periods: [{ key: '2026-q3', year: 2026, quarter: 3 }],
  sample: {
    label: 'Sample of 9 organizations',
    note: 'These pages show a sample of real filings, read from lda.gov on Dec 24, 2026: every third-quarter 2026 report for nine organizations (the eight whose own report first listed $5 million or more, and Coinbase), and every third-quarter report by one firm, Franklin Square Group. Other organizations and firms are not listed yet.'
  }
}
