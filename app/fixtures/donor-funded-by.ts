/*
 * FIXTURE, not live data. "Funded by" on the donor page needs receipts of the committee itself
 * (FEC indiv file rows to the committee, and the oth file's transfers in), which the ingest does
 * not load into the database yet: it keeps only money that reaches candidates.
 *
 * These rows were computed once, on Dec 22, 2026, from the FEC 2026 bulk files (indiv26 and oth26,
 * data as of Dec 20, 2026) for two committees, so the draft can show the section on real figures.
 * Individuals are grouped by reported employer and never named. Organizations are non-individual
 * contributors (entity type ORG, PAC, COM and others) by name; committees are transfers in (18K, 18G,
 * 18J, 15Z). Refunds (20Y, 22Y) count as minus their amount. Memo entries are not counted.
 * Replace with a rollup written by the ingest (see docs/design-drafts/donors.md) before launch.
 */

export interface FundedByRow {
  name: string
  fec_id?: string
  amount: number
  count: number
  filing_id: string
}

export interface FundedByGroup {
  rows: FundedByRow[]
  total: number
  /** Contributions counted. */
  count: number
  /** Employers, organizations or committees counted. */
  groups: number
  filing_id: string | null
}

export interface FundedBy {
  fec_id: string
  as_of: string
  employers: FundedByGroup
  organizations: FundedByGroup
  committees: FundedByGroup
}

export const FUNDED_BY_FIXTURE: Record<string, FundedBy> = {
  'national-association-of-realtors-political-action-committee': {
    fec_id: 'C00030718',
    as_of: '2026-12-20',
    employers: {
      rows: [
        {
          name: 'COLDWELL BANKER REALTY',
          amount: 77393.0,
          count: 400,
          filing_id: '2030315'
        },
        {
          name: 'BERKSHIRE HATHAWAY HOMESERVICE',
          amount: 68410.0,
          count: 294,
          filing_id: '2030315'
        },
        {
          name: 'KELLER WILLIAMS REALTY',
          amount: 41678.0,
          count: 188,
          filing_id: '2030315'
        },
        {
          name: 'NATIONAL ASSOCIATION OF REALTORS',
          amount: 36990.0,
          count: 252,
          filing_id: '2030315'
        },
        {
          name: 'COMPASS',
          amount: 36104.0,
          count: 111,
          filing_id: '2030315'
        },
        {
          name: 'EXP REALTY',
          amount: 31741.0,
          count: 120,
          filing_id: '2030315'
        },
        {
          name: 'EXP REALTY, LLC',
          amount: 29916.0,
          count: 134,
          filing_id: '2030315'
        },
        {
          name: 'EXP REALTY LLC',
          amount: 24647.0,
          count: 134,
          filing_id: '2030315'
        },
        {
          name: 'NATIONAL ASSOCIATION OF REALTO',
          amount: 21761.0,
          count: 194,
          filing_id: '2030315'
        },
        {
          name: 'REAL BROKER, LLC',
          amount: 18887.0,
          count: 103,
          filing_id: '2030315'
        }
      ],
      total: 6166736.0,
      count: 27606,
      groups: 6118,
      filing_id: '2030315'
    },
    organizations: {
      rows: [],
      total: 0,
      count: 0,
      groups: 0,
      filing_id: null
    },
    committees: {
      rows: [
        {
          name: 'CREPAC FEDERAL',
          fec_id: 'C00083279',
          amount: 2512915.0,
          count: 2,
          filing_id: '1953341'
        },
        {
          name: 'TEXAS ASSOCIATION OF REALTORS FEDERAL PAC',
          fec_id: 'C00363986',
          amount: 733705.0,
          count: 1,
          filing_id: '1892843'
        },
        {
          name: 'TEXAS ASSOCIATION OF REALTORS FEDERAL POLITICAL ACTION COMMITTEE-FEDPAC',
          fec_id: 'C00363986',
          amount: 711000.0,
          count: 1,
          filing_id: '1983596'
        }
      ],
      total: 3957620.0,
      count: 4,
      groups: 2,
      filing_id: '1983596'
    }
  },
  'lcv-victory-fund': {
    fec_id: 'C00486845',
    as_of: '2026-12-20',
    employers: {
      rows: [
        {
          name: 'NOT-EMPLOYED',
          amount: 910308.0,
          count: 1604,
          filing_id: '2013650'
        },
        {
          name: 'PILOT HOUSE ASSOCIATES LLC',
          amount: 600000.0,
          count: 1,
          filing_id: '2013650'
        },
        {
          name: 'LAUFER WIND GROUP',
          amount: 375000.0,
          count: 1,
          filing_id: '2000117'
        },
        {
          name: 'RANDALL APPAREL',
          amount: 375000.0,
          count: 1,
          filing_id: '2000117'
        },
        {
          name: 'MARISLA FOUNDATION',
          amount: 300000.0,
          count: 1,
          filing_id: '1984506'
        },
        {
          name: 'SELF-EMPLOYED',
          amount: 184675.0,
          count: 430,
          filing_id: '2013650'
        },
        {
          name: 'FRED F. FRENCH CO.',
          amount: 115000.0,
          count: 21,
          filing_id: '2013650'
        },
        {
          name: 'LEHBROS, LTD',
          amount: 40000.0,
          count: 1,
          filing_id: '2000117'
        },
        {
          name: 'CLARK FARM',
          amount: 40000.0,
          count: 1,
          filing_id: '2013650'
        },
        {
          name: 'BERKLEE COLLEGE OF MUSIC',
          amount: 40000.0,
          count: 2,
          filing_id: '2000117'
        }
      ],
      total: 3151985.0,
      count: 2869,
      groups: 135,
      filing_id: '2013650'
    },
    organizations: {
      rows: [
        {
          name: 'LEAGUE OF CONSERVATION VOTERS, INC.',
          amount: 18020601.0,
          count: 3,
          filing_id: '2000117'
        },
        {
          name: 'DEMOCRACY PAC',
          amount: 500000.0,
          count: 1,
          filing_id: '1984506'
        },
        {
          name: 'GREEN ADVOCACY PROJECT',
          amount: 300000.0,
          count: 2,
          filing_id: '2000117'
        },
        {
          name: 'CLEAN AND PROSPEROUS AMERICA PAC',
          amount: 100000.0,
          count: 1,
          filing_id: '2008813'
        },
        {
          name: 'ARTICLE ONE PAC',
          amount: 55636.0,
          count: 2,
          filing_id: '2013650'
        },
        {
          name: 'AMALGAMATED INVESTMENT SERVICES',
          amount: 3612.0,
          count: 1,
          filing_id: '1945911'
        }
      ],
      total: 18979849.0,
      count: 12,
      groups: 7,
      filing_id: '2013650'
    },
    committees: {
      rows: [],
      total: 0,
      count: 0,
      groups: 0,
      filing_id: null
    }
  }
}
