// Small samples in the shape of LDA API v1 responses (lda.gov/api/v1), with
// the fields each object carries in the documented list responses.
import type { ApiContributionReport, ApiFiling, Page } from '../../ingest/lib/lda.ts'

const API = 'https://lda.gov/api/v1'

const REGISTRANT_FIRM = {
  id: 401103,
  url: `${API}/registrants/401103/`,
  house_registrant_id: 31234,
  name: 'EXAMPLE STRATEGIES LLC',
  description: 'Government relations',
  address_1: '1 Main St NW',
  address_2: null,
  address_3: null,
  address_4: null,
  city: 'Washington',
  state: 'DC',
  state_display: 'District of Columbia',
  zip: '20001',
  country: 'US',
  country_display: 'United States of America',
  ppb_country: 'US',
  ppb_country_display: 'United States of America',
  contact_name: 'JANE ROE',
  contact_telephone: '+1 202-555-0100',
  dt_updated: '2026-04-10T09:00:00-04:00'
}

const REGISTRANT_SELF = {
  ...REGISTRANT_FIRM,
  id: 402200,
  url: `${API}/registrants/402200/`,
  house_registrant_id: 40001,
  name: 'ACME WIDGETS INC',
  description: 'Manufacturer',
  city: 'Columbus',
  state: 'OH',
  state_display: 'Ohio'
}

const CLIENT_ACME = {
  id: 1550001,
  url: `${API}/clients/1550001/`,
  client_id: 12,
  name: 'ACME WIDGETS, INC.',
  general_description: 'Widget manufacturing',
  client_government_entity: false,
  client_self_select: false,
  state: 'OH',
  state_display: 'Ohio',
  country: 'US',
  country_display: 'United States of America',
  ppb_state: 'OH',
  ppb_state_display: 'Ohio',
  ppb_country: 'US',
  ppb_country_display: 'United States of America',
  effective_date: '2025-01-01'
}

const LOBBYIST_ROE = {
  id: 77001,
  prefix: 'MS',
  prefix_display: 'Ms.',
  first_name: 'JANE',
  nickname: null,
  middle_name: 'Q',
  last_name: 'ROE',
  suffix: null,
  suffix_display: null
}

const LOBBYIST_DOE = {
  id: 77002,
  prefix: null,
  prefix_display: null,
  first_name: 'JOHN',
  nickname: 'JACK',
  middle_name: null,
  last_name: 'DOE',
  suffix: 'JR',
  suffix_display: 'Jr.'
}

const filingBase = {
  filing_type_display: '1st Quarter - Report',
  filing_year: 2026,
  filing_period: 'first_quarter',
  filing_period_display: '1st Quarter (Jan 1 - Mar 31)',
  filing_document_content_type: 'text/html',
  expenses_method: null,
  expenses_method_display: null,
  termination_date: null,
  registrant_country: 'USA',
  registrant_ppb_country: 'USA',
  registrant_address_1: '1 Main St NW',
  registrant_address_2: null,
  registrant_different_address: false,
  registrant_city: 'Washington',
  registrant_state: 'DC',
  registrant_zip: '20001',
  conviction_disclosures: [],
  foreign_entities: [],
  affiliated_organizations: []
}

const doc = (uuid: string) => `https://lda.gov/filings/public/filing/${uuid}/print/`

