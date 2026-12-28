import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { SNAPSHOT_MAX_FOLDERS } from '@shared/folder-changes'
import { AGE_BUCKETS, type SearchCriteria } from '@shared/tree-types'
import {
  ageBreakdown,
  cleanupFolders,
  folderSnapshot,
  globMatch,
  rankByOf,
  searchNodes,
  SideViews,
  topFiles,
  typeBreakdown,
} from './side-views'
import { TreeStore } from './tree-store'

const ROOT = 'C:\\Data'
const DAY = 86_400_000
/** A whole number of seconds, because the store keeps modification times in seconds. */
const NOW = Date.UTC(2026, 10, 28, 12)

/**
 * Data
 *   A
 *     big.MP4 3000 (f0)
 *     B: mid.jpg 1500 (f1), tie.jpg 1500 (f2)
 *   C: tiny.txt 10 (f3)
 *   root.bin 2000 (f4)
 */
function sample() {
  const store = new TreeStore(ROOT, 1024)
  const a = store.folder(0, 'A', 0)
  const b = store.folder(a, 'B', 0)
  const c = store.folder(0, 'C', 0)
  store.file(a, 3000, 'big.MP4', NOW)
  store.file(b, 1500, 'mid.jpg', NOW)
  store.file(b, 1500, 'tie.jpg', NOW)
  store.file(c, 10, 'tiny.txt', NOW)
  store.file(0, 2000, 'root.bin', NOW)
  return { store, a, b, c }
}

const ids = (rows: Array<{ id: string }>) => rows.map((row) => row.id)

describe('topFiles', () => {
  it('lists the biggest files first and keeps the earlier file on a tie', () => {
    const { store } = sample()
    expect(ids(topFiles(store, 0, 'size', 10))).toEqual(['f0', 'f4', 'f1', 'f2', 'f3'])
    expect(ids(topFiles(store, 0, 'size', 2))).toEqual(['f0', 'f4'])
    expect(topFiles(store, 0, 'size', 0)).toEqual([])
  })

  it('ranks by allocated size (whole clusters) when asked', () => {
    const { store } = sample()
    // Allocated: f0 3072, f1 2048, f2 2048, f4 2048, f3 1024.
    expect(ids(topFiles(store, 0, 'allocated', 10))).toEqual(['f0', 'f1', 'f2', 'f4', 'f3'])
  })

  it('describes each row and covers only the subtree of the folder', () => {
    const { store, a } = sample()
    const rows = topFiles(store, a, 'size', 10)
    expect(ids(rows)).toEqual(['f0', 'f1', 'f2'])
    expect(rows[0]).toEqual({
      id: 'f0',
      name: 'big.MP4',
      folder: path.join(ROOT, 'A'),
      size: 3000,
      allocated: 3072,
      modifiedMs: NOW,
    })
    expect(rows[1]?.folder).toBe(path.join(ROOT, 'A', 'B'))
  })

  it('matches a full sort for many files, with and without the root shortcut', () => {
    const store = new TreeStore(ROOT, 4096)
    const sub = store.folder(0, 'Sub', 0)
    const sizes: number[] = []
    for (let i = 0; i < 300; i += 1) {
      const size = (i * 7919) % 211 // many ties
      sizes.push(size)
      store.file(i % 2 === 0 ? sub : 0, size, `f${i}.dat`, NOW)
    }
    const expected = sizes
      .map((size, index) => ({ size, index }))
      .sort((x, y) => y.size - x.size || x.index - y.index)
      .slice(0, 25)
      .map((entry) => `f${entry.index}`)
    expect(ids(topFiles(store, 0, 'size', 25))).toEqual(expected)
  })

  it('leaves out files of a folder that was reset', () => {
    const { store, a } = sample()
    store.resetFolder(a)
    expect(ids(topFiles(store, 0, 'size', 10))).toEqual(['f4', 'f3'])
  })

  it('keeps only the files of one extension, whatever its case, or of none', () => {
    const { store } = sample()
    store.file(0, 5, 'README', NOW)
    expect(ids(topFiles(store, 0, 'size', 10, { by: 'ext', ext: 'mp4' }))).toEqual(['f0'])
    expect(ids(topFiles(store, 0, 'size', 10, { by: 'ext', ext: 'jpg' }))).toEqual(['f1', 'f2'])
    expect(ids(topFiles(store, 0, 'size', 10, { by: 'ext', ext: '' }))).toEqual(['f5'])
    expect(topFiles(store, 0, 'size', 10, { by: 'ext', ext: 'zip' })).toEqual([])
  })

  it('keeps only the files of one age bucket, with the same edges as the Age view', () => {
    const store = new TreeStore(ROOT, 1024)
    store.file(0, 10, 'new.dat', NOW - 2 * DAY)
    store.file(0, 20, 'quarter.dat', NOW - 60 * DAY)
    store.file(0, 30, 'old.dat', NOW - 3 * 365 * DAY)
    store.file(0, 40, 'unknown.dat', 0)
    const named = (bucket: (typeof AGE_BUCKETS)[number]['id']) =>
      topFiles(store, 0, 'size', 10, { by: 'age', bucket }, NOW).map((row) => row.name)
    expect(named('last-30-days')).toEqual(['new.dat'])
    expect(named('months-1-3')).toEqual(['quarter.dat'])
    expect(named('years-2-5')).toEqual(['old.dat'])
    expect(named('unknown')).toEqual(['unknown.dat'])
    expect(named('over-5-years')).toEqual([])
    // Every file is in exactly one bucket, so the filters together list them all.
    const all = AGE_BUCKETS.flatMap((bucket) => named(bucket.id))
    expect(all.sort()).toEqual(['new.dat', 'old.dat', 'quarter.dat', 'unknown.dat'])
  })
})

