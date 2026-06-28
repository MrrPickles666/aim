import { resolve } from 'path'
import { existsSync, writeFileSync, mkdirSync } from 'fs'
import chalk from 'chalk'
import ora from 'ora'
import inquirer from 'inquirer'
import {
  scaffoldAimFolder,
  writeConfig,
  DEFAULT_CONFIG,
  discoverContext,
  generateProjectMemory,
  generateConventionsMemory,
  buildAutoPartition,
} from '@aim/core'
import type { AimConfig, CandidateFile } from '@aim/core'

interface InitOptions {
  hook?: boolean
}

export async function cmdInit(options: InitOptions): Promise<void> {
  const projectRoot = process.cwd()
  const aimDir = resolve(projectRoot, '.ai')

  console.log(chalk.bold.cyan('\n  AIM — AI Memory\n'))

  // ── Discovery phase ────────────────────────────────────────────────────────
  const spinner = ora('Scanning project for existing context...').start()
  const discovery = await discoverContext(projectRoot)
  spinner.stop()

  // ── Path A: .ai/ already exists ───────────────────────────────────────────
  if (discovery.hasAimFolder) {
    const memCount = discovery.aimMemories.length
    console.log(chalk.green(`  ✓ Found existing .ai/ with ${memCount} memor${memCount === 1 ? 'y' : 'ies'}`))

    if (discovery.candidates.length > 0) {
      console.log(chalk.dim(`  ${discovery.candidates.length} importable file(s) found — run \`aim scan\` to review`))
    }

    console.log()
    console.log(chalk.bold('  Next steps:'))
    console.log(chalk.dim('  • Run `aim index` to rebuild GUIDE.md'))
    console.log(chalk.dim('  • Run `aim scan` to import project docs'))
    console.log(chalk.dim('  • Run `aim analyze` to check memory health'))
    console.log()
    return
  }

  // ── Show what was discovered ───────────────────────────────────────────────
  const ctx = discovery.projectContext
  const stackParts: string[] = []
  if (ctx.language !== 'other') stackParts.push(chalk.cyan(ctx.language))
  if (ctx.frameworks.length > 0) stackParts.push(chalk.cyan(ctx.frameworks.join(', ')))
  if (ctx.isMonorepo) stackParts.push(chalk.dim('monorepo'))
  if (ctx.testFramework) stackParts.push(chalk.dim(ctx.testFramework))

  console.log('  Scaffolding .ai/ in: ' + chalk.dim(projectRoot))
  if (stackParts.length > 0) {
    console.log('  Detected: ' + stackParts.join(' · '))
  }

  // ── Show importable candidates ─────────────────────────────────────────────
  const topCandidates = discovery.candidates.slice(0, 5)
  if (topCandidates.length > 0) {
    console.log()
    console.log(chalk.bold('  Found importable context files:'))
    for (const c of topCandidates) {
      const score = Math.round(c.relevanceScore * 100)
      console.log(`    ${chalk.green('+')} ${chalk.white(c.relativePath)} ${chalk.dim(`[${score}% relevant]`)}`)
    }
    if (discovery.candidates.length > 5) {
      console.log(chalk.dim(`    ...and ${discovery.candidates.length - 5} more (run \`aim scan\` to see all)`))
    }
  }

  console.log()

  // ── Prompts ────────────────────────────────────────────────────────────────
  interface Answers {
    importCandidates: boolean
    commitAuto: boolean
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const prompts: any[] = []

  if (topCandidates.length > 0) {
    prompts.push({
      type: 'confirm',
      name: 'importCandidates',
      message: `Import detected context files as memories now?`,
      default: true,
    })
  }

  prompts.push({
    type: 'confirm',
    name: 'commitAuto',
    message: 'Commit .ai/auto/ to git? (team-friendly, adds to diffs)',
    default: false,
  })

  const answers = await inquirer.prompt<Answers>(prompts)

  // ── Scaffold ───────────────────────────────────────────────────────────────
  const scaffoldSpinner = ora('Creating .ai/ folder...').start()

  const config: AimConfig = {
    ...DEFAULT_CONFIG,
    commitAutoPartition: answers.commitAuto ?? false,
  }

  // Generate content from detected project info
  const projectContent = generateProjectMemory(ctx)
  const conventionsContent = generateConventionsMemory(ctx)

  const written = scaffoldAimFolder(projectRoot, { projectContent, conventionsContent })
  writeConfig(projectRoot, config)

  // Import selected candidate files
  if ((answers as Record<string, unknown>)['importCandidates'] === true) {
    mkdirSync(resolve(aimDir, 'memory'), { recursive: true })
    const imported = await importCandidates(topCandidates, aimDir)
    written.push(...imported)
  }

  scaffoldSpinner.succeed(chalk.green(`Created ${written.length} files`))

  // Run initial index to create GUIDE.md
  const indexSpinner = ora('Building GUIDE.md...').start()
  try {
    await buildAutoPartition(projectRoot, config)
    indexSpinner.succeed(chalk.green('GUIDE.md created'))
  } catch {
    indexSpinner.warn(chalk.yellow('GUIDE.md skipped (run `aim index` manually)'))
  }

  if (options.hook) {
    installGitHook(projectRoot)
  }

  console.log()
  console.log(chalk.bold('  Next steps:'))
  console.log(chalk.dim('  1. Review .ai/memory/project.md — AI pre-filled it from your project'))
  console.log(chalk.dim('  2. Review .ai/memory/conventions.md — check detected conventions'))
  console.log(chalk.dim('  3. Run `aim scan` to import more project docs'))
  console.log(chalk.dim('  4. Copy .ai/GUIDE.md into any AI session to give instant context'))
  console.log()
}

async function importCandidates(candidates: CandidateFile[], aimDir: string): Promise<string[]> {
  const written: string[] = []
  for (const c of candidates) {
    try {
      const { readFileSync } = await import('fs')
      const { join } = await import('path')
      const raw = readFileSync(c.path, 'utf-8')
      const timestamp = new Date().toISOString()
      const content = [
        '---',
        `title: ${c.name}`,
        `scope: ${c.estimatedScope}`,
        `priority: ${c.estimatedPriority}`,
        `tags: [${c.estimatedTags.join(', ')}]`,
        `pinned: false`,
        `updated: "${timestamp}"`,
        `# imported from: ${c.relativePath}`,
        '---',
        '',
        raw,
      ].join('\n')
      const destPath = join(aimDir, 'memory', `${c.name}.md`)
      if (!existsSync(destPath)) {
        writeFileSync(destPath, content, 'utf-8')
        written.push(destPath)
      }
    } catch {
      // Skip files we can't read
    }
  }
  return written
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

