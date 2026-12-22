/*
 * FIXTURE, not live data. "Funded by" on the donor page needs receipts of the committee itself
 * (FEC indiv file rows to the committee, and the oth file's transfers in), which the ingest does
 * not load into the database yet: it keeps only money that reaches candidates.
 *
 * These rows were computed once, on Dec 22, 2026, from the FEC 2026 bulk files (indiv26 and oth26,
 * data as of Dec 20, 2026) for two committees, so the draft can show the section on real figures.
 * Individuals are named only when they gave the committee $1,000 or more in the cycle (one donor is a
 * normalized name and ZIP5, as the ingest keys donors), with only what the page shows: name, employer
 * and occupation as filed on their latest contribution, amount, dates and filing. No address, city or
 * ZIP is kept. Everyone else is grouped by reported employer. Organizations are non-individual
 * contributors (entity type ORG, PAC, COM and others) by name; committees are transfers in (18K, 18G,
 * 18J, 15Z). Refunds (20Y, 22Y) count as minus their amount. Memo entries are not counted.
 * Replace with a rollup written by the ingest (see docs/design-drafts/donors.md) before launch.
 */

export interface FundedByRow {
  name: string
  fec_id?: string
  /** Named individuals only: as filed on their latest contribution. */
  employer?: string
  occupation?: string
  first_on?: string
  last_on?: string
  amount: number
  count: number
  filing_id: string
}

export interface FundedByGroup {
  rows: FundedByRow[]
  total: number
  /** Contributions counted. */
  count: number
  /** Donors, employers, organizations or committees counted. */
  groups: number
  filing_id: string | null
}

export interface FundedBy {
  fec_id: string
  as_of: string
  /** Individuals who gave $1,000 or more, by name. */
  individuals: FundedByGroup
  /** Individuals who gave less, by employer. */
  employers: FundedByGroup
  organizations: FundedByGroup
  committees: FundedByGroup
}

