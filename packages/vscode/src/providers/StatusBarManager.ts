import * as vscode from 'vscode'
import { readAllMemories, analyzeMemories } from '@aim/core'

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
    this._timer = setInterval(() => this.refresh(), 30_000)
    this._item.show()
  }

  refresh(): void {
    try {
      const memories = readAllMemories(this.projectRoot)
      const analysis = analyzeMemories(memories)
      const errors   = analysis.issues.filter((i) => i.severity === 'error').length
      const warnings = analysis.issues.filter((i) => i.severity === 'warning').length

      if (errors > 0) {
        this._item.text = `$(brain) AIM ✗ ${errors} issue${errors > 1 ? 's' : ''}`
        this._item.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground')
      } else if (warnings > 0) {
        this._item.text = `$(brain) AIM ⚠ ${warnings} warning${warnings > 1 ? 's' : ''}`
        this._item.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground')
      } else {
        this._item.text = `$(brain) AIM ✓ ${memories.length} memor${memories.length === 1 ? 'y' : 'ies'}`
        this._item.backgroundColor = undefined
      }
    } catch {
      this._item.text = '$(brain) AIM'
      this._item.backgroundColor = undefined
    }
  }

  dispose(): void {
    if (this._timer) clearInterval(this._timer)
    this._item.dispose()
  }
}
