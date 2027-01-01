# pac-track — Design

Reference for building the UI. Tokens live in [`tokens.css`](tokens.css). Open the mockups in [`mockups/`](mockups/) in a browser to see the decisions below in place. All people, groups, bills and figures in the mockups are examples.

## Stack

- **Nuxt UI + Tailwind CSS.**
- Light and dark modes, following the system setting by default, with a manual toggle.

## Gestalt

- Neutral and content-first. The site's frame is ink, paper and one brass accent. Photos and figures carry the color.
- Modern, with a touch of patriotism carried by the display type and the star mark. No eagles, flags, or stock imagery.
- **Minimal on-screen text.** Labels are short. Explanations, data stamps (date + filing ID) and definitions go in ⓘ popovers attached to the thing they describe. If a line of text can move into a popover, it does.
- Equal treatment: every person gets the same layout, crop, size and color weight.

## Type

| Role | Face | Use |
|---|---|---|
| Display | Libre Caslon Display | Page titles, initials on cards without a photo, dialog titles. Used sparingly. |
| Text and headings | Public Sans | Everything else. Headings at weight 800, tracking -0.02em. |
| Reference | IBM Plex Mono | Filing IDs and data stamps inside popovers. |

Numbers use `tabular-nums`.

## Shape and chrome

- Radius 10px for cards, boxes, buttons and popovers. Pills are fully rounded.
- Header: surface background with a hairline bottom border, and a brass star mark beside the wordmark.
- Focus ring: 3px brass, offset 2px.

## Motion

- **Movement takes 0.3s.** Anything that changes position or size: slides, drawers, rows that move in or out.
- **Everything else takes 0.2s.** Color, background, border and opacity changes on their own, such as hover and pressed states.
- A fade or color change that goes with a movement uses the movement's 0.3s, so they finish together (for example, the backdrop behind the drawer).
- Respect Reduce Motion: with it on, nothing moves or fades; changes are instant.

## Color roles

Each color has one job. Party color never doubles as interface or status color.

| Nuxt UI color | Role | Used for |
|---|---|---|
| `primary` | Ink | Buttons, active nav, selected pills |
| `neutral` | Cool slate | Text, borders, surfaces |
| `secondary` | Brass | Focus ring, star mark, hover ring on avatars. Never a large fill. |
| `error` | Vermilion | Errors, always with icon and text. Faint tint marks "Opposed". |
| `warning` | Amber | Stale data, pending re-verification |
| `success` | Teal green | Approved, verified. Faint tint marks "In favor". |
| `info` | Ink 2 | Neutral notices |
| none (custom) | Party | Party chip and the line under the photo. Nothing else. |

**Charts:** figures carry the color. Categorical slices use `--pt-chart-1` to `--pt-chart-5`; amounts use the light-to-strong ramp `--pt-seq-1` to `--pt-seq-5`, with `--pt-seq-0` for none. Chart colors are never party or status colors.

**Party colors:** Democratic blue and Republican red have equal lightness, so neither reads as louder. Every other party uses neutral slate. A party color always appears with the party letter and name.

Links are underlined ink.

## Page shell

Mockup: [`mockups/app-shell.html`](mockups/app-shell.html).

- **Header** (sticky): star mark + wordmark, then search.
- **Search** is visible at the top of the page. Once the page is scrolled down, the field hides and a search icon button takes its place. The icon button and the `/` key bring the field back.
- Hiding and showing search never moves the page. On wide screens the field fades in place. On narrow screens it sits on its own row below the header bar, outside the page flow, with a fixed space reserved at the top of the page; it slides up behind the bar to hide and back down to show.
- **Search results** drop down from the field, grouped as People, Donors, Committees and Bills. People show a party-colored initial and their office. A 5-digit zip or a street address adds a "Races for…" result at the top.
- **Sidebar**: Officials & Candidates · Races · Donors · Issues · Bills & Votes · Lobbying · Disclosures & Trades · Compare. Icons and labels; the current page is an ink pill. The bottom of the sidebar holds the theme buttons (system, light, dark) and, on desktop, the collapse button. Collapsed, it shows icons only and the theme buttons stack (the choice is saved in the browser). Under 960px it becomes a slide-out drawer opened from a menu button. The drawer has its own header with a close button and the logo, in the same place as in the page header. The drawer slides in and the backdrop behind it fades in together, over 0.3s. With Reduce Motion on, both appear instantly. Both directions use `ease-in-out`. The closed drawer stays rendered just off screen (inert), so the slide starts on the first frame, and focus moves into it only after the slide ends.
- **Footer**: Methodology · Coverage · Corrections · Terms · Privacy · Report an error (opens the form with the current page filled in), the license, and the FEC no-solicitation notice (`FecNotice`) on its own line.

