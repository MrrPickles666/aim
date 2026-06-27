import { relative, dirname } from 'path'
import type { MemoryFile, ScoredMemory, ScoringOptions } from './types.js'

// ─── Priority weights ─────────────────────────────────────────────────────────

const PRIORITY_SCORE: Record<MemoryFile['priority'], number> = {
  critical: 1.0,
  high: 0.75,
  normal: 0.5,
  low: 0.25,
}

// ─── Scorer ───────────────────────────────────────────────────────────────────

/**
 * Score a single memory against the current context.
 *
 * Scoring factors (all 0–1, then weighted):
 * - Priority:    0.4 weight
 * - Recency:     0.25 weight  (exponential decay, half-life 7 days)
 * - Proximity:   0.2 weight   (how close is this memory's dir to active file)
 * - Tag overlap: 0.1 weight
 * - Query match: 0.05 weight  (simple keyword match)
 */
export function scoreMemory(memory: MemoryFile, options: ScoringOptions = {}): ScoredMemory {
  let score = 0
  const reasons: string[] = []

  // 1. Priority (40%)
  const priorityScore = PRIORITY_SCORE[memory.priority] ?? 0.5
  score += priorityScore * 0.4
  reasons.push(`priority:${memory.priority}(${(priorityScore * 0.4).toFixed(2)})`)

  // 2. Recency (25%) — exponential decay, half-life 7 days
  const ageMs = Date.now() - memory.updatedAt.getTime()
  const ageDays = ageMs / (1000 * 60 * 60 * 24)
  const recencyScore = Math.pow(0.5, ageDays / 7)
  score += recencyScore * 0.25
  reasons.push(`recency:${ageDays.toFixed(1)}d(${(recencyScore * 0.25).toFixed(2)})`)

  // 3. File proximity (20%) — memories in the same directory tree as activeFile rank higher
  if (options.activeFile) {
    const proximityScore = computeProximity(memory.path, options.activeFile)
    score += proximityScore * 0.2
    if (proximityScore > 0) reasons.push(`proximity(${(proximityScore * 0.2).toFixed(2)})`)
  }

  // 4. Tag overlap (10%)
  if (options.contextTags && options.contextTags.length > 0) {
    const overlap = memory.tags.filter((t) => options.contextTags!.includes(t)).length
    const tagScore = overlap > 0 ? Math.min(1, overlap / options.contextTags.length) : 0
    score += tagScore * 0.1
    if (tagScore > 0) reasons.push(`tags:${overlap}match(${(tagScore * 0.1).toFixed(2)})`)
  }

  // 5. Query keyword match (5%)
  if (options.query) {
    const keywordScore = computeKeywordMatch(memory.content + ' ' + memory.name, options.query)
    score += keywordScore * 0.05
    if (keywordScore > 0) reasons.push(`query(${(keywordScore * 0.05).toFixed(2)})`)
  }

  // Scope modifier: session memories are ephemeral — slightly penalize if not pinned
  if (memory.scope === 'session' && !memory.pinned) {
    score *= 0.9
  }

  return {
    memory,
    score: Math.min(1, score),
    reason: reasons.join(', '),
  }
}

/**
 * Sort and score all memories, applying the token budget.
 * Pinned memories are always included first.
 * Returns scored memories split into included/excluded.
 */
export function buildContext(
  memories: MemoryFile[],
  tokenBudget: number,
  options: ScoringOptions = {},
): { included: ScoredMemory[]; excluded: ScoredMemory[] } {
  // Score all memories
  const scored = memories.map((m) => scoreMemory(m, options))

  // Separate pinned (always include) from regular
  const pinned = scored.filter((s) => s.memory.pinned)
  const regular = scored.filter((s) => !s.memory.pinned).sort((a, b) => b.score - a.score)

  const included: ScoredMemory[] = []
  const excluded: ScoredMemory[] = []
  let tokensUsed = 0

  // Include pinned first — they override budget
  for (const s of pinned) {
    tokensUsed += s.memory.tokenCount
    included.push(s)
  }

  // Fill remaining budget with regular memories in score order
  for (const s of regular) {
    if (tokensUsed + s.memory.tokenCount <= tokenBudget) {
      tokensUsed += s.memory.tokenCount
      included.push(s)
    } else {
      excluded.push(s)
    }
  }

  return { included, excluded }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function computeProximity(memoryPath: string, activeFilePath: string): number {
  try {
    const memDir = dirname(memoryPath)
    const activeDir = dirname(activeFilePath)
    const rel = relative(activeDir, memDir)
    const depth = rel.split(/[/\\]/).filter((p) => p !== '').length

    if (depth === 0) return 1.0
    if (depth === 1) return 0.7
    if (depth === 2) return 0.4
    if (depth <= 4) return 0.2
    return 0
  } catch {
    return 0
  }
}

function computeKeywordMatch(text: string, query: string): number {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 2)
  if (words.length === 0) return 0
  const textLower = text.toLowerCase()
  const matches = words.filter((w) => textLower.includes(w)).length
  return matches / words.length
}
