import type { Language } from './i18n'
import type { ScanDone, ScanFailed, ScanProgress } from './scan-types'
import type { DuplicatesResult } from './duplicates'
import type { FolderSnapshot } from './folder-changes'
import type { TopFilter } from './top-filter'
import type {
  AgeRow,
  CleanupRow,
  NodeId,
  SearchCriteria,
  SearchResult,
  SizeMode,
  SortDir,
  SortKey,
  TopFileRow,
  TreemapLayout,
  TreeNodeDetails,
  TreeNodePath,
  TreePage,
  TreeTotals,
  TypeRow,
} from './tree-types'

/** Name of the scanner utilityProcess; it is the `name` in `app.getAppMetrics()`. */
export const SCANNER_SERVICE_NAME = 'StorageIQ scanner'

/** Most ids one `paths` query takes. */
export const MAX_PATH_QUERY_IDS = 64

/** Used when main could not read the drive's cluster size (the NTFS default). */
export const DEFAULT_CLUSTER_BYTES = 4096

/** The two file formats of the export. */
export type ExportFormat = 'csv' | 'xlsx'
export const EXPORT_FORMATS: readonly ExportFormat[] = ['csv', 'xlsx']

/** What an export wrote. */
export interface ExportSummary {
  /** Tree rows written (the file also has a header row, and the Excel file three more sheets). */
  rows: number
  /** The Excel sheet ran out of rows: the rest of the tree is not in the file. */
  truncated: boolean
}

/** Questions main asks the scanner about its tree, plus the folder refresh. */
export type ScannerQuery =
  | {
      kind: 'children'
      scanId: string
      nodeId: NodeId
      sortKey: SortKey
      sortDir: SortDir
      offset: number
      limit: number
    }
  | { kind: 'node'; scanId: string; nodeId: NodeId; sortKey: SortKey; sortDir: SortDir }
  | { kind: 'expand'; scanId: string; nodeId: NodeId; levels: number }
  /** Row and path of up to `MAX_PATH_QUERY_IDS` ids in one message (no sorting; for icons). */
  | { kind: 'paths'; scanId: string; nodeIds: NodeId[] }
  | {
      kind: 'treemap'
      scanId: string
      nodeId: NodeId
      mode: SizeMode
      depth: number
      width: number
      height: number
    }
  /** The biggest files below a folder, ranked by the Mode (see `rankByOf`). */
  | { kind: 'top-files'; scanId: string; nodeId: NodeId; mode: SizeMode; filter: TopFilter | null }
  | { kind: 'types'; scanId: string; nodeId: NodeId }
  | { kind: 'age'; scanId: string; nodeId: NodeId }
  /** Known cache, temp and build folders below a folder, ranked by the Mode (see `rankByOf`). */
  | { kind: 'cleanup'; scanId: string; nodeId: NodeId; mode: SizeMode }
  /** Files and folders below a folder that match the criteria, biggest first (see `rankByOf`). */
  | { kind: 'search'; scanId: string; nodeId: NodeId; mode: SizeMode; criteria: SearchCriteria }
  /** Writes the whole tree below a folder to `filePath` (main's save dialog chose it). */
  | {
      kind: 'export'
      scanId: string
      nodeId: NodeId
      format: ExportFormat
      filePath: string
      language: Language
    }
  | { kind: 'refresh'; scanId: string; nodeId: NodeId }
  /**
   * Files below a folder with identical content (reads file contents, so only on request; see
   * `findDuplicates`). A newer search or a new scan stops this one, which then answers `null`.
   */
  | { kind: 'duplicates'; scanId: string; nodeId: NodeId }
  /** Stops the running duplicate search of the scan; answers whether there was one. */
  | { kind: 'cancel-duplicates'; scanId: string }
  /** The biggest folders of the whole tree, to compare with a later scan (see `folderSnapshot`). */
  | { kind: 'snapshot'; scanId: string }
  | { kind: 'totals'; scanId: string }

/** The result type of each query kind. */
export interface ScannerQueryResults {
  children: TreePage | null
  node: TreeNodeDetails | null
  expand: NodeId[]
  paths: Array<TreeNodePath | null>
  treemap: TreemapLayout | null
  'top-files': TopFileRow[] | null
  types: TypeRow[] | null
  age: AgeRow[] | null
  cleanup: CleanupRow[] | null
  search: SearchResult | null
  export: ExportSummary | null
  refresh: TreeNodeDetails | null
  snapshot: FolderSnapshot | null
  duplicates: DuplicatesResult | null
  'cancel-duplicates': boolean | null
  totals: TreeTotals | null
}

export type ScannerQueryKind = ScannerQuery['kind']
export type ScannerQueryOf<K extends ScannerQueryKind> = Extract<ScannerQuery, { kind: K }>

/** Drive facts main reads with koffi and hands to the scanner at scan start. */
export interface ScanVolume {
  /** Bytes per cluster; allocated size is `ceil(size / clusterBytes) * clusterBytes`. */
  clusterBytes: number
  /** Free bytes on the drive for the treemap's "Free space" block; null unless a drive root. */
  freeBytes: number | null
}

/** main → scanner process. */
export type ScannerRequest =
  | { type: 'start'; scanId: string; root: string; volume: ScanVolume }
  | { type: 'cancel'; scanId: string }
  | { type: 'query'; requestId: number; query: ScannerQuery }

/** scanner process → main. */
export type ScannerMessage =
  | { type: 'progress'; payload: ScanProgress }
  | { type: 'done'; payload: ScanDone }
  | { type: 'failed'; payload: ScanFailed }
  | { type: 'reply'; requestId: number; ok: true; result: unknown }
  | { type: 'reply'; requestId: number; ok: false; message: string }
