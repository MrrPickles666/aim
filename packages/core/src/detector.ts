import { readFileSync, existsSync, readdirSync, statSync } from 'fs'
import { join, relative, basename, extname } from 'path'
import { glob } from 'glob'
import type {
  CandidateFile,
  DiscoveryResult,
  ProjectContext,
  ConventionHints,
  MemoryScope,
  MemoryPriority,
} from './types.js'
import { readMemoryDir, getMemoryDir, getSessionDir, getAimDir } from './memory.js'

// Files/paths that are never useful context
const EXCLUDE_RE =
  /node_modules|[/\\]dist[/\\]|\.next[/\\]|\.turbo[/\\]|\.git[/\\]|coverage|__tests__|\.test\.|\.spec\.|CHANGELOG|pnpm-lock|package-lock|yarn\.lock|bun\.lock/i

const MIN_LINES = 5
const MIN_CHARS = 100

// ─── Discovery ────────────────────────────────────────────────────────────────

/**
 * Discover all existing context in a project — AIM memories AND any
 * other files that look like project knowledge (custom named, no frontmatter needed).
 * Entirely read-only.
 */
export async function discoverContext(projectRoot: string): Promise<DiscoveryResult> {
  const aimDir = getAimDir(projectRoot)
  const hasAimFolder = existsSync(aimDir)

  const aimMemories = hasAimFolder
    ? [
        ...readMemoryDir(getMemoryDir(projectRoot), 'project'),
        ...readMemoryDir(getSessionDir(projectRoot), 'session'),
      ]
    : []

  const candidates = await findCandidates(projectRoot)
  const projectContext = analyzeProject(projectRoot)

  return { hasAimFolder, aimMemories, candidates, projectContext }
}

async function findCandidates(projectRoot: string): Promise<CandidateFile[]> {
  const aimDir = join(projectRoot, '.ai')

  const files = await glob(['**/*.md', '**/.cursorrules', '**/.clinerules', '**/.windsurfrules'], {
    cwd: projectRoot,
    absolute: true,
    ignore: [
      'node_modules/**',
      'dist/**',
      '.next/**',
      '.turbo/**',
      'coverage/**',
      '.git/**',
    ],
    dot: true,
  })

  const seen = new Set<string>()
  const candidates: CandidateFile[] = []

  for (const filePath of files) {
    if (seen.has(filePath)) continue
    seen.add(filePath)

    // Skip ALL .ai/ directories (root and nested)
    if (/[/\\]\.ai[/\\]/.test(filePath) || filePath.startsWith(aimDir)) continue
    if (EXCLUDE_RE.test(filePath)) continue

    const c = scoreCandidate(filePath, projectRoot)
    if (c) candidates.push(c)
  }

  return candidates.sort((a, b) => b.relevanceScore - a.relevanceScore)
}

