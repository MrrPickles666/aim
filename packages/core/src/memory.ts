import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'fs'
import { join, basename, extname } from 'path'
import matter from 'gray-matter'
import type { MemoryFile, MemoryFrontmatter, MemoryScope, AimConfig } from './types.js'
import { DEFAULT_CONFIG } from './types.js'
import { sizeContent } from './sizer.js'
import yaml from 'js-yaml'

const AIM_VERSION = '0.1'

// ─── Paths ────────────────────────────────────────────────────────────────────

export function getAimDir(projectRoot: string): string {
  return join(projectRoot, '.ai')
}

export function getMemoryDir(projectRoot: string): string {
  return join(projectRoot, '.ai', 'memory')
}

export function getAutoDir(projectRoot: string): string {
  return join(projectRoot, '.ai', 'auto')
}

export function getSessionDir(projectRoot: string): string {
  return join(projectRoot, '.ai', 'sessions')
}

export function getConfigPath(projectRoot: string): string {
  return join(projectRoot, '.ai', 'config.yml')
}

// ─── Config ───────────────────────────────────────────────────────────────────

export function readConfig(projectRoot: string): AimConfig {
  const configPath = getConfigPath(projectRoot)
  if (!existsSync(configPath)) return { ...DEFAULT_CONFIG }

  try {
    const raw = readFileSync(configPath, 'utf-8')
    const parsed = yaml.load(raw) as Partial<AimConfig>
    return { ...DEFAULT_CONFIG, ...parsed }
  } catch {
    return { ...DEFAULT_CONFIG }
  }
}

export function writeConfig(projectRoot: string, config: AimConfig): void {
  const configPath = getConfigPath(projectRoot)
  writeFileSync(configPath, yaml.dump(config), 'utf-8')
}

// ─── Reader ───────────────────────────────────────────────────────────────────

/**
 * Parse a single .ai/memory/*.md file into a MemoryFile.
 * Returns null if the file is malformed or expired.
 */
export function parseMemoryFile(filePath: string, scope: MemoryScope): MemoryFile | null {
  try {
    const raw = readFileSync(filePath, 'utf-8')
    const { data, content } = matter(raw)
    const fm = data as Partial<MemoryFrontmatter>

    // Validate required fields
    if (!fm.scope) fm.scope = scope
    if (!fm.priority) fm.priority = 'normal'
    if (!fm.updated) fm.updated = new Date().toISOString()
    if (!fm.tags) fm.tags = []
    if (!fm.aimVersion) fm.aimVersion = AIM_VERSION

    const expiresAt = fm.expires ? new Date(fm.expires) : null
    // Skip expired memories
    if (expiresAt && expiresAt < new Date()) return null

    const trimmedContent = content.trim()

    return {
      path: filePath,
      name: basename(filePath, extname(filePath)),
      scope: fm.scope,
      priority: fm.priority,
      tags: fm.tags,
      pinned: fm.pinned ?? false,
      updatedAt: new Date(fm.updated),
      expiresAt,
      content: trimmedContent,
      charCount: sizeContent(trimmedContent),
      related: (fm.related ?? []),
      ...(fm.supersedes !== undefined ? { supersedes: fm.supersedes } : {}),
      ...(fm.paths !== undefined ? { paths: fm.paths } : {}),
    }
  } catch {
    return null
  }
}

/**
 * Read all memory files from a directory, filtering out nulls and expired entries.
 */
export function readMemoryDir(dirPath: string, scope: MemoryScope): MemoryFile[] {
  if (!existsSync(dirPath)) return []

  return readdirSync(dirPath)
    .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
    .map((f) => parseMemoryFile(join(dirPath, f), scope))
    .filter((m): m is MemoryFile => m !== null)
}

/**
 * Load all memories from all scopes for a project.
 */
export function readAllMemories(
  projectRoot: string,
  userRoot: string = process.env['HOME'] ?? '',
): MemoryFile[] {
  const projectMemories = readMemoryDir(getMemoryDir(projectRoot), 'project')
  const userMemories = userRoot
    ? readMemoryDir(join(userRoot, '.aim', 'memory'), 'user')
    : []
  const sessionMemories = readMemoryDir(getSessionDir(projectRoot), 'session')

  return [...projectMemories, ...userMemories, ...sessionMemories]
}

// ─── Writer ───────────────────────────────────────────────────────────────────

export interface WriteMemoryOptions {
  title?: string
  scope?: MemoryScope
  priority?: MemoryFrontmatter['priority']
  tags?: string[]
  pinned?: boolean
  expires?: string
}

/**
 * Write (or overwrite) a memory file under the correct scope directory.
 * Returns the absolute path of the written file.
 */
