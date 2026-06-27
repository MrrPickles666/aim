/**
 * @aim/core — Public API
 *
 * All consumers (CLI, VS Code extension, future API) import from here.
 */

// Types
export type {
  MemoryScope,
  MemoryPriority,
  MemoryFrontmatter,
  MemoryFile,
  AutoPartitionFile,
  AutoPartition,
  ScoredMemory,
  ContextResult,
  ModelId,
  AimConfig,
  ScoringOptions,
} from './types.js'
export { DEFAULT_CONFIG, KNOWN_MODELS } from './types.js'

// Memory I/O
export {
  getAimDir,
  getMemoryDir,
  getAutoDir,
  getSessionDir,
  getConfigPath,
  readConfig,
  writeConfig,
  parseMemoryFile,
  readMemoryDir,
  readAllMemories,
  writeMemory,
  appendMemory,
  scaffoldAimFolder,
  findProjectRoot,
  listMarkdownFiles,
} from './memory.js'
export type { WriteMemoryOptions } from './memory.js'

// Tokenizer
export {
  countTokens,
  initTokenizer,
  effectiveBudget,
  MODEL_CONTEXT_LIMITS,
} from './tokenizer.js'

// Scorer
export { scoreMemory, buildContext } from './scorer.js'

// Context formatting
export { formatContext, buildModelPayload, summarizeContext } from './context.js'
export type { ModelContextPayload } from './context.js'

// Auto-partition (indexer)
export { buildAutoPartition, buildRecentOnly } from './indexer.js'
