# Splitting the community hub from the marketplace

**Status:** done on branches, waiting to be merged in the order below.

## Why

The community hub is for **announcements, articles, Buchochelliq Labs blogs
and developer diaries**. The marketplace (tool catalog, versions, reviews,
downloads) is a separate product, and the two want different hosting:

| | Community hub | Marketplace |
|---|---|---|
| Pages | Built once from Markdown in git | Rendered per request from Postgres |
| Data | Files in this repo | Supabase (Postgres, auth, row-level security) |
| Writes from visitors | None, for now | Votes, reviews, submissions, webhooks |
| Cloudflare | Static assets, free plan | Needs the OpenNext adapter, Hyperdrive and likely the paid Workers plan |

## Where everything is now

| Repo | Holds |
|---|---|
| `community-hub` (this repo) | The content site: Astro, Markdown, deployed to Cloudflare |
| `marketplace` (private) | The Next.js + Supabase marketplace, moved here with its full git history |
| `hub-catalog` (private) | The marketplace's listings (YAML); its CI runs the marketplace's validator |

## Merge order

1. **marketplace:** merge `claude/import-from-community-hub` into `main`.
   It brings the code with its history, plus two fixes from community-hub
   PR #1 (the `legacy-import` flag and the catalog workflow fix).
2. **hub-catalog:** add the secret `HUB_REPO_TOKEN`, a fine-grained token with
   read access to `buchochelliq-labs/marketplace` only (the marketplace repo
   is private). Then merge `claude/use-marketplace-repo`, which points the
   catalog's workflows at the marketplace repo.
3. **community-hub:** merge `claude/zen-goodall-300dmk`, which removes the
   marketplace code and leaves only the content site.
4. **community-hub PR #1:** close it. Its useful parts are in the marketplace
   repo. Its Netlify and Docker hosting setup was not carried over; it is
   still on the PR branch (`claude/nice-dirac-6ypyw2`) if the marketplace
   wants it.

Until step 2 is merged, hub-catalog's CI keeps checking out community-hub's
`main`. Merge step 3 only after step 2, or the catalog's CI loses its
validator.

## Cloudflare setup for the hub

The site is static, so it runs on Cloudflare's free plan with no server code.

1. In the Cloudflare dashboard: **Workers & Pages → Create → Import a
   repository**, and pick `community-hub`.
2. Build command: `npm ci && npm run build`. Deploy command:
   `npx wrangler deploy`.
3. Build variables: `SITE_URL`, the public address (used for canonical links,
   RSS and the sitemap), and `MARKETPLACE_URL` once the marketplace has one.
4. Add the custom domain under the Worker's **Domains & Routes**.

Every push to `main` then rebuilds and deploys, and each branch gets a
preview.

## Later, when needed

- **Comments and reactions:** GitHub Discussions via giscus (no backend), or
  Cloudflare D1 with a small Worker.
- **A "latest tools" panel:** from the marketplace's `/api/v1/tools`, fetched
  at build time.
- **Search:** Pagefind, which indexes the static build and runs in the
  browser.
