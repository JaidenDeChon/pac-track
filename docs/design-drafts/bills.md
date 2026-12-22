# Bill page: design draft

Draft for the maintainer to react to. Route `/bills/[congress]/[bill]`, for example `/bills/119/s-1582`. Built from the locked officeholder page (PR 50): same header frame, cards, ⓘ stamps, donuts, bar rows and "View as table" dialogs.

## Sample bill

GENIUS Act (S. 1582, 119th Congress), Public Law 119-27. Picked because it has three recorded roll calls (a failed Senate cloture vote, Senate passage, House passage), more than a thousand lobbying filings that name it, and LD-203 contributions from organizations that lobbied on it.

Congress and LDA data are not loaded yet (they need the GitHub secrets), so the page reads a fixture: `server/fixtures/bill-us-119-s-1582.ts`, served by `server/api/bills/[...path].get.ts`. Every other bill is a 404 until the live read exists. What the fixture holds, all taken by hand from public records on Dec 22, 2026:

- **Roll calls:** Senate votes 119-1-240 and 119-1-318 (senate.gov) and House roll call 2025-200 (House Clerk), every member's position. House members are as the Clerk prints them ("Scott, David"), not joined to people, so they have no party or state per member; the party totals come from the Clerk's own table.
- **Lobbying:** per-quarter counts are the LDA API's totals for a text search on "GENIUS" (amendments and registrations included; 1,059 filings, 2025 Q1 to 2026 Q4). The filing list is a sample of 38 filings, not all of them.
- **LD-203 contributions:** the PAC items of two organizations that lobbied on the bill (SIFMA and Coinbase), to senators who voted on roll call 318, from their 2025 mid-year and year-end reports. Individual lobbyists' own items are left out.
- **Summary lines:** drafted from the CRS Insight (IN12553) and the CBO estimate (July 11, 2025). Not reviewed.
- FEC money per member is not in the fixture: the FEC hosts could not be reached from the drafting session.

Delete the fixture once the API reads `bills`, `bill_summaries`, `bill_documents`, `roll_calls`, `votes` and the `lda_*` tables.

## Layout, top to bottom

1. **Header:** an ink tile with the bill number where a portrait would be (like the donor page's initials tile), "Senate bill · 119th Congress · S. 1582" as the eyebrow, the short title in the display face, the full title, pills (Became law, Public Law 119-27, Introduced date), sponsor with party chip, Share. The eyebrow's ⓘ names earlier bills under the same name (S. 394, S. 919), since filings use those numbers.
2. **Overview cards:** What it does (the two reviewed lines, each with its own ⓘ and sources), Path to law (dated steps; a step decided by a roll call opens that vote below), PAC positions on this bill (In favor and Opposed boxes as on race cards; a dash when none are reviewed), Resources.
3. **Figures strip:** Senate passage, House passage, lobbying filings naming it, and contributions from lobbying groups' PACs. Counts and money are separate cells, never added.
4. **Votes:** a picker of every roll call (passage first, then newest). The chosen vote (`vote` in the URL) shows its question and result, the tally with a bar, one dot per member grouped by Yea, Nay and Not voting with the party letter inside the dot, a party table, and "View as table" with every member (filter by name or state). Vote colors are chart colors; party color stays on party chips. The page opens on the passage vote in the chamber where the bill started.
5. **Money from groups that lobbied on it:** LD-203 contributions from organizations whose lobbying filings name the bill, to members who voted on the chosen roll call. A donut by how members voted ("15 of 68 received any"), largest recipients with their vote, and by organization. A switch for "90 days before the vote" (the default, as in the vote timing popover) or the vote's calendar year, written to the URL (`span`). The table lists each item with its LD-203 filing ID.
6. **Lobbying:** filings naming the bill by quarter, with a dashed line at the quarter it became law; who lobbied (client, with the firm that filed, or "Self"); issue areas on those filings. The table has every filing with its type, reported income or expenses (labeled "all issues"), the filer's own words naming the bill, and the filing ID. Filings replaced by an amendment are hidden unless the reader asks for them.
7. **Sources and notes:** every source, a data date for each kind, and how the kinds are kept apart.

## Rules applied

- Vote counts, lobbying filings and LD-203 money are separate figures; nothing is added across them. LD-203 money is never added to FEC money.
- A lobbying filing's income or expenses cover every issue on the filing, so they are shown per filing and never totaled for the bill.
- The latest filing for the same registrant, client and period is the one counted; amendments replace what they amend.
- Contributions appear beside the votes with neutral labels ("Yea voters", "received any"); nothing says or implies a reason for a vote. A reason appears only as the member's own words from a primary source (not in this draft).
- Every number has its data date and source in its ⓘ: roll call ID, LDA filing ID, or the LDA search used for counts.
- No individual donors appear. FEC donor data is not used.

## Live data, later

- Members: join `votes` to `people` for party, state and record links; House names then show like Senate names.
- Lobbying match: LDA activity text is free text. Match on the bill number in its common spellings ("S. 1582", "S.1582"), the short title, and earlier numbers for the same bill, then store the match so a reviewer can remove a wrong one.
- LD-203: `lda_contribution_items.honoree_person_id` links items to members once entity resolution runs; the organization comes from the registrant on the bill's filings.
- Stated reasons (`stated_reasons`): a quote mark beside a member in the vote table, opening their own words and source.
- State bills (`/bills/az/2022/hb-2417`) use the same layout with Open States votes; the lobbying sections depend on what each state publishes.

## Open questions for the maintainer

1. ~~Beside the votes, should the page also show each voter's FEC "From PACs" total by how they voted?~~ Answered Dec 22, 2026: no. The bill page shows only money from groups that lobbied on the bill; each member's overall PAC totals stay on their own record page.
2. Which lobbying filings count for a bill: any filing that names it or an earlier bill under the same name (S. 394, S. 919), or only filings that name this bill number, and should filings about carrying out the law after it passed count too?
3. Which vote should the page open on: the passage vote in the chamber where the bill started (this draft), or the most recent vote?

## Screenshots

Not taken yet: there is no browser in the drafting container, and installing a headless Chromium needs the maintainer's yes.
