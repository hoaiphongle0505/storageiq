import { type NodeId, ROOT_NODE_ID, type TreeNodeDetails } from '@shared/tree-types'
import { en } from '@shared/i18n/en'
import type { ScanVolume } from '@shared/scanner-protocol'
import { mainMessages } from '../i18n'
import type { ScanService } from '../scan/scan-service'
import {
  childrenArgs,
  expandArgs,
  nodeArgs,
  scanNodeArgs,
  scanOnlyArgs,
  searchArgs,
  topFilesArgs,
  cleanupArgs,
  treemapArgs,
} from './parse-args'
import type { IpcHandlerMap } from './register'
import type { SendEvent } from './send-event'

export type TreeHandlers = Pick<
  IpcHandlerMap,
  | 'tree:children'
  | 'tree:node'
  | 'tree:expand-ids'
  | 'tree:refresh'
  | 'treemap:layout'
  | 'side:top-files'
  | 'side:search'
  | 'side:types'
  | 'side:age'
  | 'side:cleanup'
  | 'side:duplicates'
  | 'side:duplicates-cancel'
>

export const NOT_IN_SCAN_MESSAGE = en.main.notInScan
export const SCAN_RUNNING_MESSAGE = en.main.scanRunning

/** The item is not in the current scan; the message follows the active language. */
export class NotInScanError extends Error {
  constructor() {
    super(mainMessages().main.notInScan)
    this.name = 'NotInScanError'
  }
}

export type TreeScanService = Pick<ScanService, 'query' | 'currentScan' | 'isScanning' | 'start'>

/**
 * Looks a node up in the current scan. Used before any action that touches the disk or the
 * clipboard: the path must come from the scanner's tree, never from the renderer.
 */
export async function resolveScanNode(
  scanService: TreeScanService,
  scanId: string,
  nodeId: NodeId,
): Promise<TreeNodeDetails> {
  if (scanService.currentScan()?.scanId !== scanId) throw new NotInScanError()
  const details = await scanService.query({
    kind: 'node',
    scanId,
    nodeId,
    sortKey: 'size',
    sortDir: 'desc',
  })
  if (details === null) throw new NotInScanError()
  return details
}

/** The folder a row belongs to: a folder itself, the folder of "[N files]", a file's folder. */
export function folderIdOf(details: TreeNodeDetails): NodeId {
  const { row } = details
  if (row.kind === 'folder') return row.id
  if (row.kind === 'files') return `d${row.id.slice(1)}`
  const group = row.parentId ?? 'g0'
  return `d${group.slice(1)}`
}

export type RefreshFolder = (scanId: string, nodeId: NodeId) => Promise<TreeNodeDetails | null>

/** Rescans a folder in the scanner, then tells the renderer with `tree:changed`. */
export function createFolderRefresher(
  scanService: TreeScanService,
  sendEvent: SendEvent,
  volumeFor: (root: string) => Promise<ScanVolume>,
): RefreshFolder {
  return async (scanId, nodeId) => {
    if (scanService.currentScan()?.scanId !== scanId) throw new NotInScanError()
    if (scanService.isScanning()) throw new Error(mainMessages().main.scanRunning)
    const target = await scanService.query({
      kind: 'node',
      scanId,
      nodeId,
      sortKey: 'size',
      sortDir: 'desc',
    })
    if (target === null) return null
    if (folderIdOf(target) === ROOT_NODE_ID) {
      // The whole scan root is a normal scan (progress, cancel, isScanning), not a hidden refresh.
      const root = scanService.currentScan()?.root
      if (root === undefined) throw new NotInScanError()
      const volume = await volumeFor(root) // fresh free space, like scan:start
      // The user (or another refresh) may have started a scan while we waited: never take it over.
      if (scanService.currentScan()?.scanId !== scanId || scanService.isScanning()) return null
      const started = scanService.start(root, volume)
      sendEvent('scan:restarted', { scanId: started.scanId, root })
      return null
    }
    const details = await scanService.query({ kind: 'refresh', scanId, nodeId })
    if (details === null) return null
    const totals = await scanService.query({ kind: 'totals', scanId })
    if (totals !== null) sendEvent('tree:changed', { scanId, nodeId: details.row.id, totals })
    return details
  }
}

export function createTreeHandlers(deps: {
  scanService: TreeScanService
  refreshFolder: RefreshFolder
}): TreeHandlers {
  const { scanService } = deps
  return {
    'tree:children': {
      parseArgs: childrenArgs,
      handle: (_event, scanId, nodeId, sortKey, sortDir, offset, limit) =>
        scanService.query({ kind: 'children', scanId, nodeId, sortKey, sortDir, offset, limit }),
    },
    'tree:node': {
      parseArgs: nodeArgs,
      handle: (_event, scanId, nodeId, sortKey, sortDir) =>
        scanService.query({ kind: 'node', scanId, nodeId, sortKey, sortDir }),
    },
    'tree:expand-ids': {
      parseArgs: expandArgs,
      handle: (_event, scanId, nodeId, levels) =>
        scanService.query({ kind: 'expand', scanId, nodeId, levels }),
    },
    'tree:refresh': {
      parseArgs: scanNodeArgs,
      handle: (_event, scanId, nodeId) => deps.refreshFolder(scanId, nodeId),
    },
    'treemap:layout': {
      parseArgs: treemapArgs,
      handle: (_event, scanId, nodeId, mode, depth, width, height) =>
        scanService.query({ kind: 'treemap', scanId, nodeId, mode, depth, width, height }),
    },
    'side:top-files': {
      parseArgs: topFilesArgs,
      handle: (_event, scanId, nodeId, mode, filter) =>
        scanService.query({ kind: 'top-files', scanId, nodeId, mode, filter }),
    },
    'side:types': {
      parseArgs: scanNodeArgs,
      handle: (_event, scanId, nodeId) => scanService.query({ kind: 'types', scanId, nodeId }),
    },
    'side:age': {
      parseArgs: scanNodeArgs,
      handle: (_event, scanId, nodeId) => scanService.query({ kind: 'age', scanId, nodeId }),
    },
    'side:cleanup': {
      parseArgs: cleanupArgs,
      handle: (_event, scanId, nodeId, mode) =>
        scanService.query({ kind: 'cleanup', scanId, nodeId, mode }),
    },
    'side:duplicates': {
      parseArgs: scanNodeArgs,
      handle: (_event, scanId, nodeId) => scanService.query({ kind: 'duplicates', scanId, nodeId }),
    },
    'side:duplicates-cancel': {
      parseArgs: scanOnlyArgs,
      handle: async (_event, scanId) =>
        (await scanService.query({ kind: 'cancel-duplicates', scanId })) === true,
    },
    'side:search': {
      parseArgs: searchArgs,
      handle: (_event, scanId, nodeId, mode, criteria) =>
        scanService.query({ kind: 'search', scanId, nodeId, mode, criteria }),
    },
  }
}
