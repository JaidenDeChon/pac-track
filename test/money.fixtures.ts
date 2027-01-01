import type { CampaignSummary, CommitteeDonor, IndividualDonor, JurisdictionMoney, MoneyTotals, OfficialRecord } from '../shared/types/official'
import type { DonorFunding, DonorProfile, DonorRecipient } from '../shared/types/donor'
import type { RaceCandidate, RaceRecord } from '../shared/types/race'

const AS_OF = '2026-12-20'
const FILING = '2032630'

/** Outside spending and joint fundraising are not on file. The candidate's own money is on file, with no filing. */
export const totals: MoneyTotals = {
  direct_individual: 460_788, direct_individual_count: 900, direct_pac: 510_961, direct_pac_count: 300, direct_party: 0, direct_party_count: 0,
  direct_as_of: AS_OF, direct_filing_id: FILING, earmarked: 1_480_000.5, earmarked_count: 40_000, earmarked_as_of: AS_OF, earmarked_filing_id: '2023487',
  outside_support: 0, outside_support_count: 0, outside_oppose: 0, outside_oppose_count: 0, outside_as_of: null, outside_filing_id: null,
  candidate_contributions: 0, candidate_contributions_count: 0, candidate_loans: 0, candidate_loans_count: 0,
  candidate_loan_repayments: 0, candidate_loan_repayments_count: 0, self_as_of: AS_OF, self_filing_id: null,
  jfc_transfers: 0, jfc_transfers_count: 0, jfc_as_of: null, jfc_filing_id: null,
  coordinated_party: 0, coordinated_party_count: 0, coordinated_as_of: null, coordinated_filing_id: null,
  own_committee_transfers: 25_000, own_committee_transfers_count: 1, own_transfers_as_of: AS_OF, own_transfers_filing_id: '1900001'
}

export const summary = (over: Partial<CampaignSummary> = {}): CampaignSummary => ({
  cycle: 2026, fec_candidate_id: 'S4AZ00139', coverage_end_on: '2026-09-30', receipts: 4_841_014.45, individual_contributions: 3_893_440.24,
  committee_contributions: 503_162.83, party_contributions: 0, candidate_contributions: 0, candidate_loans: 0, other_loans: 0,
  transfers_from_authorized: 351_384.63, individual_refunds: 0, committee_refunds: 0, disbursements: 2_808_751.97,
  cash_start: 211_152.7, cash_end: 2_243_415.18, debts: 0, as_of: '2026-12-29', source_file: 'weball26', ...over
})
/** One committee behind two candidate IDs, as the FEC file lists it. */
export const listedTwice = [summary({ fec_candidate_id: 'H4AZ07043' }), summary()]

const pac = (name: string, over: Partial<CommitteeDonor> = {}): CommitteeDonor => ({
  slug: name.toLowerCase(), name, fec_id: 'C00000001', committee_type: 'Q', designation: null, org_type: null, connected_org: null, state: 'dc',
  is_party: false, direct: 5000, direct_count: 1, jfc: 0, jfc_count: 0, earmarked: 0, earmarked_count: 0, first_on: '2025-03-01', last_on: '2026-02-01',
  as_of: AS_OF, filing_id: FILING, ...over
})

export const NAMED_DONOR: IndividualDonor = {
  slug: 'pat-example', name: 'EXAMPLE, PAT', employer: 'ACME WIDGETS', occupation: 'WELDER', city: 'TUCSON', state: 'az', direct: 3500, direct_count: 1,
  earmarked: 0, earmarked_count: 0, first_on: '2025-03-01', last_on: '2025-03-01', as_of: AS_OF, filing_id: FILING
}

export const money: JurisdictionMoney = {
  jurisdiction: 'us',
  totals,
  pacs: [pac('REFUNDED PAC', { direct: -1000 }), pac('=HYPERLINK("x") PAC', { direct: 10_000 }), pac('STATE PARTY', { is_party: true })],
  individuals: [NAMED_DONOR],
  individual_stats: { count: 1, direct: 3500, direct_donors: 1, earmarked: 0, earmarked_donors: 0 },
  employers: [{ employer: '', direct: 900, direct_count: 4, earmarked: 0, earmarked_count: 0, as_of: AS_OF, filing_id: FILING }],
  employer_stats: { count: 651, direct: 900, earmarked: 0, as_of: AS_OF },
  states: [{ state: 'az', direct: 900, direct_count: 4, earmarked: 50, earmarked_count: 2, as_of: AS_OF, filing_id: FILING }],
  spenders: [{ slug: 'somos-pac', name: 'SOMOS PAC', fec_id: 'C00724203', committee_type: 'O', state: 'dc', supports: 250_000, supports_count: 1, opposes: 0, opposes_count: 0, as_of: '2026-12-28', filing_id: '1864937' }],
  spender_stats: { supporting: 1, opposing: 0 }
}

export const record: OfficialRecord = {
  person: { slug: 'ruben-gallego', full_name: 'Ruben Gallego', first_name: 'Ruben', last_name: 'Gallego', suffix: null, nickname: null, photo_path: null, photo_credit: null, photo_source_url: null },
  cycle: 2026,
  cycles: [2026],
  terms: [{ jurisdiction: 'us', chamber: 'upper', state: 'az', district: null, party: 'DEM', caucus: null, start: '2025-01-03', end: '2031-01-03', website: null }],
  candidacies: [],
  ids: [],
  doubts: [],
  committees: [],
  summaries: listedTwice,
  money: [money]
}

