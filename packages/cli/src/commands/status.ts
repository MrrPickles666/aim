import { existsSync, statSync } from 'fs'
import { join } from 'path'
import chalk from 'chalk'
import {
  findProjectRoot,
  readConfig,
  readAllMemories,
  getAutoDir,
  countTokens,
} from '@aim/core'

export async function cmdStatus(): Promise<void> {
  const projectRoot = findProjectRoot(process.cwd())
  if (!projectRoot) {
    console.error(chalk.red('  ✗ No .ai/ folder found. Run `aim init` first.'))
    process.exit(1)
  }

  const config = readConfig(projectRoot)
  const memories = readAllMemories(projectRoot)
  const autoDir = getAutoDir(projectRoot)

  console.log(chalk.bold.cyan('\n  AIM Status\n'))

  // Config
  console.log(chalk.bold('  Config'))
  console.log(`    Model:        ${chalk.green(config.model)}`)
  console.log(`    Token budget: ${chalk.green(config.tokenBudget)}`)
  console.log(`    Auto-index:   ${config.autoIndex ? chalk.green('on') : chalk.yellow('off')}`)
  console.log()

  // Memories
  const byScope = memories.reduce<Record<string, number>>((acc, m) => {
    acc[m.scope] = (acc[m.scope] ?? 0) + 1
    return acc
  }, {})
  const totalTokens = memories.reduce((sum, m) => sum + m.tokenCount, 0)
  const pinned = memories.filter((m) => m.pinned).length

  console.log(chalk.bold('  Memories'))
  console.log(`    Total:   ${chalk.green(memories.length)} (${chalk.dim(totalTokens + ' tokens')})`)
  console.log(`    Project: ${chalk.green(byScope['project'] ?? 0)}`)
  console.log(`    User:    ${chalk.green(byScope['user'] ?? 0)}`)
  console.log(`    Session: ${chalk.green(byScope['session'] ?? 0)}`)
  console.log(`    Pinned:  ${chalk.green(pinned)}`)
  console.log()

  // Auto-partition staleness
  console.log(chalk.bold('  Auto-partition (.ai/auto/)'))
  const autoFiles = ['index.md', 'recent.md', 'deps.md'] as const
  for (const file of autoFiles) {
    const filePath = join(autoDir, file)
    if (!existsSync(filePath)) {
      console.log(`    ${file}: ${chalk.yellow('missing')} — run \`aim index\``)
    } else {
      const stat = statSync(filePath)
      const ageMs = Date.now() - stat.mtimeMs
      const ageHours = Math.floor(ageMs / (1000 * 60 * 60))
      const ageLabel =
        ageHours < 1
          ? chalk.green('< 1h ago')
          : ageHours < 24
            ? chalk.green(`${ageHours}h ago`)
            : chalk.yellow(`${Math.floor(ageHours / 24)}d ago`)
      console.log(`    ${file}: ${ageLabel}`)
    }
  }

  console.log()
  const budgetUsed = Math.min(totalTokens, config.tokenBudget)
  const pct = Math.round((budgetUsed / config.tokenBudget) * 100)
  const bar = buildBar(pct)
  console.log(chalk.bold('  Context Budget'))
  console.log(`    ${bar} ${budgetUsed}/${config.tokenBudget} tokens (${pct}%)`)
  console.log()
}

function buildBar(pct: number): string {
  const total = 20
  const filled = Math.round((pct / 100) * total)
  const empty = total - filled
  const color = pct > 90 ? chalk.red : pct > 70 ? chalk.yellow : chalk.green
  return color('[' + '█'.repeat(filled) + '░'.repeat(empty) + ']')
}
