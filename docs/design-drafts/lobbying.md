# Lobbying pages: design draft

Status: draft for the maintainer's review (Dec 24, 2026). Nothing here changes `docs/design/DESIGN.md` or `docs/PLAN.md` until approved.

Routes: `/lobbying` (lists), `/lobbying/[slug]` (one organization, new) and `/lobbying/firms/[slug]` (one lobbying firm, new). For example `/lobbying/coinbase` and `/lobbying/firms/franklin-square-group`. PLAN.md lists only `/lobbying`; the two new routes join it if approved.

Built from the merged donor and record pages: the same header frame, figures strip, bars, ⓘ stamps, table dialogs, and the list pattern with the filter and sort dropdowns at the top right.

## What a lobbying report can and can't say

The pages follow from how the Lobbying Disclosure Act (LDA) reports work:

- An **organization** with its own lobbyists files a quarterly report (LD-2) with its total lobbying **expenses**. Those include what it pays outside firms.
- A **firm** files one LD-2 per client with its **income** from that client.
- So the two overlap, and adding them counts some money twice. They are two figures everywhere: "Own expenses" and "Paid to firms".
- A report gives one amount for everything in it. Issue areas, bills and offices have counts of reports, never amounts.
- A report lists bills in the filer's own words and does not say which side the filer took. The pages say so and show no stance.
- Under $5,000 a filer checks a box in place of an amount. Those show as "No amount given", never as $0.
- An amendment replaces the report it amends. This changes real numbers: in the third quarter of 2026, Huntington Ingalls Industries' own report went from $11,300,000 to $1,130,000, and Gilead Sciences' from $6,580,000 to $2,320,000. The lists and the page show the amended amount with "Amended from", and both filings are in the ⓘ.
- Some firms are hired by another firm ("Tiber Creek Group on behalf of Gilead Sciences, Inc."). That income can already be inside the first firm's, so it is listed under "Through another firm" and left out of "Paid to firms".

## Layout

### Lists (`/lobbying`)

1. Eyebrow with the quarter, title, and an **Organizations / Firms** switch (`view` in the URL).
2. Name filter on the left; **issue area** filter, **sort** dropdown and direction at the top right of the content. A quarter dropdown joins them when more than one quarter is loaded. Every choice is in the URL.
3. **Organizations**: Own expenses (default sort, largest first), Paid to firms, Firms, Issue areas (three, then "+N"). Amounts open their stamp.
4. **Firms**: Income, Clients, Issue areas.
5. On phones each row shows the name and the figure it is sorted by. Issue areas hide under 1100px.

### Organization page (`/lobbying/[slug]`)

1. **Header**: ink tile with initials, "Lobbying · Organization", name, registered state, a link to its PAC's donor page when there is one, an ⓘ with every client name filers used for it, the **quarter** dropdown, and Share.
2. **Figures**: Own expenses, Paid to firms, Issue areas, Lobbyists.
3. **By quarter**: two charts side by side, own expenses and paid to firms, each with its own scale and never stacked. Pressing a bar opens that quarter.
4. **Firms hired**: each firm's income as a bar, with "New this quarter" and "Ended" marks, then "Through another firm".
5. **Issue areas**: how many reports list each. A row opens to the filers' own words.
6. **Bills named** (linked to congress.gov for now) and **Offices contacted**, both as counts of reports.
7. **Lobbyists**: how many are named, and those who disclosed an earlier government position. The table lists everyone.
8. **Contributions it reported** (LD-203): campaign contributions and honorary expenses, one type at a time. The campaign ones also appear in FEC data, and the ⓘ says they are never added to it.
9. **Filings**, each linked to the report on lda.gov, and **Sources and notes**.

A section with nothing on file does not show, so a page built from less data is shorter, not full of blanks.

### Firm page (`/lobbying/firms/[slug]`)

