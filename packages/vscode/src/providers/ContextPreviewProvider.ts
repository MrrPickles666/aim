import * as vscode from 'vscode'
import {
  readAllMemories,
  buildContext,
  formatContext,
  summarizeContext,
  readConfig,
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

    const config = readConfig(this.projectRoot)
    const memories = readAllMemories(this.projectRoot)
    const { included, excluded } = buildContext(memories, config.tokenBudget, {
      activeFile: this._activeFile,
    })
    const result = formatContext(included, excluded, config.tokenBudget)
    const summary = summarizeContext(result)

    const pct = Math.round((result.tokensUsed / result.tokenBudget) * 100)
    const barColor = pct > 90 ? '#f87171' : pct > 70 ? '#fbbf24' : '#34d399'

    this._view.webview.html = this._buildHtml(result, summary, pct, barColor)
  }

  private _buildHtml(
    result: ReturnType<typeof formatContext>,
    summary: string,
    pct: number,
    barColor: string,
  ): string {
    const included = result.included
      .map(
        (s) => `
        <div class="memory-item included">
          <span class="dot" style="background:${barColor}"></span>
          <span class="name">${esc(s.memory.name)}</span>
          <span class="meta">${s.memory.tokenCount}t · score ${s.score.toFixed(2)}</span>
        </div>`,
      )
      .join('')

    const excluded = result.excluded
      .map(
        (s) => `
        <div class="memory-item excluded">
          <span class="dot"></span>
          <span class="name">${esc(s.memory.name)}</span>
          <span class="meta">${s.memory.tokenCount}t · over budget</span>
        </div>`,
      )
      .join('')

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<style>
  body { font-family: var(--vscode-font-family); font-size: 12px; color: var(--vscode-foreground); padding: 8px; margin: 0; }
  .budget-bar-wrap { height: 6px; background: var(--vscode-editorWidget-border); border-radius: 3px; margin-bottom: 8px; }
  .budget-bar { height: 6px; border-radius: 3px; background: ${barColor}; width: ${pct}%; transition: width 0.3s; }
  .budget-label { font-size: 11px; color: var(--vscode-descriptionForeground); margin-bottom: 10px; }
  .section-title { font-weight: bold; text-transform: uppercase; letter-spacing: 0.05em; font-size: 10px; color: var(--vscode-descriptionForeground); margin: 8px 0 4px; }
  .memory-item { display: flex; align-items: center; gap: 6px; padding: 3px 0; }
  .memory-item.excluded { opacity: 0.45; }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--vscode-descriptionForeground); flex-shrink: 0; }
  .name { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .meta { color: var(--vscode-descriptionForeground); font-size: 11px; flex-shrink: 0; }
</style>
</head>
<body>
  <div class="budget-bar-wrap"><div class="budget-bar"></div></div>
  <div class="budget-label">${result.tokensUsed} / ${result.tokenBudget} tokens (${pct}%)</div>
  <div class="section-title">Included (${result.included.length})</div>
  ${included || '<div style="opacity:0.4">No memories loaded</div>'}
  ${result.excluded.length > 0 ? `<div class="section-title">Excluded — over budget (${result.excluded.length})</div>${excluded}` : ''}
</body>
</html>`
  }
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
