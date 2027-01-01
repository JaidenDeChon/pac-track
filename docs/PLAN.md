# pac-track — Plan

Who funds whom in US politics, with sources, in neutral terms.

Domain: pac-track.com · Planning whiteboard: https://claude.ai/artifact/EbvKiJ8nyjYshKGzdc82YR

## Product principles

- **Audience:** voters.
- **Neutral, factual copy.** Numbers, dates, sources and stance verbs (supports, opposes, contributed, spent). No adjectives, no loaded language, no attitude.
- **Tags are positions with evidence, never labels.** Example: "Supports [bill/policy]. Source: group's 2025 legislative scorecard, item 4."
- **No sign-in to read.**
- **No hand review.** No feature waits for a person to sign in and act (maintainer, Dec 23, 2026). pac-track aggregates public data and reports on it; no one edits or approves it by hand. What cannot be published by rule or by an automatic check is left out.
- **Open source, AGPL-3.0.**
- **Site text is CC BY 4.0** (decided Dec 23, 2026): methodology, coverage, corrections, terms, privacy and summaries written for the site. Government data (FEC, Arizona Secretary of State, Congress, lda.gov) is public record and not covered. Stated on Terms, Methodology and in the footer.
- **Contact is the error report form** (decided Dec 29, 2026): Terms and Privacy point to `/report`; no email address is shown on the site.
- **Error reports are kept until the maintainer deletes them** (decided Dec 29, 2026): no automatic cleanup; Privacy says so.

## Roadmap

### Phase 1: Federal
- OpenFEC bulk ingest: candidates, committees, individual contributions, committee-to-candidate, independent expenditures (Schedule E), conduit earmarks
- api.congress.gov: members, bills, roll-call votes
- `unitedstates/congress-legislators`: cross-source member IDs
- LDA (lda.gov): lobbying filings
- Officials & Candidates, Races, Donors, Bills & Votes, Lobbying pages
- Issue lenses + tag pipeline (v1)
- Global search, zip/address lookup

### Phase 2: Arizona
- See The Money API (Arizona Secretary of State filings, nightly refresh). Started: candidate committee receipts (`az-contributions`); independent expenditures and PAC-to-PAC money to do
- Open States v3 + bulk data: AZ legislators, bills, votes

### Phase 3: More states
- One connector per state, ordered by data quality
- Data Coverage page (built, `/coverage`): per-state grid of sources, freshness and gaps. A new state's source joins it from the source list in `app/utils/coverage.ts`

### Phase 4: Secondary data
- Financial disclosures
- Stock trades

### Phase 5: County & city
- Local offices, long term

## Decisions

