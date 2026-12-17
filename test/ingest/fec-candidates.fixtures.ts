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
