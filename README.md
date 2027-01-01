# pac-track

Who funds whom in US politics, with sources, in neutral terms.

pac-track shows where money reaches elected officials and candidates at the federal and state level: who gave, how much, through which channel, and how that lines up with documented policy positions and votes. Every number links to its filing and every tag links to its evidence.

**Status:** app scaffold. See [docs/PLAN.md](docs/PLAN.md).

## Develop

Requires Node 22.22+ or 24.15+ and pnpm.

```sh
pnpm install
pnpm dev          # http://localhost:3000
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Database: migrations live in `supabase/migrations`. `pnpm test:db` applies them to a fresh database and checks the access rules; it needs a Postgres server in `TEST_DATABASE_URL` (e.g. `postgres://postgres@localhost:5432/postgres`). Deploy with `npx supabase link`, then, on an up-to-date `main`, `npx supabase db push --remote` (current Supabase CLIs push to the local database unless you pass `--remote`). The local stack uses ports 54420 to 54429 so it can run beside other Supabase projects on the default ports. No one signs in; keep sign-ups off in the Supabase dashboard. New tables start closed: a migration grants the access it means to give.

The app reads the database on the server, through Postgres functions called over Supabase's REST API. Set `NUXT_SUPABASE_URL` and `NUXT_SUPABASE_ANON_KEY` (the project's publishable key, `sb_publishable_...`, or its legacy anon key) in the hosting environment. For local work without the Supabase stack, set `NUXT_DATABASE_URL` to a Postgres database with the migrations applied (for example one loaded by `pnpm ingest`); in `pnpm dev` the functions then run over that connection as the anon role.

Error reports (`/report`) go through Netlify Forms. In the Netlify project, turn on **Forms > Enable form detection** before a deploy, then add an email notification for `error-report` under **Forms > Submission notifications**. Until then the form says that the report could not be sent.

Design rules: [docs/design/DESIGN.md](docs/design/DESIGN.md). The theme lives in `app/assets/css/main.css`, built from `docs/design/tokens.css`.

## Ingest

`pnpm ingest [job ...]` loads public data into the database in `DATABASE_URL`; with no jobs it runs them all, in order. `--part <part>` runs one part of them (`ingest/lib/parts.ts`):

| Job | Loads | Source |
|---|---|---|
| `census-zcta-districts` | ZIP code areas (ZCTAs) to congressional districts, for the ZIP lookup, for the Congress in session and the next | Census Bureau 2020 CD-to-ZCTA relationship files; until a new map has one, its block equivalency file added up by ZCTA (about 1 GB, read once per map) |
| `legislators` | Members of Congress, terms, IDs | unitedstates/congress-legislators |
| `fec-candidates` | Candidates, races (specials under their own `-special` slug), candidacies; joins former members' new FEC IDs to the member | FEC bulk candidate master |
| `fec-committees` | Committees, candidate-committee links | FEC bulk committee files |
| `fec-outside-spending` | Independent expenditures | FEC bulk 24/48-hour reports; regular-report Schedule E from api.open.fec.gov (needs `API_DATA_GOV_KEY`, else notices only and the run fails) |
| `fec-summaries` | Each candidate committee's own report totals (unitemized individual money included), as their own figures; each PAC and party committee's reported total receipts | FEC bulk candidate and PAC summary files (weball, webk) |
| `election-results` | Unofficial general-election results for House and Senate races; a winner call counts only where it matches the state's own count | civicAPI (keyless, attribution required) and pushbuild/us-2026-election-results (CC0, state results feeds) |
| `fec-contributions` | Donors, contributions, conduit earmarks, joint fundraising, self-funding, coordinated party spending, rollups | FEC bulk indiv, pas2 and oth files (DuckDB) |
| `fec-committee-funding` | Who funds each PAC, party and other committee (all but House and Senate campaigns): the 50 largest givers of each kind, and totals over all of them | The indiv and oth Parquet files `fec-contributions` made in the same run; downloaded only when they are missing |
| `az-contributions` | Arizona candidate committees, candidates, donors, contributions, reports, rollups | See The Money API (Arizona Secretary of State; no key) |
| `congress-bills` | Bills, CRS summaries, CBO estimates | api.congress.gov |
| `congress-votes` | Roll calls and member votes | api.congress.gov, senate.gov |
| `lda` | Lobbying registrations, LD-2 and LD-203 reports | lda.gov API |
| `donor-resolution` | Matches donor records that are the same person across spellings and ZIP codes, with confidence scores; merges strong matches and leaves the rest separate | The donors and totals loaded above (no download) |

