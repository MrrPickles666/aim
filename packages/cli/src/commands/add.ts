import { resolve } from 'path'
import chalk from 'chalk'
import { findProjectRoot, writeMemory } from '@aim/core'
import type { MemoryScope } from '@aim/core'

interface AddOptions {
  name?: string
  scope?: string
  priority?: string
  tags?: string
  pin?: boolean
}

export async function cmdAdd(text: string, options: AddOptions): Promise<void> {
  const projectRoot = findProjectRoot(process.cwd())
  if (!projectRoot) {
    console.error(chalk.red('  ✗ No .ai/ folder found. Run `aim init` first.'))
    process.exit(1)
  }

  const scope = (options.scope ?? 'project') as MemoryScope
  const tags = options.tags ? options.tags.split(',').map((t) => t.trim()) : []
  const name = options.name ?? `note-${Date.now()}`
  const priority = options.priority ?? 'normal'

  if (!['project', 'user', 'session'].includes(scope)) {
    console.error(chalk.red(`  ✗ Invalid scope "${scope}". Use: project | user | session`))
    process.exit(1)
  }

  const filePath = writeMemory(projectRoot, name, text, {
    scope,
    priority: priority as 'critical' | 'high' | 'normal' | 'low',
    tags,
    pinned: options.pin ?? false,
  })

  console.log(chalk.green(`  ✓ Memory saved: ${resolve(filePath)}`))
  console.log(chalk.dim(`    scope: ${scope}  priority: ${priority}${tags.length ? `  tags: ${tags.join(', ')}` : ''}`))
}
