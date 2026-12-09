---
title: Writing for the hub
description: How to add an announcement, article, blog post or diary entry.
date: 2026-12-09
tags: [hub, guide]
---

Every post on the hub is a Markdown file in the
[community-hub repository](https://github.com/buchochelliq-labs/community-hub).
To publish, open a pull request. Once it's merged, the site rebuilds and the post goes live.

## Where a post goes

| Kind | Folder | Address |
|---|---|---|
| Announcement | `src/content/announcements/` | `/announcements/<file name>/` |
| Article | `src/content/articles/` | `/articles/<file name>/` |
| Blog post | `src/content/blog/` | `/blog/<file name>/` |
| Diary entry | `src/content/diaries/` | `/diaries/<file name>/` |

The file name becomes the address, so keep it short and use hyphens: `rs-rich-1-0.md`.

## The front matter

Every post starts with a block like this:

```yaml
---
title: rs-rich 1.0 is out
description: One sentence that appears in lists, feeds and link previews.
date: 2026-12-09
authors: [team]        # ids from src/content/authors.yaml
tags: [rs-rich, release]
pinned: false          # true puts it at the top of the home page
draft: false           # true shows it only in `npm run dev`
project: rs-rich       # diaries only: which project the entry is about
---
```

Only `title`, `description` and `date` are required. The build checks every field, and a pull request with a mistake in its front matter fails before it can be merged.

## Adding yourself as an author

Add an entry to `src/content/authors.yaml`:

```yaml
your-id:
  name: Your Name
  github: your-github-login
```

Then list `your-id` in a post's `authors`.

## Previewing

```bash
cd hub
npm install
npm run dev
```

Open <http://localhost:4321>. Drafts appear there but not on the live site.

Each pull request also gets a preview deployment on Cloudflare, so reviewers can read the post before it's merged.
