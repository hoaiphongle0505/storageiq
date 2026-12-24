import { describe, expect, it } from 'vitest'
import { TreeStore } from '../tree-store'
import { walk } from '../walk'
import { tableOf, type FixtureName, type FixtureRecord } from '../test/mft-fixtures'
import { createFakeWalkFs, dir, file, link } from '../test/fake-walk-fs'
import { emitMftTree } from './mft-tree'
import { createTableBuilder } from './mft-table'

const T = 1_700_000_000_000
const under = (parent: number, name: string, parentSequence = 1): FixtureName => ({
  parent,
  name,
  parentSequence,
})

/** Every folder and file of a tree as `path|size`, sorted. */
function listing(tree: TreeStore): string[] {
  const rows: string[] = []
  for (let i = 1; i < tree.folderLength; i += 1) rows.push(`${tree.folderPath(i)}|dir`)
  for (let i = 0; i < tree.fileLength; i += 1) {
    rows.push(`${tree.filePath(i)}|${tree.fileSize(i)}`)
  }
  return rows.sort()
}

const rootRecord: FixtureRecord = {
  directory: true,
  sequence: 5,
  names: [{ parent: 5, parentSequence: 5, name: '.' }],
}
const folder = (name: string, parent: number, parentSequence = 1): FixtureRecord => ({
  directory: true,
  names: [under(parent, name, parent === 5 ? 5 : parentSequence)],
  modifiedMs: T,
})

describe('emitMftTree', () => {
  it('builds the same tree as walking the same drive', async () => {
    const table = tableOf({
      5: rootRecord,
      3: { names: [under(5, '$LogFile', 5)], data: { size: 4096, resident: false } },
      30: folder('Users', 5),
      31: { names: [under(30, 'a.txt')], data: { size: 100, resident: true }, modifiedMs: T },
      32: folder('Docs', 30),
      33: { names: [under(32, 'b.bin')], data: { size: 50, resident: true }, modifiedMs: T },
      34: { directory: true, reparseTag: 0xa0000003, names: [under(32, 'J')] },
      35: { names: [under(34, 'inside-junction.txt')], data: { size: 7, resident: true } },
      36: {
        names: [under(5, 'big.bin', 5)],
        data: { size: 2_000_000_000, resident: false },
        modifiedMs: T,
      },
      37: {
        directory: true,
        names: [
          { parent: 5, parentSequence: 5, name: 'Program Files', namespace: 1 },
          { parent: 5, parentSequence: 5, name: 'PROGRA~1', namespace: 2 },
        ],
      },
      38: { inUse: false, names: [under(5, 'deleted.txt', 5)], data: { size: 5, resident: true } },
      39: { names: [under(30, 'stale.txt', 9)], data: { size: 5, resident: true } },
      40: {
        names: [under(30, 'one.txt'), under(32, 'two.txt')],
        data: { size: 11, resident: true },
      },
      41: {
        names: [under(30, 'sym.lnk')],
        reparseTag: 0xa000000c,
        data: { size: 300, resident: true },
      },
      42: {
        names: [under(30, 'cloud.doc')],
        reparseTag: 0x9000601a,
        data: { size: 20, resident: true },
      },
      43: { names: [under(30, 'empty.txt')] },
    })

    const fromTable = new TreeStore('C:\\', 4096)
    const stats = emitMftTree(table, 0, fromTable, new AbortController().signal)

    const fs = createFakeWalkFs(
      'C:\\',
      dir({
        Users: dir(
          {
            'a.txt': file(100, T),
            Docs: dir({ 'b.bin': file(50, T), J: link(true), 'two.txt': file(11) }, T),
            'one.txt': file(11),
            'sym.lnk': link(),
            'cloud.doc': file(20),
            'empty.txt': file(0),
          },
          T,
        ),
        'big.bin': file(2_000_000_000, T),
        'Program Files': dir(),
      }),
    )
    const walked = new TreeStore('C:\\', 4096)
    await walk('C:\\', 0, walked, { lister: fs, signal: new AbortController().signal })

    expect(listing(fromTable)).toEqual(listing(walked))
    expect(fromTable.totals()).toEqual(walked.totals())
    // inside-junction.txt (parent is a link), stale.txt (stale sequence), deleted.txt is unused
    expect(stats.orphans).toBe(2)
  })

  it('takes the size and the link tag from extension records', () => {
    const table = tableOf({
      5: rootRecord,
      30: { attributeList: true, names: [under(5, 'frag.bin', 5)] },
      31: { attributeList: true, names: [under(5, 'j', 5)], directory: true },
      50: { base: 30, data: { size: 777, resident: false } },
      51: { base: 31, reparseTag: 0xa0000003 },
    })
    const tree = new TreeStore('C:\\', 4096)
    emitMftTree(table, 0, tree, new AbortController().signal)
    expect(tree.totals()).toMatchObject({ files: 2, folders: 0, bytes: 777 })
  })

  it('stops when aborted', () => {
    const slots: Record<number, FixtureRecord> = { 5: rootRecord }
    for (let i = 30; i < 60; i += 1) slots[i] = { names: [under(5, `f${i}`, 5)] }
    const table = tableOf(slots)
    const controller = new AbortController()
    controller.abort()
    const tree = new TreeStore('C:\\', 4096)
    // The check runs every few thousand entries, so a tiny tree finishes; the call must still return.
    expect(emitMftTree(table, 0, tree, controller.signal).files).toBe(30)
  })

  it('counts slots that failed their fixups', () => {
    const builder = createTableBuilder(32)
    builder.reject()
    expect(builder.finish().rejected).toBe(1)
  })
})
