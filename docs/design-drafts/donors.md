# Donors pages: design draft

Status: draft for the maintainer's review (Dec 22, 2026). Nothing here changes `docs/design/DESIGN.md` or `docs/PLAN.md` until approved.

Routes: `/donors` (directory, new) and `/donors/[slug]` (one committee). Built on the live 2026 FEC load, reusing the record page's components (`RecordMoneyDonut`, `RecordUsMoneyMap`, `RecordTableDialog`, `RecordDataTable`, `RecordBarRows`, `StampInfo`, `PartyChip`).

## What was built

### Donors directory (`/donors`)

Laid out like the Officials directory (PR 48), so the two read as one system:

1. Eyebrow "PACs and other committees", title, and the **2026 / Career** switch.
2. **Filter bar**: name or FEC ID filter, kind chips with counts (PACs, Super PACs and outside spenders, Leadership PACs, Party committees, Campaign committees, Other committees), and the registered state. On phones the bar scrolls sideways.
3. **Result bar**: count, "Clear filters", sort select (To candidates, Spent supporting, Spent opposing, Number of candidates, Name) and a direction button. Every choice is written to the URL.
4. **Table**: committee cell (ink initials tile, name, connected organization or FEC type, state), To candidates, Candidates, Recipients by party (party chips with shares of direct gifts), Outside spending (✓ supporting and ✕ opposing as two amounts). Headers sort. 50 rows at a time. On phones each row shows the name and the sorted figure only; Recipients by party hides under 1100px.

Committees only. Individual donors are not listed (search leaves them out too).

### Donor page (`/donors/[slug]`)

Follows the DESIGN.md "Donor page" spec and `mockups/donor.html`, with the record page's charts:

1. **Profile header**: ink tile with initials, kind as the eyebrow, name in the display face, FEC ID pill, registered state and organization type pills, and an ⓘ with the FEC type, designation, connected organization and the Form 1 stamp, plus a link to the committee on fec.gov. Period switch and Share.
2. **Figures strip**: To candidates, Spent supporting, Spent opposing, each with its count of candidates and its own stamp, and **Recipients by party** as party chips (shares of direct gifts only). "Through joint fundraising" sits in the smaller row below when not zero.
3. **Money at a glance**: three donuts, one kind each: to candidates by party, to candidates by office, and outside spending by the candidate's party (Supporting and Opposing one at a time). Categorical chart colors, not party colors.
4. **Giving over time**: bars, monthly for 2026 (all 24 months, gaps as zero) and quarterly for career. To candidates, Spent supporting and Spent opposing are separate measures, never stacked.
5. **Top recipients**: Candidates is the record page's PAC donut turned around: candidates given $10,000 or more get their own slice (up to 12), the rest in $1,000 ranges, with "See list" and a filterable table. Outside spending lists the 12 largest lines with a ✓ Supporting or ✕ Opposing tag.
6. **Money by state**: the record page's map, by the state of each candidate's seat, one measure at a time; the registered state is outlined.
7. **Funded by**: Employers (individuals grouped by reported employer, never named), Organizations (non-individual contributors by name) and Committees (transfers in). See "Fixture" below.
8. **Sources and notes**.

Every chart and the map has **View as table**. Every figure's ⓘ carries its data date and filing.

## Data

- `supabase/migrations/20261222010000_donor_pages.sql`: `public.donor_profile(slug, cycle)` and `public.donor_directory(...)`, both security invoker, granted to anon. Each kind of money comes back in its own field with its own data date and filing; career adds one kind across cycles only. An FEC committee ID redirects to the slug.
- A campaign committee's transfers to its own candidate are left out of "To candidates" (they move money inside one campaign).
- Committees only, so the functions read `recipient_donor_totals` directly: donor matching (`donor_canonical`) merges individual records only, and a committee's donor record is always its own canonical record.
- Timing on the full 2026 load (local Postgres): profile about 50 ms, directory about 0.5 s. The NAR PAC profile payload is about 220 kB (517 recipients); trimming unused recipient fields would cut it.

### Fixture

`app/fixtures/donor-funded-by.ts` is marked as a fixture. The ingest keeps only money that reaches candidates, so a committee's own receipts are not in the database. The rows were computed once from the real FEC 2026 bulk files (indiv26 and oth26, data as of Dec 20, 2026) for two committees (National Association of Realtors PAC, LCV Victory Fund), and the section shows only for those two, in 2026. To make it live: a rollup in `fec-contributions` of each non-candidate committee's receipts by employer, by organization and by committee, with its own data date and filing.

## Left out, and why

- **Positions** (bills, with how recipients voted): needs approved tags and roll-call votes, as with "Your issues" on the record page.
- **Lobbying** figure: LDA is not loaded and not linked to a committee's connected organization yet.
- **Individual donor pages**: see the questions below.

## Open design questions for the maintainer

1. Should individuals be named on donor pages? This draft names nobody: no page per individual donor, and Funded by shows individuals by employer only. For super PACs, where one person can give tens of millions, the employer row stands in for that person.
2. Should the directory show every kind of committee by default (as built, with kind chips), or open on PACs only and leave campaign, party and leadership committees one chip away?
3. Is "Recipients by party" as party chips right for the directory, or should the column go and stay on the donor page only?

## Noticed along the way

- Record pages count a campaign's transfers to its own candidate as PAC money: on the 2026 load, 63 candidates, about $3.9M (for example, $3.11M of Colin Allred's $3.23M "From PACs" is from his own House committee). The donor pages leave these out. Worth a fix in the ingest or `official_record`.
- Employer names are as filed, so one employer can appear under several spellings ("EXP REALTY", "EXP REALTY, LLC"). The same is true on record pages.
