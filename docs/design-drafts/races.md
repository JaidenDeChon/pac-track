# Races page: draft for review

Status: draft, Dec 22, 2026. Built for the maintainer to react to; nothing here is a locked decision.
The page itself carries no notes about the design; they live here.

Routes: `/races` (index) and `/races/[state]/[office]/[year]` (one race), e.g. `/races/az/house-06/2026`.

## What's on the race page

Same frame and parts as the locked officeholder page (profile header, overview cards, donuts, PAC donut,
US map, individual donors, sources, "View as table" on every chart). Top to bottom:

1. **Race header**: the state's outline in the portrait's place (with "AZ-06"), the office as an eyebrow
   (`U.S. House · AZ-06 · 2026`), the seat in the display face, pills (Incumbent running or Open seat, number
   of candidates filed), a year switch for the seat's races on file, and Share.
2. **Race facts** (who holds the seat and since when, election, candidates filed, how many have money on
   file, FEC race page link) and **Largest outside spending** (top five spender and candidate pairs, with
   "See all" opening the full table).
3. **Candidates**: race cards as specified in DESIGN.md (Race card): initials tile with the party line, name,
   party chip and status pill (Won, Lost or Withdrew when known), the two figures From PACs and Outside
   spending for (spending against is in that figure's popover), PAC support by issue as plain text lines for
   the reader's issues ("Health care costs: Unavailable" until positions load), and Full record. A sort dropdown at the top right of the candidates (Most raised first by default,
   Last name, Party) orders the cards and the rest of the page that follows card order, kept in the URL (`sort`).
   When results or general-ballot data are on file (`candidacies.result`, `on_ballot`), the cards split into
   General election (finalists, winner first) and Also ran; until then they are one group.
   Candidates with no money of any kind on file get no card; they are listed by name under the cards.
   On phones the cards are a sideways swipe row so the candidates stay side by side.
