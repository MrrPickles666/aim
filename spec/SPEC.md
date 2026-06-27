# AIM Spec — The `.ai/` Folder Standard

> Version 0.1 · MIT License · [github.com/aim-ai/aim](https://github.com/aim-ai/aim)

The `.ai/` folder is an open standard for storing AI context and memory alongside your code.
It extends the [AGENTS.md](https://github.com/context-labs/AGENTS.md) convention and is compatible with [Model Context Protocol (MCP)](https://github.com/anthropics/model-context-protocol).

---

## Folder Structure

```
.ai/
├── AGENTS.md           # Agent guidance (extends AGENTS.md standard)
├── memory/             # Human-editable, committed to git
│   ├── project.md      # Core project facts
│   ├── conventions.md  # Coding conventions
│   └── decisions.md    # Architecture decisions
├── auto/               # Auto-generated, never manually edited
│   ├── index.md        # File tree with descriptions
│   ├── recent.md       # Recent git commits, AI-summarized
│   ├── deps.md         # Dependency graph
│   └── tests.md        # Test status snapshot
├── sessions/           # Always gitignored — ephemeral context
└── config.yml          # AIM configuration
```

---

## Memory File Format

Memory files are Markdown with YAML frontmatter:

```markdown
---
title: Auth System
scope: project
priority: high
tags: [auth, security, api]
pinned: false
updated: "2026-06-27T00:00:00.000Z"
aimVersion: "0.1"
---

# Auth System Notes

Authentication uses JWT stored in httpOnly cookies.
Refresh tokens are stored in Redis with a 7-day TTL.
```

### Frontmatter Fields

| Field | Type | Required | Description |
|---|---|---|---|
| `title` | string | No | Display title. Defaults to filename. |
| `scope` | `project \| user \| session` | Yes | Where this memory lives. |
| `priority` | `critical \| high \| normal \| low` | Yes | Affects inclusion order when budget is limited. |
| `tags` | string[] | Yes | Arbitrary tags for filtering and relevance scoring. |
| `pinned` | boolean | No | If `true`, always included regardless of token budget. |
| `updated` | ISO 8601 | Yes | Last modified timestamp. Set automatically by AIM. |
| `expires` | ISO 8601 | No | If set, memory is excluded after this date. |
| `aimVersion` | string | Yes | Spec version this file targets. |

---

## Memory Scopes

| Scope | Location | Committed? | Purpose |
|---|---|---|---|
| `project` | `.ai/memory/` | ✅ Yes | Project-wide facts shared with the team |
| `user` | `~/.aim/memory/` | ❌ Never | Personal preferences, not repo-specific |
| `session` | `.ai/sessions/` | ❌ Never | Current work context, ephemeral |

---

## Auto-partition

The `.ai/auto/` directory contains files that are **always auto-generated**.
Do not edit these manually — they will be overwritten on the next `aim index` run.

| File | Content |
|---|---|
| `index.md` | File tree of the project with AI-readable descriptions |
| `recent.md` | Last N git commits summarized |
| `deps.md` | Dependency analysis from package.json / requirements.txt |
| `tests.md` | Test status snapshot |

Whether to commit `.ai/auto/` is configurable. Default: `commitAutoPartition: false`.

---

## config.yml

```yaml
# AIM Configuration — .ai/config.yml
model: claude-3-7-sonnet       # claude-3-7-sonnet | claude-3-5-sonnet | gpt-4o | gpt-4o-mini
tokenBudget: 8000              # max tokens for injected context
autoIndex: true                # auto-rebuild .ai/auto/ on file changes (extension only)
recentCommits: 10              # commits to include in auto/recent.md
commitAutoPartition: false     # whether to commit .ai/auto/ to git
```

---

## .gitignore Recommendations

```gitignore
# AIM — always gitignore session memory
.ai/sessions/

# AIM — optionally gitignore auto-generated partition
# Uncomment if you don't want to version auto-generated files:
# .ai/auto/
```

---

## Context Scoring Algorithm

AIM ranks memories by a weighted score to fit within your token budget:

| Factor | Weight | Description |
|---|---|---|
| Priority | 40% | `critical=1.0`, `high=0.75`, `normal=0.5`, `low=0.25` |
| Recency | 25% | Exponential decay — half-life 7 days |
| File proximity | 20% | Memories in dirs near the active file rank higher |
| Tag overlap | 10% | Memories sharing tags with the current context |
| Query match | 5% | Keyword match against a free-text query |

Pinned memories (pinned: true) bypass the budget and are always included first.

---

## AGENTS.md Extension

The `.ai/AGENTS.md` file extends the [AGENTS.md standard](https://github.com/context-labs/AGENTS.md).
All existing AGENTS.md tooling reads it as-is. AIM adds the following optional sections:

```markdown
## AIM Memory

> AIM is active in this project. See `.ai/memory/` for project context.
> Run `aim context` to see what context will be injected.
```

---

## Compatibility

| Tool | How it uses `.ai/` |
|---|---|
| **AIM CLI** | Full read/write of all scopes |
| **AIM VS Code Extension** | Full read/write + live preview |
| **GitHub Copilot** | Via AIM extension auto-inject |
| **Claude VS Code** | Via AIM extension auto-inject |
| **GitHub Action** | Rebuilds `.ai/auto/` on push |
| **MCP servers** | `.ai/memory/*.md` readable as MCP resources |
| **Any AI tool** | Read `.ai/AGENTS.md` + `.ai/memory/*.md` directly |
