# Donors pages: design draft

Status: draft for the maintainer's review (Dec 22, 2026). Nothing here changes `docs/design/DESIGN.md` or `docs/PLAN.md` until approved.

Routes: `/donors` (directory, new) and `/donors/[slug]` (one committee). Built on the live 2026 FEC load, reusing the record page's components (`RecordMoneyDonut`, `RecordUsMoneyMap`, `RecordTableDialog`, `RecordDataTable`, `RecordBarRows`, `StampInfo`, `PartyChip`).

## What was built

### Donors directory (`/donors`)

1. Eyebrow "PACs and other committees", title, and the **2026 / Career** switch.
2. **Controls**: a name or FEC ID filter on the left; at the top right of the content, a filter dropdown for the kind of committee (PACs, Super PACs and outside spenders, Leadership PACs, Party committees, Campaign committees, Other committees, each with its count), a registered-state dropdown, and a sort dropdown (Biggest giving first, Spent supporting, Spent opposing, Number of candidates, Name) with a direction button. Opens on every kind, biggest giving first. Every choice is written to the URL. On phones the dropdowns scroll sideways.
3. **Result line**: count and "Clear filters".
4. **Table**: committee cell (ink initials tile, name, connected organization or FEC type, state), To candidates, Candidates, Recipients by party (small party chips with shares of direct gifts), Outside spending (✓ supporting and ✕ opposing as two amounts). Headers sort. 50 rows at a time. On phones each row shows the name and the sorted figure only; Recipients by party hides under 900px.

Committees only. Individual donors are not listed (search leaves them out too).

### Donor page (`/donors/[slug]`)

Follows the DESIGN.md "Donor page" spec and `mockups/donor.html`, with the record page's charts:

1. **Profile header**: ink tile with initials, kind as the eyebrow, name in the display face, FEC ID pill, registered state and organization type pills, and an ⓘ with the FEC type, designation, connected organization and the Form 1 stamp, plus a link to the committee on fec.gov. Period switch and Share.
2. **Figures strip**: To candidates, Spent supporting, Spent opposing, each with its count of candidates and its own stamp, and **Recipients by party** as party chips (shares of direct gifts only). "Through joint fundraising" sits in the smaller row below when not zero.
3. **Money at a glance**: three donuts, one kind each: to candidates by party, to candidates by office, and outside spending by the candidate's party (Supporting and Opposing one at a time). Categorical chart colors, not party colors.
4. **Giving over time**: bars, monthly for 2026 (all 24 months, gaps as zero) and quarterly for career. To candidates, Spent supporting and Spent opposing are separate measures, never stacked.
5. **Top recipients**: Candidates is the record page's PAC donut turned around: candidates given $10,000 or more get their own slice (up to 12), the rest in $1,000 ranges, with "See list" and a filterable table. Outside spending lists the 12 largest lines with a ✓ Supporting or ✕ Opposing tag.
6. **Money by state**: the record page's map, by the state of each candidate's seat, one measure at a time; the registered state is outlined.
7. **Funded by**: Individuals (named when they gave the committee $1,000 or more in the cycle, with occupation and employer as filed, amount, contributions, last date and filing; no address, city or ZIP), Employers (everyone who gave less, by reported employer), Organizations (non-individual contributors by name) and Committees (transfers in). See "Fixture" below.
8. **Sources and notes**.

Every chart and the map has **View as table**. Every figure's ⓘ carries its data date and filing.

## Data

- `supabase/migrations/20261223224500_donor_pages.sql`: `public.donor_profile(slug, cycle)` and `public.donor_directory(...)`, both security invoker, granted to anon. Each kind of money comes back in its own field with its own data date and filing; career adds one kind across cycles only. An FEC committee ID redirects to the slug.
- A campaign committee's transfers to its own candidate are left out of "To candidates" (they move money inside one campaign).
- Committees only, so the functions read `recipient_donor_totals` directly: donor matching (`donor_canonical`) merges individual records only, and a committee's donor record is always its own canonical record.
- Timing on the full 2026 load (local Postgres): profile about 50 ms, directory about 0.5 s. The NAR PAC profile payload is about 220 kB (517 recipients); trimming unused recipient fields would cut it.

### Fixture

`app/fixtures/donor-funded-by.ts` is marked as a fixture. The ingest keeps only money that reaches candidates, so a committee's own receipts are not in the database. The rows were computed once from the real FEC 2026 bulk files (indiv26 and oth26, data as of Dec 20, 2026) for two committees (National Association of Realtors PAC, LCV Victory Fund), and the section shows only for those two, in 2026. To make it live: a rollup in `fec-contributions` of each non-candidate committee's receipts: named individuals at $1,000 or more (name, employer, occupation, amounts, dates, filing only), employers below that, organizations and committees, each with its own data date and filing.

## Left out, and why

- **Positions** (bills, with how recipients voted): needs confirmed tags and roll-call votes, as with "Your issues" on the record page.
- **Lobbying** figure: LDA is not loaded and not linked to a committee's connected organization yet.
- **Individual donor pages**: individuals are named on committee pages only; they have no page of their own, and site search still leaves them out.

## Maintainer's answers (Dec 22, 2026, voice call)

1. Naming individuals: "We can name individual donors, but extra care has to be taken to ensure that nothing extra is being sent about them." Built as Funded by, Individuals: $1,000 or more to the committee in the cycle, with only the fields shown.
2. Directory default: "Start by biggest donation first", with the sort dropdown and a filter dropdown at the top right of the content ("make that sortable using the same pattern of a drop down being present on the top right, as well as a filter drop down"). Built: opens on every kind, biggest giving first.
3. Recipients by party in the list: kept, as small chips ("we could probably make it look good, and it's not that big").

## Noticed along the way

- Record pages count a campaign's transfers to its own candidate as PAC money: on the 2026 load, 63 candidates, about $3.9M (for example, $3.11M of Colin Allred's $3.23M "From PACs" is from his own House committee). The donor pages leave these out. Worth a fix in the ingest or `official_record`.
- Employer names are as filed, so one employer can appear under several spellings ("EXP REALTY", "EXP REALTY, LLC"). The same is true on record pages.

## Migration order

`supabase db push --remote` (run from main after `git pull`; a plain `db push` goes to the local database) refuses a migration dated earlier than the newest one already in production. The donor pages migration is dated `20261223224500`, after `20261222031500_race_record.sql` (races page), `20261223020000_officials_directory.sql` (officials directory) and `20261223030000_own_committee_transfers.sql` (own-campaign transfers fix). If another migration dated later than this one reaches production first, this file gets re-dated again before merge.
