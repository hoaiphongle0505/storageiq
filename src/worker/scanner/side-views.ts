import { fileExtension } from '@shared/file-category'
import { cleanupItem } from '@shared/known-items'
import {
  SNAPSHOT_MAX_FOLDERS,
  SNAPSHOT_MIN_BYTES,
  type FolderSnapshot,
} from '@shared/folder-changes'
import type { TopFilter } from '@shared/top-filter'
import {
  AGE_BUCKETS,
  FILE_CATEGORIES,
  TOP_FILES_LIMIT,
  TYPE_ROWS_LIMIT,
  type AgeRow,
  type CleanupRow,
  type NodeId,
  type SearchCriteria,
  type SearchResult,
  type SearchRow,
  type SizeMode,
  type TopFileRow,
  type TypeRow,
} from '@shared/tree-types'
import { folderOf, resolveNode } from './tree-queries'
import type { TreeStore } from './tree-store'

const DAY_MS = 86_400_000
/** Upper edges of the first six age buckets, in days (the last two buckets have no edge). */
const AGE_EDGES_DAYS = [30, 91, 182, 365, 730, 1826] as const
/** Results kept between calls; a change to the tree empties them. */
const CACHE_SIZE = 24

/** Top files rank by allocated size in Allocated mode and by logical size in every other mode. */
export function rankByOf(mode: SizeMode): 'size' | 'allocated' {
  return mode === 'allocated' ? 'allocated' : 'size'
}

/** Calls `visit` for every file below `folder`. The root loops over all files instead of walking. */
export function forEachFile(store: TreeStore, folder: number, visit: (file: number) => void): void {
  if (folder === 0) {
    for (let file = 0; file < store.fileLength; file += 1) {
      if (store.isLiveFile(file)) visit(file)
    }
    return
  }
  const pending = [folder]
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    for (const file of store.filesIn(next)) visit(file)
    for (const child of store.childFolders(next)) pending.push(child)
  }
}

/**
 * Calls `visit` for every folder below `folder` (not `folder` itself). The root loops over all
 * folders instead of walking.
 */
function forEachFolder(store: TreeStore, folder: number, visit: (folder: number) => void): void {
  if (folder === 0) {
    for (let index = 1; index < store.folderLength; index += 1) {
      if (store.isLiveFolder(index)) visit(index)
    }
    return
  }
  const pending = [...store.childFolders(folder)]
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    visit(next)
    for (const child of store.childFolders(next)) pending.push(child)
  }
}

/**
 * A min-heap of the `limit` best items (bigger `value` is better; equal values keep the smaller
 * item number, which is the one scanned first), so memory stays small however many are offered.
 * `sorted()` gives them best first.
 */
function topN(limit: number, value: (item: number) => number) {
  /** True when `a` ranks below `b`. */
  const worse = (a: number, b: number) => {
    const diff = value(a) - value(b)
    return diff !== 0 ? diff < 0 : a > b
  }
  const heap: number[] = []
  const swap = (i: number, j: number) => {
    const held = heap[i] as number
    heap[i] = heap[j] as number
    heap[j] = held
  }
  const siftUp = (from: number) => {
    for (let i = from; i > 0;) {
      const parent = (i - 1) >> 1
      if (!worse(heap[i] as number, heap[parent] as number)) return
      swap(i, parent)
      i = parent
    }
  }
  const siftDown = (from: number) => {
    for (let i = from; ;) {
      let lowest = i
      const left = 2 * i + 1
      const right = left + 1
      if (left < heap.length && worse(heap[left] as number, heap[lowest] as number)) lowest = left
      if (right < heap.length && worse(heap[right] as number, heap[lowest] as number))
        lowest = right
      if (lowest === i) return
      swap(i, lowest)
      i = lowest
    }
  }
  return {
    offer(item: number): void {
      if (limit <= 0) return
      if (heap.length < limit) {
        heap.push(item)
        siftUp(heap.length - 1)
      } else if (worse(heap[0] as number, item)) {
        heap[0] = item
        siftDown(0)
      }
    },
    sorted(): number[] {
      return heap.sort((a, b) => (worse(a, b) ? 1 : worse(b, a) ? -1 : 0))
    },
  }
}

