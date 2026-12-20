---
title: "Limiara in December: guided create, addresses and themes"
description: A wizard for creating records step by step, address lookup that starts from the postcode, and themes as inert design tokens.
date: 2026-12-20
project: limiara
tags: [limiara, design]
---

[Limiara](https://github.com/buchochelliq-labs/limiara-core) is an open-core, plugin-native platform for customer operations. It starts with CRM, and aims to cover the whole lifecycle: lead, opportunity, quote, job, visit, asset history, invoice and ongoing service. The kernel is domain-neutral, and business capabilities such as contacts, jobs and invoices are plugins.

December was mostly design decisions, written down as ADRs (architecture decision records), with the first of them already built.

## What shipped

**Guided create.** A plugin can now declare a *journey* in its manifest: a step-by-step way to create a record. The web app turns that journey into a wizard. Field Service's **New request** is the first one. A half-finished wizard is kept as a draft, and survives a failed save without losing what you typed.

**Themes, slices 1 to 3.** ADR 0047 makes themes *inert, validated design tokens*: a theme sets colours and nothing else, so it can't run code. The Original theme has day and night variants, and one validator, written in both Rust and TypeScript, checks every theme the same way.

## Decided, building next

- **ADR 0046, finding addresses.** Lookup starts from the postcode and completes as you type. It's iOS first, using MapKit. Bulk lookups are blocked, and a daily cap, starting at 1,000 lookups, lives in configuration. An address you accept becomes the workspace's own record. It also works without a server.
- **ADR 0045, properties and households.** Property moves into Contacts and gets a required type. Property points mark places such as a meter or a gate. Household names are built from the members' first names, and people without a name are listed by their role (for example, Homeowner).

## What's next

The roadmap's current milestone is a reproducible platform baseline. After that comes the first complete vertical slice: Contacts, with persistence, end to end.