## Home page

Route `/`. Two views of one page; a reader sees only theirs, from the first paint.

- **First visit**: title, the large search field, then a **Your officials** card with the ZIP code field. A search or place lookup (`q` in the URL) shows its results in place of the card.
- **With a saved ZIP code**: title "Your officials", the ZIP code as the eyebrow, and a **Change ZIP code** button whose popover changes or removes it.
  - **District picker**, only when the ZIP code covers more than one House district: one row of buttons, "Not sure" (all of them, the default) and one per district with its share of the ZIP code's land. Until a district is picked, each representative's card says "1 of 2 possible". Picking moves the remaining cards into place over 0.3s.
  - **One card per official**, senators first: initials with the party line, name, party chip and office; then **Newest votes**, **PACs and parties** and **Outside spending**, three rows each, with the data date beside each heading and the roll call or filing ID in each row's ⓘ. No totals.
  - A seat with no one on file has a card that says so. A place with no senators has a line under the cards that says what its delegate can vote on.
- Skeletons take the same space as what they stand for, including the number of cards the reader last saw.

## Race card

Used on race pages, side by side. Order from top to bottom:

1. **Photo**, full width, 4:3, with a 4px party-color line along its bottom. With no portrait on file, the same space shows the person's initials in the display face.
2. **Name**, then a party chip (letter + name) and a status pill (Incumbent, Challenger, Former).
3. **Two figures**, side by side, never added together:
   - *From PACs, 2026*: PAC and party contributions to the campaign.
   - *Outside spending for*: Schedule E spending supporting the candidate. Outside spending opposing them is in this figure's popover.

   Each figure's ⓘ popover holds its data date and filing ID.
4. **PAC support by issue**: one small heading, then one row per issue the reader chose:
   - Top line: issue name + ⓘ, and the candidate's record tag on the right (Voted for, Voted against, Cosponsor, Supports, Opposes, No position).
   - Second line: the bill the row is anchored to: the most recent bill in that issue with a recorded vote. Readers can change this rule on `/settings`.
   - Two boxes: **✓ In favor** (faint success tint) and **✕ Opposed** (faint error tint), each holding an avatar group of PACs that took that side of the bill. An empty side shows a dash.
5. **Full record** link.

**PAC avatars:** inverse of the page theme (ink circle, paper initials) for contrast against the tints. Up to 4, then `+N`. Hover or tap opens a popover with the PAC's name, its documented position and source, its direct contribution, and its outside spending for or against the candidate. Each amount has its own data date and filing ID. A brass ring marks the open or hovered avatar.

## Official record page

Mockup: [`mockups/official-record.html`](mockups/official-record.html). Layout locked by the maintainer on Dec 18, 2026 from the officeholder prototype. Route `/officials/[slug]`; an FEC candidate ID or Bioguide ID in place of the slug redirects to it. Opened from "Full record" on a race card. Top to bottom:

1. **Profile header**: square portrait (initials if none) with the party line, office as an eyebrow, name in the display face, party chip and status pills (Incumbent, Challenger or Former; "Since" year; "On 2026 ballot"). Below: a **2026 / Career** switch that applies to the whole page and is written to the URL (`cycle`), and Compare, Download, Follow and Share buttons (Downloads and sharing, below). Compare opens the compare page with the person as the first side. Under the header, **Record** and **PAC money** tabs link the two pages for the person.
   **Records in doubt**: when one of the person's linked records has a doubt (`public.link_doubts`), a warning-tint box sits under the header (`LinkDoubts`). Each doubt is one line: its note, a "View filing" link to the record, and its data date. A "Report a problem" link goes to the error report form with the page filled in.
