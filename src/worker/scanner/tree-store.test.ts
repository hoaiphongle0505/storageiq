import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { FILE_FLAG_CLOUD } from './walk'
import { allocatedSize, MAX_SCAN_ERRORS, scanErrorReason, TreeStore } from './tree-store'

const ROOT = 'C:\\Data'

/** Data\Photos\2024\{a 300, b 200}, Data\Photos\c 50, Data\notes 5. */
function sample() {
  const store = new TreeStore(ROOT, 4096)
  const photos = store.folder(0, 'Photos', 1_000)
  const year = store.folder(photos, '2024', 2_000)
  store.file(year, 300, 'a.jpg', 5_000)
  store.file(year, 200, 'b.jpg', 4_000)
  store.file(photos, 50, 'c.jpg', 3_000)
  store.file(0, 5, 'notes.txt', 9_000)
  return { store, photos, year }
}

describe('allocatedSize', () => {
  it.each([
    [0, 4096, 0],
    [1, 4096, 4096],
    [4096, 4096, 4096],
    [4097, 4096, 8192],
    [10_000, 512, 10_240],
    [123, 0, 123],
  ])('size %d with %d-byte clusters takes %d bytes', (size, cluster, expected) => {
    expect(allocatedSize(size, cluster)).toBe(expected)
  })
})

describe('TreeStore', () => {
  it('starts with only the root', () => {
    const store = new TreeStore(ROOT, 4096)
    expect(store.totals()).toEqual({ files: 0, folders: 0, bytes: 0, allocatedBytes: 0 })
    expect(store.folderName(0)).toBe(ROOT)
    expect(store.folderParent(0)).toBe(-1)
    expect(store.currentPath).toBe(ROOT)
    expect(store.folderLength).toBe(1)
  })

  it('bubbles size, allocated size and counts up to every ancestor', () => {
    const { store, photos, year } = sample()
    expect(store.folderSize(year)).toBe(500)
    expect(store.folderAllocated(year)).toBe(8192)
    expect(store.folderFiles(year)).toBe(2)
    expect(store.folderFolders(photos)).toBe(1)
    expect(store.folderSize(photos)).toBe(550)
    expect(store.folderAllocated(photos)).toBe(12_288)
    expect(store.totals()).toEqual({ files: 4, folders: 2, bytes: 555, allocatedBytes: 16_384 })
  })

  it('keeps the files directly in each folder as their own totals', () => {
    const { store, photos } = sample()
    expect(store.directFiles(photos)).toBe(1)
    expect(store.directSize(photos)).toBe(50)
    expect(store.directAllocated(photos)).toBe(4096)
    expect(store.directModified(photos)).toBe(3_000)
    expect(store.directFiles(0)).toBe(1)
  })

  it('takes the newest modification time below each folder', () => {
    const { store, photos, year } = sample()
    expect(store.folderModified(year)).toBe(5_000)
    expect(store.folderModified(photos)).toBe(5_000)
    expect(store.folderModified(0)).toBe(9_000)
  })

  it('lists children and files and builds full paths', () => {
    const { store, photos, year } = sample()
    expect(store.childFolders(0)).toEqual([photos])
    expect(store.childFolders(photos)).toEqual([year])
    expect(
      store
        .filesIn(year)
        .map((f) => store.fileName(f))
        .sort(),
    ).toEqual(['a.jpg', 'b.jpg'])
    expect(store.folderPath(year)).toBe(path.join(ROOT, 'Photos', '2024'))
    expect(store.folderPath(0)).toBe(ROOT)
    const [first] = store.filesIn(year)
    expect(store.filePath(first ?? -1)).toMatch(/^C:\\Data\\Photos\\2024\\[ab]\.jpg$/)
  })

  it('grows past its initial capacity', () => {
    const store = new TreeStore(ROOT, 4096)
    let parent = 0
    for (let i = 0; i < 3000; i += 1) parent = store.folder(parent, `d${i}`, i)
    for (let i = 0; i < 20_000; i += 1) store.file(parent, 1, `f${i}`, i)
    expect(store.totals()).toEqual({
      files: 20_000,
      folders: 3000,
      bytes: 20_000,
      allocatedBytes: 20_000 * 4096,
    })
    expect(store.folderFiles(store.folderChain(parent)[1] ?? -1)).toBe(20_000)
    // 20 000 files under 3 000 nested folders is 60 million ancestor updates: allow for a loaded CI box.
  }, 20_000)

  it('resetFolder removes a subtree from every total and detaches its entries', () => {
    const { store, photos, year } = sample()
    const [file] = store.filesIn(year)
    store.resetFolder(photos)

    expect(store.totals()).toEqual({ files: 1, folders: 1, bytes: 5, allocatedBytes: 4096 })
    expect(store.folderSize(photos)).toBe(0)
    expect(store.childFolders(photos)).toEqual([])
    expect(store.isLiveFolder(photos)).toBe(true)
    expect(store.isLiveFolder(year)).toBe(false)
    expect(store.isLiveFile(file ?? -1)).toBe(false)
    expect(store.folderModified(0)).toBe(9_000)
    expect(store.folderModified(photos)).toBe(1_000)
  })

  it('refills a reset folder through the walk sink', () => {
    const { store, photos } = sample()
    store.resetFolder(photos)
    store.file(photos, 7, 'new.txt', 10_000)
    expect(store.totals()).toEqual({ files: 2, folders: 1, bytes: 12, allocatedBytes: 8192 })
    expect(store.folderModified(0)).toBe(10_000)
  })

  it('bumps its version on every change', () => {
    const store = new TreeStore(ROOT, 4096)
    const before = store.version
    store.file(0, 1, 'a', 0)
    expect(store.version).toBeGreaterThan(before)
  })

  it('rejects ids outside the tree', () => {
    const { store } = sample()
    expect(store.isLiveFolder(99)).toBe(false)
    expect(store.isLiveFolder(-1)).toBe(false)
    expect(store.isLiveFile(4)).toBe(false)
    expect(store.isLiveFile(0)).toBe(true)
  })

  it('tracks the folder being listed', () => {
    const store = new TreeStore(ROOT, 4096)
    store.visiting(path.join(ROOT, 'Photos'))
    expect(store.currentPath).toBe(path.join(ROOT, 'Photos'))
  })

  it('keeps the first 1000 errors and counts every one', () => {
    const store = new TreeStore(ROOT, 4096)
    for (let i = 0; i < MAX_SCAN_ERRORS + 5; i += 1) {
      store.error(path.join(ROOT, `locked-${i}`), 'EPERM', 'folder')
    }
    expect(store.errors).toHaveLength(1000)
    expect(store.errorCount).toBe(1005)
    expect(store.errors[0]).toEqual({
      path: path.join(ROOT, 'locked-0'),
      kind: 'folder',
      reason: 'access-denied',
      code: 'EPERM',
    })
  })
})