describe('typeBreakdown', () => {
  function extensions() {
    const store = new TreeStore(ROOT, 1024)
    store.file(0, 100, 'a.JPG', NOW)
    store.file(0, 50, 'b.jpg', NOW)
    store.file(0, 10, '.gitignore', NOW)
    store.file(0, 5, 'README', NOW)
    store.file(0, 1, 'dot.', NOW)
    store.file(0, 200, 'x.tar.gz', NOW)
    store.file(0, 7, 'c.xyz1', NOW)
    return store
  }

  it('groups by lower-case extension, biggest first, with files without one together', () => {
    expect(typeBreakdown(extensions(), 0, 500)).toEqual([
      { kind: 'extension', ext: 'gz', category: 'archive', size: 200, allocated: 1024, files: 1 },
      { kind: 'extension', ext: 'jpg', category: 'image', size: 150, allocated: 2048, files: 2 },
      { kind: 'none', ext: '', category: 'other', size: 16, allocated: 3072, files: 3 },
      { kind: 'extension', ext: 'xyz1', category: 'other', size: 7, allocated: 1024, files: 1 },
    ])
  })

  it('sums the groups beyond the limit into one "other" row', () => {
    expect(typeBreakdown(extensions(), 0, 2)).toEqual([
      { kind: 'extension', ext: 'gz', category: 'archive', size: 200, allocated: 1024, files: 1 },
      { kind: 'extension', ext: 'jpg', category: 'image', size: 150, allocated: 2048, files: 2 },
      { kind: 'other', ext: '', category: null, size: 23, allocated: 4096, files: 4 },
    ])
  })

  it('covers only the subtree of the folder', () => {
    const { store, c } = sample()
    expect(typeBreakdown(store, c, 500).map((row) => row.ext)).toEqual(['txt'])
  })
})

