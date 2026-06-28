/**
 * @aim/core — Public API
 *
 * All consumers (CLI, VS Code extension, API) import from here.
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
  AimConfig,
  ScoringOptions,
  MemoryIssueType,
  MemoryIssue,
  AnalysisResult,
  ImportSuggestion,
  CandidateFile,
  DiscoveryResult,
  ProjectContext,
  ConventionHints,
} from './types.js'
export { DEFAULT_CONFIG } from './types.js'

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
export type { WriteMemoryOptions, ScaffoldOptions } from './memory.js'

// Content sizing (model-agnostic)
export { sizeContent } from './sizer.js'

// Relevance scorer
export { scoreMemory, rankMemories } from './scorer.js'

// Context formatting
export { formatMemoryBlock, summarizeMemories } from './context.js'

// Auto-partition (indexer)
export { buildAutoPartition, buildRecentOnly } from './indexer.js'

// Memory GUIDE.md generator
export { generateGuide, writeGuide } from './guide.js'

// Memory health analyzer
export { analyzeMemories } from './analyzer.js'

// Project doc scanner
export { scanProjectDocs, importSuggestion } from './scanner.js'

// Smart discovery — auto-detect existing context, analyze project
export { discoverContext, analyzeProject, generateProjectMemory, generateConventionsMemory } from './detector.js'
export {
  exportBridge,
  importBridge,
  findImportableFiles,
  BRIDGE_TARGETS,
} from './bridge.js'
export type { BridgeTarget, BridgeTargetInfo, BridgeExportResult, BridgeImportResult, ImportableFile, ImportableFormat } from './bridge.js'