export function writeMemory(
  projectRoot: string,
  name: string,
  content: string,
  options: WriteMemoryOptions = {},
): string {
  const scope = options.scope ?? 'project'

  const dir =
    scope === 'project'
      ? getMemoryDir(projectRoot)
      : scope === 'session'
        ? getSessionDir(projectRoot)
        : join(process.env['HOME'] ?? '', '.aim', 'memory')

  mkdirSync(dir, { recursive: true })

  const frontmatter: MemoryFrontmatter = {
    title: options.title ?? name,
    scope,
    priority: options.priority ?? 'normal',
    tags: options.tags ?? [],
    pinned: options.pinned ?? false,
    updated: new Date().toISOString(),
    aimVersion: AIM_VERSION,
    ...(options.expires ? { expires: options.expires } : {}),
  }

  const safeName = name.replace(/[^a-z0-9-_]/gi, '-').toLowerCase()
  const filePath = join(dir, `${safeName}.md`)
  const fileContent = matter.stringify(content, frontmatter as unknown as Record<string, unknown>)
  writeFileSync(filePath, fileContent, 'utf-8')

  return filePath
}

/**
 * Append text to an existing memory file, or create it if it doesn't exist.
 */
export function appendMemory(
  projectRoot: string,
  name: string,
  content: string,
  options: WriteMemoryOptions = {},
): string {
  const scope = options.scope ?? 'project'
  const dir =
    scope === 'project'
      ? getMemoryDir(projectRoot)
      : scope === 'session'
        ? getSessionDir(projectRoot)
        : join(process.env['HOME'] ?? '', '.aim', 'memory')

  const safeName = name.replace(/[^a-z0-9-_]/gi, '-').toLowerCase()
  const filePath = join(dir, `${safeName}.md`)

  if (!existsSync(filePath)) {
    return writeMemory(projectRoot, name, content, options)
  }

  const raw = readFileSync(filePath, 'utf-8')
  const { data, content: existing } = matter(raw)
  const fm = data as Partial<MemoryFrontmatter>
  fm.updated = new Date().toISOString()

  const newContent = `${existing.trim()}\n\n${content.trim()}`
  const updated = matter.stringify(newContent, fm as unknown as Record<string, unknown>)
  writeFileSync(filePath, updated, 'utf-8')
  return filePath
}

// ─── Scaffold ─────────────────────────────────────────────────────────────────

const AGENTS_MD = `# AGENTS.md

> AI agent guidance for this project. Generated by [AIM](https://github.com/aim-ai/aim).

## Project Overview

<!-- Describe your project here. What does it do? What's the main tech stack? -->

## Dev Environment

\`\`\`bash
# Install dependencies
pnpm install

# Start development
pnpm dev

# Run tests
pnpm test
\`\`\`

## Important Conventions

<!-- List key coding conventions AI agents should follow -->
- See \`.ai/memory/conventions.md\` for detailed coding conventions
- See \`.ai/memory/decisions.md\` for architecture decisions

## Testing

<!-- How should AI agents run tests? What should they watch out for? -->
- Run all tests before committing
- Tests live in \`src/**/*.test.ts\`

## Pull Request Guidelines

<!-- What should PRs look like? Are there required reviewers? -->
- Keep PRs focused — one concern per PR
- Include test coverage for new behaviour
`

const PROJECT_MD = `---
title: Project
scope: project
priority: critical
tags: []
pinned: true
updated: "${new Date().toISOString()}"
aimVersion: "${AIM_VERSION}"
---

# Project Memory

<!-- Core facts about this project. AI agents read this first. -->

## What This Project Does

<!-- One paragraph summary -->

## Tech Stack

<!-- List your main technologies -->

## Key Entry Points

<!-- Which files / directories are most important to understand first? -->

## Known Gotchas

<!-- Things that confuse newcomers or trip up AI agents -->
`

const CONVENTIONS_MD = `---
title: Conventions
scope: project
priority: high
tags: [style, conventions]
pinned: false
updated: "${new Date().toISOString()}"
aimVersion: "${AIM_VERSION}"
---

# Coding Conventions

<!-- AI agents use this to write code that matches your style. -->

## Naming

- Variables / functions: \`camelCase\`
- Types / interfaces: \`PascalCase\`
- Files: \`kebab-case.ts\`
- Constants: \`UPPER_SNAKE_CASE\`

## Style

- No semicolons (Prettier handles it)
- Single quotes
- 2-space indent
- Trailing commas in multi-line

## Imports

- Named exports preferred over default exports
- Group: node built-ins → third-party → internal → types

## Error Handling

- Throw typed \`Error\` subclasses at boundaries
- Never swallow errors silently
`

const DECISIONS_MD = `---
title: Decisions
scope: project
priority: high
tags: [architecture, decisions]
pinned: false
updated: "${new Date().toISOString()}"
aimVersion: "${AIM_VERSION}"
---

# Architecture Decisions

<!-- Record why key decisions were made. AI agents use this to avoid re-litigating settled choices. -->

## Template

\`\`\`
### [YYYY-MM-DD] Decision title
**Context**: Why did this come up?
**Decision**: What was decided?
**Reasoning**: Why this option over alternatives?
**Consequences**: What does this mean going forward?
\`\`\`
`

