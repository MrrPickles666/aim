import * as vscode from 'vscode'
import { readAllMemories, rankMemories } from '@aim/core'

export class MemoryPanelProvider implements vscode.TreeDataProvider<MemoryTreeItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<MemoryTreeItem | undefined | null>()
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event

  constructor(private readonly projectRoot: string) {}

  refresh(): void {
    this._onDidChangeTreeData.fire(undefined)
  }

  getTreeItem(element: MemoryTreeItem): vscode.TreeItem {
    return element
  }

  getChildren(element?: MemoryTreeItem): MemoryTreeItem[] {
    if (element) {
      return element.children ?? []
    }

    const memories = readAllMemories(this.projectRoot)
    const ranked = rankMemories(memories)

    const groups: Record<string, MemoryTreeItem[]> = {
      project: [],
      user: [],
      session: [],
    }

    for (const { memory: m, score } of ranked) {
      const item = new MemoryTreeItem(
        m.name,
        m.path,
        vscode.TreeItemCollapsibleState.None,
        m.pinned,
        score,
        m.charCount,
      )
      groups[m.scope]?.push(item)
    }

    const scopeLabels: Record<string, string> = {
      project: 'Project',
      user: 'User',
      session: 'Session',
    }

    return Object.entries(groups)
      .filter(([, items]) => items.length > 0)
      .map(([scope, items]) => {
        const group = new MemoryTreeItem(
          `${scopeLabels[scope]} (${items.length})`,
          undefined,
          vscode.TreeItemCollapsibleState.Expanded,
          false,
          0,
          0,
          items,
        )
        group.contextValue = 'scope'
        return group
      })
  }
}

export class MemoryTreeItem extends vscode.TreeItem {
  children?: MemoryTreeItem[]

  constructor(
    label: string,
    public readonly filePath: string | undefined,
    collapsibleState: vscode.TreeItemCollapsibleState,
    pinned: boolean,
    score: number,
    charCount: number,
    children?: MemoryTreeItem[],
  ) {
    super(label, collapsibleState)
    if (children !== undefined) this.children = children

    if (filePath) {
      this.command = { command: 'aim.openMemory', title: 'Open', arguments: [filePath] }
      const scoreStr = (score * 100).toFixed(0)
      this.description = `${charCount}ch · ${scoreStr}%`
      this.tooltip = filePath
      // Green for pinned/high-score, yellow for medium
      this.iconPath = new vscode.ThemeIcon(
        pinned ? 'pinned' : score > 0.6 ? 'circle-filled' : 'circle-outline',
        pinned
          ? new vscode.ThemeColor('charts.green')
          : score > 0.6
            ? new vscode.ThemeColor('charts.green')
            : new vscode.ThemeColor('charts.yellow'),
      )
    } else {
      this.iconPath = new vscode.ThemeIcon('folder')
    }
  }
}
