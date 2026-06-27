import chalk from 'chalk'
import {
  findProjectRoot,
  readConfig,
  readAllMemories,
  buildContext,
  formatContext,
  summarizeContext,
} from '@aim/core'

interface ContextOptions {
  model?: string
  budget?: number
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

  const config = readConfig(projectRoot)
  const budget = options.budget ?? config.tokenBudget
  const contextTags = options.tags ? options.tags.split(',').map((t) => t.trim()) : []

  const memories = readAllMemories(projectRoot)
  const scoringOptions: Parameters<typeof buildContext>[2] = {}
  if (options.file) scoringOptions.activeFile = options.file
  if (options.query) scoringOptions.query = options.query
  if (contextTags.length > 0) scoringOptions.contextTags = contextTags

  const { included, excluded } = buildContext(memories, budget, scoringOptions)

  const result = formatContext(included, excluded, budget)

  // If stdout is a terminal, show the summary; if piped, output only the context string
  if (process.stdout.isTTY) {
    console.log(chalk.bold.cyan('\n  AIM Context Preview\n'))
    console.log(summarizeContext(result))
    console.log()
    console.log(chalk.dim('─'.repeat(60)))
    console.log(result.contextString)
    console.log(chalk.dim('─'.repeat(60)))
  } else {
    // Pipe-friendly: just the context string
    process.stdout.write(result.contextString)
  }
}
