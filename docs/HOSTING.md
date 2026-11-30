# Hosting

Where the hub runs is one setting, `hosting` in `platform.config.ts`. To
move hosts:

1. Change `hosting`.
2. Run `npm run platform`. It writes the new host's files and removes the
   ones the old host needed.
3. Commit, and connect the repository on the new host.
4. Copy the environment variables (`.env.example`) across.
5. Point the GitHub App's webhook URL, and Supabase's Site URL and redirect
   URL, at the new address.

| `hosting` | Host | Files it writes | Notes |
|---|---|---|---|
| `netlify` | Netlify | `netlify.toml` | The free plan deploys repositories owned by a GitHub organization. |
| `vercel` | Vercel | `vercel.json`, `.node-version` | Organization repositories need the Pro plan. |
| `node` | Any container host: Render, Fly.io, Railway, Coolify, a VPS, Kubernetes | `Dockerfile`, `.dockerignore` | Builds Next.js in standalone mode and runs `node server.js` on port 3000. |

## Why it is only a setting

Nothing in the app depends on the host:

- **Database:** any Postgres reachable by `DATABASE_URL`. The app connects
  with plain `pg`, which every Node host supports.
- **Sign-in:** Supabase Auth, called over HTTPS.
- **Scheduled work:** runs from the catalog repository's GitHub Actions. The
  nightly `reindex` workflow calls `/api/cron/reindex`, and the
  `release-sync` workflow runs every three hours. No host's cron feature is
  used.
- **The site's own address:** `siteUrl()` in `lib/platform.ts` takes
  `NEXT_PUBLIC_SITE_URL` when it is set (use it for a custom domain).
  Otherwise it takes the host's own variable: `URL` on Netlify,
  `VERCEL_PROJECT_PRODUCTION_URL` on Vercel.

## Guarantees

- The generator only touches files it wrote. Each generated file carries a
  marker line, and a hand-written `netlify.toml` or `Dockerfile` is reported
  and left alone.
- `npm test` checks that the committed hosting files are exactly what
  `platform.config.ts` asks for, and that every switch between hosts leaves
  only the new host's files.
- `npm run platform -- --check` does the same check from the command line.

## Not supported yet: Cloudflare Workers

It is not a configuration-only switch. It needs:

- the OpenNext Cloudflare adapter;
- Hyperdrive, so that Workers can reach Postgres over TCP;
- the paid Workers plan, because the free plan allows 10 ms of CPU per
  request and server-rendered pages need more.
