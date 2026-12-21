# Database (Supabase, Mumbai)

Schema for the TDD v2.0 data model (§7): forward-only migrations, draft-only
seed data, and the database tests for the public lockout and the seven
commitments.

| Path | What it is |
|---|---|
| `migrations/` | Applied in number order; each file's first comment says what it adds. There is no `0027` or `0035`. `0041` and `0042` are applied nowhere yet; `0037` to `0039` are on non-production only; live has `0001` to `0007` |
| `seed.sql` | Drafts only: every credential as "not held", feature flags off |
| `tests/0001_public_lockout.sql` | Fails if any table lacks row-level security or the public key can read a base table |
| `tests/0002_commitments.sql` | Fails if any of the seven commitments can be broken in the database |
| `tests/0003`–… | One file per later group of rules, named after it |

`npm run db:test` (from the repository root) applies everything to a throwaway database and
runs every test; no Docker needed. Each test file runs in a transaction and rolls back.

## Rules

- Never edit an applied migration; add the next number.
- The public site reads only the `*_public` views. A new view must be granted
  in the same migration that creates it; the lockout test fails otherwise.
- From `0037` on, new tables and views in `public` give `authenticated` and
  `service_role` no read or write rights. Grant them in the migration that creates
  them; `tests/0027` fails otherwise. New functions are still callable by every role
  through PUBLIC: revoke from public and grant to each role, as before. `db:test`
  runs everything under Supabase's old and new default privileges.
- The service-role key belongs to the background service only, never the web app.

## Local Supabase (Docker)

`supabase/config.toml` runs a full local Supabase (database, auth with TOTP two-step sign-in, storage, Studio) and applies every migration plus `seed.sql`. Public sign-up is off; staff are created by an administrator.

```bash
npx supabase@3.2.0 start      # needs Docker Desktop running; first run downloads images
npx supabase@3.2.0 stop
```

Ports are in the 561xx range (API 56121, database 56122, Studio 56123, mail 56124) so they do not clash with another local Supabase on the default 543xx ports or with the ranges Windows reserves for Hyper-V. Run a database test against it with:

```bash
docker exec -i supabase_db_tanmaysaachi psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/0003_admin_access.sql
```

The keys `supabase start` prints are Supabase's fixed local demo keys; never use them anywhere else.
