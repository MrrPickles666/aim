import { resolve } from 'path'
import { existsSync, writeFileSync } from 'fs'
import chalk from 'chalk'
import ora from 'ora'
import inquirer from 'inquirer'
import { scaffoldAimFolder, writeConfig, DEFAULT_CONFIG } from '@aim/core'
import type { AimConfig } from '@aim/core'

interface InitOptions {
  hook?: boolean
}

export async function cmdInit(options: InitOptions): Promise<void> {
  const projectRoot = process.cwd()
  const aimDir = resolve(projectRoot, '.ai')

  if (existsSync(aimDir)) {
    console.log(chalk.yellow('⚠  .ai/ folder already exists. Skipping init.'))
    console.log(chalk.dim('  Run `aim index` to rebuild. Run `aim scan` to import project docs.'))
    return
  }

  console.log(chalk.bold.cyan('\n  AIM — AI Memory\n'))
  console.log('  Scaffolding .ai/ in: ' + chalk.dim(projectRoot))
  console.log()

  const { commitAuto } = await inquirer.prompt<{ commitAuto: boolean }>([
    {
      type: 'confirm',
      name: 'commitAuto',
      message: 'Commit .ai/auto/ to git? (team-friendly, adds to diffs)',
      default: false,
    },
  ])

  const spinner = ora('Creating .ai/ folder...').start()

  const config: AimConfig = {
    ...DEFAULT_CONFIG,
    commitAutoPartition: commitAuto,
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
  console.log(chalk.dim('  3. Run `aim index` to build the auto-partition and GUIDE.md'))
  console.log(chalk.dim('  4. Run `aim scan` to import existing project docs as memories'))
  console.log()
}

function installGitHook(projectRoot: string): void {
  const hookPath = resolve(projectRoot, '.git', 'hooks', 'post-commit')
  const hookContent = `#!/bin/sh\n# AIM: update session continuity on every commit\naim index --recent\n`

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
