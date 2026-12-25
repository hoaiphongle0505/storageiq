import { copyFile, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { createDuplicateIo } from './duplicate-io'
import { findDuplicates } from './duplicates'
import { TreeStore } from './tree-store'
import { walk } from './walk'
import { createWinFindLister } from './win-find'

describe('the duplicate search from a real scan to real file contents', () => {
  it('finds the identical copies among files this test writes to a new temp folder', async () => {
    // Everything happens in a fresh folder under the temp folder, made and filled by this test.
    const dir = await mkdtemp(path.join(tmpdir(), 'storageiq-dups-'))
    const base = Buffer.alloc(1024 * 1024 + 123, 3)
    base.writeUInt32LE(0xdeadbeef, 70_000) // differs from the start of the file
    const other = Buffer.from(base)
    other[other.length - 1] = 99 // same size and same start, different end
    await writeFile(path.join(dir, 'original.bin'), base)
    await writeFile(path.join(dir, 'different-end.bin'), other)
    await writeFile(path.join(dir, 'small.txt'), 'tiny')
    await copyFile(path.join(dir, 'original.bin'), path.join(dir, 'copy.bin'))

    const store = new TreeStore(dir, 4096)
    const signal = new AbortController().signal
    await walk(dir, 0, store, { lister: await createWinFindLister(), signal })

    const result = await findDuplicates(store, 0, createDuplicateIo(), signal)
    expect(result?.groupCount).toBe(1)
    expect(result?.wastedBytes).toBe(base.length)
    expect(result?.groups[0]?.files.map((file) => file.name).sort()).toEqual([
      'copy.bin',
      'original.bin',
    ])
    expect(result?.groups[0]?.files.every((file) => file.folder === dir)).toBe(true)
  })
})
