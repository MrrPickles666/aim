---
title: Conventions
scope: project
priority: high
tags: [style, conventions]
pinned: false
updated: "2026-06-28T11:41:23.292Z"
aimVersion: "0.1"
---

# Coding Conventions

<!-- AI agents use this to write code that matches your style. -->

## Naming

- Variables / functions: `camelCase`
- Types / interfaces: `PascalCase`
- Files: `kebab-case.ts`
- Constants: `UPPER_SNAKE_CASE`

## Style

- No semicolons (Prettier handles it)
- Single quotes
- 2-space indent
- Trailing commas in multi-line

## Imports

- Named exports preferred over default exports
- Group: node built-ins → third-party → internal → types

## Error Handling

- Throw typed `Error` subclasses at boundaries
- Never swallow errors silently
