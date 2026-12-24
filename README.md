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
| `SITE_URL` (build environment) | Public address, for canonical links, share cards, RSS and the sitemap |
| `MARKETPLACE_URL` (build environment) | The marketplace's address; the Marketplace links appear once it is set |
| `GISCUS_REPO_ID`, `GISCUS_CATEGORY_ID` (build environment) | Comments and reactions under posts, via [giscus](https://giscus.app). Until they are set, posts link to Discussions |
| `DIGEST_FORM_URL` (build environment) | An email service's sign-up form endpoint (it receives an `email` field). Until it is set, the home page offers RSS |
| `src/lib/themes.ts` | The colour themes. Each sets the same tokens; add one by adding an entry |
| `wrangler.jsonc` | Cloudflare deploy: static assets from `dist/`, no server code |

## Share cards

Each post gets a picture for link previews in chats and on social media,
with its title, description, authors and date. Other pages share one card.
They are drawn at build time (`src/lib/share-card.ts`) and served from
`/og/`; there is nothing to do when writing a post. Link previews need full
addresses, so they only work once `SITE_URL` is set.

## Themes and the personal touches

The theme button in the header opens a picker like VS Code's: hover or use
the arrow keys to preview, click or Enter to apply, type to filter. Before a
visitor picks one, the site follows their system's light or dark setting.

What a visitor follows, saves and has read stays in their own browser
(`localStorage`, keys starting `hub:`), with no accounts and nothing sent
anywhere. That covers the theme and text size, followed sections (the home
page's Following filter), saved posts, where they stopped reading
("Continue reading"), the posts that are new since their last visit, and the
Community page's first-week checklist. The code is `src/scripts/hub.ts`.

### Community themes

Anyone can make a theme in the Theme studio (`/themes/`): start from any
theme, change the colours, watch the preview, and see whether text stays
readable (WCAG AA, 4.5:1). Saved themes appear in the picker under "Your
themes". They can be downloaded as a `.hub-theme.json` file, installed from a
file, or shared as a link (`/themes/#share=…`). The link carries the whole
theme after the `#`, so no server sees it. The file format is
`src/lib/theme-format.ts`, and `public/theme.schema.json` publishes it.

To share a theme with everyone, publish the file on the marketplace: attach
it to a GitHub release and list it in the `community-hub` namespace as
kind `hub-theme`. When the site is built
with `MARKETPLACE_URL` set, `/themes/` fetches every `hub-theme` listing
(`src/lib/marketplace-themes.ts`). For each listing it takes the newest
version that hasn't been yanked and downloads its `.json` file. It checks
the file against the SHA-256 the marketplace recorded, then validates it. A
listing that fails a check is left out, with a warning in the build log.
Themes with low-contrast text are still shown, with a flag. Rebuild the
site, for example on a schedule, to pick up new themes. Themes only set
colour variables, so a theme can't run code or load anything.

The `community-hub` namespace in the catalog (`hub-catalog`) declares the
`hub-theme` kind. It's a separate kind from rs-rich's `theme` (terminal
themes), so the two never mix.

### Turning on comments

1. In the repository's settings, turn on **Discussions** and add a category
   called **Comments** (type: Announcement, so only giscus starts threads).
2. Install the [giscus app](https://github.com/apps/giscus) on the repository.
3. On [giscus.app](https://giscus.app), enter the repository and category;
   copy `data-repo-id` and `data-category-id` into the build variables
   `GISCUS_REPO_ID` and `GISCUS_CATEGORY_ID`.

The comments follow the visitor's theme.

## Deploying to Cloudflare

Connect the repository in **Workers & Pages → Create → Import a repository**,
with build command `npm ci && npm run build`, and deploy
command `npx wrangler deploy`. Set `SITE_URL` (and `MARKETPLACE_URL`) as build
variables. Every push to `main` then deploys, and each branch gets a preview.
