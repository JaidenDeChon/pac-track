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

**Party colors:** Democratic blue and Republican red have equal lightness, so neither reads as louder. Every other party uses neutral slate. A party color always appears with the party letter and name.

Links are underlined ink.

## Page shell

Mockup: [`mockups/app-shell.html`](mockups/app-shell.html).

- **Header** (sticky): star mark + wordmark, then search.
- **Search** is visible at the top of the page. Once the page is scrolled down, the field hides and a search icon button takes its place. The icon button and the `/` key bring the field back.
- Hiding and showing search never moves the page. On wide screens the field fades in place. On narrow screens it sits on its own row below the header bar, outside the page flow, with a fixed space reserved at the top of the page; it slides up behind the bar to hide and back down to show.
- **Search results** drop down from the field, grouped as People, Donors, Committees and Bills. People show a party-colored initial and their office. A 5-digit zip or a street address adds a "Races for…" result at the top.
- **Sidebar**: Officials & Candidates · Races · Donors · Issues · Bills & Votes · Lobbying · Disclosures & Trades. Icons and labels; the current page is an ink pill. The bottom of the sidebar holds the theme buttons (system, light, dark) and, on desktop, the collapse button. Collapsed, it shows icons only and the theme buttons stack (the choice is saved in the browser). Under 960px it becomes a slide-out drawer opened from a menu button. The drawer has its own header with a close button and the logo, in the same place as in the page header. The drawer slides in and the backdrop behind it fades in together, over 0.3s. With Reduce Motion on, both appear instantly. Both directions use `ease-in-out`. The closed drawer stays rendered just off screen (inert), so the slide starts on the first frame, and focus moves into it only after the slide ends.
- **Footer**: Methodology · Coverage · Corrections · Terms · Privacy, the license, and the FEC no-solicitation notice (`FecNotice`) on its own line.
- **Admin**: no sign-in link anywhere for readers. Admins go to `/admin` directly.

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

**PAC avatars:** inverse of the page theme (ink circle, paper initials) for contrast against the tints. Up to 4, then `+N`. Hover or tap opens a popover with the PAC's name, its documented position and source, its direct contribution, and its outside spending for or against the candidate. Each amount has its own data date and filing ID. A brass ring marks the open or hovered avatar. Shows the PAC's logo when one is on file, taken from the PAC's own site, with a takedown process on request; initials otherwise.

## Official record page

Mockup: [`mockups/official-record.html`](mockups/official-record.html). Opened from "Full record" on a race card. Top to bottom:

1. **Profile header**: square portrait (initials if none) with the party line, office as an eyebrow, name in the display face, party chip and status pills. Below: a **2026 / Career** switch that applies to the whole page, and icon buttons for Compare, Share, Download CSV and RSS. Under the header, **Record** and **PAC money** tabs link the two pages for the person.
   **Records under review**: when one of the person's linked records has an open doubt (`public.link_doubts`), a warning-tint box sits under the header (`LinkDoubts`). Each doubt is one line: its note, a "View filing" link to the record, and its data date. A "Report a problem" link goes to the suggestion form. Settled doubts are not shown.
2. **Figures strip**, five separate amounts, never added together: From PACs, From individuals, Via conduits, Outside spending for, Outside spending against. Each has an ⓘ popover with its source and data stamp.
3. **Your issues**: one block per chosen issue. Its bills, newest first, are a horizontal row of slides that snap into place. Prev/next buttons and a bill count sit in the block's header, with dots under the row. Swipe, arrow keys or the dots also move between slides. One slide is visible on phones and two on desktop, each with the next one peeking in. Each slide shows:
   - The bill number, title and date. Its ⓘ holds the record source, where the summary came from and when it was reviewed, and the stamps for both totals.
   - **Summary line**: the record tag followed by what the bill would do, e.g. "✓ Voted for capping insulin copays at $35 a month in private plans."
   - **Cost line**: what the bill costs or requires, e.g. "Raises premiums by $1.4 billion over 10 years, per CBO."
   - **No summary**: for a state bill whose state publishes none, the record tag stands alone and a gray note takes the place of both lines: "No summary published by Arizona." with a "Bill text" link.
   - **Stated reason**, when one is on record from a primary source: the official's words in quotes, with a brass rule on the left and the source and date as a link below. Its ⓘ row names the citation.
   - The In favor and Opposed boxes from the race card, each with the total of direct contributions from those PACs.

   Under the blocks, an **All issues** row expands the remaining issues below the reader's, each with its slides. Issues with no recorded actions are left out.
4. **Timeline**: bars of PAC contributions (monthly for 2026, quarterly for Career) over a lane of the official's actions on bills in the reader's issues (✓ for, ✕ against). Hovering or tapping a bar shows the amount and its stamp. Hovering or tapping an action shows the bill, the source, and contributions from PACs on each side in the 90 days before (total and number of contributions). Markers that would touch stack into a second row.
5. **Top donors**: PACs, Employers (individual contributions grouped by reported employer) or Outside spending (with a Supporting or Opposing tag). Each row has an inverse avatar, a bar scaled to the top row and the amount. An "All…" row links to the full list.

## Donor page

Mockup: [`mockups/donor.html`](mockups/donor.html). Opened from a PAC avatar, a donor row or search. Same frame as the official record page. Top to bottom:

1. **Profile header**: square ink tile with the committee's initials (no party line), committee type as an eyebrow, name in the display face, FEC ID in mono and the year registered. Its ⓘ holds the connected organization, filing frequency and the Form 1 stamp. Same **2026 / Career** switch and icon buttons.
2. **Figures strip**, four separate amounts, never added together: To candidates, Spent supporting, Spent opposing, Lobbying (from the connected organization's LDA reports). A fifth cell shows **Recipients by party** as party chips with percentages of direct contributions. Each has an ⓘ with source and stamp.
3. **Positions**: one block per reader issue, then "Other issues". Bills are snapping slides, as on the record page. Each slide shows the bill meta (with a "Re-checking" pill while a tag's source is being re-verified), the summary line led by a **Supports** or **Opposes** tag, and the cost line. The two boxes are **Voted for** and **Voted against**: the amount this PAC gave to recipients on each side, with up to three recipient avatars and a count. Tapping an avatar shows the person, party, office, their vote with the roll call, and what this PAC gave them, with its stamp. A bill with no floor vote shows a dash in both boxes.
4. **Giving over time**: bars of direct contributions to candidates, monthly for 2026 and quarterly for Career. No action lane.
5. **Top recipients**: Candidates (party chip and office under the name) or Outside spending (with a Supporting or Opposing tag).
6. **Funded by**: Employers (individual contributions grouped by reported employer) or Committees (transfers in). Rows link to the donor's own page. Names of individual donors are not listed.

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

