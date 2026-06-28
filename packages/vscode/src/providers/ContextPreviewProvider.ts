import * as vscode from 'vscode'
import {
  readAllMemories,
  rankMemories,
  formatMemoryBlock,
  summarizeMemories,
  analyzeMemories,
} from '@aim/core'

export class ContextPreviewProvider implements vscode.WebviewViewProvider {
  private _view?: vscode.WebviewView
  private _activeFile?: string

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly projectRoot: string,
  ) {}

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this._view = webviewView
    webviewView.webview.options = { enableScripts: true }
    this._render()
  }

  setActiveFile(filePath: string): void {
    this._activeFile = filePath
    this._render()
  }

  refresh(): void {
    this._render()
  }

  private _render(): void {
    if (!this._view) return

    const memories = readAllMemories(this.projectRoot)
    const ranked = rankMemories(memories, {
      ...(this._activeFile !== undefined ? { activeFile: this._activeFile } : {}),
    })
    const result = formatMemoryBlock(ranked)
    const analysis = analyzeMemories(memories)
    const summary = summarizeMemories(result)

    this._view.webview.html = this._buildHtml(result, analysis.score, analysis.issues.length)
  }

  private _buildHtml(
    result: ReturnType<typeof formatMemoryBlock>,
    healthScore: number,
    issueCount: number,
  ): string {
    const scoreColor = healthScore >= 80 ? '#34d399' : healthScore >= 60 ? '#fbbf24' : '#f87171'

    const memoryRows = result.ranked
      .map((s) => {
        const pin = s.memory.pinned ? '📌 ' : ''
        const scopeColor = s.memory.scope === 'project' ? '#6366f1'
          : s.memory.scope === 'session' ? '#f59e0b' : '#8b5cf6'
        return `
        <div class="memory-item">
          <span class="scope-dot" style="background:${scopeColor}" title="${s.memory.scope}"></span>
          <span class="name">${pin}${esc(s.memory.name)}</span>
          <span class="meta">${s.memory.priority} · ${(s.score * 100).toFixed(0)}%</span>
        </div>`
      })
      .join('')

    const healthLabel = issueCount > 0
      ? `${issueCount} issue${issueCount > 1 ? 's' : ''} — run \`aim analyze\``
      : 'Healthy'

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<style>
  body { font-family: var(--vscode-font-family); font-size: 12px; color: var(--vscode-foreground); padding: 8px; margin: 0; }
  .health-bar-wrap { height: 6px; background: var(--vscode-editorWidget-border); border-radius: 3px; margin-bottom: 4px; }
  .health-bar { height: 6px; border-radius: 3px; background: ${scoreColor}; width: ${healthScore}%; transition: width 0.3s; }
  .health-label { font-size: 11px; color: var(--vscode-descriptionForeground); margin-bottom: 10px; }
  .section-title { font-weight: bold; text-transform: uppercase; letter-spacing: 0.05em; font-size: 10px; color: var(--vscode-descriptionForeground); margin: 8px 0 4px; }
  .memory-item { display: flex; align-items: center; gap: 6px; padding: 3px 0; }
  .scope-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
  .name { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .meta { color: var(--vscode-descriptionForeground); font-size: 11px; flex-shrink: 0; }
</style>
</head>
<body>
  <div class="health-bar-wrap"><div class="health-bar"></div></div>
  <div class="health-label">Health ${healthScore}/100 · ${esc(healthLabel)}</div>
  <div class="section-title">Memories (${result.ranked.length}) — ranked by relevance</div>
  ${memoryRows || '<div style="opacity:0.4">No memories found — run <code>aim init</code></div>'}
</body>
</html>`
  }
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
