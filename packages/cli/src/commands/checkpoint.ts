import chalk from 'chalk'
import ora from 'ora'
import { findProjectRoot, writeMemory, writeGuide, readAllMemories } from '@aim/core'
import { simpleGit } from 'simple-git'

interface CheckpointOptions {
  scope?: 'session' | 'project'
}

export async function cmdCheckpoint(message: string | undefined, options: CheckpointOptions): Promise<void> {
  const projectRoot = findProjectRoot(process.cwd())
  if (!projectRoot) {
    console.error(chalk.red('  ✗ No .ai/ folder found. Run `aim init` first.'))
    process.exit(1)
  }

  // Build content: message + git status summary
  const lines: string[] = []

  if (message) {
    lines.push(`## Summary\n\n${message}\n`)
  }

  // Append uncommitted changes from git
  try {
    const git = simpleGit(projectRoot)
    const status = await git.status()
    if (status.files.length > 0) {
      lines.push('## Uncommitted Changes\n')
      for (const f of status.files.slice(0, 20)) {
        lines.push(`- \`${f.path}\` (${f.working_dir || f.index})`)
      }
      if (status.files.length > 20) {
        lines.push(`- _...and ${status.files.length - 20} more_`)
      }
      lines.push('')
    }
  } catch {
    // Not a git repo or git unavailable — skip
  }

  lines.push('## Next Steps\n\n<!-- What needs to happen in the next session? -->\n')

  const content = lines.join('\n')
  const scope = options.scope ?? 'session'

  // Name the checkpoint with date-time slug
  const now = new Date()
  const dateSlug = now.toISOString().slice(0, 16).replace('T', '-').replace(':', '-')
  const msgSlug = message
    ? message.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30).replace(/-$/, '')
    : 'checkpoint'
  const name = `${dateSlug}-${msgSlug}`

  const spinner = ora('Saving checkpoint...').start()

  writeMemory(projectRoot, name, content, {
    scope,
    priority: 'high',
    tags: ['checkpoint', 'session'],
    title: message ?? 'Checkpoint',
  })

  // Refresh GUIDE.md
  const memories = readAllMemories(projectRoot)
  await writeGuide(projectRoot, memories)

  spinner.succeed(chalk.green(`Checkpoint saved: .ai/${scope === 'session' ? 'sessions' : 'memory'}/${name}.md`))
  console.log(chalk.dim('\n  GUIDE.md refreshed — next AI session will see this checkpoint.\n'))
}