/** The row of one file; `folders` caches folder paths between calls. */
function fileRow(store: TreeStore, file: number, folders: Map<number, string>): TopFileRow {
  const parent = store.fileParent(file)
  let path = folders.get(parent)
  if (path === undefined) {
    path = store.folderPath(parent)
    folders.set(parent, path)
  }
  return {
    id: `f${file}`,
    name: store.fileName(file),
    folder: path,
    size: store.fileSize(file),
    allocated: store.fileAllocated(file),
    modifiedMs: store.fileModified(file),
  }
}

/**
 * The `limit` biggest files below `folder`, biggest first; equal sizes keep the file that was
 * scanned first. A `filter` keeps only the files of one extension or one age bucket.
 */
export function topFiles(
  store: TreeStore,
  folder: number,
  rankBy: 'size' | 'allocated',
  limit: number,
  filter: TopFilter | null = null,
  nowMs = Date.now(),
): TopFileRow[] {
  const best = topN(limit, (file) =>
    rankBy === 'allocated' ? store.fileAllocated(file) : store.fileSize(file),
  )
  const keeps = (file: number): boolean => {
    if (filter === null) return true
    if (filter.by === 'ext') return fileExtension(store.fileName(file)) === filter.ext
    return AGE_BUCKETS[bucketOf(store.fileModified(file), nowMs)]?.id === filter.bucket
  }
  forEachFile(store, folder, (file) => {
    if (keeps(file)) best.offer(file)
  })
  const folders = new Map<number, string>()
  return best.sorted().map((file) => fileRow(store, file, folders))
}

/**
 * Whether `name` fits `pattern`, where `*` is any run of characters and `?` one character. Both
 * are already lower case. Walks the name once with one saved star, so a pattern full of stars
 * cannot make it backtrack for long (a regular expression could).
 */
export function globMatch(pattern: string, name: string): boolean {
  let p = 0
  let n = 0
  let star = -1
  let mark = 0
  while (n < name.length) {
    const c = pattern[p]
    if (c === '*') {
      star = p
      p += 1
      mark = n
    } else if (c !== undefined && (c === '?' || c === name[n])) {
      p += 1
      n += 1
    } else if (star !== -1) {
      p = star + 1
      mark += 1
      n = mark
    } else return false
  }
  while (pattern[p] === '*') p += 1
  return p === pattern.length
}

/**
 * Every folder and file below `folder` that passes all of `criteria`: the `limit` biggest in
 * `rankBy` size (folders before files of the same size, then scan order) and the number of all
 * matches. A folder's age is its rolled-up modified time; an unknown time (0) counts as oldest.
 */
export function searchNodes(
  store: TreeStore,
  folder: number,
  criteria: SearchCriteria,
  rankBy: 'size' | 'allocated',
  limit: number,
  nowMs: number,
): SearchResult {
  const lower = criteria.text.toLowerCase()
  const wildcard = lower.includes('*') || lower.includes('?')
  const nameFits = (name: string) => {
    if (lower === '') return true
    const folded = name.toLowerCase()
    return wildcard ? globMatch(lower, folded) : folded.includes(lower)
  }
  const allocated = rankBy === 'allocated'
  const oldestMs = nowMs - criteria.olderThanDays * DAY_MS
  const oldEnough = (modifiedMs: number) =>
    criteria.olderThanDays === 0 || modifiedMs === 0 || modifiedMs <= oldestMs
  const categoryIndex =
    criteria.category === 'all' ? -1 : FILE_CATEGORIES.indexOf(criteria.category)
  // Files are numbered after the folders, so both fit one heap and folders win a tie.
  const offset = store.folderLength
  const sizeOf = (item: number) =>
    item < offset
      ? allocated
        ? store.folderAllocated(item)
        : store.folderSize(item)
      : allocated
        ? store.fileAllocated(item - offset)
        : store.fileSize(item - offset)
  const best = topN(limit, sizeOf)
  let total = 0
  if (criteria.show !== 'files' && criteria.category === 'all') {
    forEachFolder(store, folder, (index) => {
      if (
        sizeOf(index) < criteria.minBytes ||
        !oldEnough(store.folderModified(index)) ||
        !nameFits(store.folderName(index))
      )
        return
      total += 1
      best.offer(index)
    })
  }
  if (criteria.show !== 'folders') {
    forEachFile(store, folder, (file) => {
      if (
        sizeOf(offset + file) < criteria.minBytes ||
        (categoryIndex !== -1 && store.fileCategoryOf(file) !== categoryIndex) ||
        !oldEnough(store.fileModified(file)) ||
        !nameFits(store.fileName(file))
      )
        return
      total += 1
      best.offer(offset + file)
    })
  }
  const folders = new Map<number, string>()
  const rows = best.sorted().map((item): SearchRow => {
    if (item >= offset) return { ...fileRow(store, item - offset, folders), isFolder: false }
    return {
      id: `d${item}`,
      name: store.folderName(item),
      folder: store.folderPath(store.folderParent(item)),
      size: store.folderSize(item),
      allocated: store.folderAllocated(item),
      modifiedMs: store.folderModified(item),
      isFolder: true,
    }
  })
  return { rows, total }
}

