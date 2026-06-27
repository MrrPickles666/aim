import * as vscode from 'vscode'
import { readAllMemories, buildContext, readConfig } from '@aim/core'

export class StatusBarManager implements vscode.Disposable {
  private _item: vscode.StatusBarItem
  private _timer?: ReturnType<typeof setInterval>

  constructor(private readonly projectRoot: string) {
    this._item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100)
    this._item.command = 'aim.showStatus'
    this._item.tooltip = 'AIM Memory — click to view status'
  }

  start(): void {
    this.refresh()
    // Refresh every 30s to catch external changes
    this._timer = setInterval(() => this.refresh(), 30_000)
    this._item.show()
  }

  refresh(): void {
    try {
      const config = readConfig(this.projectRoot)
      const memories = readAllMemories(this.projectRoot)
      const { included } = buildContext(memories, config.tokenBudget)
      const tokensUsed = included.reduce((sum, s) => sum + s.memory.tokenCount, 0)
      const pct = Math.round((tokensUsed / config.tokenBudget) * 100)

      const blocks = Math.round(pct / 20) // 5 blocks total
      const bar = '█'.repeat(blocks) + '░'.repeat(5 - blocks)
      this._item.text = `$(brain) AIM ${bar} ${tokensUsed}/${config.tokenBudget}`
      this._item.backgroundColor =
        pct > 90
          ? new vscode.ThemeColor('statusBarItem.warningBackground')
          : undefined
    } catch {
      this._item.text = '$(brain) AIM'
    }
  }

  dispose(): void {
    if (this._timer) clearInterval(this._timer)
    this._item.dispose()
  }
}