// Q1 report by a lobbying firm for a client: income.
const Q1_FIRM = {
  ...filingBase,
  url: `${API}/filings/0a1b2c3d-0000-4000-8000-000000000001/`,
  filing_uuid: '0a1b2c3d-0000-4000-8000-000000000001',
  filing_type: 'Q1',
  filing_document_url: doc('0a1b2c3d-0000-4000-8000-000000000001'),
  income: '40000.00',
  expenses: null,
  posted_by_name: 'JANE ROE',
  dt_posted: '2026-04-15T23:30:00-04:00',
  registrant: REGISTRANT_FIRM,
  client: CLIENT_ACME,
  lobbying_activities: [
    {
      general_issue_code: 'TAX',
      general_issue_code_display: 'Taxation/Internal Revenue Code',
      description: 'H.R. 1234, provisions on manufacturing tax credits.',
      foreign_entity_issues: '',
      lobbyists: [
        { lobbyist: LOBBYIST_ROE, covered_position: 'Legislative Director, Rep. Example, 2015-2019', new: false },
        { lobbyist: LOBBYIST_DOE, covered_position: null, new: true }
      ],
      government_entities: [
        { id: 1, name: 'SENATE' },
        { id: 2, name: 'HOUSE OF REPRESENTATIVES' }
      ]
    },
    {
      general_issue_code: 'TRD',
      general_issue_code_display: 'Trade (Domestic/Foreign)',
      description: 'Tariffs on imported steel.',
      foreign_entity_issues: null,
      lobbyists: [{ lobbyist: LOBBYIST_ROE, covered_position: 'Legislative Director, Rep. Example, 2015-2019', new: false }],
      government_entities: [{ id: 2, name: 'HOUSE OF REPRESENTATIVES' }, { id: 41, name: 'Commerce, Dept of (DOC)' }]
    }
  ]
}

// Amendment to that report, posted later: a separate filing with its own UUID.
// The client's name changed in the meantime.
const Q1_FIRM_AMENDMENT = {
  ...Q1_FIRM,
  url: `${API}/filings/0a1b2c3d-0000-4000-8000-000000000002/`,
  filing_uuid: '0A1B2C3D-0000-4000-8000-000000000002',
  filing_type: '1A',
  filing_type_display: '1st Quarter - Amendment',
  filing_document_url: doc('0a1b2c3d-0000-4000-8000-000000000002'),
  income: '45000.00',
  dt_posted: '2026-05-02T10:00:00-04:00',
  client: { ...CLIENT_ACME, name: 'ACME WIDGETS INC' },
  lobbying_activities: [Q1_FIRM.lobbying_activities[0]!]
}

// Q1 report by an organization lobbying for itself: expenses.
const Q1_SELF = {
  ...filingBase,
  url: `${API}/filings/0a1b2c3d-0000-4000-8000-000000000003/`,
  filing_uuid: '0a1b2c3d-0000-4000-8000-000000000003',
  filing_type: 'Q1',
  filing_document_url: doc('0a1b2c3d-0000-4000-8000-000000000003'),
  income: null,
  expenses: '1250000.00',
  expenses_method: 'a',
  expenses_method_display: 'Reporting amounts using LDA definitions only',
  posted_by_name: 'JOHN DOE',
  dt_posted: '2026-04-18T12:00:00-04:00',
  registrant: REGISTRANT_SELF,
  client: { ...CLIENT_ACME, id: 1550099, client_id: 0, name: 'ACME WIDGETS INC', client_self_select: true },
  lobbying_activities: [
    {
      general_issue_code: 'TAX',
      general_issue_code_display: 'Taxation/Internal Revenue Code',
      description: 'Research and development credit.',
      foreign_entity_issues: null,
      lobbyists: [],
      government_entities: []
    }
  ]
}

// Registration (LD-1): no amount, no period.
const LD1 = {
  ...filingBase,
  url: `${API}/filings/0a1b2c3d-0000-4000-8000-000000000004/`,
  filing_uuid: '0a1b2c3d-0000-4000-8000-000000000004',
  filing_type: 'RR',
  filing_type_display: 'Registration',
  // Live registrations carry the quarter they were posted in (checked Dec 2026).
  filing_period: 'first_quarter',
  filing_period_display: '1st Quarter (Jan 1 - Mar 31)',
  filing_document_url: doc('0a1b2c3d-0000-4000-8000-000000000004'),
  income: null,
  expenses: null,
  posted_by_name: 'JANE ROE',
  dt_posted: '2026-02-01T08:00:00-05:00',
  registrant: REGISTRANT_FIRM,
  client: { ...CLIENT_ACME, id: 1550002, client_id: 13, name: 'EXAMPLE HEALTH SYSTEM' },
  lobbying_activities: [
    {
      general_issue_code: 'HCR',
      general_issue_code_display: 'Health Issues',
      description: 'Medicare reimbursement.',
      foreign_entity_issues: null,
      lobbyists: [{ lobbyist: LOBBYIST_DOE, covered_position: null, new: true }],
      government_entities: []
    }
  ]
}

