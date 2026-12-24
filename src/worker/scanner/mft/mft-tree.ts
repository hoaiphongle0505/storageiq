import type { WalkSink } from '../walk'
import { MFT_ROOT_RECORD } from './mft-records'
import { ENTRY_DIRECTORY, ENTRY_LINK, NO_PARENT, type MftTable } from './mft-table'

/** Entries handled between two abort checks. */
const ABORT_CHUNK = 8192

export interface MftTreeStats {
  files: number
  folders: number
  /** Names left out: parent missing, not a folder, or a stale sequence number. */
  orphans: number
}

/**
 * Feeds the table to `sink` from the root folder down, in the order the directory walk would, so
 * the tree store sees the same calls. Links are files of 0 bytes and are never entered. A name
 * whose parent is not a live folder (unlisted metafile, deleted folder, reused record number) is
 * dropped. Stops early when `signal` aborts.
 */
export function emitMftTree(
  table: MftTable,
  rootHandle: number,
  sink: WalkSink<number>,
  signal: AbortSignal,
): MftTreeStats {
  const { recordCount, count, record, parent, parentSequence, flags, nameStart, sequence } = table
  const isFolder = (row: number): boolean =>
    ((flags[row] ?? 0) & ENTRY_DIRECTORY) !== 0 && ((flags[row] ?? 0) & ENTRY_LINK) === 0

  // The folder entry of each record number (a folder has one name that matters), or -1.
  const folderRow = new Int32Array(recordCount).fill(-1)
  for (let row = 0; row < count; row += 1) {
    if (isFolder(row)) folderRow[record[row] ?? 0] = row
  }

  // Group names by parent record (counting sort). The root's own name points at itself: skipped.
  const start = new Uint32Array(recordCount + 1)
  const live = new Uint8Array(count)
  let orphans = 0
  for (let row = 0; row < count; row += 1) {
    const at = record[row] ?? 0
    if (at === MFT_ROOT_RECORD) continue
    const up = parent[row] ?? NO_PARENT
    if (up < recordCount && (folderRow[up] ?? -1) >= 0 && sequence[up] === parentSequence[row]) {
      live[row] = 1
      start[up + 1] = (start[up + 1] ?? 0) + 1
    } else {
      orphans += 1
    }
  }
  for (let i = 0; i < recordCount; i += 1) start[i + 1] = (start[i + 1] ?? 0) + (start[i] ?? 0)
  const fill = start.slice(0, recordCount)
  const children = new Int32Array(start[recordCount] ?? 0)
  for (let row = 0; row < count; row += 1) {
    if (live[row] === 0) continue
    const up = parent[row] ?? 0
    children[fill[up] ?? 0] = row
    fill[up] = (fill[up] ?? 0) + 1
  }

  const text = Buffer.from(table.names.buffer, table.names.byteOffset, table.names.byteLength)
  const nameOf = (row: number): string =>
    text.toString('utf16le', (nameStart[row] ?? 0) * 2, (nameStart[row + 1] ?? 0) * 2)

  const handleOf = new Int32Array(recordCount).fill(-1)
  handleOf[MFT_ROOT_RECORD] = rootHandle
  const queue: number[] = [MFT_ROOT_RECORD]
  let files = 0
  let folders = 0
  let sinceCheck = 0
  for (let q = 0; q < queue.length; q += 1) {
    const at = queue[q] ?? 0
    const handle = handleOf[at] ?? rootHandle
    for (let i = start[at] ?? 0; i < (start[at + 1] ?? 0); i += 1) {
      const row = children[i] ?? 0
      const flag = flags[row] ?? 0
      if ((flag & ENTRY_LINK) !== 0) {
        sink.file(handle, 0, nameOf(row), table.modified[row] ?? 0)
        files += 1
      } else if ((flag & ENTRY_DIRECTORY) !== 0) {
        const child = record[row] ?? 0
        if ((handleOf[child] ?? -1) !== -1) continue // a second name for a folder: keep the first
        handleOf[child] = sink.folder(handle, nameOf(row), table.modified[row] ?? 0)
        queue.push(child)
        folders += 1
      } else {
        sink.file(handle, table.size[row] ?? 0, nameOf(row), table.modified[row] ?? 0)
        files += 1
      }
      sinceCheck += 1
      if (sinceCheck >= ABORT_CHUNK) {
        if (signal.aborted) return { files, folders, orphans }
        sinceCheck = 0
      }
    }
  }
  return { files, folders, orphans }
}
