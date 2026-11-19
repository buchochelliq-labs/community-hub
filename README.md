# Community Hub

A community hub for tools and ideas: a marketplace first, with pages,
developer diaries and discussion to follow. It is built to be generic: fork
it, change `hub.config.ts`, and point it at your own catalog. It replaces the
catalogs of the buchochelliq-labs marketplaces
([intentumdiff-registry](https://github.com/buchochelliq-labs/intentumdiff-registry),
[rs-rich-marketplace](https://github.com/buchochelliq-labs/rs-rich-marketplace))
while their clients keep fetching exactly what they fetch today.

**Design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).** In short:

- Git is the source of truth. Versions are SemVer tags in each tool's GitHub
  repo, and listings are YAML in a catalog repo. Every change is a reviewed
  commit.
- Every download is a GitHub release asset (or a raw file at a commit), and
  the hub verifies each checksum itself.
- Postgres (Supabase) indexes the catalog for search. It also holds the
  community data: votes, stars, watches, ratings and reviews, downloads and
  notifications.
- Format adapters write each ecosystem's own registry files from the
  catalog, byte for byte.

Stack: Next.js (Vercel) and Supabase (Postgres, GitHub sign-in, row-level
security).

## Status

| Piece | State |
|---|---|
| Catalog model, validator (SemVer, GitHub-pinned hosting), YAML layout | done — `lib/catalog/` |
| IntentumDiff and rs-rich adapters (import and export) | done; both round-trip byte for byte — `test/formats.test.ts` |
| Vetter (downloads artifacts, checks SHA-256 and size, confirms commits) | done — `lib/vet.ts` |
| Database: index, review state, votes/stars/watches/reviews/downloads/notifications, RLS | done and tested on Postgres — `supabase/` |
| Rework publishing so approval commits to git and the database only indexes it | next (the schema still applies approvals directly; see ARCHITECTURE "Flows") |
| Release sync (tags → vetted lock files), indexer, feed PRs | next |
| Website pages | next |

## Development

```bash
npm install
npm test               # catalog, adapters, policy
npm run test:db        # migrations + review/RLS scenario on a local Postgres
npm run dev
```

`npm run test:db` needs `psql`, `createdb` and `dropdb` on the PATH, with
`PGHOST`, `PGPORT` and `PGUSER` set for a Postgres 15 or newer server. It
loads `supabase/tests/auth-stub.sql`, which stands in for Supabase's `auth`
schema and roles.

## Layout

| Path | What |
|---|---|
| `hub.config.ts` | This deployment: name, tiers, policies, feeds |
| `lib/catalog/` | Model, YAML loader and writer, validator, SemVer, hosting rules, format adapters |
| `lib/vet.ts` | Server-side vetting of new versions |
| `supabase/migrations/` | Schema and row-level security |
| `supabase/tests/` | Database scenario tests |
| `test/` | Unit tests; `test/fixtures/` holds copies of both registries |
| `docs/` | Architecture |