describe('TreeStore file types', () => {
  function typed() {
    const store = new TreeStore(ROOT, 4096)
    const a = store.folder(0, 'a', 0)
    store.file(a, 100, 'x.mp4', 0)
    store.file(a, 50, 'y.pdf', 0)
    store.file(0, 10, 'z.mp4', 0)
    return { store, a }
  }

  it('keeps logical bytes per file type for every folder', () => {
    const { store } = typed()
    const total = store.folderCategoryBytes(0)
    expect(total.length).toBe(10)
    expect(total[0]).toBe(110)
    expect(total[3]).toBe(50)
    expect(Array.from(total).reduce((sum, v) => sum + v, 0)).toBe(160)
    const direct = store.directCategoryBytes(0)
    expect(direct[0]).toBe(10)
    expect(Array.from(direct).reduce((sum, v) => sum + v, 0)).toBe(10)
    expect(store.fileCategoryOf(0)).toBe(0)
  })

  it("removes a folder's file-type bytes from its ancestors on reset", () => {
    const { store, a } = typed()
    store.resetFolder(a)
    expect(store.folderCategoryBytes(0)[0]).toBe(10)
    expect(store.folderCategoryBytes(0)[3]).toBe(0)
    expect(Array.from(store.folderCategoryBytes(a)).every((v) => v === 0)).toBe(true)
    expect(Array.from(store.directCategoryBytes(a)).every((v) => v === 0)).toBe(true)
  })

  it('grows the category columns with the folders', () => {
    const store = new TreeStore(ROOT, 4096)
    for (let i = 0; i < 1500; i += 1) {
      const folder = store.folder(0, `f${i}`, 0)
      store.file(folder, 2, 'a.mp3', 0)
    }
    expect(store.folderCategoryBytes(0)[2]).toBe(3000)
    expect(store.folderCategoryBytes(1500)[2]).toBe(2)
  })
})

describe('scanErrorReason', () => {
  it.each([
    ['EACCES', 'access-denied'],
    ['EPERM', 'access-denied'],
    ['ENAMETOOLONG', 'path-too-long'],
    ['ENOENT', 'not-found'],
    ['EBUSY', 'other'],
  ])('maps %s to %s', (code, reason) => {
    expect(scanErrorReason(code)).toBe(reason)
  })
})

