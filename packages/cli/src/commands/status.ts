import { existsSync, statSync } from 'fs'
import { join } from 'path'
import chalk from 'chalk'
import {
  findProjectRoot,
  readConfig,
  readAllMemories,
  getAutoDir,
  analyzeMemories,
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
  const analysis = analyzeMemories(memories)

  console.log(chalk.bold.cyan('\n  AIM Status\n'))

  // Config
  console.log(chalk.bold('  Config'))
  console.log(`    Auto-index:   ${config.autoIndex ? chalk.green('on') : chalk.yellow('off')}`)
  if (config.sizeBudget) {
    console.log(`    Size budget:  ${chalk.green(config.sizeBudget + ' chars')}`)
  }
  console.log()

  // Memories
  const byScope = memories.reduce<Record<string, number>>((acc, m) => {
    acc[m.scope] = (acc[m.scope] ?? 0) + 1
    return acc
  }, {})
  const totalChars = memories.reduce((sum, m) => sum + m.charCount, 0)
  const pinned = memories.filter((m) => m.pinned).length

  console.log(chalk.bold('  Memories'))
  console.log(`    Total:   ${chalk.green(memories.length)} (~${chalk.dim(totalChars + ' chars')})`)
  console.log(`    Project: ${chalk.green(byScope['project'] ?? 0)}`)
  console.log(`    User:    ${chalk.green(byScope['user'] ?? 0)}`)
  console.log(`    Session: ${chalk.green(byScope['session'] ?? 0)}`)
  console.log(`    Pinned:  ${chalk.green(pinned)}`)
  console.log()

  // Auto-partition staleness
  console.log(chalk.bold('  Auto-partition (.ai/auto/)'))
  for (const file of ['index.md', 'recent.md', 'deps.md', '../GUIDE.md'] as const) {
    const filePath = join(autoDir, file)
    if (!existsSync(filePath)) {
      const label = file === '../GUIDE.md' ? 'GUIDE.md' : file
      console.log(`    ${label}: ${chalk.yellow('missing')} — run \`aim index\``)
    } else {
      const label = file === '../GUIDE.md' ? 'GUIDE.md' : file
      const stat = statSync(filePath)
      const ageMs = Date.now() - stat.mtimeMs
      const ageHours = Math.floor(ageMs / (1000 * 60 * 60))
      const ageLabel =
        ageHours < 1 ? chalk.green('< 1h ago')
        : ageHours < 24 ? chalk.green(`${ageHours}h ago`)
        : chalk.yellow(`${Math.floor(ageHours / 24)}d ago`)
      console.log(`    ${label}: ${ageLabel}`)
    }
  }
  console.log()

  // Health
  const healthBar = buildHealthBar(analysis.score)
  const issueColor = analysis.score >= 80 ? chalk.green : analysis.score >= 60 ? chalk.yellow : chalk.red
  console.log(chalk.bold('  Memory Health'))
  console.log(`    ${healthBar} ${issueColor(analysis.score + '/100')}`)
  if (analysis.issues.length > 0) {
    const errors   = analysis.issues.filter((i: { severity: string }) => i.severity === 'error').length
    const warnings = analysis.issues.filter((i: { severity: string }) => i.severity === 'warning').length
    const infos    = analysis.issues.filter((i: { severity: string }) => i.severity === 'info').length
    if (errors)   console.log(`    ${chalk.red(`✗ ${errors} error${errors > 1 ? 's' : ''}`)}`)
    if (warnings) console.log(`    ${chalk.yellow(`⚠ ${warnings} warning${warnings > 1 ? 's' : ''}`)}`)
    if (infos)    console.log(`    ${chalk.dim(`ℹ ${infos} info`)}`)
    console.log(chalk.dim('    Run `aim analyze` for details.'))
  } else {
    console.log(chalk.green('    ✓ No issues detected'))
  }
  console.log()
}

function buildHealthBar(score: number): string {
  const total = 20
  const filled = Math.round((score / 100) * total)
  const empty = total - filled
  const color = score < 60 ? chalk.red : score < 80 ? chalk.yellow : chalk.green
  return color('[' + '█'.repeat(filled) + '░'.repeat(empty) + ']')
}
