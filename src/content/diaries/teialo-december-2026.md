---
title: "Teialo in December: a new name, and sharper context for agents"
description: The knowledge graph formerly called onto is now Teialo, and its MCP tools give agents more context in a single call.
date: 2026-12-20
project: teialo
tags: [teialo, agents, mcp]
---

[Teialo](https://github.com/buchochelliq-labs/teialo) is a lightweight knowledge graph for LLM context that keeps track of where each fact came from. It merges facts from many sources into one graph. Every fact keeps its source, how much authority that source has, and when the fact holds. Where sources disagree, the disagreement stays visible instead of being silently resolved. Agents can propose new facts, and a person reviews them.

The same graph can be read three ways: as **tools** (an MCP server and a CLI), as a short always-loaded **digest**, and as a **wiki** of Markdown pages.

## A new name

The project was called **onto**. It's now **Teialo** (say *tay-AH-lo*), from two Portuguese words. *Teia* is a web, like a spider's web: many threads, stronger together. *Elo* is a link in a chain. A web of facts, where every link can be followed back to its source.

The rename covered everything: crates, the command, config, state and environment variables. The ontology's `onto:` vocabulary prefix stays in code. Everything that differs from the old name is recorded in `DIVERGENCE.md`.

## What shipped

- **More context in one call.** The MCP context tool now includes a fact's path and its neighbours, and can return different response formats.
- **The digest reads like an index**, and has evaluations to check it.
- **Ask about a known issue by name**, and its context comes back in full.
- **Wiki build** shows where sources disagree, and lists only relationships that currently hold.

## What's next

The README has the design principles and a roadmap, with the old project's issues carried over.
