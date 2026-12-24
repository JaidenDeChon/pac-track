# Issues pages — design draft

Draft for review, Dec 22, 2026. Routes `/issues` and `/issues/[slug]` (PLAN.md, Routes). Built in the
locked officeholder style (DESIGN.md, Official record page) and reusing its components: `StampInfo`,
`RecordMoneyDonut`, `RecordTableDialog` + `RecordDataTable` ("View as table" on every chart),
`RecordUsMoneyMap`, `RecordCommitteeAvatar`, `PartyChip`. Nothing here changes DESIGN.md yet; once the
layout is approved, its sections move there.

## Issues index (`/issues`)

1. Title, then one line on what an issue page holds and why the first twelve are in this order (Pew).
2. **Your issues**: the reader's issues (up to 3, from Settings) as cards, with **Change issues**.
3. **All issues**: the 12 v1 lenses in Pew rank order, by official name or the reader's own name
   (with the official name under it). A card shows the rank, the name, and what is on
   file: bills (and how many had a floor vote), groups with positions, and when positions were last
   checked. With none on file it says "No positions on file yet." The reader's issues carry an
   ink top rule and "Your issue".
4. **More issues**: the next tier.

## Issue page (`/issues/[slug]`)

1. **Header**: eyebrow with the Pew rank ("9 of 12 in Pew Research Center's ranking", or "More
   issues"), the name in the display face, **Rename**, and one line on which bills are filed here and
   how, with its source. The name is the official Congressional Research Service name ("Firearms and
   explosives"). A reader can give the issue their own name (saved in the browser); then "Official
   name: …" shows under it with **Use it**, and the Rename box has **Use the official name**. **2026 / Career** switch (written to the URL as `cycle`), **Add to your issues**
   (saved in the browser; disabled with a tooltip when the reader already follows 3), Share.
2. **Figures strip**: Bills (with how many had a recorded vote), Groups with positions, and direct
   contributions this cycle from the PACs of groups **in favor of** and **opposed to** the anchor bill,
   as two separate cells. Each cell has its ⓘ with the data date and FEC file.
3. **Bills**: snapping slides, newest first by anchor rule. Each slide: number, Congress and status;
   title; the two summary lines (what it does, what it costs, or "No cost estimate on file"); sources;
   floor votes by chamber with tally, date and roll call link; **✓ In favor** and **✕ Opposed** boxes
   holding the groups (popover: stance, verbatim excerpt, source and date, date checked, the group's
   PACs and FEC IDs); and **Money next to votes**: for members serving now who voted, direct
   contributions this cycle from each side's PACs, by how they voted (Voted for, Voted against, Did
   not vote), with the number of members each went to. Its table dialog lists every member. A bill
   with no floor vote shows dashes.
4. **Money from groups with positions**: a donut of direct contributions by PAC, grouped under each
   side of the anchor bill; **Top recipients** for one side at a time (In favor / Opposed switch); a
   map of the same side's money by the recipient's state.
5. **Outside spending by these groups**: Supporting and Opposing one at a time, by candidate, with the
   spending committee. Its own section, never added to direct money.
6. **Positions on file**: every tag that matched its source: group (with FEC IDs), stance on the bill, verbatim
   excerpt, source with date, archived copy when on file, date checked, and "Matches source" or
   "Re-checking". **Report an error** opens the error report form (`/report`) with this page filled in.
7. **Sources and notes**, as on the record page.

Empty issue: header, then one line that no positions are on file yet. Career with no career money: bills and positions stay; money sections give way to one
line with a link back to 2026.

## Anchor bill

The donut, the figures and the top recipients split groups by their stance on one bill: the most
recent bill in the issue with a recorded vote (the race card rule in PLAN.md). Groups with no
position on it go under "No position on this bill".

## Issue names (decided Dec 22, 2026)

Issues use the official CRS names, which also decide which bills go under them. Readers can rename
any issue for themselves and revert to the official name (Jaiden, Dec 22: "Let's use the official
name and give the user the ability to give it their own name … As well as revert to the original
name."). Names are kept in the browser's local storage, not in the URL, so a shared link shows the
official name.

**Storage and the path to accounts.** Readers have no accounts yet, so names live in local storage
under `pt-issue-names` as a versioned record: `{ version: 1, names: { [issueSlug]: { name,
updatedAt } }, choices: { [issueSlug]: { recommended, answer, decidedAt } } }` (`IssueNamesRecord` in `app/utils/issues.ts`; read only through `parseIssueNames`,
written only through `useIssueNames`). Reverting removes the issue's entry. When reader sign-in
exists, the first sign-in on a device reads this record and posts it to the account, keyed by issue
slug; where the account already has a name for the same issue, the newer `updatedAt` wins. After a
successful import the account is the source and local storage becomes a cache of it. A later change
to the record's shape bumps `version` and adds an upgrade step in `parseIssueNames`, so old records
still import. Reader settings (`pt-settings`) can move the same way.

Official names set so far: Gun policy → Firearms and explosives (legislative subject); Housing &
homelessness → Housing and Community Development; Immigration & border → Immigration; Jobs & wages →
Labor and Employment; Education → Education; Civil rights & LGBTQ equality → Civil Rights and
Liberties, Minority Issues (policy areas, checked against Congress.gov's list). The others span more
than one policy area or need a subject term that could not be read from the build sandbox, so they
keep their working names until mapped: Money in politics, Health care costs, Cost of living,
Government ethics, Budget & taxes, Drug addiction, Crime & public safety, Climate & energy, Foreign
policy & defense, Social Security & Medicare, Abortion.

## Group statements and PACs (decided Dec 22, 2026)

A group's stated position is shown with the PACs connected to it, always labeled as the group's
statement with its source and date, never as the PAC's own giving or record (Jaiden, Dec 22:
"Yeah, let's show it. Let's make sure that we can be explicit about it so that it's not
misleading."). Where it shows:

- Bill slides: the popover heads "Group's statement" and says the PACs are counted on that side.
- Money: the donut groups PACs under "PACs of groups in favor of / opposed to [bill]", each PAC
  noted "PAC of [group]"; the figures say "From PACs of groups …".
- Positions on file: the column is "Group's stated position", the row says "Statement by [group],
  not a filing by its PACs", and a separate dashed box, "The PACs' own giving", lists what each PAC
  gave to members who voted for and against the bill. When a PAC's giving points the other way from
  the group's statement, both sit side by side, kept apart.

This works for every issue page, including topics readers add ("Let's also make sure that's
supported for the topics that you add yourself and not just the canned ones."): the components read
only an `IssuePage`'s tags and committees, so a reader-added topic renders the same way.

## Reader-added topics (decided Dec 22, 2026)

No person reviews, approves or merges anything here (Jaiden, Dec 24, on every step that needs
someone signing in to work by hand: "Keep none of them"). This replaces the Dec 22 answer that
reader-added topics are reviewed first. A topic a reader adds stays in their own browser, with the
same rename and revert as above; adding one is not built in this draft. When automatic research on
a topic produces a recommended name, the reader who named the topic is asked once, in a box under the title: "Research on this
topic recommends the name …. Use it in place of your name?" with **Use [name]** and **Keep my
name**. Keeping leaves their own name, with the same rename and revert as above. The answer is saved
with the names record (`choices`, keyed by topic, with the recommendation it answered), so a later,
different recommendation asks again.
The full data plan for topics (merging into buckets, rolling research, citations) is in
`docs/design-drafts/issues-data-plan.md` on PR 52.

## Build notes

- **Data.** No tags, `bill_issues` or roll calls are loaded yet, so the page reads a fixture
  (`app/utils/issue-fixtures/`, marked FIXTURE in code) for gun policy only. Every other issue shows
  the empty state. The fixture is drawn from real records: money from the FEC bulk file pas226 (file
  dated Dec 20, 2026; memo entries left out), the Senate roll call on S. 2938 (65 to 33, June 23,
  2022), and positions checked against each group's own statement on Dec 22, 2026. How to rebuild
  it: `docs/design-drafts/issues-fixture/README.md`.
- **Senate only for money next to votes.** House roll calls were not reachable from the build
  sandbox, so the fixture covers senators. The layout is the same for the House.
- **Left out of the fixture.** Gun Owners of America's statement on the Senate package does not name
  the bill, so it would not pass tag verification as written; it is not shown.
- **Outside spending** comes from pas2 24E/24A rows in the fixture. The real page reads the
  deduplicated `outside_spending` table.
- **Cost line for S. 2938** is CBO's figure for Division A as entered in the Congressional Record;
  the real page uses the CBO estimate stored as published.
- **"Add to your issues"** works for the 12 v1 lenses only, because Settings keeps v1 slugs. The next
  tier has no button until Settings takes them.
- **Not done in this draft:** the issue picker dialog, RSS and CSV buttons, the timeline, House money
  next to votes, and adding a topic of the reader's own.
- **Positions publish only by an automatic check.** With no person approving positions, a position
  reaches the page only once an automatic check finds its excerpt in its source. That check is not
  built yet; the fixture's positions were checked by hand against each group's statement for this
  draft.

## Open questions for the maintainer

1. ~~How bills are filed under an issue.~~ Decided: official CRS names (see Issue names).
2. ~~A group's statement and its PACs.~~ Decided: show it, explicitly (see Group statements and PACs).
3. ~~Reader-added issues.~~ Decided: no review by a person; a reader's topic stays in their browser (see Reader-added topics).
