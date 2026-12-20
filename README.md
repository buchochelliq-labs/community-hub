# Community Hub

Announcements, articles, Buchochelliq Labs blogs and developer diaries. A static
[Astro](https://astro.build) site built from Markdown, served by Cloudflare.

Tools and plugins are in the separate
[marketplace](https://github.com/buchochelliq-labs/marketplace), whose listings
are in [hub-catalog](https://github.com/buchochelliq-labs/hub-catalog). How the
two were split: [docs/SPLIT-PLAN.md](docs/SPLIT-PLAN.md).

## Writing

Add a Markdown file to `src/content/<section>/`, where the section is
`announcements`, `articles`, `blog` or `diaries`. The full guide is
[src/content/articles/writing-for-the-hub.md](src/content/articles/writing-for-the-hub.md),
which is also published on the site.

## Development

```bash
npm install
npm run dev      # http://localhost:4321, drafts included
npm run check    # types and front matter
npm run build    # static site in dist/, then the search index in dist/pagefind/
npm run preview  # serve dist/, with search
```

Search is [Pagefind](https://pagefind.app): it indexes the built posts (the
`<article data-pagefind-body>` on each post page), so `/search/` works after a
build but not in `npm run dev`. `/search/?q=word` opens with results.

## Settings

| Where | What |
|---|---|
| `src/site.config.ts` | Name, tagline, links, sections |
| `SITE_URL` (build environment) | Public address, for canonical links, RSS and the sitemap |
| `MARKETPLACE_URL` (build environment) | The marketplace's address; the Marketplace links appear once it is set |
| `wrangler.jsonc` | Cloudflare deploy: static assets from `dist/`, no server code |

## Deploying to Cloudflare

Connect the repository in **Workers & Pages → Create → Import a repository**,
with build command `npm ci && npm run build`, and deploy
command `npx wrangler deploy`. Set `SITE_URL` (and `MARKETPLACE_URL`) as build
variables. Every push to `main` then deploys, and each branch gets a preview.
