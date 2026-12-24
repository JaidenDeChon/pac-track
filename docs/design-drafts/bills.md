# Bill page: design draft

Draft for the maintainer to react to. Route `/bills/[congress]/[bill]`, for example `/bills/119/s-1582`. Built from the locked officeholder page (PR 50): same header frame, cards, ⓘ stamps, donuts, bar rows and "View as table" dialogs.

## Sample bill

GENIUS Act (S. 1582, 119th Congress), Public Law 119-27. Picked because it has three recorded roll calls (a failed Senate cloture vote, Senate passage, House passage), more than a thousand lobbying filings that name it, and LD-203 contributions from organizations that lobbied on it.

Congress and LDA data are not loaded yet (they need the GitHub secrets), so the page reads a fixture: `server/fixtures/bill-us-119-s-1582.ts`, served by `server/api/bills/[...path].get.ts`. Every other bill is a 404 until the live read exists. What the fixture holds, all taken by hand from public records on Dec 22, 2026:

- **Roll calls:** Senate votes 119-1-240 and 119-1-318 (senate.gov) and House roll call 2025-200 (House Clerk), every member's position. House members are as the Clerk prints them ("Scott, David"), not joined to people, so they have no party or state per member; the party totals come from the Clerk's own table.
- **Steps:** the bill status file (BILLSTATUS-119s1582.xml from govinfo), main steps only. Roll calls 262, 263 and 312 are on the timeline, but their member votes are not in the fixture.
- **Lobbying:** a sample of 37 LDA filings that name the GENIUS Act or its earlier numbers (S. 394, S. 919), sorted into the three tabs by the rule below. The LDA search found 1,059 such filings across 2025 and 2026; the page counts only the sample.
- **LD-203 contributions:** the PAC items of two organizations that lobbied on the bill (SIFMA and Coinbase), to senators who voted on roll call 318, from their 2025 mid-year and year-end reports. Individual lobbyists' own items are left out.
- **Summary:** the Congressional Research Service summary of the public law version (Congress.gov version 49, Jul 18, 2025, updated Jul 29, 2026), exactly as published, copied from pac-track's own `bill_documents` table (Dec 24, 2026). pac-track writes no summary of its own (PLAN.md, Bill summaries). The CBO cost estimate is linked, not restated.
- **Voters' PAC money (`pac_money`):** for senators, contributions from PACs and other committees as each campaign reported them (`OTHER_POL_CMTE_CONTRIB` in the FEC candidate summary file weball26, downloaded Dec 23, 2026), matched by last name and state (all 100 matched, all incumbents). Each carries its report's coverage end date and FEC candidate ID. House members are left empty, since they are not joined to people in this fixture. Live, it comes from `candidate_summaries` (the record page's reported receipts) through `votes.person_id`.

Delete the fixture once the API reads `bills`, `bill_documents`, `roll_calls`, `votes` and the `lda_*` tables.

## Layout, top to bottom

The header always shows. The sections under it render in the order the bill's data lists them (`sections` in the payload), so the nightly ingest or a research job can change which sections show and where with no change to the page. The timeline and its phases are built from the stored steps the same way.

1. **Header:** an ink tile with the bill number where a portrait would be (like the donor page's initials tile), "Senate bill · 119th Congress · S. 1582" as the eyebrow, the short title in the display face, the full title, pills (Became law, Public Law 119-27, Introduced date), sponsor with party chip, Share. The eyebrow's ⓘ names earlier bills under the same name (S. 394, S. 919).
2. **Overview cards:** What it does (the CRS summary as published: its overview first, the section-by-section part behind "Show the full summary", with the version and date in its ⓘ and the CBO estimate linked), PAC positions on this bill (In favor and Opposed boxes as on race cards; only positions an automatic check finds stated in a source; a dash when there are none), Resources.
3. **Figures strip:** Senate passage, House passage, recorded votes, and days from introduction to law.
4. **Path to law:** the timeline component from the UAP Gerb Knowledge Base (`WikiTimeline` and `TimelineChronometer`), ported to `components/timeline/` with its behaviour kept. A chronometer pins under the header with the date under the reader's eye, the phase ("In the Senate", "Part I of III") and a proportional ruler: ticks per step (taller with a brass star for major steps, stacked when dates are close), phase bands, a reading cursor that glides as the reader scrolls, click to jump, drag to scrub, arrow, Page, Home and End keys to step. Entries run down a ruled spine that inks in as the reader passes, grouped into phases taken from the steps themselves. Filters (chamber, major steps only) are in the URL (`path-cat`, `path-major`). The video features of the original (sync, follow, now playing) are left out, since no page here has a video.
   Restyle: nothing futuristic carried over. No monospace labels, glows, blur or pulsing. The date readout and chapter titles are in Libre Caslon Display, labels in small capitals, kickers in roman numerals ("Part II of III"), the spine is a ledger's double hairline in ink, the reading cursor and major steps carry the brass star, and the pinned bar closes with a double rule. Movement takes 0.3s, color 0.2s, and Reduce Motion turns both off.
   Red and blue: a vote on the timeline shows Yea and Nay as bars split by party, blue for Democratic and red for Republican (slate for others), the same meaning the party chips have, always with the party letter and count in the bar. Yea and Nay elsewhere keep their chart colors, so red and blue only ever mean party.
5. **Votes:** a picker of every roll call loaded. The page opens on the most recent one. The chosen vote (`vote` in the URL) shows its question and result, the tally with a bar, one dot per member grouped by Yea, Nay and Not voting with the party letter inside the dot, a party table, and "View as table" with every member (filter by name or state).
6. **Money from groups that lobbied on it:** LD-203 contributions from organizations whose lobbying filings fall in the chosen tab, to members who voted on the chosen roll call. A donut by how members voted, largest recipients with their vote, and by organization. A switch for "90 days before the vote" (the default) or the vote's calendar year (`span` in the URL). The table lists each item with its LD-203 filing ID.
7. **All PAC money to the members who voted:** each voter's contributions from PACs and other committees for the current cycle, as the campaign reported them (the reported-receipts line on their record page), split by how they voted: members with a filing, median per member and total for Yea and for Nay, with bars comparing the medians since the sides differ in size. Labeled "Not tied to this bill" and kept apart from the lobbying groups' money; the two are never added. The table lists each member with their own data date and FEC filing.
8. **Lobbying:** three tabs (`lobby` in the URL), shared with section 6: **This bill**, **Earlier versions** and **After it became law**, each with its own counts, never added across tabs. Per tab: filings, clients and registrants; filings by quarter on one axis for all tabs, with a dashed line at the quarter it became law; who lobbied (client, with the firm that filed, or "Self"); issue areas. The table has every filing with its type, reported income or expenses (labeled "all issues"), the filer's own words naming the bill, and the filing ID. Filings replaced by an amendment are hidden unless the reader asks for them.
   Which tab a filing goes in: **After it became law** when its period starts after the law date, or its words name the public law, carrying it out or rulemaking under it; otherwise **This bill** when its words name this bill's number; otherwise **Earlier versions** (it names only an earlier number, or its period ended before this bill was introduced).
9. **Sources and notes:** every source, a data date for each kind, and how the kinds are kept apart.

## Rules applied

- Vote counts, lobbying filings, LD-203 money and FEC PAC totals are separate figures; nothing is added across them, or across the three lobbying tabs.
- A lobbying filing's income or expenses cover every issue on the filing, so they are shown per filing and never totaled for the bill.
- The latest filing for the same registrant, client and period is the one counted; amendments replace what they amend.
- Contributions appear beside the votes with neutral labels ("Yea voters", "received any"); nothing says or implies a reason for a vote. A reason appears only as the member's own words from a primary source (not in this draft).
- Every number has its data date and source in its ⓘ: roll call ID, LDA filing ID, or the LDA search used for counts.
- No individual donors appear. FEC donor data is not used.

## Live data, later

- Members: join `votes` to `people` for party, state and record links; House names then show like Senate names.
- Lobbying match: LDA activity text is free text. Match on the bill number in its common spellings ("S. 1582", "S.1582"), the short title, and earlier numbers for the same bill, then store the match with its tab (this bill, earlier, after law) so the rolling job can re-sort it as new filings and steps arrive. No one moves matches by hand: a match the rule no longer supports is dropped on the next run.
- LD-203: `lda_contribution_items.honoree_person_id` links items to members once entity resolution runs; the organization comes from the registrant on the bill's filings.
- Stated reasons (`stated_reasons`): a quote mark beside a member in the vote table, opening their own words and source.
- State bills (`/bills/az/2022/hb-2417`) use the same layout with Open States votes; the lobbying sections depend on what each state publishes.

## Decisions (maintainer, Dec 22, 2026)

1. Show each voter's FEC "From PACs" total by how they voted, on this page and on their record page. Done as section 7.
2. Filings that name earlier versions count, and so does lobbying after the bill became law; the three go in tabs so they are not confused. Done as sections 6 and 8.
3. The page opens on the most recent vote.
4. The path to law is a timeline, reusing the knowledge base's timeline restyled for this design system, with red and blue used for party on votes.
5. Components render from stored data and settings so the rolling ingest and research loop can rebuild them and change where and when they show.

To fold into `docs/design/DESIGN.md` once this draft is approved: party colors now also appear in vote bars on timelines (always with the party letter), and the timeline component's look.

## Screenshots

Before and after screenshots are in the PR description, taken on GitHub's runner by a temporary workflow (removed again) and stored on the `ui-screenshots-pr-53` branch. Before is main's placeholder at `/bills/119/s-1582`; after is this branch at the same address (opens on the most recent vote, House roll call 200), plus `?vote=senate-119-1-318`. The two bill routes are also in `.github/ui-screenshots.json` for the repo's UI screenshots check (PR 55).

## No hand review (Dec 24, 2026)

Following the maintainer's "Keep none of them" (PLAN.md, No hand review), nothing on this page waits for a person: the summary is the CRS text as published, positions show only when an automatic check confirms them in their source, and lobbying matches are sorted by rule. The page renders the summary's HTML as plain text blocks (`parseSummaryHtml`), never as markup. Errors go through the report form at `/report`.
