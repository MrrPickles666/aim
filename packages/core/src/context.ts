import type { ContextResult, ScoredMemory } from './types.js'
import { sizeContent } from './sizer.js'

// ─── Memory block formatter ───────────────────────────────────────────────────

/**
 * Format ranked memories into a universal context block.
 * The output is plain markdown, readable by any AI or human.
 * No model-specific wrapping — the structure itself guides any AI.
 */
export function formatMemoryBlock(ranked: ScoredMemory[]): ContextResult {
  if (ranked.length === 0) {
    return { ranked: [], charCount: 0, contextString: '' }
  }

  const sections: string[] = ['<!-- AIM Context Start -->']

  const byScope = groupByScope(ranked)

  for (const [scope, memories] of Object.entries(byScope)) {
    if (memories.length === 0) continue
    sections.push(`\n## ${scopeLabel(scope)} Memory\n`)
    for (const { memory } of memories) {
      const pin = memory.pinned ? ' 📌' : ''
      sections.push(`### ${memory.name}${pin}\n`)
      sections.push(memory.content)
      sections.push('')
    }
  }

  sections.push('<!-- AIM Context End -->')

  const contextString = sections.join('\n')

  return {
    ranked,
    charCount: sizeContent(contextString),
    contextString,
  }
}

/**
 * Human-readable summary of ranked memories.
 * Used in CLI status output and VS Code "Memory Guide" panel.
 */
export function summarizeMemories(result: ContextResult): string {
  const lines: string[] = [
    `Memories: ${result.ranked.length}  (~${result.charCount} chars)`,
  ]

  const pinned = result.ranked.filter((s) => s.memory.pinned)
  if (pinned.length > 0) {
    lines.push(`Pinned (always active): ${pinned.length}`)
  }

  lines.push('')
  for (const { memory, score, reason } of result.ranked) {
    const pin = memory.pinned ? '📌 ' : ''
    lines.push(`  ${pin}${memory.name} [${memory.scope}] score:${score.toFixed(2)} ~${memory.charCount}ch`)
    lines.push(`    ${reason}`)
  }

  return lines.join('\n')
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function groupByScope(memories: ScoredMemory[]): Record<string, ScoredMemory[]> {
  return memories.reduce<Record<string, ScoredMemory[]>>(
    (acc, m) => {
      const s = m.memory.scope
      ;(acc[s] ??= []).push(m)
      return acc
    },
    {},
  )
}

function scopeLabel(scope: string): string {
  switch (scope) {
    case 'project': return 'Project'
    case 'user':    return 'User'
    case 'session': return 'Session'
    default:        return scope
  }
}
