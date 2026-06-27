import * as vscode from 'vscode'
import { MemoryPanelProvider } from './providers/MemoryPanelProvider.js'
import { ContextPreviewProvider } from './providers/ContextPreviewProvider.js'
import { StatusBarManager } from './providers/StatusBarManager.js'
import { registerCommands } from './commands/index.js'
import { FileWatcher } from './providers/FileWatcher.js'
import { findProjectRoot, readConfig } from '@aim/core'

export function activate(context: vscode.ExtensionContext): void {
  const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath
  if (!workspaceRoot) return

  const projectRoot = findProjectRoot(workspaceRoot) ?? workspaceRoot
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