const CONFIG_YML = `# AIM Configuration
# See https://github.com/aim-ai/aim for full documentation

# Auto-rebuild .ai/auto/ and GUIDE.md when files change (VS Code extension only)
autoIndex: true

# Number of recent git commits to include in auto/recent.md
recentCommits: 10

# Commit auto-generated .ai/auto/ files to git
# Set to true if you want the auto-partition versioned for the team
commitAutoPartition: false

# Optional: rough character budget for context output (no model dependency)
# sizeBudget: 20000
`

const GITIGNORE_ADDITION = `# AIM — session memory is never committed
.ai/sessions/
`

/** Build a memory file string with proper frontmatter from auto-detected body content */
function buildDetectedMemory(
  title: string,
  priority: string,
  scope: string,
  tags: string[],
  pinned: boolean,
  body: string,
): string {
  const fm = [
    '---',
    `title: ${title}`,
    `scope: ${scope}`,
    `priority: ${priority}`,
    `tags: [${tags.join(', ')}]`,
    `pinned: ${String(pinned)}`,
    `updated: "${new Date().toISOString()}"`,
    `aimVersion: "${AIM_VERSION}"`,
    '---',
    '',
    `# ${title}`,
    '',
  ].join('\n')
  return fm + body
}
/** Options for pre-populating scaffold files with detected content */
export interface ScaffoldOptions {
  /** Pre-generated body for project.md (without frontmatter) */
  projectContent?: string
  /** Pre-generated body for conventions.md (without frontmatter) */
  conventionsContent?: string
}

/**
 * Scaffold a .ai/ folder in the given project root.
 * Skips files that already exist to avoid overwriting user content.
 * Pass `options` to inject auto-detected content into project.md / conventions.md.
 */
export function scaffoldAimFolder(projectRoot: string, options: ScaffoldOptions = {}): string[] {
  const aimDir = getAimDir(projectRoot)
  const memDir = getMemoryDir(projectRoot)
  const autoDir = getAutoDir(projectRoot)
  const sessDir = getSessionDir(projectRoot)

  mkdirSync(memDir, { recursive: true })
  mkdirSync(autoDir, { recursive: true })
  mkdirSync(sessDir, { recursive: true })

  const written: string[] = []

  const projectFile = options.projectContent
    ? buildDetectedMemory('Project', 'critical', 'project', ['project', 'overview'], true, options.projectContent)
    : PROJECT_MD

  const conventionsFile = options.conventionsContent
    ? buildDetectedMemory('Conventions', 'high', 'project', ['conventions', 'style'], false, options.conventionsContent)
    : CONVENTIONS_MD

  const files: [string, string][] = [
    [join(aimDir, 'AGENTS.md'), AGENTS_MD],
    [join(memDir, 'project.md'), projectFile],
    [join(memDir, 'conventions.md'), conventionsFile],
    [join(memDir, 'decisions.md'), DECISIONS_MD],
    [join(aimDir, 'config.yml'), CONFIG_YML],
  ]

  for (const [filePath, content] of files) {
    if (!existsSync(filePath)) {
      writeFileSync(filePath, content, 'utf-8')
      written.push(filePath)
    }
  }

  // Add .ai/sessions/ to .gitignore if it exists and isn't already there
  const gitignorePath = join(projectRoot, '.gitignore')
  if (existsSync(gitignorePath)) {
    const existing = readFileSync(gitignorePath, 'utf-8')
    if (!existing.includes('.ai/sessions/')) {
      writeFileSync(gitignorePath, existing + '\n' + GITIGNORE_ADDITION, 'utf-8')
    }
  } else {
    writeFileSync(gitignorePath, GITIGNORE_ADDITION, 'utf-8')
  }

  // Placeholder for auto/ directory
  const autoReadme = join(autoDir, '.gitkeep')
  if (!existsSync(autoReadme)) {
    writeFileSync(
      autoReadme,
      '# .ai/auto/ — Auto-generated. Never edit manually. Run `aim index` to rebuild.\n',
      'utf-8',
    )
    written.push(autoReadme)
  }

  return written
}

// ─── Utilities ────────────────────────────────────────────────────────────────

/** Walk up directories until we find one containing a .ai/ folder or package.json */
export function findProjectRoot(startDir: string): string | null {
  let dir = startDir
  for (let i = 0; i < 10; i++) {
    if (existsSync(join(dir, '.ai'))) return dir
    if (existsSync(join(dir, 'package.json'))) return dir
    if (existsSync(join(dir, '.git'))) return dir
    const parent = join(dir, '..')
    if (parent === dir) break
    dir = parent
  }
  return null
}

/** List all .md files under a directory recursively (for indexing) */
export function listMarkdownFiles(dir: string, maxDepth = 6): string[] {
  if (!existsSync(dir)) return []
  const results: string[] = []

  function walk(current: string, depth: number) {
    if (depth > maxDepth) return
    for (const entry of readdirSync(current)) {
      if (entry.startsWith('.') || entry === 'node_modules' || entry === 'dist') continue
      const full = join(current, entry)
      const stat = statSync(full)
      if (stat.isDirectory()) {
        walk(full, depth + 1)
      } else if (entry.endsWith('.md')) {
        results.push(full)
      }
    }
  }

  walk(dir, 0)
  return results
}