describe('ageBreakdown', () => {
  it('puts files in the right bucket at every edge and keeps all 8 buckets in order', () => {
    const store = new TreeStore(ROOT, 1024)
    const at = (ageMs: number) => store.file(0, 100, `f${store.fileLength}.dat`, NOW - ageMs)
    at(30 * DAY - 1000) // just under 30 days
    at(30 * DAY)
    at(91 * DAY)
    at(182 * DAY)
    at(365 * DAY)
    at(730 * DAY)
    at(1826 * DAY)
    at(-12 * 3_600_000) // modified 12 hours in the future: still "Last 30 days"
    store.file(0, 100, 'zero.dat', 0)
    store.file(0, 100, 'future.dat', NOW + 2 * DAY)
    const rows = ageBreakdown(store, 0, NOW)
    expect(rows.map((row) => row.id)).toEqual(AGE_BUCKETS.map((bucket) => bucket.id))
    expect(rows.map((row) => row.label)).toContain('Unknown date')
    expect(rows.map((row) => row.files)).toEqual([2, 1, 1, 1, 1, 1, 1, 2])
    expect(rows[0]).toMatchObject({ size: 200, allocated: 2048 })
  })

  it('lists empty buckets too', () => {
    const rows = ageBreakdown(new TreeStore(ROOT, 1024), 0, NOW)
    expect(rows).toHaveLength(8)
    expect(rows.every((row) => row.files === 0 && row.size === 0)).toBe(true)
  })
})

describe('folderSnapshot', () => {
  const MB = 1_048_576

  it('lists the root and the folders of at least 1 MB, biggest first, with whole-folder sizes', () => {
    const store = new TreeStore(ROOT, 1024)
    const big = store.folder(0, 'Big', NOW)
    const inner = store.folder(big, 'Inner', NOW)
    const small = store.folder(0, 'Small', NOW)
    store.file(inner, 3 * MB, 'a.bin', NOW)
    store.file(big, 2 * MB, 'b.bin', NOW)
    store.file(small, 10, 'c.txt', NOW)
    expect(folderSnapshot(store)).toEqual([
      [ROOT, 5 * MB + 10],
      [path.join(ROOT, 'Big'), 5 * MB],
      [path.join(ROOT, 'Big', 'Inner'), 3 * MB],
    ])
  })

  it('leaves out a folder that was reset and gives only the root for an empty tree', () => {
    const store = new TreeStore(ROOT, 1024)
    const folder = store.folder(0, 'Gone', NOW)
    store.file(folder, 2 * MB, 'a.bin', NOW)
    store.resetFolder(folder)
    expect(folderSnapshot(store)).toEqual([])
    store.file(0, MB, 'root.bin', NOW)
    expect(folderSnapshot(store)).toEqual([[ROOT, MB]])
  })

  it('keeps only the biggest SNAPSHOT_MAX_FOLDERS folders, the root first', () => {
    const store = new TreeStore(ROOT, 1024)
    const extra = 100
    for (let i = 0; i < SNAPSHOT_MAX_FOLDERS + extra; i += 1) {
      store.file(store.folder(0, `f${i}`, NOW), MB + i, 'a.bin', NOW)
    }
    const snapshot = folderSnapshot(store)
    expect(snapshot).toHaveLength(SNAPSHOT_MAX_FOLDERS)
    expect(snapshot[0]?.[0]).toBe(ROOT)
    // The root is the biggest and stays; folders 0..extra, the smallest extra + 1, are cut.
    expect(snapshot.at(-1)).toEqual([path.join(ROOT, `f${extra + 1}`), MB + extra + 1])
  })
})

