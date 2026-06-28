import chalk from 'chalk'
import { findProjectRoot, readAllMemories, analyzeMemories } from '@aim/core'
import type { MemoryIssue } from '@aim/core'

export async function cmdAnalyze(): Promise<void> {
  const projectRoot = findProjectRoot(process.cwd())
  if (!projectRoot) {
    console.error(chalk.red('  ✗ No .ai/ folder found. Run `aim init` first.'))
    process.exit(1)
  }

  const memories = readAllMemories(projectRoot)
  const result = analyzeMemories(memories)

  console.log(chalk.bold.cyan('\n  AIM Memory Analysis\n'))
  console.log(`  Analyzed ${chalk.bold(result.total)} memories  ·  Health: ${healthLabel(result.score)}\n`)

  if (result.issues.length === 0) {
    console.log(chalk.green('  ✓ No issues found — memories are healthy!\n'))
    return
  }

  // Group by severity
  const errors   = result.issues.filter((i: { severity: string }) => i.severity === 'error')
  const warnings = result.issues.filter((i: { severity: string }) => i.severity === 'warning')
  const infos    = result.issues.filter((i: { severity: string }) => i.severity === 'info')

  if (errors.length > 0) {
    console.log(chalk.bold.red(`  Errors (${errors.length})`))
    for (const issue of errors) printIssue(issue)
    console.log()
  }

  if (warnings.length > 0) {
    console.log(chalk.bold.yellow(`  Warnings (${warnings.length})`))
    for (const issue of warnings) printIssue(issue)
    console.log()
  }

  if (infos.length > 0) {
    console.log(chalk.bold.dim(`  Info (${infos.length})`))
    for (const issue of infos) printIssue(issue)
    console.log()
  }

  // Exit 1 if any errors (useful in CI)
  if (errors.length > 0) {
    process.exit(1)
  }
}

function printIssue(issue: MemoryIssue): void {
  const icon = issue.severity === 'error' ? chalk.red('✗')
    : issue.severity === 'warning' ? chalk.yellow('⚠')
    : chalk.dim('ℹ')
  console.log(`  ${icon}  [${issue.type}] ${issue.message}`)
  if (issue.suggestion) {
    console.log(chalk.dim(`       → ${issue.suggestion}`))
  }
}

function healthLabel(score: number): string {
  if (score >= 90) return chalk.green(`${score}/100 ✓`)
  if (score >= 70) return chalk.yellow(`${score}/100 ⚠`)
  return chalk.red(`${score}/100 ✗`)
}
