# pac-track — Plan

Who funds whom in US politics, with sources, in neutral terms.

Domain: pac-track.com · Planning whiteboard: https://claude.ai/artifact/EbvKiJ8nyjYshKGzdc82YR

## Product principles

- **Audience:** voters.
- **Neutral, factual copy.** Numbers, dates, sources and stance verbs (supports, opposes, contributed, spent). No adjectives, no loaded language, no attitude.
- **Tags are positions with evidence, never labels.** Example: "Supports [bill/policy]. Source: group's 2025 legislative scorecard, item 4."
- **No sign-in to read.** Email-verified identity only for contributors (proposing tags, voting) and email digests.
- **Open source, AGPL-3.0.**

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
- Data Coverage page: per-state grid of sources, freshness and gaps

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
- Reviewers at launch: the maintainer approves every tag, summary and quote. Trusted reviewers can be added later as invite-only admins, with every approval logged by name.
- Bill summaries on record pages: two short lines, what the bill would do and what it costs or requires. Written by an agent from the Congressional Research Service summary, the CBO cost estimate and the bill text, then approved through the same review as tags, with sources archived. No claims about motive.
- State bills with no published summary: the slide shows the record tag and a note in place of the summary lines, linking to the bill text. No summary is generated for them.
- State bill summaries: written the same way as federal ones, from the summary published by the legislature's nonpartisan staff office, plus its fiscal note. Sponsor memos, statements of intent, caucus analyses and committee-chair summaries are never a source; bills with only those get the note above. Coverage by state: [research/state-bill-summaries.md](research/state-bill-summaries.md).
- Stated reasons: a slide quotes an official's own reason for a vote when one is on record from a primary source: the Congressional Record or a state legislative journal, a press release on the official's government site, the official's own verified account, or video of the official speaking. A news report alone does not count. Quotes are verbatim (cuts marked with an ellipsis), link to the source, and carry an archived copy, through the same review as tags.
- Officials directory: filters for state, party, chamber, status and "on the 2026 ballot"; sorts by state (default, grouped), name, each money figure on its own, votes with party and years in office. No "share of receipts from PACs" column: total receipts include conduit earmarks, so the share would mix the separate amounts.
- Officials directory statuses: incumbent (holds a federal seat today), challenger (holds none and is a candidate in the current cycle), former (held a federal seat, holds none and is not a candidate). Candidates from earlier cycles who never held a seat are not listed. "On the 2026 ballot" counts only candidacies a ballot source confirms; unknown is not on. Money is federal only. Votes with party covers the whole federal record, both chambers, whatever the period.
- Votes with party: the share of an official's roll-call votes cast with a majority of their party, computed from House and Senate roll calls. Independents are compared with the party they caucus with; their share shows an asterisk, with a tooltip on hover naming that party ("Votes with Democratic caucus"). Independents with no caucus and challengers show a dash.
- PAC money page: PACs broken down by FEC committee type (Form 1), where each PAC is registered, and contribution size, plus a full sortable list. Per issue, PACs with documented positions on bills the official voted on are split into "same side as the official's votes" and "other side"; a PAC on both sides counts where most of its positions fall.
- Race card bill per issue: the most recent bill in that issue with a recorded vote. Readers can choose another rule on `/settings`.
- Sign-in: admins only at launch. Anyone can suggest a tag or report an error through a public form with a source URL; admins review it. Contributor accounts and review-order voting come later if the project grows.
- Vote timing popover: totals and contribution counts from PACs on each side in the 90 days before a vote. No days-before gap.
- Record page: an "All issues" row under the reader's issues expands the rest.
- PAC logos: shown when one is on file, taken from the PAC's own site to identify it, with a takedown process on request. Initials otherwise.
- Reader settings live on `/settings`, saved in the browser (local storage), no account: issues, the race card bill rule, default period (2026 or career), theme. Shared links still carry their state in the URL.
- Database access: anyone reads published data; admins (sign-ups off) edit reviewed content and see pending items and suggestions; ingest and agents write with the service role. Review history is append-only.
- Admin sessions: the browser posts the email and password to `/api/admin/session`; the server keeps Supabase's tokens in HttpOnly, SameSite=Strict cookies sent to `/api/admin` only, and ends a session after 12 hours without use. Every admin request is checked in the database and runs as the signed-in account, so row-level security decides; no service key is used. Setup: [`docs/admin.md`](admin.md).
- Decisions are logged by the database from the signed-in account, by name: `review_events` (positions, summaries, stated reasons), `donor_match_events` (donor matches), `review_decisions` (suggestions, records under review, reports of a bad merge). Every decision can be taken back. An item someone else decided first is not decided again.
- A filing marked as a different person's stays in "Records under review" on the person's page, with that finding, until the ingest separates its money. Separating it is not built yet.
- A bill summary, like a tag or a stated reason, needs an archived copy of every source before it can be approved.
- New tables start closed: a migration grants the access it means to give (Supabase's default grants everything to visitors).
- Rebuttals from officials and campaigns: maintainer notified first; approval by the maintainer or an approved reviewer.
- Conduit earmarks (ActBlue, WinRed) counted once, from the recipient's own report (15E), with the conduit named. Memo entries are not counted. Refunds reduce the same donor's gifts to that recipient.
- Individual contribution totals are itemized money only (FEC indiv file); unitemized gifts are not in it. The methodology page says so.
- Unitemized individual money comes from the campaign's own report totals (FEC candidate summary file) and is shown as its own figure, never added to the itemized total.
- PAC gifts routed through a joint fundraising committee are not counted as direct PAC money to the candidate; the candidate's share of each PAC's JFC gift is kept as a separate JFC figure. This was most of the gap between PAC totals from the pas2 file and the candidate's own report.
- Self-funding (candidate contributions 15C, loans 16C and repayments 20C), transfers in from joint fundraising committees (18G) and coordinated party spending (24C) are each their own figure, with their own data date and filing ID, never added to direct money.
- Money from a candidate's own other campaign committees (a pas2 gift from a principal or authorized House, Senate or presidential committee of the same person, in any cycle) is its own figure, "From the candidate's other campaigns", never added to PAC or party money, and those committees are not listed as donors (maintainer, Dec 23, 2026).
- Negative donor-to-recipient nets (refunds larger than gifts in the cycle) are kept signed, so rows add up to the totals; they are shown as negative amounts.
- Donors matched exactly on normalized name and ZIP code first. Entity resolution (`donor-resolution` job) then matches individual donor records in the same state with the same last name, scored by plain weights: first name (equal, nickname or initial), middle initial, suffix, city, employer (corporate endings ignored), occupation, shared recipients, and a common-name penalty. Different first names, middle initials or suffixes mean different people. 0.90 or more merges; 0.70 to 0.90 waits for an admin; a merge is held for review when it would join conflicting records or make a group of more than 25.
- Merges never move money rows: `donor_matches` stores each judged pair with its confidence and status, `donor_canonical` maps merged records to the oldest record in the group, and pages read `recipient_donor_entity_totals`, which keeps direct, earmarked and JFC money in separate columns. Undoing a merge is one status change and takes effect at once. Every change is logged in `donor_match_events`, admins by name. The ingest never changes a match an admin decided.
- Only records that already passed the $1,000 naming threshold are matched, so a merge names no one; gifts below it stay in employer totals. A record removed below the threshold takes its matches and their history with it.
- "Report a bad merge": anyone can report an active match (`donor_match_reports`, no sign-in, optional contact email that is never public). Admins review; undoing the match accepts its open reports. Readers see that records are merged, the confidence and the method, not the evidence.
- Outside spending from FEC 24/48-hour reports plus Schedule E from regular reports (OpenFEC); a notice restated on a regular report is stored once, as the regular-report row. An amended report replaces the one it amends. Spenders not in the FEC committee master are left out.
- Special elections have their own race, with `-special` added to the office slug (`/races/oh/senate-special/2026`). A House special in an even year stays in the regular race, because the FEC file does not separate them.
- A special-election winner stays in the special race, marked won.
- A sitting member is not listed as running when the seat's other statutory candidates mark it open.
- Former members filing under new FEC IDs are matched to the member, by rule or from a hand-checked list. Duplicates are merged.
- Doubtful links between an ID and a person are kept, and the doubt is recorded beside the link (`link_doubts`) and shown on the person's page until an admin marks it confirmed or wrong. The ingest records a doubt when an FEC filing lists the other major party than the person's other records (a possible namesake), and for hand-checked links made on thin evidence.
- FEC bulk text is read as UTF-8 per field where valid, Latin-1 otherwise.
- Bill summaries and cost estimates from CRS and CBO stored as published.
- The app reads the database through Postgres functions called over Supabase's REST API with the anon key (`server/utils/supabase.ts`), so row-level security applies. The record and PAC money pages read `public.official_record(slug, cycle)`, one call per page view, with merged donor records combined through `recipient_donor_entity_totals`. In development, `NUXT_DATABASE_URL` runs the same functions over a direct connection as the anon role.
- Charts show one kind of money each; a donut never mixes direct contributions, conduit earmarks, outside spending or the campaign's own report totals.
- Lobbying: LD-2 income, LD-2 expenses and LD-203 contributions are separate amounts, never summed.
- Lobbying filings: the latest filing for the same registrant, client or lobbyist, year, period and kind is the one in effect; earlier ones point to it. Termination amendments are kept.
- Ingest downloads and converts with no database transaction open; only loading runs in a transaction. Parquet files go to a private Supabase Storage bucket. Each source has an expected freshness; a stale source or failed job raises an alert (an issue on the repository, and a webhook when set).
- Votes with party counts yea and nay votes only. A roll call is skipped for a party that splits evenly or has fewer than two members voting.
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
- Sidebar: Officials & Candidates · Races · Donors · Issues · Bills & Votes · Lobbying · Disclosures & Trades, with Settings in the sidebar foot. Collapsible to icons on desktop.
- Footer: Methodology · Coverage · Corrections · Terms · Privacy, and the FEC no-solicitation notice on every page.
- Admin sign-in only at the `/admin` route; nothing links to it from the reader UI.
- Every view's state lives in the URL (shareable permalinks instead of saved searches).

### Routes

| Route | Page |
|---|---|
| `/` | Home: search, zip/address lookup |
| `/officials` | Officials & Candidates directory. Query: `state`, `party`, `chamber`, `status`, `ballot`, `sort`, `dir` |
| `/officials/[slug]` | Record |
| `/officials/[slug]/pac-money` | PAC money breakdown |
| `/races`, `/races/[state]/[office]/[year]` | Races, e.g. `/races/az/house-07/2026` |
| `/donors`, `/donors/[slug]` | Donor and PAC pages |
| `/issues`, `/issues/[slug]` | Issue lenses |
| `/bills`, `/bills/[congress]/[bill]`, `/bills/[state]/[session]/[bill]` | Bills & Votes, e.g. `/bills/119/hr-2`, `/bills/az/2022/hb-2417` |
| `/lobbying` | Lobbying |
| `/disclosures` | Disclosures & Trades (Phase 4) |
| `/compare?a=…&b=…` | Compare two officials or two donors |
| `/settings` | Reader settings, saved in the browser |
| `/suggest` | Public form to suggest a tag or report an error |
| `/methodology`, `/coverage`, `/corrections`, `/terms`, `/privacy` | Footer pages |
| `/admin` | Admin sign-in and overview. `/admin/suggestions`, `/admin/records`, `/admin/matches`, `/admin/positions`, `/admin/activity`. Query: `view`, `kind`, `issue`, `state`, `q`, `sort` |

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
1. Anyone proposes or flags a tag through the public form, with a source URL (contributor accounts later).
2. Agent fetches the source, confirms the claim against it, archives a copy, writes a short neutral summary.
3. Maintainer or approved reviewer approves.
4. Each applied tag shows its full history (proposer, agent findings, approval date).

Votes decide what gets reviewed first, never what is true.

Tag schema: issue, stance (supports / opposes), evidence URL, archived copy, date, verification status, history.

### Donor entity resolution
Merge donor records across sources ("John Smith, Acme" ≈ "J. Smith, ACME Inc") with a confidence score and a public "report a bad merge" flow. Built: rules in `ingest/lib/donor-match.ts`, job `ingest/jobs/donor-resolution.ts`, tables and views in `supabase/migrations/20261220010000_donor_matches.sql`; the decisions above. The admin review queue is `/admin/matches`; the report form goes on the donor page.

### Roles
- Maintainer (Jaiden)
- Approved reviewers
- Contributors (email-verified; after launch)
- Readers (anonymous)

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
| Census Bureau relationship files (ZCTA to congressional district) | ZIP code lookup |
| Census Geocoder | Address lookup |
| civicAPI + pushbuild/us-2026-election-results | Unofficial general-election results and winner calls |

Not available: OpenSecrets API (registrations closed April 2025), ProPublica Congress API (shut down), FollowTheMoney (state data not updated after 2024).

## Data volume and hosting (estimates)

- FEC 2004–2026: ~356M rows, of which ~282M are individual contributions. ~20 GB as a compressed DuckDB file; estimated 125–195 GB in Postgres with indexes (55–90 GB for the last three cycles).
- **Architecture:** raw transactions stored as Parquet in object storage and processed with DuckDB during the nightly ingest. Postgres holds only what the app serves: rollups by recipient × donor × cycle, plus above-threshold donor rows. Estimated 10–30 GB.
- **Cost:** roughly $40–90/month on Supabase (Pro plan + Small/Medium compute + disk), plus AI costs for tag verification.
- **Hosting:** Netlify for the Nuxt app. Supabase for Postgres, Auth (`/admin` sign-in) and Storage (Parquet files, archived source copies).

## Path to launch (Phase 1)

Hosting setup is handled separately. Everything else:

1. **Decide the open items** (done).
2. **Design the remaining pages:** home, races index, donors index, issues index and issue page, bills index and bill page, lobbying, compare, settings, the suggestion form, methodology, coverage, corrections, the admin review queue, and empty, loading and error states. Share cards for links.
3. **App scaffold** (done): Nuxt + Nuxt UI + Tailwind with `tokens.css` as the theme, the app shell, Netlify build settings, and CI (lint, type check, tests).
4. **Database** (schema done): Supabase schema and migrations for officials, committees, rollups, contributions above the name threshold, outside spending, bills, votes, issues, tags with history, and sources. Row-level security: public read, admin write.
5. **Ingest** (jobs built: members and IDs, FEC candidates, committees, contributions, earmarks and outside spending, congress.gov bills, CRS/CBO and roll calls, LDA; Parquet upload to Storage, unitemized totals, freshness checks; Arizona from See The Money): OpenFEC bulk files to Parquet, DuckDB rollups into Postgres, api.congress.gov bills, roll calls, CRS summaries and CBO estimates, congress-legislators ID crosswalk, LDA. A nightly scheduled job outside Netlify's function time limits, with freshness checks. A skipped load counts as a failed one: the run fails and names what was skipped.
6. **Donor entity resolution** (data side done: matching job, confidence scores, reversible merges, history, report table; admin review at `/admin/matches`): the reader report form comes with the donor page.
7. **Tag pipeline** (review queue built: `/admin/positions`): proposals, agent verification against the source, archived copies, review queue, re-verification sweeps, monthly AI spend cap. The same review for bill summaries and quoted reasons.
8. **Search** (built: `public.search_all`, `/api/search`, `/api/place`, header dropdown and home lookup): names, donors, committees and bills; zip and address to districts (Census Geocoder). Individual donors are not searched. ZIP codes map to districts through the Census Bureau's ZCTA relationship files; a ZIP code that crosses a district line lists every district with its share of land. States that redraw for a Congress are listed in `public.district_plan_changes`; elsewhere the previous map carries over.
9. **Pages:** every route above, with a data date and filing ID on every number. Started: official record and PAC money pages on live data.
10. **Outputs:** CSV export, RSS feeds, permalinks. Email digests and embeds can follow launch.
11. **Legal and policy pages** (drafted: methodology, coverage, corrections process, FEC no-solicitation notice in the footer and on methodology; terms and privacy are drafts marked as not in effect): FEC no-solicitation notice, terms, privacy, corrections process.
12. **Quality:** tests for rollups (separate amounts never summed), end-to-end tests of key pages, accessibility audit, Reduce Motion, performance and caching, SEO.
13. **Operations:** API keys (api.data.gov for FEC and congress.gov, Anthropic), error tracking, ingest alerts (done), backups, pac-track.com DNS.

## Open items

None.