describe('SideViews', () => {
  it('maps the Mode to the ranking: allocated for Allocated, size for the others', () => {
    expect(rankByOf('allocated')).toBe('allocated')
    expect(['size', 'files', 'percent'].map((mode) => rankByOf(mode as 'size'))).toEqual([
      'size',
      'size',
      'size',
    ])
  })

  it('answers for a folder, a "[N files]" row and a file as for their folder', () => {
    const { store, a } = sample()
    const views = new SideViews(store, () => NOW)
    expect(ids(views.topFiles(`d${a}`, 'size') ?? [])).toEqual(['f0', 'f1', 'f2'])
    expect(ids(views.topFiles(`g${a}`, 'size') ?? [])).toEqual(['f0', 'f1', 'f2'])
    expect(ids(views.topFiles('f0', 'size') ?? [])).toEqual(['f0', 'f1', 'f2'])
    expect(views.types('d0')?.map((row) => row.ext)).toEqual(['jpg', 'mp4', 'bin', 'txt'])
    expect(views.age('d0')?.[0]?.files).toBe(5)
  })

  it('answers null for a node that does not exist', () => {
    const { store } = sample()
    const views = new SideViews(store, () => NOW)
    expect(views.topFiles('d99', 'size')).toBeNull()
    expect(views.types('f99')).toBeNull()
    expect(views.age('../x')).toBeNull()
  })

  it('keeps a result per filter as well', () => {
    const { store } = sample()
    const views = new SideViews(store, () => NOW)
    const all = views.topFiles('d0', 'size')
    const jpgs = views.topFiles('d0', 'size', { by: 'ext', ext: 'jpg' })
    expect(ids(jpgs ?? [])).toEqual(['f1', 'f2'])
    expect(views.topFiles('d0', 'size', null)).toBe(all)
    expect(views.topFiles('d0', 'size', { by: 'ext', ext: 'jpg' })).toBe(jpgs)
    expect(views.topFiles('d0', 'size', { by: 'age', bucket: 'last-30-days' })).not.toBe(all)
  })

  it('keeps a result until the tree changes, per folder and ranking', () => {
    const { store, a } = sample()
    const views = new SideViews(store, () => NOW)
    const first = views.topFiles('d0', 'size')
    expect(views.topFiles('d0', 'files')).toBe(first) // the same ranking
    expect(views.topFiles('d0', 'allocated')).not.toBe(first)
    expect(views.topFiles(`d${a}`, 'size')).not.toBe(first)
    expect(views.topFiles('d0', 'size')).toBe(first)
    store.file(0, 9999, 'new.bin', NOW)
    const second = views.topFiles('d0', 'size')
    expect(second).not.toBe(first)
    expect(second?.[0]?.name).toBe('new.bin')
  })
})

const BASE: SearchCriteria = {
  text: '',
  minBytes: 0,
  category: 'all',
  olderThanDays: 0,
  show: 'all',
}
const search = (
  store: TreeStore,
  over: Partial<SearchCriteria>,
  limit = 100,
  folder = 0,
  rankBy: 'size' | 'allocated' = 'size',
) => searchNodes(store, folder, { ...BASE, ...over }, rankBy, limit, NOW)

describe('globMatch', () => {
  it('matches the whole name with * and ?', () => {
    expect(globMatch('*.jpg', 'mid.jpg')).toBe(true)
    expect(globMatch('mi?.jpg', 'mid.jpg')).toBe(true)
    expect(globMatch('mi?', 'mid.jpg')).toBe(false)
    expect(globMatch('*', '')).toBe(true)
    expect(globMatch('a*b*c', 'axxbyyc')).toBe(true)
    expect(globMatch('a*b*c', 'axxbyy')).toBe(false)
  })

  it('stays fast on a pattern built to make a regular expression backtrack', () => {
    const started = performance.now()
    expect(globMatch('*a*a*a*a*a*a*a*a*a*a*b', 'a'.repeat(200))).toBe(false)
    expect(performance.now() - started).toBeLessThan(50)
  })
})

