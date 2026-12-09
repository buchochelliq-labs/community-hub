# Splitting the community hub from the marketplace

**Status:** proposed. Nothing has been moved or deleted yet.

## Why

The community hub is a place for **announcements, articles, Buchochelliq Labs
blogs and developer diaries**. The marketplace (tool catalog, versions,
reviews, downloads) is a separate product.

Today this repository is the marketplace. Everything on `main` serves the
tool catalog: the catalog model and format adapters, release sync, the
indexer, Supabase schema, the GitHub App and the Next.js site with tool
pages, votes and reviews. The content the hub is meant for is listed as
"later".

The two products also want different hosting:

| | Content hub | Marketplace |
|---|---|---|
| Pages | Built once from Markdown in git | Rendered per request from Postgres |
| Data | Files in this repo | Supabase (Postgres, auth, RLS) |
| Writes from visitors | None, for now | Votes, reviews, submissions, webhooks |
| Cloudflare fit | Static assets on Workers or Pages, free plan | Needs the OpenNext adapter, Hyperdrive and the paid Workers plan (see PR #1's `docs/HOSTING.md`) |

So we split the two. The hub gets a small static site that Cloudflare serves
cheaply, and the marketplace keeps its server, database and host.

## Target layout

```
community-hub/        (this repo)  the content site: Astro, Markdown, Cloudflare
<marketplace repo>/                the current Next.js + Supabase marketplace
hub-catalog/                       the marketplace's catalog (unchanged plan)
```

The hub links to the marketplace in its navigation. Later it can show a
"latest tools" panel from the marketplace's public JSON API
(`/api/v1/tools`), fetched at build time.

## Steps

1. **Content site, side by side (this branch).** `hub/` holds an Astro site
   with four collections (announcements, articles, blog, diaries), RSS feeds,
   tags and a sitemap. It builds to static files in `hub/dist`, and
   `hub/wrangler.jsonc` deploys them to Cloudflare. The marketplace code at the
   repo root is not changed.
2. **Pick the marketplace's home** (your decision):
   - a new repo, e.g. `buchochelliq-labs/marketplace`, with full history
     (`git filter-repo` or a plain copy of `main`); or
   - fold it into one of the existing registry repos.
3. **Move the marketplace.** Copy `main` (app/, lib/, supabase/, scripts/,
   catalog-template/, test/, docs/ARCHITECTURE.md, docs/SETUP.md, the Next.js
   config) to its new home. Bring PR #1's marketplace-only fixes with it (see
   below).
4. **Promote the hub.** Move `hub/` to this repo's root, delete the marketplace
   files here, and point Cloudflare at the root.
5. **Close PR #1** here, once its useful parts have landed in the marketplace
   repo.

## What to keep from PR #1 (`claude/nice-dirac-6ypyw2`)

| Part | Where it goes |
|---|---|
| `siteUrl()`: one function for the site's own address | Reused here as `SITE_URL` in `hub/astro.config.mjs`. The marketplace keeps the function. |
| Scheduled work in GitHub Actions, not a host's cron (`reindex.yml`) | Marketplace repo. |
| `legacy-import` flag in `lib/catalog/change.ts`, catalog CI fixes, CLI output fix | Marketplace repo. |
| `docs/HOSTING.md`, the notes on Cloudflare Workers | Marketplace repo, as the record of what moving it to Cloudflare would take. |
| `platform.config.ts`, `npm run platform`, `netlify.toml` | Drop here. The marketplace can keep them if it is hosted on Netlify. |

## Cloudflare setup for the hub

The site is static, so it uses Cloudflare's free plan and no server code.

1. In the Cloudflare dashboard: **Workers & Pages → Create → Import a
   repository**, and pick `community-hub`.
2. Root directory: `hub` (just `/` after step 4). Build command:
   `npm ci && npm run build`. Deploy command: `npx wrangler deploy`.
3. Environment variable: `SITE_URL`, the public address
   (e.g. `https://hub.buchochelliq-labs.dev`), used for canonical links, RSS
   and the sitemap.
4. Add the custom domain under the Worker's **Domains & Routes**.

Every push to `main` then rebuilds and deploys. Each branch gets a preview
build.

## Later, when needed

- **Comments and reactions:** GitHub Discussions via giscus (no backend), or
  Cloudflare D1 with a small Worker.
- **Newsletter for announcements:** built from the announcements RSS feed.
- **Search:** Pagefind, which indexes the static build and runs in the
  browser.
