import { Command } from 'commander'
import { cmdInit } from './commands/init.js'
import { cmdIndex } from './commands/index-cmd.js'
import { cmdContext } from './commands/context.js'
import { cmdAdd } from './commands/add.js'
import { cmdStatus } from './commands/status.js'

const program = new Command()

program
  .name('aim')
  .description('AIM — AI Memory. Universal AI context & memory management.')
  .version('0.1.0')

program
  .command('init')
  .description('Scaffold a .ai/ folder in the current project')
  .option('--hook', 'Install git post-commit hook for auto-indexing')
  .action(cmdInit)

program
  .command('index')
  .description('Rebuild the .ai/auto/ partition (file index, recent commits, deps)')
  .option('--recent', 'Only update recent.md (fast, used in git hooks)')
  .action(cmdIndex)

program
  .command('context')
  .description('Output the optimized context string for injection into any AI model')
  .option('--model <model>', 'Target model: claude-3-7-sonnet | claude-3-5-sonnet | gpt-4o | gpt-4o-mini')
  .option('--budget <tokens>', 'Token budget', (v) => parseInt(v, 10))
  .option('--query <text>', 'Free-text query to boost relevant memories')
  .option('--file <path>', 'Active file path for proximity scoring')
  .option('--tags <tags>', 'Comma-separated context tags')
  .action(cmdContext)

program
  .command('add <text>')
  .description('Quick-add a memory note')
  .option('--name <name>', 'Memory file name (defaults to auto-generated)')
  .option('--scope <scope>', 'Scope: project | session | user', 'project')
  .option('--priority <priority>', 'Priority: critical | high | normal | low', 'normal')
  .option('--tags <tags>', 'Comma-separated tags')
  .option('--pin', 'Pin this memory (always include in context)')
  .action(cmdAdd)

program
  .command('status')
  .description('Show memory health, token usage, and auto-partition staleness')
  .action(cmdStatus)

program.parse()
