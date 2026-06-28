import { relative, dirname } from 'path'
import { minimatch } from 'minimatch'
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
 * - Priority:    0.40 weight
 * - Recency:     0.25 weight  (exponential decay, half-life 7 days)
 * - Proximity:   0.20 weight  (how close memory dir is to active file)
 * - Tag overlap: 0.10 weight
 * - Query match: 0.05 weight  (simple keyword match)
 *
 * Path scoping: if `paths` frontmatter is set and activeFile does not match
 * any glob, the final score is multiplied by 0.3 (still shown, but deprioritized).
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

  // 3. File proximity (20%)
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

  // Path scoping: deprioritize if memory declares paths and activeFile doesn't match any
  if (memory.paths && memory.paths.length > 0 && options.activeFile) {
    const matched = memory.paths.some((pattern) =>
      matchesPathPattern(options.activeFile!, pattern),
    )
    if (!matched) {
      score *= 0.3
      reasons.push('path-scoped(deprioritized)')
    } else {
      reasons.push('path-scoped(matched)')
    }
  }

  return {
    memory,
    score: Math.min(1, score),
    reason: reasons.join(', '),
  }
}

/**
 * Rank all memories by relevance.
 * Pinned memories always appear first, then sorted by score descending.
 * All memories are returned — no budget cutting.
 */
export function rankMemories(
  memories: MemoryFile[],
  options: ScoringOptions = {},
): ScoredMemory[] {
  const scored = memories.map((m) => scoreMemory(m, options))
  const pinned = scored.filter((s) => s.memory.pinned)
  const regular = scored.filter((s) => !s.memory.pinned).sort((a, b) => b.score - a.score)
  return [...pinned, ...regular]
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Match an absolute file path against a relative glob pattern.
 * Tries successive suffix segments so `src/api/**` matches `/abs/path/src/api/file.ts`.
 */
function matchesPathPattern(filePath: string, pattern: string): boolean {
  const normalized = filePath.replace(/\\/g, '/')
  if (minimatch(normalized, pattern, { matchBase: true })) return true
  const parts = normalized.split('/')
  for (let i = 1; i < parts.length; i++) {
    if (minimatch(parts.slice(i).join('/'), pattern)) return true
  }
  return false
}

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
