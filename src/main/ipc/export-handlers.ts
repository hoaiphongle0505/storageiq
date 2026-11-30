import path from 'node:path'
import type { BrowserWindow, SaveDialogOptions, SaveDialogReturnValue } from 'electron'
import { en } from '@shared/i18n/en'
import type { ExportResult } from '@shared/ipc-contract'
import type { ExportFormat } from '@shared/scanner-protocol'
import { mainLanguage, mainMessages } from '../i18n'
import { exportArgs, noArgs } from './parse-args'
import type { IpcHandlerMap } from './register'
import { resolveScanNode, type TreeScanService } from './tree-handlers'

export type ExportHandlers = Pick<IpcHandlerMap, 'export:run' | 'shell:show-export'>

export const EXPORT_RUNNING_MESSAGE = en.main.exportRunning

export interface ExportHandlerDeps {
  scanService: TreeScanService
  dialog: {
    showSaveDialog(
      window: BrowserWindow,
      options: SaveDialogOptions,
    ): Promise<SaveDialogReturnValue>
  }
  getMainWindow(): BrowserWindow | null
  /** Where the save dialog opens (the Documents folder). */
  defaultFolder(): string
  /** `shell.showItemInFolder`. */
  showItemInFolder(target: string): void
}

const filtersFor = (format: ExportFormat) => {
  const t = mainMessages().main
  return format === 'csv'
    ? { title: t.exportCsvTitle, filter: { name: t.csvFilter, extensions: ['csv'] } }
    : { title: t.exportExcelTitle, filter: { name: t.excelFilter, extensions: ['xlsx'] } }
}

/** `<folder name> - StorageIQ.csv`, without characters Windows does not allow in a file name. */
export function exportFileName(folderName: string, format: ExportFormat): string {
  const base = folderName.replace(/[\\/:*?"<>|]/g, '').trim()
  return `${base === '' ? 'Export' : base} - StorageIQ.${format}`
}

/**
 * Exports the folder's tree to a file. The renderer sends only (scan id, node id, format): the file
 * is chosen in main's save dialog and written by the scanner, so no path ever comes from the
 * renderer. Remembers the last file written so "Show in folder" can open it.
 */
export function createExportHandlers(deps: ExportHandlerDeps): ExportHandlers {
  const { scanService } = deps
  let running = false
  let lastExport: string | null = null

  const failed = (error: unknown): ExportResult => ({
    status: 'failed',
    message: error instanceof Error ? error.message : String(error),
  })

  return {
    'export:run': {
      parseArgs: exportArgs,
      handle: async (_event, scanId, nodeId, format): Promise<ExportResult> => {
        if (running) return { status: 'failed', message: mainMessages().main.exportRunning }
        if (scanService.isScanning())
          return { status: 'failed', message: mainMessages().main.scanRunning }
        running = true
        try {
          const details = await resolveScanNode(scanService, scanId, nodeId)
          const window = deps.getMainWindow()
          if (window === null) return { status: 'cancelled' }
          const { title, filter } = filtersFor(format)
          const name = exportFileName(details.row.kind === 'folder' ? details.row.name : '', format)
          const chosen = await deps.dialog.showSaveDialog(window, {
            title,
            defaultPath: path.join(deps.defaultFolder(), name),
            filters: [filter],
          })
          if (chosen.canceled || !chosen.filePath) return { status: 'cancelled' }
          const summary = await scanService.query({
            kind: 'export',
            scanId,
            nodeId,
            format,
            filePath: chosen.filePath,
            language: mainLanguage(),
          })
          if (summary === null) return { status: 'failed', message: mainMessages().main.notInScan }
          lastExport = chosen.filePath
          return { status: 'done', filePath: chosen.filePath, ...summary }
        } catch (error) {
          return failed(error)
        } finally {
          running = false
        }
      },
    },

    'shell:show-export': {
      parseArgs: noArgs,
      handle: () => {
        if (lastExport !== null) deps.showItemInFolder(lastExport)
      },
    },
  }
}
