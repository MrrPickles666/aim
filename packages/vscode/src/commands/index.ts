import * as vscode from 'vscode'
import type { MemoryPanelProvider } from '../providers/MemoryPanelProvider.js'
import type { ContextPreviewProvider } from '../providers/ContextPreviewProvider.js'
import type { StatusBarManager } from '../providers/StatusBarManager.js'
import {
  writeMemory,
  scaffoldAimFolder,
  buildAutoPartition,
  readConfig,
  readAllMemories,
  rankMemories,
  formatMemoryBlock,
  summarizeMemories,
  analyzeMemories,
} from '@aim/core'

interface CommandDeps {
  projectRoot: string
  memoryPanel: MemoryPanelProvider
  contextPreview: ContextPreviewProvider
  statusBar: StatusBarManager
}

export function registerCommands(
  context: vscode.ExtensionContext,
  deps: CommandDeps,
): void {
  const { projectRoot, memoryPanel, contextPreview, statusBar } = deps

  // ── aim.quickAdd ──────────────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('aim.quickAdd', async () => {
      const editor = vscode.window.activeTextEditor
      const selection = editor?.document.getText(editor.selection) ?? ''

      const text = await vscode.window.showInputBox({
        prompt: 'What should AIM remember?',
        value: selection,
        placeHolder: 'e.g. Auth uses JWT stored in httpOnly cookies',
      })
      if (!text) return

      const scope = await vscode.window.showQuickPick(['project', 'session', 'user'], {
        placeHolder: 'Memory scope',
      })
      if (!scope) return

      const tagsInput = await vscode.window.showInputBox({
        prompt: 'Tags (comma-separated, optional)',
        placeHolder: 'e.g. auth, api',
      })

      const tags = tagsInput ? tagsInput.split(',').map((t) => t.trim()).filter(Boolean) : []
      const name = `note-${Date.now()}`

      writeMemory(projectRoot, name, text, {
        scope: scope as 'project' | 'user' | 'session',
        tags,
      })

      memoryPanel.refresh()
      statusBar.refresh()
      vscode.window.showInformationMessage(`AIM: Memory saved (${scope})`)
    }),
  )

  // ── aim.rebuildIndex ──────────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('aim.rebuildIndex', async () => {
      const config = readConfig(projectRoot)
      await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: 'AIM: Rebuilding index...' },
        async () => {
          await buildAutoPartition(projectRoot, config)
          memoryPanel.refresh()
          contextPreview.refresh()
          statusBar.refresh()
        },
      )
      vscode.window.showInformationMessage('AIM: Index rebuilt + GUIDE.md refreshed')
    }),
  )

  // ── aim.showStatus ────────────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('aim.showStatus', () => {
      const memories = readAllMemories(projectRoot)
      const ranked = rankMemories(memories)
      const result = formatMemoryBlock(ranked)
      const summary = summarizeMemories(result)

      const panel = vscode.window.createWebviewPanel(
        'aimStatus',
        'AIM Memory Status',
        vscode.ViewColumn.Beside,
        { enableScripts: false },
      )
      panel.webview.html = `<!DOCTYPE html><html><body><pre style="font-family:monospace;white-space:pre-wrap;padding:16px">${esc(summary)}</pre></body></html>`
    }),
  )

  // ── aim.openMemory ────────────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('aim.openMemory', async (filePath: string) => {
      const uri = vscode.Uri.file(filePath)
      await vscode.window.showTextDocument(uri)
    }),
  )

  // ── aim.init ──────────────────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('aim.init', async () => {
      const written = scaffoldAimFolder(projectRoot)
      if (written.length === 0) {
        vscode.window.showInformationMessage('AIM: .ai/ folder already initialized')
      } else {
        vscode.window.showInformationMessage(`AIM: Initialized ${written.length} files`)
        memoryPanel.refresh()
      }
    }),
  )

  // ── aim.refreshMemoryPanel ────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('aim.refreshMemoryPanel', () => {
      memoryPanel.refresh()
      contextPreview.refresh()
      statusBar.refresh()
    }),
  )

  // ── aim.analyzeMemories ───────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('aim.analyzeMemories', () => {
      const memories = readAllMemories(projectRoot)
      const analysis = analyzeMemories(memories)
      const lines = [`Memory Health: ${analysis.score}/100`, `Total: ${analysis.total}`, '']
      for (const issue of analysis.issues) {
        const icon = issue.severity === 'error' ? '✗' : issue.severity === 'warning' ? '⚠' : 'ℹ'
        lines.push(`${icon} [${issue.type}] ${issue.message}`)
        if (issue.suggestion) lines.push(`  → ${issue.suggestion}`)
      }
      if (analysis.issues.length === 0) lines.push('✓ No issues found')
      const panel = vscode.window.createWebviewPanel('aimAnalyze', 'AIM Analysis', vscode.ViewColumn.Beside, {})
      panel.webview.html = `<!DOCTYPE html><html><body><pre style="font-family:monospace;white-space:pre-wrap;padding:16px">${esc(lines.join('\n'))}</pre></body></html>`
    }),
  )
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