describe('searchNodes', () => {
  it('matches a substring ignoring case, for files and folders', () => {
    const { store } = sample()
    expect(ids(search(store, { text: 'MID' }).rows)).toEqual(['f1'])
    expect(ids(search(store, { text: 'jpg' }).rows)).toEqual(['f1', 'f2'])
    expect(ids(search(store, { text: 'b' }).rows)).toEqual(['d2', 'f0', 'f4'])
  })

  it('treats * and ? as a wildcard over the whole name', () => {
    const { store } = sample()
    expect(ids(search(store, { text: '*.JPG' }).rows)).toEqual(['f1', 'f2'])
    expect(ids(search(store, { text: 'big.mp?' }).rows)).toEqual(['f0'])
    expect(search(store, { text: 'mi?' }).rows).toEqual([])
  })

  it('takes every other character literally', () => {
    const store = new TreeStore(ROOT, 1024)
    store.file(0, 10, 'a+b(1).txt', NOW)
    store.file(0, 20, 'aab.txt', NOW)
    store.file(0, 30, 'x[1].txt', NOW)
    expect(ids(search(store, { text: 'a+b' }).rows)).toEqual(['f0'])
    expect(ids(search(store, { text: '(1)' }).rows)).toEqual(['f0'])
    expect(ids(search(store, { text: '[1]' }).rows)).toEqual(['f2'])
    expect(ids(search(store, { text: 'a.b' }).rows)).toEqual([])
    expect(ids(search(store, { text: 'x[?].txt' }).rows)).toEqual(['f2'])
  })

  it('filters by size in the ranking size, and ranks by it', () => {
    const { store } = sample()
    expect(ids(search(store, { minBytes: 1048576 }).rows)).toEqual([])
    const big = new TreeStore(ROOT, 4096)
    big.file(0, 2 * 1048576, 'a.bin', NOW)
    big.file(0, 100, 'b.bin', NOW) // 4096 allocated
    expect(ids(search(big, { minBytes: 1048576 }).rows)).toEqual(['f0'])
    expect(ids(search(big, {}, 100, 0, 'allocated').rows)).toEqual(['f0', 'f1'])
    const clustered = new TreeStore(ROOT, 1048576)
    clustered.file(0, 100, 'c.bin', NOW) // 1 MB allocated
    expect(ids(search(clustered, { minBytes: 1048576 }, 100, 0, 'size').rows)).toEqual([])
    expect(ids(search(clustered, { minBytes: 1048576 }, 100, 0, 'allocated').rows)).toEqual(['f0'])
  })

  it('filters by type (files only) and by Show', () => {
    const { store } = sample()
    expect(ids(search(store, { category: 'image' }).rows)).toEqual(['f1', 'f2'])
    expect(ids(search(store, { category: 'video', show: 'folders' }).rows)).toEqual([])
    expect(ids(search(store, { show: 'folders' }).rows)).toEqual(['d1', 'd2', 'd3'])
    expect(ids(search(store, { show: 'files', minBytes: 0 }).rows)).toEqual([
      'f0',
      'f4',
      'f1',
      'f2',
      'f3',
    ])
  })

  it('puts folders before files of the same size and ties by scan order', () => {
    const { store } = sample()
    const all = search(store, {}).rows
    expect(ids(all)).toEqual(['d1', 'd2', 'f0', 'f4', 'f1', 'f2', 'd3', 'f3'])
    expect(all.filter((row) => row.isFolder).map((row) => row.name)).toEqual(['A', 'B', 'C'])
  })

  it('filters by age with the unknown date counting as oldest', () => {
    const store = new TreeStore(ROOT, 1024)
    store.file(0, 10, 'new.txt', NOW - 5 * DAY)
    store.file(0, 20, 'mid.txt', NOW - 100 * DAY)
    store.file(0, 30, 'old.txt', NOW - 800 * DAY)
    store.file(0, 40, 'unknown.txt', 0)
    expect(ids(search(store, { olderThanDays: 30 }).rows)).toEqual(['f3', 'f2', 'f1'])
    expect(ids(search(store, { olderThanDays: 182 }).rows)).toEqual(['f3', 'f2'])
    expect(ids(search(store, { olderThanDays: 1826 }).rows)).toEqual(['f3'])
  })

  it('combines filters and searches only below the folder, not the folder itself', () => {
    const { store, a } = sample()
    expect(ids(search(store, {}, 100, a).rows)).toEqual(['d2', 'f0', 'f1', 'f2'])
    expect(ids(search(store, { text: 'jpg', minBytes: 0, show: 'files' }, 100, a).rows)).toEqual([
      'f1',
      'f2',
    ])
  })

  it('caps the rows and still counts every match', () => {
    const { store } = sample()
    const result = search(store, { show: 'files' }, 2)
    expect(ids(result.rows)).toEqual(['f0', 'f4'])
    expect(result.total).toBe(5)
    expect(search(store, { show: 'files' }, 0)).toEqual({ rows: [], total: 5 })
  })

  it('fills the row fields of a file and of a folder', () => {
    const { store } = sample()
    const rows = search(store, { text: 'big' }).rows
    expect(rows[0]).toMatchObject({
      id: 'f0',
      name: 'big.MP4',
      folder: path.join(ROOT, 'A'),
      size: 3000,
      isFolder: false,
    })
    const folder = search(store, { text: 'A', show: 'folders' }).rows[0]
    expect(folder).toMatchObject({ id: 'd1', name: 'A', folder: ROOT, size: 6000, isFolder: true })
  })
})

