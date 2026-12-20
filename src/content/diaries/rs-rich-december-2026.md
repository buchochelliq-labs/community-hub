---
title: "rs-rich in December: 0.1.0, the API review"
description: Every package in the stable set was reviewed against the Rust API guidelines and published as 0.1.0. Next, the flagship apps get an overhaul.
date: 2026-12-20
project: rs-rich
tags: [rs-rich, rust, release]
---

[rs-rich](https://github.com/buchochelliq-labs/rs-rich-cli) is Python's [`rich`](https://github.com/Textualize/rich), ported to Rust and held to it byte for byte. On top of the port sits a stack of tools: charts and diagrams, pickers and forms, the intuiTUIve terminal UI framework, a terminal recorder, and images in the terminal.

## What shipped: 0.1.0 (9 December)

0.1.0 is the API review, stage 3 of the [plan to 1.0.0](https://buchochelliq-labs.com/rs-rich-cli/latest/plans/1.0.0/). Sixteen packages make up the *stable set*: fifteen crates, plus `rs-rich` on PyPI. Each was reviewed item by item against the Rust API guidelines, and every item got a decision.

What that means if you use it:

- **Cargo's rules now hold.** 0.1.x releases stay compatible with 0.1.0; a breaking change needs 0.2.0. Before this, any 0.0.x release could break.
- **Room to grow.** Enums and option structs that may gain members are `#[non_exhaustive]`, and errors implement `std::error::Error` and keep their cause.
- **Documented.** Every stable crate denies missing docs, its README examples compile, and the main types have examples.
- **File formats are promises now**, each with golden files: tapes, intuiTUIve's stylesheets and keymaps, the marketplace's index and listings, and more.
- **The Python package** gained wheels for free-threaded CPython 3.14t, musl and Windows on Arm, and its tests now run on macOS and Windows too.

Rendered output didn't change: no golden fixture moved. 0.1.0 does break more APIs than any 0.0.x release, so read the [migration notes](https://buchochelliq-labs.com/rs-rich-cli/0.1.0/releases/0.1.0/#migration) before upgrading.

## What was hard

Reviewing sixteen packages one item at a time is slow. The review was split into one issue per package (#949 to #963) and four cross-cutting ones (#964 to #967), so each decision has a record you can look up later.

## What's next

- **0.1.1, about 6 January:** an overhaul of the two flagship apps built on intuiTUIve. They are **Noctiluca**, a terminal web browser, and **Cornacai**, a terminal client for coding agents. Both get a default intuiTUIve design language and theme. Noctiluca also gets fixes for how it renders real sites, and Cornacai gets a full run against a real agent.
- **0.1.2, about 13 January:** hardening, including the nightly fuzzing of every parser that takes outside input.
- Then **1.0.0**.