2. **Overview cards**: Quick facts (office, in office since, term end, races running in, campaign committees), Top PAC contributors (top five, with "See all" opening the PAC table), and Resources (official site, FEC pages, and reference sites from the person's IDs).
3. **Figures strip**, five separate amounts, never added together: From PACs, From individuals, Via conduits, Outside spending for, Outside spending against. Each has an ⓘ popover with its definition and data stamp. Other figures that are not zero (from party committees, the candidate's own money and loans, joint fundraising transfers, coordinated party spending) follow in a smaller row, each with its own ⓘ. When a person has both federal and state filings, a switch picks whose filings the page shows; they are never combined.
4. **Money at a glance**: one donut per kind of money, never one donut across kinds. The campaign's reported receipts by report line (its own totals), individual money split into named donors ($1,000 or more) and the rest (Direct and Via conduits shown one at a time), and outside spending by spender (Supporting and Opposing shown one at a time).
5. **PAC contributors**: a large donut where the top givers of $10,000 or more get their own slice (up to 12) and everyone else is grouped in $1,000 ranges, under $2,000 merged. Range rows have "See list". The table dialog lists every PAC with a name filter and range chips; refunds larger than gifts show as negative rows.
6. **Money by state**: US map shaded by amount, one measure at a time: PACs by registered state, individuals by the donor's state, and conduit gifts by the donor's state. Small eastern states and D.C. also get boxes. The home state is outlined.
7. **Individual donors**: the largest named donors (only those who gave this candidate $1,000 or more in a cycle) and the top employers of everyone else, with bars.
8. **Sources and notes**: FEC candidate and committee pages, the bulk files used, each kind's data date, the map credit, and short notes on how the figures are kept apart. Nothing on the page is written to the maintainer.

Every chart and the map has a **View as table** dialog with a sortable table. Pointing at or focusing a slice shows its share in the donut's middle.

**Your issues** (bills per chosen issue as snapping slides, with In favor and Opposed boxes) and the **Timeline** (PAC contributions over the official's actions) are part of the design and are added once confirmed tags and roll-call votes are loaded. Issues with no recorded actions are left out.

## Donor page

Mockup: [`mockups/donor.html`](mockups/donor.html). Opened from a PAC avatar, a donor row or search. Same frame as the official record page. Top to bottom:

1. **Profile header**: square ink tile with the committee's initials (no party line), committee type as an eyebrow, name in the display face, FEC ID in mono and the year registered. Its ⓘ holds the connected organization, filing frequency and the Form 1 stamp. Same **2026 / Career** switch and icon buttons.
2. **Figures strip**, four separate amounts, never added together: To candidates, Spent supporting, Spent opposing, Lobbying (from the connected organization's LDA reports). A fifth cell shows **Recipients by party** as party chips with percentages of direct contributions. Each has an ⓘ with source and stamp.
3. **Positions**: one block per reader issue, then "Other issues". Bills are snapping slides, as on the record page. Each slide shows the bill meta (with a "Re-checking" pill while a tag's source is being re-verified), the summary line led by a **Supports** or **Opposes** tag, and the cost line. The two boxes are **Voted for** and **Voted against**: the amount this PAC gave to recipients on each side, with up to three recipient avatars and a count. Tapping an avatar shows the person, party, office, their vote with the roll call, and what this PAC gave them, with its stamp. A bill with no floor vote shows a dash in both boxes.
4. **Giving over time**: bars of direct contributions to candidates, monthly for 2026 and quarterly for Career. No action lane.
5. **Top recipients**: Candidates (party chip and office under the name) or Outside spending (with a Supporting or Opposing tag).
6. **Funded by**: a strip of five separate amounts (From individuals, Via conduits, From organizations, From committees, Transfers in), each with its ⓘ, then the total receipts the committee reported as its own line. Two dropdowns at the top right of the content choose who gave (Individuals, Employers, Organizations, Committees) and the kind of money; it opens on the largest list. Ten bars, and up to 50 rows in **View as table**. Committees link to their own page. Individuals are named at $1,000 or more to the committee in the cycle, with name, occupation, employer, amount, dates and filing only. A House or Senate campaign committee shows a link to the candidate's record instead. A list with nothing to show says why.

## Downloads and sharing

Icon buttons at the right end of every record, donor, race, bill and lobbying header (`PageActions`); list pages have Download at the right end of the row that counts the results, so it is in view on phones.

- **Download** opens a menu of the page's CSV files, one line each: what the file holds and how many rows. Under them, a line says what every row carries and, where the page names individual donors, that they are on the page only. A page with nothing to download has no button.
- **Follow** (record, PAC money and donor pages) opens a dialog with the address of the page's RSS feed, Copy, Open the feed, and a line on what the feed lists. It asks for nothing: no account and no email address.
- **Share** opens a dialog with two tabs. **Link and card** has the page's share card, then Copy link, Save image and, where the device has a share sheet, More ways to share. The copied link spells out the period or quarter shown. **Embed** has a Colors select (the reader's own light or dark setting, light, or dark), the code to paste with Copy, Open the embed, and the embed as another site would show it.

### Share cards

1200 × 630, always in the light theme. Paper background under a double rule (thick brass over thin ink). From the top: the page header's tile (initials with the party line for a person, ink for everything else), eyebrow, name in the display face and pills; then a heading and up to five figures in one white box, each with its label, its amount and its stamp in mono; a one-line note; and the star, wordmark and site address. A figure with nothing on file reads "Unavailable" or "None on file" in tertiary ink, never $0. Pages with no card of their own use the site card.

### Embeds

The share card as a small web page for a frame on another site: `/embed` plus the page's own path. Same double rule, tile, eyebrow, name, heading and note; figures are rows, each with its amount at the right and its stamp in mono under it. The foot has the star and wordmark, and "Full page and sources". Every link opens a new tab. 600 pixels wide at most, and narrower where the other site's column is. An address that no longer has a card says so in the same frame. Colors are the tokens' own, light and dark (`server/utils/embedPage.ts`; a test compares them with `tokens.css`).

### RSS feeds

One entry per roll-call vote and one per filing, so an entry is never counted twice when a filing is read again. A filing with one payment says it in the title ("Abundance PAC contributed $5,000 to …"); a longer one lists its 20 largest payments, one line each, with no total. Every entry has its data date and its filing or roll call.

## Compare page

Route `/compare`. Two officials or two donors (PACs and other committees), never one of each. Opened from the Compare button in a record or donor header, or from a link. Top to bottom:

1. **Title and controls**, top right: Officials / Donors, 2026 / Career (one period for both sides), whose filings when either person has more than one agency's, and Share. Every choice is in the URL (`type`, `a`, `b`, `cycle`, `filings`, `kind`, `sort`).
2. **The two sides**, next to each other at every width once both are chosen: initials tile, office or committee type, name linking to the full page, party and status or FEC ID, and Change, which opens a search field. A side with no one chosen shows the search field. Swap sits between them. The first side's bars are `--pt-chart-1` and the second's `--pt-chart-3`, with a swatch beside each name; party color stays on the party chip and line.
3. **Different periods**: when the two sides cover different dates (campaign reports that end on different days, different years on file for Career, different data dates, or nothing on file for one side), a box says so with each side's dates.
4. **Money**, one line per kind: the label in the middle, the first side's amount and bar to its left, the second's to its right. Each line has its own scale. Kinds are grouped (campaign reports, itemized contributions, outside spending, other money) and never added together. A kind with nothing on file reads "Unavailable" for an official and "None on file" for a donor, never $0.
5. **Officials**: each campaign's reported receipts by report line as shares of its own total, the share of itemized individual money from the home state, and PACs that gave to both. **Donors**: the split of direct contributions by party, and candidates in common for one kind of money at a time (To candidates, Spent supporting, Spent opposing). The lists in common share one scale and have a sort dropdown.

Every part has **View as table** with each side's data date and filing. Under 576px of card width, each label sits above its two bars. Named individual donors are not compared.

## Officials directory

Mockup: [`mockups/officials.html`](mockups/officials.html). Route `/officials`. Top to bottom:

1. Eyebrow and title in the display face, with the **2026 / Career** switch.
2. **Filter bar**: state select; party toggles drawn as party chips (Democratic, Republican, Other; any number on); chamber (All, House, Senate); status (incumbents, challengers, former); an "On 2026 ballot" toggle. On phones the bar scrolls sideways.
3. **Result bar**: count, "Clear filters" when any are on, and a sort select with a direction button. Every choice is written to the URL.
4. **Table**: name cell (small portrait with the party line, name linking to the record, party chip, office, status), From PACs, From individuals, Outside spending (✓ supporting and ✕ opposing as two amounts), Votes with party (with the number of votes; an independent's share carries an asterisk and a hover tooltip naming the caucus compared with). Column headers also sort. Every amount opens its stamp. Sorting by state groups rows under state headers. On phones each row shows the name cell and the sorted figure only. Loads 50 rows at a time.

## PAC money page

Mockup: [`mockups/pac-money.html`](mockups/pac-money.html). Route `/officials/[slug]/pac-money`. Same header as the record page, with the **PAC money** tab on. Top to bottom:

1. **Figures**: From PACs, number of PACs, number of contributions, and PACs at the limit.
2. **By type**: one row per FEC committee type, each with a bar, the amount and its share of the From PACs total.
3. **Your issues**: one card per chosen issue, with two bars: from PACs on the same side as the official's votes and from PACs on the other side, each with a PAC count. "Bills" links to that issue on the record page.
4. **Where PACs are based** and **Contribution size**, side by side on desktop.
5. **All PACs**: name filter, type select, and a table (PAC, type, state, gifts, last gift, amount) sorted by any header. Shows 12 rows, then "Show all". Each amount opens its contributions with filing IDs.

## Coverage page

Route `/coverage`, linked in the footer. Top to bottom:

1. **Now**: one card with how many sources are on schedule, then a line for each one that is late or not loaded yet.
2. **By state**: a table with a row per state or territory and a column per kind of record. A count that is part of a known whole ("50 of 80") has a thin bar in the amount ramp. A federal column's data date is in its header, since it is the same for every state, with "Late" under it when the source is late; its ⓘ says what is counted. State records show their own date, or "None yet" when pac-track has no source. Filter and sort are at the top right. Shows 12 rows, then "Show all". On narrow screens each state is a block (`stack-table` in `main.css`, shared with Sources), and "About these counts" holds what the headers do.
3. **Sources**: per jurisdiction, what each covers, last load, data date with the age expected, and a status: On schedule, Late (amber icon) or Not loaded yet.
4. **Known gaps**: gaps measured from the data first, with their counts, then the lasting ones.

## Error report form

Route `/report`. One card, one column.

1. **Fields**: the page (filled in when a page links to the form with `page`), what is wrong, a link to a source, and an email address. Only "What is wrong" is required; the others say "Optional".
2. **Errors** sit under their field after the first attempt to send, and focus moves to the first one. A request that fails keeps everything typed.
3. **Sent**: the form is replaced by "Report sent", with "Send another" and, when the reader came from a page, "Back to the page".

## Issue picker

- Shown on a reader's first visit, before the first race or official page.
- Up to 3 issues. The 12 v1 lenses appear in Pew rank order, with the next tier under "More issues".
- **Skip** uses the top 3 from the Pew ranking.
- Choices are saved in the URL and in the browser. No account.
- A "Change issues" button in the issue bar above the cards reopens it.

## Copy rules

Follow the neutral-copy rules in `CLAUDE.md`. In addition:

- Use the year alone ("2026"), not "2026 cycle".
- Describe each side by its stance on a specific bill or position, never by a label for the group.
- Bill summaries say what a bill would do and what it costs or requires, from the CRS summary, the CBO estimate or the bill text. They never state why someone voted a certain way.
- A reason for a vote appears only as the official's own quoted words, verbatim, from a primary source.

## Open questions

