import type { DonorTotals } from '#shared/types/donor'
import type { MoneyTotals } from '#shared/types/official'

/** One kind of money for a person or a committee, with its own data date and filing. Never added to another. */
export interface MoneyFigure {
  key: string
  label: string
  amount: number
  count: number
  /** Null when this kind of money is not on file. */
  asOf: string | null
  filing: string | null
  /** What the figure is, for its ⓘ. */
  note: string
}

type FigureParts = [key: string, label: string, amount: number, count: number, asOf: string | null, filing: string | null, note: string]
const toFigure = ([key, label, amount, count, asOf, filing, note]: FigureParts): MoneyFigure =>
  ({ key, label, amount: Number(amount) || 0, count: Number(count) || 0, asOf, filing, note })

/** The five kinds that lead a record page (DESIGN.md, Official record page). */
export function mainFigures(t: MoneyTotals): MoneyFigure[] {
  const figures: FigureParts[] = [
    ['pac', 'From PACs', t.direct_pac, t.direct_pac_count, t.direct_as_of, t.direct_filing_id,
      'Direct contributions from PACs and other non-party committees, net of refunds. Gifts routed through a joint fundraising committee are not included.'],
    ['ind', 'From individuals', t.direct_individual, t.direct_individual_count, t.direct_as_of, t.direct_filing_id,
      'Itemized contributions individuals gave the campaign directly, net of refunds. Campaigns need not itemize donors who give $200 or less in a cycle, so most of that money is not in this figure.'],
    ['conduit', 'Via conduits', t.earmarked, t.earmarked_count, t.earmarked_as_of, t.earmarked_filing_id,
      'Individual contributions passed through a conduit such as ActBlue or WinRed, from the campaign\'s own report. Counted once, net of refunds.'],
    ['ofor', 'Outside spending for', t.outside_support, t.outside_support_count, t.outside_as_of, t.outside_filing_id,
      'Independent expenditures supporting the candidate, from 24- and 48-hour reports. Spent by others, not received by the campaign.'],
    ['oagainst', 'Outside spending against', t.outside_oppose, t.outside_oppose_count, t.outside_as_of, t.outside_filing_id,
      'Independent expenditures opposing the candidate, from 24- and 48-hour reports.']
  ]
  return figures.map(toFigure)
}

/** Every other kind on file for a campaign, zero or not. */
export function otherFigures(t: MoneyTotals): MoneyFigure[] {
  const figures: FigureParts[] = [
    ['party', 'From party committees', t.direct_party, t.direct_party_count, t.direct_as_of, t.direct_filing_id,
      'Direct contributions from party committees, net of refunds.'],
    ['self', 'Candidate\'s own money', t.candidate_contributions, t.candidate_contributions_count, t.self_as_of, t.self_filing_id,
      'Contributions the candidate made to their own campaign.'],
    ['loans', 'Loans from the candidate', t.candidate_loans, t.candidate_loans_count, t.self_as_of, t.self_filing_id,
      'Loans the candidate made to the campaign. A loan can be repaid, so it is not counted as a contribution.'],
    ['repay', 'Loan repayments to the candidate', t.candidate_loan_repayments, t.candidate_loan_repayments_count, t.self_as_of, t.self_filing_id,
      'Repayments of the candidate\'s loans by the campaign.'],
    ['jfc', 'Joint fundraising transfers', t.jfc_transfers, t.jfc_transfers_count, t.jfc_as_of, t.jfc_filing_id,
      'Transfers in from joint fundraising committees, as the campaign reported them.'],
    ['own', 'From the candidate\'s other campaigns', t.own_committee_transfers, t.own_committee_transfers_count, t.own_transfers_as_of, t.own_transfers_filing_id,
      'Money from the candidate\'s own other campaign committees, such as an earlier campaign or a campaign for another office. It moves within the candidate\'s campaigns, so it is not counted as PAC money.'],
    ['coord', 'Coordinated party spending', t.coordinated_party, t.coordinated_party_count, t.coordinated_as_of, t.coordinated_filing_id,
      'Coordinated party expenditures: spent by a party committee in coordination with the campaign, not received by it.']
  ]
  return figures.map(toFigure)
}

/** A committee figure also says how many candidates it reached. */
export interface DonorFigure extends MoneyFigure {
  people: number
}

/** The three kinds that lead a donor page (DESIGN.md, Donor page). */
export function donorFigures(t: DonorTotals): DonorFigure[] {
  return [
    {
      ...toFigure(['to', 'To candidates', t.direct, t.direct_count, t.direct_as_of, t.direct_filing_id,
        'Direct contributions to candidates\' committees, net of refunds. Gifts through joint fundraising committees and transfers to the committee\'s own candidate are not included.']),
      people: t.direct_recipients
    },
    {
      ...toFigure(['sup', 'Spent supporting', t.supports, t.supports_count, t.outside_as_of, t.outside_filing_id,
        'Independent expenditures supporting candidates, from 24- and 48-hour reports. Spent by this committee, not given to the campaigns.']),
      people: t.supports_recipients
    },
    {
      ...toFigure(['opp', 'Spent opposing', t.opposes, t.opposes_count, t.outside_as_of, t.outside_filing_id,
        'Independent expenditures opposing candidates, from 24- and 48-hour reports.']),
      people: t.opposes_recipients
    }
  ]
}

/** The committee's share of gifts it routed through joint fundraising committees, its own figure. */
export function donorJointFundraising(t: DonorTotals): DonorFigure {
  return {
    ...toFigure(['jfc', 'Through joint fundraising', t.jfc, t.jfc_count, t.jfc_as_of, t.jfc_filing_id,
      'This committee\'s share of its gifts to joint fundraising committees that reached candidates. Kept apart from direct contributions.']),
    people: t.jfc_recipients
  }
}
