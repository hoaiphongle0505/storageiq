import {
  DUPLICATE_FILES_LIMIT,
  DUPLICATE_GROUPS_LIMIT,
  DUPLICATE_MIN_BYTES,
  type DuplicateGroup,
  type DuplicatesResult,
} from '@shared/duplicates'
import { forEachFile } from './side-views'
import type { TreeStore } from './tree-store'

/** The only way the finder touches file contents; tests pass a fake. */
export interface DuplicateIo {
  /**
   * False for a file that must not be opened: a cloud placeholder or other offline file (opening
   * it would download it), a link, a folder, or one that cannot be looked at.
   */
  isLocal(file: string): Promise<boolean>
  /**
   * SHA-256 (hex) of the first `limit` bytes of the file (all of it for `Infinity`), or null when
   * it cannot be read (gone, locked, no permission) or `signal` aborted.
   */
  hash(file: string, limit: number, signal: AbortSignal): Promise<string | null>
}

/** Files of one size are first told apart by this many leading bytes, so most are never read whole. */
export const PARTIAL_BYTES = 65_536

interface Candidate {
  file: number
  path: string
}

/** Splits `items` by the hash of their first `limit` bytes; unreadable files drop out. */
async function splitByHash(
  items: Candidate[],
  limit: number,
  io: DuplicateIo,
  signal: AbortSignal,
): Promise<Candidate[][]> {
  const byHash = new Map<string, Candidate[]>()
  for (const item of items) {
    const hash = await io.hash(item.path, limit, signal)
    if (signal.aborted) return []
    if (hash === null) continue
    const same = byHash.get(hash)
    if (same === undefined) byHash.set(hash, [item])
    else same.push(item)
  }
  return [...byHash.values()]
}

/**
 * The groups of files below `folder` with identical content, the most wasted space first; null
 * when `signal` aborts. Files are told apart by size, then by their first `PARTIAL_BYTES`, then by
 * their whole content, so only files that look the same are read to the end. Two files are
 * reported together only when their whole content hashed the same.
 *
 * shortcut: files are read one at a time and nothing caps how much is read in total (a drive full
 * of same-sized big files is read in full); add a budget or progress if that proves too slow.
 */
export async function findDuplicates(
  store: TreeStore,
  folder: number,
  io: DuplicateIo,
  signal: AbortSignal,
  minBytes = DUPLICATE_MIN_BYTES,
): Promise<DuplicatesResult | null> {
  const bySize = new Map<number, number[]>()
  forEachFile(store, folder, (file) => {
    const size = store.fileSize(file)
    if (size < minBytes) return
    const same = bySize.get(size)
    if (same === undefined) bySize.set(size, [file])
    else same.push(file)
  })

  const found: Array<{ size: number; files: number[] }> = []
  for (const [size, files] of bySize) {
    if (files.length < 2) continue
    const local: Candidate[] = []
    for (const file of files) {
      const path = store.filePath(file)
      const ok = await io.isLocal(path)
      if (signal.aborted) return null
      if (ok) local.push({ file, path })
    }
    if (local.length < 2) continue
    const wholeFirst = size <= PARTIAL_BYTES
    for (const alike of await splitByHash(
      local,
      wholeFirst ? Infinity : PARTIAL_BYTES,
      io,
      signal,
    )) {
      if (alike.length < 2) continue
      const identical = wholeFirst ? [alike] : await splitByHash(alike, Infinity, io, signal)
      for (const group of identical) {
        if (group.length >= 2) found.push({ size, files: group.map((item) => item.file) })
      }
    }
    if (signal.aborted) return null
  }
  if (signal.aborted) return null

  const wasted = (group: { size: number; files: number[] }) => group.size * (group.files.length - 1)
  found.sort(
    (a, b) => wasted(b) - wasted(a) || b.size - a.size || (a.files[0] ?? 0) - (b.files[0] ?? 0),
  )
  const folders = new Map<number, string>()
  const folderPath = (parent: number): string => {
    let path = folders.get(parent)
    if (path === undefined) {
      path = store.folderPath(parent)
      folders.set(parent, path)
    }
    return path
  }
  const groups = found.slice(0, DUPLICATE_GROUPS_LIMIT).map((group): DuplicateGroup => {
    const files = group.files
      .map((file) => ({
        id: `f${file}`,
        name: store.fileName(file),
        folder: folderPath(store.fileParent(file)),
        modifiedMs: store.fileModified(file),
      }))
      .sort(
        (a, b) =>
          a.modifiedMs - b.modifiedMs ||
          a.folder.localeCompare(b.folder) ||
          a.name.localeCompare(b.name),
      )
    return { size: group.size, count: files.length, files: files.slice(0, DUPLICATE_FILES_LIMIT) }
  })
  return {
    groups,
    groupCount: found.length,
    wastedBytes: found.reduce((sum, group) => sum + wasted(group), 0),
  }
}
