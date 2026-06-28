import chalk from 'chalk'
import ora from 'ora'
import inquirer from 'inquirer'
import { relative } from 'path'
import { findProjectRoot, scanProjectDocs, importSuggestion } from '@aim/core'
import type { ImportSuggestion } from '@aim/core'

export async function cmdScan(): Promise<void> {
  const projectRoot = findProjectRoot(process.cwd())
  if (!projectRoot) {
    console.error(chalk.red('  ✗ No .ai/ folder found. Run `aim init` first.'))
    process.exit(1)
  }

  console.log(chalk.bold.cyan('\n  AIM — Scan Project Docs\n'))

  const spinner = ora('Scanning for importable docs...').start()
  const suggestions = await scanProjectDocs(projectRoot)
  spinner.stop()

  if (suggestions.length === 0) {
    console.log(chalk.dim('  No importable docs found (README.md, CONTRIBUTING.md, docs/, .cursorrules, etc.)'))
    console.log(chalk.dim('  Add your project docs and run `aim scan` again.\n'))
    return
  }

  console.log(`  Found ${chalk.bold(suggestions.length)} importable file${suggestions.length > 1 ? 's' : ''}:\n`)

  const { selected } = await inquirer.prompt<{ selected: ImportSuggestion[] }>([
    {
      type: 'checkbox',
      name: 'selected',
      message: 'Select files to import as AIM memories:',
      choices: suggestions.map((s: ImportSuggestion) => ({
        name: `${relative(projectRoot, s.sourcePath)} → .ai/memory/${s.name}.md  [${s.priority}]`,
        value: s,
        checked: true,
      })),
    },
  ])

  if (selected.length === 0) {
    console.log(chalk.dim('\n  Nothing imported.\n'))
    return
  }

  const importSpinner = ora(`Importing ${selected.length} file${selected.length > 1 ? 's' : ''}...`).start()
  const written: string[] = []

  for (const suggestion of selected) {
    const path = await importSuggestion(suggestion, projectRoot)
    written.push(path)
  }

  importSpinner.succeed(chalk.green(`Imported ${written.length} memories`))
  console.log()
  for (const p of written) {
    console.log(chalk.dim(`  ✓ ${relative(projectRoot, p)}`))
  }
  console.log()
  console.log(chalk.dim('  Run `aim index` to rebuild GUIDE.md with the new memories.\n'))
}
