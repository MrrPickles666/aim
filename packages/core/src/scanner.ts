import { existsSync, readFileSync } from 'fs'
import { join, basename, extname } from 'path'
import { glob } from 'glob'
import type { ImportSuggestion, MemoryPriority } from './types.js'
import { writeMemory } from './memory.js'

// Files to scan, in priority order
const SCAN_PATTERNS = [
  'README.md',
  'CONTRIBUTING.md',
  'CHANGELOG.md',
  'CLAUDE.md',
  'AGENTS.md',       // root-level only — .ai/AGENTS.md is excluded
  '.cursorrules',
  '.github/copilot-instructions.md',
  'docs/**/*.md',
  'docs/decisions/**/*.md',
  'docs/adr/**/*.md',
]

const MAX_CONTENT_CHARS = 4000

// ─── Scanner ──────────────────────────────────────────────────────────────────

/**
 * Scan a project for existing documentation files that can be imported as AIM memories.
 * Returns suggestions — the caller decides which to import (interactive or automated).
 */
export async function scanProjectDocs(projectRoot: string): Promise<ImportSuggestion[]> {
  const suggestions: ImportSuggestion[] = []
  const seen = new Set<string>()

  for (const pattern of SCAN_PATTERNS) {
    let paths: string[]
    if (pattern.includes('*')) {
      paths = await glob(pattern, {
        cwd: projectRoot,
        absolute: true,
        ignore: ['node_modules/**', 'dist/**', '.ai/**', '.next/**'],
      })
    } else {
      const abs = join(projectRoot, pattern)
      paths = existsSync(abs) ? [abs] : []
    }

    for (const filePath of paths) {
      // Skip .ai/AGENTS.md — that's ours
      if (filePath.includes(`${join(projectRoot, '.ai')}`) && basename(filePath) === 'AGENTS.md') {
        continue
      }
      if (seen.has(filePath)) continue
      seen.add(filePath)

      const suggestion = buildSuggestion(filePath, projectRoot)
      if (suggestion) suggestions.push(suggestion)
    }
  }

  return suggestions
}

/**
 * Write an ImportSuggestion as an AIM memory file.
 * Returns the absolute path of the written file.
 */
export async function importSuggestion(
  suggestion: ImportSuggestion,
  projectRoot: string,
): Promise<string> {
  return writeMemory(projectRoot, suggestion.name, suggestion.content, {
    scope: suggestion.scope,
    priority: suggestion.priority,
    tags: suggestion.tags,
  })
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildSuggestion(filePath: string, projectRoot: string): ImportSuggestion | null {
  try {
    const raw = readFileSync(filePath, 'utf-8')
    const content = raw.slice(0, MAX_CONTENT_CHARS).trim()
    if (!content) return null

    const filename = basename(filePath, extname(filePath)).toLowerCase()
    const name = slugify(filename)
    const priority = guessPriority(filename)
    const tags = guessTags(filename)

    return {
      sourcePath: filePath,
      name,
      scope: 'project',
      priority,
      tags,
      content,
    }
  } catch {
    return null
  }
}

function guessPriority(filename: string): MemoryPriority {
  if (['readme', 'claude', 'agents', 'cursorrules', 'copilot-instructions'].includes(filename)) {
    return 'high'
  }
  if (['contributing', 'adr', 'decisions'].some((k) => filename.includes(k))) {
    return 'high'
  }
  if (filename.includes('changelog')) return 'normal'
  return 'normal'
}

function guessTags(filename: string): string[] {
  const tagMap: Record<string, string[]> = {
    readme:                ['overview', 'setup'],
    contributing:          ['contributing', 'workflow'],
    changelog:             ['history', 'releases'],
    claude:                ['ai-guidance'],
    agents:                ['ai-guidance'],
    cursorrules:           ['ai-guidance', 'cursor'],
    'copilot-instructions':['ai-guidance', 'copilot'],
    decisions:             ['architecture', 'decisions'],
    adr:                   ['architecture', 'decisions'],
  }
  for (const [key, tags] of Object.entries(tagMap)) {
    if (filename.includes(key)) return tags
  }
  return ['docs']
}

function slugify(s: string): string {
  return s.replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
}