/**
 * The known cache, temp and build folders below `folder` (see `cleanupItem`), biggest first. A
 * match is not entered, so a node_modules inside a node_modules is not counted twice. `folder`
 * itself is never a row.
 */
export function cleanupFolders(
  store: TreeStore,
  folder: number,
  rankBy: 'size' | 'allocated',
  limit: number,
): CleanupRow[] {
  const found: CleanupRow[] = []
  const pending = [...store.childFolders(folder)]
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    const name = store.folderName(next)
    const item = cleanupItem(
      name,
      () => store.folderPath(next as number),
      () => Array.from(store.filesIn(store.folderParent(next as number)), (f) => store.fileName(f)),
    )
    if (item === undefined) {
      for (const child of store.childFolders(next)) pending.push(child)
      continue
    }
    found.push({
      id: `d${next}`,
      itemId: item.id,
      safety: item.safety,
      name,
      folder: store.folderPath(store.folderParent(next)),
      size: store.folderSize(next),
      allocated: store.folderAllocated(next),
      modifiedMs: store.folderModified(next),
    })
  }
  return found.sort((a, b) => b[rankBy] - a[rankBy] || a.id.localeCompare(b.id)).slice(0, limit)
}

/**
 * The path and size of the biggest folders of the whole tree (the root included), for the next scan
 * of the same place to be compared with: at least `SNAPSHOT_MIN_BYTES` each, at most
 * `SNAPSHOT_MAX_FOLDERS`, biggest first.
 */
export function folderSnapshot(store: TreeStore): FolderSnapshot {
  const big: number[] = []
  for (let index = 0; index < store.folderLength; index += 1) {
    if (store.isLiveFolder(index) && store.folderSize(index) >= SNAPSHOT_MIN_BYTES) big.push(index)
  }
  big.sort((a, b) => store.folderSize(b) - store.folderSize(a) || a - b)
  return big
    .slice(0, SNAPSHOT_MAX_FOLDERS)
    .map((index) => [store.folderPath(index), store.folderSize(index)])
}

/**
 * Bytes per file extension below `folder`, biggest first (ties by extension). Files without an
 * extension are one `none` row. When there are more than `limit` groups, the rest are summed into
 * one `other` row after the first `limit`.
 */
export function typeBreakdown(store: TreeStore, folder: number, limit: number): TypeRow[] {
  const groups = new Map<string, TypeRow>()
  forEachFile(store, folder, (file) => {
    const ext = fileExtension(store.fileName(file))
    let group = groups.get(ext)
    if (group === undefined) {
      group = {
        kind: ext === '' ? 'none' : 'extension',
        ext,
        category: FILE_CATEGORIES[store.fileCategoryOf(file)] ?? 'other',
        size: 0,
        allocated: 0,
        files: 0,
      }
      groups.set(ext, group)
    }
    group.size += store.fileSize(file)
    group.allocated += store.fileAllocated(file)
    group.files += 1
  })
  const rows = [...groups.values()].sort((a, b) => b.size - a.size || a.ext.localeCompare(b.ext))
  if (rows.length <= limit) return rows
  const rest: TypeRow = { kind: 'other', ext: '', category: null, size: 0, allocated: 0, files: 0 }
  for (const row of rows.slice(limit)) {
    rest.size += row.size
    rest.allocated += row.allocated
    rest.files += row.files
  }
  return [...rows.slice(0, limit), rest]
}

