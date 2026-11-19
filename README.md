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
| Catalog model, YAML layout (listings + append-only lock files), validator (SemVer, GitHub-pinned hosting) | done — `lib/catalog/` |
| IntentumDiff and rs-rich adapters | done; registry → catalog → feed is byte-identical — `test/` |
| Change checker (who must approve a catalog PR) | done — `lib/catalog/change.ts` |
| Release sync (SemVer tags + GitHub Releases → vetted versions) | done — `lib/release-sync.ts` |
| Indexer (catalog commit → database, one transaction) | done — `lib/indexer.ts` |
| Database: index, PR-backed review rules, community data, RLS | done and tested on Postgres — `supabase/` |
| `catalog` CLI and the catalog repo's CI | done — `scripts/catalog.ts`, `catalog-template/` |
| Website: browse/search, tool pages, submit, review queue, notifications | next |
| GitHub App wiring: webhooks → submissions/index, `hub/review` status, merge, feed PRs | next |

## Development

```bash
npm install
npm test               # catalog, adapters, policy, release sync (and the indexer, with PGHOST set)
npm run test:db        # migrations + review/RLS scenario on a local Postgres
npm run catalog        # the catalog CLI: import, validate, check, feed, sync, index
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
| `lib/release-sync.ts`, `lib/github.ts` | Versions from tags and releases, vetted; GitHub calls |
| `lib/indexer.ts` | Catalog → database |
| `scripts/catalog.ts` | The catalog CLI |
| `catalog-template/` | README and CI for the catalog repo |
| `supabase/migrations/` | Schema and row-level security |
| `supabase/tests/` | Database scenario tests |
| `test/` | Unit tests; `test/fixtures/` holds copies of both registries |
| `docs/` | Architecture |
