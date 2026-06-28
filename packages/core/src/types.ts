// ─── Memory Scopes ────────────────────────────────────────────────────────────

export type MemoryScope = 'project' | 'user' | 'session'

export type MemoryPriority = 'critical' | 'high' | 'normal' | 'low'

// ─── Memory File ──────────────────────────────────────────────────────────────

/** Frontmatter parsed from a .ai/memory/*.md file */
export interface MemoryFrontmatter {
  title?: string
  scope: MemoryScope
  priority: MemoryPriority
  expires?: string
  updated: string
  tags: string[]
  pinned?: boolean
  /** Related memory names — cluster in context output */
  related?: string[]
  /** This memory supersedes (replaces) another memory name */
  supersedes?: string
  /** Path globs — high relevance only when activeFile matches, e.g. ["src/api/**"] */
  paths?: string[]
  aimVersion: string
}

/** A parsed memory file ready for scoring and inclusion in context */
export interface MemoryFile {
  path: string
  name: string
  scope: MemoryScope
  priority: MemoryPriority
  tags: string[]
  pinned: boolean
  updatedAt: Date
  expiresAt: Date | null
  content: string
  /** Approximate character count of this memory's content */
  charCount: number
  related: string[]
  supersedes?: string
  paths?: string[]
}

// ─── Auto Partition ───────────────────────────────────────────────────────────

export type AutoPartitionFile = 'index' | 'recent' | 'deps' | 'tests'

export interface AutoPartition {
  dir: string
  files: Partial<Record<AutoPartitionFile, string>>
}

// ─── Ranking ──────────────────────────────────────────────────────────────────

export interface ScoredMemory {
  memory: MemoryFile
  score: number
  reason: string
}

/** The result of formatting memories into a context block */
export interface ContextResult {
  /** All memories in rank order (pinned first, then by score) */
  ranked: ScoredMemory[]
  /** Total character count of all memory content */
  charCount: number
  /** Final formatted context string */
  contextString: string
}

// ─── Config ───────────────────────────────────────────────────────────────────

export interface AimConfig {
  /**
   * Optional rough character budget for context output.
   * AIM ranks by relevance — this is a soft ceiling for display only.
   */
  sizeBudget?: number
  autoIndex: boolean
  recentCommits: number
  commitAutoPartition: boolean
}

export const DEFAULT_CONFIG: AimConfig = {
  autoIndex: true,
  recentCommits: 10,
  commitAutoPartition: false,
}

// ─── Scoring Options ──────────────────────────────────────────────────────────

export interface ScoringOptions {
  activeFile?: string
  contextTags?: string[]
  query?: string
}

// ─── Analysis ─────────────────────────────────────────────────────────────────

export type MemoryIssueType = 'duplicate' | 'stale' | 'verbose' | 'orphan' | 'conflict'

export interface MemoryIssue {
  type: MemoryIssueType
  severity: 'error' | 'warning' | 'info'
  memory: MemoryFile
  message: string
  suggestion?: string
  relatedMemory?: MemoryFile
}

export interface AnalysisResult {
  issues: MemoryIssue[]
  /** Overall health score 0–100 */
  score: number
  total: number
}

// ─── Import ───────────────────────────────────────────────────────────────────

export interface ImportSuggestion {
  sourcePath: string
  name: string
  scope: MemoryScope
  priority: MemoryPriority
  tags: string[]
  content: string
}
