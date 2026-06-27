import * as vscode from 'vscode'
import { buildAutoPartition, buildRecentOnly, readConfig } from '@aim/core'
import type { AimConfig } from '@aim/core'

export class FileWatcher {
  private _watcher?: vscode.FileSystemWatcher
  private _debounceTimer?: ReturnType<typeof setTimeout>

  constructor(
    private readonly projectRoot: string,
    private readonly config: AimConfig,
    private readonly onUpdate: () => void,
  ) {}

  start(): void {
    if (!this.config.autoIndex) return

    // Watch all files in workspace, excluding auto-generated dirs
    this._watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(this.projectRoot, '**/*'),
    )

    const trigger = (uri: vscode.Uri) => {
      // Skip .ai/auto/ (generated) and node_modules
      if (
        uri.fsPath.includes('.ai/auto') ||
        uri.fsPath.includes('node_modules') ||
        uri.fsPath.includes('.git')
      )
        return

      // Debounce: wait 1s after last change before rebuilding
      if (this._debounceTimer) clearTimeout(this._debounceTimer)
      this._debounceTimer = setTimeout(async () => {
        // If a memory file changed, fire immediate UI update
        if (uri.fsPath.includes('.ai/memory') || uri.fsPath.includes('.ai/sessions')) {
          this.onUpdate()
          return
        }
        // Otherwise rebuild the index incrementally
        if (this.config.autoIndex) {
          try {
            await buildAutoPartition(this.projectRoot, this.config)
            this.onUpdate()
          } catch {
            // Silently skip — don't disrupt editor on indexing errors
          }
        }
      }, 1000)
    }

    this._watcher.onDidChange(trigger)
    this._watcher.onDidCreate(trigger)
    this._watcher.onDidDelete(trigger)
  }

  stop(): void {
    if (this._debounceTimer) clearTimeout(this._debounceTimer)
    this._watcher?.dispose()
  }
}
