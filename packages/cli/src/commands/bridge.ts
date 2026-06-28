import { resolve, basename } from 'path'
import { existsSync } from 'fs'
import chalk from 'chalk'
import ora from 'ora'
import inquirer from 'inquirer'
import {
  exportBridge,
  importBridge,
  findImportableFiles,
  BRIDGE_TARGETS,
} from '@aim/core'
import type { BridgeTarget, ImportableFile } from '@aim/core'

interface BridgeOptions {
  to?: string
  from?: string
  all?: boolean
  dryRun?: boolean
  list?: boolean
}

const VALID_TARGETS: BridgeTarget[] = ['cursor', 'copilot', 'claude', 'agents']

export async function cmdBridge(options: BridgeOptions): Promise<void> {
  const projectRoot = process.cwd()

  // ── aim bridge --list ──────────────────────────────────────────────────────
  if (options.list) {
    await showImportList(projectRoot)
    return
  }

  // ── aim bridge --from <file> ───────────────────────────────────────────────
  if (options.from) {
    const filePath = resolve(projectRoot, options.from)
    if (!existsSync(filePath)) {
      console.error(chalk.red(`  File not found: ${options.from}`))
      process.exit(1)
    }
    await runImport(filePath, projectRoot)
    return
  }

  // ── aim bridge --to <target> ───────────────────────────────────────────────
  if (options.to) {
    const target = options.to as BridgeTarget
    if (!VALID_TARGETS.includes(target)) {
      console.error(chalk.red(`  Unknown target: ${options.to}`))
      console.error(chalk.dim(`  Valid targets: ${VALID_TARGETS.join(', ')}`))
      process.exit(1)
    }
    await runExport(target, projectRoot, { all: options.all ?? false, dryRun: options.dryRun ?? false })
    return
  }

  // ── Interactive mode (no flags) ────────────────────────────────────────────
  await interactiveMode(projectRoot)
}

// ─── Export ───────────────────────────────────────────────────────────────────

async function runExport(
  target: BridgeTarget,
  projectRoot: string,
  opts: { all: boolean; dryRun: boolean }
): Promise<void> {
  const info = BRIDGE_TARGETS[target]
  const spinner = ora(`Exporting to ${info.label}...`).start()

  const result = exportBridge(projectRoot, target, opts)

  if (result.memoriesUsed === 0) {
    spinner.warn(chalk.yellow(`No memories selected for export — add pinned or high-priority memories first`))
    return
  }

  if (opts.dryRun) {
    spinner.info(chalk.cyan(`Dry run — would write ${result.charCount} chars to ${info.relativePath}`))
  } else {
    spinner.succeed(chalk.green(`Exported ${result.memoriesUsed} memories → ${chalk.bold(info.relativePath)}`))
  }

  console.log(chalk.dim(`  Format: ${info.description}`))
  console.log(chalk.dim(`  Size: ${result.charCount} chars`))
  if (!opts.dryRun) {
    console.log()
    console.log(chalk.dim(`  Note: ${info.relativePath} is now managed by AIM.`))
    console.log(chalk.dim(`  Edit .ai/memory/ and re-run \`aim bridge --to ${target}\` to update.`))
  }
}

// ─── Import ───────────────────────────────────────────────────────────────────

async function runImport(filePath: string, projectRoot: string): Promise<void> {
  const name = basename(filePath)
  const spinner = ora(`Importing ${name}...`).start()

  const result = importBridge(filePath, projectRoot)

  if (result.written.length === 0) {
    spinner.warn(chalk.yellow(`Nothing imported — files already exist or content too short`))
    return
  }

  spinner.succeed(chalk.green(`Imported ${result.written.length} memor${result.written.length === 1 ? 'y' : 'ies'} from ${name}`))

  for (const p of result.written) {
    console.log(`  ${chalk.green('+')} ${chalk.white(basename(p))}`)
  }

  console.log()
  console.log(chalk.dim(`  Run \`aim status\` to see your updated memory list`))
  console.log(chalk.dim(`  Run \`aim index\` to rebuild GUIDE.md`))
}

// ─── Interactive mode ─────────────────────────────────────────────────────────

async function interactiveMode(projectRoot: string): Promise<void> {
  console.log(chalk.bold.cyan('\n  AIM — Memory Bridge\n'))

  interface ModeAnswer { mode: string }
  const { mode } = await inquirer.prompt<ModeAnswer>([
    {
      type: 'list',
      name: 'mode',
      message: 'What would you like to do?',
      choices: [
        { name: 'Export memories → AI format file', value: 'export' },
        { name: 'Import AI format file → memories', value: 'import' },
      ],
    },
  ])

  if (mode === 'export') {
    interface TargetAnswer { target: BridgeTarget }
    const { target } = await inquirer.prompt<TargetAnswer>([
      {
        type: 'list',
        name: 'target',
        message: 'Export to which format?',
        choices: VALID_TARGETS.map((t) => ({
          name: `${BRIDGE_TARGETS[t].label} (${BRIDGE_TARGETS[t].relativePath})`,
          value: t,
        })),
      },
    ])

    interface ExportAnswer { all: boolean }
    const { all } = await inquirer.prompt<ExportAnswer>([
      {
        type: 'confirm',
        name: 'all',
        message: 'Include all project memories? (default: pinned + critical/high only)',
        default: false,
      },
    ])

    await runExport(target, projectRoot, { all, dryRun: false })
  } else {
    // Import mode
    const importable = findImportableFiles(projectRoot)

    if (importable.length === 0) {
      console.log(chalk.yellow('  No importable files found (CLAUDE.md, .cursorrules, etc.)'))
      console.log(chalk.dim('  Use `aim bridge --from <file>` to import any file explicitly'))
      return
    }

    interface FileAnswer { file: string }
    const { file } = await inquirer.prompt<FileAnswer>([
      {
        type: 'list',
        name: 'file',
        message: 'Which file would you like to import?',
        choices: importable.map((f: ImportableFile) => ({
          name: `${f.label} (${f.relativePath})${f.alreadyImported ? chalk.dim(' — already imported') : ''}`,
          value: f.path,
          disabled: f.alreadyImported ? 'already imported' : false,
        })),
      },
    ])

    await runImport(file, projectRoot)
  }
}

// ─── Import list display ─────────────────────────────────────────────────────

async function showImportList(projectRoot: string): Promise<void> {
  const files = findImportableFiles(projectRoot)

  console.log(chalk.bold.cyan('\n  AIM — Importable AI Format Files\n'))

  if (files.length === 0) {
    console.log(chalk.dim('  No known AI format files found in this project.'))
    console.log(chalk.dim('  (CLAUDE.md, AGENTS.md, .cursorrules, .github/copilot-instructions.md)'))
    return
  }

  for (const f of files) {
    const status = f.alreadyImported ? chalk.green('✓ imported') : chalk.yellow('• not imported')
    console.log(`  ${status}  ${chalk.white(f.relativePath)}  ${chalk.dim(f.label)}`)
  }

  console.log()
  console.log(chalk.dim(`  Import one: aim bridge --from <file>`))
  console.log(chalk.dim(`  Interactive: aim bridge`))
}
