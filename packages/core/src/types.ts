// ─── Memory Scopes ────────────────────────────────────────────────────────────

export type MemoryScope = 'project' | 'user' | 'session'

export type MemoryPriority = 'critical' | 'high' | 'normal' | 'low'

// ─── Memory File ──────────────────────────────────────────────────────────────

/** Frontmatter parsed from a .ai/memory/*.md file */
export interface MemoryFrontmatter {
  /** Display title — defaults to filename if omitted */
  title?: string
  scope: MemoryScope
  priority: MemoryPriority
  /** ISO date string — memories past expiry are excluded from context */
  expires?: string
  /** ISO date string — set automatically on write */
  updated: string
  /** Arbitrary tags for filtering / relevance scoring */
  tags: string[]
  /** If true, always included regardless of token budget */
  pinned?: boolean
  /** Version of the AIM spec this file targets */
  aimVersion: string
}

/** A parsed memory file ready for scoring and inclusion in context */
export interface MemoryFile {
  /** Absolute path on disk */
  path: string
  /** Filename without extension — used as fallback title */
  name: string
  scope: MemoryScope
  priority: MemoryPriority
  tags: string[]
  pinned: boolean
  updatedAt: Date
  expiresAt: Date | null
  /** Raw markdown body (frontmatter stripped) */
  content: string
  /** Estimated token count for this memory's content */
  tokenCount: number
}

// ─── Auto Partition ───────────────────────────────────────────────────────────

export type AutoPartitionFile = 'index' | 'recent' | 'deps' | 'tests'

export interface AutoPartition {
  /** Absolute path to .ai/auto/ directory */
  dir: string
  files: Partial<Record<AutoPartitionFile, string>>
}

// ─── Context ──────────────────────────────────────────────────────────────────

/** A scored memory ready for inclusion in a context window */
export interface ScoredMemory {
  memory: MemoryFile
  /** 0–1 relevance score */
  score: number
  /** Why this memory was scored this way */
  reason: string
}

/** The result of building a context from memories */
export interface ContextResult {
  /** Memories included in the context, in inclusion order */
  included: ScoredMemory[]
  /** Memories excluded due to token budget */
  excluded: ScoredMemory[]
  /** Total tokens used by included memories */
  tokensUsed: number
  /** Configured token budget */
  tokenBudget: number
  /** Final formatted context string ready to inject into a prompt */
  contextString: string
}

// ─── Config ───────────────────────────────────────────────────────────────────

/**
 * Plain string so AIM never goes stale when providers release new models.
 * Use the KNOWN_MODELS constants for the picker UI.
 */
export type ModelId = string

/** Well-known model IDs as of 2026 — used in CLI/extension pickers */
export const KNOWN_MODELS: { label: string; value: ModelId; contextWindow: number }[] = [
  // ── Anthropic ────────────────────────────────────────────────────────────
  { label: 'Claude Sonnet 4.6  (recommended)', value: 'claude-sonnet-4-6', contextWindow: 200_000 },
  { label: 'Claude Sonnet 4.5',                value: 'claude-sonnet-4-5', contextWindow: 200_000 },
  { label: 'Claude Opus 4',                    value: 'claude-opus-4',     contextWindow: 200_000 },
  { label: 'Claude Haiku 3.5',                 value: 'claude-haiku-3-5',  contextWindow: 200_000 },
  // ── OpenAI ───────────────────────────────────────────────────────────────
  { label: 'GPT-4.1',      value: 'gpt-4.1',      contextWindow: 128_000 },
  { label: 'GPT-4o',       value: 'gpt-4o',        contextWindow: 128_000 },
  { label: 'o3',           value: 'o3',            contextWindow: 200_000 },
  { label: 'o4-mini',      value: 'o4-mini',       contextWindow: 200_000 },
  { label: 'GPT-4o Mini',  value: 'gpt-4o-mini',   contextWindow: 128_000 },
  // ── GitHub Copilot (model is chosen by Copilot internally) ───────────────
  { label: 'GitHub Copilot (auto)',  value: 'copilot',  contextWindow: 200_000 },
]

export interface AimConfig {
  /** Target AI model — affects token counting strategy */
  model: ModelId
  /** Maximum tokens to use for injected context. Default: 8000 */
  tokenBudget: number
  /** Whether to auto-rebuild .ai/auto/ on file save. Default: true */
  autoIndex: boolean
  /** Number of recent commits to include in auto/recent.md. Default: 10 */
  recentCommits: number
  /** Commit auto-generated .ai/auto/ files. Default: false */
  commitAutoPartition: boolean
}

export const DEFAULT_CONFIG: AimConfig = {
  model: 'claude-sonnet-4-6',
  tokenBudget: 8000,
  autoIndex: true,
  recentCommits: 10,
  commitAutoPartition: false,
}

// ─── Scoring Options ──────────────────────────────────────────────────────────

export interface ScoringOptions {
  /** Absolute path of file currently open in editor — used for proximity scoring */
  activeFile?: string
  /** Tags from current task context — boosts memories that share tags */
  contextTags?: string[]
  /** Free-text search query — boosts memories matching keywords */
  query?: string
}
