import { resolve } from 'path'
import { existsSync, writeFileSync } from 'fs'
import chalk from 'chalk'
import ora from 'ora'
import inquirer from 'inquirer'
import { scaffoldAimFolder, writeConfig, DEFAULT_CONFIG } from '@aim/core'
import type { AimConfig, ModelId } from '@aim/core'

interface InitOptions {
  hook?: boolean
}

export async function cmdInit(options: InitOptions): Promise<void> {
  const projectRoot = process.cwd()
  const aimDir = resolve(projectRoot, '.ai')

  if (existsSync(aimDir)) {
    console.log(chalk.yellow('⚠  .ai/ folder already exists. Skipping init.'))
    console.log(chalk.dim('  Run `aim index` to rebuild the auto-partition.'))
    return
  }

  console.log(chalk.bold.cyan('\n  AIM — AI Memory\n'))
  console.log('  Scaffolding .ai/ in: ' + chalk.dim(projectRoot))
  console.log()

  // 3-question setup
  const answers = await inquirer.prompt<{
    model: ModelId
    budget: number
    commitAuto: boolean
  }>([
    {
      type: 'list',
      name: 'model',
      message: 'Primary AI model:',
      choices: [
        { name: 'Claude 3.7 Sonnet (recommended)', value: 'claude-3-7-sonnet' },
        { name: 'Claude 3.5 Sonnet', value: 'claude-3-5-sonnet' },
        { name: 'GPT-4o', value: 'gpt-4o' },
        { name: 'GPT-4o Mini', value: 'gpt-4o-mini' },
      ],
      default: 'claude-3-7-sonnet',
    },
    {
      type: 'number',
      name: 'budget',
      message: 'Context token budget:',
      default: 8000,
    },
    {
      type: 'confirm',
      name: 'commitAuto',
      message: 'Commit .ai/auto/ to git? (team-friendly, but adds noise to diffs)',
      default: false,
    },
  ])

  const spinner = ora('Creating .ai/ folder...').start()

  const config: AimConfig = {
    ...DEFAULT_CONFIG,
    model: answers.model,
    tokenBudget: answers.budget,
    commitAutoPartition: answers.commitAuto,
  }

  const written = scaffoldAimFolder(projectRoot)
  writeConfig(projectRoot, config)
  spinner.succeed(chalk.green(`Created ${written.length} files`))

  if (options.hook) {
    installGitHook(projectRoot)
  }

  console.log()
  console.log(chalk.bold('  Next steps:'))
  console.log(chalk.dim('  1. Edit .ai/memory/project.md — describe your project'))
  console.log(chalk.dim('  2. Edit .ai/memory/conventions.md — add coding conventions'))
  console.log(chalk.dim('  3. Run `aim index` to build the auto-partition'))
  console.log(chalk.dim('  4. Install the AIM VS Code extension to auto-inject context'))
  console.log()
}

function installGitHook(projectRoot: string): void {
  const hookPath = resolve(projectRoot, '.git', 'hooks', 'post-commit')
  const hookContent = `#!/bin/sh\n# AIM: update recent commits on every commit\naim index --recent\n`

  if (!existsSync(resolve(projectRoot, '.git'))) {
    console.log(chalk.yellow('  No .git directory found — skipping hook install.'))
    return
  }

  try {
    writeFileSync(hookPath, hookContent, { mode: 0o755, encoding: 'utf-8' })
    console.log(chalk.green('  ✓ Git post-commit hook installed'))
  } catch {
    console.log(chalk.yellow('  Could not install git hook — install manually:'))
    console.log(chalk.dim(`  echo '${hookContent.trim()}' > .git/hooks/post-commit && chmod +x .git/hooks/post-commit`))
  }
}