export const FUNDED_BY_FIXTURE: Record<string, FundedBy> = {
  'national-association-of-realtors-political-action-committee': {
    fec_id: 'C00030718',
    as_of: '2026-12-20',
    individuals: {
      rows: [
        {
          name: 'FELIX, CHRISTOPHER K.',
          amount: 10000.0,
          count: 2,
          filing_id: '1953341',
          employer: 'CENTURY 21 REALTY MANAGEMENT',
          occupation: 'REAL ESTATE BROKER',
          first_on: '2025-03-05',
          last_on: '2026-02-23'
        },
        {
          name: 'ZWAHLEN, BARRY',
          amount: 10000.0,
          count: 6,
          filing_id: '1948540',
          employer: 'BROKERIN TRUST - BARRY ZWAHLEN',
          occupation: 'REAL ESTATE BROKER',
          first_on: '2025-01-12',
          last_on: '2026-01-09'
        },
        {
          name: 'WRIGHT, NYKIA',
          amount: 9419.0,
          count: 16,
          filing_id: '2030315',
          employer: 'NATIONAL ASSOCIATION OF REALTO',
          occupation: 'CHIEF EXECUTIVE OFFICER',
          first_on: '2025-10-31',
          last_on: '2026-09-30'
        },
        {
          name: 'CHISM, CHAD',
          amount: 7780.0,
          count: 5,
          filing_id: '1953341',
          employer: 'KELLER WILLIAMS LAFAYETTE',
          occupation: 'REAL ESTATE BROKER',
          first_on: '2025-06-11',
          last_on: '2026-02-03'
        },
        {
          name: 'OSTOVICH, DAWN',
          amount: 7541.0,
          count: 6,
          filing_id: '2012304',
          employer: 'OSTO PROPERTY MANAGEMENT',
          occupation: 'REAL ESTATE BROKER',
          first_on: '2025-01-27',
          last_on: '2026-07-13'
        },
        {
          name: 'ROSENTHALL, LINDA A',
          amount: 7495.0,
          count: 11,
          filing_id: '2007158',
          employer: 'ROSENTHALL REALTY GROUP',
          occupation: 'REAL ESTATE BROKER',
          first_on: '2025-03-21',
          last_on: '2026-06-26'
        },
        {
          name: 'KOBERNUS, AUBRIE',
          amount: 7000.0,
          count: 2,
          filing_id: '1948540',
          employer: 'RLI - REALTORS LAND INSTITUTE',
          occupation: 'CHIEF EXECUTIVE OFFICER',
          first_on: '2025-04-08',
          last_on: '2026-01-14'
        },
        {
          name: 'JULIAN, PETER',
          amount: 6495.0,
          count: 3,
          filing_id: '2012304',
          employer: 'PATHFINDER REALTY INC.',
          occupation: 'REAL ESTATE BROKER',
          first_on: '2025-05-01',
          last_on: '2026-07-12'
        },
        {
          name: 'CHEATLEY, KRISTIN',
          amount: 6378.0,
          count: 2,
          filing_id: '2030315',
          employer: 'EXP REALTY',
          occupation: 'REAL ESTATE BROKER',
          first_on: '2025-04-23',
          last_on: '2026-09-23'
        },
        {
          name: 'KISH, JESSICA A',
          amount: 6321.0,
          count: 11,
          filing_id: '2030315',
          employer: 'NEW CHAPTER REAL ESTATE',
          occupation: 'REAL ESTATE BROKER',
          first_on: '2025-01-25',
          last_on: '2026-08-28'
        }
      ],
      total: 2101452.0,
      count: 5492,
      groups: 1274,
      filing_id: '2030315'
    },
    employers: {
      rows: [
        {
          name: 'COLDWELL BANKER REALTY',
          amount: 52431.0,
          count: 339,
          filing_id: '2030315'
        },
        {
          name: 'BERKSHIRE HATHAWAY HOMESERVICE',
          amount: 39344.0,
          count: 212,
          filing_id: '2030315'
        },
        {
          name: 'KELLER WILLIAMS REALTY',
          amount: 26774.0,
          count: 146,
          filing_id: '2030315'
        },
        {
          name: 'COMPASS',
          amount: 26352.0,
          count: 99,
          filing_id: '2030315'
        },
        {
          name: 'EXP REALTY',
          amount: 21072.0,
          count: 115,
          filing_id: '2030315'
        },
        {
          name: 'EXP REALTY, LLC',
          amount: 19686.0,
          count: 98,
          filing_id: '2030315'
        },
        {
          name: 'EXP REALTY LLC',
          amount: 19658.0,
          count: 121,
          filing_id: '2030315'
        },
        {
          name: 'REAL BROKER, LLC',
          amount: 18131.0,
          count: 117,
          filing_id: '2030315'
        },
        {
          name: 'LONG & FOSTER REAL ESTATE',
          amount: 12311.0,
          count: 40,
          filing_id: '2030315'
        },
        {
          name: 'RE/MAX RESULTS',
          amount: 11295.0,
          count: 57,
          filing_id: '2030315'
        }
      ],
      total: 4065284.0,
      count: 22114,
      groups: 5452,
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
          amount: 2512915.0,
          count: 2,
          filing_id: '1953341',
          fec_id: 'C00083279'
        },
        {
          name: 'TEXAS ASSOCIATION OF REALTORS FEDERAL PAC',
          amount: 733705.0,
          count: 1,
          filing_id: '1892843',
          fec_id: 'C00363986'
        },
        {
          name: 'TEXAS ASSOCIATION OF REALTORS FEDERAL POLITICAL ACTION COMMITTEE-FEDPAC',
          amount: 711000.0,
          count: 1,
          filing_id: '1983596',
          fec_id: 'C00363986'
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
    individuals: {
      rows: [
        {
          name: 'HOSTETTER, AMOS',
          amount: 600000.0,
          count: 1,
          filing_id: '2013650',
          employer: 'PILOT HOUSE ASSOCIATES LLC',
          occupation: 'CHAIRMAN',
          first_on: '2026-08-10',
          last_on: '2026-08-10'
        },
        {
          name: 'LAUFER, ERIC',
          amount: 375000.0,
          count: 1,
          filing_id: '2000117',
          employer: 'LAUFER WIND GROUP',
          occupation: 'FILM PRODUCER',
          first_on: '2026-06-04',
          last_on: '2026-06-04'
        },
        {
          name: 'RANDALL, GIOVANNA',
          amount: 375000.0,
          count: 1,
          filing_id: '2000117',
          employer: 'RANDALL APPAREL',
          occupation: 'DESIGNER',
          first_on: '2026-06-04',
          last_on: '2026-06-04'
        },
        {
          name: 'EARHART, ANNE',
          amount: 300000.0,
          count: 1,
          filing_id: '1984506',
          employer: 'MARISLA FOUNDATION',
          occupation: 'FOUNDER',
          first_on: '2026-05-21',
          last_on: '2026-05-21'
        },
        {
          name: 'DELANEY, SARAH',
          amount: 250000.0,
          count: 1,
          filing_id: '1948688',
          employer: 'NOT-EMPLOYED',
          occupation: 'RETIRED',
          first_on: '2026-01-09',
          last_on: '2026-01-09'
        },
        {
          name: 'MALLOY, TIMON',
          amount: 115000.0,
          count: 21,
          filing_id: '2013650',
          employer: 'FRED F. FRENCH CO.',
          occupation: 'REAL ESTATE',
          first_on: '2025-01-10',
          last_on: '2026-08-10'
        },
        {
          name: 'ROGERS, WILLIAM',
          amount: 60000.0,
          count: 21,
          filing_id: '2013650',
          employer: 'NOT-EMPLOYED',
          occupation: 'RETIRED',
          first_on: '2025-01-29',
          last_on: '2026-08-29'
        },
        {
          name: 'BARRON, THOMAS',
          amount: 50000.0,
          count: 1,
          filing_id: '2008813',
          employer: 'SELF-EMPLOYED',
          occupation: 'AUTHOR',
          first_on: '2026-07-21',
          last_on: '2026-07-21'
        },
        {
          name: 'LINDEN, LARRY',
          amount: 50000.0,
          count: 1,
          filing_id: '1955155',
          employer: 'NOT-EMPLOYED',
          occupation: 'RETIRED',
          first_on: '2026-02-13',
          last_on: '2026-02-13'
        },
        {
          name: 'ROCKEFELLER, LARRY',
          amount: 50000.0,
          count: 1,
          filing_id: '1955155',
          employer: 'NOT-EMPLOYED',
          occupation: 'RETIRED',
          first_on: '2026-02-03',
          last_on: '2026-02-03'
        }
      ],
      total: 3053885.0,
      count: 969,
      groups: 141,
      filing_id: '2013650'
    },
    employers: {
      rows: [
        {
          name: 'NOT-EMPLOYED',
          amount: 60398.0,
          count: 1123,
          filing_id: '2013650'
        },
        {
          name: 'SELF-EMPLOYED',
          amount: 11395.0,
          count: 269,
          filing_id: '2013650'
        },
        {
          name: 'GOOGLE',
          amount: 1100.0,
          count: 13,
          filing_id: '2013650'
        },
        {
          name: 'UNIVERSITY OF CALIFORNIA',
          amount: 950.0,
          count: 17,
          filing_id: '2013650'
        },
        {
          name: 'TERRACYCLE, INC',
          amount: 825.0,
          count: 11,
          filing_id: '1968742'
        },
        {
          name: 'AVANTEC MANUFACTURING INC.',
          amount: 800.0,
          count: 8,
          filing_id: '1945909'
        },
        {
          name: 'SOUTHERN ENVIRONMENTAL LAW CENTER',
          amount: 700.0,
          count: 3,
          filing_id: '2008813'
        },
        {
          name: 'UNIVERSITY OF ALASKA FAIRBANKS',
          amount: 600.0,
          count: 12,
          filing_id: '2013650'
        },
        {
          name: 'UNIV. OF TENNESSEE',
          amount: 600.0,
          count: 12,
          filing_id: '2013650'
        },
        {
          name: 'EDINA REALTY',
          amount: 600.0,
          count: 12,
          filing_id: '2013650'
        }
      ],
      total: 98100.0,
      count: 1900,
      groups: 92,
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
