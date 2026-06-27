import * as vscode from 'vscode'
import { readdirSync, existsSync } from 'fs'
import { join } from 'path'
import { MemoryPanelProvider } from './providers/MemoryPanelProvider.js'
import { ContextPreviewProvider } from './providers/ContextPreviewProvider.js'
import { StatusBarManager } from './providers/StatusBarManager.js'
import { registerCommands } from './commands/index.js'
import { FileWatcher } from './providers/FileWatcher.js'
import { findProjectRoot, readConfig } from '@aim/core'

/**
 * Find the AIM project root from the VS Code workspace.
 * Checks: each workspace folder directly, then one level of subdirectories.
 * This handles the common case where VS Code opens a parent folder (e.g. via
 * a .code-workspace file) and the actual project with .ai/ is a subfolder.
 */
function findAimRoot(folders: readonly vscode.WorkspaceFolder[]): string | null {
  for (const folder of folders) {
    const root = folder.uri.fsPath
    // Direct match
    const direct = findProjectRoot(root)
    if (direct && existsSync(join(direct, '.ai'))) return direct
    // Scan one level of subdirectories
    try {
      for (const entry of readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
        const sub = join(root, entry.name)
        if (existsSync(join(sub, '.ai'))) return sub
      }
    } catch { /* ignore unreadable dirs */ }
  }
  return null
}

export function activate(context: vscode.ExtensionContext): void {
  const folders = vscode.workspace.workspaceFolders
  if (!folders?.length) return

  const projectRoot =
    findAimRoot(folders) ?? folders[0]!.uri.fsPath
  const config = readConfig(projectRoot)

  // ── Providers ────────────────────────────────────────────────────────────────
  const memoryPanel = new MemoryPanelProvider(projectRoot)
  const contextPreview = new ContextPreviewProvider(context, projectRoot)
  const statusBar = new StatusBarManager(projectRoot)
  const fileWatcher = new FileWatcher(projectRoot, config, () => {
    memoryPanel.refresh()
    contextPreview.refresh()
    statusBar.refresh()
  })

  // ── Register tree view ────────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.window.registerTreeDataProvider('aim.memoryPanel', memoryPanel),
    vscode.window.registerWebviewViewProvider('aim.contextPreview', contextPreview),
  )

  // ── Commands ──────────────────────────────────────────────────────────────────
  registerCommands(context, { projectRoot, memoryPanel, contextPreview, statusBar })

  // ── File watcher ──────────────────────────────────────────────────────────────
  fileWatcher.start()
  context.subscriptions.push({ dispose: () => fileWatcher.stop() })

  // ── Status bar ────────────────────────────────────────────────────────────────
  statusBar.start()
  context.subscriptions.push(statusBar)

  // ── Update context preview on active editor change ────────────────────────────
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (editor) {
        contextPreview.setActiveFile(editor.document.uri.fsPath)
      }
    }),
  )
}

export function deactivate(): void {
  // cleanup handled via disposables
}
