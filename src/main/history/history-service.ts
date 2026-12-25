import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  diffFolders,
  parseSnapshotFolders,
  type ChangesResult,
  type FolderSnapshot,
} from '@shared/folder-changes'

/** What is kept for one place: the folders of the last scan that finished there. */
interface SavedScan {
  version: 1
  root: string
  /** When that scan finished (ms since the epoch). */
  at: number
  folders: FolderSnapshot
}

export interface HistoryFs {
  readFile(file: string): Promise<string>
  writeFile(file: string, data: string): Promise<void>
  rename(from: string, to: string): Promise<void>
  mkdir(dir: string): Promise<void>
}

const realFs: HistoryFs = {
  readFile: (file) => readFile(file, 'utf8'),
  writeFile: (file, data) => writeFile(file, data, 'utf8'),
  rename,
  mkdir: async (dir) => {
    await mkdir(dir, { recursive: true })
  },
}

export interface HistoryDeps {
  /** The folder the saved scans live in (created when first needed). */
  dir(): string
  /** The biggest folders of a finished scan; null when the scanner no longer has it. */
  snapshot(scanId: string): Promise<FolderSnapshot | null>
  now?(): number
  fs?: HistoryFs
  /** Called with a reason when history could not be read or written; never throws. */
  warn?(message: string): void
}

export interface HistoryService {
  /** A scan finished completely: compare it with the saved one, then save it in its place. */
  recordDone(scanId: string, root: string): void
  /** The comparison of the latest finished scan. Waits while it is still being made. */
  changes(scanId: string): Promise<ChangesResult>
}

/** One file per scanned place, named after a hash of its path (lower case: Windows paths ignore case). */
export function savedScanFile(dir: string, root: string): string {
  const hash = createHash('sha1').update(root.toLowerCase()).digest('hex').slice(0, 16)
  return path.join(dir, `${hash}.json`)
}

export function createHistoryService(deps: HistoryDeps): HistoryService {
  const fs = deps.fs ?? realFs
  const now = deps.now ?? Date.now
  const warn = deps.warn ?? (() => undefined)
  let latest: { scanId: string; result: Promise<ChangesResult> } | null = null

  const load = async (file: string, root: string): Promise<SavedScan | null> => {
    let text: string
    try {
      text = await fs.readFile(file)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') warn(`history read failed: ${error}`)
      return null
    }
    try {
      const value = JSON.parse(text) as Partial<SavedScan>
      const folders = parseSnapshotFolders(value.folders)
      const valid =
        value.version === 1 &&
        typeof value.root === 'string' &&
        value.root.toLowerCase() === root.toLowerCase() &&
        typeof value.at === 'number' &&
        folders !== null
      return valid ? { version: 1, root, at: value.at as number, folders } : null
    } catch {
      return null // not JSON: treat it as no history; the next scan replaces it
    }
  }

  const save = async (file: string, scan: SavedScan): Promise<void> => {
    await fs.mkdir(path.dirname(file))
    const temp = `${file}.tmp`
    await fs.writeFile(temp, JSON.stringify(scan))
    await fs.rename(temp, file)
  }

  const compareAndSave = async (scanId: string, root: string): Promise<ChangesResult> => {
    const folders = await deps.snapshot(scanId)
    if (folders === null) return { kind: 'unavailable' }
    const file = savedScanFile(deps.dir(), root)
    const previous = await load(file, root)
    const result: ChangesResult =
      previous === null
        ? { kind: 'first' }
        : {
            kind: 'compared',
            previousAt: previous.at,
            rows: diffFolders(previous.folders, folders),
          }
    try {
      await save(file, { version: 1, root, at: now(), folders })
    } catch (error) {
      warn(`history write failed: ${error}`)
    }
    return result
  }

  return {
    recordDone(scanId, root) {
      const result = compareAndSave(scanId, root).catch((error): ChangesResult => {
        warn(`history compare failed: ${error}`)
        return { kind: 'unavailable' }
      })
      latest = { scanId, result }
    },

    changes: async (scanId) =>
      latest !== null && latest.scanId === scanId ? latest.result : { kind: 'unavailable' },
  }
}