- Officeholders and challengers, each labeled (incumbent, challenger, former).
- Current cycle and career totals in the same UI.
- Direct contributions, outside spending and conduit earmarks shown as **separate** amounts, never summed into one.
- Individual donor names shown only for donors giving $1,000 or more to one recipient in a cycle; employer totals below that.
- FEC donor data is never used for solicitation or commercial purposes (52 U.S.C. § 30111(a)(4)), including digests.
- Tags re-verified continuously: event-triggered (source page change, new filing, new scorecard) plus a rolling sweep so no tag goes more than 30 days without a re-check.
- Monthly AI spend cap: $50, with an alert at 80%. At the cap, new AI jobs wait until the next month or until the cap is raised.
- Bill summaries on record pages: the Congressional Research Service summary, shown as published, with the CBO cost estimate linked. pac-track writes no summary of its own.
- Search lists only bills that have a page (`server/utils/billPages.ts`), so no result leads to a page that does not exist. A bill joins search when its page does.
- State bills with no published summary: the slide shows the record tag and a note in place of the summary, linking to the bill text.
- State bill summaries: the summary published by the legislature's nonpartisan staff office, shown as published, plus its fiscal note. Sponsor memos, statements of intent, caucus analyses and committee-chair summaries are never a source; bills with only those get the note above. Coverage by state: [research/state-bill-summaries.md](research/state-bill-summaries.md).
- Officials' own reasons for a vote are not quoted: picking and checking quotes would take a person.
- Pages read rows built once per load, not raw totals added up on each view: the donors directory reads `public.donor_directory_rows` and the officials directory `public.officials_directory_rows`, which the ingest rebuilds after the jobs that feed them (`ingest/lib/derived.ts`). An official's status is worked out in the same rebuild, so a term that starts or ends shows after that night's load. Adding up all 2026 gifts on each view passed Supabase's 3-second limit for anonymous reads when the data was out of cache.
- Officials directory: filters for state, party, chamber, status and "on the 2026 ballot"; sorts by state (default, grouped), name, each money figure on its own, votes with party and years in office. No "share of receipts from PACs" column: total receipts include conduit earmarks, so the share would mix the separate amounts.
- Officials directory statuses: incumbent (holds a federal seat today), challenger (holds none and is a candidate in the current cycle), former (held a federal seat, holds none and is not a candidate). Candidates from earlier cycles who never held a seat are not listed. "On the 2026 ballot" counts only candidacies a ballot source confirms; unknown is not on. Money is federal only. Votes with party covers the whole federal record, both chambers, whatever the period.
- Votes with party: the share of an official's roll-call votes cast with a majority of their party, computed from House and Senate roll calls. Independents are compared with the party they caucus with; their share shows an asterisk, with a tooltip on hover naming that party ("Votes with Democratic caucus"). Independents with no caucus and challengers show a dash.
- Compare page: officials with officials, donors with donors, one period for both sides. It reads the same functions as the record and donor pages. Votes in common are not compared yet; they need a new database function.
- PAC money page: PACs broken down by FEC committee type (Form 1), where each PAC is registered, and contribution size, plus a full sortable list. Per issue, PACs with documented positions on bills the official voted on are split into "same side as the official's votes" and "other side"; a PAC on both sides counts where most of its positions fall.
- Race card bill per issue: the most recent bill in that issue with a recorded vote. Readers can choose another rule on `/settings`.
- Topics a reader adds stay in that reader's browser.
- Home page: a reader can save a ZIP code, and the page then opens with their two senators and their representative, each with their three newest roll-call votes, three newest PAC and party contributions and three newest outside expenditures (maintainer, Dec 29, 2026). Kinds of money are separate lists with no totals; individual donors are left to the record page. A first visit keeps the search page and offers the ZIP entry under the search field.
- The saved ZIP code stays in the browser (local storage, no account). It is never sent: the browser asks for the districts of every ZIP code with the same first three digits (`/api/zips/[prefix]`), finds its own, and then asks for officials by district (`/api/officials/latest`). Unlike other view state, it is never in the URL.
- A ZIP code in more than one House district shows every possible representative, marked as such, until the reader picks a district. Districts are looked up again after 30 days and when a new Congress starts.
- The home page reads tables through Supabase's REST API (`server/utils/tables.ts`), with the same public access as the functions, so it needed no new database function.
- Every page is drawn on the server, except what depends on the reader. Records, lists, amounts and a race's state outline are in the HTML. In the browser only: anything from a ZIP code or address (home page, search), saved settings, and the shapes of the US map, a file larger than most pages that the browser then keeps. The server draws pages with the default settings, and a reader's own take over once the page is running (`useSettings`).
- Netlify's CDN keeps the HTML of record pages (`app/utils/pageCache.ts`) for an hour. For a day after that it still answers with its copy, and fetches a new one behind the scenes, as it does for the API answers. Pages that can hold a reader's ZIP code, address or choices are not kept, and `/api/place` is marked private.
- Error reports (`/report`): no account. A report needs only a description; the page, a source link and an email address are optional. Netlify Forms receives it, filters spam and emails it to the maintainer, so nothing is stored in the database. The form is registered at build time from `public/__forms.html`. Form detection and the notification address are Netlify settings.
- Vote timing popover: totals and contribution counts from PACs on each side in the 90 days before a vote. No days-before gap.
- Record page: an "All issues" row under the reader's issues expands the rest.
- Issue names: each issue uses its official Congressional Research Service name (a policy area or legislative subject term), which also decides which bills are filed under it. Readers can rename any issue for themselves, saved in the browser, and revert to the official name; a renamed issue shows the official name under the reader's name.
- PACs show their initials, not logos.
- Reader settings live on `/settings`, saved in the browser (local storage), no account: issues, the race card bill rule, default period (2026 or career), ZIP code, theme. Shared links still carry their state in the URL.
- Database access: anyone reads published data with the public key; ingest and agents write with the service role.
- Conduit earmarks (ActBlue, WinRed) counted once, from the recipient's own report (15E), with the conduit named. Memo entries are not counted. Refunds reduce the same donor's gifts to that recipient.
- Individual contribution totals are itemized money only (FEC indiv file); unitemized gifts are not in it. The methodology page says so.
- Unitemized individual money comes from the campaign's own report totals (FEC candidate summary file) and is shown as its own figure, never added to the itemized total.
- When the FEC lists one campaign under two candidate IDs of the same person (a House and a Senate one), its reported totals count once. The FEC's committee links decide which reports are one campaign's; equal amounts decide only when a candidate ID has no committee linked, which is common for an old House ID. Separate campaigns in one cycle add up.
- PAC gifts routed through a joint fundraising committee are not counted as direct PAC money to the candidate; the candidate's share of each PAC's JFC gift is kept as a separate JFC figure. This was most of the gap between PAC totals from the pas2 file and the candidate's own report.
- "Funded by" on donor pages comes from each committee's own receipts in the FEC indiv and oth files (`fec-committee-funding`, table `committee_funders`), for every committee except House and Senate campaigns, whose receipts are on the candidate's record. Contributions, earmarked contributions and transfers in are separate lists with separate totals. Individuals are named at $1,000 or more to the committee in the cycle, with name, employer, occupation, amount, dates and filing only; everyone else is summed by employer. The 50 largest givers of each list are stored, with totals over all of them.
- `committee_funders` is closed to the public key, because the key that tells two people of one name apart is made from their name and ZIP code. `public.donor_funding` runs as its owner and returns one committee's lists without that key.
- A PAC gift filed with a committee's name and no FEC ID is linked only when exactly one committee has that name, and the page says the link rests on the name.
- The total receipts a committee reports (FEC webk file) are shown beside "Funded by" as their own figure, because the bulk files leave out small gifts, loans and entries the FEC has not coded yet.
- Self-funding (candidate contributions 15C, loans 16C and repayments 20C), transfers in from joint fundraising committees (18G) and coordinated party spending (24C) are each their own figure, with their own data date and filing ID, never added to direct money.
- Money from a candidate's own other campaign committees (a pas2 gift from a principal or authorized House, Senate or presidential committee of the same person, in any cycle) is its own figure, "From the candidate's other campaigns", never added to PAC or party money, and those committees are not listed as donors (maintainer, Dec 23, 2026).
- Negative donor-to-recipient nets (refunds larger than gifts in the cycle) are kept signed, so rows add up to the totals; they are shown as negative amounts.
- Donors matched exactly on normalized name and ZIP code first. Entity resolution (`donor-resolution` job) then matches individual donor records in the same state with the same last name, scored by plain weights: first name (equal, nickname or initial), middle initial, suffix, city, employer (corporate endings ignored), occupation, shared recipients, and a common-name penalty. Different first names, middle initials or suffixes mean different people. 0.90 or more merges; anything lower stays separate, and so does a pair whose merge would join conflicting records or make a group of more than 25.
- Merges never move money rows: `donor_matches` stores each judged pair with its confidence and status, `donor_canonical` maps merged records to the oldest record in the group, and pages read `recipient_donor_entity_totals`, which keeps direct, earmarked and JFC money in separate columns. A merge the rules no longer support is reverted on the next run. Readers can see that records are merged, the confidence and the method, not the evidence.
- Only records that already passed the $1,000 naming threshold are matched, so a merge names no one; gifts below it stay in employer totals. A record removed below the threshold takes its matches with it.
- Outside spending from FEC 24/48-hour reports plus Schedule E from regular reports (OpenFEC); a notice restated on a regular report is stored once, as the regular-report row. An amended report replaces the one it amends. Spenders not in the FEC committee master are left out.
- Special elections have their own race, with `-special` added to the office slug (`/races/oh/senate-special/2026`). A House special in an even year stays in the regular race, because the FEC file does not separate them.
- A special-election winner stays in the special race, marked won.
- A sitting member is not listed as running when the seat's other statutory candidates mark it open.
- Former members filing under new FEC IDs are matched to the member, by rule or from a hand-checked list. Duplicates are merged.
- Doubtful links between an ID and a person are kept, and the doubt is recorded beside the link (`link_doubts`) and shown on the person's page for as long as the data supports it. The ingest records a doubt when an FEC filing lists the other major party than the person's other records (a possible namesake), and for hand-checked links made on thin evidence.
- FEC bulk text is read as UTF-8 per field where valid, Latin-1 otherwise.
- The app reads the database through Postgres functions called over Supabase's REST API with the anon key (`server/utils/supabase.ts`), so row-level security applies. The record and PAC money pages read `public.official_record(slug, cycle)`, one call per page view, with merged donor records combined through `recipient_donor_entity_totals`. In development, `NUXT_DATABASE_URL` runs the same functions over a direct connection as the anon role.
- CSV downloads: built in the browser from the page's own data, so there is no bulk address to collect from. Every row carries its data date, its filing and the page it came from; campaign money files also carry the FEC notice. Kinds of money are separate columns or separate rows, with no totals across them. Missing values read "Unavailable", never 0. Text that a spreadsheet would run as a formula is written as plain text. List pages download every row that matches the filters. The races list has no file: its rows carry no data date.
- Named individual donors are in no CSV file and on no share card. Employer totals, which name no donor, are in.
- Share cards (link previews): each page's picture is drawn on the server from the page's own data (`/api/cards` plus the page's path), so its numbers cannot be changed through its address. Figures are each kind of money apart, with its data date and filing. A race card shows money from PACs for up to four candidates, finalists first, by last name.
- RSS feeds (`/officials/[slug]/feed.xml`, `/donors/[slug]/feed.xml`): an official's roll-call votes, contributions from committees and outside spending; a donor's contributions to candidates and outside spending. One entry per vote and one per filing, picked by filing number, so a late filing with old payments still shows as new. Entries for filings carry no publication date, because the FEC's files don't give the day a filing arrived; feed readers use the day they first saw it. Individual donors are in no feed. Issues get a feed once issue pages read live data.
- Embeds (`/embed` plus a page's path): the share card as plain HTML for a frame on other sites, for every page that has a card, with the same numbers and the same limits. An embed runs no script, loads only its own fonts, and has an origin of its own, so it can't read what the site saves in the reader's browser. Every other page can be framed by the site itself only (`server/utils/framing.ts`, `routeRules` in `nuxt.config.ts`).
- Charts show one kind of money each; a donut never mixes direct contributions, conduit earmarks, outside spending or the campaign's own report totals.
- Lobbying: LD-2 income, LD-2 expenses and LD-203 contributions are separate amounts, never summed.
- Lobbying filings: the latest filing for the same registrant, client or lobbyist, year, period and kind is the one in effect; earlier ones point to it. Termination amendments are kept.
- Ingest downloads and converts with no database transaction open; only loading runs in a transaction. Long loads (`congress-bills`, `congress-votes`, `lda`) save batch by batch, so a run that stops keeps its progress. Parquet files go to a private Supabase Storage bucket. Each source has an expected freshness; a stale source or failed job raises an alert (an issue on the repository, and a webhook when set).
- Votes with party counts yea and nay votes only. A roll call is skipped for a party that splits evenly or has fewer than two members voting.
- The Coverage page fills itself: load dates, data dates and counts come from the database (`/api/coverage`), and a measured gap leaves the page when it closes. It shows counts of records, never amounts. It reads tables over the REST API instead of a Postgres function, so it needed no migration (`server/utils/rest.ts`).
- Candidacy ballot status is blank when unknown.
- Race pages lead with the general-election finalists. Results come from civicAPI (attribution required) and are unofficial until states certify; Won or Lost shows only where civicAPI's winner call matches the leader in the state's own results (pushbuild/us-2026-election-results, CC0). Other results are kept but show no call (`public.race_results`, job `election-results`).
- Arizona money (See The Money) is its own jurisdiction in every table and never added to federal money. Kinds come from the transaction type name: individual, PAC and party contributions count, refunds count as minus their amount in the same kind, "$100 or less" lump sums are unitemized and not counted, and every other type is skipped and logged.
- Arizona donors follow the federal rules: individuals keyed on normalized name and ZIP code and named at $1,000 or more to one recipient in a cycle, employer totals below that, state totals for all itemized individual money. PACs and parties named in candidates' reports are always named, keyed by normalized name.
- Arizona transactions carry no ID, so each gets a synthetic one (cycle, committee, a hash of its fields, its ordinal among identical rows), and each run replaces a cycle's Arizona rows.
- Arizona transactions carry no report ID: each is credited to the first public report its committee filed with a period end on or after the transaction date (else the latest report), linked to the report's PDF.

## Issue lenses

v1, ranked by Pew Research Center's April 2026 "very big problem" survey and Pew's January 2026 economic-concerns survey:

1. Money in politics
2. Health care costs
3. Cost of living
4. Housing & homelessness
5. Government ethics
6. Budget & taxes
7. Immigration & border
8. Drug addiction
9. Gun policy
10. Crime & public safety
11. Climate & energy
12. Jobs & wages

Next tier: civil rights & LGBTQ equality · foreign policy & defense (incl. Israel) · education · Social Security & Medicare · abortion

## UI

- Classic layout: sidebar nav + global header with search.
- Search returns grouped results (people, donors, bills, committees) and detects zip codes and addresses.
- Sidebar: Officials & Candidates · Races · Donors · Issues · Bills & Votes · Lobbying · Disclosures & Trades · Compare, with Settings in the sidebar foot. Collapsible to icons on desktop.
- Footer: Methodology · Coverage · Corrections · Terms · Privacy · Report an error, and the FEC no-solicitation notice on every page.
- Every page is reachable by links: fixed pages from the sidebar or footer (`test/page-links.test.ts` checks this), pages with a slug from their list. `/bills` lists the bills that have a page.
- Every view's state lives in the URL (shareable permalinks instead of saved searches).

### Routes

| Route | Page |
|---|---|
| `/` | Home: search, zip/address lookup; the reader's own officials once a ZIP code is saved |
| `/officials` | Officials & Candidates directory. Query: `state`, `party`, `chamber`, `status`, `ballot`, `sort`, `dir` |
| `/officials/[slug]` | Record |
| `/officials/[slug]/pac-money` | PAC money breakdown |
| `/races`, `/races/[state]/[office]/[year]` | Races, e.g. `/races/az/house-07/2026` |
| `/donors`, `/donors/[slug]` | Donor and PAC pages |
| `/issues`, `/issues/[slug]` | Issue lenses |
| `/bills`, `/bills/[congress]/[bill]`, `/bills/[state]/[session]/[bill]` | Bills & Votes, e.g. `/bills/119/hr-2`, `/bills/az/2022/hb-2417` |
| `/lobbying` | Lobbying |
| `/disclosures` | Disclosures & Trades (Phase 4) |
| `/officials/[slug]/feed.xml`, `/donors/[slug]/feed.xml` | RSS feeds |
| `/embed/…` | A page's share card for other sites, e.g. `/embed/officials/ruben-gallego`. Query: `theme` |
| `/compare?a=…&b=…` | Compare two officials or, with `type=donors`, two donors. Query: `type`, `a`, `b`, `filings`, `kind`, `sort` |
| `/settings` | Reader settings, saved in the browser |
| `/report` | Error report form. Query: `page` |
| `/coverage` | Coverage: what is loaded per state, each source's last load and data date, gaps. Query: `show`, `sort` |
| `/methodology`, `/corrections`, `/terms`, `/privacy` | Footer pages |

Every route also takes `cycle` (`2026` or `career`) and `issues` (up to 3 issue slugs). Slugs come from names, with the district or state added when two people share a name; FEC candidate IDs and Bioguide IDs redirect to the slug.
- Component library: **Nuxt UI + Tailwind CSS.**
- Design system: see [`docs/design/DESIGN.md`](design/DESIGN.md) and [`docs/design/tokens.css`](design/tokens.css).
- Readers pick up to 3 issue lenses on first visit (skip = top 3 by Pew rank). Saved in the URL and browser.
- Race page cards show PAC support by issue: PACs in favor of and opposed to one bill per issue, next to the candidate's record on it.

### Feature list
- Rep page reorganized by the user's chosen issue lenses
- Money next to votes: contributions from groups with documented positions on an issue, next to the official's votes on that issue's bills
- Timeline: contributions and votes on one axis, gaps shown as plain numbers
- Compare any two officials or any two donors
- Snapshot stamps: "Data as of [date], FEC filing [ID]" on every number
- CSV export, embeddable widgets, shareable cards
- RSS feeds per official, donor or issue; email digests without accounts (confirmation link + unsubscribe token)

## Core systems

### Tag pipeline
1. An agent finds a position and its source, archives a copy and writes a short neutral summary.
2. A second, automatic check reads the source again and confirms that it states the position. Only a confirmed tag is public (`tags.verification_status`).
3. Tags are re-checked at least every 30 days. One whose source changed or is gone is hidden until it is confirmed again.

Tag schema: issue, stance (supports / opposes), evidence URL, archived copy, date, verification status. Not built yet.

### Donor entity resolution
Merge donor records across sources ("John Smith, Acme" and "John A. Smith, ACME Inc") when the rules score them as one donor. Built: rules in `ingest/lib/donor-match.ts`, job `ingest/jobs/donor-resolution.ts`, tables and views in `supabase/migrations/20261220010000_donor_matches.sql`; the decisions above.

## Data sources

| Source | Covers |
|---|---|
| OpenFEC API + bulk files | Federal money |
| api.congress.gov | Federal bills & votes |
| api.congress.gov summaries + CBO cost estimates | Federal bill summaries (CRS) and costs |
| unitedstates/congress-legislators | Member IDs across sources |
| LDA API (lda.gov; replaced lda.senate.gov in 2026) | Federal lobbying |
| See The Money (AZ SOS) | Arizona money |
| Open States (Plural) v3 + bulk | State legislators, bills, votes |
| State disclosure agencies | Other states' money |
| Census Bureau relationship files (ZCTA to congressional district), and block equivalency files for a new map that has none yet | ZIP code lookup |
| Census Geocoder | Address lookup |
| civicAPI + pushbuild/us-2026-election-results | Unofficial general-election results and winner calls |

Not available: OpenSecrets API (registrations closed April 2025), ProPublica Congress API (shut down), FollowTheMoney (state data not updated after 2024).

## Data volume and hosting (estimates)

- FEC 2004–2026: ~356M rows, of which ~282M are individual contributions. ~20 GB as a compressed DuckDB file; estimated 125–195 GB in Postgres with indexes (55–90 GB for the last three cycles).
- **Architecture:** raw transactions stored as Parquet in object storage and processed with DuckDB during the nightly ingest. Postgres holds only what the app serves: rollups by recipient × donor × cycle, plus above-threshold donor rows. Estimated 10–30 GB.
- **Cost:** roughly $40–90/month on Supabase (Pro plan + Small/Medium compute + disk), plus AI costs for tag verification.
- **Hosting:** Netlify for the Nuxt app. Supabase for Postgres and Storage (Parquet files, archived source copies).

## Path to launch (Phase 1)

Hosting setup is handled separately. Everything else:

1. **Decide the open items** (done).
2. **Design the remaining pages:** home, races index, donors index, issues index and issue page, bills index and bill page, lobbying, compare, settings, the error report form, methodology, coverage, corrections, and empty, loading and error states. Share cards for links.
3. **App scaffold** (done): Nuxt + Nuxt UI + Tailwind with `tokens.css` as the theme, the app shell, Netlify build settings, and CI (lint, type check, tests).
4. **Database** (schema done): Supabase schema and migrations for officials, committees, rollups, contributions above the name threshold, outside spending, bills, votes, issues, tags, and sources. Row-level security: public read; only the ingest writes.
5. **Ingest** (jobs built: members and IDs, FEC candidates, committees, contributions, earmarks and outside spending, congress.gov bills, CRS/CBO and roll calls, LDA; Parquet upload to Storage, unitemized totals, freshness checks; Arizona from See The Money): OpenFEC bulk files to Parquet, DuckDB rollups into Postgres, api.congress.gov bills, roll calls, CRS summaries and CBO estimates, congress-legislators ID crosswalk, LDA. A nightly scheduled workflow outside Netlify's function time limits, split into parts that run on their own (`ingest/lib/parts.ts`), with freshness checks. A skipped load counts as a failed one: the run fails and names what was skipped.
6. **Donor entity resolution** (done): matching job, confidence scores, merges that undo themselves when the rules no longer support them.
7. **Tag pipeline:** agent proposals, automatic verification against the source, archived copies, re-verification sweeps, monthly AI spend cap.
8. **Search** (built: `public.search_all`, `/api/search`, `/api/place`, header dropdown and home lookup): names, donors, committees and bills; zip and address to districts (Census Geocoder). Individual donors are not searched. ZIP codes map to districts through the Census Bureau's ZCTA relationship files; a ZIP code that crosses a district line lists every district with its share of land. States that redraw for a Congress are listed in `public.district_plan_changes`; elsewhere the previous map carries over.
9. **Pages:** every route above, with a data date and filing ID on every number. Started: official record and PAC money pages on live data.
10. **Outputs:** CSV export and share cards (built: `app/utils/exports`, `app/utils/shareCards.ts`, `server/utils/shareCardImage.ts`), RSS feeds (built: `server/utils/feedItems.ts`), embeds (built: `server/utils/embedPage.ts`), permalinks. Email digests can follow launch.
11. **Legal and policy pages** (drafted: methodology, coverage, corrections process, FEC no-solicitation notice in the footer and on methodology; terms and privacy are drafts marked as not in effect): FEC no-solicitation notice, terms, privacy, corrections process.
12. **Quality:** tests for rollups (separate amounts never summed), end-to-end tests of key pages, accessibility audit, Reduce Motion, performance and caching, SEO.
13. **Operations:** API keys (api.data.gov for FEC and congress.gov, Anthropic), error tracking, ingest alerts (done), backups, pac-track.com DNS.

## Open items

None.