4. **Money compared**: one kind of money at a time (Raised, Spent, Cash on hand, From PACs, From individuals,
   Via conduits, Outside spending for, Outside spending against, Candidate's own money, Loans), one bar per
   candidate scaled to the largest. The table lists every kind as its own column; there is no total column.
5. **Where each campaign's money came from**: one small donut per campaign from its own report lines, the
   same color for each line in every donut. Six shown, then "Show all". Swipe row on phones.
6. **Outside spending**: per candidate, against (left) and for (right) as two bars from a middle line; per
   spender, the candidates it spent for or against. Table: one row per spender and candidate.
7. **Committees that gave to more than one candidate**: direct contributions only, one chip per candidate.
8. **Individual money from [state]**: share of each candidate's itemized individual money from donors in the
   race's state, direct or via conduits (a switch, never added).
9. **A closer look**: pick a candidate; the officeholder page's own sections for that candidate and year
   (money at a glance, PAC contributors donut, money by state map, individual donors), read from
   `/api/officials/[slug]?cycle=[year]`. Kept in the URL (`pick`).
10. **Sources and notes**.

The races index lists every race for 2026 by state (Senate first), with a state select in the URL (`state`),
each row showing the incumbent or "Open seat" and the number of candidates.

## Data

- `public.race_record(state, office_slug, year)` and `public.race_list(year, state)`, migration
  `supabase/migrations/20261222031500_race_record.sql`. `security invoker`, granted to anon.
- Each candidate's figures are the stored per-kind fields of `recipient_cycle_totals` for the race's year and
  jurisdiction, with their own data dates and filings. Nothing adds kinds or candidates together.
- Outside spenders and committees that gave to more than one candidate come from `recipient_spender_totals`
  and `recipient_donor_entity_totals` (committees only, so no individual donor is listed race-wide).
- Reads take about 0.03 to 0.1 s on a local load of the 2026 FEC files (Texas Senate, the largest tried, about
  0.1 s). The candidate filter uses `= any(array)` so Postgres pushes it into the grouped donor view; with
  `in (select ...)` the same read took about 2 s.
- No fixture: the screenshots use a local load of the real 2026 FEC bulk files (candidates, committees,
  summaries, 24/48-hour reports, contributions; data as of Dec 20 and 21, 2026).

## Known gaps

- Figures are per person per two-year cycle, so a candidate who ran for two offices in one cycle would show
  both campaigns' money on both race pages. Rare; not handled.
- `races.election_date` and `candidacies.result` / `on_ballot` are empty in the current load, so the page shows
  "General, 2026" and no Won or Lost pills. The FEC files do not say who reached the general-election ballot.
- PAC support by issue needs confirmed positions; each issue shows as "Issue: Unavailable", the value muted and in
  italics, until then. How positions get filled in: [issues-data-plan.md](issues-data-plan.md).
- Regular-report outside spending (Schedule E via OpenFEC) needs `API_DATA_GOV_KEY`; the screenshots have
  24/48-hour notices only.
- No portraits on file, so every card shows initials.

## Open questions for the maintainer

1. ~~Card order~~ Answered Dec 22 (voice call): keep an intelligent default (most raised first) with a sort
   dropdown along the right at the top of the content.
2. ~~Finalists~~ Answered Dec 22 (voice call): yes, lead with the general-election finalists and show Won and
   Lost, from results data, using "both the GitHub repo and the API". Built: ingest job `election-results` and
   `public.race_results` (see "Election results" below).
3. ~~Issue rows~~ Answered Dec 22 (voice call): no empty table rows; keep each issue as text in the card, with
   the value after the colon reading "Unavailable" in a muted color and italics until there is data.

## Results sources checked (Dec 22, 2026)

Two sources were named on the call by the voice assistant. Checked before building on them; neither is loaded yet.

- **GitHub repo `pushbuild/us-2026-election-results`**: exists, CC0 1.0, marked unofficial, one CSV per state with
  vote counts by contest (statewide and county), each row naming its source URL and fetch time. Limits found:
  40 states, of which about 30 have statewide rows from an election office feed; IL, MA, NV, NY, WI, WY, OK and
  KS rows are mostly candidate lists taken from Wikipedia, and MI and NJ have a few counties only; 10 states have
  no file. Last commit Nov 14, 2026, with Arizona rows fetched Nov 7; the README says it will refresh after
  certification, which has not happened. No winner calls (only votes), contest names differ by state, and
  Arizona's rows are labeled "Arizona Secretary of State" while their source URL is on a utah.gov host.
  Not affiliated with any election office; it asks users to check figures against the state's own site.
- **civicAPI (civicapi.org)**: exists, free, no key; its docs say use is free for personal, non-commercial or
  commercial purposes, with attribution required ("link to civicapi.org or list our name"). A third-party page
  says it has winner calls for every 2026 Senate, House and governor race, unofficial until certified. Not
  verified: who runs it, where its data comes from, and the race endpoints (the docs page didn't show them),
  because civicapi.org is not reachable from this workspace's network, so no call could be tested.

## Election results (built Dec 23, 2026; untested against the live services)

- Job `ingest/jobs/election-results.ts` (order 25, runs in the nightly ingest). For each state with federal races
  that year it searches civicAPI for races on the general election date (`/api/v2/race/search`), reads each race
  (`/api/v2/race/{id}`), keeps U.S. House and Senate races, maps them to our races, and matches candidates by last
  name, then first initial, refusing when unsure.
- A call is confirmed only when civicAPI names exactly one winner, the race is not test data or disputed, and the
  same person leads the statewide count for that office in the state's file in pushbuild/us-2026-election-results
  (election office feeds only; Wikipedia candidate lists, county rows and write-ins are skipped).
- Stored in `public.race_results` per race, candidate and source: votes, share, percent reporting, civicAPI's race ID
  and update date, the winner flag, whether it was confirmed and by which file and date, always marked unofficial.
- The race page: anyone with a result on file counts as a finalist; Won or Lost shows only for a confirmed call; the
  card shows the vote share marked Unofficial, with civicAPI's race ID and date (and the confirming file) in its ⓘ.
  Sources credit civicAPI, as its terms ask.
- Untested from the build sandbox, which can't reach civicapi.org. Request and response shapes follow civicAPI's
  documentation and a sample race; responses that don't match are skipped and counted in the run log, never guessed.
  The first nightly run after merge is the first real test. Until then no Won or Lost shows anywhere.
- No freshness expectation added for this source yet (results stop changing after certification); add one if wanted.