Header, figures (Lobbying income, Clients, New clients, Ended), **Clients** with the firm's income from each, **Issue areas** by number of clients, Filings, Sources and notes. Clients with an organization page link to it.

## Design calls, with reasons

- **By quarter, not 2026 / Career.** Reports are quarterly, and one quarter answers "who is lobbying now". The site's 2026 means the two years 2025 and 2026, which would put seven reports into one figure. Question 1 below.
- **Own expenses first.** It is the one figure an organization reports about all of its own lobbying. Sorting by paid to firms is one press away.
- **No total anywhere**, for the overlap above.
- **No bars for issue areas on the organization page.** Counts out of eight reports read better as "7 of 8 reports", and a bar could pass for money.
- **Each quarter chart has its own scale.** The National Association of Realtors reports $27.4M of its own and $300K paid to firms; on one scale the second would not show.
- **Chart colors only.** No party colors, and nothing marks an amount as high or low.
- **Lobbyists' personal contribution reports are left out**, as on the bill page. Only the organization's own report shows.

## Sample

The live `lda_*` tables were empty when this was built, so the pages read `server/fixtures/lobbying.ts` and `lobbying-sample.json`: 247 real filings, read from the public lda.gov API on Dec 24, 2026, without a key.

- Every third-quarter 2026 report naming one of nine organizations as the client: the eight whose own report first listed $5 million or more, and Coinbase (it also appears on the sample bill page). A ninth report over $5 million was a firm's income from one client, not an organization's own expenses, so it is not in the list.
- All 2025 and 2026 reports for the National Association of Realtors and Coinbase, with the filers' words, offices and lobbyists for 2026.
- Every third-quarter 2026 report by Franklin Square Group, for the firm page. Other firms in the Firms list count sample clients only, say so in their row, and have no page.
- Coinbase's own LD-203 report for January to June 2026.

Limits: filers' words are cut at about 110 characters; bills are complete only for the two organizations' own third-quarter reports and otherwise come from those cut words; the U.S. Chamber of Commerce's report was too long to read whole, so its issue areas show as "14+"; long honoree lists on LD-203 items are shortened. The pages say what the sample is beside the quarter and in the sources.

Amounts, filing IDs and issue codes were read out of the API's answers by a language model, then checked: ID format, no duplicates, and the number of filings against the API's own count for each search. Every organization's own third-quarter report, and the two organizations' reports for the first half of 2026, were read twice and agree. The rest were read once, so treat the sample as design material, not as a record.

## Going live

No migration is needed for this draft. The pages' code takes a list of reports (`shared/utils/lobbying.ts`), so going live is:

1. Database functions for the lists and the two pages over `lda_filings`, `lda_activities`, `lda_activity_lobbyists`, `lda_activity_government_entities` and `lda_contribution_*`, using `superseded_by` for amendments (the ingest already sets it by the same rule). This is a migration.
2. **Organizations.** LDA client IDs belong to one firm, so one organization has many, under many names (five spellings of Meta Platforms in one quarter). Group them on a normalized name, with uncertain matches held for the admin review screens, like donor matches.
3. **PAC link**: from the PAC named on the LD-203 report and the FEC's connected organization, also reviewed.
4. **Bills named**: link to our own bill pages when they exist, and share the match with the bill page's lobbying tabs.
5. Search: add organizations and firms.
6. `LDA_ISSUE_AREAS` and `lobbyFilingLabel` here cover what the bill page draft has in `LDA_ISSUES` and `ldaTypeLabel`; keep one set once both are merged.

## Questions for the maintainer

1. **Quarter or whole years?** Built: one quarter at a time, with the chart for the trend. The other way is the site's 2026 / Career switch, adding up the quarters.
2. **Should lobbying firms get their own pages?** Built: yes, with a Firms list. Without them the section is about organizations only.
3. **Name individual lobbyists?** Built: name, who they work for and the government positions they disclosed, nothing else, and no page of their own. The other way is counts only.
