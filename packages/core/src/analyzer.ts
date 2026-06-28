import type { MemoryFile, MemoryIssue, AnalysisResult } from './types.js'

const STALE_DAYS = 30
const VERBOSE_CHARS = 3000
const DUPLICATE_THRESHOLD = 0.55

// ─── Analyzer ─────────────────────────────────────────────────────────────────

/**
 * Analyze a set of memories for health issues.
 *
 * Detected issue types:
 * - duplicate:  Two memories share >55% word overlap (Jaccard similarity)
 * - stale:      Not updated in 30+ days, no expiry set, not pinned
 * - verbose:    Content exceeds 3000 chars — consider splitting
 * - orphan:     `related` or `supersedes` references a memory name that doesn't exist
 * - conflict:   Same name appears in two different scopes
 */
export function analyzeMemories(memories: MemoryFile[]): AnalysisResult {
  const issues: MemoryIssue[] = []
  const names = new Set(memories.map((m) => m.name))

  for (let i = 0; i < memories.length; i++) {
    const m = memories[i]!

    // Stale
    const ageDays = (Date.now() - m.updatedAt.getTime()) / (1000 * 60 * 60 * 24)
    if (ageDays > STALE_DAYS && !m.expiresAt && !m.pinned) {
      issues.push({
        type: 'stale',
        severity: 'warning',
        memory: m,
        message: `"${m.name}" has not been updated in ${Math.floor(ageDays)} days.`,
        suggestion: 'Review and update, or add an `expires:` date if this memory is temporary.',
      })
    }

    // Verbose
    if (m.charCount > VERBOSE_CHARS) {
      issues.push({
        type: 'verbose',
        severity: 'info',
        memory: m,
        message: `"${m.name}" is ${m.charCount} chars — consider splitting into focused memories.`,
        suggestion: 'Break into separate memories by topic for better relevance scoring.',
      })
    }

    // Orphan references
    for (const ref of m.related) {
      if (!names.has(ref)) {
        issues.push({
          type: 'orphan',
          severity: 'warning',
          memory: m,
          message: `"${m.name}" references related memory "${ref}" which does not exist.`,
          suggestion: `Create a memory named "${ref}" or remove it from the related list.`,
        })
      }
    }
    if (m.supersedes && !names.has(m.supersedes)) {
      issues.push({
        type: 'orphan',
        severity: 'info',
        memory: m,
        message: `"${m.name}" supersedes "${m.supersedes}" but that memory no longer exists.`,
        suggestion: `Remove the \`supersedes\` field — the old memory is already gone.`,
      })
    }

    // Duplicates (compare against later memories to avoid double-reporting)
    for (let j = i + 1; j < memories.length; j++) {
      const other = memories[j]!
      const sim = jaccardSimilarity(m.content, other.content)
      if (sim >= DUPLICATE_THRESHOLD) {
        issues.push({
          type: 'duplicate',
          severity: 'warning',
          memory: m,
          relatedMemory: other,
          message: `"${m.name}" and "${other.name}" are ${Math.round(sim * 100)}% similar — possible duplicate.`,
          suggestion: `Merge into one memory or add \`supersedes:\` to indicate which is authoritative.`,
        })
      }
    }
  }

  // Conflicts: same name, different scope
  const byName = new Map<string, MemoryFile[]>()
  for (const m of memories) {
    ;(byName.get(m.name) ?? (byName.set(m.name, []) && byName.get(m.name)!)).push(m)
  }
  for (const [name, group] of byName) {
    const scopes = [...new Set(group.map((m) => m.scope))]
    if (scopes.length > 1) {
      issues.push({
        type: 'conflict',
        severity: 'error',
        memory: group[0]!,
        message: `"${name}" exists in multiple scopes: ${scopes.join(', ')}.`,
        suggestion: 'Use a unique name per scope or explicitly supersede the older one.',
      })
    }
  }

  // Health score: start at 100, subtract per issue by severity
  const deductions = issues.reduce((sum, issue) => {
    if (issue.severity === 'error')   return sum + 15
    if (issue.severity === 'warning') return sum + 7
    return sum + 2  // info
  }, 0)
  const score = Math.max(0, 100 - deductions)

  return { issues, score, total: memories.length }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 3),
  )
}

function jaccardSimilarity(a: string, b: string): number {
  const setA = tokenize(a)
  const setB = tokenize(b)
  if (setA.size === 0 || setB.size === 0) return 0
  const intersection = new Set([...setA].filter((w) => setB.has(w)))
  const union = new Set([...setA, ...setB])
  return intersection.size / union.size
}
