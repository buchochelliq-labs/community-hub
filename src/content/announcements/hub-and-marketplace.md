---
title: A home for news, and a marketplace of its own
description: The community hub is open for announcements, articles, blogs and developer diaries. Tools and plugins move to a separate marketplace.
date: 2026-12-20
pinned: true
tags: [hub, marketplace]
---

Buchochelliq Labs now has two front doors.

**The community hub** is this site. It's where we post announcements, longer articles, team blog posts and developer diaries for each project. Every post is a Markdown file in the [community-hub repository](https://github.com/buchochelliq-labs/community-hub), so anyone can suggest one with a pull request.

**The marketplace** is where tools, plugins and themes are listed, versioned and reviewed. Its code is in [buchochelliq-labs/marketplace](https://github.com/buchochelliq-labs/marketplace), and its listings are in [hub-catalog](https://github.com/buchochelliq-labs/hub-catalog). The catalog already holds the IntentumDiff parsers and the rs-rich plugins and themes.

## Why two sites

They do different jobs. The hub is mostly reading, so it's a static site that's fast and costs almost nothing to run. The marketplace handles sign-in, reviews, votes and downloads, so it needs a database and a server. Keeping them apart lets each one stay simple.

## What you can do here

- **Follow the sections you care about.** The home page's Following filter shows only those. It's stored in your browser, with no account.
- **Pick a theme**, or make your own in the [Theme studio](/themes/) and share it.
- **Subscribe by RSS:** [everything](/rss.xml), or one section, such as [developer diaries](/diaries/rss.xml).
- **Write for the hub.** [Writing for the hub](/articles/writing-for-the-hub/) explains how.

## What's next

- Developer diaries from each active project. The first ones cover December for [rs-rich](/diaries/rs-rich-december-2026/), [Limiara](/diaries/limiara-december-2026/), [Verlato](/diaries/verlato-december-2026/) and [Teialo](/diaries/teialo-december-2026/).
- Comments under posts, through GitHub Discussions.
- The marketplace's website going live, with a link from every page here.