/** Index into `AGE_BUCKETS` for a file modified at `modifiedMs`, seen at `nowMs`. */
function bucketOf(modifiedMs: number, nowMs: number): number {
  if (modifiedMs === 0 || modifiedMs > nowMs + DAY_MS) return AGE_BUCKETS.length - 1
  const ageMs = nowMs - modifiedMs
  const edge = AGE_EDGES_DAYS.findIndex((days) => ageMs < days * DAY_MS)
  return edge === -1 ? AGE_EDGES_DAYS.length : edge
}

/** Bytes per modification-age bucket below `folder`: always all 8 buckets, in display order. */
export function ageBreakdown(store: TreeStore, folder: number, nowMs: number): AgeRow[] {
  const rows: AgeRow[] = AGE_BUCKETS.map((bucket) => ({
    ...bucket,
    size: 0,
    allocated: 0,
    files: 0,
  }))
  forEachFile(store, folder, (file) => {
    const row = rows[bucketOf(store.fileModified(file), nowMs)]
    if (row === undefined) return
    row.size += store.fileSize(file)
    row.allocated += store.fileAllocated(file)
    row.files += 1
  })
  return rows
}

/**
 * The side views of one tree, with their last results kept until the tree changes
 * (`store.version`), the way the treemap layout is kept. A node that is gone gives `null`; a
 * file or "[N files]" row stands for its folder.
 */
export class SideViews {
  private version = -1
  private readonly cache = new Map<string, unknown>()

  constructor(
    private readonly store: TreeStore,
    private readonly nowMs: () => number = Date.now,
  ) {}

  topFiles(nodeId: NodeId, mode: SizeMode, filter: TopFilter | null = null): TopFileRow[] | null {
    const rankBy = rankByOf(mode)
    return this.answer(nodeId, `top:${rankBy}:${JSON.stringify(filter)}`, (folder) =>
      topFiles(this.store, folder, rankBy, TOP_FILES_LIMIT, filter, this.nowMs()),
    )
  }

  types(nodeId: NodeId): TypeRow[] | null {
    return this.answer(nodeId, 'types', (folder) =>
      typeBreakdown(this.store, folder, TYPE_ROWS_LIMIT),
    )
  }

  age(nodeId: NodeId): AgeRow[] | null {
    return this.answer(nodeId, 'age', (folder) => ageBreakdown(this.store, folder, this.nowMs()))
  }

  cleanup(nodeId: NodeId, mode: SizeMode): CleanupRow[] | null {
    const rankBy = rankByOf(mode)
    return this.answer(nodeId, `cleanup:${rankBy}`, (folder) =>
      cleanupFolders(this.store, folder, rankBy, TOP_FILES_LIMIT),
    )
  }

  search(nodeId: NodeId, mode: SizeMode, criteria: SearchCriteria): SearchResult | null {
    const rankBy = rankByOf(mode)
    return this.answer(nodeId, `search:${rankBy}:${JSON.stringify(criteria)}`, (folder) =>
      searchNodes(this.store, folder, criteria, rankBy, TOP_FILES_LIMIT, this.nowMs()),
    )
  }

  private answer<T>(nodeId: NodeId, kind: string, compute: (folder: number) => T): T | null {
    const ref = resolveNode(this.store, nodeId)
    if (ref === null) return null
    const folder = folderOf(this.store, ref)
    if (this.version !== this.store.version) {
      this.cache.clear()
      this.version = this.store.version
    }
    const key = `${kind}:${folder}`
    if (this.cache.has(key)) return this.cache.get(key) as T
    const result = compute(folder)
    if (this.cache.size >= CACHE_SIZE) this.cache.delete(this.cache.keys().next().value as string)
    this.cache.set(key, result)
    return result
  }
}