describe('SideViews.search', () => {
  it('answers through the cache and gives null for a node that is gone', () => {
    const { store } = sample()
    const views = new SideViews(store, () => NOW)
    const first = views.search('d0', 'size', { ...BASE, text: 'jpg' })
    expect(first?.total).toBe(2)
    expect(views.search('d0', 'size', { ...BASE, text: 'jpg' })).toBe(first)
    expect(views.search('d0', 'size', { ...BASE, text: 'tiny' })?.total).toBe(1)
    expect(views.search('d99', 'size', BASE)).toBeNull()
  })
})

describe('cleanupFolders', () => {
  /**
   * Data
   *   App: App.csproj, bin (a.dll 500), src (node_modules (x.js 100, node_modules (y.js 50)))
   *   Users\Ann\AppData\Local\Temp: t.tmp 4000
   *   Misc: bin (tool.exe 900), Temp (keep.txt 800)
   */
  function project() {
    const store = new TreeStore(ROOT, 1024)
    const app = store.folder(0, 'App', 0)
    store.file(app, 10, 'App.csproj', NOW)
    const bin = store.folder(app, 'bin', 0)
    store.file(bin, 500, 'a.dll', NOW)
    const src = store.folder(app, 'src', 0)
    const modules = store.folder(src, 'node_modules', 0)
    store.file(modules, 100, 'x.js', NOW)
    const inner = store.folder(modules, 'node_modules', 0)
    store.file(inner, 50, 'y.js', NOW)
    let at = 0
    for (const name of ['Users', 'Ann', 'AppData', 'Local', 'Temp']) at = store.folder(at, name, 0)
    store.file(at, 4000, 't.tmp', NOW)
    const misc = store.folder(0, 'Misc', 0)
    store.file(store.folder(misc, 'bin', 0), 900, 'tool.exe', NOW)
    store.file(store.folder(misc, 'Temp', 0), 800, 'keep.txt', NOW)
    return { store, app }
  }

  it('lists known folders biggest first and counts a nested match once', () => {
    const { store } = project()
    const rows = cleanupFolders(store, 0, 'size', 10)
    expect(rows.map((row) => [row.name, row.itemId, row.size])).toEqual([
      ['Temp', 'userTemp', 4000],
      ['bin', 'dotnetBuild', 500],
      ['node_modules', 'nodeModules', 150],
    ])
  })

  it('leaves out look-alikes, caps the rows and covers only the subtree', () => {
    const { store, app } = project()
    const names = cleanupFolders(store, 0, 'size', 10).map((row) => row.folder)
    expect(names).not.toContain(String.raw`C:\Data\Misc`)
    expect(cleanupFolders(store, 0, 'size', 1)).toHaveLength(1)
    expect(cleanupFolders(store, app, 'size', 10).map((row) => row.name)).toEqual([
      'bin',
      'node_modules',
    ])
    expect(cleanupFolders(store, 0, 'size', 0)).toEqual([])
  })

  it('fills the fields of a row and answers through SideViews', () => {
    const { store } = project()
    const row = cleanupFolders(store, 0, 'allocated', 10)[0]!
    expect(row).toMatchObject({
      id: expect.stringMatching(/^d\d+$/),
      itemId: 'userTemp',
      safety: 'safe',
      name: 'Temp',
      folder: String.raw`C:\Data\Users\Ann\AppData\Local`,
      size: 4000,
      allocated: 4096,
    })
    const views = new SideViews(store, () => NOW)
    expect(views.cleanup('d0', 'size')).toEqual(cleanupFolders(store, 0, 'size', 1000))
    expect(views.cleanup('d999', 'size')).toBeNull()
  })
})
