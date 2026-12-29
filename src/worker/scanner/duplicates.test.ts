import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { TreeStore } from './tree-store'
import { findDuplicates, PARTIAL_BYTES, type DuplicateIo } from './duplicates'

const ROOT = 'C:\\Data'
const MIN = 10
const NOW = Date.UTC(2026, 10, 28, 12)
const at = (...parts: string[]) => path.join(ROOT, ...parts)

/**
 * A fake disk: `content` maps a path to its text. `local` lists the paths that may be opened (all
 * of them when absent). `reads` records every hash call as [path, limit].
 */
function fakeIo(content: Record<string, string>, local?: Set<string>) {
  const reads: Array<[string, number]> = []
  const io: DuplicateIo = {
    isLocal: async (file) => local === undefined || local.has(file),
    hash: async (file, limit) => {
      reads.push([file, limit])
      const text = content[file]
      return text === undefined ? null : text.slice(0, limit === Infinity ? undefined : limit)
    },
  }
  return { io, reads }
}

const names = (result: Awaited<ReturnType<typeof findDuplicates>>) =>
  result?.groups.map((group) => group.files.map((file) => file.name))

describe('findDuplicates', () => {
  it('groups files of identical content, and opens no file whose size is unique or too small', async () => {
    const store = new TreeStore(ROOT, 1024)
    const sub = store.folder(0, 'Sub', NOW)
    store.file(0, 20, 'a.bin', NOW)
    store.file(sub, 20, 'copy of a.bin', NOW + 1000)
    store.file(0, 20, 'other.bin', NOW) // same size, other content
    store.file(0, 33, 'unique.bin', NOW)
    store.file(0, 5, 'tiny1.txt', NOW) // below the minimum
    store.file(0, 5, 'tiny2.txt', NOW)
    const { io, reads } = fakeIo({
      [at('a.bin')]: 'AAAAAAAAAAAAAAAAAAAA',
      [at('Sub', 'copy of a.bin')]: 'AAAAAAAAAAAAAAAAAAAA',
      [at('other.bin')]: 'BBBBBBBBBBBBBBBBBBBB',
    })
    const result = await findDuplicates(store, 0, io, new AbortController().signal, MIN)
    expect(names(result)).toEqual([['a.bin', 'copy of a.bin']])
    expect(result).toMatchObject({ groupCount: 1, wastedBytes: 20 })
    expect(result?.groups[0]).toMatchObject({ size: 20, count: 2 })
    expect(result?.groups[0]?.files[1]).toEqual({
      id: 'f1',
      name: 'copy of a.bin',
      folder: at('Sub'),
      modifiedMs: NOW + 1000,
    })
    expect(reads.map(([file]) => path.basename(file)).sort()).toEqual([
      'a.bin',
      'copy of a.bin',
      'other.bin',
    ])
  })

  it('reads a big file to the end only when its first bytes matched, and trusts only the whole hash', async () => {
    const store = new TreeStore(ROOT, 1024)
    const size = PARTIAL_BYTES * 3
    for (const name of ['one', 'two', 'three', 'four']) store.file(0, size, `${name}.iso`, NOW)
    const head = 'h'.repeat(PARTIAL_BYTES)
    const { io, reads } = fakeIo({
      [at('one.iso')]: `${head}same tail`,
      [at('two.iso')]: `${head}same tail`,
      [at('three.iso')]: `${head}another tail`, // same start, different end
      [at('four.iso')]: 'x'.repeat(PARTIAL_BYTES) + 'z', // different start
    })
    const result = await findDuplicates(store, 0, io, new AbortController().signal, MIN)
    expect(names(result)).toEqual([['one.iso', 'two.iso']])
    const whole = reads
      .filter(([, limit]) => limit === Infinity)
      .map(([file]) => path.basename(file))
    expect(whole.sort()).toEqual(['one.iso', 'three.iso', 'two.iso']) // not four.iso
    expect(reads.filter(([, limit]) => limit === PARTIAL_BYTES)).toHaveLength(4)
  })

  it('never opens a file that is not local, and ignores one that cannot be read', async () => {
    const store = new TreeStore(ROOT, 1024)
    for (const name of ['a', 'b', 'cloud', 'locked']) store.file(0, 20, `${name}.bin`, NOW)
    const text = 'T'.repeat(20)
    const { io, reads } = fakeIo(
      { [at('a.bin')]: text, [at('b.bin')]: text, [at('cloud.bin')]: text },
      new Set([at('a.bin'), at('b.bin'), at('locked.bin')]),
    )
    const result = await findDuplicates(store, 0, io, new AbortController().signal, MIN)
    expect(names(result)).toEqual([['a.bin', 'b.bin']])
    expect(reads.map(([file]) => path.basename(file))).not.toContain('cloud.bin')
  })

  it('lists the group that wastes the most space first, oldest copy first, with the totals', async () => {
    const store = new TreeStore(ROOT, 1024)
    store.file(0, 100, 'new-big.bin', NOW + 2000)
    store.file(0, 100, 'old-big.bin', NOW)
    for (const name of ['s1', 's2', 's3', 's4']) store.file(0, 30, `${name}.bin`, NOW)
    const big = 'B'.repeat(100)
    const small = 'S'.repeat(30)
    const { io } = fakeIo({
      [at('new-big.bin')]: big,
      [at('old-big.bin')]: big,
      [at('s1.bin')]: small,
      [at('s2.bin')]: small,
      [at('s3.bin')]: small,
      [at('s4.bin')]: small,
    })
    const result = await findDuplicates(store, 0, io, new AbortController().signal, MIN)
    // Four copies of 30 bytes waste 90; two copies of 100 bytes waste 100.
    expect(result?.groups.map((group) => [group.size, group.count])).toEqual([
      [100, 2],
      [30, 4],
    ])
    expect(result?.groups[0]?.files.map((file) => file.name)).toEqual([
      'old-big.bin',
      'new-big.bin',
    ])
    expect(result).toMatchObject({ groupCount: 2, wastedBytes: 190 })
  })

  it('looks only below the folder it is given', async () => {
    const store = new TreeStore(ROOT, 1024)
    const a = store.folder(0, 'A', NOW)
    store.file(a, 20, 'x.bin', NOW)
    store.file(0, 20, 'y.bin', NOW)
    const text = 'Q'.repeat(20)
    const { io } = fakeIo({ [at('A', 'x.bin')]: text, [at('y.bin')]: text })
    expect(names(await findDuplicates(store, a, io, new AbortController().signal, MIN))).toEqual([])
    expect(names(await findDuplicates(store, 0, io, new AbortController().signal, MIN))).toEqual([
      ['y.bin', 'x.bin'], // same date: the shallower folder first
    ])
  })

  it('returns null when it is stopped, and stops reading', async () => {
    const store = new TreeStore(ROOT, 1024)
    for (const name of ['a', 'b', 'c']) store.file(0, 20, `${name}.bin`, NOW)
    const controller = new AbortController()
    const reads: string[] = []
    const io: DuplicateIo = {
      isLocal: async () => true,
      hash: async (file) => {
        reads.push(file)
        controller.abort()
        return 'h'
      },
    }
    expect(await findDuplicates(store, 0, io, controller.signal, MIN)).toBeNull()
    expect(reads).toHaveLength(1)
  })

  it('finds nothing in an empty tree', async () => {
    const { io } = fakeIo({})
    expect(
      await findDuplicates(new TreeStore(ROOT, 1024), 0, io, new AbortController().signal, MIN),
    ).toEqual({ groups: [], groupCount: 0, wastedBytes: 0 })
  })
})
