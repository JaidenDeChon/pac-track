// A small sample in the shape of the FEC candidate master file (cn26), for the
// people in test/ingest/fixtures.ts. Columns: CAND_ID | CAND_NAME |
// CAND_PTY_AFFILIATION | CAND_ELECTION_YR | CAND_OFFICE_ST | CAND_OFFICE |
// CAND_OFFICE_DISTRICT | CAND_ICI | CAND_STATUS | CAND_PCC | CAND_ST1 | CAND_ST2 |
// CAND_CITY | CAND_ST | CAND_ZIP

export const CN = [
  // Sitting member (legislators fixture, AZ-07), running again.
  'H6AZ07001|SMITH, JOHN|REP|2026|AZ|H|07|I|C|C00100002|1 ST||PHOENIX|AZ|85001',
  // A new challenger who registered twice, once with a title: one person.
  'H6AZ07011|DOE, JANE MARIE MRS.|DEM|2026|AZ|H|07|C|C||10 ELM ST||TUCSON|AZ|85701',
  'H6AZ07029|DOE, JANE M|DEM|2026|AZ|H|07|C|N||10 ELM ST||TUCSON|AZ|857012345',
  'H6AZ07037|O\'BRIEN, PATRICK "PADDY" JR|W|2026|AZ|H|07|C|N||||TUCSON|AZ|85702',
  // Special election the year before the cycle.
  'H6AZ07045|VALDEZ, MARIA|DEM|2025|AZ|H|07|O|N||||TUCSON|AZ|85703',
  'H6AZ07052|LOPEZ, CARLOS|REP|2025|AZ|H|07|O|C||||TUCSON|AZ|85704',
  // Senate seat not up in Arizona in 2026: one unregistered filer, no race.
  'S6AZ00011|MCDONALD, ANGUS|IND|2026|AZ|S|00|C|N||||PHOENIX|AZ|85005',
  // Washington Senate 2026 (Cantwell is a sitting senator in the legislators fixture).
  'S8WA00194|CANTWELL, MARIA|DEM|2026|WA|S|00|I|C|C00100001|||SEATTLE|WA|98101',
  'S6WA00011|MACDONALD, ROBERT DR.|REP|2026|WA|S||C|C||||SPOKANE|WA|99201',
  // GA has numbered districts: an at-large filing is not a seat.
  'H6GA00011|ROE, RICHARD|REP|2026|GA|H|00|O|N||||ATLANTA|GA|30302',
  // Alaska at-large: two statutory candidates, one with a blank CAND_ICI.
  'H6AK00011|SMITH, JOHN|NNE|2026|AK|H|00|C|C||||ANCHORAGE|AK|99501',
  'H6AK00029|MCKAY, NICOLE|DEM|2026|AK|H|00||C||||JUNEAU|AK|99801',
  // Marked incumbent, but not a member of Congress.
  'H6AK00037|STATE, SENATOR MR|REP|2026|AK|H|00|I|N||||NOME|AK|99762',
  // Former member (legislators fixture, left in 2023), running again, still marked incumbent.
  'H2NY01001|FORMER, RECENT Q JR|DEM|2026|NY|H|01|I|C||||ALBANY|NY|12201',
  'H6NY01011|BLUE, ANN|REP|2026|NY|H|01|C|C||||ALBANY|NY|12202',
  // Prior cycle and future election: a person, no candidacy this cycle.
  'H2NY02011|OLD, CANDIDATE|DEM|2022|NY|H|02|C|P||||ALBANY|NY|12203',
  'S8GA00180|PEACH, GEORGIA|DEM|2030|GA|S|00|C|F||||ATLANTA|GA|30301',
  // Presidential: skipped.
  'P60000001|PRESIDENT, A|DEM|2028|US|P|00|C|N||||DOVER|DE|19901',
  'BADROW|NO ID'
].join('\n')

// Rows from the real cn22-cn26 files: former members filing under IDs that
// congress-legislators does not list, and namesakes who are someone else.
export const CN_FORMER_MEMBERS = [
  // Former House member, Senate run in her state: the same person.
  'S4CA00589|LEE, BARBARA|DEM|2024|CA|S||O|P|C00833608|PO BOX 6787||OAKLAND|CA|94603',
  // Member's suffix (Jr.) on her own filings, and the member left it out: same person.
  'S6LA00318|FLEMING, JOHN C. JR.|REP|2026|LA|S|00|C|C|C00597013|697 FLEMING LANE||MINDEN|LA|710553073',
  // Nickname on the filing, first name in congress-legislators.
  'S2FL00631|DEMINGS, VAL|DEM|2022|FL|S|00|C|P|C00590489|611 N MILLS AVE, UNIT 536926||ORLANDO|FL|32853',
  // The member's son: no suffix, where the member's own filings carry Jr.
  'H2MI13261|CONYERS, JOHN|DEM|2024|MI|H|13|C|P|C00804500|2727 W 7 MILE RD||DETROIT|MI|48221',
  'H6MI01028|CONYERS, JOHN JR.|DEM|2018|MI|H|13|I|P|C00409797|2727 WEST 7 MILE RD||DETROIT|MI|48221',
  // II is not III.
  'H6MA08141|KENNEDY, JOSEPH P II|DEM|1998|MA|H|08|C|P|C00222455|73 BIGELOW STREET||BRIGHTON|MA|02135',
  // Same name, a House district the member never held: not matched by the rule.
  'H2MI08204|MILLER, CANDICE MS.|REP|2022|MI|H|08|C|N|C00813287|1484 S. BELSAY RD||BURTON|MI|48509'
].join('\n')

type Term = { chamber: 'lower' | 'upper', state: string, district: string | null, start: string, end: string }
const house = (state: string, district: string, start: string, end: string): Term => ({ chamber: 'lower', state, district, start, end })

// The matching members, as loadMembers reads them (names and terms from congress-legislators).
export const MEMBERS = [
  { bioguide: 'L000551', slug: 'barbara-lee', name: { firstName: 'Barbara', lastName: 'Lee', nickname: null, suffix: null }, terms: [house('ca', '12', '2023-01-03', '2025-01-03')] },
  { bioguide: 'F000456', slug: 'john-fleming', name: { firstName: 'John', lastName: 'Fleming', nickname: null, suffix: null }, terms: [house('la', '04', '2015-01-03', '2017-01-03')] },
  { bioguide: 'D000627', slug: 'val-demings', name: { firstName: 'Val', lastName: 'Demings', nickname: null, suffix: null }, terms: [house('fl', '10', '2021-01-03', '2023-01-03')] },
  { bioguide: 'C000714', slug: 'john-conyers', name: { firstName: 'John', lastName: 'Conyers', nickname: null, suffix: 'Jr.' }, terms: [house('mi', '13', '2015-01-03', '2017-12-05')] },
  { bioguide: 'K000379', slug: 'joseph-kennedy', name: { firstName: 'Joseph', lastName: 'Kennedy', nickname: null, suffix: 'III' }, terms: [house('ma', '04', '2019-01-03', '2021-01-03')] },
  { bioguide: 'M001150', slug: 'candice-miller', name: { firstName: 'Candice', lastName: 'Miller', nickname: null, suffix: null }, terms: [house('mi', '10', '2015-01-03', '2016-12-31')] }
].map(m => ({ ...m, personId: m.bioguide, fecSuffixes: [] as (string | null)[] }))