export const FILINGS_PAGE_1: Page<ApiFiling> = {
  count: 4,
  next: `${API}/filings/?filing_year=2026&ordering=dt_posted&page=2&page_size=25`,
  previous: null,
  results: [LD1, Q1_FIRM]
}

export const FILINGS_PAGE_2: Page<ApiFiling> = {
  count: 4,
  next: null,
  previous: `${API}/filings/?filing_year=2026&ordering=dt_posted&page_size=25`,
  results: [Q1_SELF, Q1_FIRM_AMENDMENT]
}

const contributionBase = {
  filing_type_display: 'Mid-Year Report',
  filing_year: 2026,
  filing_period: 'mid_year',
  filing_period_display: 'Mid-Year (Jan 1 - Jun 30)',
  filing_document_content_type: 'text/html',
  contact_name: 'JANE ROE',
  comments: null,
  address_1: '1 Main St NW',
  address_2: null,
  address_3: null,
  address_4: null,
  city: 'Washington',
  state: 'DC',
  state_display: 'District of Columbia',
  zip: '20001',
  country: 'US',
  country_display: 'United States of America'
}

// LD-203 filed by a lobbyist, with items.
const LD203_LOBBYIST = {
  ...contributionBase,
  url: `${API}/contributions/0b000000-0000-4000-8000-000000000001/`,
  filing_uuid: '0b000000-0000-4000-8000-000000000001',
  filing_type: 'MM',
  filing_document_url: 'https://lda.gov/filings/public/contribution/0b000000-0000-4000-8000-000000000001/print/',
  filer_type: 'lobbyist',
  filer_type_display: 'Lobbyist',
  dt_posted: '2026-07-30T16:00:00-04:00',
  registrant: REGISTRANT_FIRM,
  lobbyist: LOBBYIST_ROE,
  no_contributions: false,
  pacs: [],
  contribution_items: [
    {
      contribution_type: 'feca',
      contribution_type_display: 'FECA',
      contributor_name: 'JANE Q ROE',
      payee_name: 'Example for Senate',
      honoree_name: 'Sen. Example Person',
      amount: '2500.00',
      date: '2026-03-14'
    },
    {
      contribution_type: 'he',
      contribution_type_display: 'Honorary Expenses',
      contributor_name: 'JANE Q ROE',
      payee_name: 'Example Foundation',
      honoree_name: 'Rep. Other Person',
      amount: '1000.00',
      date: '2026-05-01'
    }
  ]
}

// LD-203 filed by the organization, naming its PAC, with nothing to report.
const LD203_ORG = {
  ...contributionBase,
  url: `${API}/contributions/0b000000-0000-4000-8000-000000000002/`,
  filing_uuid: '0b000000-0000-4000-8000-000000000002',
  filing_type: 'MM',
  filing_document_url: 'https://lda.gov/filings/public/contribution/0b000000-0000-4000-8000-000000000002/print/',
  filer_type: 'organization',
  filer_type_display: 'Organization',
  dt_posted: '2026-07-29T11:00:00-04:00',
  registrant: REGISTRANT_SELF,
  lobbyist: null,
  no_contributions: true,
  pacs: ['ACME WIDGETS INC PAC'],
  contribution_items: []
}

export const CONTRIBUTIONS_PAGE: Page<ApiContributionReport> = {
  count: 2,
  next: null,
  previous: null,
  results: [LD203_ORG, LD203_LOBBYIST]
}

