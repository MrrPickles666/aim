import { Command } from 'commander'
import { cmdInit } from './commands/init.js'
import { cmdIndex } from './commands/index-cmd.js'
import { cmdContext } from './commands/context.js'
import { cmdAdd } from './commands/add.js'
import { cmdStatus } from './commands/status.js'
import { cmdAnalyze } from './commands/analyze.js'
import { cmdScan } from './commands/scan.js'
import { cmdCheckpoint } from './commands/checkpoint.js'
import { cmdBridge } from './commands/bridge.js'

const program = new Command()

program
  .name('aim')
  .description('AIM — AI Memory. Universal memory organization for any AI.')
  .version('0.1.0')

program
  .command('init')
  .description('Scaffold a .ai/ folder in the current project')
  .option('--hook', 'Install git post-commit hook for auto-indexing')
  .action(cmdInit)

program
  .command('index')
  .description('Rebuild .ai/auto/ partition and GUIDE.md')
  .option('--recent', 'Only update recent.md and GUIDE.md (fast, for git hooks)')
  .action(cmdIndex)

program
  .command('context')
  .description('Output ranked memory context (pipe-friendly)')
  .option('--query <text>', 'Free-text query to boost relevant memories')
  .option('--file <path>', 'Active file path for proximity scoring')
  .option('--tags <tags>', 'Comma-separated context tags')
  .action(cmdContext)

program
  .command('add <text>')
  .description('Quick-add a memory note')
  .option('--name <name>', 'Memory file name (auto-generated if omitted)')
  .option('--scope <scope>', 'Scope: project | session | user', 'project')
  .option('--priority <priority>', 'Priority: critical | high | normal | low', 'normal')
  .option('--tags <tags>', 'Comma-separated tags')
  .option('--pin', 'Pin this memory (always include in context)')
  .action(cmdAdd)

program
  .command('status')
  .description('Show memory health, sizes, and auto-partition staleness')
  .action(cmdStatus)

program
  .command('analyze')
  .description('Analyze memory health — detect duplicates, stale, verbose, orphan, conflicts')
  .action(cmdAnalyze)

program
  .command('scan')
  .description('Scan project docs (README, CONTRIBUTING, .cursorrules…) and import as memories')
  .action(cmdScan)

program
  .command('checkpoint [message]')
  .description('Save current work state as a session memory for next-session continuity')
  .option('--scope <scope>', 'Save as session or project memory', 'session')
  .action(cmdCheckpoint)

program
  .command('bridge')
  .description('Convert between AIM memories and other AI format files (CLAUDE.md, .cursorrules, copilot-instructions…)')
  .option('--to <target>', 'Export memories to target format: cursor | copilot | claude | agents')
  .option('--from <file>', 'Import a file into AIM memories')
  .option('--all', 'Export all project memories (default: pinned + high priority only)')
  .option('--dry-run', 'Show what would be written without writing')
  .option('--list', 'List importable AI format files found in this project')
  .action(cmdBridge)

program.parse()
