/** The folders of one finished scan that the next scan of the same place is compared with. */
export type FolderSnapshot = Array<[path: string, size: number]>

/** A folder smaller than this is left out of a snapshot (it is noise, and keeps the file small). */
export const SNAPSHOT_MIN_BYTES = 1_048_576
/** A snapshot keeps the biggest folders only. */
export const SNAPSHOT_MAX_FOLDERS = 20_000
/** A folder that changed by less than this is not a change worth listing. */
export const CHANGE_MIN_BYTES = 1_048_576
/** Rows the Changes view lists. */
export const CHANGES_LIMIT = 1000

/** A folder's size in the earlier scan and in this one; `change` is `now - before`. */
export interface ChangeRow {
  path: string
  before: number
  now: number
  change: number
}

/**
 * What the Changes view shows for a scan: the folders that changed since the last scan of the same
 * place (`previousAt` is when that scan finished), or why there is nothing to compare yet.
 */
export type ChangesResult =
  | { kind: 'compared'; previousAt: number; rows: ChangeRow[] }
  /** No earlier scan of this place was saved. */
  | { kind: 'first' }
  /** The scan has not finished, was canceled, or its folders could not be read. */
  | { kind: 'unavailable' }

/** The snapshot in `value` (read back from disk), or null when it is not one. */
export function parseSnapshotFolders(value: unknown): FolderSnapshot | null {
  if (!Array.isArray(value) || value.length > SNAPSHOT_MAX_FOLDERS) return null
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length !== 2) return null
    const [path, size] = entry as unknown[]
    if (typeof path !== 'string' || typeof size !== 'number' || !(size >= 0)) return null
  }
  return value as FolderSnapshot
}

/** The folder that holds `key` (a lower-case path), or null for a drive root. */
function parentKey(key: string): string | null {
  if (key.endsWith('\\')) return null
  const cut = key.lastIndexOf('\\')
  if (cut < 0) return null
  return cut <= 2 && key[1] === ':' ? key.slice(0, 3) : key.slice(0, cut)
}

/**
 * The folders whose size changed between two scans, biggest change first (growth and shrinkage
 * both). A folder missing from a snapshot counts as 0 there. Paths compare without regard to case.
 * A folder is left out when one of its own folders holds most (80 percent) of its change in the
 * same direction, so a chain such as `C:\Users`, `C:\Users\me`, `C:\Users\me\Downloads` shows the
 * folder where the change happened, not every level above it.
 */
export function diffFolders(
  before: FolderSnapshot,
  now: FolderSnapshot,
  limit = CHANGES_LIMIT,
): ChangeRow[] {
  const folders = new Map<string, { path: string; before: number; now: number }>()
  for (const [path, size] of before) folders.set(path.toLowerCase(), { path, before: size, now: 0 })
  for (const [path, size] of now) {
    const key = path.toLowerCase()
    const known = folders.get(key)
    if (known === undefined) folders.set(key, { path, before: 0, now: size })
    else {
      known.path = path
      known.now = size
    }
  }
  // The biggest change among the folders directly inside each folder, per direction.
  const biggestChild = new Map<string, { grew: number; shrank: number }>()
  for (const [key, row] of folders) {
    const parent = parentKey(key)
    if (parent === null) continue
    const change = row.now - row.before
    const held = biggestChild.get(parent) ?? { grew: 0, shrank: 0 }
    held.grew = Math.max(held.grew, change)
    held.shrank = Math.max(held.shrank, -change)
    biggestChild.set(parent, held)
  }
  const rows: ChangeRow[] = []
  for (const [key, row] of folders) {
    const change = row.now - row.before
    if (Math.abs(change) < CHANGE_MIN_BYTES) continue
    const child = biggestChild.get(key)
    const explained = change > 0 ? child?.grew : child?.shrank
    if (explained !== undefined && explained >= 0.8 * Math.abs(change)) continue
    rows.push({ path: row.path, before: row.before, now: row.now, change })
  }
  rows.sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.path.localeCompare(b.path))
  return rows.slice(0, limit)
}