const recipient = (over: Partial<DonorRecipient>): DonorRecipient => ({
  slug: 'a', full_name: 'Alex Able', first_name: 'Alex', last_name: 'Able', party: 'DEM', jurisdiction: 'us', chamber: 'lower', state: 'az', district: '07', in_office: true,
  direct: 0, direct_count: 0, jfc: 0, jfc_count: 0, first_on: null, last_on: null, gift_as_of: null, gift_filing_id: null,
  supports: 0, supports_count: 0, opposes: 0, opposes_count: 0, spend_as_of: null, spend_filing_id: null, ...over
})

/** Gave to one candidate and spent for another; nothing through joint fundraising. */
export const donor: DonorProfile = {
  committee: {
    slug: 'nar-pac', name: 'NATIONAL ASSOCIATION OF REALTORS PAC', fec_id: 'C00030718', jurisdiction: 'us', state_filer_id: null, committee_type: 'Q', designation: 'B',
    org_type: 'T', connected_org: null, party: null, state: 'il', website: null, kind: 'pac', as_of: AS_OF, source_filing_id: null, logo_path: null
  },
  cycle: 2026,
  cycles: [2026],
  totals: {
    direct: 5000, direct_count: 1, direct_recipients: 1, direct_as_of: AS_OF, direct_filing_id: '2030315', jfc: 0, jfc_count: 0, jfc_recipients: 0, jfc_as_of: null, jfc_filing_id: null,
    supports: 90_000, supports_count: 2, supports_recipients: 1, opposes: 0, opposes_count: 0, opposes_recipients: 0, outside_as_of: '2026-12-29', outside_filing_id: '2001198'
  },
  recipients: [
    recipient({ direct: 5000, direct_count: 1, gift_as_of: AS_OF, gift_filing_id: '2030315' }),
    recipient({ slug: 'b', full_name: 'Blair Baker', party: null, supports: 90_000, supports_count: 2, spend_as_of: '2026-12-29', spend_filing_id: '2001198' })
  ],
  gift_months: [{ month: '2026-02', amount: 5000, count: 1, as_of: AS_OF, filing_id: '2030315' }],
  spend_months: [{ month: '2026-10', supports: 90_000, opposes: 0, count: 2, as_of: '2026-12-29', filing_id: '2001198' }]
}

/** One named donor, one employer, and a committee whose filings give its name and no FEC ID, by two kinds of money. */
export const funding: DonorFunding = {
  cycle: 2026,
  jurisdiction: 'us',
  loaded_as_of: AS_OF,
  candidate: null,
  reported: { receipts: 90_000, coverage_end_on: '2026-11-23', as_of: AS_OF, source_file: 'webk26' },
  lists: [
    { giver: 'individual', money: 'direct', amount: 3500, gifts: 1, funders: 1, last_on: '2025-03-01', as_of: AS_OF, filing_id: FILING,
      rows: [{ name: NAMED_DONOR.name, employer: NAMED_DONOR.employer!, occupation: NAMED_DONOR.occupation!, amount: 3500, gifts: 1, filing_id: FILING }] },
    { giver: 'employer', money: 'direct', amount: 900, gifts: 3, funders: 2, last_on: '2025-04-01', as_of: AS_OF, filing_id: FILING,
      rows: [{ name: 'RETIRED', amount: 700, gifts: 2, first_on: '2025-03-01', last_on: '2025-04-01', filing_id: FILING }] },
    { giver: 'committee', money: 'transfer', amount: 40_000, gifts: 2, funders: 1, last_on: '2025-05-01', as_of: AS_OF, filing_id: FILING,
      rows: [{ name: 'EASTERN STATES PAC', slug: 'eastern-states-pac', fec_id: 'C00000002', linked_by_name: true, amount: 40_000, gifts: 2, filing_id: FILING }] }
  ]
}

const candidate = (over: Partial<RaceCandidate>): RaceCandidate => ({
  slug: 'ruben-gallego', full_name: 'Ruben Gallego', first_name: 'Ruben', last_name: 'Gallego', suffix: null, photo_path: null, party: 'DEM', status: 'challenger', on_ballot: null,
  withdrew_on: null, result: null, holds_seat: false, totals, summaries: listedTwice, in_state: null, call: null, ...over
})

export const race: RaceRecord = {
  race: { jurisdiction: 'us', state: 'az', chamber: 'lower', district: '06', year: 2026, election_type: 'general', election_date: null, office_slug: 'house-06' },
  years: [2026],
  holders: [],
  candidates: [candidate({}), candidate({ slug: 'casey-cole', full_name: 'Casey Cole', first_name: 'Casey', last_name: 'Cole', party: 'REP', totals: null, summaries: [] })],
  spenders: [{ slug: 'hmp', name: 'HMP', fec_id: 'C00495028', committee_type: 'W', rows: [{ slug: 'ruben-gallego', supports: 0, supports_count: 0, opposes: 3_899_909.53, opposes_count: 66, as_of: '2026-12-28', filing_id: '2044083' }] }],
  shared_pacs: []
}
