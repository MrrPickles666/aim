import chalk from 'chalk'
import {
  findProjectRoot,
  readAllMemories,
  rankMemories,
  formatMemoryBlock,
  summarizeMemories,
} from '@aim/core'
import type { ScoringOptions } from '@aim/core'

interface ContextOptions {
  query?: string
  file?: string
  tags?: string
}

export async function cmdContext(options: ContextOptions): Promise<void> {
  const projectRoot = findProjectRoot(process.cwd())
  if (!projectRoot) {
    console.error(chalk.red('  ✗ No .ai/ folder found. Run `aim init` first.'))
    process.exit(1)
  }

  const contextTags = options.tags ? options.tags.split(',').map((t) => t.trim()) : []

  const memories = readAllMemories(projectRoot)
  const scoringOptions: ScoringOptions = {}
  if (options.file)              scoringOptions.activeFile  = options.file
  if (options.query)             scoringOptions.query       = options.query
  if (contextTags.length > 0)   scoringOptions.contextTags = contextTags

  const ranked = rankMemories(memories, scoringOptions)
  const result = formatMemoryBlock(ranked)

  if (process.stdout.isTTY) {
    console.log(chalk.bold.cyan('\n  AIM Context Preview\n'))
    console.log(summarizeMemories(result))
    console.log()
    console.log(chalk.dim('─'.repeat(60)))
    console.log(result.contextString)
    console.log(chalk.dim('─'.repeat(60)))
  } else {
    process.stdout.write(result.contextString)
  }
}
