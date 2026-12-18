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

Database: migrations live in `supabase/migrations`. `pnpm test:db` applies them to a fresh database and checks the access rules; it needs a Postgres server in `TEST_DATABASE_URL` (e.g. `postgres://postgres@localhost:5432/postgres`). Deploy with `npx supabase link` and `npx supabase db push`. Sign-ups are off: add admins in the Supabase dashboard, then a row in `public.admins`.

Design rules: [docs/design/DESIGN.md](docs/design/DESIGN.md). The theme lives in `app/assets/css/main.css`, built from `docs/design/tokens.css`.

## Ingest

`pnpm ingest [job ...]` loads public data into the database in `DATABASE_URL`; with no jobs it runs them all, in order:

| Job | Loads | Source |
|---|---|---|
| `legislators` | Members of Congress, terms, IDs | unitedstates/congress-legislators |
| `fec-candidates` | Candidates, races, candidacies | FEC bulk candidate master |
| `fec-committees` | Committees, candidate-committee links | FEC bulk committee files |
| `fec-outside-spending` | Independent expenditures | FEC bulk 24/48-hour reports |
| `fec-contributions` | Donors, contributions, conduit earmarks, rollups | FEC bulk indiv and pas2 files (DuckDB) |
| `az-contributions` | Arizona candidate committees, candidates, donors, contributions, reports, rollups | See The Money API (Arizona Secretary of State; no key) |
| `congress-bills` | Bills, CRS summaries, CBO estimates | api.congress.gov |
| `congress-votes` | Roll calls and member votes | api.congress.gov, senate.gov |
| `lda` | Lobbying registrations, LD-2 and LD-203 reports | lda.gov API |

Variables:

| Name | Use |
|---|---|
| `FEC_CYCLES` | FEC cycles, e.g. `2024,2026`; default the current one |
| `INGEST_PARQUET_DIR` | Where `fec-contributions` keeps Parquet; default `.cache/parquet` |
| `API_DATA_GOV_KEY` | api.congress.gov key |
| `CONGRESS_NUMBERS` | Congresses to add to the current one, e.g. `118` |
| `CONGRESS_MAX_REQUESTS` | Request budget per run; default 2000 |
| `CONGRESS_RATE_FLOOR` | Stop when the hourly rate limit left drops below this; default 500 |
| `CONGRESS_VOTE_CHAMBERS` | `house`, `senate` or both (default) |
| `CONGRESS_CONCURRENCY` | Parallel requests; default 4 |
| `LDA_API_KEY` | lda.gov key |
| `LDA_YEARS` | Filing years; default the current and previous one |
| `LDA_API_BASE`, `LDA_INTERVAL_MS` | lda.gov base URL and request spacing |
| `AZ_CYCLES` | Arizona election years, e.g. `2026`; default 2024 and 2026 |

The `ingest` GitHub workflow runs nightly. It needs repository secrets `DATABASE_URL` (Supabase session pooler connection string), `DATABASE_CA_CERT` (Supabase root certificate, PEM), `API_DATA_GOV_KEY` and `LDA_API_KEY`, and optionally the variables `FEC_CYCLES`, `CONGRESS_NUMBERS`, `CONGRESS_MAX_REQUESTS`, `LDA_YEARS` and `AZ_CYCLES`. `az-contributions` needs no secret. Without `DATABASE_URL` it skips.

## License

[AGPL-3.0](LICENSE)
