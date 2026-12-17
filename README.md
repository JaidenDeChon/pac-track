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

## License

[AGPL-3.0](LICENSE)
