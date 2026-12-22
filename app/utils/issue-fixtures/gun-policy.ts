/*
 * FIXTURE, not read from the database: the gun policy issue page while tags and roll calls are not
 * loaded. Bills, votes and positions below were checked against their sources on Dec 22, 2026;
 * money comes from gun-policy.data.ts (FEC file pas226). Replace with a database read
 * (tags, bill_issues, roll_calls) once those load.
 */
import type { IssuePage } from '#shared/types/issue'
import { GUN_POLICY_DATA } from './gun-policy.data'

const CHECKED = '2026-12-22'

export const GUN_POLICY: IssuePage = {
  slug: 'gun-policy',
  name: 'Gun policy',
  scope: 'Bills are filed under this issue when the Congressional Research Service lists "Firearms and explosives" among their legislative subjects.',
  scopeSource: { label: 'Congress.gov legislative subject terms', url: 'https://www.congress.gov/help/field-values/legislative-subject-terms' },
  cycle: 2026,
  moneyAsOf: '2026-12-20',
  moneyFile: 'FEC file pas226',
  anchorBill: 's2938-117',
  groups: [
    { key: 'everytown', name: 'Everytown for Gun Safety', committees: [
      { committeeId: 'C00640086', name: 'Everytown for Gun Safety Action Fund PAC' },
      { committeeId: 'C00688655', name: 'Everytown for Gun Safety Victory Fund' }
    ] },
    { key: 'giffords', name: 'Giffords', committees: [{ committeeId: 'C00540443', name: 'Giffords PAC' }] },
    { key: 'brady', name: 'Brady', committees: [{ committeeId: 'C00674093', name: 'Brady PAC' }] },
    { key: 'nra', name: 'National Rifle Association', committees: [
      { committeeId: 'C00053553', name: 'NRA Political Victory Fund' }
    ] }
  ],
  bills: [
    {
      key: 's2938-117',
      number: 'S. 2938',
      congress: 117,
      title: 'Bipartisan Safer Communities Act',
      status: 'Signed into law June 25, 2022 (Public Law 117-159)',
      doesLine: 'Checks juvenile records for gun buyers aged 18 to 20, sets penalties for straw purchases and gun trafficking, extends the domestic violence gun ban to dating partners, and funds mental health and school programs.',
      costLine: 'CBO: Division A adds $7.5 billion in 2022 budget authority.',
      sources: [
        { label: 'CRS report R47310, section-by-section summary', url: 'https://www.congress.gov/crs_external_products/R/PDF/R47310/R47310.2.pdf', date: '2022-11-17' },
        { label: 'CBO estimate, as entered in the Congressional Record', url: 'https://www.govinfo.gov/content/pkg/CREC-2022-06-23/html/CREC-2022-06-23-pt1-PgS3151.htm', date: '2022-06-23' }
      ],
      votes: [
        { chamber: 'senate', date: '2022-06-23', yea: 65, nay: 33, notVoting: 2, rollCall: 'Senate roll call 242', source: { label: 'Senate roll call 242, 117th Congress', url: 'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1172/vote_117_2_00242.htm' } },
        { chamber: 'house', date: '2022-06-24', yea: 234, nay: 193, rollCall: 'House roll call 299', source: { label: 'House roll call 299, 2022', url: 'https://clerk.house.gov/Votes/2022299' } }
      ],
      moneyChamber: 'senate'
    },
    {
      key: 'hr38-119',
      number: 'H.R. 38',
      congress: 119,
      title: 'Constitutional Concealed Carry Reciprocity Act',
      status: 'Reported by the House Judiciary Committee, 18 to 9; no floor vote on record',
      doesLine: 'Lets a person with a home-state concealed carry license and photo ID carry a concealed handgun in other states that allow concealed carry, except where property owners or governments bar guns.',
      costLine: null,
      sources: [
        { label: 'Bill text as reported (H. Rept. 119-337)', url: 'https://www.govinfo.gov/content/pkg/BILLS-119hr38rh/html/BILLS-119hr38rh.htm', date: '2025-10-03' }
      ],
      votes: []
    }
  ],
  tags: [
    { group: 'everytown', bill: 's2938-117', stance: 'supports', checkedOn: CHECKED, verification: 'confirmed',
      source: { label: 'Everytown press release', url: 'https://www.everytown.org/press/massive-victory-for-gun-safety-everytown-moms-demand-action-celebrate-senate-passage-of-bipartisan-safer-communities-act/', date: '2022-06-24' },
      excerpt: 'celebrating the U.S. Senate passing the Bipartisan Safer Communities Act.' },
    { group: 'giffords', bill: 's2938-117', stance: 'supports', checkedOn: CHECKED, verification: 'confirmed',
      source: { label: 'Giffords press release', url: 'https://giffords.org/press-release/2022/06/coming-together-to-save-lives-giffords-applauds-historic-senate-passage-of-bipartisan-gun-violence-prevention-package/', date: '2022-06-23' },
      excerpt: 'We look forward to seeing this bill pass the House and be signed into law.' },
    { group: 'brady', bill: 's2938-117', stance: 'supports', checkedOn: CHECKED, verification: 'confirmed',
      source: { label: 'Brady press release', url: 'https://bradyunited.org/about-us/press/brady-applauds-the-u-s-senate-for-passing-historic-bipartisan-gun-violence-prevention-legislation', date: '2022-06-23' },
      excerpt: 'Today, Brady applauds the U.S. Senate for passing the Safer Communities Act.' },
    { group: 'nra', bill: 's2938-117', stance: 'opposes', checkedOn: CHECKED, verification: 'confirmed',
      source: { label: 'NRA-ILA statement', url: 'https://www.nraila.org/articles/20220621/nra-announces-opposition-to-senate-gun-control-legislation', date: '2022-06-21' },
      excerpt: 'However, we will oppose this gun control legislation because it falls short at every level.' },
    { group: 'nra', bill: 'hr38-119', stance: 'supports', checkedOn: CHECKED, verification: 'confirmed',
      source: { label: 'NRA-ILA article', url: 'https://www.nraila.org/articles/20250325/house-judiciary-committee-votes-to-advance-concealed-carry-reciprocity-legislation', date: '2025-03-25' },
      excerpt: 'The NRA\'s top priority H.R. 38, "Constitutional Concealed Carry Reciprocity Act"' },
    { group: 'everytown', bill: 'hr38-119', stance: 'opposes', checkedOn: CHECKED, verification: 'confirmed',
      source: { label: 'Everytown press release', url: 'https://www.everytown.org/press/everytown-moms-demand-action-respond-to-concealed-carry-mandate-markup/', date: '2025-03-26' },
      excerpt: null }
  ],
  data: GUN_POLICY_DATA
}