describe('TreeStore future dates', () => {
  const NOW = Date.UTC(2026, 10, 30)
  const CUTOFF = NOW + 24 * 3600 * 1000
  const FUTURE = Date.UTC(2081, 0, 23)

  it('does not roll a later date up to the parents, and the file keeps its own date', () => {
    const store = new TreeStore(ROOT, 4096, null, CUTOFF)
    const folder = store.folder(0, 'Docs', 1_000)
    store.file(folder, 10, 'good.txt', 5_000)
    store.file(folder, 10, 'odd.txt', FUTURE)
    expect(store.folderModified(folder)).toBe(5_000)
    expect(store.folderModified(0)).toBe(5_000)
    expect(store.directModified(folder)).toBe(5_000)
    expect(store.fileModified(1)).toBe(Math.floor(FUTURE / 1000) * 1000)
  })

  it('a future-dated folder keeps its own date but does not date its parent', () => {
    const store = new TreeStore(ROOT, 4096, null, CUTOFF)
    store.folder(0, 'normal', 7_000)
    const odd = store.folder(0, 'odd', FUTURE)
    expect(store.folderModified(odd)).toBe(FUTURE)
    expect(store.folderModified(0)).toBe(7_000)
  })

  it('a date exactly at the cut-off still rolls up', () => {
    const store = new TreeStore(ROOT, 4096, null, CUTOFF)
    store.file(0, 1, 'edge.txt', CUTOFF)
    expect(store.folderModified(0)).toBe(CUTOFF)
  })

  it('resetFolder recomputes ancestors without the future-dated siblings', () => {
    const store = new TreeStore(ROOT, 4096, null, CUTOFF)
    const p = store.folder(0, 'p', 1_000)
    store.folder(0, 'future', FUTURE)
    store.folder(0, 'q', 2_000)
    store.resetFolder(p)
    expect(store.folderModified(0)).toBe(2_000)
  })

  it('a future-dated folder keeps its own date, but its normal-dated files still date the parent after a sibling refresh', () => {
    const store = new TreeStore(ROOT, 4096, null, CUTOFF)
    const sibling = store.folder(0, 'sib', 2_000)
    const odd = store.folder(0, 'odd', FUTURE)
    store.file(odd, 10, 'n.txt', 5_000)
    store.resetFolder(sibling)
    expect(store.folderModified(0)).toBe(5_000)
    expect(store.folderModified(odd)).toBe(FUTURE)
  })

  it('without a cut-off every date rolls up, as before', () => {
    const store = new TreeStore(ROOT, 4096)
    store.file(0, 1, 'odd.txt', FUTURE)
    expect(store.folderModified(0)).toBe(FUTURE)
  })
})

describe('hardlinks', () => {
  it('count their bytes once and are listed with 0 bytes after the first', () => {
    const store = new TreeStore(ROOT, 4096)
    const a = store.folder(0, 'A', 1)
    const b = store.folder(0, 'B', 1)
    store.file(a, 10_000, 'x.dll', 2, 0, 77n)
    store.file(b, 10_000, 'x.dll', 3, 0, 77n)
    store.file(b, 5, 'other.dll', 3, 0, 78n)
    store.file(b, 5, 'plain.dll', 3) // no ID: never matched
    store.file(b, 5, 'plain2.dll', 3)
    expect(store.fileSize(1)).toBe(0)
    expect(store.fileSize(0)).toBe(10_000)
    expect(store.totals().bytes).toBe(10_000 + 5 + 5 + 5)
    expect(store.totals().files).toBe(5)
    expect(store.linkedFileCount()).toBe(1)
  })

  it('forget the IDs when a folder is emptied for a refresh', () => {
    const store = new TreeStore(ROOT, 4096)
    const a = store.folder(0, 'A', 1)
    store.file(a, 10, 'x.dll', 2, 0, 77n)
    store.resetFolder(a)
    store.file(a, 10, 'x.dll', 2, 0, 77n)
    expect(store.linkedFileCount()).toBe(0)
    expect(store.fileSize(1)).toBe(10)
  })
})

describe('cloud-only files', () => {
  it('keep their Size, take no Allocated, and are counted', () => {
    const store = new TreeStore(ROOT, 4096)
    const docs = store.folder(0, 'Docs', 1)
    store.file(docs, 10_000, 'local.docx', 2)
    store.file(docs, 10_000, 'cloud.docx', 3, FILE_FLAG_CLOUD)
    expect(store.fileSize(1)).toBe(10_000)
    expect(store.fileAllocated(0)).toBe(12_288)
    expect(store.fileAllocated(1)).toBe(0)
    expect(store.folderSize(docs)).toBe(20_000)
    expect(store.folderAllocated(docs)).toBe(12_288)
    expect(store.totals().allocatedBytes).toBe(12_288)
    expect(store.cloudFileCount()).toBe(1)
  })

  it('are not counted once their folder was emptied for a refresh', () => {
    const store = new TreeStore(ROOT, 4096)
    const docs = store.folder(0, 'Docs', 1)
    store.file(docs, 5, 'cloud.docx', 3, FILE_FLAG_CLOUD)
    store.resetFolder(docs)
    expect(store.cloudFileCount()).toBe(0)
  })
})
