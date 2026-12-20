---
title: "Verlato in December: changelog sections and release-note fragments"
description: Verlato 0.2.0's beta adds changelog sections, release-note fragments and strictness modes, and its docs and CI move onto shared tooling.
date: 2026-12-20
project: verlato
tags: [verlato, intentumdiff, release]
---

[Verlato](https://github.com/buchochelliq-labs/verlato-core) drafts release notes from what your code actually changed. It reads the commits between two refs and groups them into changesets the size of a pull request. Then it works out what each one did, using the [IntentumDiff](https://github.com/buchochelliq-labs/intentumdiff-core) semantic diff engine. Because every commit is reviewed structurally, a vague `wip` commit that renames a public function gets flagged as a possible breaking change.

You can use it from the command line, the VS Code extension or any MCP client. Models are optional and local by default.

## What shipped

The 0.2.0 beta added:

- **Changelog sections**, so entries land under the headings your project already uses.
- **Release-note fragments**: short notes written alongside a change, which Verlato folds into the draft.
- **Strictness modes**, which set how hard Verlato pushes back on unclear commits.
- **Draft statistics**, so you can see what a draft covers before you apply it.
- Support for **Conventional Commits**.

The notes for 0.2.0-beta.2 now include these changelog features.

## Behind the scenes

- The docs site deploys with shared release tooling (rab) instead of a one-off workflow.
- Pull requests run only the CI jobs they need, using iq-ci.
- A scheduled live test now checks the latest published release, not just `main`.

## What's next

0.2.0-beta.2, then 0.2.0.