// Shapes seen in live lda.gov responses (December 2026): termination
// amendments typed with '@', no-activity reports (type ending in Y) that still
// report income and list no activities, registrations carrying a quarter,
// 'N/A' covered positions, organization LD-203 filers shown as "Registrant",
// and LD-203 amendments (MA). Field values follow those responses; the IDs,
// names and the 2T original are made up.

const REGISTRANT_TERM = {
  ...REGISTRANT_FIRM,
  id: 401104435,
  url: `${API}/registrants/401104435/`,
  house_registrant_id: null,
  name: 'EXAMPLE FEDERAL STRATEGIES',
  description: null
}

const CLIENT_TRUCKING = {
  ...CLIENT_ACME,
  id: 201840,
  url: `${API}/clients/201840/`,
  client_id: 3,
  name: 'EXAMPLE STRATEGIES ON BEHALF OF EXAMPLE CARRIERS ASSOCIATION',
  general_description: null,
  effective_date: '2025-02-01'
}

const LOBBYIST_NA = { ...LOBBYIST_DOE, id: 77003, first_name: 'PAT', nickname: null, last_name: 'POE', suffix: null, suffix_display: null }

const termActivity = {
  general_issue_code: 'TRU',
  general_issue_code_display: 'Trucking/Shipping',
  description: 'Hours of service rules.',
  foreign_entity_issues: '',
  lobbyists: [{ lobbyist: LOBBYIST_NA, covered_position: 'N/A', new: false }],
  government_entities: [{ id: 1, name: 'SENATE' }]
}

// Q2 termination, then its amendment (2@) with a different amount.
const Q2_TERMINATION = {
  ...filingBase,
  url: `${API}/filings/c7f2e937-0000-4000-8000-000000000001/`,
  filing_uuid: 'c7f2e937-0000-4000-8000-000000000001',
  filing_type: '2T',
  filing_type_display: '2nd Quarter - Termination',
  filing_period: 'second_quarter',
  filing_period_display: '2nd Quarter (Apr 1 - June 30)',
  filing_document_url: doc('c7f2e937-0000-4000-8000-000000000001'),
  income: '10000.00',
  expenses: null,
  posted_by_name: 'PAT POE',
  dt_posted: '2026-06-20T09:00:00-04:00',
  termination_date: '2026-05-31',
  registrant: REGISTRANT_TERM,
  client: CLIENT_TRUCKING,
  lobbying_activities: [termActivity]
}

const Q2_TERMINATION_AMENDMENT = {
  ...Q2_TERMINATION,
  url: `${API}/filings/c7f2e937-4538-4207-910c-14cde39b58f4/`,
  filing_uuid: 'c7f2e937-4538-4207-910c-14cde39b58f4',
  filing_type: '2@',
  filing_type_display: '2nd Quarter - Termination Amendment',
  filing_document_url: doc('c7f2e937-4538-4207-910c-14cde39b58f4'),
  income: '20000.00',
  dt_posted: '2026-07-01T11:23:28-04:00'
}

// Q3 report with no activity that still reports income.
const Q3_NO_ACTIVITY = {
  ...filingBase,
  url: `${API}/filings/0c000000-0000-4000-8000-000000000001/`,
  filing_uuid: '0c000000-0000-4000-8000-000000000001',
  filing_type: 'Q3Y',
  filing_type_display: '3rd Quarter - Report (No Activity)',
  filing_period: 'third_quarter',
  filing_period_display: '3rd Quarter (July 1 - Sep 30)',
  filing_document_url: doc('0c000000-0000-4000-8000-000000000001'),
  income: '20000.00',
  expenses: null,
  posted_by_name: 'JANE ROE',
  dt_posted: '2026-12-01T10:33:03-05:00',
  registrant: REGISTRANT_FIRM,
  client: CLIENT_ACME,
  lobbying_activities: []
}

