import { resolve } from 'path'
import chalk from 'chalk'
import ora from 'ora'
import { findProjectRoot, readConfig, buildAutoPartition, buildRecentOnly } from '@aim/core'

interface IndexOptions {
  recent?: boolean
}

export async function cmdIndex(options: IndexOptions): Promise<void> {
  const projectRoot = findProjectRoot(process.cwd())
  if (!projectRoot) {
    console.error(chalk.red('  ✗ No .ai/ folder found. Run `aim init` first.'))
    process.exit(1)
  }

  const config = readConfig(projectRoot)
  const label = options.recent ? 'Updating recent commits...' : 'Building auto-partition...'
  const spinner = ora(label).start()

  try {
    if (options.recent) {
      const file = await buildRecentOnly(projectRoot, config)
      spinner.succeed(chalk.green(`Updated ${resolve(file)}`))
    } else {
      const files = await buildAutoPartition(projectRoot, config)
      spinner.succeed(chalk.green(`Rebuilt ${files.length} files in .ai/auto/`))
      for (const f of files) {
        console.log(chalk.dim(`  ${f}`))
      }
    }
  } catch (err) {
    spinner.fail(chalk.red('Failed to build auto-partition'))
    console.error(err)
    process.exit(1)
  }
}
