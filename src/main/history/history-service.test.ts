import { describe, expect, it, vi } from 'vitest'
import type { FolderSnapshot } from '@shared/folder-changes'
import { createHistoryService, savedScanFile, type HistoryFs } from './history-service'

const MB = 1_048_576
const ROOT = 'C:\\Data'

/** A file system in memory: `files` maps a path to its text. */
function memoryFs(files = new Map<string, string>()) {
  const fs: HistoryFs = {
    readFile: async (file) => {
      const text = files.get(file)
      if (text === undefined) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
      return text
    },
    writeFile: async (file, data) => {
      files.set(file, data)
    },
    rename: async (from, to) => {
      files.set(to, files.get(from) as string)
      files.delete(from)
    },
    mkdir: async () => undefined,
  }
  return { fs, files }
}

function setup(snapshots: Record<string, FolderSnapshot | null>, fsOverride?: HistoryFs) {
  const memory = memoryFs()
  let clock = 1_000
  const warn = vi.fn()
  const history = createHistoryService({
    dir: () => 'D:\\user\\history',
    snapshot: async (scanId) => snapshots[scanId] ?? null,
    now: () => (clock += 1),
    fs: fsOverride ?? memory.fs,
    warn,
  })
  return { history, files: memory.files, warn }
}

describe('the scan history', () => {
  it('has nothing to compare on the first scan of a place, then compares the next one', async () => {
    const { history, files } = setup({
      one: [
        [ROOT, 100 * MB],
        [`${ROOT}\\A`, 100 * MB],
      ],
      two: [
        [ROOT, 400 * MB],
        [`${ROOT}\\A`, 400 * MB],
      ],
    })
    history.recordDone('one', ROOT)
    expect(await history.changes('one')).toEqual({ kind: 'first' })
    expect(files.has(savedScanFile('D:\\user\\history', ROOT))).toBe(true)

    history.recordDone('two', ROOT)
    expect(await history.changes('two')).toEqual({
      kind: 'compared',
      previousAt: 1_001,
      rows: [{ path: `${ROOT}\\A`, before: 100 * MB, now: 400 * MB, change: 300 * MB }],
    })
    // The second scan replaced the first, so a third compares with the second.
    history.recordDone('two', ROOT)
    expect(await history.changes('two')).toMatchObject({ kind: 'compared', previousAt: 1_002 })
  })

  it('keeps each place on its own, whatever the case of its path', async () => {
    const { history } = setup({
      c: [['C:\\Data', 5 * MB]],
      d: [['D:\\Other', 5 * MB]],
      c2: [['C:\\Data', 9 * MB]],
    })
    history.recordDone('c', 'C:\\Data')
    await history.changes('c')
    history.recordDone('d', 'D:\\Other')
    expect(await history.changes('d')).toEqual({ kind: 'first' })
    history.recordDone('c2', 'c:\\data')
    expect(await history.changes('c2')).toMatchObject({ kind: 'compared', previousAt: 1_001 })
  })

  it('says unavailable for a scan that was not recorded, or whose folders are gone', async () => {
    const { history } = setup({})
    expect(await history.changes('never')).toEqual({ kind: 'unavailable' })
    history.recordDone('gone', ROOT)
    expect(await history.changes('gone')).toEqual({ kind: 'unavailable' })
    expect(await history.changes('other')).toEqual({ kind: 'unavailable' })
  })

  it('ignores a saved file that is damaged or from another place, and replaces it', async () => {
    const { history, files } = setup({ one: [[ROOT, 5 * MB]] })
    files.set(savedScanFile('D:\\user\\history', ROOT), '{not json')
    history.recordDone('one', ROOT)
    expect(await history.changes('one')).toEqual({ kind: 'first' })
    expect(JSON.parse(files.get(savedScanFile('D:\\user\\history', ROOT)) as string)).toMatchObject(
      {
        version: 1,
        root: ROOT,
        folders: [[ROOT, 5 * MB]],
      },
    )
    files.set(
      savedScanFile('D:\\user\\history', ROOT),
      JSON.stringify({ version: 1, root: ROOT, at: 5, folders: [['C:\\A', '5']] }),
    )
    history.recordDone('one', ROOT)
    expect(await history.changes('one')).toEqual({ kind: 'first' })
  })

  it('still answers when the history cannot be written, and says why', async () => {
    const memory = memoryFs()
    const broken: HistoryFs = {
      ...memory.fs,
      writeFile: async () => {
        throw new Error('disk full')
      },
    }
    const { history, warn } = setup({ one: [[ROOT, 5 * MB]] }, broken)
    history.recordDone('one', ROOT)
    expect(await history.changes('one')).toEqual({ kind: 'first' })
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('disk full'))
  })

  it('says unavailable, and warns, when the scanner cannot give the folders', async () => {
    const warn = vi.fn()
    const history = createHistoryService({
      dir: () => 'D:\\h',
      snapshot: async () => {
        throw new Error('The scanner is not running.')
      },
      fs: memoryFs().fs,
      warn,
    })
    history.recordDone('one', ROOT)
    expect(await history.changes('one')).toEqual({ kind: 'unavailable' })
    expect(warn).toHaveBeenCalled()
  })
})

describe('the scan history on a real disk', () => {
  it('saves a scan, replaces it by the next one and compares them', async () => {
    const { mkdtemp, readdir } = await import('node:fs/promises')
    const { tmpdir } = await import('node:os')
    const path = await import('node:path')
    // A fresh folder the test makes in the temp folder; nothing else on the disk is touched.
    const dir = path.join(await mkdtemp(path.join(tmpdir(), 'storageiq-history-')), 'history')
    const snapshots: Record<string, FolderSnapshot> = {
      one: [['C:\\Data\\A', 10 * MB]],
      two: [['C:\\Data\\A', 60 * MB]],
    }
    const history = createHistoryService({
      dir: () => dir,
      snapshot: async (scanId) => snapshots[scanId] ?? null,
    })
    history.recordDone('one', 'C:\\Data')
    expect(await history.changes('one')).toEqual({ kind: 'first' })
    history.recordDone('two', 'C:\\Data')
    const compared = await history.changes('two')
    expect(compared).toMatchObject({
      kind: 'compared',
      rows: [{ path: 'C:\\Data\\A', before: 10 * MB, now: 60 * MB, change: 50 * MB }],
    })
    expect(await readdir(dir)).toEqual([path.basename(savedScanFile(dir, 'C:\\Data'))])
  })
})