Variables:

| Name | Use |
|---|---|
| `FEC_CYCLES` | FEC cycles, e.g. `2024,2026`; default the cycle the site shows (`CURRENT_CYCLE`) and any that began since |
| `ELECTION_YEARS` | Election years for `election-results`, e.g. `2026`; default the latest general election that has passed |
| `INGEST_PARQUET_DIR` | Where `fec-contributions` keeps Parquet, and `fec-committee-funding` reads it; default `.cache/parquet` |
| `API_DATA_GOV_KEY` | api.data.gov key, for api.congress.gov and api.open.fec.gov |
| `OPENFEC_MAX_REQUESTS` | OpenFEC request budget per run; default 900, spaced to stay under its 60 a minute |
| `CONGRESS_NUMBERS` | Congresses to add to the current one, e.g. `118` |
| `CONGRESS_MAX_REQUESTS` | Request budget per run; default 2000 |
| `CONGRESS_RATE_FLOOR` | Stop when the hourly rate limit left drops below this; default 500 |
| `CONGRESS_VOTE_CHAMBERS` | `house`, `senate` or both (default) |
| `CONGRESS_CONCURRENCY` | Parallel requests; default 4 |
| `LDA_API_KEY` | lda.gov key |
| `LDA_YEARS` | Filing years; default the current and previous one |
| `LDA_MAX_MINUTES` | Minutes `lda` may read per run; the next run goes on from there. Default 150 |
| `LDA_API_BASE`, `LDA_INTERVAL_MS` | lda.gov base URL and request spacing |
| `AZ_CYCLES` | Arizona election years, e.g. `2026`; default 2024 and 2026 |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Where `fec-contributions` uploads its Parquet files; skipped with a log line when unset |
| `SUPABASE_STORAGE_BUCKET` | Storage bucket for the Parquet files; default `parquet` (private) |
| `INGEST_ALERT_WEBHOOK_URL` | Webhook that gets the run report when a job fails or a source is stale; logged only when unset |
| `INGEST_ALERT_FILE` | File the run report is written to when something needs attention (the workflow opens an issue from it) |
| `INGEST_STALE` | `fail` to fail the run when a source is stale; default warn |

The `ingest` GitHub workflow runs nightly, in parts that each have a runner and a time limit of their own: `people` first, then `money`, `congress` and `lobbying` at the same time. When one part fails, **Re-run failed jobs** on the run repeats only that part; to load only some jobs, start the workflow by hand and name them. It needs repository secrets `DATABASE_URL` (Supabase session pooler connection string), `DATABASE_CA_CERT` (Supabase root certificate, PEM), `API_DATA_GOV_KEY` and `LDA_API_KEY`, and optionally the variables `FEC_CYCLES`, `CONGRESS_NUMBERS`, `CONGRESS_MAX_REQUESTS`, `LDA_YEARS`, `LDA_MAX_MINUTES` and `AZ_CYCLES`. `az-contributions` needs no secret. A skipped load counts as a failed one: without `DATABASE_URL`, or when a job cannot read part of its source, the run fails and names what was skipped. A new FEC cycle whose files are not published yet is not a skip: the run warns that it did not load, and the site's cycle still does. Work spread over several nights by a request or time budget (`congress-bills`, `congress-votes`, `lda`) passes as long as the run made progress. `congress-bills`, `congress-votes` and `lda` save as they go, so a run that stops keeps what it had read. Optional secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `INGEST_ALERT_WEBHOOK_URL` turn on the Parquet upload and webhook alerts; variables `SUPABASE_STORAGE_BUCKET` and `INGEST_STALE` adjust them. A run that fails or finds a stale source opens or comments on an `ingest-alert` issue. `node ingest/run.ts --check` reports freshness only.

## License

[AGPL-3.0](LICENSE)
