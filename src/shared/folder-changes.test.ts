import { describe, expect, it } from 'vitest'
import {
  CHANGE_MIN_BYTES,
  diffFolders,
  parseSnapshotFolders,
  SNAPSHOT_MAX_FOLDERS,
  type FolderSnapshot,
} from './folder-changes'

const MB = 1_048_576
const paths = (rows: ReturnType<typeof diffFolders>) => rows.map((row) => row.path)

describe('diffFolders', () => {
  it('lists growth and shrinkage, the biggest change first, with before, now and change', () => {
    const before: FolderSnapshot = [
      ['C:\\Data\\A', 100 * MB],
      ['C:\\Data\\B', 500 * MB],
    ]
    const now: FolderSnapshot = [
      ['C:\\Data\\A', 300 * MB],
      ['C:\\Data\\B', 400 * MB],
    ]
    expect(diffFolders(before, now)).toEqual([
      { path: 'C:\\Data\\A', before: 100 * MB, now: 300 * MB, change: 200 * MB },
      { path: 'C:\\Data\\B', before: 500 * MB, now: 400 * MB, change: -100 * MB },
    ])
  })

  it('treats a folder missing from one scan as 0 there, and ignores tiny changes', () => {
    const before: FolderSnapshot = [
      ['C:\\Data\\Gone', 50 * MB],
      ['C:\\Data\\Same', 80 * MB],
    ]
    const now: FolderSnapshot = [
      ['C:\\Data\\New', 70 * MB],
      ['C:\\Data\\Same', 80 * MB + CHANGE_MIN_BYTES - 1],
    ]
    expect(diffFolders(before, now)).toEqual([
      { path: 'C:\\Data\\New', before: 0, now: 70 * MB, change: 70 * MB },
      { path: 'C:\\Data\\Gone', before: 50 * MB, now: 0, change: -50 * MB },
    ])
  })

  it('compares paths without regard to case and shows the path of the newer scan', () => {
    const rows = diffFolders([['c:\\data\\photos', 10 * MB]], [['C:\\Data\\Photos', 60 * MB]])
    expect(rows).toEqual([
      { path: 'C:\\Data\\Photos', before: 10 * MB, now: 60 * MB, change: 50 * MB },
    ])
  })

  it('shows the folder where a change happened, not every level above it', () => {
    const before: FolderSnapshot = [
      ['C:\\', 900 * MB],
      ['C:\\Users', 500 * MB],
      ['C:\\Users\\me', 400 * MB],
      ['C:\\Users\\me\\Downloads', 100 * MB],
      ['C:\\Users\\me\\Docs', 300 * MB],
    ]
    const now: FolderSnapshot = [
      ['C:\\', 1900 * MB],
      ['C:\\Users', 1500 * MB],
      ['C:\\Users\\me', 1400 * MB],
      ['C:\\Users\\me\\Downloads', 1100 * MB],
      ['C:\\Users\\me\\Docs', 300 * MB],
    ]
    expect(paths(diffFolders(before, now))).toEqual(['C:\\Users\\me\\Downloads'])
  })

  it('keeps a folder whose change is spread over several folders, and one that grew while a child shrank', () => {
    const before: FolderSnapshot = [
      ['C:\\Apps', 100 * MB],
      ['C:\\Apps\\One', 50 * MB],
      ['C:\\Apps\\Two', 50 * MB],
      ['C:\\Mix', 100 * MB],
      ['C:\\Mix\\Down', 100 * MB],
    ]
    const now: FolderSnapshot = [
      ['C:\\Apps', 200 * MB],
      ['C:\\Apps\\One', 100 * MB],
      ['C:\\Apps\\Two', 100 * MB],
      ['C:\\Mix', 300 * MB],
      ['C:\\Mix\\Down', 20 * MB],
    ]
    // Apps grew 100 MB and neither child holds 80 of it. Mix grew 200 MB while its only folder
    // shrank, so the growth is in Mix's own files.
    expect(paths(diffFolders(before, now))).toEqual([
      'C:\\Mix',
      'C:\\Apps',
      'C:\\Mix\\Down',
      'C:\\Apps\\One',
      'C:\\Apps\\Two',
    ])
  })

  it('returns at most `limit` rows and nothing for two equal scans', () => {
    const many: FolderSnapshot = Array.from({ length: 5 }, (_, i) => [`C:\\F${i}`, (i + 5) * MB])
    expect(diffFolders([], many, 3)).toHaveLength(3)
    expect(diffFolders(many, many)).toEqual([])
  })
})

describe('parseSnapshotFolders', () => {
  it('accepts a list of [path, size]', () => {
    expect(parseSnapshotFolders([['C:\\A', 5]])).toEqual([['C:\\A', 5]])
    expect(parseSnapshotFolders([])).toEqual([])
  })

  it('accepts exactly SNAPSHOT_MAX_FOLDERS folders, and two such lists diff to the limit', () => {
    const full = (size: number): FolderSnapshot =>
      Array.from({ length: SNAPSHOT_MAX_FOLDERS }, (_, i) => [
        `C:\\Folder${i}\\Sub`,
        (i + 1) * size,
      ])
    const before = parseSnapshotFolders(full(MB))
    const after = parseSnapshotFolders(full(2 * MB))
    expect(before).toHaveLength(SNAPSHOT_MAX_FOLDERS)
    expect(diffFolders(before ?? [], after ?? [], 50)).toHaveLength(50)
  })

  it.each([
    null,
    'x',
    [['C:\\A']],
    [['C:\\A', '5']],
    [['C:\\A', -1]],
    [['C:\\A', Number.NaN]],
    [[5, 5]],
    [{}],
    Array.from({ length: SNAPSHOT_MAX_FOLDERS + 1 }, () => ['C:\\A', 1]),
  ])('refuses %j', (value) => {
    expect(parseSnapshotFolders(value)).toBeNull()
  })
})
