import type { ContextResult, ScoredMemory, ModelId } from './types.js'
import { countTokens } from './tokenizer.js'

// ─── Context formatter ────────────────────────────────────────────────────────

/**
 * Build the final context string from scored memories.
 * Formatted as a clean markdown block readable by any AI model.
 */
export function formatContext(
  included: ScoredMemory[],
  excluded: ScoredMemory[],
  tokenBudget: number,
): ContextResult {
  if (included.length === 0) {
    return {
      included: [],
      excluded,
      tokensUsed: 0,
      tokenBudget,
      contextString: '',
    }
  }

  const sections: string[] = ['<!-- AIM Context Start -->']

  // Group by scope for readability
  const byScope = groupByScope(included)

  for (const [scope, memories] of Object.entries(byScope)) {
    if (memories.length === 0) continue
    sections.push(`\n## ${scopeLabel(scope)} Memory\n`)
    for (const { memory } of memories) {
      sections.push(`### ${memory.name}${memory.pinned ? ' 📌' : ''}\n`)
      sections.push(memory.content)
      sections.push('')
    }
  }

  sections.push('<!-- AIM Context End -->')

  const contextString = sections.join('\n')
  const tokensUsed = countTokens(contextString)

  return {
    included,
    excluded,
    tokensUsed,
    tokenBudget,
    contextString,
  }
}

// ─── Model adapters ───────────────────────────────────────────────────────────

export interface ModelContextPayload {
  systemPrompt: string
  userMessage: string
}

/**
 * Wrap AIM context into a model-specific prompt payload.
 * This normalizes the injection format across different model APIs.
 */
export function buildModelPayload(
  model: ModelId,
  contextString: string,
  userMessage: string,
  baseSystemPrompt = '',
): ModelContextPayload {
  if (!contextString) {
    return { systemPrompt: baseSystemPrompt, userMessage }
  }

  switch (model) {
    case 'claude-3-7-sonnet':
    case 'claude-3-5-sonnet':
      // Claude: inject context at the top of the system prompt
      return {
        systemPrompt: [
          contextString,
          baseSystemPrompt ? `\n---\n${baseSystemPrompt}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        userMessage,
      }

    case 'gpt-4o':
    case 'gpt-4o-mini':
      // GPT-4: same approach — prepend to system message
      return {
        systemPrompt: [
          contextString,
          baseSystemPrompt ? `\n---\n${baseSystemPrompt}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        userMessage,
      }

    default:
      return { systemPrompt: baseSystemPrompt, userMessage }
  }
}

/**
 * Summarize what was included/excluded for display in Context Preview.
 */
export function summarizeContext(result: ContextResult): string {
  const lines: string[] = [
    `Tokens used: ${result.tokensUsed} / ${result.tokenBudget} (${pct(result.tokensUsed, result.tokenBudget)}%)`,
    `Memories included: ${result.included.length}`,
  ]

  if (result.included.length > 0) {
    for (const { memory, score, reason } of result.included) {
      lines.push(
        `  ✓ ${memory.name} (${memory.scope}, score: ${score.toFixed(2)}) — ${memory.tokenCount} tokens`,
      )
      lines.push(`    ${reason}`)
    }
  }

  if (result.excluded.length > 0) {
    lines.push(`Memories excluded (over budget): ${result.excluded.length}`)
    for (const { memory, score } of result.excluded) {
      lines.push(`  ✗ ${memory.name} (${memory.scope}, score: ${score.toFixed(2)}) — ${memory.tokenCount} tokens`)
    }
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
    case 'project':
      return 'Project'
    case 'user':
      return 'User'
    case 'session':
      return 'Session'
    default:
      return scope
  }
}

function pct(used: number, total: number): number {
  if (total === 0) return 0
  return Math.round((used / total) * 100)
}