function scoreCandidate(filePath: string, projectRoot: string): CandidateFile | null {
  try {
    const raw = readFileSync(filePath, 'utf-8')

    const nonEmptyLines = raw.split('\n').filter((l) => l.trim()).length
    if (nonEmptyLines < MIN_LINES || raw.length < MIN_CHARS) return null

    const hasHeadings = /^#{1,3} /m.test(raw)
    const listCount = raw.split('\n').filter((l) => /^[-*] /.test(l.trim())).length
    if (!hasHeadings && listCount < 3) return null

    // Skip pure changelogs
    if (/^# Changelog|^## \[\d+\.\d+\.\d+\]/m.test(raw)) return null

    const name = slugify(basename(filePath, extname(filePath)))

    return {
      path: filePath,
      relativePath: relative(projectRoot, filePath).replace(/\\/g, '/'),
      name,
      estimatedScope: inferScope(raw),
      estimatedPriority: inferPriority(filePath, raw),
      estimatedTags: inferTags(filePath, raw),
      snippet: raw.slice(0, 300).trim(),
      relevanceScore: computeRelevance(filePath, raw),
    }
  } catch {
    return null
  }
}

function inferScope(content: string): MemoryScope {
  const lower = content.toLowerCase()
  if (/\b(i prefer|my preference|personal|for me\b)/.test(lower)) return 'user'
  if (/\b(today|current task|this pr|this issue|working on now)\b/.test(lower)) return 'session'
  return 'project'
}

function inferPriority(filePath: string, content: string): MemoryPriority {
  const lower = content.toLowerCase()
  const filename = basename(filePath).toLowerCase()

  if (/readme|contributing|claude\.md|agents\.md|cursorrules|clinerules|copilot-instructions|windsurfrules/.test(filename)) {
    return 'high'
  }
  if (/\b(must|never|always|critical|required|mandatory)\b/.test(lower)) return 'high'
  if (/\b(convention|style guide|decision|architecture)\b/.test(lower)) return 'high'

  return 'normal'
}

function inferTags(filePath: string, content: string): string[] {
  const tags: string[] = []
  const filename = basename(filePath, extname(filePath)).toLowerCase()

  if (/readme/.test(filename)) tags.push('overview')
  if (/contribut/.test(filename)) tags.push('contributing')
  if (/convention|style/.test(filename)) tags.push('conventions')
  if (/decision|adr/.test(filename)) tags.push('decisions', 'architecture')
  if (/cursor|cline|copilot|claude|windsurf/.test(filename) || filename.startsWith('.')) {
    tags.push('ai-guidance')
  }
  if (/setup|install|onboard/.test(filename)) tags.push('setup')

  const headingMatch = content.match(/^#{1,2} (.+)/m)
  if (headingMatch) {
    const tag = headingMatch[1]!.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20)
    if (!tags.includes(tag)) tags.push(tag)
  }

  return tags.slice(0, 4)
}

function computeRelevance(filePath: string, content: string): number {
  const filename = basename(filePath).toLowerCase()
  let score = 0.3 // baseline

  if (/claude\.md|cursorrules|clinerules|copilot-instructions|windsurfrules|agents\.md/.test(filename)) score = 1.0
  else if (/readme\.md/.test(filename)) score = 0.9
  else if (/contributing\.md/.test(filename)) score = 0.8
  else if (/convention|architecture|decision/.test(filename)) score = 0.7

  const headings = (content.match(/^#{1,3} /gm) ?? []).length
  score += Math.min(headings * 0.05, 0.15)
  score += Math.min(content.length / 10_000, 0.1)

  return Math.min(score, 1.0)
}

// ─── Project Analyzer ─────────────────────────────────────────────────────────

/**
 * Read-only analysis of the project structure.
 * Detects language, frameworks, package manager, monorepo setup,
 * and coding conventions from config files.
 */
export function analyzeProject(projectRoot: string): ProjectContext {
  let name = basename(projectRoot)
  let description = ''
  const frameworks: string[] = []
  let language: ProjectContext['language'] = 'other'
  let packageManager: ProjectContext['packageManager'] = null
  let isMonorepo = false
  let testFramework = ''
  const scripts: Record<string, string> = {}
  const keyDirs: string[] = []
  const conventions: ConventionHints = {}
  let packages: string[] = []

  // ── package.json ──────────────────────────────────────────────────────────
  const pkgPath = join(projectRoot, 'package.json')
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as Record<string, unknown>
      if (typeof pkg['name'] === 'string') name = pkg['name']
      if (typeof pkg['description'] === 'string') description = pkg['description']

      const deps = {
        ...(pkg['dependencies'] as Record<string, string> ?? {}),
        ...(pkg['devDependencies'] as Record<string, string> ?? {}),
      }

      if (deps['typescript']) language = 'typescript'
      else language = 'javascript'

      if (deps['next']) frameworks.push('Next.js')
      else if (deps['react']) frameworks.push('React')
      if (deps['vue']) frameworks.push('Vue')
      if (deps['svelte']) frameworks.push('Svelte')
      if (deps['express']) frameworks.push('Express')
      if (deps['fastify']) frameworks.push('Fastify')
      if (deps['hono']) frameworks.push('Hono')
      if (deps['@nestjs/core']) frameworks.push('NestJS')
      if (deps['@angular/core']) frameworks.push('Angular')

      if (deps['vitest']) testFramework = 'vitest'
      else if (deps['jest']) testFramework = 'jest'
      else if (deps['mocha']) testFramework = 'mocha'

      const pkgScripts = (pkg['scripts'] as Record<string, string>) ?? {}
      for (const key of ['dev', 'build', 'test', 'start', 'lint', 'typecheck']) {
        if (pkgScripts[key]) scripts[key] = pkgScripts[key]!
      }
    } catch {}
  }

  // ── Package manager (lockfile detection) ──────────────────────────────────
  if (existsSync(join(projectRoot, 'pnpm-lock.yaml'))) packageManager = 'pnpm'
  else if (existsSync(join(projectRoot, 'bun.lockb'))) packageManager = 'bun'
  else if (existsSync(join(projectRoot, 'yarn.lock'))) packageManager = 'yarn'
  else if (existsSync(join(projectRoot, 'package-lock.json'))) packageManager = 'npm'

  // ── Python ────────────────────────────────────────────────────────────────
  if (existsSync(join(projectRoot, 'pyproject.toml')) || existsSync(join(projectRoot, 'requirements.txt'))) {
    language = 'python'
    packageManager = existsSync(join(projectRoot, 'poetry.lock')) ? 'poetry' : 'pip'
    try {
      const content = readFileSync(join(projectRoot, 'pyproject.toml'), 'utf-8')
      if (content.includes('fastapi')) frameworks.push('FastAPI')
      if (content.includes('django')) frameworks.push('Django')
      if (content.includes('flask')) frameworks.push('Flask')
      if (content.includes('pytest')) testFramework = 'pytest'
    } catch {}
  }

  // ── Go ────────────────────────────────────────────────────────────────────
  if (existsSync(join(projectRoot, 'go.mod'))) {
    language = 'go'
    testFramework = 'go test'
  }

  // ── Rust ──────────────────────────────────────────────────────────────────
  if (existsSync(join(projectRoot, 'Cargo.toml'))) {
    language = 'rust'
    packageManager = 'cargo'
    testFramework = 'cargo test'
  }

  // ── Monorepo: also scan package sub-dirs for frameworks ─────────────────
  if (
    existsSync(join(projectRoot, 'pnpm-workspace.yaml')) ||
    existsSync(join(projectRoot, 'nx.json')) ||
    existsSync(join(projectRoot, 'lerna.json')) ||
    existsSync(join(projectRoot, 'turbo.json'))
  ) {
    isMonorepo = true
    packages = listSubdirs(join(projectRoot, 'packages'), 'packages/')
      .concat(listSubdirs(join(projectRoot, 'apps'), 'apps/'))

    // Scan each workspace package for additional framework deps
    const workspaceDirs = [
      ...listSubdirs(join(projectRoot, 'packages'), 'packages/'),
      ...listSubdirs(join(projectRoot, 'apps'), 'apps/'),
    ]
    for (const pkgDir of workspaceDirs) {
      const subPkgPath = join(projectRoot, pkgDir, 'package.json')
      if (!existsSync(subPkgPath)) continue
      try {
        const subPkg = JSON.parse(readFileSync(subPkgPath, 'utf-8')) as Record<string, unknown>
        const subDeps = {
          ...(subPkg['dependencies'] as Record<string, string> ?? {}),
          ...(subPkg['devDependencies'] as Record<string, string> ?? {}),
        }
        if (subDeps['next'] && !frameworks.includes('Next.js')) frameworks.push('Next.js')
        else if (subDeps['react'] && !frameworks.includes('React') && !frameworks.includes('Next.js')) frameworks.push('React')
        if (subDeps['express'] && !frameworks.includes('Express')) frameworks.push('Express')
        if (subDeps['fastify'] && !frameworks.includes('Fastify')) frameworks.push('Fastify')
        if (subDeps['vue'] && !frameworks.includes('Vue')) frameworks.push('Vue')
      } catch {}
    }
  }

  // ── Key directories ───────────────────────────────────────────────────────
  for (const dir of ['src', 'app', 'lib', 'packages', 'apps', 'tests', 'test', 'docs']) {
    if (existsSync(join(projectRoot, dir))) keyDirs.push(dir)
  }

  // ── Conventions (.prettierrc) ─────────────────────────────────────────────
  for (const f of ['.prettierrc', '.prettierrc.json']) {
    const p = join(projectRoot, f)
    if (existsSync(p)) {
      try {
        const parsed = JSON.parse(readFileSync(p, 'utf-8')) as Record<string, unknown>
        if (parsed['semi'] === false) conventions.noSemicolons = true
        if (parsed['singleQuote'] === true) conventions.singleQuotes = true
        if (typeof parsed['tabWidth'] === 'number') conventions.indentWidth = parsed['tabWidth'] as number
        if (typeof parsed['trailingComma'] === 'string') conventions.trailingComma = parsed['trailingComma'] as string
      } catch {}
    }
  }

  return { name, description, language, frameworks, packageManager, isMonorepo, packages, testFramework, scripts, keyDirs, conventions }
}

// ─── Memory Content Generators ────────────────────────────────────────────────

/** Generate pre-filled content for project.md based on detected project context. */
export function generateProjectMemory(ctx: ProjectContext): string {
  const lines: string[] = []

  if (ctx.description) lines.push(ctx.description + '\n')

  lines.push('## Tech Stack\n')
  if (ctx.language !== 'other') {
    lines.push(`- **Language**: ${capitalize(ctx.language)}`)
  }
  if (ctx.frameworks.length > 0) lines.push(`- **Framework**: ${ctx.frameworks.join(', ')}`)
  if (ctx.packageManager) lines.push(`- **Package manager**: ${ctx.packageManager}`)
  if (ctx.isMonorepo) lines.push('- **Monorepo**: yes')
  if (ctx.testFramework) lines.push(`- **Tests**: ${ctx.testFramework}`)
  lines.push('')

  if (ctx.isMonorepo && ctx.packages.length > 0) {
    lines.push('## Packages\n')
    for (const p of ctx.packages) lines.push(`- \`${p}\``)
    lines.push('')
  }

  if (ctx.keyDirs.length > 0) {
    lines.push('## Key Directories\n')
    for (const d of ctx.keyDirs) lines.push(`- \`${d}/\``)
    lines.push('')
  }

  if (Object.keys(ctx.scripts).length > 0) {
    lines.push('## Dev Commands\n')
    lines.push('```bash')
    for (const [k, v] of Object.entries(ctx.scripts)) {
      lines.push(`${ctx.packageManager ?? 'npm'} run ${k}  # ${v}`)
    }
    lines.push('```\n')
  }

  lines.push('## Key Entry Points\n')
  lines.push('<!-- Add the main files AI agents should read first -->\n')
  lines.push('## Known Gotchas\n')
  lines.push('<!-- Things that confuse newcomers or AI agents -->\n')

  return lines.join('\n')
}

/** Generate pre-filled content for conventions.md based on detected project context. */
export function generateConventionsMemory(ctx: ProjectContext): string {
  const c = ctx.conventions
  const lines: string[] = ['<!-- Auto-detected from project config files -->\n']

  if (ctx.language === 'typescript' || ctx.language === 'javascript') {
    const hasDetected = c.noSemicolons !== undefined || c.singleQuotes !== undefined || c.indentWidth !== undefined
    if (hasDetected) {
      lines.push('## Style (from .prettierrc)\n')
      if (c.noSemicolons !== undefined) lines.push(`- Semicolons: **${c.noSemicolons ? 'none' : 'required'}**`)
      if (c.singleQuotes !== undefined) lines.push(`- Quotes: **${c.singleQuotes ? 'single' : 'double'}**`)
      if (c.indentWidth !== undefined) lines.push(`- Indent: **${c.indentWidth} spaces**`)
      if (c.trailingComma !== undefined) lines.push(`- Trailing commas: **${c.trailingComma}**`)
      lines.push('')
    }

    lines.push('## Naming\n')
    lines.push('- Variables / functions: `camelCase`')
    lines.push('- Types / interfaces / classes: `PascalCase`')
    lines.push('- Files: `kebab-case.ts`')
    lines.push('- Constants: `UPPER_SNAKE_CASE`')
    lines.push('')

    lines.push('## Imports\n')
    lines.push('- Named exports preferred over default exports')
    lines.push('- Group: node built-ins → third-party → internal → types')
    lines.push('')
  } else if (ctx.language === 'python') {
    lines.push('## Naming\n')
    lines.push('- Functions / variables: `snake_case`')
    lines.push('- Classes: `PascalCase`')
    lines.push('- Constants: `UPPER_SNAKE_CASE`')
    lines.push('')
  } else if (ctx.language === 'go') {
    lines.push('## Naming\n')
    lines.push('- Exported identifiers: `PascalCase`')
    lines.push('- Unexported: `camelCase`')
    lines.push('')
  }

  if (ctx.testFramework) {
    lines.push('## Testing\n')
    lines.push(`- Framework: **${ctx.testFramework}**`)
    lines.push('- Write tests before committing new behaviour')
    lines.push('- Co-locate tests with source: `*.test.ts` / `*_test.go`')
    lines.push('')
  }

  lines.push('## Error Handling\n')
  lines.push('- Never swallow errors silently')
  lines.push('- Throw typed Error subclasses at system boundaries')
  lines.push('')

  lines.push('<!-- Add any project-specific conventions below -->\n')

  return lines.join('\n')
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function listSubdirs(dir: string, prefix: string): string[] {
  if (!existsSync(dir)) return []
  try {
    return readdirSync(dir)
      .filter((d) => { try { return statSync(join(dir, d)).isDirectory() } catch { return false } })
      .map((d) => `${prefix}${d}`)
  } catch {
    return []
  }
}

function slugify(s: string): string {
  return s.replace(/[^a-z0-9-]/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase()
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