// A registration for the client already reported for Q1: a separate kind, not
// superseded by (and not superseding) the Q1 report or its amendment.
const LD1_ACME = {
  ...LD1,
  url: `${API}/filings/0a1b2c3d-0000-4000-8000-000000000005/`,
  filing_uuid: '0a1b2c3d-0000-4000-8000-000000000005',
  filing_document_url: doc('0a1b2c3d-0000-4000-8000-000000000005'),
  dt_posted: '2026-01-10T08:00:00-05:00',
  client: CLIENT_ACME
}

export const LIVE_FILINGS_PAGE: Page<ApiFiling> = {
  count: 4,
  next: null,
  previous: null,
  results: [LD1_ACME, Q2_TERMINATION, Q2_TERMINATION_AMENDMENT, Q3_NO_ACTIVITY]
}

const LD203_ORG_LIVE = {
  ...contributionBase,
  url: `${API}/contributions/24d18176-0e33-4710-9d07-fcbcc9c309be/`,
  filing_uuid: '24d18176-0e33-4710-9d07-fcbcc9c309be',
  filing_type: 'YY',
  filing_type_display: 'Year-End Report',
  filing_period: 'year_end',
  filing_period_display: 'Year-End (July 1 - Dec 31)',
  filing_document_url: 'https://lda.gov/filings/public/contribution/24d18176-0e33-4710-9d07-fcbcc9c309be/print/',
  filer_type: 'organization',
  filer_type_display: 'Registrant',
  dt_posted: '2026-12-01T09:12:00-05:00',
  registrant: REGISTRANT_TERM,
  lobbyist: null,
  no_contributions: true,
  pacs: [],
  contribution_items: []
}

// Amendment (MA) to the lobbyist's mid-year LD-203 in CONTRIBUTIONS_PAGE.
const LD203_LOBBYIST_AMENDMENT = {
  ...LD203_LOBBYIST,
  url: `${API}/contributions/0b000000-0000-4000-8000-000000000003/`,
  filing_uuid: '0b000000-0000-4000-8000-000000000003',
  filing_type: 'MA',
  filing_type_display: 'Mid-Year Amendment',
  filing_document_url: 'https://lda.gov/filings/public/contribution/0b000000-0000-4000-8000-000000000003/print/',
  dt_posted: '2026-12-02T14:00:00-05:00',
  contribution_items: [
    {
      contribution_type: 'feca',
      contribution_type_display: 'FECA',
      contributor_name: 'SELF',
      payee_name: 'EXAMPLE FOR CONGRESS',
      honoree_name: 'Example Honoree',
      amount: '1000.00',
      date: '2026-09-15'
    }
  ]
}

export const LIVE_CONTRIBUTIONS_PAGE: Page<ApiContributionReport> = {
  count: 2,
  next: null,
  previous: null,
  results: [LD203_ORG_LIVE, LD203_LOBBYIST_AMENDMENT]
}

export const EMPTY_PAGE: Page<never> = { count: 0, next: null, previous: null, results: [] }

/**
 * A GET-JSON stand-in that serves the fixtures by path and page, records the
 * URLs requested, and answers anything else with an empty page.
 */
export function fixtureApi(overrides: { filings?: Page<ApiFiling>[], contributions?: Page<ApiContributionReport>[] } = {}) {
  const filings = overrides.filings ?? [FILINGS_PAGE_1, FILINGS_PAGE_2]
  const contributions = overrides.contributions ?? [CONTRIBUTIONS_PAGE]
  const requested: string[] = []
  const get = async (url: string): Promise<unknown> => {
    requested.push(url)
    const u = new URL(url)
    const page = Number(u.searchParams.get('page') ?? 1)
    const year = u.searchParams.get('filing_year')
    if (year !== '2026') return EMPTY_PAGE
    if (u.pathname.endsWith('/filings/')) return filings[page - 1] ?? EMPTY_PAGE
    if (u.pathname.endsWith('/contributions/')) return contributions[page - 1] ?? EMPTY_PAGE
    throw new Error(`Unexpected URL ${url}`)
  }
  return { get, requested }
}
