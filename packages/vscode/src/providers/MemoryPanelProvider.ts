import * as vscode from 'vscode'
import { readAllMemories, buildContext, formatContext, readConfig } from '@aim/core'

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
      // Children of a scope group = individual memories
      return element.children ?? []
    }

    // Top level = scope groups
    const memories = readAllMemories(this.projectRoot)
    const config = readConfig(this.projectRoot)
    const { included, excluded } = buildContext(memories, config.tokenBudget)

    const groups: Record<string, MemoryTreeItem[]> = {
      project: [],
      user: [],
      session: [],
    }

    for (const m of memories) {
      const isIncluded = included.some((s) => s.memory.path === m.path)
      const item = new MemoryTreeItem(
        m.name,
        m.path,
        vscode.TreeItemCollapsibleState.None,
        m.pinned,
        isIncluded,
        m.tokenCount,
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
          true,
          0,
          items,
        )
        group.contextValue = 'scope'
        return group
      })
  }
}

export class MemoryTreeItem extends vscode.TreeItem {
  constructor(
    label: string,
    public readonly filePath: string | undefined,
    collapsibleState: vscode.TreeItemCollapsibleState,
    pinned: boolean,
    included: boolean,
    tokenCount: number,
    public readonly children?: MemoryTreeItem[],
  ) {
    super(label, collapsibleState)

    if (filePath) {
      this.tooltip = `${filePath}\n${tokenCount} tokens`
      this.description = `${tokenCount}t${pinned ? ' 📌' : ''}${!included ? ' (excluded)' : ''}`
      this.command = {
        command: 'aim.openMemory',
        title: 'Open Memory',
        arguments: [filePath],
      }
      this.contextValue = 'memory'
      this.iconPath = included
        ? new vscode.ThemeIcon('circle-filled', new vscode.ThemeColor('charts.green'))
        : new vscode.ThemeIcon('circle-outline', new vscode.ThemeColor('charts.yellow'))
    } else {
      // Scope group
      this.iconPath = new vscode.ThemeIcon('folder')
    }
  }
}
